<?php
/* Lots: how they are read, checked and written, shared by the public, farmer and admin endpoints. */

const UNIT_TYPES = ['kg', 'ton', 'bag', 'crate', 'liter', 'box'];
const PRODUCT_STATUSES = ['active', 'low_stock', 'out_of_stock', 'archived'];
const LOW_STOCK_AT = 200; // DEFAULT_SETTINGS.lowStock in src/lib/consoleSettings.ts

const PRODUCT_SELECT = 'SELECT p.*, c.name AS category_name, c.slug AS category_slug,
        u.full_name AS farmer_name, u.business_name AS farm_business_name,
        u.address AS farm_location, u.is_verified AS farmer_verified
    FROM products p
    INNER JOIN categories c ON c.id = p.category_id
    INNER JOIN users u ON u.id = p.farmer_id';

function stockStatus(float $quantity, string $current = 'active'): string {
    if ($current === 'archived') {
        return 'archived';
    }
    if ($quantity <= 0) {
        return 'out_of_stock';
    }
    return $quantity <= LOW_STOCK_AT ? 'low_stock' : 'active';
}

function formatProduct(array $p): array {
    return [
        'id'                   => (int)$p['id'],
        'farmer_id'            => (int)$p['farmer_id'],
        'category_id'          => (int)$p['category_id'],
        'title'                => $p['title'],
        'batch_number'         => $p['batch_number'],
        'harvest_date'         => $p['harvest_date'],
        'expiry_date'          => $p['expiry_date'],
        'unit_price'           => (float)$p['unit_price'],
        'unit_type'            => $p['unit_type'],
        'quantity_available'   => (float)$p['quantity_available'],
        'storage_temp_celsius' => $p['storage_temp_celsius'] !== null ? (float)$p['storage_temp_celsius'] : null,
        'is_organic'           => (bool)$p['is_organic'],
        'image_url'            => $p['image_url'],
        'status'               => $p['status'],
        'created_at'           => $p['created_at'],
        'updated_at'           => $p['updated_at'],
        'category_name'        => $p['category_name'],
        'farmer_name'          => $p['farmer_name'],
        'category'             => [
            'id'   => (int)$p['category_id'],
            'name' => $p['category_name'],
            'slug' => $p['category_slug']
        ],
        'farmer'               => [
            'id'            => (int)$p['farmer_id'],
            'name'          => $p['farmer_name'],
            'business_name' => $p['farm_business_name'],
            'location'      => $p['farm_location'],
            'is_verified'   => (bool)$p['farmer_verified']
        ]
    ];
}

