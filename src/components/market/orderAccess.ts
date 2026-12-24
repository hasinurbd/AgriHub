/* Who may see which orders. The one rule for the cart, the portals and the admin console. */
import type { LogisticsShipment, OrderItem, ProductItem } from '../../mockData';

type Viewer = { id?: number | string; role?: string; email?: string; full_name?: string; business_name?: string } | null | undefined;

const same = (a?: string, b?: string) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

export function isOwnOrder(user: Viewer, order: OrderItem & { buyerAccountEmail?: string }): boolean {
  return Boolean(user) && (same(order.buyerAccountEmail, user!.email) || same(order.buyerEmail, user!.email));
}

/** Admin: every order. Farmer: also orders for their lots. Carrier: also orders they drive. Everyone: their own. */
export function ordersVisibleTo<T extends OrderItem>(user: Viewer, orders: T[], products: ProductItem[] = [], shipments: LogisticsShipment[] = []): T[] {
  if (!user) return [];
  if (user.role === 'admin') return orders;
  const lots = new Set(user.role === 'farmer' ? products.filter((p) => Number(p.farmer_id) === Number(user.id)).map((p) => p.id) : []);
  const batches = new Set(products.filter((p) => lots.has(p.id)).map((p) => p.batchNumber));
  const loads = new Set(
    user.role === 'supplier'
      ? shipments.filter((s) => same(s.supplierName, user.business_name) || same(s.driverName, user.full_name)).map((s) => s.orderNumber)
      : []
  );
  return orders.filter(
    (o) =>
      isOwnOrder(user, o) ||
      loads.has(o.orderNumber) ||
      (lots.size > 0 && (o.items?.length ? o.items.some((i) => (i.productId ? lots.has(i.productId) : batches.has(i.batchNumber))) : batches.has(o.batchNumber)))
  );
}
