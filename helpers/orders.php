<?php
/* Order and shipment rules shared by the order and logistics endpoints. */

require_once __DIR__ . '/catalog.php';

const ORDER_STATUSES = ['placed', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
const SHIPMENT_STATUSES = ['assigned', 'dispatched', 'in_transit', 'customs_inspection', 'arrived', 'delivered', 'delayed'];

/* The same steps as ORDER_NEXT and SHIPMENT_NEXT in src/lib/orderFlow.ts. */
const ORDER_NEXT = [
    'placed'     => ['confirmed', 'cancelled'],
    'confirmed'  => ['processing', 'cancelled'],
    'processing' => ['shipped', 'cancelled'],
    'shipped'    => ['delivered'],
    'delivered'  => [],
    'cancelled'  => []
];
const SHIPMENT_NEXT = [
    'assigned'           => ['dispatched', 'in_transit'],
    'dispatched'         => ['in_transit', 'delayed', 'arrived', 'delivered'],
    'in_transit'         => ['arrived', 'delivered', 'delayed', 'customs_inspection'],
    'customs_inspection' => ['in_transit', 'delayed', 'arrived'],
    'delayed'            => ['in_transit', 'arrived', 'delivered'],
    'arrived'            => ['delivered'],
    'delivered'          => []
];

/** The order status a trip's status implies, or null when the order stays as it is. */
function orderStatusFor(string $shipment, string $order): ?string {
    if ($order === 'cancelled' || $order === 'delivered') {
        return null;
    }
    if ($shipment === 'delivered') {
        return 'delivered';
    }
    return $shipment !== 'assigned' && $order !== 'shipped' ? 'shipped' : null;
}

/** Payment follows the goods: held once the seller confirms, paid on delivery, returned on cancellation. */
function paymentAfter(string $orderStatus, string $method, string $payment): string {
    if ($orderStatus === 'delivered') {
        return 'paid';
    }
    if ($orderStatus === 'cancelled') {
        return in_array($payment, ['escrow_held', 'paid'], true) ? 'refunded' : 'pending';
    }
    return $orderStatus !== 'placed' && $method !== 'cod' && $payment === 'pending' ? 'escrow_held' : $payment;
}

function orderHoldsGoodsOf(PDO $pdo, int $orderId, int $farmerId): bool {
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = ? AND p.farmer_id = ?');
    $stmt->execute([$orderId, $farmerId]);
    return (int)$stmt->fetchColumn() > 0;
}

/** Call inside a transaction with the order row locked. Puts stock back when the order is cancelled. */
function moveOrder(PDO $pdo, array $order, string $status): string {
    if ($status === 'cancelled') {
        $items = $pdo->prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id');
        $items->execute([$order['id']]);
        $lock = $pdo->prepare('SELECT quantity_available, status FROM products WHERE id = ? FOR UPDATE');
        $restore = $pdo->prepare('UPDATE products SET quantity_available = ?, status = ? WHERE id = ?');
        foreach ($items->fetchAll() as $item) {
            $lock->execute([$item['product_id']]);
            $product = $lock->fetch();
            $lock->closeCursor();
            $quantity = (float)$product['quantity_available'] + (float)$item['quantity'];
            $restore->execute([$quantity, stockStatus($quantity, $product['status']), $item['product_id']]);
        }
    }
    $payment = paymentAfter($status, $order['payment_method'], $order['payment_status']);
    $pdo->prepare('UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?')->execute([$status, $payment, $order['id']]);
    return $payment;
}

/** @param array<int> $shipmentIds */
function checkpointsFor(PDO $pdo, array $shipmentIds): array {
    if (!$shipmentIds) {
        return [];
    }
    $stmt = $pdo->prepare(
        'SELECT shipment_id, recorded_at, location, note, temperature_celsius FROM shipment_checkpoints
         WHERE shipment_id IN (' . implode(',', array_fill(0, count($shipmentIds), '?')) . ') ORDER BY recorded_at, id'
    );
    $stmt->execute($shipmentIds);
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $out[(int)$row['shipment_id']][] = [
            'time'                => $row['recorded_at'],
            'location'            => $row['location'],
            'note'                => $row['note'] ?? '',
            'temperature_celsius' => $row['temperature_celsius'] !== null ? (float)$row['temperature_celsius'] : null
        ];
    }
    return $out;
}
