<?php
/*
 * POST /orders/create.php
 * {items: [{product_id, quantity}], delivery_address, delivery_zone?, coupon_code?, payment_method?,
 *  contact_name?, contact_phone?, notes?}
 * Prices come from the database and the sums from helpers/pricing.php; nothing priced by the browser is used.
 */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/pricing.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('POST');

$user = requireRole('buyer', 'admin');
$input = getJsonInput();
$pdo = Database::getConnection();

$buyerId = $user['role'] === 'admin' && !empty($input['buyer_id']) ? (int)$input['buyer_id'] : $user['id'];
$address = textField($input, 'delivery_address');
$notes = textField($input, 'notes');
$zone = textField($input, 'delivery_zone', 'dhaka');
$method = textField($input, 'payment_method', 'cod');
$contactName = textField($input, 'contact_name');
$contactPhone = textField($input, 'contact_phone');

// The same lot twice becomes one line; ids are sorted so two orders always lock rows in the same order.
$wanted = [];
$errors = [];
foreach (is_array($input['items'] ?? null) ? $input['items'] : [] as $item) {
    $id = is_array($item) ? (int)($item['product_id'] ?? 0) : 0;
    $quantity = is_array($item) ? numberField($item, 'quantity') : null;
    if ($id <= 0 || $quantity === null || $quantity < 0.01 || $quantity > 9999999) {
        $errors[] = 'Every item needs a lot and a quantity above zero.';
        break;
    }
    $wanted[$id] = round(($wanted[$id] ?? 0) + $quantity, 2);
}
ksort($wanted);

if (!$errors && (!$wanted || count($wanted) > 50)) {
    $errors[] = $wanted ? 'An order can hold up to 50 lots.' : 'Add at least one lot to the order.';
}
if (mb_strlen($address) < 5 || mb_strlen($address) > 500) {
    $errors[] = 'Enter the delivery address.';
}
if (!isset(DELIVERY_FEES[$zone])) {
    $errors[] = 'Choose Dhaka or regional delivery.';
}
if (!in_array($method, PAYMENT_METHODS, true)) {
    $errors[] = 'Choose a payment method.';
}
if (mb_strlen($notes) > 1000 || mb_strlen($contactName) > 150 || strlen($contactPhone) > 25) {
    $errors[] = 'One of the fields is too long.';
}
if ($errors) {
    failValidation($errors);
}
if ($buyerId !== $user['id']) {
    $check = $pdo->prepare("SELECT 1 FROM users WHERE id = ? AND role = 'buyer'");
    $check->execute([$buyerId]);
    if (!$check->fetch()) {
        failValidation(['Choose a buyer from the list.']);
    }
}

$pdo->beginTransaction();
$refuse = function (string $message, int $status = 409) use ($pdo): void {
    $pdo->rollBack();
    sendJsonResponse(false, null, $message, $status);
};

$lock = $pdo->prepare('SELECT * FROM products WHERE id = ? FOR UPDATE');
$deduct = $pdo->prepare('UPDATE products SET quantity_available = ?, status = ? WHERE id = ?');
$lines = [];
foreach ($wanted as $id => $quantity) {
    $lock->execute([$id]);
    $product = $lock->fetch();
    $lock->closeCursor();
    if (!$product || $product['status'] === 'archived') {
        $refuse('One of these lots is no longer for sale.', 404);
    }
    $available = (float)$product['quantity_available'];
    if ($available < $quantity) {
        $refuse($available > 0
            ? "Only {$available} {$product['unit_type']} of {$product['title']} is left."
            : "{$product['title']} has sold out.");
    }
    if ($product['expiry_date'] && $product['expiry_date'] < date('Y-m-d')) {
        $refuse("{$product['title']} is past its best-before date.");
    }
    $left = round($available - $quantity, 2);
    $deduct->execute([$left, stockStatus($left, $product['status']), $id]);
    $lines[] = [
        'product_id'   => $id,
        'title'        => $product['title'],
        'batch_number' => $product['batch_number'],
        'unit_type'    => $product['unit_type'],
        'unit_price'   => (float)$product['unit_price'],
        'quantity'     => $quantity
    ];
}

$priced = calculateOrderBreakdown($lines, textField($input, 'coupon_code'), $zone);
if ($priced['coupon_error']) {
    $refuse($priced['coupon_error'], 422);
}

$payment = 'pending';
$insert = $pdo->prepare(
    "INSERT INTO orders (order_number, buyer_id, contact_name, contact_phone, delivery_zone, subtotal, discount_amount,
        coupon_code, shipping_fee, tax_amount, total_amount, payment_method, payment_status, order_status, delivery_address, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?, ?)"
);
for ($try = 0; ; $try++) {
    $orderNumber = 'AGRI-ORD-' . date('Y') . '-' . random_int(10000, 99999);
    try {
        $insert->execute([
            $orderNumber, $buyerId, $contactName ?: null, $contactPhone ?: null, $zone,
            $priced['subtotal'], $priced['discount_amount'], $priced['coupon_code'], $priced['shipping_fee'],
            $priced['tax_amount'], $priced['total_amount'], $method, $payment, $address, $notes ?: null
        ]);
        break;
    } catch (PDOException $e) {
        // The number was taken; draw another.
        if ($e->getCode() !== '23000' || $try >= 5) {
            throw $e;
        }
    }
}
$orderId = (int)$pdo->lastInsertId();
$invoiceNumber = 'INV-' . date('Y') . '-' . str_pad((string)$orderId, 4, '0', STR_PAD_LEFT);
$pdo->prepare('UPDATE orders SET invoice_number = ? WHERE id = ?')->execute([$invoiceNumber, $orderId]);

$insertItem = $pdo->prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)');
foreach ($lines as $i => $line) {
    $lines[$i]['subtotal'] = $priced['line_totals'][$i];
    $insertItem->execute([$orderId, $line['product_id'], $line['quantity'], $line['unit_price'], $priced['line_totals'][$i]]);
}
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'ORDER_CREATED', [
    'order_id' => $orderId, 'order_number' => $orderNumber, 'total_amount' => $priced['total_amount'], 'items_count' => count($lines)
]);

unset($priced['line_totals'], $priced['coupon_error']);
sendJsonResponse(true, [
    'order_id'         => $orderId,
    'order_number'     => $orderNumber,
    'invoice_number'   => $invoiceNumber,
    'delivery_zone'    => $zone,
    'delivery_address' => $address,
    'payment_method'   => $method,
    'payment_status'   => $payment,
    'order_status'     => 'placed',
    'created_at'       => date('Y-m-d H:i:s'),
    'items'            => $lines
] + $priced, "Order {$orderNumber} placed.", 201);
