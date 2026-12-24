import { describe, expect, it } from 'vitest';
import { ORDER_NEXT } from './orderFlow';
import type { SyncQueueItem } from './offlineDb';
import { accountKeyFor, changedFields, heldBack, planChange, verdict } from './syncRules';
import { fingerprint, isOldSample } from './oldSample';

const API = 'https://farm.example/api';
const farmer = accountKeyFor(API, { id: 7 })!, admin = accountKeyFor(API, { id: 1 })!;
let id = 0;
const item = (over: Partial<SyncQueueItem>): SyncQueueItem => ({
  id: ++id, idempotencyKey: String(id), entityType: 'product', entityId: 12, entityLabel: 'Guava', operation: 'update', payload: {}, status: 'pending', retryCount: 0, createdAt: '', updatedAt: '', owner: farmer, ...over
});

/** Adds changes the way the waiting list does. */
function queue(changes: Parameters<typeof planChange>[1][]): SyncQueueItem[] {
  let list: SyncQueueItem[] = [];
  for (const c of changes) {
    const plan = planChange(list, c);
    list = list.filter((q) => !plan.drop.includes(q.id!)).map((q) => (q.id === plan.mergeInto ? { ...q, payload: plan.payload, status: 'pending' } : q));
    if (plan.add) list.push(item({ ...c, payload: plan.payload }));
  }
  return list;
}

describe('whose change it is', () => {
  it('names one account on one server', () => {
    expect(farmer).not.toBe(admin);
    expect(accountKeyFor('https://other.example/api', { id: 7 })).not.toBe(farmer);
  });
  it('gives sample accounts, visitors and browser-only mode nothing to send', () => {
    expect(accountKeyFor(API, { id: 1, is_demo: true })).toBeNull();
    expect(accountKeyFor(API, null)).toBeNull();
    expect(accountKeyFor('', { id: 1 })).toBeNull();
  });
  it('never mixes two accounts in one line', () => {
    const list = queue([
      { entityType: 'product', entityId: 12, operation: 'update', payload: { unit_price: 90 }, owner: farmer },
      { entityType: 'product', entityId: 12, operation: 'update', payload: { status: 'archived' }, owner: admin }
    ]);
    expect(list.map((q) => [q.owner, q.payload])).toEqual([[farmer, { unit_price: 90 }], [admin, { status: 'archived' }]]);
    expect(planChange(list, { entityType: 'product', entityId: 12, operation: 'delete', payload: {}, owner: admin }).drop).toEqual([list[1].id]);
    expect(heldBack(list[1], list)).toBeNull(); // the farmer's waiting change does not hold up the admin's
  });
});

describe('what is sent as one', () => {
  it('joins edits of a lot, and forgets one made and deleted here', () => {
    const lot = { entityType: 'product' as const, entityId: -5, owner: farmer };
    const list = queue([{ ...lot, operation: 'create', payload: { title: 'Guava', unit_price: 80 } }, { ...lot, operation: 'update', payload: { unit_price: 85 } }]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ operation: 'create', payload: { title: 'Guava', unit_price: 85 } });
    expect(queue([{ ...lot, operation: 'create', payload: {} }, { ...lot, operation: 'delete', payload: {} }])).toEqual([]);
  });
  it('never adds to a change the server may already have taken', () => {
    const lot = { entityType: 'product' as const, entityId: 12, operation: 'update' as const, owner: farmer };
    const sent = item({ payload: { unit_price: 95 }, tried: true });
    expect(planChange([sent], { ...lot, payload: { unit_price: 100 } })).toMatchObject({ drop: [], add: true, payload: { unit_price: 100 } });
    const made = item({ entityId: -5, operation: 'create', tried: true });
    // It may be on the server, so it is numbered first and deleted after.
    expect(planChange([made], { ...lot, entityId: -5, operation: 'delete', payload: {} })).toMatchObject({ drop: [], add: true });
  });
  it('counts a stock edit from the figure seen before the first one', () => {
    const lot = { entityType: 'product' as const, entityId: 12, operation: 'update' as const, owner: farmer };
    const [one] = queue([{ ...lot, payload: { quantity_available: 1500, quantity_was: 1400 } }, { ...lot, payload: { quantity_available: 1600, quantity_was: 1500 } }]);
    expect(one.payload).toEqual({ quantity_available: 1600, quantity_was: 1400 });
  });
  it('sends every step of an order, one it could legally take after the other', () => {
    for (const operation of ['update', 'create'] as const) {
      const order = { entityType: 'order' as const, entityId: operation === 'create' ? -9 : 9, owner: admin };
      const steps = ['confirmed', 'processing', 'shipped'] as const;
      const list = queue([
        ...(operation === 'create' ? [{ ...order, operation, payload: { items: [{ product_id: 3, quantity: 5 }] } }] : []),
        ...steps.map((status) => ({ ...order, operation: 'update' as const, payload: { order_id: order.entityId, status } }))
      ]);
      const sent = list.filter((q) => q.operation === 'update').map((q) => q.payload.status as (typeof steps)[number]);
      expect(sent).toEqual(steps);
      ['placed' as const, ...sent].reduce((from, to) => { expect(ORDER_NEXT[from]).toContain(to); return to; });
    }
  });
  it('sends every step of a truck too', () => {
    const run = { entityType: 'shipment' as const, entityId: 4, operation: 'update' as const, owner: admin };
    expect(queue([{ ...run, payload: { status: 'dispatched' } }, { ...run, payload: { status: 'arrived' } }])).toHaveLength(2);
  });
});

