<?php
/* GET /orders/index.php: buyers see their own orders, farmers the ones holding their lots (their lines only),
   carriers the ones they carry, admins all. A verified carrier also sees orders waiting for a truck, without
   the buyer, the address or the prices until the trip is theirs. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/places.php';
requireMethod('GET');

$user = requireAuth();
$pdo = Database::getConnection();
$role = $user['role'];

$scope = [
    'admin'    => '1 = 1',
    'buyer'    => 'o.buyer_id = ?',
    'farmer'   => 'EXISTS (SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.farmer_id = ?)',
    'supplier' => 'EXISTS (SELECT 1 FROM logistics_shipments s WHERE s.order_id = o.id AND s.supplier_id = ?)'
][$role];
if ($role === 'supplier' && $user['is_verified']) {
    $scope .= " OR (o.order_status IN ('confirmed', 'processing') AND NOT EXISTS (SELECT 1 FROM logistics_shipments s2 WHERE s2.order_id = o.id))";
}

$stmt = $pdo->prepare(
    "SELECT o.*, u.full_name AS buyer_name, u.business_name AS buyer_business_name, u.email AS buyer_email, u.phone AS buyer_phone,
        EXISTS (SELECT 1 FROM logistics_shipments t WHERE t.order_id = o.id) AS has_trip
     FROM orders o INNER JOIN users u ON u.id = o.buyer_id
     WHERE {$scope} ORDER BY o.id DESC"
);
$stmt->execute($role === 'admin' ? [] : [$user['id']]);
$orders = $stmt->fetchAll();
if (!$orders) {
    sendJsonResponse(true, [], 'No orders yet.');
}

$ids = array_column($orders, 'id');
$itemSql = 'SELECT oi.*, p.title, p.batch_number, p.unit_type, p.storage_temp_celsius, p.farmer_id, f.full_name AS farmer_name, f.address AS farmer_address
    FROM order_items oi
    INNER JOIN products p ON p.id = oi.product_id
    INNER JOIN users f ON f.id = p.farmer_id
    WHERE oi.order_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')';
if ($role === 'farmer') {
    $itemSql .= ' AND p.farmer_id = ?';
    $ids[] = $user['id'];
}
$stmt = $pdo->prepare($itemSql . ' ORDER BY oi.id');
$stmt->execute($ids);
$items = [];
$goods = [];
foreach ($stmt->fetchAll() as $i) {
    $goods[$i['order_id']][] = [
        'product_id'           => (int)$i['product_id'],
        'title'                => $i['title'],
        'batch_number'         => $i['batch_number'],
        'quantity'             => (float)$i['quantity'],
        'unit_type'            => $i['unit_type'],
        'storage_temp_celsius' => $i['storage_temp_celsius'] !== null ? (float)$i['storage_temp_celsius'] : null,
        'pickup_district'      => districtOf($i['farmer_address'])
    ];
    $items[$i['order_id']][] = [
        'id'                   => (int)$i['id'],
        'product_id'           => (int)$i['product_id'],
        'title'                => $i['title'],
        'batch_number'         => $i['batch_number'],
        'quantity'             => (float)$i['quantity'],
        'unit_type'            => $i['unit_type'],
        'unit_price'           => (float)$i['unit_price'],
        'subtotal'             => (float)$i['subtotal'],
        'line_total'           => (float)$i['subtotal'],
        'storage_temp_celsius' => $i['storage_temp_celsius'] !== null ? (float)$i['storage_temp_celsius'] : null,
        'farmer'               => ['id' => (int)$i['farmer_id'], 'name' => $i['farmer_name']]
    ];
}

$openRun = function (array $o) use ($goods): array {
    $lines = $goods[$o['id']] ?? [];
    $toKg = ['kg' => 1, 'ton' => 1000];
    $weighed = array_filter($lines, fn($l) => isset($toKg[$l['unit_type']]));
    $temps = array_filter(array_column($lines, 'storage_temp_celsius'), fn($t) => $t !== null);
    $district = districtOf($o['delivery_address']);
    return [
        'id'                   => (int)$o['id'],
        'order_number'         => $o['order_number'],
        'order_status'         => $o['order_status'],
        'needs_carrier'        => true,
        'buyer'                => null,
        'delivery_zone'        => $o['delivery_zone'],
        'delivery_address'     => $district ?? '',
        'delivery_district'    => $district,
        'pickup_districts'     => array_values(array_unique(array_filter(array_column($lines, 'pickup_district')))),
        // Unknown when part of the load is counted in bags, crates or boxes.
        'weight_kg'            => $lines && count($weighed) === count($lines)
            ? round(array_sum(array_map(fn($l) => $l['quantity'] * $toKg[$l['unit_type']], $lines)), 2) : null,
        'storage_temp_celsius' => $temps ? min($temps) : null,
        'created_at'           => $o['created_at'],
        'updated_at'           => $o['updated_at'],
        'items'                => $lines
    ];
};

sendJsonResponse(true, array_map(fn($o) => $role === 'supplier' && !$o['has_trip'] ? $openRun($o) : [
    'id'               => (int)$o['id'],
    'order_number'     => $o['order_number'],
    'invoice_number'   => $o['invoice_number'],
    'buyer'            => [
        'id'            => (int)$o['buyer_id'],
        'name'          => $o['contact_name'] ?: $o['buyer_name'],
        'business_name' => $o['buyer_business_name'],
        'email'         => $o['buyer_email'],
        'phone'         => $o['contact_phone'] ?: $o['buyer_phone']
    ],
    'subtotal'         => (float)$o['subtotal'],
    'discount_amount'  => (float)$o['discount_amount'],
    'coupon_code'      => $o['coupon_code'],
    'shipping_fee'     => (float)$o['shipping_fee'],
    'tax_amount'       => (float)$o['tax_amount'],
    'total_amount'     => (float)$o['total_amount'],
    'delivery_zone'    => $o['delivery_zone'],
    'payment_method'   => $o['payment_method'],
    'payment_status'   => $o['payment_status'],
    'order_status'     => $o['order_status'],
    'delivery_address' => $o['delivery_address'],
    'notes'            => $o['notes'],
    'created_at'       => $o['created_at'],
    'updated_at'       => $o['updated_at'],
    'items'            => $items[$o['id']] ?? []
], $orders), 'Orders.');
