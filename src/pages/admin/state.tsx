/* The desk: every record the console shows, kept live from this device's store, and the few things
   every screen needs to do with them. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import { useSearchParams } from 'react-router-dom';
import type { AuditLogRecord } from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { INQUIRIES_CHANGED, listInquiries, refreshInquiries, type Inquiry } from '../../lib/inquiries';
import {
  openRecords,
  offlineDb,
  type OfflineCategory,
  type OfflineOrder,
  type OfflineProduct,
  type OfflineShipment,
  type OfflineUser,
  type OfflineWarehouse
} from '../../lib/offlineDb';
import { useConsoleSettings, type ConsoleSettings } from '../../lib/consoleSettings';
import { unsentText } from '../../components/portal/Unsent';
import { pullFromServer } from '../../lib/syncService';
import { INITIAL_AUDIT_LOGS } from '../../mockData';

export interface ActivityLine {
  key: string;
  action: string;
  actor: string;
  role: string;
  target: string;
  at: string;
  details: Record<string, any>;
}

interface Records {
  products: OfflineProduct[];
  categories: OfflineCategory[];
  users: OfflineUser[];
  orders: OfflineOrder[];
  shipments: OfflineShipment[];
  warehouses: OfflineWarehouse[];
  activity: ActivityLine[];
}

/** Dialogs that more than one screen opens. */
export type Task =
  | { kind: 'truck'; order?: OfflineOrder }
  | { kind: 'stop'; shipment: OfflineShipment }
  | { kind: 'correct'; shipment: OfflineShipment }
  | { kind: 'cancel'; order: OfflineOrder }
  | { kind: 'order'; lot?: OfflineProduct }
  | { kind: 'server' };

interface DeskValue extends Records {
  ready: boolean;
  failed: boolean;
  inquiries: Inquiry[];
  settings: ConsoleSettings;
  /** Reads the server again. Without a server the records are already live. */
  refresh: () => Promise<void>;
  refreshing: boolean;
  /** The server wants a sign-in before it shows or takes anything. */
  needsSignIn: boolean;
  /** Does something, then says what happened. Returns false, and shows why, when it fails. */
  run: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
  say: (text: string, ok?: boolean) => void;
  message: { text: string; ok: boolean; id: number } | null;
  task: Task | null;
  start: (task: Task | null) => void;
}

const DeskContext = createContext<DeskValue | undefined>(undefined);

const EMPTY: Records = { products: [], categories: [], users: [], orders: [], shipments: [], warehouses: [], activity: [] };

const fromServerLog = (log: AuditLogRecord): ActivityLine => {
  const details = log.details || {};
  const target = details.order_number || details.tracking_code || details.title || details.full_name || details.name || details.email || '';
  return { key: `s${log.id}`, action: log.action, actor: log.user?.name || 'AgriHub', role: log.user?.role || 'system', target: String(target), at: log.created_at, details };
};

async function readAll(): Promise<Records> {
  const [products, categories, users, orders, shipments, warehouses, activity] = await Promise.all([
    offlineDb.products.toArray(),
    offlineDb.categories.toArray(),
    offlineDb.users.toArray(),
    offlineDb.orders.toArray(),
    offlineDb.shipments.toArray(),
    offlineDb.warehouses.toArray(),
    offlineDb.activity.toArray()
  ]);
  const newest = (a: { id: number; createdAt: string }, b: { id: number; createdAt: string }) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;
  return {
    products: products.sort((a, b) => a.id - b.id),
    categories: categories.sort((a, b) => a.name.localeCompare(b.name)),
    users: users.sort((a, b) => a.full_name.localeCompare(b.full_name)),
    orders: orders.sort(newest),
    shipments,
    warehouses: warehouses.sort((a, b) => a.name.localeCompare(b.name)),
    activity: activity.map((a) => ({ key: `d${a.id}`, action: a.action, actor: a.actor, role: a.role, target: a.target, at: a.createdAt, details: a.details }))
  };
}

const timeOf = (at: string) => new Date(/^\d{4}-\d\d-\d\d \d/.test(at) ? at.replace(' ', 'T') : at).getTime() || 0;

