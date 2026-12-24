/* Sends changes made on this device to the optional server, brings the server's records back, and
   keeps the two apart when both changed the same record. */
import { AgriHubApi, ApiError, hasConfiguredBackend, type AuditLogRecord } from '../api';
import { normalizeApiOrderToOrderItem } from '../utils/invoiceGenerator';
import {
  addSyncLog,
  ensureOfflineDbSeeded,
  offlineDb,
  type OfflineCategory,
  type OfflineOrder,
  type OfflineProduct,
  type OfflineShipment,
  type OfflineUser,
  type SyncEntityType,
  type SyncMetaFields,
  type SyncOperationType,
  type SyncQueueItem
} from './offlineDb';
import type { Table } from 'dexie';

export interface SyncRunSummary {
  attempted: number;
  synced: number;
  failed: number;
  conflicts: number;
  skippedOffline: boolean;
  awaitingAuth?: boolean;
  message: string;
  /** First passwords the server made for new members. Shown once, never stored. */
  issuedPasswords?: { name: string; password: string }[];
}

const MERGEABLE = { product: true, category: true } as const;

function tableFor(type: SyncEntityType): Table<any, number> {
  return {
    product: offlineDb.products,
    category: offlineDb.categories,
    user: offlineDb.users,
    order: offlineDb.orders,
    shipment: offlineDb.shipments,
    warehouse: offlineDb.warehouses
  }[type] as Table<any, number>;
}

let tempIdSeq = 0;

/** Negative ids mark records made on this device that the server has not numbered yet. */
export function generateTempId(): number {
  tempIdSeq = (tempIdSeq + 1) % 1000;
  return -((Date.now() % 1_000_000_000) * 1000 + tempIdSeq);
}

