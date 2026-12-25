/* The console's own parts: ruled panels, a table that becomes cards on a phone, filters, meters. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useMedia } from '../../ui/hooks';
import { CountUp, Dialog, type Tone } from '../../ui';
import { formatNumber } from '../../utils/formatters';

export const TONE_TEXT: Record<Tone, string> = { leaf: 'text-leaf', grain: 'text-grain', chili: 'text-chili', river: 'text-river', plain: 'text-ink-3' };
export const TONE_FILL: Record<Tone, string> = { leaf: 'bg-leaf', grain: 'bg-grain', chili: 'bg-chili', river: 'bg-river', plain: 'bg-ink-3' };

/** A ruled block with its name on the top line. */
export function Panel({ title, note, action, children, className = '', flush = false }: { title: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-xl flex min-w-0 flex-col border border-line bg-surface ${className}`}>
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2">
        <h2 className="label min-w-0 text-ink">{title}</h2>
        {note && <p className="text-xs text-ink-3">{note}</p>}
        {action}
      </header>
      <div className={`min-h-0 flex-1 ${flush ? '' : 'p-4'}`}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, format, sub, tone = 'plain', onClick }: { label: string; value: number; format?: (n: number) => string; sub?: ReactNode; tone?: Tone; onClick?: () => void }) {
  const { language } = useLanguage();
  const body = (
    <>
      <span className="label block text-ink-3">{label}</span>
      <span className="display mt-2 block text-[2rem] tabular-nums sm:text-[2.4rem]">
        <CountUp value={value} format={format ?? ((n) => formatNumber(n, language))} />
      </span>
      {sub && <span className={`mt-1.5 block text-xs leading-snug ${tone === 'plain' ? 'text-ink-3' : `font-semibold ${TONE_TEXT[tone]}`}`}>{sub}</span>}
    </>
  );
  const box = 'block min-w-0 border border-line bg-surface p-4 text-left';
  return onClick ? <button type="button" onClick={onClick} className={`${box} transition-colors hover:border-ink-3`}>{body}</button> : <div className={box}>{body}</div>;
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { tr } = useLanguage();
  return (
    <div className="relative min-w-0 shrink grow basis-64 sm:max-w-xs">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className="agri-input pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={tr('Clear search', 'খোঁজা মুছুন')} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-ink-3 hover:text-ink">
          <X className="size-4" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}

export interface Choice<K extends string = string> { key: K; label: string; count?: number }

/** A row of filters, one of them on. Scrolls sideways when it does not fit. */
export function Choices<K extends string>({ items, value, onChange, label }: { items: Choice<K>[]; value: K; onChange: (k: K) => void; label: string }) {
  const { language } = useLanguage();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on && row.current && row.current.scrollWidth > row.current.clientWidth) row.current.scrollTo({ left: on.offsetLeft - 40 });
  }, [value]);
  return (
    <div ref={row} role="group" aria-label={label} className="-mx-4 flex gap-1.5 relative overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0 [scrollbar-width:none]">
      {items.map((c) => (
        <button key={c.key} type="button" onClick={() => onChange(c.key)} aria-pressed={value === c.key} className={`rounded-xl flex min-h-11 shrink-0 items-center gap-2 border px-3 text-sm transition-colors sm:min-h-9 ${value === c.key ? 'border-leaf bg-leaf text-on-leaf' : 'border-line text-ink-2 hover:border-ink-3 hover:text-ink'}`}>
          {c.label}
          {c.count !== undefined && <span className={`font-mono text-xs ${value === c.key ? '' : 'text-ink-3'}`}>{formatNumber(c.count, language)}</span>}
        </button>
      ))}
    </div>
  );
}

export interface Column<T> {
  key: string;
  head: string;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. */
  sort?: (row: T) => string | number;
  right?: boolean;
  /** Left out below this width. */
  from?: 'lg' | 'xl' | '2xl';
  className?: string;
}

const FROM = { lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell', '2xl': 'hidden 2xl:table-cell' };
const PAGE = 20;

/** Rows on a wide screen, cards on a phone. A row opens its record; buttons inside it still work. */
export function DataTable<T>({ rows, columns, idOf, onOpen, nameOf, card, empty, caption, resetKey }: {
  rows: T[];
  columns: Column<T>[];
  idOf: (row: T) => string | number;
  onOpen?: (row: T) => void;
  /** What a screen reader says for the button that opens a row. */
  nameOf: (row: T) => string;
  card: (row: T) => ReactNode;
  empty: ReactNode;
  caption: string;
  /** Changing this goes back to the first page. */
  resetKey?: string;
}) {
  const { language, tr } = useLanguage();
  const wide = useMedia('(min-width: 768px)');
  const [by, setBy] = useState<{ key: string; down: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => setPage(0), [resetKey]);

  const sorted = useMemo(() => {
    const col = by && columns.find((c) => c.key === by.key);
    if (!col?.sort) return rows;
    const get = col.sort;
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * (by!.down ? -1 : 1);
    });
  }, [rows, by, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const now = Math.min(page, pages - 1);
  const shown = sorted.slice(now * PAGE, now * PAGE + PAGE);
  const turn = (to: number) => {
    setPage(to);
    top.current?.scrollIntoView({ block: 'nearest' });
  };
  if (!rows.length) return <>{empty}</>;

  return (
    <div ref={top} className="rounded-xl min-w-0 scroll-mt-28 border border-line bg-surface">
      {wide ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => {
                const on = by?.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (by!.down ? 'descending' : 'ascending') : undefined} className={`label h-11 px-3 text-left font-normal text-ink-3 first:pl-4 last:pr-4 ${c.right ? 'text-right' : ''} ${c.from ? FROM[c.from] : ''}`}>
                    {c.sort ? (
                      <button type="button" onClick={() => setBy(on ? (by!.down ? null : { key: c.key, down: true }) : { key: c.key, down: false })} className={`label inline-flex min-h-9 items-center gap-1 hover:text-ink ${on ? 'text-ink' : ''}`}>
                        {c.head}
                        {on && (by!.down ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
                      </button>
                    ) : c.head}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={idOf(row)} onClick={(e) => !(e.target as HTMLElement).closest('button,a,input,label') && onOpen?.(row)} className={`rounded-lg border-b border-line transition-colors last:border-b-0 ${onOpen ? 'cursor-pointer hover:bg-sunken/60' : ''}`}>
                {columns.map((c, i) => (
                  <td key={c.key} className={`h-14 max-w-80 px-3 py-2 align-middle first:pl-4 last:pr-4 ${c.right ? 'text-right tabular-nums' : ''} ${c.from ? FROM[c.from] : ''} ${c.className ?? ''}`}>
                    {i === 0 && onOpen ? (
                      <button type="button" onClick={() => onOpen(row)} aria-label={`${tr('Open', 'খুলুন')}: ${nameOf(row)}`} className="block w-full min-w-0 text-left">{c.cell(row)}</button>
                    ) : c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul className="divide-y divide-line" aria-label={caption}>
          {shown.map((row) => (
            <li key={idOf(row)} className="relative px-4 py-4">
              {onOpen && <button type="button" onClick={() => onOpen(row)} aria-label={`${tr('Open', 'খুলুন')}: ${nameOf(row)}`} className="absolute inset-0" />}
              <div className="pointer-events-none relative [&_a]:pointer-events-auto [&_button]:pointer-events-auto">{card(row)}</div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label={tr('Pages', 'পাতা')} className="flex items-center justify-between gap-3 border-t border-line px-4 py-1.5 text-sm text-ink-3">
          <span>{tr(`${now * PAGE + 1} to ${now * PAGE + shown.length} of ${formatNumber(sorted.length)}`, `${formatNumber(sorted.length, 'bn')}টির মধ্যে ${formatNumber(now * PAGE + 1, 'bn')}–${formatNumber(now * PAGE + shown.length, 'bn')}`)}</span>
          <span className="flex">
            <button type="button" className="rounded-xl grid size-11 place-items-center text-ink-2 hover:bg-sunken disabled:opacity-35" disabled={now === 0} onClick={() => turn(now - 1)} aria-label={tr('Previous page', 'আগের পাতা')}><ChevronLeft className="size-4" /></button>
            <span className="grid min-w-14 place-items-center font-mono text-xs">{formatNumber(now + 1, language)} / {formatNumber(pages, language)}</span>
            <button type="button" className="rounded-xl grid size-11 place-items-center text-ink-2 hover:bg-sunken disabled:opacity-35" disabled={now >= pages - 1} onClick={() => turn(now + 1)} aria-label={tr('Next page', 'পরের পাতা')}><ChevronRight className="size-4" /></button>
          </span>
        </nav>
      )}
    </div>
  );
}

/** Two lines in a cell: the name, then something smaller. */
export function Two({ a, b, mono }: { a: ReactNode; b?: ReactNode; mono?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className={`block ${mono ? 'whitespace-nowrap font-mono text-[13px]' : 'font-semibold leading-snug'}`}>{a}</span>
      {b && <span className="mt-0.5 block text-xs text-ink-3">{b}</span>}
    </span>
  );
}

/** Name and value pairs in a record's sheet. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line border-y border-line text-sm">
      {rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
        <div key={k} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 py-2.5">
          <dt className="text-ink-3">{k}</dt>
          <dd className="min-w-0 break-words font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SheetTitle({ children }: { children: ReactNode }) {
  return <h3 className="label mb-2 mt-7 text-ink-3 first:mt-0">{children}</h3>;
}

/** How full something is. The words beside it carry the figure. */
export function Meter({ value, tone = 'leaf', label }: { value: number; tone?: Tone; label: string }) {
  return (
    <div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)} aria-label={label} className="h-2 overflow-hidden bg-sunken">
      <div className={`h-full origin-left transition-transform duration-700 ${TONE_FILL[tone]}`} style={{ transform: `scaleX(${Math.max(0, Math.min(100, value)) / 100})` }} />
    </div>
  );
}

/** Asks before something that cannot be undone, and says what will happen. */
export function Confirm({ open, title, children, action, danger = true, onClose, onConfirm }: { open: boolean; title: string; children: ReactNode; action: string; danger?: boolean; onClose: () => void; onConfirm: () => Promise<unknown> }) {
  const { tr } = useLanguage();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="agri-btn agri-btn-secondary" data-autofocus onClick={onClose}>{tr('Keep it', 'থাক')}</button>
          <button
            type="button"
            disabled={busy}
            className={`agri-btn ${danger ? 'agri-btn-danger' : 'agri-btn-primary'}`}
            onClick={async () => {
              setBusy(true);
              await onConfirm().finally(() => setBusy(false));
            }}
          >
            {action}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-ink-2">{children}</div>
    </Dialog>
  );
}

/** Save and Cancel at the foot of a form. */
export function FormFoot({ form, busy, save, onClose }: { form: string; busy: boolean; save: string; onClose: () => void }) {
  const { tr } = useLanguage();
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <button type="button" className="agri-btn agri-btn-secondary" onClick={onClose}>{tr('Cancel', 'বাতিল')}</button>
      <button type="submit" form={form} disabled={busy} className="agri-btn agri-btn-primary">{busy ? tr('Saving', 'সংরক্ষণ হচ্ছে') : save}</button>
    </div>
  );
}
