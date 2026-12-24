import { describe, expect, it } from 'vitest';
import {
  ORDER_NEXT, SHIPMENT_NEXT, StockError, canMoveOrder, canMoveShipment, checkStock, isWarm, linesOf,
  numberAfter, orderStatusFor, paymentAfter, stockAfter, stockStatus, type OrderStatus, type ShipmentStatus
} from './orderFlow';

const lot = { id: 1005, title: 'Bogura Red Tomatoes', quantityAvailable: 3320, unitType: 'kg', status: 'active' as const };

describe('order steps', () => {
  it('goes from placed to delivered one step at a time', () => {
    const path: OrderStatus[] = ['placed', 'confirmed', 'processing', 'shipped', 'delivered'];
    path.slice(1).forEach((to, i) => expect(canMoveOrder(path[i], to)).toBe(true));
    expect(canMoveOrder('placed', 'shipped')).toBe(false);
    expect(canMoveOrder('shipped', 'processing')).toBe(false);
  });
  it('can be cancelled only before the goods leave', () => {
    expect((Object.keys(ORDER_NEXT) as OrderStatus[]).filter((s) => canMoveOrder(s, 'cancelled'))).toEqual(['placed', 'confirmed', 'processing']);
  });
  it('ends at delivered or cancelled', () => {
    expect(ORDER_NEXT.delivered).toEqual([]);
    expect(ORDER_NEXT.cancelled).toEqual([]);
  });
  it('settles the money at the end', () => {
    expect(paymentAfter('delivered', 'escrow_held')).toBe('paid');
    expect(paymentAfter('cancelled', 'escrow_held')).toBe('refunded');
    expect(paymentAfter('cancelled', 'pending')).toBe('pending'); // nothing was paid, so nothing goes back
    expect(paymentAfter('shipped', 'pending')).toBe('pending');
  });
});

describe('shipment steps', () => {
  it('cannot be delivered before it leaves, and stays delivered', () => {
    expect(canMoveShipment('assigned', 'delivered')).toBe(false);
    expect(canMoveShipment('in_transit', 'delivered')).toBe(true);
    expect(SHIPMENT_NEXT.delivered).toEqual([]);
  });
  it('takes its order along', () => {
    expect(orderStatusFor('in_transit', 'processing')).toBe('shipped');
    expect(orderStatusFor('delivered', 'shipped')).toBe('delivered');
    expect(orderStatusFor('assigned', 'processing')).toBeNull();
    expect(orderStatusFor('in_transit', 'shipped')).toBeNull();
    expect(orderStatusFor('delivered', 'cancelled')).toBeNull();
  });
  it('is warm only on the road and past the margin', () => {
    const at = (status: ShipmentStatus, currentTempCelsius: number) => isWarm({ status, currentTempCelsius, targetTempCelsius: 4 }, 2);
    expect(at('delayed', 7.9)).toBe(true);
    expect(at('in_transit', 6)).toBe(false);
    expect(at('assigned', 20)).toBe(false);
    expect(at('delivered', 20)).toBe(false);
  });
});

describe('stock', () => {
  it('drops when ordered and returns when cancelled', () => {
    const left = stockAfter(lot.quantityAvailable, -650);
    expect(left).toBe(2670);
    expect(stockAfter(left, 650)).toBe(lot.quantityAvailable);
  });
  it('keeps two decimals and never goes below zero', () => {
    expect(stockAfter(0.3, -0.1)).toBe(0.2);
    expect(stockAfter(10, -25)).toBe(0);
  });
  it('is named by what is left', () => {
    expect(stockStatus(0, 'active', 200)).toBe('out_of_stock');
    expect(stockStatus(200, 'active', 200)).toBe('low_stock');
    expect(stockStatus(201, 'out_of_stock', 200)).toBe('active');
    expect(stockStatus(5000, 'archived', 200)).toBe('archived');
  });
  it('refuses more than a lot holds, adding up repeated lines', () => {
    expect(() => checkStock([{ lot, quantity: 3320 }])).not.toThrow();
    expect(() => checkStock([{ lot, quantity: 2000 }, { lot, quantity: 1321 }])).toThrow(StockError);
    expect(() => checkStock([{ lot: { ...lot, status: 'archived' }, quantity: 1 }])).toThrow(/no longer for sale/);
    expect(() => checkStock([{ quantity: 5 }])).not.toThrow();
  });
  it('reads the lines of an order, or the order itself when it has none', () => {
    expect(linesOf({ batchNumber: 'B-1', quantity: 5 })).toEqual([{ batchNumber: 'B-1', quantity: 5 }]);
  });
});

describe('order numbers', () => {
  it('follow the highest one used', () => {
    expect(numberAfter(['AGRI-ORD-2026-081', 'AGRI-ORD-2026-4410'], 2026)).toBe('AGRI-ORD-2026-4411');
    expect(numberAfter([], 2026)).toBe('AGRI-ORD-2026-081');
  });
});
