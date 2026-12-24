<?php
/* POST /products/update.php {id, ...the fields of create.php, status}: the farmer who owns the lot, or an admin.
   A field that is not sent keeps its value. quantity_was is the stock the sender saw when they set quantity_available:
   what orders have taken since is taken off the new figure too. */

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

$was = numberField($input, 'quantity_was');
$wanted = numberField($input, 'quantity_available');
if ($was !== null && $wanted !== null && $wanted > 0) {
    $left = round($wanted + $existing['quantity_available'] - $was, 2);
    if ($left < 0) {
        $pdo->rollBack();
        sendJsonResponse(false, ['quantity_available' => $existing['quantity_available']], "Orders have come in since: {$existing['quantity_available']} {$existing['unit_type']} is left of {$existing['batch_number']}. Set the stock again.", 409, ['code' => 'stock_moved']);
    }
    $input['quantity_available'] = $left;
}
$input += $existing;
$farmerId = $user['role'] === 'admin' ? ((int)$input['farmer_id'] ?: $existing['farmer_id']) : $user['id'];
$row = readProductInput($pdo, $input, $farmerId, $existing);

keepOrderedFields($pdo, $existing, $row, $user['role'] === 'farmer' ? ['title', 'unit_type', 'batch_number'] : ['unit_type']);
updateProduct($pdo, $id, $row);
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'PRODUCT_UPDATED', [
    'product_id' => $id, 'batch_number' => $row['batch_number'], 'title' => $row['title'], 'status' => $row['status']
]);
sendJsonResponse(true, findProduct($pdo, $id), 'Lot saved.');
