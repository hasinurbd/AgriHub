import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { ensureOfflineDbSeeded, offlineDb } from '../lib/offlineDb';
import type { DocsFigures } from '../types/docs';

const ON_THE_ROAD = new Set(['dispatched', 'in_transit', 'customs_inspection', 'delayed']);

async function count(): Promise<DocsFigures> {
  const [products, users, shipments, categories, orders, warehouses] = await Promise.all([
    offlineDb.products.toArray(),
    offlineDb.users.toArray(),
    offlineDb.shipments.toArray(),
    offlineDb.categories.count(),
    offlineDb.orders.count(),
    offlineDb.warehouses.count()
  ]);
  return {
    lots: products.filter((p) => p.status === 'active' || p.status === 'low_stock').length,
    categories,
    farmers: users.filter((u) => u.role === 'farmer' && u.is_verified).length,
    orders,
    shipments: shipments.length,
    moving: shipments.filter((s) => ON_THE_ROAD.has(s.status)).length,
    warehouses
  };
}

/** Counts taken from the records, kept current while they change. Null until the first count, or when they cannot be read. */
export function useLiveDocsMetrics(): DocsFigures | null {
  const [figures, setFigures] = useState<DocsFigures | null>(null);
  useEffect(() => {
    let sub: { unsubscribe(): void } | undefined;
    let gone = false;
    ensureOfflineDbSeeded()
      .catch(() => undefined)
      .then(() => {
        if (gone) return;
        sub = liveQuery(count).subscribe({ next: setFigures, error: () => setFigures(null) });
      });
    return () => {
      gone = true;
      sub?.unsubscribe();
    };
  }, []);
  return figures;
}
