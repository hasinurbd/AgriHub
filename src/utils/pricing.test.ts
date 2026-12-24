import { describe, expect, it } from 'vitest';
import type { OrderItem, ProductItem } from '../mockData';
import { SEED_ORDERS, SEED_PRODUCTS } from '../data/seedData';
import { matching, NO_FILTERS, readFilters, sorted, writeFilters } from '../components/market/filters';
import { buildInvoiceFromOrder, normalizeApiOrderToOrderItem } from './invoiceGenerator';
import { calculateOrderBreakdown, evaluateCoupon, roundCurrency, type CheckoutCartItem } from './pricing';
import { paginate } from './pdfExport';

const line = (unitPrice: number, quantity: number, productId = 1): CheckoutCartItem => ({
  productId, title: 'Bogura Red Tomatoes', batchNumber: 'B-1', farmerName: '', category: 'Vegetables', unitPrice, unitType: 'kg', quantity, maxAvailable: 9999, storageTempCelsius: 11, isOrganic: true
});
const price = (items: CheckoutCartItem[], couponCode = '', deliveryZone: 'dhaka' | 'regional' = 'dhaka') => calculateOrderBreakdown({ items, couponCode, deliveryZone });

describe('order totals', () => {
  it('prices the story order: 650 kg at 85', () => {
    expect(price([line(85, 650)])).toMatchObject({ subtotal: 55250, shipping: 450, discount: 0, tax: 2762.5, grandTotal: 58462.5 });
  });
  it('charges delivery by zone, and none from BDT 100,000', () => {
    expect(price([line(100, 10)], '', 'regional').shipping).toBe(850);
    expect(price([line(100, 999)]).shipping).toBe(450);
    expect(price([line(100, 1000)]).shipping).toBe(0);
  });
  it('costs nothing with an empty cart', () => {
    expect(price([])).toMatchObject({ subtotal: 0, shipping: 0, tax: 0, grandTotal: 0 });
  });
  it('rounds to the paisa without binary noise', () => {
    expect(roundCurrency(1.005)).toBe(1.01);
    expect(roundCurrency(NaN)).toBe(0);
    const b = price([line(33.33, 7), line(0.1, 3, 2)]);
    expect(b.grandTotal).toBe(roundCurrency(b.subtotal - b.discount + b.shipping + b.tax));
  });
});

describe('coupons', () => {
  it('AGRI10 takes 10% of the produce, never more than 15,000, before VAT', () => {
    expect(price([line(100, 100)], ' agri10 ')).toMatchObject({ couponApplied: true, discount: 1000, tax: 450, grandTotal: 9900 });
    expect(price([line(100, 5000)], 'AGRI10').discount).toBe(15000);
  });
  it('FRESH500 needs 2,500 of produce', () => {
    expect(price([line(1, 2499)], 'FRESH500')).toMatchObject({ couponApplied: false, discount: 0 });
    expect(price([line(1, 2499)], 'FRESH500').couponErrorEn).toBeTruthy();
    expect(price([line(1, 2500)], 'FRESH500')).toMatchObject({ couponApplied: true, discount: 500 });
  });
  it('FREESHIP takes off delivery only', () => {
    expect(price([line(100, 10)], 'FREESHIP', 'regional')).toMatchObject({ shipping: 0, discount: 0, grandTotal: 1050 });
  });
  it('refuses unknown codes in both languages', () => {
    const c = evaluateCoupon('NOPE', 5000);
    expect(c.applied).toBe(false);
    expect(c.errorEn && c.errorBn).toBeTruthy();
  });
});

