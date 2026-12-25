/* Reading records in the workspaces. Everything comes from this device's records, live: a change
   made by the farmer, the driver or the admin shows wherever the order is open. */
import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { offlineDb, openRecords, type OfflineOrder, type OfflineProduct, type OfflineShipment, type OfflineUser } from '../../lib/offlineDb';

/** Undefined while loading; an Error when the records cannot be opened. */
export function useRecords<T>(query: () => Promise<T>, deps: unknown[] = []): T | undefined | Error {
  const [value, setValue] = useState<T | undefined | Error>(undefined);
  useEffect(() => {
    let sub: { unsubscribe(): void } | undefined, gone = false;
    const fail = (e: unknown) => !gone && setValue(e instanceof Error ? e : new Error(String(e)));
    openRecords().then(() => {
      if (gone) return;
      sub = liveQuery(query).subscribe({ next: setValue, error: fail });
    }).catch(fail);
    return () => {
      gone = true;
      sub?.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return value;
}

export interface Records {
  orders: OfflineOrder[];
  lots: OfflineProduct[];
  shipments: OfflineShipment[];
  users: OfflineUser[];
}

export function useAllRecords(): Records | undefined | Error {
  return useRecords(async () => {
    const [orders, lots, shipments, users] = await Promise.all([
      offlineDb.orders.toArray(),
      offlineDb.products.toArray(),
      offlineDb.shipments.toArray(),
      offlineDb.users.toArray()
    ]);
    return { orders: orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)), lots, shipments, users };
  });
}
