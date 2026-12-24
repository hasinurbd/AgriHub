<?php
/* GET /orders/index.php: buyers see their own orders, farmers the ones holding their lots (their lines only),
   carriers the ones they carry or could pick up, admins all. */

require_once __DIR__ . '/../../helpers/response.php';
requireMethod('GET');

$user = requireAuth();
$pdo = Database::getConnection();
$role = $user['role'];

$scope = [
    'admin'    => '1 = 1',
    'buyer'    => 'o.buyer_id = ?',
    'farmer'   => 'EXISTS (SELECT 1 FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = o.id AND p.farmer_id = ?)',
    'supplier' => "EXISTS (SELECT 1 FROM logistics_shipments s WHERE s.order_id = o.id AND s.supplier_id = ?)
                   OR (o.order_status IN ('confirmed', 'processing') AND NOT EXISTS (SELECT 1 FROM logistics_shipments s2 WHERE s2.order_id = o.id))"
][$role];

$stmt = $pdo->prepare(
    "SELECT o.*, u.full_name AS buyer_name, u.business_name AS buyer_business_name, u.email AS buyer_email, u.phone AS buyer_phone
     FROM orders o INNER JOIN users u ON u.id = o.buyer_id
     WHERE {$scope} ORDER BY o.id DESC"
);
$stmt->execute($role === 'admin' ? [] : [$user['id']]);
$orders = $stmt->fetchAll();
if (!$orders) {
    sendJsonResponse(true, [], 'No orders yet.');
}

$ids = array_column($orders, 'id');
$itemSql = 'SELECT oi.*, p.title, p.batch_number, p.unit_type, p.storage_temp_celsius, p.farmer_id, f.full_name AS farmer_name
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
foreach ($stmt->fetchAll() as $i) {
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

sendJsonResponse(true, array_map(fn($o) => [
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
