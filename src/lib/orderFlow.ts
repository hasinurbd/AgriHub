/* What happens to stock, money and trucks when an order moves. Every screen that places or
   moves an order goes through here, so the figures agree wherever they are read. The rules are
   plain functions; the functions that touch the device's records are at the end. */
import type { LogisticsShipment, OrderItem, ProductItem } from '../mockData';
import { localStamp } from '../utils/formatters';
import { readSettings } from './consoleSettings';
import { ensureOfflineDbSeeded, offlineDb, recordActivity, type OfflineOrder, type OfflineProduct, type OfflineShipment } from './offlineDb';

export type OrderStatus = OrderItem['orderStatus'];
export type ShipmentStatus = LogisticsShipment['status'];

/** The steps an order may take from where it is. */
export const ORDER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};

/** The steps a shipment may take from where it is. */
export const SHIPMENT_NEXT: Record<ShipmentStatus, ShipmentStatus[]> = {
  assigned: ['dispatched', 'in_transit'],
  dispatched: ['in_transit', 'delayed', 'arrived', 'delivered'],
  in_transit: ['arrived', 'delivered', 'delayed', 'customs_inspection'],
  customs_inspection: ['in_transit', 'delayed', 'arrived'],
  delayed: ['in_transit', 'arrived', 'delivered'],
  arrived: ['delivered'],
  delivered: []
};

const LEFT_THE_HUB: ShipmentStatus[] = ['dispatched', 'in_transit', 'customs_inspection', 'delayed', 'arrived'];

/* ---------- Rules ---------- */

export function canMoveOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_NEXT[from]?.includes(to) ?? false;
}

export function canMoveShipment(from: ShipmentStatus, to: ShipmentStatus): boolean {
  return SHIPMENT_NEXT[from]?.includes(to) ?? false;
}

export function stockStatus(quantity: number, current: ProductItem['status'] = 'active', lowStock = readSettings().lowStock): ProductItem['status'] {
  if (current === 'archived') return 'archived';
  if (quantity <= 0) return 'out_of_stock';
  return quantity <= lowStock ? 'low_stock' : 'active';
}

/** What a lot holds after goods leave (negative) or come back (positive). Never below zero. */
export function stockAfter(available: number, change: number): number {
  return Math.max(0, Math.round((available + change) * 100) / 100);
}

/** The same rule as paymentAfter() in helpers/orders.php. */
export function paymentAfter(next: OrderStatus, method: string | undefined, current: OrderItem['paymentStatus']): OrderItem['paymentStatus'] {
  if (next === 'delivered') return 'paid';
  if (next === 'cancelled') return current === 'escrow_held' || current === 'paid' ? 'refunded' : 'pending';
  return next !== 'placed' && method !== 'cod' && current === 'pending' ? 'escrow_held' : current;
}

/** The order status a shipment's status implies, or null when the order should stay as it is. */
export function orderStatusFor(shipment: ShipmentStatus, order: OrderStatus): OrderStatus | null {
  if (order === 'cancelled' || order === 'delivered') return null;
  if (shipment === 'delivered') return 'delivered';
  return LEFT_THE_HUB.includes(shipment) && order !== 'shipped' ? 'shipped' : null;
}

/** Warm: on the road and more than the allowed margin above target. */
export function isWarm(s: Pick<LogisticsShipment, 'status' | 'currentTempCelsius' | 'targetTempCelsius'>, margin = readSettings().warmMargin): boolean {
  return LEFT_THE_HUB.includes(s.status) && s.currentTempCelsius > s.targetTempCelsius + margin;
}

type Line = { productId?: number; batchNumber: string; quantity: number };

export function linesOf(order: Pick<OrderItem, 'items' | 'batchNumber' | 'quantity'>): Line[] {
  return order.items?.length ? order.items : [{ batchNumber: order.batchNumber, quantity: order.quantity }];
}

export function numberAfter(numbers: string[], year = new Date().getFullYear()): string {
  const used = numbers.map((n) => Number(/-(\d+)$/.exec(n)?.[1] ?? 0));
  return `AGRI-ORD-${year}-${String(Math.max(80, ...used) + 1).padStart(3, '0')}`;
}

/** Past its sell-by date. The day itself still counts, as on the server. */
export function pastSellBy(lot: Pick<ProductItem, 'expiryDate'>, today = localStamp().slice(0, 10)): boolean {
  return Boolean(lot.expiryDate) && lot.expiryDate!.slice(0, 10) < today;
}

