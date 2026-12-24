<?php
/* POST /products/create.php: a verified farmer lists a lot; an admin may list one for a farmer. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/catalog.php';
requireMethod('POST');

$user = requireRole('farmer', 'admin');
requireVerified($user);
$input = getJsonInput();
$pdo = Database::getConnection();

$farmerId = $user['role'] === 'admin' && !empty($input['farmer_id']) ? (int)$input['farmer_id'] : $user['id'];
$row = readProductInput($pdo, $input, $farmerId);
if ($row['quantity_available'] <= 0) {
    failValidation(['The quantity must be more than zero.']);
}

$id = insertProduct($pdo, $row);
recordAuditLog($pdo, $user['id'], 'PRODUCT_CREATED', [
    'product_id' => $id, 'batch_number' => $row['batch_number'], 'title' => $row['title'],
    'quantity' => $row['quantity_available'], 'unit' => $row['unit_type']
]);
sendJsonResponse(true, findProduct($pdo, $id), 'Lot listed.', 201);
