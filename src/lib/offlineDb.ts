import Dexie, { type Table } from 'dexie';
import { hasConfiguredBackend } from '../api';
import {
  INITIAL_CATEGORIES,
  INITIAL_LOGISTICS,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_USERS,
  INITIAL_WAREHOUSES,
  type CategoryItem,
  type LogisticsShipment,
  type OrderItem,
  type ProductItem,
  type UserItem,
  type WarehouseItem
} from '../mockData';
import type { DocsDocumentState } from '../types/docs';
import { localStamp } from '../utils/formatters';
import { isOldSample } from './oldSample';

export type SyncEntityType =
  | 'product'
  | 'category'
  | 'user'
  | 'order'
  | 'shipment'
  | 'warehouse';

export type SyncOperationType = 'create' | 'update' | 'delete';

export type RecordSyncStatus = 'synced' | 'pending' | 'conflict' | 'error';

export type QueueItemStatus = 'pending' | 'syncing' | 'completed' | 'failed' | 'conflict';

export interface SyncMetaFields {
  syncStatus: RecordSyncStatus;
  localUpdatedAt: string;
  serverUpdatedAt?: string;
  clientTempId?: string;
  isDeleted?: boolean;
}

export type OfflineProduct = ProductItem & SyncMetaFields;
export type OfflineCategory = CategoryItem & SyncMetaFields;
export type OfflineUser = UserItem & SyncMetaFields;
export type OfflineOrder = OrderItem & SyncMetaFields & {
  /** Set while the order waits for a truck and a carrier may take it. */
  openRun?: { from: string[]; to: string; weightKg: number | null; tempCelsius: number | null };
};
export type OfflineShipment = LogisticsShipment & SyncMetaFields & {
  /** The arrival time as a moment; `eta` holds the same in words. */
  etaAt?: string;
};
export type OfflineWarehouse = WarehouseItem & SyncMetaFields;

export interface SyncQueueItem {
  id?: number;
  idempotencyKey: string;
  entityType: SyncEntityType;
  entityId: number;
  entityLabel: string;
  operation: SyncOperationType;
  payload: Record<string, any>;
  baseServerUpdatedAt?: string;
  status: QueueItemStatus;
  retryCount: number;
  lastError?: string;
  /** The server's short name for the reason, such as "unverified". */
  errorCode?: string;
  /** The server account that made the change. Nobody else's sign-in sends or shows it. */
  owner?: string;
  /** It has gone out at least once and the answer never came, so the server may have it. */
  tried?: boolean;
  /** The record as its owner left it, kept while they are signed out. */
  row?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface SyncConflictRecord {
  id?: number;
  queueItemId: number;
  entityType: SyncEntityType;
  entityId: number;
  entityLabel: string;
  localData: Record<string, any>;
  serverData: Record<string, any>;
  localUpdatedAt: string;
  serverUpdatedAt: string;
  status: 'unresolved' | 'resolved';
  resolution?: 'local' | 'server' | 'merge';
  detectedAt: string;
  resolvedAt?: string;
  owner?: string;
  /** Made up to try the choice screen: it belongs to no record. */
  sample?: boolean;
}

export interface SyncLogEntry {
  id?: number;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  action: string;
  entityType: SyncEntityType | 'system';
  entityId?: number;
  message: string;
  details?: Record<string, any>;
}

/** One line of the activity history: who did what to which record. */
export interface ActivityEntry {
  id?: number;
  action: string;
  actor: string;
  role: string;
  target: string;
  details: Record<string, any>;
  createdAt: string;
}

const DEVICE_DB = 'agrihub_offline_v1';

export class AgriHubOfflineDB extends Dexie {
  products!: Table<OfflineProduct, number>;
  categories!: Table<OfflineCategory, number>;
  users!: Table<OfflineUser, number>;
  orders!: Table<OfflineOrder, number>;
  shipments!: Table<OfflineShipment, number>;
  warehouses!: Table<OfflineWarehouse, number>;
  syncQueue!: Table<SyncQueueItem, number>;
  conflicts!: Table<SyncConflictRecord, number>;
  syncLogs!: Table<SyncLogEntry, number>;
  docsState!: Table<DocsDocumentState, string>;
  activity!: Table<ActivityEntry, number>;

