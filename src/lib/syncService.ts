/* Sends changes made on this device to the optional server, brings the server's records back, and
   keeps the two apart when both changed the same record. */
import { AgriHubApi, ApiError, getApiBaseUrl, type AuditLogRecord } from '../api';
import { readPersistedSession } from '../utils/accountVault';
import { normalizeApiOrderToOrderItem } from '../utils/invoiceGenerator';
import {
  addSyncLog,
  ensureOfflineDbSeeded,
  offlineDb,
  onServer,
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
import { accountKeyFor, heldBack, planChange, verdict } from './syncRules';
import { forgetServerInquiries } from './inquiries';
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

/** Whose changes and records this page is working with, or null when nobody is signed in to the server. */
export const currentOwner = (): string | null => (onServer ? accountKeyFor(getApiBaseUrl(), readPersistedSession()) : null);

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

  const owner = currentOwner() ?? undefined;

  return offlineDb.transaction('rw', offlineDb.syncQueue, async () => {
    const list = await offlineDb.syncQueue.where('entityId').equals(change.entityId).sortBy('id');
    const plan = planChange(list, { ...change, payload, owner });
    if (plan.drop.length) await offlineDb.syncQueue.bulkDelete(plan.drop);
    if (plan.mergeInto) {
      await offlineDb.syncQueue.update(plan.mergeInto, { idempotencyKey: idempotencyKey(change.entityType, change.operation, change.entityId), entityLabel: change.entityLabel, payload: plan.payload, status: 'pending', lastError: undefined, updatedAt: now });
      return plan.mergeInto;
    }
    if (!plan.add) return null;

    return offlineDb.syncQueue.add({
      idempotencyKey: idempotencyKey(change.entityType, change.operation, change.entityId),
      entityType: change.entityType,
      entityId: change.entityId,
      entityLabel: change.entityLabel,
      operation: change.operation,
      payload,
      baseServerUpdatedAt: change.baseServerUpdatedAt,
      owner,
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
  // Later steps of the same record were taken from this one, so they go with it.
  const gone = (await offlineDb.syncQueue.where('entityId').equals(item.entityId).toArray())
    .filter((q) => q.entityType === item.entityType && q.owner === item.owner && q.status !== 'completed' && q.id! >= id)
    .map((q) => q.id!);
  await offlineDb.syncQueue.bulkDelete(gone);
  await offlineDb.conflicts.where('queueItemId').anyOf(gone).delete();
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
  // The next change to this record starts from the version this one made.
  const more = await offlineDb.syncQueue.where('entityId').equals(localId)
    .filter((q) => q.entityType === type && q.status !== 'completed')
    .modify((q) => { q.baseServerUpdatedAt = patch.serverUpdatedAt; });
  if (more) delete patch.quantityAvailable; // a later edit already shows here
  const syncStatus = more ? 'pending' : 'synced';
  if (!serverId || serverId === localId) {
    await table.update(localId, { ...patch, syncStatus, serverUpdatedAt: patch.serverUpdatedAt });
    return;
  }
  await offlineDb.transaction('rw', [table, offlineDb.products, offlineDb.shipments, offlineDb.syncQueue], async () => {
    const row = await table.get(localId);
    if (row) {
      await table.delete(localId);
      await table.put({ ...row, ...patch, id: serverId, syncStatus, serverUpdatedAt: patch.serverUpdatedAt });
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

/** The server's names for the fields of a lot. A field that is not given is left out. */
export function productPayload(p: Record<string, any>) {
  const has = (...keys: string[]) => keys.some((k) => p[k] !== undefined);
  const temp = p.storage_temp_celsius ?? p.storageTempCelsius;
  const body: Record<string, any> = {
    title: p.title,
    category_id: has('category_id') ? Number(p.category_id) : undefined,
    farmer_id: p.farmer_id ? Number(p.farmer_id) : undefined,
    batch_number: p.batch_number ?? p.batchNumber,
    harvest_date: has('harvest_date', 'harvestDate') ? p.harvest_date || p.harvestDate || null : undefined,
    expiry_date: has('expiry_date', 'expiryDate') ? p.expiry_date || p.expiryDate || null : undefined,
    unit_price: has('unit_price', 'unitPrice') ? Number(p.unit_price ?? p.unitPrice) : undefined,
    unit_type: p.unit_type || p.unitType,
    quantity_available: has('quantity_available', 'quantityAvailable') ? Number(p.quantity_available ?? p.quantityAvailable) : undefined,
    storage_temp_celsius: has('storage_temp_celsius', 'storageTempCelsius') ? (temp === null || temp === '' || !Number.isFinite(Number(temp)) ? null : Number(temp)) : undefined,
    is_organic: has('is_organic', 'isOrganic') ? Boolean(p.is_organic ?? p.isOrganic) : undefined,
    status: p.status,
    image_url: p.image_url ?? p.imageUrl
  };
  return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
}

interface Sent {
  serverId?: number;
  patch?: Record<string, any>;
  password?: string;
}

async function send(item: SyncQueueItem, role: string): Promise<Sent> {
  const { idempotencyKey: key, payload: p, entityId: id, operation } = item;
  const numbered = (res: { data?: any }) => (res.data?.id ? Number(res.data.id) : undefined);

  switch (item.entityType) {
    case 'product': {
      if (operation === 'delete') {
        if (id > 0) await AgriHubApi.deleteAdminProduct(id, key);
        return {};
      }
      const admin = role === 'admin';
      const body = productPayload(p) as any;
      const res = operation === 'create'
        ? await (admin ? AgriHubApi.createAdminProduct(body, key) : AgriHubApi.createProduct(body, key))
        : await (admin ? AgriHubApi.updateAdminProduct({ ...body, id }, key) : AgriHubApi.updateProduct({ ...body, ...(p.quantity_was === undefined ? {} : { quantity_was: p.quantity_was }), id }, key));
      const made = res.data ?? {};
      return {
        serverId: operation === 'create' ? numbered(res) : undefined,
        patch: { ...(made.updated_at ? { serverUpdatedAt: made.updated_at } : {}), ...(made.status ? { status: made.status } : {}), ...(made.batch_number ? { batchNumber: made.batch_number } : {}), ...(made.quantity_available === undefined ? {} : { quantityAvailable: Number(made.quantity_available) }) }
      };
    }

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
        return { serverId: made?.order_id, patch: made ? { orderNumber: made.order_number, ...(made.invoice_number ? { invoiceNumber: made.invoice_number } : {}) } : undefined };
      }
      if (operation === 'update') {
        const res = await AgriHubApi.updateOrderStatus(id, p.status || p.orderStatus, key);
        return { patch: res.data?.payment_status ? { paymentStatus: res.data.payment_status } : undefined };
      }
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
      if (operation === 'update' && id > 0 && p.last_stop) {
        await AgriHubApi.correctLastStop({ shipment_id: id, ...p.last_stop }, key);
      } else if (operation === 'update' && id > 0) {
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
    return at && String(at) !== item.baseServerUpdatedAt ? { data: found, at: String(at) } : null;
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
    detectedAt: now,
    owner: item.owner
  });
  await offlineDb.syncQueue.update(item.id!, { status: 'conflict', lastError: reason, updatedAt: now });
  await tableFor(item.entityType).update(item.entityId, { syncStatus: 'conflict' });
  await addSyncLog({ level: 'warning', action: 'CONFLICT', entityType: item.entityType, entityId: item.entityId, message: `"${item.entityLabel}" was changed here and on the server. Choose which to keep.` });
}

const idle = (message: string, extra: Partial<SyncRunSummary> = {}): SyncRunSummary => ({ attempted: 0, synced: 0, failed: 0, conflicts: 0, skippedOffline: true, message, ...extra });

let running: Promise<unknown> = Promise.resolve();
let halted = false;

/**
 * Sends what the signed-in account has waiting, oldest first. Runs follow each other, so a change saved
 * during one is never missed. `again` also offers what the server refused before.
 */
export function runSyncCycle(again = false): Promise<SyncRunSummary> {
  const run = running.then(() => sendAll(again));
  running = run.catch(() => undefined);
  return run;
}

const SIGN_IN = 'Sign in to the server to send the waiting changes.';

async function sendAll(again: boolean): Promise<SyncRunSummary> {
  await ensureOfflineDbSeeded();
  if (!onServer) return idle('Everything is saved on this device.');
  if (halted) return idle('Signing out.');
  const owner = currentOwner();
  if (!owner) return idle(SIGN_IN, { awaitingAuth: true });

  const mine = () => offlineDb.syncQueue.filter((q) => q.owner === owner && q.status !== 'completed').sortBy('id');
  // A tab closed in the middle of a run leaves its change marked as being sent.
  const stale = Date.now() - 60_000;
  await offlineDb.syncQueue.where('status').equals('syncing').filter((q) => new Date(q.updatedAt).getTime() < stale).modify({ status: 'pending' });

  const wanted = (q: SyncQueueItem) => q.status === 'pending' || (again && q.status === 'failed');
  if (!(await mine()).some(wanted)) return idle('Nothing is waiting to be sent.', { skippedOffline: false });
  if (!navigator.onLine) return idle('No connection. Changes are saved here and will be sent later.');

  let role = '';
  try {
    const me = await AgriHubApi.getMe();
    // Another tab may have signed in as somebody else: this account's changes are not theirs to send.
    if (!me.success || accountKeyFor(getApiBaseUrl(), me.data) !== owner) return idle(SIGN_IN, { awaitingAuth: true });
    role = me.data.role;
  } catch (err: any) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) return idle(SIGN_IN, { awaitingAuth: true });
    return idle(err?.message || 'The server is not answering.');
  }

  const issuedPasswords: { name: string; password: string }[] = [];
  const tried = new Set<number>();
  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  let awaitingAuth = false;

  while (!halted) {
    // Read again every time: an earlier step may have renumbered this one.
    const list = await mine();
    const item = list.find((q) => !tried.has(q.id!) && wanted(q) && !heldBack(q, list));
    if (!item) break;
    const id = item.id!;
    tried.add(id);
    await offlineDb.syncQueue.update(id, { status: 'syncing', tried: true, updatedAt: new Date().toISOString() });

    try {
      // A farmer sends only the fields they changed, so there is nothing to clash with.
      const newer = role === 'admin' ? await newerOnServer(item) : null;
      if (newer) {
        await holdForDecision(item, newer.data, newer.at, 'Changed here and on the server.');
        conflicts++;
        continue;
      }
      const sent = await send(item, role);
      await offlineDb.syncQueue.update(id, { status: 'completed', lastError: undefined, updatedAt: new Date().toISOString() });
      if (item.operation !== 'delete') await markSynced(item.entityType, item.entityId, sent.serverId, sent.patch);
      if (sent.password) issuedPasswords.push({ name: item.entityLabel, password: sent.password });
      synced++;
      await addSyncLog({ level: 'success', action: 'SENT', entityType: item.entityType, entityId: sent.serverId ?? item.entityId, message: `Sent "${item.entityLabel}" to the server.` });
    } catch (err: any) {
      const api = err instanceof ApiError ? err : null;
      const now = new Date().toISOString();

      if (role === 'admin' && api?.status === 409 && api.data?.data?.id && item.entityType in MERGEABLE) {
        await holdForDecision(item, api.data.data, api.data.data.updated_at ?? '', api.message);
        conflicts++;
        continue;
      }
      const reason = err?.message || 'The server did not accept the change.';
      const means = verdict(api);
      if (means !== 'refused') {
        // The connection or the session is gone; the rest would meet the same end.
        await offlineDb.syncQueue.update(id, { status: 'pending', lastError: means === 'signed-out' ? SIGN_IN : reason, updatedAt: now });
        awaitingAuth = means === 'signed-out';
        await addSyncLog({ level: 'warning', action: 'WAITING', entityType: item.entityType, entityId: item.entityId, message: `"${item.entityLabel}" is waiting: ${awaitingAuth ? SIGN_IN : reason}` });
        break;
      }
      await offlineDb.syncQueue.update(id, { status: 'failed', tried: !api || Number(api.status) >= 500, retryCount: item.retryCount + 1, lastError: reason, errorCode: api?.data?.code, updatedAt: now });
      // They have now been told what is left, so the next figure they set is counted from that.
      if (api?.data?.code === 'stock_moved') await offlineDb.syncQueue.update(id, { payload: { ...item.payload, quantity_was: Number(api.data.data.quantity_available) } });
      if (item.operation !== 'delete') await tableFor(item.entityType).update(item.entityId, { syncStatus: 'error' });
      failed++;
      await addSyncLog({ level: 'error', action: 'REFUSED', entityType: item.entityType, entityId: item.entityId, message: `The server refused "${item.entityLabel}": ${reason}` });
    }
  }

  return { attempted: tried.size, synced, failed, conflicts, skippedOffline: false, awaitingAuth, message: `${synced} sent, ${failed} refused, ${conflicts} to decide.`, issuedPasswords };
}

/** How one saved change ended up, for the screen that made it. */
export type SaveOutcome = { state: 'sent' | 'waiting' | 'clash' } | { state: 'refused'; reason: string; code?: string };

export async function outcomeOf(queueItemId: number | null): Promise<SaveOutcome> {
  const item = queueItemId === null ? undefined : await offlineDb.syncQueue.get(queueItemId);
  if (!item || item.status === 'completed') return { state: 'sent' };
  if (item.status === 'failed') return { state: 'refused', reason: item.lastError ?? '', code: item.errorCode };
  return { state: item.status === 'conflict' ? 'clash' : 'waiting' };
}

/* ---------- Whose records are on this device ---------- */

export const HOLDER_KEY = 'agrihub_records_of';

/**
 * Makes the server records on this device those of `owner`. Whoever was here before takes theirs along: the
 * tables are emptied, and what they had not sent yet stays in the waiting list under their name, with the
 * record as they left it. Lots on sale and categories are public, so those stay.
 */
export async function adoptAccount(owner: string | null): Promise<void> {
  if (!onServer) return;
  let before: string | null = null;
  try {
    before = localStorage.getItem(HOLDER_KEY);
  } catch {
    // Storage is blocked: treat it as nobody's.
  }
  if (before === owner) return;
  halted = true;
  try {
    await running;
    if (before) await putAway(before);
    if (owner) await takeOut(owner);
    if (owner) localStorage.setItem(HOLDER_KEY, owner);
    else localStorage.removeItem(HOLDER_KEY);
  } finally {
    halted = false;
  }
}

const RECORD_TABLES = [offlineDb.products, offlineDb.categories, offlineDb.users, offlineDb.orders, offlineDb.shipments] as Table<any, number>[];

async function putAway(owner: string): Promise<void> {
  forgetServerInquiries();
  await offlineDb.transaction('rw', [...RECORD_TABLES, offlineDb.syncQueue, offlineDb.conflicts, offlineDb.activity, offlineDb.syncLogs], async () => {
    for (const q of await offlineDb.syncQueue.filter((x) => x.owner === owner).toArray()) {
      if (q.status === 'completed') await offlineDb.syncQueue.delete(q.id!);
      else if (q.operation !== 'delete') await offlineDb.syncQueue.update(q.id!, { status: q.status === 'syncing' ? 'pending' : q.status, row: await tableFor(q.entityType).get(q.entityId) });
    }
    await offlineDb.conflicts.filter((c) => c.status === 'resolved' || Boolean(c.sample)).delete();
    for (const table of [offlineDb.products, offlineDb.categories] as Table<any, number>[]) await table.filter((r) => r.syncStatus !== 'synced' || r.status === 'archived').delete();
    for (const table of [offlineDb.users, offlineDb.orders, offlineDb.shipments, offlineDb.activity, offlineDb.syncLogs] as Table<any, number>[]) await table.clear();
  });
}

async function takeOut(owner: string): Promise<void> {
  await offlineDb.transaction('rw', [...RECORD_TABLES, offlineDb.syncQueue], async () => {
    for (const q of await offlineDb.syncQueue.filter((x) => x.owner === owner && x.status !== 'completed').sortBy('id')) {
      if (q.operation === 'delete') await tableFor(q.entityType).delete(q.entityId);
      else if (q.row) await tableFor(q.entityType).put({ ...q.row, id: q.entityId });
      await offlineDb.syncQueue.update(q.id!, { row: undefined });
    }
  });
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
  if (conflict.sample) return offlineDb.conflicts.delete(conflictId); // nothing stands behind it
  const now = new Date().toISOString();
  const { entityType: type, entityId, queueItemId } = conflict;
  const pick = resolution === 'server' ? conflict.serverData : resolution === 'merge' && mergedPayload ? mergedPayload : conflict.localData;
  const values = Object.fromEntries(Object.entries(comparable(type, pick)).filter(([, v]) => v !== undefined));

  await tableFor(type).update(entityId, { ...values, syncStatus: resolution === 'server' ? 'synced' : 'pending', serverUpdatedAt: conflict.serverUpdatedAt || undefined, localUpdatedAt: now });
  if (resolution === 'server') {
    await offlineDb.syncQueue.update(queueItemId, { status: 'completed', lastError: undefined, updatedAt: now });
  } else {
    const snake = type === 'product'
      ? { ...values, unit_price: values.unitPrice, quantity_available: values.quantityAvailable }
      : values;
    await offlineDb.syncQueue.update(queueItemId, {
      idempotencyKey: idempotencyKey(type, 'update', entityId),
      tried: false,
      payload: { ...conflict.localData, ...snake },
      baseServerUpdatedAt: conflict.serverUpdatedAt || undefined,
      status: 'pending',
      lastError: undefined,
      updatedAt: now
    });
  }
  await offlineDb.conflicts.update(conflictId, { status: 'resolved', resolution, resolvedAt: now });
  await addSyncLog({ level: 'success', action: 'DECIDED', entityType: type, entityId, message: `Kept ${resolution === 'server' ? 'the server version' : resolution === 'local' ? 'this device’s version' : 'a mix of both'} of "${conflict.entityLabel}".` });
}

/** A made-up clash on a made-up lot, so the choice screen can be tried. It is not a record and is never sent. */
export async function createDemoConflictSample(): Promise<void> {
  await ensureOfflineDbSeeded();
  const now = new Date().toISOString();
  await offlineDb.conflicts.add({
    queueItemId: 0,
    entityType: 'product',
    entityId: 0,
    entityLabel: 'Sample lot',
    localData: { title: 'Sample lot', unitPrice: 25, quantityAvailable: 500, status: 'active' },
    serverData: { title: 'Sample lot', unitPrice: 22, quantityAvailable: 460, status: 'active' },
    localUpdatedAt: now,
    serverUpdatedAt: now,
    status: 'unresolved',
    detectedAt: now,
    owner: currentOwner() ?? undefined,
    sample: true
  });
}

/* ---------- Bringing the server's records here ---------- */

/** Takes the server's rows, leaving alone anything this account changed here and has not sent. */
async function takeRows<T extends SyncMetaFields & { id: number }>(owner: string, type: SyncEntityType, rows: T[], keep: (local: T) => Partial<T> = () => ({})): Promise<void> {
  const table = tableFor(type) as Table<T, number>;
  await offlineDb.transaction('rw', table, offlineDb.syncQueue, async () => {
    if (currentOwner() !== owner) return; // signed out while the server was answering
    const waiting = new Set((await offlineDb.syncQueue.where('entityType').equals(type).filter((q) => q.owner === owner && q.status !== 'completed').toArray()).map((q) => q.entityId));
    const onList = new Set(rows.map((r) => r.id));
    for (const row of rows) {
      if (waiting.has(row.id)) continue;
      const local = await table.get(row.id);
      await table.put({ ...row, ...(local ? keep(local) : {}), syncStatus: 'synced' });
    }
    // Rows the server no longer has are gone, unless they wait to be sent.
    await table.filter((r) => r.syncStatus === 'synced' && !onList.has(r.id) && !waiting.has(r.id)).delete();
  });
}

const settled = <T,>(r: PromiseSettledResult<{ success: boolean; data?: T }>): T | null => (r.status === 'fulfilled' && r.value.success ? r.value.data ?? null : null);

/** Reads what the signed-in account may see from the server into this device. Null when nothing could be read. */
export async function pullFromServer(): Promise<{ auditLogs: AuditLogRecord[] } | null> {
  const owner = currentOwner();
  if (!owner) return null;
  await ensureOfflineDbSeeded();
  const role = readPersistedSession()?.role;
  const admin = role === 'admin';
  const none = Promise.resolve({ success: false });
  const [products, categories, orders, shipments, users, logs] = await Promise.allSettled([
    admin ? AgriHubApi.getAdminProducts() : AgriHubApi.getProducts(),
    admin ? AgriHubApi.getAdminCategories() : AgriHubApi.getCategories(),
    AgriHubApi.getOrders(),
    AgriHubApi.getShipments(),
    // A farmer sees the carriers they can book, and nobody else.
    admin ? AgriHubApi.getUsers() : role === 'farmer' ? AgriHubApi.getCarriers() : none,
    admin ? AgriHubApi.getAuditLogs(100) : none
  ] as Promise<{ success: boolean; data?: any }>[]);
  const now = new Date().toISOString();
  const meta = (at?: string): SyncMetaFields => ({ syncStatus: 'synced', localUpdatedAt: now, serverUpdatedAt: at || now });
  let any = false;

  const productRows = settled<any[]>(products);
  if (productRows) {
    any = true;
    await takeRows<OfflineProduct>(owner, 'product', productRows.map((p) => ({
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
      storageTempCelsius: Number(p.storage_temp_celsius ?? NaN),
      isOrganic: Number(p.is_organic) === 1,
      status: p.status || 'active',
      imageUrl: p.image_url || undefined,
      ...meta(p.updated_at || p.created_at)
    })), (local) => (local.imageUrl ? { imageUrl: local.imageUrl } : {}));
  }

  const categoryRows = settled<any[]>(categories);
  if (categoryRows) {
    any = true;
    await takeRows<OfflineCategory>(owner, 'category', categoryRows.map((c) => ({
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
    await takeRows<OfflineOrder>(owner, 'order', orderRows.map((o) => ({
      ...normalizeApiOrderToOrderItem(o),
      // Still without a truck: a carrier sees the goods and the districts, not the buyer or the money.
      ...(o.needs_carrier ? { openRun: { from: o.pickup_districts ?? [], to: o.delivery_district ?? '', weightKg: o.weight_kg ?? null, tempCelsius: o.storage_temp_celsius ?? null } } : {}),
      ...meta(o.updated_at || o.created_at)
    })));
  }

  const shipmentRows = settled<any[]>(shipments);
  if (shipmentRows) {
    any = true;
    const byNumber = new Map((await offlineDb.orders.toArray()).map((o) => [o.orderNumber, o]));
    await takeRows<OfflineShipment>(owner, 'shipment', shipmentRows.map((s) => ({
      id: Number(s.id),
      trackingCode: s.tracking_code,
      orderNumber: s.order_number || '',
      product: s.cargo || byNumber.get(s.order_number)?.productTitle || s.order_number || '',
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
        ? s.checkpoints.map((c: any) => ({ time: /(\d{2}:\d{2})/.exec(c.time ?? '')?.[1] ?? '', location: c.location || '', note: c.note || '', at: c.time ? new Date(serverTime(c.time)).toISOString() : undefined, temp: c.temperature_celsius, stamp: c.time || undefined }))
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
    await takeRows<OfflineUser>(owner, 'user', userRows.map((u) => ({
      id: Number(u.id),
      role: u.role ?? 'supplier',
      full_name: u.full_name || '',
      email: u.email || '',
      phone: u.phone || '',
      business_name: u.business_name || '',
      tax_or_nid_no: u.tax_or_nid_no || '',
      address: u.address || '',
      is_verified: u.is_verified === undefined || Boolean(u.is_verified),
      created_at: u.created_at || '',
      ...meta(u.updated_at || u.created_at)
    })));
  }

  const auditLogs = settled<AuditLogRecord[]>(logs);
  return any || auditLogs ? { auditLogs: auditLogs ?? [] } : null;
}

/* ---------- The public catalogue ---------- */

/** Adds the server's rows. `gone` picks the saved rows that should have been among them and no longer exist. */
async function addRows<T extends SyncMetaFields & { id: number }>(table: Table<T, number>, rows: T[], gone: (row: T) => boolean): Promise<void> {
  await ensureOfflineDbSeeded();
  await offlineDb.transaction('rw', table, async () => {
    for (const row of rows) {
      const local = await table.get(row.id);
      if (!local || local.syncStatus === 'synced') await table.put({ ...local, ...Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)), syncStatus: 'synced' } as T);
    }
    const now = new Set(rows.map((r) => r.id));
    await table.filter((r) => r.syncStatus === 'synced' && !now.has(r.id) && gone(r)).delete();
  });
}

export function mergeServerProductsToDexie(rows: OfflineProduct[]): Promise<void> {
  const me = readPersistedSession();
  // A farmer's workspace asks for their own lots only; the market asks for every lot.
  const own = me?.role === 'farmer' && rows.every((r) => r.farmer_id === Number(me.id));
  return addRows(offlineDb.products, me ? rows : rows.filter((r) => r.status !== 'archived'), (r) => !own || r.farmer_id === Number(me.id));
}

export const mergeServerCategoriesToDexie = (rows: OfflineCategory[]) => addRows(offlineDb.categories, rows, () => true);
