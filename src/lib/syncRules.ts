/* The rules of the waiting list, as plain functions: whose change it is, which changes may be sent as one,
   and which may go now. */
import type { SyncEntityType, SyncOperationType, SyncQueueItem } from './offlineDb';

/** Names one account on one server. The same number on another server is somebody else. */
export const ownerOf = (server: string, userId: number | string): string => `${server}#${userId}`;

/** A sample or browser-only account owns nothing on a server. */
export function accountKeyFor(server: string, user: { id?: number | string; is_demo?: boolean } | null | undefined): string | null {
  return server && user && !user.is_demo && user.id !== undefined && user.id !== null ? ownerOf(server, user.id) : null;
}

type Waiting = Pick<SyncQueueItem, 'id' | 'entityType' | 'entityId' | 'operation' | 'status' | 'payload' | 'owner' | 'tried'>;
interface Change {
  entityType: SyncEntityType;
  entityId: number;
  operation: SyncOperationType;
  payload: Record<string, any>;
  owner?: string;
}

/* An order or a truck moves one step at a time and the server checks each step, so every step is sent. */
const STEPWISE: SyncEntityType[] = ['order', 'shipment'];

/**
 * What a new change does to the waiting ones: which to drop, which one takes it in, and whether it needs a
 * line of its own. Changes of another account are never touched. One the server may already have taken is left
 * as it was sent: a retry of it is answered with the first reply, so anything added to it would be lost.
 */
export function planChange(list: Waiting[], change: Change): { drop: number[]; mergeInto?: number; payload: Record<string, any>; add: boolean } {
  const { _verificationOnly, ...rest } = change.payload;
  const same = list.filter((q) => q.entityType === change.entityType && q.entityId === change.entityId && q.owner === change.owner && (q.status === 'pending' || q.status === 'failed'));
  const last = same[same.length - 1];
  if (last && change.operation === 'delete') {
    // The server never knew about a record that was made and deleted here.
    const made = same.find((q) => q.operation === 'create');
    return { drop: same.filter((q) => !(q === made && q.tried)).map((q) => q.id!), payload: change.payload, add: !made || Boolean(made.tried) };
  }
  if (last && !last.tried && last.operation !== 'delete' && change.operation === 'update' && !STEPWISE.includes(change.entityType)) {
    // A tick on "verified" alone must not turn a full edit into a partial one.
    const payload = { ...last.payload, ...rest };
    if (_verificationOnly && last.payload._verificationOnly) payload._verificationOnly = true;
    else delete payload._verificationOnly;
    // The stock figure is counted from the one seen before the first of the edits.
    if (last.payload.quantity_was !== undefined) payload.quantity_was = last.payload.quantity_was;
    return { drop: [], mergeInto: last.id, payload, add: false };
  }
  return { drop: [], payload: change.payload, add: true };
}

const POINTERS = ['category_id', 'farmer_id', 'order_id', 'supplier_id', 'buyer_id', 'product_id'];

/** Why this change cannot go yet, or null when it can: a step waits for the one before it, and a change waits for the record it points to. */
export function heldBack(item: Waiting, list: Waiting[]): 'earlier' | 'reference' | null {
  const before = list.some((q) => q.owner === item.owner && q.entityType === item.entityType && q.entityId === item.entityId && q.id! < item.id! && q.status !== 'completed');
  if (before || (item.operation !== 'create' && item.entityId < 0)) return 'earlier';
  const lines: any[] = Array.isArray(item.payload.items) ? item.payload.items : [];
  // The order's own number is in its payload too, and is caught above.
  const points = POINTERS.some((k) => !(item.entityType === 'order' && k === 'order_id') && Number(item.payload[k]) < 0) || lines.some((l) => Number(l.product_id) < 0);
  return points ? 'reference' : null;
}

/** Only what somebody changed. An order may have taken stock since this copy was read, and an unchanged figure must not undo that. */
export function changedFields(before: Record<string, any>, after: Record<string, any>): Record<string, any> {
  const same = (a: any, b: any) => (a ?? '') === (b ?? '') || (Number.isNaN(a) && Number.isNaN(b));
  return Object.fromEntries(Object.entries(after).filter(([k, v]) => !same(v, before[k])));
}

/** What the server's answer means for a change that did not go through. */
export function verdict(error: { status?: number; isNetworkError?: boolean; data?: any } | null): 'refused' | 'signed-out' | 'later' {
  if (!error || error.isNetworkError || error.status === 429 || error.status === 503 || error.data?.code === 'in_progress') return error ? 'later' : 'refused';
  return error.status === 401 ? 'signed-out' : 'refused';
}