/** Raised when a lot no longer holds what an order asks for. */
export class StockError extends Error {
  constructor(public title: string, public available: number, public unit: string) {
    super(available > 0 ? `${title}: only ${available} ${unit} left.` : `${title} is no longer for sale.`);
    this.name = 'StockError';
  }
}

/** Throws StockError for the first lot that is short. Two lines of the same lot are added up. */
export function checkStock(lines: { quantity: number; lot?: Pick<ProductItem, 'id' | 'title' | 'quantityAvailable' | 'unitType' | 'status' | 'expiryDate'> }[]): void {
  const wanted = new Map<number, number>();
  for (const { lot, quantity } of lines) {
    if (!lot) continue;
    const total = (wanted.get(lot.id) ?? 0) + quantity;
    wanted.set(lot.id, total);
    const available = lot.status === 'archived' || pastSellBy(lot) ? 0 : lot.quantityAvailable;
    if (total > available) throw new StockError(lot.title, available, lot.unitType);
  }
}

export function clock(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** A line for a shipment's log, stamped now. `temp` is the reading taken there. */
export function stopNow(location: string, note: string, temp?: number): LogisticsShipment['checkpoints'][number] {
  const line = { time: clock(), location, note, at: new Date().toISOString(), ...(temp === undefined ? {} : { temp }) };
  return line;
}

type Stop = LogisticsShipment['checkpoints'][number] & { temp?: number | null };

/**
 * A shipment with the newest line of its log rewritten, or taken off when `stop` is null. The reading shown for
 * the truck becomes the newest one left on the log. The status stays: a step that was taken is not undone here.
 */
export function withLastStop<S extends Pick<LogisticsShipment, 'checkpoints' | 'targetTempCelsius' | 'currentTempCelsius'>>(shipment: S, stop: { location: string; note: string; temp: number } | null): S {
  const log = shipment.checkpoints as Stop[];
  const before = log.slice(0, -1);
  const checkpoints: Stop[] = stop ? [...before, { ...log[log.length - 1], ...stop }] : before;
  const readings = checkpoints.map((c) => c.temp ?? /(-?\d+(?:\.\d+)?)\s*°C/.exec(c.note)?.[1]).filter((t) => t !== undefined && t !== null);
  return { ...shipment, checkpoints, currentTempCelsius: readings.length ? Number(readings[readings.length - 1]) : shipment.targetTempCelsius };
}

/* ---------- Records on this device ---------- */

async function lotFor(line: Line): Promise<OfflineProduct | undefined> {
  return (line.productId ? await offlineDb.products.get(line.productId) : undefined)
    ?? (await offlineDb.products.where('batchNumber').equals(line.batchNumber).first());
}

async function moveStock(order: OrderItem, direction: 1 | -1): Promise<void> {
  for (const line of linesOf(order)) {
    const lot = await lotFor(line);
    if (!lot) continue;
    const quantity = stockAfter(lot.quantityAvailable, direction * line.quantity);
    await offlineDb.products.update(lot.id, { quantityAvailable: quantity, status: stockStatus(quantity, lot.status), localUpdatedAt: new Date().toISOString() });
  }
}

/** A number no order on this device has used. */
export async function nextOrderNumber(): Promise<string> {
  await ensureOfflineDbSeeded();
  return numberAfter((await offlineDb.orders.toArray()).map((o) => o.orderNumber));
}

/**
 * Records a new order and takes its goods out of stock, in one transaction. Calling it again with
 * the same order changes nothing; a different order that was given the same number gets the next one. `checked` skips the stock check: a server already accepted it.
 */
export async function placeOrder(order: OrderItem, options: { checked?: boolean; actor?: { name: string; role: string } } = {}): Promise<OfflineOrder> {
  await ensureOfflineDbSeeded();
  const { record, isNew } = await offlineDb.transaction('rw', offlineDb.orders, offlineDb.products, async () => {
    const known = (await offlineDb.orders.get(order.id)) ?? (await offlineDb.orders.where('orderNumber').equals(order.orderNumber).first());
    // Two people can press in the same millisecond, so an equal id and number do not yet make it the same order.
    const again = known && known.id === order.id && known.orderNumber === order.orderNumber && (['buyerEmail', 'buyerPhone', 'deliveryAddress', 'totalAmount'] as const).every((k) => known[k] === order[k]);
    if (known && (options.checked || again)) return { record: known, isNew: false };
    if (known) {
      // Another tab took this number, or this very millisecond, first.
      const orderNumber = numberAfter((await offlineDb.orders.toArray()).map((o) => o.orderNumber));
      order = { ...order, id: known.id === order.id ? order.id + 1 : order.id, orderNumber, ...(order.invoiceNumber ? { invoiceNumber: orderNumber.replace(/^.*-ORD-/, 'INV-') } : {}) };
    }
    if (!options.checked) {
      const lines = [];
      for (const line of linesOf(order)) lines.push({ quantity: line.quantity, lot: await lotFor(line) });
      checkStock(lines);
    }
    const next: OfflineOrder = { ...order, syncStatus: options.checked ? 'synced' : 'pending', localUpdatedAt: new Date().toISOString() };
    await offlineDb.orders.put(next);
    await moveStock(next, -1);
    return { record: next, isNew: true };
  });
  if (isNew) {
    await recordActivity({
      action: 'ORDER_PLACED',
      actor: options.actor?.name || order.buyerName,
      role: options.actor?.role || 'buyer',
      target: record.orderNumber,
      details: { produce: order.productTitle, quantity: `${order.quantity} ${order.unitType}`, total_bdt: order.totalAmount }
    });
  }
  return record;
}

/**
 * Moves an order and everything that follows from it: cancelling returns its goods to stock once,
 * leaving or delivering takes its shipment along. `changed` is false when it was already there.
 */
export async function moveOrder(order: OrderItem, next: OrderStatus): Promise<{ order: OfflineOrder; changed: boolean }> {
  await ensureOfflineDbSeeded();
  return offlineDb.transaction('rw', offlineDb.orders, offlineDb.products, offlineDb.shipments, async () => {
    const now = new Date().toISOString();
    const current: OfflineOrder = (await offlineDb.orders.get(order.id)) ?? { ...order, syncStatus: 'synced', localUpdatedAt: now };
    if (current.orderStatus === next) return { order: current, changed: false };
    if (!canMoveOrder(current.orderStatus, next)) {
      throw new Error(`${current.orderNumber} is ${current.orderStatus}, so it cannot be ${next} yet.`);
    }
    const updated: OfflineOrder = { ...current, orderStatus: next, paymentStatus: paymentAfter(next, current.paymentMethod, current.paymentStatus), syncStatus: 'pending', localUpdatedAt: now };
    await offlineDb.orders.put(updated);
    if (next === 'cancelled') await moveStock(current, 1);

    for (const load of await offlineDb.shipments.where('orderNumber').equals(current.orderNumber).toArray()) {
      if (next === 'delivered' && load.status !== 'delivered') {
        await offlineDb.shipments.update(load.id, { status: 'delivered', eta: 'Delivered', localUpdatedAt: now, checkpoints: [...load.checkpoints, stopNow(load.destinationHub, 'Delivered and signed for')] });
      } else if (next === 'shipped' && load.status === 'assigned') {
        await offlineDb.shipments.update(load.id, { status: 'in_transit', localUpdatedAt: now, checkpoints: [...load.checkpoints, stopNow(load.originHub, 'Left the hub')] });
      } else if (next === 'cancelled' && load.status === 'assigned') {
        await offlineDb.shipments.delete(load.id); // the truck had not left: its booking is released
      }
    }
    return { order: updated, changed: true };
  });
}

/** Saves a shipment and brings its order in line. Refuses a step that SHIPMENT_NEXT does not list. */
export async function moveShipment(shipment: OfflineShipment): Promise<{ order: OfflineOrder | null; changed: boolean }> {
  await ensureOfflineDbSeeded();
  return offlineDb.transaction('rw', offlineDb.orders, offlineDb.shipments, async () => {
    const before = await offlineDb.shipments.get(shipment.id);
    const changed = !before || before.status !== shipment.status;
    if (before && changed && !canMoveShipment(before.status, shipment.status)) {
      throw new Error(`${before.trackingCode} is ${before.status.replace('_', ' ')}, so it cannot be ${shipment.status.replace('_', ' ')} yet.`);
    }
    await offlineDb.shipments.put(shipment.status === 'delivered' ? { ...shipment, eta: 'Delivered' } : shipment);
    const order = await offlineDb.orders.where('orderNumber').equals(shipment.orderNumber).first();
    const to = order && orderStatusFor(shipment.status, order.orderStatus);
    if (!order || !to) return { order: null, changed };
    const moved: OfflineOrder = { ...order, orderStatus: to, paymentStatus: paymentAfter(to, order.paymentMethod, order.paymentStatus), localUpdatedAt: new Date().toISOString() };
    await offlineDb.orders.put(moved);
    return { order: moved, changed };
  });
}
