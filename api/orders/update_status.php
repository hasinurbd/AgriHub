<?php
/* POST /orders/update_status.php {order_id, status}
   Farmers confirm and prepare, the assigned carrier ships and delivers, buyers cancel before confirmation, admins may do any of these. */

require_once __DIR__ . '/../../helpers/response.php';
require_once __DIR__ . '/../../helpers/orders.php';
requireMethod('POST', 'PATCH');

$user = requireRole();
$input = getJsonInput();
$orderId = (int)($input['order_id'] ?? 0);
$status = textField($input, 'status');
if ($orderId <= 0 || !in_array($status, ORDER_STATUSES, true)) {
    sendJsonResponse(false, null, 'An order and one of these states are needed: ' . implode(', ', ORDER_STATUSES) . '.', 422);
}

$pdo = Database::getConnection();
$pdo->beginTransaction();
$stmt = $pdo->prepare('SELECT * FROM orders WHERE id = ? FOR UPDATE');
$stmt->execute([$orderId]);
$order = $stmt->fetch();
$stmt->closeCursor();

$allowed = false;
if ($order) {
    if ($user['role'] === 'admin') {
        $allowed = true;
    } elseif ($user['role'] === 'buyer') {
        $allowed = (int)$order['buyer_id'] === $user['id'] && $status === 'cancelled' && in_array($order['order_status'], ['placed', 'cancelled'], true);
    } elseif ($user['role'] === 'farmer' && in_array($status, ['confirmed', 'processing'], true)) {
        $own = $pdo->prepare('SELECT COUNT(*) FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? AND p.farmer_id = ?');
        $own->execute([$orderId, $user['id']]);
        $allowed = (int)$own->fetchColumn() > 0;
    } elseif ($user['role'] === 'supplier' && in_array($status, ['shipped', 'delivered'], true)) {
        $own = $pdo->prepare('SELECT COUNT(*) FROM logistics_shipments WHERE order_id = ? AND supplier_id = ?');
        $own->execute([$orderId, $user['id']]);
        $allowed = (int)$own->fetchColumn() > 0;
    }
}
if (!$order || !$allowed) {
    $pdo->rollBack();
    // The same answer for "not yours" and "not there", so order ids cannot be probed.
    sendJsonResponse(false, null, $user['role'] === 'admin' ? 'Order not found.' : 'You cannot make this change to the order.', $user['role'] === 'admin' ? 404 : 403);
}

$from = $order['order_status'];
if ($from === $status) {
    $pdo->rollBack();
    sendJsonResponse(true, ['order_id' => $orderId, 'status' => $status, 'payment_status' => $order['payment_status']], "The order is already {$status}.");
}
if (!in_array($status, ORDER_NEXT[$from], true)) {
    $pdo->rollBack();
    sendJsonResponse(false, ['current_status' => $from], "An order that is {$from} cannot become {$status}.", 409);
}

$payment = moveOrder($pdo, $order, $status);
if ($status === 'delivered') {
    $pdo->prepare("UPDATE logistics_shipments SET status = 'delivered', delivered_at = COALESCE(delivered_at, NOW()) WHERE order_id = ?")->execute([$orderId]);
} elseif ($status === 'shipped') {
    $pdo->prepare("UPDATE logistics_shipments SET status = 'dispatched', dispatched_at = COALESCE(dispatched_at, NOW()) WHERE order_id = ? AND status = 'assigned'")->execute([$orderId]);
} elseif ($status === 'cancelled') {
    // Nothing has left yet, so an assigned trip is simply taken off the carrier's list.
    $pdo->prepare("DELETE FROM logistics_shipments WHERE order_id = ? AND status = 'assigned'")->execute([$orderId]);
}
$pdo->commit();

recordAuditLog($pdo, $user['id'], 'ORDER_STATUS_UPDATED', [
    'order_id' => $orderId, 'order_number' => $order['order_number'], 'old_status' => $from, 'new_status' => $status
]);
sendJsonResponse(true, ['order_id' => $orderId, 'status' => $status, 'payment_status' => $payment], "Order {$order['order_number']} is now {$status}.");
