<?php
/* POST /logistics/create.php: puts a confirmed order on a truck. A carrier takes it on itself;
   an admin, or a farmer whose goods are in the order, picks the carrier. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('POST');

$user = requireRole('admin', 'supplier', 'farmer');
requireVerified($user);
$input = getJsonInput();
$pdo = Database::getConnection();

$orderId = (int)($input['order_id'] ?? 0);
$supplierId = $user['role'] === 'supplier' ? $user['id'] : (int)($input['supplier_id'] ?? 0);
$origin = textField($input, 'origin_hub');
$destination = textField($input, 'destination_hub');
$vehicle = textField($input, 'vehicle_number');
$driver = textField($input, 'driver_name');
$driverPhone = textField($input, 'driver_phone');
$reading = numberField($input, 'temperature_celsius');
$target = numberField($input, 'target_temp_celsius');
$etaText = textField($input, 'estimated_delivery');
$eta = $etaText !== '' ? date_create($etaText) : date_create('+18 hours');

$errors = [];
if ($orderId <= 0) {
    $errors[] = 'Choose the order to carry.';
}
if ($origin === '' || $destination === '' || mb_strlen($origin) > 150 || mb_strlen($destination) > 150) {
    $errors[] = 'Enter where the trip starts and ends.';
}
if (!$eta) {
    $errors[] = 'The expected arrival is not a date.';
}
foreach ([$reading, $target] as $temp) {
    if ($temp !== null && ($temp < -40 || $temp > 60)) {
        $errors[] = 'Temperatures must be between -40°C and 60°C.';
        break;
    }
}
if (strlen($vehicle) > 40 || mb_strlen($driver) > 100 || strlen($driverPhone) > 25) {
    $errors[] = 'One of the fields is too long.';
}
if ($errors) {
    failValidation($errors);
}

if (!$supplierId) {
    // With no carrier named and only one on the books, the choice is made.
    $carriers = $pdo->query("SELECT id FROM users WHERE role = 'supplier' AND is_verified = 1 LIMIT 2")->fetchAll(PDO::FETCH_COLUMN);
    $supplierId = count($carriers) === 1 ? (int)$carriers[0] : 0;
}
$check = $pdo->prepare("SELECT 1 FROM users WHERE id = ? AND role = 'supplier' AND is_verified = 1");
$check->execute([$supplierId]);
if (!$check->fetch()) {
    failValidation(['Choose a verified carrier from the list.']);
}

$pdo->beginTransaction();
$stmt = $pdo->prepare('SELECT id, order_number, order_status FROM orders WHERE id = ? FOR UPDATE');
$stmt->execute([$orderId]);
$order = $stmt->fetch();
$stmt->closeCursor();
if ($user['role'] === 'farmer' && (!$order || !orderHoldsGoodsOf($pdo, $orderId, $user['id']))) {
    $pdo->rollBack();
    sendJsonResponse(false, null, 'You can book a truck only for an order with your goods in it.', 403);
}
if (!$order || !in_array($order['order_status'], ['confirmed', 'processing'], true)) {
    $pdo->rollBack();
    sendJsonResponse(false, null, $order ? "An order that is {$order['order_status']} cannot be put on a truck." : 'Order not found.', $order ? 409 : 404);
}

if ($target === null) {
    // The coldest storage temperature among the lots on board.
    $stmt = $pdo->prepare('SELECT MIN(p.storage_temp_celsius) FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ?');
    $stmt->execute([$orderId]);
    $coldest = $stmt->fetchColumn();
    $target = $coldest !== null && $coldest !== false ? (float)$coldest : null;
}

$insert = $pdo->prepare(
    "INSERT INTO logistics_shipments (tracking_code, order_id, supplier_id, vehicle_number, driver_name, driver_phone,
        temperature_celsius, target_temp_celsius, origin_hub, destination_hub, status, estimated_delivery)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?)"
);
for ($try = 0; ; $try++) {
    $trackingCode = 'TRK-' . ($target !== null && $target >= 15 ? 'DRY' : 'COLD') . '-' . date('Y') . '-' . random_int(10000, 99999);
    try {
        $insert->execute([
            $trackingCode, $orderId, $supplierId, $vehicle ?: null, $driver ?: null, $driverPhone ?: null,
            $reading, $target, $origin, $destination, $eta->format('Y-m-d H:i:s')
        ]);
        break;
    } catch (PDOException $e) {
        if ($e->getCode() === '23000' && str_contains($e->getMessage(), 'order_id')) {
            $pdo->rollBack();
            sendJsonResponse(false, null, 'This order already has a truck.', 409);
        }
        if ($e->getCode() !== '23000' || $try >= 5) {
            throw $e;
        }
    }
}
$id = (int)$pdo->lastInsertId();
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'SHIPMENT_ASSIGNED', [
    'shipment_id' => $id, 'tracking_code' => $trackingCode, 'order_number' => $order['order_number']
]);
sendJsonResponse(true, [
    'id'                  => $id,
    'tracking_code'       => $trackingCode,
    'order_id'            => $orderId,
    'target_temp_celsius' => $target,
    'status'              => 'assigned'
], "Trip {$trackingCode} assigned.", 201);
