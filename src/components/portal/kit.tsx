/* What the three workspaces share: the frame with its tabs, the task list, and the way an action reports back. */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { StockError } from '../../lib/orderFlow';
import { formatNumber } from '../../utils/formatters';
import { useRecords } from './records';
import { personText } from './roles';
import { offlineDb, onServer } from '../../lib/offlineDb';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import Unsent, { unsentText } from './Unsent';

export interface Tab { id: string; label: string; count?: number; panel: ReactNode }

/** A server takes nothing from a farmer or carrier whose papers are not checked, so their buttons wait too. */
export const blockedOn = (user: any): boolean => onServer && (user?.role === 'farmer' || user?.role === 'supplier') && !user.is_verified;

/** Name and headline on top, tabs under it. The open tab is in the address, so Back works. */
export function Desk({ user, title, tabs, run, busy }: { user: any; title: ReactNode; tabs: Tab[]; run: Run; busy: string | null }) {
  const { language, tr } = useLanguage();
  const [params, setParams] = useSearchParams();
  const open = tabs.find((t) => t.id === params.get('tab')) ?? tabs[0];
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const row = useRecords(async () => (await offlineDb.users.filter((u) => u.email.toLowerCase() === String(user.email).toLowerCase()).first()) ?? null, [user.email]);
  const verified = onServer ? !blockedOn(user) : row && !(row instanceof Error) ? row.is_verified : user.is_verified !== false;

  const go = (id: string) => {
    const next = new URLSearchParams();
    if (id !== tabs[0].id) next.set('tab', id);
    setParams(next, { preventScrollReset: true });
  };
  const onKey = (e: KeyboardEvent) => {
    const i = tabs.indexOf(open), to = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i + tabs.length - 1) % tabs.length] : null;
    if (!to) return;
    e.preventDefault();
    go(to.id);
    buttons.current[to.id]?.focus();
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8 lg:pt-12">
      <p className="text-ink-2">{personText(user.full_name, language)}{user.business_name && <span className="text-ink-3">, {personText(user.business_name, language)}</span>}</p>
      <h1 className="display mt-1.5 text-balance text-3xl sm:text-5xl">{title}</h1>
      {!verified && (
        <p className="mt-4 max-w-2xl border-l-2 border-leaf pl-4 text-ink-2">
          {onServer ? (
            <>
              <strong className="block text-ink">{tr('We are checking your papers', 'আপনার কাগজপত্র দেখা হচ্ছে')}</strong>
              {user.role === 'farmer'
                ? tr('Someone at AgriHub is checking your NID or trade licence. You can list lots, confirm orders and book trucks once they are checked, not before.', 'অ্যাগ্রিহাবের কেউ আপনার এনআইডি বা ট্রেড লাইসেন্স মিলিয়ে দেখছেন। দেখা শেষ হলে লট দিতে, অর্ডার নিশ্চিত করতে ও ট্রাক বুক করতে পারবেন, তার আগে নয়।')
                : tr('Someone at AgriHub is checking your NID or trade licence. Until that is done you cannot take or update runs.', 'অ্যাগ্রিহাবের কেউ আপনার এনআইডি বা ট্রেড লাইসেন্স মিলিয়ে দেখছেন। শেষ না হওয়া পর্যন্ত ট্রিপ নেওয়া বা হালনাগাদ করা যাবে না।')}
            </>
          ) : tr('Your account is not verified yet. Someone at AgriHub is checking the number you gave; everything here works in the meantime.', 'আপনার অ্যাকাউন্ট এখনও যাচাই হয়নি। আপনার দেওয়া নম্বরটি অ্যাগ্রিহাবের কেউ মিলিয়ে দেখছেন; ততক্ষণ এখানে সব কাজ করা যাবে।')}
        </p>
      )}
      <Unsent run={run} busy={busy} />
      <div role="tablist" aria-label={tr('Workspace', 'ওয়ার্কস্পেস')} onKeyDown={onKey} className="mt-7 flex gap-x-7 relative overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => (
          <button key={t.id} ref={(el) => { buttons.current[t.id] = el; }} type="button" role="tab" id={`tab-${t.id}`} aria-selected={t === open} aria-controls="desk-panel" tabIndex={t === open ? 0 : -1} onClick={() => go(t.id)} className={`relative flex min-h-12 shrink-0 items-center gap-2 font-semibold transition-colors ${t === open ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}>
            {t.label}
            {!!t.count && <span className={`font-mono text-sm ${t === open ? 'text-leaf' : ''}`}>{formatNumber(t.count, language)}</span>}
            {t === open && <motion.span layoutId="desk-tab" className="absolute inset-x-0 bottom-0 h-[3px] bg-leaf" transition={{ type: 'spring', stiffness: 420, damping: 38 }} />}
          </button>
        ))}
      </div>
      <div id="desk-panel" role="tabpanel" aria-labelledby={`tab-${open.id}`} key={open.id} className="pt-8">{open.panel}</div>
    </div>
  );
}

/** What cancelling does to the money: only what was held or paid can go back. */
export const moneyBack = (payment: string, tr: (en: string, bn: string) => string) =>
  payment === 'escrow_held' || payment === 'paid'
    ? tr('What was paid is marked refunded.', 'দেওয়া টাকা ফেরত হিসেবে লেখা হবে।')
    : tr('Nothing has been paid for it yet.', 'এর জন্য এখনও কোনো টাকা দেওয়া হয়নি।');

/* ---------- Actions ---------- */

export type Run = (key: string, work: () => Promise<unknown>, done: string) => Promise<boolean>;

/** Runs a change, one at a time, and says in plain words how it went. */
export function useActions(): { busy: string | null; run: Run; note: ReactNode } {
  const { tr } = useLanguage();
  const { takeOutcome } = useOfflineSync();
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad: boolean; key: number } | null>(null);
  const lock = useRef(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), said.bad ? 9000 : 4200);
    return () => clearTimeout(t);
  }, [said]);

  const run = useCallback<Run>(async (key, work, done) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(key);
    try {
      takeOutcome();
      await work();
      const open = takeOutcome();
      setSaid({ text: open ? unsentText(open, tr) : done, bad: open?.state === 'refused', key: Date.now() });
      return true;
    } catch (e: any) {
      const bn = e?.bn ?? (e instanceof StockError ? 'এই লটে যথেষ্ট পণ্য নেই।' : /cannot be/.test(e?.message) ? 'এর মধ্যে অবস্থা বদলে গেছে, তাই এই ধাপ এখন নেওয়া যাবে না।' : 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
      setSaid({ text: tr(e?.message || 'That was not saved. Try again.', bn), bad: true, key: Date.now() });
      return false;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, [tr, takeOutcome]);

  // At the top on a phone and in the lower left corner on a wide screen: the buttons of a dialog are never under it.
  const note = (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-[4.75rem] z-[130] flex justify-center lg:bottom-5 lg:left-8 lg:top-auto lg:justify-start">
      <AnimatePresence>
        {said && (
          <motion.p key={said.key} initial={reduce ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className={`rounded-lg max-w-md border-l-4 px-5 py-3 font-semibold shadow-lg ${said.bad ? 'border-chili bg-chili-soft text-chili' : 'border-leaf bg-ink text-canvas'}`}>
            {said.text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
  return { busy, run, note };
}

/* ---------- What needs doing ---------- */

export interface Task { key: string; tone: 'chili' | 'grain' | 'leaf'; ask: ReactNode; detail?: ReactNode; action?: ReactNode }

export function Tasks({ tasks, waiting = [], clear }: { tasks: Task[]; waiting?: Task[]; clear: ReactNode }) {
  const { language, tr } = useLanguage();
  const reduce = useReducedMotion();
  const row = (t: Task, i: number | null) => (
    <motion.li key={t.key} layout={!reduce} exit={reduce ? undefined : { opacity: 0, x: 40 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-3 border-b border-line py-4 sm:grid-cols-[2.25rem_minmax(0,1fr)_auto] sm:gap-x-4">
      <span aria-hidden className={`rounded-xl grid size-8 place-items-center self-start border font-mono text-sm sm:self-center ${i === null ? 'border-line text-ink-3' : { chili: 'border-chili text-chili', grain: 'border-grain text-grain', leaf: 'border-leaf text-leaf' }[t.tone]}`}>{i === null ? '…' : formatNumber(i + 1, language)}</span>
      <span className="min-w-0">
        <span className={`block text-[1.05rem] font-semibold leading-snug ${i === null ? 'text-ink-2' : ''}`}>{t.ask}</span>
        {t.detail && <span className="mt-0.5 block text-ink-2">{t.detail}</span>}
      </span>
      {t.action && <span className="col-start-2 flex flex-wrap gap-2 sm:col-start-3">{t.action}</span>}
    </motion.li>
  );
  return (
    <section aria-label={tr('What needs doing', 'যা করতে হবে')}>
      {tasks.length ? (
        <ol className="border-t border-line"><AnimatePresence initial={false}>{tasks.map((t, i) => row(t, i))}</AnimatePresence></ol>
      ) : (
        <div className="border-y border-line py-8 text-ink-2">{clear}</div>
      )}
      {waiting.length > 0 && (
        <>
          <h2 className="mb-2 mt-9 text-sm font-semibold text-ink-3">{tr('Waiting for others', 'অন্যদের অপেক্ষায়')}</h2>
          <ul className="border-t border-line">{waiting.map((t) => row(t, null))}</ul>
        </>
      )}
    </section>
  );
}

/** Figures in a ruled row. */
export function Figures({ items }: { items: { label: string; value: ReactNode; note?: ReactNode; tone?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 border-t border-line sm:flex sm:divide-x sm:divide-line">
      {items.map((f, i) => (
        <div key={f.label} className={`min-w-0 flex-1 border-b border-line py-4 sm:px-5 sm:first:pl-0 ${items.length % 2 && i === 0 ? 'max-sm:col-span-2' : ''}`}>
          <dt className="text-sm text-ink-3">{f.label}</dt>
          <dd className={`display mt-1 text-xl sm:text-2xl tabular-nums ${f.tone ?? ''}`}>{f.value}</dd>
          {f.note && <dd className="text-sm text-ink-3">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function DeskLoading() {
  const { tr } = useLanguage();
  return (
    <div role="status" className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <span className="sr-only">{tr('Opening your workspace', 'ওয়ার্কস্পেস খোলা হচ্ছে')}</span>
      <div className="h-14 w-2/3 max-w-lg animate-pulse bg-sunken" />
      {[0, 1, 2].map((i) => <div key={i} className="mt-6 h-14 animate-pulse border-b border-line bg-sunken/60" />)}
    </div>
  );
}