function findProduct(PDO $pdo, int $id): ?array {
    $stmt = $pdo->prepare(PRODUCT_SELECT . ' WHERE p.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ? formatProduct($row) : null;
}

/**
 * Lots matching the query string. $where holds conditions the caller has already decided on.
 * @param array<string,mixed> $query
 */
function listProducts(PDO $pdo, array $query, array $where = [], array $params = []): array {
    foreach (['category_id', 'farmer_id'] as $field) {
        if (!empty($query[$field])) {
            $where[] = "p.{$field} = ?";
            $params[] = (int)$query[$field];
        }
    }
    if (!empty($query['status']) && in_array($query['status'], PRODUCT_STATUSES, true)) {
        $where[] = 'p.status = ?';
        $params[] = $query['status'];
    }
    if (isset($query['is_organic']) && $query['is_organic'] !== '') {
        $where[] = 'p.is_organic = ?';
        $params[] = in_array($query['is_organic'], ['1', 'true'], true) ? 1 : 0;
    }
    $search = is_string($query['search'] ?? null) ? trim($query['search']) : '';
    if ($search !== '') {
        $columns = ['p.title', 'p.batch_number', 'u.full_name', "COALESCE(u.business_name, '')", 'c.name'];
        $where[] = '(' . implode(' OR ', array_map(fn($c) => "{$c} LIKE ?", $columns)) . ')';
        array_push($params, ...array_fill(0, count($columns), likePattern($search)));
    }
    $sql = PRODUCT_SELECT . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY p.id DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return array_map('formatProduct', $stmt->fetchAll());
}

/** Checks a lot sent by a client and returns the columns to write. Ends the request when something is wrong. */
function readProductInput(PDO $pdo, array $input, int $farmerId, ?array $existing = null): array {
    $quantity = numberField($input, 'quantity_available');
    $row = [
        'farmer_id'            => $farmerId,
        'category_id'          => (int)($input['category_id'] ?? 0),
        'title'                => textField($input, 'title'),
        'batch_number'         => textField($input, 'batch_number'),
        'harvest_date'         => textField($input, 'harvest_date') ?: ($existing ? null : date('Y-m-d')),
        'expiry_date'          => textField($input, 'expiry_date') ?: null,
        'unit_price'           => numberField($input, 'unit_price'),
        'unit_type'            => textField($input, 'unit_type', 'kg'),
        'quantity_available'   => $quantity,
        'storage_temp_celsius' => numberField($input, 'storage_temp_celsius'),
        'is_organic'           => empty($input['is_organic']) ? 0 : 1,
        'image_url'            => array_key_exists('image_url', $input) || !$existing
            ? (textField($input, 'image_url') ?: null)
            : $existing['image_url']
    ];
    if ($row['batch_number'] === '') {
        $row['batch_number'] = $existing['batch_number'] ?? 'BATCH-' . date('Y') . '-' . strtoupper(bin2hex(random_bytes(4)));
    }
    $status = textField($input, 'status');
    $row['status'] = $status === 'archived' ? 'archived' : stockStatus($quantity ?? 0);

    $errors = [];
    $length = mb_strlen($row['title']);
    if ($length < 2 || $length > 180) {
        $errors[] = 'The title must be 2 to 180 characters.';
    }
    if (!preg_match('/^[A-Za-z0-9._-]{3,60}$/', $row['batch_number'])) {
        $errors[] = 'The batch number must be 3 to 60 letters, digits, dots or dashes.';
    }
    if (!isDateText($row['harvest_date']) || !isDateText($row['expiry_date'])) {
        $errors[] = 'Dates must be written as YYYY-MM-DD.';
    } elseif ($row['harvest_date'] && $row['expiry_date'] && $row['expiry_date'] < $row['harvest_date']) {
        $errors[] = 'The best-before date cannot be earlier than the harvest date.';
    }
    if ($row['unit_price'] === null || $row['unit_price'] <= 0 || $row['unit_price'] > 9999999) {
        $errors[] = 'The unit price must be more than zero.';
    }
    if ($quantity === null || $quantity < 0 || $quantity > 9999999) {
        $errors[] = 'The quantity must be zero or more.';
    }
    if (!in_array($row['unit_type'], UNIT_TYPES, true)) {
        $errors[] = 'The unit must be one of: ' . implode(', ', UNIT_TYPES) . '.';
    }
    if ($status !== '' && !in_array($status, PRODUCT_STATUSES, true)) {
        $errors[] = 'Unknown lot status.';
    }
    $temp = $row['storage_temp_celsius'];
    if ($temp !== null && ($temp < -40 || $temp > 60)) {
        $errors[] = 'The storage temperature must be between -40°C and 60°C.';
    }
    $image = $row['image_url'];
    if ($image !== null && (strlen($image) > 2_000_000
        || !preg_match('#^(https://|/(?!/)|data:image/(png|jpeg|webp);base64,)#i', $image))) {
        $errors[] = 'The photo must be an https link or a PNG, JPEG or WebP under 1.5 MB.';
    }
    if ($errors) {
        failValidation($errors);
    }

    $row['unit_price'] = round($row['unit_price'], 2);
    $row['quantity_available'] = round($quantity, 2);

    $check = $pdo->prepare('SELECT 1 FROM categories WHERE id = ?');
    $check->execute([$row['category_id']]);
    if (!$check->fetch()) {
        failValidation(['Choose a category from the list.']);
    }
    $check = $pdo->prepare("SELECT 1 FROM users WHERE id = ? AND role IN ('farmer', 'admin')");
    $check->execute([$farmerId]);
    if (!$check->fetch()) {
        failValidation(['Choose a farmer from the list.']);
    }
    $check = $pdo->prepare('SELECT 1 FROM products WHERE batch_number = ? AND id <> ?');
    $check->execute([$row['batch_number'], $existing['id'] ?? 0]);
    if ($check->fetch()) {
        sendJsonResponse(false, null, "Batch number {$row['batch_number']} is already in use.", 409);
    }
    return $row;
}

function updateProduct(PDO $pdo, int $id, array $row): void {
    $pdo->prepare('UPDATE products SET ' . implode(', ', array_map(fn($c) => "{$c} = ?", array_keys($row))) . ' WHERE id = ?')
        ->execute([...array_values($row), $id]);
}

function insertProduct(PDO $pdo, array $row): int {
    $columns = array_keys($row);
    $pdo->prepare(
        'INSERT INTO products (' . implode(', ', $columns) . ') VALUES (' . implode(', ', array_fill(0, count($columns), '?')) . ')'
    )->execute(array_values($row));
    return (int)$pdo->lastInsertId();
}

/** Past orders read a lot's name, unit and batch number from the lot, so $fields stay as they are once somebody has ordered. */
function keepOrderedFields(PDO $pdo, array $existing, array $row, array $fields): void {
    $names = ['title' => 'name', 'unit_type' => 'unit', 'batch_number' => 'batch number'];
    $changed = array_filter($fields, fn($f) => $row[$f] !== $existing[$f]);
    if (!$changed) {
        return;
    }
    $orders = $pdo->prepare('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1');
    $orders->execute([$existing['id']]);
    if ($orders->fetch()) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        $what = implode(' and ', array_map(fn($f) => $names[$f], $changed));
        sendJsonResponse(false, null, "Buyers have ordered from {$existing['batch_number']}, so its {$what} cannot change. Add a new lot instead.", 409, ['code' => 'ordered']);
    }
}
