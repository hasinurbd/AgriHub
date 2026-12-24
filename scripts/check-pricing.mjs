/* Prices the same random carts with src/utils/pricing.ts and helpers/pricing.php and reports any difference.
   Run: npx tsx scripts/check-pricing.mjs (needs PHP on the path). */
import { execFileSync } from 'node:child_process';
import { calculateOrderBreakdown } from '../src/utils/pricing.ts';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const carts = Array.from({ length: 20000 }, () => ({
  lines: Array.from({ length: 1 + Math.floor(Math.random() * 5) }, () => ({
    unit_price: Math.round(Math.random() * pick([1000, 50000, 500000])) / 100,
    quantity: Math.round(Math.random() * pick([100, 5000, 200000])) / 100 + 0.01
  })),
  coupon: pick(['', 'AGRI10', 'fresh500 ', 'FREESHIP', 'NOPE']),
  zone: pick(['dhaka', 'regional'])
}));

const php = `require 'helpers/pricing.php';
echo json_encode(array_map(fn($c) => calculateOrderBreakdown($c['lines'], $c['coupon'], $c['zone']), json_decode(stream_get_contents(STDIN), true)));`;
const theirs = JSON.parse(execFileSync('php', ['-r', php], { input: JSON.stringify(carts), maxBuffer: 1 << 28, cwd: new URL('..', import.meta.url) }));

let wrong = 0;
carts.forEach((cart, i) => {
  const ours = calculateOrderBreakdown({
    items: cart.lines.map((l) => ({ productId: 1, title: '', batchNumber: '', unitType: 'kg', unitPrice: l.unit_price, quantity: l.quantity })),
    couponCode: cart.coupon,
    deliveryZone: cart.zone
  });
  const a = [ours.subtotal, ours.discount, ours.shipping, ours.tax, ours.grandTotal, ours.couponErrorEn ?? null, ...ours.items.map((x) => x.lineTotal)];
  const t = theirs[i];
  const b = [t.subtotal, t.discount_amount, t.shipping_fee, t.tax_amount, t.total_amount, t.coupon_error, ...t.line_totals];
  if (JSON.stringify(a) !== JSON.stringify(b) && wrong++ < 5) console.error(cart, a, b);
});
console.log(wrong ? `${wrong} of ${carts.length} carts differ` : `${carts.length} carts, all equal`);
process.exit(wrong ? 1 : 0);