describe('invoices', () => {
  it('repeat the totals the order was placed with', () => {
    for (const order of SEED_ORDERS) {
      const inv = buildInvoiceFromOrder(order);
      expect(inv.grandTotal).toBe(order.totalAmount);
      expect(roundCurrency(inv.subtotal - inv.discount + inv.shipping + inv.tax)).toBe(order.totalAmount);
      expect(roundCurrency(inv.items.reduce((s, i) => s + i.lineTotal, 0))).toBe(inv.subtotal);
    }
  });
  it('match checkout for every coupon and zone', () => {
    for (const zone of ['dhaka', 'regional'] as const) for (const code of ['', 'AGRI10', 'FRESH500', 'FREESHIP']) {
      const b = price([line(85, 137), line(162.75, 41, 2)], code, zone);
      const inv = buildInvoiceFromOrder({
        id: 1, orderNumber: 'AGRI-ORD-2026-099', buyerName: 'A', productTitle: 'x', batchNumber: 'x', unitPrice: 1, quantity: b.totalUnits, unitType: 'kg', items: b.items, subtotal: b.subtotal, shippingFee: b.shipping,
        discountAmount: b.discount, taxAmount: b.tax, totalAmount: b.grandTotal, paymentMethod: 'cod', paymentStatus: 'pending', orderStatus: 'placed', deliveryAddress: '', createdAt: '2026-12-24 10:00'
      } as OrderItem);
      expect(inv).toMatchObject({ subtotal: b.subtotal, shipping: b.shipping, discount: b.discount, tax: b.tax, grandTotal: b.grandTotal });
    }
  });
  it('keep the server’s snake_case figures instead of working them out again', () => {
    const o = normalizeApiOrderToOrderItem({ order_number: 'AGRI-ORD-2026-100', subtotal: 1000, shipping_fee: 0, discount_amount: 100, tax_amount: 45, total_amount: 945, items: [{ product_title: 'Guava', quantity: 10, unit_price: 100, subtotal: 1000 }] });
    expect(o).toMatchObject({ subtotal: 1000, shippingFee: 0, discountAmount: 100, taxAmount: 45, totalAmount: 945 });
    expect(buildInvoiceFromOrder(o).grandTotal).toBe(945);
  });
  it('split over pages without losing or repeating a row, and leave room for the totals', () => {
    for (let n = 0; n < 70; n++) {
      const pages = paginate(Array.from({ length: n }, (_, i) => i), 11, 17, 4);
      expect(pages.flat()).toEqual(Array.from({ length: n }, (_, i) => i));
      pages.forEach((p, i) => expect(p.length).toBeLessThanOrEqual((i ? 17 : 11) - (i === pages.length - 1 ? 4 : 0)));
      if (n) expect(pages.every((p) => p.length)).toBe(true);
    }
  });
});

describe('market filters', () => {
  const find = (query: string) => matching(SEED_PRODUCTS, readFilters(new URLSearchParams(query)));
  const all = SEED_PRODUCTS.filter((p: ProductItem) => p.quantityAvailable > 0);
  it('reads the addresses other pages link to', () => {
    expect(find('category=Vegetables').every((p) => p.category === 'Vegetables')).toBe(true);
    expect(find('organic=true').every((p) => p.isOrganic)).toBe(true);
    expect(find('search=tomato')).toHaveLength(2);
    expect(find('q=টমেটো')).toHaveLength(2);
    expect(find('q=ব্যাচ-নেই')).toHaveLength(0);
    expect(find('')).toHaveLength(all.length);
  });
  it('combines filters', () => {
    const lots = find('district=Bogura&max=100&fresh=3');
    expect(lots.length).toBeGreaterThan(0);
    expect(lots.every((p) => /Bogura/.test(p.farmLocation) && p.unitPrice <= 100)).toBe(true);
  });
  it('writes only what differs from a plain market', () => {
    const p = writeFilters(new URLSearchParams('search=a&sort=stock'), { q: 'rice', organic: true, sort: 'fresh', max: 90 });
    expect(p.toString()).toBe('q=rice&organic=true&max=90');
    expect(writeFilters(p, NO_FILTERS).toString()).toBe('');
  });
  it('sorts sold-out lots last', () => {
    const lots = sorted(SEED_PRODUCTS, 'price_asc');
    expect(lots[lots.length - 1].quantityAvailable).toBe(0);
    expect(lots[0].unitPrice).toBe(Math.min(...all.map((p) => p.unitPrice)));
  });
});