function idempotencyKey(type: SyncEntityType, operation: SyncOperationType, id: number): string {
  return `agrihub_${type}_${operation}_${id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/* ---------- Waiting list ---------- */

export interface QueuedChange {
  entityType: SyncEntityType;
  operation: SyncOperationType;
  entityId: number;
  entityLabel: string;
  payload: Record<string, any>;
  baseServerUpdatedAt?: string;
}

/** Adds a change to the waiting list. Several edits of one record are sent as one. */
export async function enqueueOfflineMutation(change: QueuedChange): Promise<number | null> {
  await ensureOfflineDbSeeded();
  const now = new Date().toISOString();
  const { password: _never, ...payload } = change.payload; // passwords are not kept in the list

  return offlineDb.transaction('rw', offlineDb.syncQueue, async () => {
    const waiting = await offlineDb.syncQueue
      .where('entityId').equals(change.entityId)
      .filter((q) => q.entityType === change.entityType && (q.status === 'pending' || q.status === 'failed'))
      .toArray();
    const last = waiting[waiting.length - 1];

    if (last && change.operation === 'delete') {
      await offlineDb.syncQueue.bulkDelete(waiting.map((q) => q.id!));
      if (last.operation === 'create') return null; // the server never knew about it
    } else if (last && last.operation !== 'delete' && change.operation === 'update' && !payload.checkpoint_location) {
      // (Every logged stop is a line of its own, so those are sent one by one.)
      // A tick on "verified" alone must not turn a full edit into a partial one.
      const { _verificationOnly, ...rest } = payload;
      const merged = { ...last.payload, ...rest };
      if (_verificationOnly && last.payload._verificationOnly) merged._verificationOnly = true;
      else delete merged._verificationOnly;
      await offlineDb.syncQueue.update(last.id!, { entityLabel: change.entityLabel, payload: merged, status: 'pending', lastError: undefined, updatedAt: now });
      return last.id!;
    }

    return offlineDb.syncQueue.add({
      idempotencyKey: idempotencyKey(change.entityType, change.operation, change.entityId),
      entityType: change.entityType,
      entityId: change.entityId,
      entityLabel: change.entityLabel,
      operation: change.operation,
      payload,
      baseServerUpdatedAt: change.baseServerUpdatedAt,
      status: 'pending',
      retryCount: 0,
      createdAt: now,
      updatedAt: now
    });
  });
}

/** Drops a waiting change. The record goes back to the server's version at the next refresh. */
export async function discardQueueItem(id: number): Promise<void> {
  const item = await offlineDb.syncQueue.get(id);
  if (!item) return;
  await offlineDb.syncQueue.delete(id);
  await offlineDb.conflicts.where('queueItemId').equals(id).delete();
  if (item.operation === 'create') await tableFor(item.entityType).delete(item.entityId);
  else await tableFor(item.entityType).update(item.entityId, { syncStatus: 'synced' });
  await addSyncLog({ level: 'info', action: 'DISCARDED', entityType: item.entityType, entityId: item.entityId, message: `Dropped the waiting change to "${item.entityLabel}".` });
}

/* When the server numbers a record, everything that pointed at the temporary id follows. */
const REFERENCES: Partial<Record<SyncEntityType, { rows: [Table<any, number>, string][]; payloadKeys: string[] }>> = {
  category: { rows: [[offlineDb.products, 'category_id']], payloadKeys: ['category_id'] },
  user: { rows: [[offlineDb.products, 'farmer_id']], payloadKeys: ['farmer_id', 'supplier_id', 'buyer_id'] },
  order: { rows: [], payloadKeys: ['order_id'] },
  product: { rows: [], payloadKeys: ['product_id'] }
};

async function markSynced(type: SyncEntityType, localId: number, serverId?: number, patch: Record<string, any> = {}): Promise<void> {
  const table = tableFor(type);
  const now = new Date().toISOString();
  if (!serverId || serverId === localId) {
    await table.update(localId, { ...patch, syncStatus: 'synced', serverUpdatedAt: now });
    return;
  }
  await offlineDb.transaction('rw', [table, offlineDb.products, offlineDb.shipments, offlineDb.syncQueue], async () => {
    const row = await table.get(localId);
    if (row) {
      await table.delete(localId);
      await table.put({ ...row, ...patch, id: serverId, syncStatus: 'synced', serverUpdatedAt: now });
      if (type === 'order' && patch.orderNumber) {
        await offlineDb.shipments.where('orderNumber').equals(row.orderNumber).modify({ orderNumber: patch.orderNumber });
      }
    }
    const refs = REFERENCES[type];
    for (const [rows, key] of refs?.rows ?? []) {
      await rows.filter((r) => r[key] === localId).modify({ [key]: serverId });
    }
    await offlineDb.syncQueue.toCollection().modify((q) => {
      if (q.entityType === type && q.entityId === localId) q.entityId = serverId;
      for (const key of refs?.payloadKeys ?? []) if (Number(q.payload[key]) === localId) q.payload[key] = serverId;
      if (type === 'product' && Array.isArray(q.payload.items)) {
        for (const line of q.payload.items) if (line.product_id === localId) line.product_id = serverId;
      }
    });
  });
}

/* ---------- Sending ---------- */

function productPayload(p: Record<string, any>) {
  const temp = p.storage_temp_celsius ?? p.storageTempCelsius;
  return {
    title: p.title,
    category_id: Number(p.category_id),
    farmer_id: p.farmer_id ? Number(p.farmer_id) : undefined,
    batch_number: p.batch_number ?? p.batchNumber,
    harvest_date: p.harvest_date || p.harvestDate || null,
    expiry_date: p.expiry_date || p.expiryDate || null,
    unit_price: Number(p.unit_price ?? p.unitPrice),
    unit_type: p.unit_type || p.unitType || 'kg',
    quantity_available: Number(p.quantity_available ?? p.quantityAvailable),
    storage_temp_celsius: temp === undefined || temp === null || temp === '' ? null : Number(temp),
    is_organic: Boolean(p.is_organic ?? p.isOrganic),
    status: p.status || 'active',
    image_url: p.image_url ?? p.imageUrl ?? undefined
  };
}

interface Sent {
  serverId?: number;
  patch?: Record<string, any>;
  password?: string;
}

async function send(item: SyncQueueItem): Promise<Sent> {
  const { idempotencyKey: key, payload: p, entityId: id, operation } = item;
  const numbered = (res: { data?: any }) => (res.data?.id ? Number(res.data.id) : undefined);

  switch (item.entityType) {
    case 'product':
      if (operation === 'create') return { serverId: numbered(await AgriHubApi.createAdminProduct(productPayload(p), key)) };
      if (operation === 'update') await AgriHubApi.updateAdminProduct({ id, ...productPayload(p) }, key);
      else if (id > 0) await AgriHubApi.deleteAdminProduct(id, key);
      return {};

    case 'category': {
      const body = { name: p.name, slug: p.slug, description: p.description };
      if (operation === 'create') return { serverId: numbered(await AgriHubApi.createCategory(body, key)) };
      if (operation === 'update') await AgriHubApi.updateCategory({ id, ...body }, key);
      else if (id > 0) await AgriHubApi.deleteCategory(id, key);
      return {};
    }

    case 'user': {
      const body = {
        full_name: p.full_name,
        role: p.role,
        phone: p.phone,
        business_name: p.business_name,
        tax_or_nid_no: p.tax_or_nid_no,
        address: p.address,
        is_verified: Boolean(p.is_verified)
      };
      if (operation === 'create') {
        const res = await AgriHubApi.createUser({ ...body, email: p.email }, key);
        return { serverId: numbered(res), password: res.data?.temporary_password };
      }
      if (operation === 'delete') {
        if (id > 0) await AgriHubApi.deleteUser(id, key);
      } else if (p._verificationOnly) await AgriHubApi.updateUserVerification(id, Boolean(p.is_verified), key);
      else await AgriHubApi.updateUser({ id, ...body }, key);
      return {};
    }

    case 'order': {
      if (operation === 'create') {
        const res = await AgriHubApi.createOrder({
          items: p.items,
          buyer_id: p.buyer_id,
          delivery_address: p.delivery_address,
          notes: p.notes,
          delivery_zone: p.delivery_zone,
          payment_method: p.payment_method,
          contact_name: p.contact_name,
          contact_phone: p.contact_phone
        }, key);
        const made = res.data;
        // Steps taken here before the server knew the order.
        if (made?.order_id && p.status && p.status !== 'placed') await AgriHubApi.updateOrderStatus(made.order_id, p.status);
        return { serverId: made?.order_id, patch: made ? { orderNumber: made.order_number, ...(made.invoice_number ? { invoiceNumber: made.invoice_number } : {}) } : undefined };
      }
      if (operation === 'update' && id > 0) await AgriHubApi.updateOrderStatus(id, p.status || p.orderStatus, key);
      return {};
    }

    case 'shipment': {
      const reading = p.temperature_celsius ?? p.currentTempCelsius;
      if (operation === 'create') {
        const res = await AgriHubApi.createShipment({
          order_id: Number(p.order_id),
          supplier_id: p.supplier_id ? Number(p.supplier_id) : undefined,
          origin_hub: p.origin_hub ?? p.originHub,
          destination_hub: p.destination_hub ?? p.destinationHub,
          vehicle_number: p.vehicle_number ?? p.vehicleNumber,
          driver_name: p.driver_name ?? p.driverName,
          driver_phone: p.driver_phone ?? p.driverPhone,
          temperature_celsius: reading === undefined ? undefined : Number(reading),
          target_temp_celsius: p.target_temp_celsius === undefined ? undefined : Number(p.target_temp_celsius),
          estimated_delivery: p.estimated_delivery
        }, key);
        const code = res.data?.tracking_code;
        return { serverId: numbered(res), patch: code ? { trackingCode: code } : undefined };
      }
      if (operation === 'update' && id > 0) {
        await AgriHubApi.updateShipment({
          shipment_id: id,
          status: p.status,
          temperature_celsius: reading === undefined ? undefined : Number(reading),
          checkpoint_location: p.checkpoint_location,
          checkpoint_note: p.checkpoint_note
        }, key);
      }
      return {};
    }

    case 'warehouse':
      return {}; // warehouses are kept on this device only
  }
}

/** The server's copy, when it changed after this device last saw it. */
async function newerOnServer(item: SyncQueueItem): Promise<{ data: Record<string, any>; at: string } | null> {
  if (item.operation !== 'update' || item.entityId <= 0 || !item.baseServerUpdatedAt || item.entityType !== 'product') return null;
  try {
    const res = await AgriHubApi.getAdminProducts();
    const found = (res.data ?? []).find((r: any) => Number(r.id) === item.entityId);
    const at = found?.updated_at || found?.created_at;
    return at && serverTime(at) > serverTime(item.baseServerUpdatedAt) ? { data: found, at: String(at) } : null;
  } catch {
    return null; // sending the change will show what is wrong
  }
}

function serverTime(stamp: string): number {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(stamp) ? stamp : stamp.replace(' ', 'T')).getTime();
}

async function holdForDecision(item: SyncQueueItem, serverData: Record<string, any>, serverUpdatedAt: string, reason: string): Promise<void> {
  const now = new Date().toISOString();
  await offlineDb.conflicts.add({
    queueItemId: item.id!,
    entityType: item.entityType,
    entityId: item.entityId,
    entityLabel: item.entityLabel,
    localData: item.payload,
    serverData,
    localUpdatedAt: item.updatedAt,
    serverUpdatedAt,
    status: 'unresolved',
    detectedAt: now
  });
  await offlineDb.syncQueue.update(item.id!, { status: 'conflict', lastError: reason, updatedAt: now });
  await tableFor(item.entityType).update(item.entityId, { syncStatus: 'conflict' });
  await addSyncLog({ level: 'warning', action: 'CONFLICT', entityType: item.entityType, entityId: item.entityId, message: `"${item.entityLabel}" was changed here and on the server. Choose which to keep.` });
}

const idle = (message: string, extra: Partial<SyncRunSummary> = {}): SyncRunSummary => ({ attempted: 0, synced: 0, failed: 0, conflicts: 0, skippedOffline: true, message, ...extra });

let running: Promise<SyncRunSummary> | null = null;

/** Sends everything that is waiting, oldest first. Two calls at once share one run. */
export function runSyncCycle(forceAttempt = false): Promise<SyncRunSummary> {
  running ??= sendAll(forceAttempt).finally(() => {
    running = null;
  });
  return running;
}

async function sendAll(forceAttempt: boolean): Promise<SyncRunSummary> {
  await ensureOfflineDbSeeded();

  // A tab closed in the middle of a run leaves its change marked as being sent.
  const stale = Date.now() - 60_000;
  await offlineDb.syncQueue.where('status').equals('syncing').filter((q) => new Date(q.updatedAt).getTime() < stale).modify({ status: 'pending' });

  const ids = (await offlineDb.syncQueue.where('status').anyOf(['pending', 'failed']).sortBy('id')).map((q) => q.id!);
  if (!hasConfiguredBackend()) return idle('Everything is saved on this device.');
  if (ids.length === 0) return idle('Nothing is waiting to be sent.', { skippedOffline: false });
  if (!navigator.onLine) return idle('No connection. Changes are saved here and will be sent later.');

  if (!forceAttempt) {
    const conn = await AgriHubApi.checkConnection();
    if (!conn.connected) return idle(conn.message);
  }

  const signIn = 'Sign in to the server to send the waiting changes.';
  try {
    const me = await AgriHubApi.getMe();
    if (!me.success || !me.data) return idle(signIn, { awaitingAuth: true });
  } catch (err: any) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return idle(signIn, { awaitingAuth: true });
    return idle(err?.message || 'The server is not answering.');
  }

  const issuedPasswords: { name: string; password: string }[] = [];
  let synced = 0;
  let failed = 0;
  let conflicts = 0;

  for (const id of ids) {
    const item = await offlineDb.syncQueue.get(id); // read again: an earlier step may have renumbered it
    if (!item || (item.status !== 'pending' && item.status !== 'failed')) continue;
    await offlineDb.syncQueue.update(id, { status: 'syncing', updatedAt: new Date().toISOString() });

    try {
      const newer = await newerOnServer(item);
      if (newer) {
        await holdForDecision(item, newer.data, newer.at, 'Changed here and on the server.');
        conflicts++;
        continue;
      }
      const sent = await send(item);
      await offlineDb.syncQueue.update(id, { status: 'completed', lastError: undefined, updatedAt: new Date().toISOString() });
      if (item.operation !== 'delete') await markSynced(item.entityType, item.entityId, sent.serverId, sent.patch);
      if (sent.password) issuedPasswords.push({ name: item.entityLabel, password: sent.password });
      synced++;
      await addSyncLog({ level: 'success', action: 'SENT', entityType: item.entityType, entityId: sent.serverId ?? item.entityId, message: `Sent "${item.entityLabel}" to the server.` });
    } catch (err: any) {
      const api = err instanceof ApiError ? err : null;
      const now = new Date().toISOString();

      if (api?.status === 409 && api.data?.data?.id && item.entityType in MERGEABLE) {
        await holdForDecision(item, api.data.data, now, api.message);
        conflicts++;
        continue;
      }
      if (api?.status === 401 || api?.status === 403) {
        await offlineDb.syncQueue.update(id, { status: 'pending', lastError: api.message, updatedAt: now });
        await addSyncLog({ level: 'warning', action: 'SIGN_IN_NEEDED', entityType: item.entityType, entityId: item.entityId, message: `"${item.entityLabel}" is waiting: ${signIn}` });
        break;
      }
      const reason = err?.message || 'The server did not accept the change.';
      await offlineDb.syncQueue.update(id, { status: 'failed', retryCount: item.retryCount + 1, lastError: reason, updatedAt: now });
      failed++;
      await addSyncLog({ level: 'error', action: 'NOT_SENT', entityType: item.entityType, entityId: item.entityId, message: `"${item.entityLabel}" was not sent: ${reason}` });
      if (api?.isNetworkError) break; // the connection dropped; the rest would fail the same way
    }
  }

  return { attempted: ids.length, synced, failed, conflicts, skippedOffline: false, message: `${synced} sent, ${failed} not sent, ${conflicts} to decide.`, issuedPasswords };
}

/* ---------- When both sides changed ---------- */

/** One record in the names this app uses, whichever side it came from. */
export function comparable(type: SyncEntityType, data: Record<string, any>): Record<string, any> {
  if (type === 'product') {
    const row: Record<string, any> = {
      title: data.title,
      unitPrice: data.unit_price ?? data.unitPrice,
      quantityAvailable: data.quantity_available ?? data.quantityAvailable,
      status: data.status
    };
    for (const k of ['unitPrice', 'quantityAvailable']) if (row[k] !== undefined) row[k] = Number(row[k]);
    return row;
  }
  if (type === 'category') return { name: data.name, slug: data.slug, description: data.description };
  return data;
}

/** Applies the choice to the record and to the waiting change. */
export async function resolveSyncConflict(conflictId: number, resolution: 'local' | 'server' | 'merge', mergedPayload?: Record<string, any>): Promise<void> {
  const conflict = await offlineDb.conflicts.get(conflictId);
  if (!conflict) return;
  const now = new Date().toISOString();
  const { entityType: type, entityId, queueItemId } = conflict;
  const pick = resolution === 'server' ? conflict.serverData : resolution === 'merge' && mergedPayload ? mergedPayload : conflict.localData;
  const values = Object.fromEntries(Object.entries(comparable(type, pick)).filter(([, v]) => v !== undefined));

  await tableFor(type).update(entityId, { ...values, syncStatus: resolution === 'server' ? 'synced' : 'pending', serverUpdatedAt: conflict.serverUpdatedAt, localUpdatedAt: now });
  if (resolution === 'server') {
    await offlineDb.syncQueue.update(queueItemId, { status: 'completed', lastError: undefined, updatedAt: now });
  } else {
    const snake = type === 'product'
      ? { ...values, unit_price: values.unitPrice, quantity_available: values.quantityAvailable }
      : values;
    await offlineDb.syncQueue.update(queueItemId, {
      payload: { ...conflict.localData, ...snake },
      baseServerUpdatedAt: conflict.serverUpdatedAt,
      status: 'pending',
      lastError: undefined,
      updatedAt: now
    });
  }
  await offlineDb.conflicts.update(conflictId, { status: 'resolved', resolution, resolvedAt: now });
  await addSyncLog({ level: 'success', action: 'DECIDED', entityType: type, entityId, message: `Kept ${resolution === 'server' ? 'the server version' : resolution === 'local' ? 'this device’s version' : 'a mix of both'} of "${conflict.entityLabel}".` });
}

/** Makes one made-up clash on a real lot, so the choice screen can be tried without a second computer. */
export async function createDemoConflictSample(): Promise<void> {
  await ensureOfflineDbSeeded();
  const lot = await offlineDb.products.filter((p) => p.syncStatus !== 'conflict').first();
  if (!lot) return;
  const now = new Date().toISOString();
  const mine = { ...lot, unit_price: lot.unitPrice + 5, unitPrice: lot.unitPrice + 5 };
  const id = await offlineDb.syncQueue.add({
    idempotencyKey: idempotencyKey('product', 'update', lot.id),
    entityType: 'product',
    entityId: lot.id,
    entityLabel: lot.title,
    operation: 'update',
    payload: mine,
    status: 'pending',
    retryCount: 0,
    createdAt: now,
    updatedAt: now
  });
  await holdForDecision((await offlineDb.syncQueue.get(id))!, { ...lot, unit_price: lot.unitPrice + 2, quantity_available: Math.max(0, lot.quantityAvailable - 40) }, now, 'Sample: changed here and on the server.');
}

/* ---------- Bringing the server's records here ---------- */

/** Takes the server's rows, leaving alone anything changed here that has not been sent. */
async function takeRows<T extends SyncMetaFields & { id: number }>(type: SyncEntityType, rows: T[], keep: (local: T) => Partial<T> = () => ({})): Promise<void> {
  const table = tableFor(type) as Table<T, number>;
  await offlineDb.transaction('rw', table, offlineDb.syncQueue, async () => {
    const waiting = new Set((await offlineDb.syncQueue.where('entityType').equals(type).filter((q) => q.status !== 'completed').toArray()).map((q) => q.entityId));
    const onServer = new Set(rows.map((r) => r.id));
    for (const row of rows) {
      if (waiting.has(row.id)) continue;
      const local = await table.get(row.id);
      if (local && local.syncStatus !== 'synced') continue;
      await table.put({ ...row, ...(local ? keep(local) : {}), syncStatus: 'synced' });
    }
    // Rows the server no longer has are gone, unless they were made here.
    await table.filter((r) => r.syncStatus === 'synced' && !onServer.has(r.id)).delete();
  });
}

const settled = <T,>(r: PromiseSettledResult<{ success: boolean; data?: T }>): T | null => (r.status === 'fulfilled' && r.value.success ? r.value.data ?? null : null);

/** Reads every admin list from the server into this device. Null when nothing could be read. */
export async function pullFromServer(): Promise<{ auditLogs: AuditLogRecord[] } | null> {
  if (!hasConfiguredBackend()) return null;
  await ensureOfflineDbSeeded();
  const [products, categories, orders, shipments, users, logs] = await Promise.allSettled([
    AgriHubApi.getAdminProducts(),
    AgriHubApi.getAdminCategories(),
    AgriHubApi.getOrders(),
    AgriHubApi.getShipments(),
    AgriHubApi.getUsers(),
    AgriHubApi.getAuditLogs(100)
  ]);
  const now = new Date().toISOString();
  const meta = (at?: string): SyncMetaFields => ({ syncStatus: 'synced', localUpdatedAt: now, serverUpdatedAt: at || now });
  let any = false;

  const productRows = settled<any[]>(products);
  if (productRows) {
    any = true;
    await takeRows<OfflineProduct>('product', productRows.map((p) => ({
      id: Number(p.id),
      farmer_id: Number(p.farmer_id),
      farmerName: p.farmer?.business_name ? `${p.farmer.name || p.farmer_name} (${p.farmer.business_name})` : p.farmer?.name || p.farmer_name || '',
      farmLocation: p.farmer?.location || p.farmer?.address || '',
      category: p.category?.name || p.category_name || '',
      category_id: Number(p.category_id),
      title: p.title || '',
      batchNumber: p.batch_number || '',
      harvestDate: p.harvest_date || '',
      expiryDate: p.expiry_date || '',
      unitPrice: Number(p.unit_price || 0),
      unitType: p.unit_type || 'kg',
      quantityAvailable: Number(p.quantity_available || 0),
      storageTempCelsius: Number(p.storage_temp_celsius ?? 0),
      isOrganic: Boolean(p.is_organic),
      status: p.status || 'active',
      imageUrl: p.image_url || undefined,
      ...meta(p.updated_at || p.created_at)
    })), (local) => (local.imageUrl ? { imageUrl: local.imageUrl } : {}));
  }

  const categoryRows = settled<any[]>(categories);
  if (categoryRows) {
    any = true;
    await takeRows<OfflineCategory>('category', categoryRows.map((c) => ({
      id: Number(c.id),
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      skuCount: Number(c.product_count ?? 0),
      tempRange: '',
      iconName: '',
      ...meta(c.created_at)
    })), (local) => ({ tempRange: local.tempRange, iconName: local.iconName }));
  }

  const orderRows = settled<any[]>(orders);
  if (orderRows) {
    any = true;
    await takeRows<OfflineOrder>('order', orderRows.map((o) => ({ ...normalizeApiOrderToOrderItem(o), ...meta(o.updated_at || o.created_at) })));
  }

  const shipmentRows = settled<any[]>(shipments);
  if (shipmentRows) {
    any = true;
    const byNumber = new Map((await offlineDb.orders.toArray()).map((o) => [o.orderNumber, o]));
    await takeRows<OfflineShipment>('shipment', shipmentRows.map((s) => ({
      id: Number(s.id),
      trackingCode: s.tracking_code,
      orderNumber: s.order_number || '',
      product: byNumber.get(s.order_number)?.productTitle || s.product_title || s.order_number || '',
      supplierName: s.supplier?.business_name || s.supplier?.name || s.supplier_fleet_name || s.supplier_name || '',
      vehicleNumber: s.vehicle_number || '',
      driverName: s.driver_name || '',
      driverPhone: s.driver_phone || '',
      currentTempCelsius: Number(s.temperature_celsius ?? s.target_temp_celsius ?? 0),
      targetTempCelsius: Number(s.target_temp_celsius ?? 5),
      originHub: s.origin_hub || '',
      destinationHub: s.destination_hub || '',
      status: s.status || 'assigned',
      eta: s.status === 'delivered' ? 'Delivered' : s.estimated_delivery || '',
      etaAt: s.estimated_delivery ? new Date(serverTime(s.estimated_delivery)).toISOString() : undefined,
      checkpoints: Array.isArray(s.checkpoints) && s.checkpoints.length
        ? s.checkpoints.map((c: any) => ({ time: /(\d{2}:\d{2})/.exec(c.time ?? '')?.[1] ?? '', location: c.location || '', note: c.note || '', at: c.time ? new Date(serverTime(c.time)).toISOString() : undefined, temp: c.temperature_celsius }))
        : [
            ...(s.dispatched_at ? [{ time: s.dispatched_at, location: s.origin_hub || '', note: 'Left the hub' }] : []),
            ...(s.delivered_at ? [{ time: s.delivered_at, location: s.destination_hub || '', note: 'Delivered' }] : [])
          ],
      ...meta(s.updated_at)
    })));
  }

  const userRows = settled<any[]>(users);
  if (userRows) {
    any = true;
    await takeRows<OfflineUser>('user', userRows.map((u) => ({
      id: Number(u.id),
      role: u.role,
      full_name: u.full_name || '',
      email: u.email || '',
      phone: u.phone || '',
      business_name: u.business_name || '',
      tax_or_nid_no: u.tax_or_nid_no || '',
      address: u.address || '',
      is_verified: Boolean(u.is_verified),
      created_at: u.created_at || '',
      ...meta(u.updated_at || u.created_at)
    })));
  }

  const auditLogs = settled<AuditLogRecord[]>(logs);
  return any || auditLogs ? { auditLogs: auditLogs ?? [] } : null;
}

/* The public market reads part of the catalogue, so its rows are added without removing any. */
async function addRows<T extends SyncMetaFields & { id: number }>(table: Table<T, number>, rows: T[]): Promise<void> {
  await ensureOfflineDbSeeded();
  for (const row of rows) {
    const local = await table.get(row.id);
    if (!local || local.syncStatus === 'synced') await table.put({ ...local, ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)), syncStatus: 'synced' } as T);
  }
}

export const mergeServerProductsToDexie = (rows: OfflineProduct[]) => addRows(offlineDb.products, rows);
export const mergeServerCategoriesToDexie = (rows: OfflineCategory[]) => addRows(offlineDb.categories, rows);
