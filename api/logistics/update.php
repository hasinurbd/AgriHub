<?php
/* POST /logistics/update.php {shipment_id, status?, temperature_celsius?, checkpoint_location?, checkpoint_note?}
   The assigned carrier or an admin. Leaving marks the order shipped, arriving marks it delivered. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('POST', 'PATCH');

$user = requireRole('supplier', 'admin');
requireVerified($user);
$input = getJsonInput();
$shipmentId = (int)($input['shipment_id'] ?? 0);
$status = textField($input, 'status');
$temperature = numberField($input, 'temperature_celsius');
$location = textField($input, 'checkpoint_location');
$note = textField($input, 'checkpoint_note');

$errors = [];
if ($shipmentId <= 0) {
    $errors[] = 'Choose a trip.';
}
if ($status !== '' && !in_array($status, SHIPMENT_STATUSES, true)) {
    $errors[] = 'Unknown trip status.';
}
if ($temperature !== null && ($temperature < -40 || $temperature > 60)) {
    $errors[] = 'The temperature must be between -40°C and 60°C.';
}
if (mb_strlen($location) > 150 || mb_strlen($note) > 255) {
    $errors[] = 'One of the fields is too long.';
}
if (!$errors && $status === '' && $temperature === null && $location === '') {
    $errors[] = 'There is nothing to update.';
}
if ($errors) {
    failValidation($errors);
}

$pdo = Database::getConnection();
$pdo->beginTransaction();
// Order first, then trip: the same lock order as orders/update_status.php.
$stmt = $pdo->prepare('SELECT o.* FROM orders o WHERE o.id = (SELECT order_id FROM logistics_shipments WHERE id = ?) FOR UPDATE');
$stmt->execute([$shipmentId]);
$order = $stmt->fetch();
$stmt->closeCursor();
$stmt = $pdo->prepare('SELECT * FROM logistics_shipments WHERE id = ? FOR UPDATE');
$stmt->execute([$shipmentId]);
$trip = $stmt->fetch();
$stmt->closeCursor();

if (!$trip || !$order || ($user['role'] === 'supplier' && (int)$trip['supplier_id'] !== $user['id'])) {
    $pdo->rollBack();
    sendJsonResponse(false, null, 'This trip is not on your list.', $user['role'] === 'admin' ? 404 : 403);
}
$status = $status ?: $trip['status'];
if ($status !== $trip['status'] && !in_array($status, SHIPMENT_NEXT[$trip['status']], true)) {
    $pdo->rollBack();
    $words = fn($s) => str_replace('_', ' ', $s);
    sendJsonResponse(false, ['current_status' => $trip['status']], "A trip that is {$words($trip['status'])} cannot become {$words($status)}.", 409);
}

$moving = $status !== 'assigned';
$pdo->prepare(
    'UPDATE logistics_shipments SET status = ?, temperature_celsius = COALESCE(?, temperature_celsius),
        dispatched_at = IF(?, COALESCE(dispatched_at, NOW()), dispatched_at),
        delivered_at = IF(?, COALESCE(delivered_at, NOW()), delivered_at)
     WHERE id = ?'
)->execute([$status, $temperature, $moving ? 1 : 0, $status === 'delivered' ? 1 : 0, $shipmentId]);

if ($location !== '') {
    $pdo->prepare('INSERT INTO shipment_checkpoints (shipment_id, recorded_at, location, note, temperature_celsius) VALUES (?, NOW(), ?, ?, ?)')
        ->execute([$shipmentId, $location, $note ?: null, $temperature]);
}

$orderStatus = orderStatusFor($status, $order['order_status']);
if ($orderStatus) {
    moveOrder($pdo, $order, $orderStatus);
    $order['order_status'] = $orderStatus;
}
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'SHIPMENT_UPDATED', array_filter([
    'shipment_id' => $shipmentId, 'tracking_code' => $trip['tracking_code'], 'status' => $status,
    'temperature' => $temperature, 'location' => $location ?: null
], fn($v) => $v !== null));
sendJsonResponse(true, [
    'shipment_id'  => $shipmentId,
    'status'       => $status,
    'order_status' => $order['order_status'],
    'temperature'  => $temperature ?? ($trip['temperature_celsius'] !== null ? (float)$trip['temperature_celsius'] : null)
], 'Trip updated.');