export function DeskProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useAuth();
  const { saveMode, lastSyncedAt, triggerSync, takeOutcome } = useOfflineSync();
  const { tr } = useLanguage();
  const settings = useConsoleSettings();
  const [records, setRecords] = useState<Records | null>(null);
  const [failed, setFailed] = useState(false);
  const [serverLog, setServerLog] = useState<ActivityLine[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [inquiries, setInquiries] = useState<Inquiry[]>(listInquiries);
  const [message, setMessage] = useState<DeskValue['message']>(null);
  const [task, start] = useState<Task | null>(null);
  const clear = useRef(0);

  useEffect(() => {
    let stop = () => {};
    let gone = false;
    openRecords().then(() => {
      if (gone) return;
      const sub = liveQuery(readAll).subscribe({ next: setRecords, error: () => setFailed(true) });
      stop = () => sub.unsubscribe();
    }).catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      stop();
    };
  }, []);

  useEffect(() => {
    const read = () => setInquiries(listInquiries());
    window.addEventListener(INQUIRIES_CHANGED, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(INQUIRIES_CHANGED, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  const say = useCallback((text: string, ok = true) => {
    // With a server a change is done when the server has it, not when it is saved here.
    const open = takeOutcome();
    if (ok && open) [text, ok] = [unsentText(open, tr), open.state === 'waiting'];
    window.clearTimeout(clear.current);
    setMessage({ text, ok, id: Date.now() });
    clear.current = window.setTimeout(() => setMessage(null), ok ? 4000 : 9000);
  }, [takeOutcome, tr]);
  useEffect(() => () => window.clearTimeout(clear.current), []);

  const run = useCallback(
    async (action: () => Promise<unknown>, done: string) => {
      try {
        await action();
        say(done);
        return true;
      } catch (err: any) {
        say(err?.message || 'That did not work. Try again.', false);
        return false;
      }
    },
    [say]
  );

  const pull = useCallback(async () => {
    setRefreshing(true);
    try {
      const pulled = await pullFromServer();
      setNeedsSignIn(!pulled);
      if (pulled) setServerLog(pulled.auditLogs.map(fromServerLog));
      await refreshInquiries().catch(() => undefined);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // A reachable server is read when the console opens, after signing in to it, and after every send.
  useEffect(() => {
    if (saveMode === 'server') void pull();
    else setNeedsSignIn(false);
  }, [saveMode, lastSyncedAt, currentUser?.id, currentUser?.is_demo, pull]);

  const refresh = useCallback(async () => {
    if (saveMode === 'server') {
      await triggerSync(true);
      await pull();
    } else {
      setInquiries(listInquiries());
      setRecords(await readAll());
    }
  }, [saveMode, triggerSync, pull]);

  const value = useMemo<DeskValue>(() => {
    const base = records ?? EMPTY;
    const sample = saveMode === 'device' ? INITIAL_AUDIT_LOGS.filter((l) => timeOf(l.created_at) <= Date.now()).map((l) => ({ key: `m${l.id}`, action: l.action, actor: l.actor, role: l.role, target: l.target, at: l.created_at, details: l.details })) : [];
    return {
      ...base,
      activity: [...base.activity, ...serverLog, ...sample].sort((a, b) => timeOf(b.at) - timeOf(a.at)),
      ready: records !== null,
      failed,
      inquiries,
      settings,
      refresh,
      refreshing,
      needsSignIn,
      run,
      say,
      message,
      task,
      start
    };
  }, [records, serverLog, failed, inquiries, settings, saveMode, refresh, refreshing, needsSignIn, run, say, message, task]);

  return <DeskContext.Provider value={value}>{children}</DeskContext.Provider>;
}

export function useDesk(): DeskValue {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('useDesk must be used inside DeskProvider');
  return desk;
}

/** A filter kept in the address, so a link or the back button brings the same list. */
export function useParam(name: string, fallback = ''): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (value: string) =>
      setParams(
        (now) => {
          const next = new URLSearchParams(now);
          if (value === fallback) next.delete(name);
          else next.set(name, value);
          return next;
        },
        { replace: true }
      ),
    [name, fallback, setParams]
  );
  return [params.get(name) ?? fallback, set];
}

/** The record open in the side sheet: `?open=AGRI-ORD-2026-081`. */
export function useOpen(): [string, (id: string | null) => void] {
  const [open, setOpen] = useParam('open');
  return [open, useCallback((id: string | null) => setOpen(id ?? ''), [setOpen])];
}
