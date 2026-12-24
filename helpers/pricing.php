<?php
/**
 * The same sums as src/utils/pricing.ts. Change both together;
 * scripts/check-pricing.mjs compares them.
 */

const FREE_SHIPPING_THRESHOLD = 100000;
const STANDARD_TAX_RATE = 0.05;
const DELIVERY_FEES = ['dhaka' => 450, 'regional' => 850];
const PAYMENT_METHODS = ['bkash_nagad', 'bank_escrow', 'cod'];

/** 14 significant digits first, which drops binary noise, then halves upwards. */
function roundCurrency(float $value): float {
    return is_finite($value) ? floor((float)sprintf('%.13e', $value * 100) + 0.5) / 100 : 0.0;
}

/** @return array{code:string,applied:bool,discount:float,free_shipping:bool,error:?string} */
function evaluateCoupon(string $rawCode, float $subtotal): array {
    $code = strtoupper(trim($rawCode));
    $result = ['code' => $code, 'applied' => false, 'discount' => 0.0, 'free_shipping' => false, 'error' => null];
    switch ($code) {
        case '':
            return $result;
        case 'AGRI10':
            if ($subtotal <= 0) {
                return ['error' => 'Add a lot first, then apply AGRI10.'] + $result;
            }
            return ['applied' => true, 'discount' => min(15000.0, roundCurrency($subtotal * 0.1))] + $result;
        case 'FRESH500':
            if ($subtotal < 2500) {
                return ['error' => 'FRESH500 needs at least BDT 2,500 of produce.'] + $result;
            }
            return ['applied' => true, 'discount' => 500.0] + $result;
        case 'FREESHIP':
            return ['applied' => true, 'free_shipping' => true] + $result;
    }
    return ['error' => 'We don’t recognise that code. Try AGRI10, FRESH500 or FREESHIP.'] + $result;
}

/** @param array<array{unit_price:float,quantity:float}> $lines */
function calculateOrderBreakdown(array $lines, string $couponCode = '', string $deliveryZone = 'dhaka'): array {
    $lineTotals = [];
    $subtotal = 0.0;
    foreach ($lines as $line) {
        $total = roundCurrency(roundCurrency(max(0.0, (float)$line['unit_price'])) * max(0.0, (float)$line['quantity']));
        $lineTotals[] = $total;
        $subtotal += $total;
    }
    $subtotal = roundCurrency($subtotal);

    $coupon = evaluateCoupon($couponCode, $subtotal);
    $discount = roundCurrency(min($subtotal, $coupon['discount']));
    $free = $subtotal <= 0 || $coupon['free_shipping'] || $subtotal >= FREE_SHIPPING_THRESHOLD;
    $shipping = $free ? 0.0 : (float)(DELIVERY_FEES[$deliveryZone] ?? DELIVERY_FEES['regional']);
    $tax = roundCurrency(max(0.0, roundCurrency($subtotal - $discount)) * STANDARD_TAX_RATE);

    return [
        'line_totals'     => $lineTotals,
        'subtotal'        => $subtotal,
        'discount_amount' => $discount,
        'shipping_fee'    => $shipping,
        'tax_amount'      => $tax,
        'total_amount'    => roundCurrency(max(0.0, $subtotal - $discount + $shipping + $tax)),
        'coupon_code'     => $coupon['applied'] ? $coupon['code'] : null,
        'coupon_error'    => $coupon['error']
    ];
}