describe('what may go now', () => {
  it('holds a step until the one before it is through', () => {
    const [a, b] = [item({ entityType: 'order', payload: { status: 'confirmed' }, status: 'failed' }), item({ entityType: 'order', payload: { status: 'processing' } })];
    expect(heldBack(b, [a, b])).toBe('earlier');
    expect(heldBack(b, [{ ...a, status: 'completed' }, b])).toBeNull();
  });
  it('one refusal holds back nothing else', () => {
    const [bad, other] = [item({ status: 'failed' }), item({ entityId: 13 })];
    expect(heldBack(other, [bad, other])).toBeNull();
  });
  it('waits for a record the server has not numbered', () => {
    const truck = item({ entityType: 'shipment', entityId: -1, operation: 'create', payload: { order_id: -9 } });
    expect(heldBack(truck, [truck])).toBe('reference');
    const order = item({ entityType: 'order', entityId: -9, operation: 'create', payload: { items: [{ product_id: -2 }] } });
    expect(heldBack(order, [order])).toBe('reference');
  });
  it('reads the answer: refused, signed out, or later', () => {
    expect([403, 422, 409, 404].map((status) => verdict({ status }))).toEqual(['refused', 'refused', 'refused', 'refused']);
    expect(verdict({ status: 401 })).toBe('signed-out');
    expect([verdict({ isNetworkError: true }), verdict({ status: 503 }), verdict({ status: 429 })]).toEqual(['later', 'later', 'later']);
    expect(verdict({ status: 409, data: { code: 'in_progress' } })).toBe('later');
  });
  it('sends only the fields a farmer changed', () => {
    const was = { title: 'Guava', unit_price: 80, quantity_available: 900, expiry_date: null, storage_temp_celsius: NaN };
    expect(changedFields(was, { ...was, unit_price: 85, expiry_date: '' })).toEqual({ unit_price: 85 });
  });
});

describe('the first site’s sample', () => {
  const hub = {
    id: 1, code: 'WH-DHK-01', name: 'Dhaka Central Cold Hub', region: 'Dhaka', address: 'Plot 8B, Tejgaon Industrial Corridor, Dhaka', capacityTons: 1200, occupiedTons: 840,
    tempRangeCelsius: '2°C - 6°C', managerName: 'Mahmudul Hasan', status: 'operational'
  };
  it('ignores the order of fields and the bookkeeping ones', () => {
    expect(fingerprint({ ...hub, syncStatus: 'synced', localUpdatedAt: 'x' })).toBe(fingerprint(Object.fromEntries(Object.entries(hub).reverse())));
  });
  it('knows an untouched record and leaves a changed one alone', () => {
    const saved = { ...hub, syncStatus: 'synced', localUpdatedAt: '2026-11-20T00:00:00Z', serverUpdatedAt: '2026-11-20T00:00:00Z' };
    expect(isOldSample(saved)).toBe(true);
    expect(isOldSample({ ...saved, name: 'Our own hub' })).toBe(false); // renamed by the owner, and still marked as synced
    expect(isOldSample({ ...saved, id: 9, code: 'WH-KHL-09' })).toBe(false); // added by the owner
  });
});
