<?php
/* POST /logistics/last_stop.php: an admin corrects or removes the newest stop of a trip.
   {shipment_id, recorded_at, location, note, temperature_celsius} or {shipment_id, recorded_at, remove: true}
   recorded_at is that stop's time as logistics/index.php sent it. The trip and order status stay as they are. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('POST');

$admin = requireRole('admin');
$input = getJsonInput();
$shipmentId = (int)($input['shipment_id'] ?? 0);
$recordedAt = textField($input, 'recorded_at');
$remove = ($input['remove'] ?? false) === true;
$location = textField($input, 'location');
$note = textField($input, 'note');
$temperature = numberField($input, 'temperature_celsius');

$errors = [];
if ($shipmentId <= 0 || $recordedAt === '') {
    $errors[] = 'Choose a trip and its newest stop.';
}
if (!$remove) {
    if ($location === '') {
        $errors[] = 'Enter where the stop was.';
    }
    if (mb_strlen($location) > 150 || mb_strlen($note) > 255) {
        $errors[] = 'One of the fields is too long.';
    }
    if ($temperature === null && !in_array($input['temperature_celsius'] ?? null, [null, ''], true)) {
        $errors[] = 'The temperature is not a number.';
    }
    if ($temperature !== null && ($temperature < -40 || $temperature > 60)) {
        $errors[] = 'The temperature must be between -40°C and 60°C.';
    }
}
if ($errors) {
    failValidation($errors);
}

$pdo = Database::getConnection();
$pdo->beginTransaction();
$refuse = function (string $message, int $status) use ($pdo): void {
    $pdo->rollBack();
    sendJsonResponse(false, null, $message, $status);
};
// logistics/update.php holds the same lock while it adds a stop.
$stmt = $pdo->prepare('SELECT tracking_code FROM logistics_shipments WHERE id = ? FOR UPDATE');
$stmt->execute([$shipmentId]);
$trackingCode = $stmt->fetchColumn();
$stmt->closeCursor();
if ($trackingCode === false) {
    $refuse('Trip not found.', 404);
}

$stmt = $pdo->prepare('SELECT * FROM shipment_checkpoints WHERE shipment_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 2');
$stmt->execute([$shipmentId]);
$stops = $stmt->fetchAll();
if (!$stops || $stops[0]['recorded_at'] !== $recordedAt) {
    $refuse('Another stop was written since. Read the records again.', 409);
}
$stop = $stops[0];
if ($remove) {
    if (count($stops) < 2) {
        $refuse('The only stop of a trip cannot be removed. Correct it instead.', 422);
    }
    $pdo->prepare('DELETE FROM shipment_checkpoints WHERE id = ?')->execute([$stop['id']]);
} else {
    $pdo->prepare('UPDATE shipment_checkpoints SET location = ?, note = ?, temperature_celsius = ? WHERE id = ?')
        ->execute([$location, $note ?: null, $temperature, $stop['id']]);
}

$stmt = $pdo->prepare(
    'SELECT temperature_celsius FROM shipment_checkpoints
     WHERE shipment_id = ? AND temperature_celsius IS NOT NULL ORDER BY recorded_at DESC, id DESC LIMIT 1'
);
$stmt->execute([$shipmentId]);
$latest = $stmt->fetchColumn();
$latest = $latest !== false ? (float)$latest : null;
$pdo->prepare('UPDATE logistics_shipments SET temperature_celsius = ? WHERE id = ?')->execute([$latest, $shipmentId]);
$pdo->commit();

recordAuditLog($pdo, $admin['id'], $remove ? 'SHIPMENT_STOP_REMOVED' : 'SHIPMENT_STOP_CORRECTED', [
    'shipment_id'   => $shipmentId,
    'tracking_code' => $trackingCode,
    'location'      => $remove ? $stop['location'] : $location,
    'temperature'   => $remove ? ($stop['temperature_celsius'] !== null ? (float)$stop['temperature_celsius'] : null) : $temperature
]);
sendJsonResponse(true, ['shipment_id' => $shipmentId, 'temperature' => $latest], $remove ? 'Stop removed.' : 'Stop corrected.');