  constructor(name = DEVICE_DB) {
    super(name);

    this.version(1).stores({
      products: 'id, category_id, farmer_id, batchNumber, status, syncStatus, localUpdatedAt',
      categories: 'id, slug, name, syncStatus, localUpdatedAt',
      users: 'id, email, role, syncStatus, localUpdatedAt',
      orders: 'id, orderNumber, orderStatus, paymentStatus, syncStatus, localUpdatedAt',
      shipments: 'id, trackingCode, orderNumber, status, syncStatus, localUpdatedAt',
      warehouses: 'id, code, region, status, syncStatus, localUpdatedAt',
      syncQueue: '++id, &idempotencyKey, entityType, entityId, operation, status, createdAt',
      conflicts: '++id, queueItemId, entityType, entityId, status, detectedAt',
      syncLogs: '++id, timestamp, level, action, entityType'
    });

    this.version(2).stores({
      products: 'id, category_id, farmer_id, batchNumber, status, syncStatus, localUpdatedAt',
      categories: 'id, slug, name, syncStatus, localUpdatedAt',
      users: 'id, email, role, syncStatus, localUpdatedAt',
      orders: 'id, orderNumber, orderStatus, paymentStatus, syncStatus, localUpdatedAt',
      shipments: 'id, trackingCode, orderNumber, status, syncStatus, localUpdatedAt',
      warehouses: 'id, code, region, status, syncStatus, localUpdatedAt',
      syncQueue: '++id, &idempotencyKey, entityType, entityId, operation, status, createdAt',
      conflicts: '++id, queueItemId, entityType, entityId, status, detectedAt',
      syncLogs: '++id, timestamp, level, action, entityType',
      docsState: 'id'
    });

    this.version(3).stores({ activity: '++id, action, createdAt' });
  }
}

/** True when this page works with a server. A new address applies when the page loads again. */
export const onServer = hasConfiguredBackend();

/* A server's records and this browser's own (samples, local accounts and what they changed) are kept in two
   databases, so neither ever shows up in the other. */
export const offlineDb = new AgriHubOfflineDB(onServer ? 'agrihub_server_v1' : DEVICE_DB);

/* Warehouses and the edited guide exist in this browser only, whether or not there is a server. */
const deviceDb = onServer ? new AgriHubOfflineDB() : offlineDb;
offlineDb.warehouses = deviceDb.warehouses;
offlineDb.docsState = deviceDb.docsState;

/** Raise this when the sample records change shape or meaning. */
const SEED_VERSION = '2';
const SEED_VERSION_KEY = 'agrihub_seed_version';

/* Browsers that hold the first site's sample get the new one. Only its untouched records go: whatever a
   person made or changed stays, however it was marked. */
async function replaceOldSample(): Promise<boolean> {
  try {
    if (localStorage.getItem(SEED_VERSION_KEY) === SEED_VERSION) return false;
    localStorage.setItem(SEED_VERSION_KEY, SEED_VERSION);
  } catch {
    return false;
  }
  for (const table of [offlineDb.products, offlineDb.categories, offlineDb.users, offlineDb.orders, offlineDb.shipments, offlineDb.warehouses] as Table<any, number>[]) {
    await table.filter((row) => isOldSample(row)).delete();
  }
  return true;
}

/** Adds sample rows without touching any row a person already has under the same id. */
async function putMissing<T extends { id: number }>(table: Table<any, number>, rows: T[]): Promise<void> {
  const taken = new Set(await table.toCollection().primaryKeys());
  await table.bulkPut(rows.filter((row) => !taken.has(row.id)));
}

/* The sample lots are dated from the day this browser first opened the site. Weeks later they would all be past
   their date and the market empty, so those that nobody re-dated are picked again. */
async function redateSample(): Promise<void> {
  const today = localStamp().slice(0, 10), span = (p: { harvestDate: string; expiryDate?: string }) => Date.parse(p.expiryDate ?? '') - Date.parse(p.harvestDate);
  const fresh = new Map(INITIAL_PRODUCTS.map((p) => [p.id, p]));
  await offlineDb.products.toCollection().modify((lot) => {
    const sample = fresh.get(lot.id);
    if (!sample || lot.batchNumber !== sample.batchNumber || !lot.expiryDate || lot.expiryDate.slice(0, 10) >= today || Math.abs(span(lot) - span(sample)) > 36e5) return;
    lot.harvestDate = sample.harvestDate;
    lot.expiryDate = sample.expiryDate;
  });
}

let seedingPromise: Promise<void> | null = null;

export async function ensureOfflineDbSeeded(): Promise<void> {
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    try {
      if (onServer) {
        // Members, lots and orders come from the server; only the places trucks load at are kept here.
        if ((await offlineDb.warehouses.count()) === 0) {
          const now = new Date().toISOString();
          await offlineDb.warehouses.bulkPut(INITIAL_WAREHOUSES.map((w) => ({ ...w, syncStatus: 'synced' as const, localUpdatedAt: now, serverUpdatedAt: now })));
        }
        return;
      }
      const refreshed = await replaceOldSample();
      const [productCount, categoryCount, logCount] = await Promise.all([
        offlineDb.products.count(),
        offlineDb.categories.count(),
        offlineDb.syncLogs.count()
      ]);

      const nowIso = new Date().toISOString();

      if (refreshed || categoryCount === 0) {
        await putMissing(offlineDb.categories,
          INITIAL_CATEGORIES.map((c) => ({
            ...c,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      if (refreshed || productCount === 0) {
        await putMissing(offlineDb.products,
          INITIAL_PRODUCTS.map((p) => ({
            ...p,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      await redateSample();

      if (refreshed || (await offlineDb.users.count()) === 0) {
        await putMissing(offlineDb.users,
          INITIAL_USERS.map((u) => ({
            ...u,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      if (refreshed || (await offlineDb.orders.count()) === 0) {
        await putMissing(offlineDb.orders,
          INITIAL_ORDERS.map((o) => ({
            ...o,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      if (refreshed || (await offlineDb.shipments.count()) === 0) {
        await putMissing(offlineDb.shipments,
          INITIAL_LOGISTICS.map((s) => ({
            ...s,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      if (refreshed || (await offlineDb.warehouses.count()) === 0) {
        await putMissing(offlineDb.warehouses,
          INITIAL_WAREHOUSES.map((w) => ({
            ...w,
            syncStatus: 'synced' as const,
            localUpdatedAt: nowIso,
            serverUpdatedAt: nowIso
          }))
        );
      }

      if (logCount === 0) {
        const t1 = new Date(Date.now() - 1000 * 60 * 14).toISOString();
        const t2 = new Date(Date.now() - 1000 * 60 * 9).toISOString();
        const t3 = new Date(Date.now() - 1000 * 60 * 4).toISOString();

        await offlineDb.syncLogs.bulkAdd([
          {
            timestamp: t1,
            level: 'info',
            action: 'OFFLINE_DB_INITIALIZED',
            entityType: 'system',
            message: 'Sample records loaded on this device.'
          },
          {
            timestamp: t2,
            level: 'success',
            action: 'SNAPSHOT_CACHED',
            entityType: 'product',
            message: `${INITIAL_PRODUCTS.length} lots and ${INITIAL_CATEGORIES.length} categories saved for use without a connection.`
          },
          {
            timestamp: t3,
            level: 'info',
            action: 'SYNC_READY',
            entityType: 'system',
            message: 'Ready to send changes when a server is set up.'
          }
        ]);
      }
    } catch (err) {
      console.error('Failed to seed AgriHub IndexedDB:', err);
    } finally {
      seedingPromise = null;
    }
  })();

  return seedingPromise;
}

/** For whoever shows the records: fails when this browser keeps no database. A live query would just wait. */
export async function openRecords(): Promise<void> {
  await ensureOfflineDbSeeded();
  await offlineDb.open();
}

export async function addSyncLog(entry: Omit<SyncLogEntry, 'id' | 'timestamp'>): Promise<void> {
  try {
    await offlineDb.syncLogs.add({
      ...entry,
      timestamp: new Date().toISOString()
    });

    // Keep most recent 250 logs in IndexedDB
    const total = await offlineDb.syncLogs.count();
    if (total > 250) {
      const oldest = await offlineDb.syncLogs.orderBy('id').limit(total - 250).primaryKeys();
      if (oldest.length > 0) {
        await offlineDb.syncLogs.bulkDelete(oldest);
      }
    }
  } catch (err) {
    console.warn('Unable to write sync log:', err);
  }
}

/** Adds a line to the activity history. A failed write never stops the change it describes. */
export async function recordActivity(entry: Omit<ActivityEntry, 'id' | 'createdAt'>): Promise<void> {
  try {
    await offlineDb.activity.add({ ...entry, createdAt: new Date().toISOString() });
    const extra = (await offlineDb.activity.count()) - 500;
    if (extra > 0) await offlineDb.activity.bulkDelete(await offlineDb.activity.orderBy('id').limit(extra).primaryKeys());
  } catch (err) {
    console.warn('Unable to write activity:', err);
  }
}
