<?php
/* /admin/categories.php: GET list, POST create, PUT or PATCH update, DELETE ?id=. Admin only. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

$admin = requireRole('admin');
$pdo = Database::getConnection();

function selectCategories(PDO $pdo, string $where = '1 = 1', array $params = []): array {
    $stmt = $pdo->prepare(
        "SELECT c.id, c.name, c.slug, c.description, c.created_at,
            COUNT(p.id) AS product_count, COALESCE(SUM(p.quantity_available), 0) AS total_stock_units
         FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.status <> 'archived'
         WHERE {$where}
         GROUP BY c.id, c.name, c.slug, c.description, c.created_at ORDER BY c.id"
    );
    $stmt->execute($params);
    return array_map(fn($c) => [
        'id'                => (int)$c['id'],
        'name'              => $c['name'],
        'slug'              => $c['slug'],
        'description'       => $c['description'] ?? '',
        'created_at'        => $c['created_at'],
        'product_count'     => (int)$c['product_count'],
        'total_stock_units' => (float)$c['total_stock_units']
    ], $stmt->fetchAll());
}

$method = requestMethod();

if ($method === 'GET') {
    $search = textField($_GET, 'search');
    $like = likePattern($search);
    sendJsonResponse(true, $search === ''
        ? selectCategories($pdo)
        : selectCategories($pdo, "c.name LIKE ? OR c.slug LIKE ? OR COALESCE(c.description, '') LIKE ?", [$like, $like, $like]), 'Categories.');
}

$input = getJsonInput();
$id = (int)($input['id'] ?? $_GET['id'] ?? 0);
$existing = $method === 'POST' ? null : (selectCategories($pdo, 'c.id = ?', [$id])[0] ?? null);
if ($method !== 'POST' && !$existing) {
    sendJsonResponse(false, null, 'Category not found.', 404);
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM products WHERE category_id = ?');
    $stmt->execute([$id]);
    $linked = (int)$stmt->fetchColumn();
    if ($linked > 0) {
        sendJsonResponse(false, ['linked_products' => $linked], "{$existing['name']} still holds {$linked} lot(s). Move or delete them first.", 409);
    }
    $pdo->prepare('DELETE FROM categories WHERE id = ?')->execute([$id]);
    recordAuditLog($pdo, $admin['id'], 'CATEGORY_DELETED', ['category_id' => $id, 'name' => $existing['name']]);
    sendJsonResponse(true, ['id' => $id], 'Category deleted.');
}

$name = textField($input, 'name');
$slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower(textField($input, 'slug') ?: $name)), '-');
$description = array_key_exists('description', $input) || !$existing ? textField($input, 'description') : $existing['description'];
if ($slug === '' && $name !== '') {
    // A Bangla name has no Latin letters to build a slug from.
    $slug = $existing['slug'] ?? 'category-' . bin2hex(random_bytes(3));
}
$errors = [];
if (mb_strlen($name) < 2 || mb_strlen($name) > 100) {
    $errors[] = 'The name must be 2 to 100 characters.';
}
if (strlen($slug) > 120) {
    $errors[] = 'The web address part must be 120 characters or fewer.';
}
if (mb_strlen($description) > 1000) {
    $errors[] = 'The description must be 1,000 characters or fewer.';
}
if ($errors) {
    failValidation($errors);
}

$stmt = $pdo->prepare('SELECT 1 FROM categories WHERE (name = ? OR slug = ?) AND id <> ?');
$stmt->execute([$name, $slug, $existing['id'] ?? 0]);
if ($stmt->fetch()) {
    sendJsonResponse(false, null, 'Another category already has this name.', 409);
}

if ($existing) {
    $pdo->prepare('UPDATE categories SET name = ?, slug = ?, description = ? WHERE id = ?')->execute([$name, $slug, $description ?: null, $id]);
    recordAuditLog($pdo, $admin['id'], 'CATEGORY_UPDATED', ['category_id' => $id, 'previous_name' => $existing['name'], 'name' => $name]);
} else {
    $pdo->prepare('INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)')->execute([$name, $slug, $description ?: null]);
    $id = (int)$pdo->lastInsertId();
    recordAuditLog($pdo, $admin['id'], 'CATEGORY_CREATED', ['category_id' => $id, 'name' => $name]);
}
sendJsonResponse(true, selectCategories($pdo, 'c.id = ?', [$id])[0], $existing ? 'Category saved.' : 'Category created.', $existing ? 200 : 201);
