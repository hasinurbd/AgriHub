<?php
/* GET /logistics/index.php: carriers see their trips, buyers and farmers the trips carrying their goods, admins all. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('GET');

$user = requireAuth();
$pdo = Database::getConnection();
$scope = [
    'admin'    => '1 = 1',
    'supplier' => 's.supplier_id = ?',
    'buyer'    => 'o.buyer_id = ?',
    'farmer'   => 'EXISTS (SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.farmer_id = ?)'
][$user['role']];

$stmt = $pdo->prepare(
    "SELECT s.*, o.order_number, o.order_status, c.full_name AS supplier_name, c.business_name AS supplier_fleet_name,
        (SELECT GROUP_CONCAT(CONCAT(p.title, ' (', TRIM(TRAILING '.' FROM TRIM(TRAILING '0' FROM oi.quantity)), ' ', p.unit_type, ')') ORDER BY oi.id SEPARATOR ', ')
         FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id) AS cargo
     FROM logistics_shipments s
     INNER JOIN orders o ON o.id = s.order_id
     INNER JOIN users c ON c.id = s.supplier_id
     WHERE {$scope} ORDER BY s.id DESC"
);
$stmt->execute($user['role'] === 'admin' ? [] : [$user['id']]);
$rows = $stmt->fetchAll();
$checkpoints = checkpointsFor($pdo, array_map('intval', array_column($rows, 'id')));

sendJsonResponse(true, array_map(fn($s) => [
    'id'                  => (int)$s['id'],
    'tracking_code'       => $s['tracking_code'],
    'order_id'            => (int)$s['order_id'],
    'order_number'        => $s['order_number'],
    'order_status'        => $s['order_status'],
    'cargo'               => $s['cargo'],
    'vehicle_number'      => $s['vehicle_number'],
    'driver_name'         => $s['driver_name'],
    'driver_phone'        => $s['driver_phone'],
    'temperature_celsius' => $s['temperature_celsius'] !== null ? (float)$s['temperature_celsius'] : null,
    'target_temp_celsius' => $s['target_temp_celsius'] !== null ? (float)$s['target_temp_celsius'] : null,
    'origin_hub'          => $s['origin_hub'],
    'destination_hub'     => $s['destination_hub'],
    'status'              => $s['status'],
    'dispatched_at'       => $s['dispatched_at'],
    'estimated_delivery'  => $s['estimated_delivery'],
    'delivered_at'        => $s['delivered_at'],
    'created_at'          => $s['created_at'],
    'updated_at'          => $s['updated_at'],
    'checkpoints'         => $checkpoints[(int)$s['id']] ?? [],
    'supplier'            => [
        'id'            => (int)$s['supplier_id'],
        'name'          => $s['supplier_name'],
        'business_name' => $s['supplier_fleet_name']
    ]
], $rows), 'Trips.');
