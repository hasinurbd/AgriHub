/* What still depends on a record. Something in use cannot be deleted, and the dialog says why. */
import type { OfflineCategory, OfflineProduct, OfflineUser, OfflineWarehouse } from '../../lib/offlineDb';
import type { useDesk } from './state';

type Data = Pick<ReturnType<typeof useDesk>, 'orders' | 'shipments' | 'products' | 'warehouses'>;

const same = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();

export const ordersOfLot = ({ orders }: Pick<Data, 'orders'>, lot: OfflineProduct) =>
  orders.filter((o) => (o.items?.length ? o.items.some((i) => i.batchNumber === lot.batchNumber || i.productId === lot.id) : o.batchNumber === lot.batchNumber));

export const lotsOf = ({ products }: Pick<Data, 'products'>, u: OfflineUser) => (u.role === 'farmer' ? products.filter((p) => p.farmer_id === u.id) : []);

export const ordersOf = ({ orders }: Pick<Data, 'orders'>, u: OfflineUser) =>
  u.role === 'buyer' ? orders.filter((o) => (o.buyerEmail ? same(o.buyerEmail, u.email) : same(o.buyerName, u.business_name) || same(o.buyerName, u.full_name))) : [];

export const loadsOf = ({ shipments }: Pick<Data, 'shipments'>, u: OfflineUser) =>
  u.role === 'supplier' ? shipments.filter((s) => same(s.supplierName, u.business_name) || same(s.supplierName, u.full_name)) : [];

export const loadsAt = ({ shipments }: Pick<Data, 'shipments'>, w: OfflineWarehouse) =>
  shipments.filter((s) => s.status !== 'delivered' && (same(s.originHub, w.name) || same(s.destinationHub, w.name)));

export const lotsIn = ({ products }: Pick<Data, 'products'>, c: OfflineCategory) => products.filter((p) => p.category_id === c.id);

export const slugOf = (name: string) =>
  name.toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

/** The first free "BATCH-2026-VEG-151" for a category. */
export function nextBatch(products: OfflineProduct[], category = 'LOT'): string {
  const used = products.map((p) => Number(/-(\d+)$/.exec(p.batchNumber)?.[1] ?? 0)).filter((n) => n < 1e6);
  return `BATCH-${new Date().getFullYear()}-${category.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase() || 'LOT'}-${Math.max(100, ...used) + 1}`;
}

/** How full a warehouse is, in percent. */
export const fullness = (w: Pick<OfflineWarehouse, 'occupiedTons' | 'capacityTons'>) => (w.capacityTons > 0 ? (w.occupiedTons / w.capacityTons) * 100 : 0);
