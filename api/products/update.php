<?php
/* POST /products/update.php {id, ...the fields of create.php, status}: the farmer who owns the lot, or an admin.
   A field that is not sent keeps its value. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/catalog.php';
requireMethod('POST');

$user = requireRole('farmer', 'admin');
requireVerified($user);
$input = getJsonInput();
$pdo = Database::getConnection();
$id = (int)($input['id'] ?? 0);

// The lock keeps an order from being placed on the lot between the checks and the save.
$pdo->beginTransaction();
$lock = $pdo->prepare('SELECT id FROM products WHERE id = ? FOR UPDATE');
$lock->execute([$id]);
$found = $lock->fetch();
$lock->closeCursor();
$existing = $found ? findProduct($pdo, $id) : null;
if (!$existing) {
    $pdo->rollBack();
    sendJsonResponse(false, null, 'Lot not found.', 404);
}
if ($user['role'] === 'farmer' && $existing['farmer_id'] !== $user['id']) {
    $pdo->rollBack();
    sendJsonResponse(false, null, 'This lot belongs to another farmer.', 403);
}

$input += $existing;
$farmerId = $user['role'] === 'admin' ? ((int)$input['farmer_id'] ?: $existing['farmer_id']) : $user['id'];
$row = readProductInput($pdo, $input, $farmerId, $existing);

if ($user['role'] === 'farmer' && $row['batch_number'] !== $existing['batch_number']) {
    $orders = $pdo->prepare('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1');
    $orders->execute([$id]);
    if ($orders->fetch()) {
        $pdo->rollBack();
        sendJsonResponse(false, null, "Buyers have ordered from {$existing['batch_number']}, so its batch number stays as it is.", 409);
    }
}

updateProduct($pdo, $id, $row);
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'PRODUCT_UPDATED', [
    'product_id' => $id, 'batch_number' => $row['batch_number'], 'title' => $row['title'], 'status' => $row['status']
]);
sendJsonResponse(true, findProduct($pdo, $id), 'Lot saved.');
