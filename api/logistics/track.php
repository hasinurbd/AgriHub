<?php
/* GET /logistics/track.php?code=TRK-COLD-2026-8812: public. Also takes an order number. Shows the trip and the lots on board,
   not the buyer, the price or the driver's phone number. Invoice numbers run in sequence, so they work only for
   the signed-in buyer of that order and for admins. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('GET');

$code = strtoupper(textField($_GET, 'code'));
if ($code === '' || strlen($code) > 60) {
    sendJsonResponse(false, null, 'Enter a tracking code, order number or invoice number.', 422);
}
limitRate('track', clientIp(), 60, 60);

$column = str_starts_with($code, 'INV-') ? 'o.invoice_number' : (str_contains($code, '-ORD-') ? 'o.order_number' : 's.tracking_code');
$pdo = Database::getConnection();
$stmt = $pdo->prepare(
    "SELECT s.*, o.order_number, o.buyer_id, c.full_name AS carrier_name, c.business_name AS carrier_fleet
     FROM logistics_shipments s
     INNER JOIN orders o ON o.id = s.order_id
     INNER JOIN users c ON c.id = s.supplier_id
     WHERE {$column} = ?"
);
$stmt->execute([$code]);
$trip = $stmt->fetch();
$member = $trip && str_starts_with($code, 'INV-') ? currentMember() : null;
if (!$trip || (str_starts_with($code, 'INV-') && (!$member || ($member['role'] !== 'admin' && $member['id'] !== (int)$trip['buyer_id'])))) {
    sendJsonResponse(false, null, 'No trip has that number. An invoice number works only when its buyer is signed in.', 404);
}

$stmt = $pdo->prepare(
    'SELECT oi.quantity, p.unit_type, p.title, p.batch_number, p.harvest_date, p.storage_temp_celsius, p.is_organic,
        f.full_name, f.business_name, f.address, f.is_verified
     FROM order_items oi
     INNER JOIN products p ON p.id = oi.product_id
     INNER JOIN users f ON f.id = p.farmer_id
     WHERE oi.order_id = ? ORDER BY oi.id'
);
$stmt->execute([$trip['order_id']]);

sendJsonResponse(true, [
    'tracking_code'       => $trip['tracking_code'],
    'order_number'        => $trip['order_number'],
    'status'              => $trip['status'],
    'temperature_celsius' => $trip['temperature_celsius'] !== null ? (float)$trip['temperature_celsius'] : null,
    'target_temp_celsius' => $trip['target_temp_celsius'] !== null ? (float)$trip['target_temp_celsius'] : null,
    'origin_hub'          => $trip['origin_hub'],
    'destination_hub'     => $trip['destination_hub'],
    'carrier'             => $trip['carrier_fleet'] ?: $trip['carrier_name'],
    'vehicle_number'      => $trip['vehicle_number'],
    'driver_name'         => $trip['driver_name'],
    'dispatched_at'       => $trip['dispatched_at'],
    'estimated_delivery'  => $trip['estimated_delivery'],
    'delivered_at'        => $trip['delivered_at'],
    'checkpoints'         => checkpointsFor($pdo, [(int)$trip['id']])[(int)$trip['id']] ?? [],
    'produce_batches'     => array_map(fn($i) => [
        'produce_title'        => $i['title'],
        'batch_number'         => $i['batch_number'],
        'quantity'             => (float)$i['quantity'],
        'unit_type'            => $i['unit_type'],
        'harvest_date'         => $i['harvest_date'],
        'storage_temp_celsius' => $i['storage_temp_celsius'] !== null ? (float)$i['storage_temp_celsius'] : null,
        'is_organic'           => (bool)$i['is_organic'],
        'farmer'               => [
            'name'        => $i['full_name'],
            'farm'        => $i['business_name'],
            'location'    => $i['address'],
            'is_verified' => (bool)$i['is_verified']
        ]
    ], $stmt->fetchAll())
], 'Trip found.');
