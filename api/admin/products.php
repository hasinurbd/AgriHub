<?php
/* /admin/products.php: GET list, POST create, PUT or PATCH update, DELETE ?id=. Admin only. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/catalog.php';
requireMethod('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

$admin = requireRole('admin');
$pdo = Database::getConnection();
$method = requestMethod();

if ($method === 'GET') {
    sendJsonResponse(true, listProducts($pdo, $_GET), 'Lots.');
}

$input = getJsonInput();

if ($method === 'POST') {
    $row = readProductInput($pdo, $input, (int)($input['farmer_id'] ?? 0) ?: $admin['id']);
    $id = insertProduct($pdo, $row);
    recordAuditLog($pdo, $admin['id'], 'PRODUCT_CREATED', ['product_id' => $id, 'batch_number' => $row['batch_number'], 'title' => $row['title']]);
    sendJsonResponse(true, findProduct($pdo, $id), 'Lot created.', 201);
}

$id = (int)($input['id'] ?? $_GET['id'] ?? 0);
$existing = findProduct($pdo, $id);
if (!$existing) {
    sendJsonResponse(false, null, 'Lot not found.', 404);
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM order_items WHERE product_id = ?');
    $stmt->execute([$id]);
    $used = (int)$stmt->fetchColumn();
    if ($used > 0) {
        sendJsonResponse(false, ['order_items_count' => $used], "{$existing['batch_number']} is part of {$used} order(s), so it cannot be deleted. Archive it instead.", 409);
    }
    $pdo->prepare('DELETE FROM products WHERE id = ?')->execute([$id]);
    recordAuditLog($pdo, $admin['id'], 'PRODUCT_DELETED', ['product_id' => $id, 'batch_number' => $existing['batch_number'], 'title' => $existing['title']]);
    sendJsonResponse(true, ['id' => $id], 'Lot deleted.');
}

$row = readProductInput($pdo, $input, (int)($input['farmer_id'] ?? 0) ?: $existing['farmer_id'], $existing);
$columns = array_keys($row);
$pdo->prepare('UPDATE products SET ' . implode(', ', array_map(fn($c) => "{$c} = ?", $columns)) . ' WHERE id = ?')
    ->execute([...array_values($row), $id]);
recordAuditLog($pdo, $admin['id'], 'PRODUCT_UPDATED', ['product_id' => $id, 'batch_number' => $row['batch_number'], 'title' => $row['title'], 'status' => $row['status']]);
sendJsonResponse(true, findProduct($pdo, $id), 'Lot saved.');
