/* Charts for the console. One hue for size, figures written at the end of each bar, a tooltip on
   hover and on keyboard focus. */
import { useId, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';

export interface Bar { key: string; label: string; value: number; text: string; /** Lines for the tooltip. */ more?: string[]; onClick?: () => void }

/** Sideways bars, one per name. */
export function Bars({ data, label }: { data: Bar[]; label: string }) {
  const max = Math.max(...data.map((d) => d.value), 0);
  return (
    <ul aria-label={label} className="space-y-1">
      {data.map((d, i) => {
        const row = (
          <>
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-ink-2">{d.label}</span>
              <span className="shrink-0 font-mono text-[13px] tabular-nums text-ink">{d.text}</span>
            </span>
            <span className="mt-1.5 block h-3 bg-sunken">
              <motion.span className="block h-full origin-left rounded-r-[4px] bg-leaf transition-opacity group-hover:opacity-80" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: i * 0.05, ease: [0.2, 0.7, 0.2, 1] }} style={{ width: `${max ? Math.max((d.value / max) * 100, d.value ? 1 : 0) : 0}%` }} />
            </span>
            {d.more && (
              <span className="rounded-xl pointer-events-none absolute bottom-full right-2 z-10 hidden -translate-y-0.5 border border-line bg-canvas px-3 py-2 text-xs text-ink-2 shadow-lg group-hover:block group-focus-visible:block">
                {d.more.map((line) => <span key={line} className="block whitespace-nowrap">{line}</span>)}
              </span>
            )}
          </>
        );
        const cls = 'group relative block w-full px-2 py-2 text-left -mx-2 hover:bg-sunken/50';
        return <li key={d.key} className="px-0">{d.onClick ? <button type="button" onClick={d.onClick} className={cls} style={{ width: 'calc(100% + 1rem)' }}>{row}</button> : <div className={cls} style={{ width: 'calc(100% + 1rem)' }}>{row}</div>}</li>;
      })}
    </ul>
  );
}

export interface Day { key: string; label: string; short: string; value: number; text: string; note: string }

const ceil = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return [1, 1.5, 2, 3, 4, 6, 8, 10].map((m) => m * p).find((m) => m >= v)!;
};

/** Upright bars over time. Arrow keys walk through the days. */
export function Columns({ data, label, axis }: { data: Day[]; label: string; axis: (v: number) => string }) {
  const [at, setAt] = useState<number | null>(null);
  const [asTable, setTable] = useState(false);
  const { tr } = useLanguage();
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const max = ceil(Math.max(...data.map((d) => d.value), 0));
  const on = at === null ? null : data[at];
  const every = data.length > 10 ? 3 : 1;

  return (
    <div>
      <div className="mb-3 flex min-h-10 flex-wrap items-start justify-between gap-3 text-sm">
        <p aria-live="polite" className="text-ink-2">{on ? <><strong className="font-semibold text-ink">{on.label}</strong>: {on.text}<span className="block text-xs text-ink-3">{on.note}</span></> : <span className="text-ink-3">{label}</span>}</p>
        <button type="button" onClick={() => setTable(!asTable)} aria-pressed={asTable} className="min-h-9 text-xs font-semibold text-ink-2 underline max-md:min-h-11 decoration-line underline-offset-4 hover:text-ink">{asTable ? tr('Show chart', 'চার্ট দেখুন') : tr('Show table', 'টেবিল দেখুন')}</button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">{label}</caption>
          <tbody className="divide-y divide-line border-y border-line">
            {data.map((d) => <tr key={d.key}><th scope="row" className="py-1.5 text-left font-normal text-ink-2">{d.label}</th><td className="py-1.5 text-ink-3">{d.note}</td><td className="py-1.5 text-right font-mono text-[13px]">{d.text}</td></tr>)}
          </tbody>
        </table>
      ) : (
        <div className="flex gap-2">
          <div aria-hidden className="flex h-56 w-12 shrink-0 flex-col justify-between text-right font-mono text-[11.5px] leading-none text-ink-3">
            {[1, 0.5, 0].map((f) => <span key={f}>{axis(max * f)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div
              ref={plot}
              tabIndex={0}
              role="img"
              aria-label={`${label}. ${tr('Use the arrow keys to read each day.', 'প্রতিটি দিন পড়তে তীর চিহ্ন চাপুন।')}`}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                setAt((v) => (v === null ? data.length - 1 : Math.max(0, Math.min(data.length - 1, v + (e.key === 'ArrowRight' ? 1 : -1)))));
              }}
              onBlur={() => setAt(null)}
              onPointerLeave={() => setAt(null)}
              className="relative h-56"
            >
              {[0, 0.5, 1].map((f) => <span key={f} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${f * 100}%` }} />)}
              <div className="absolute inset-0 flex">
                {data.map((d, i) => (
                  <div key={d.key} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className={`flex h-full flex-1 items-end justify-center px-px ${at === i ? 'bg-sunken/70' : ''}`}>
                    <motion.span className="block w-full max-w-6 origin-bottom rounded-t-[4px] bg-leaf" initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.03, ease: [0.2, 0.7, 0.2, 1] }} style={{ height: `${(d.value / max) * 100}%`, opacity: at === null || at === i ? 1 : 0.45 }} />
                  </div>
                ))}
              </div>
            </div>
            <div aria-hidden id={id} className="mt-2 flex text-[11.5px] text-ink-3">
              {data.map((d, i) => <span key={d.key} className="flex-1 whitespace-nowrap text-center">{(data.length - 1 - i) % every === 0 ? d.short : ''}</span>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export interface Stage { key: string; label: string; count: number; text: string; note: string; onClick: () => void }

/** Orders by step, first to last: the width of each bar is the number of orders waiting there. */
export function Steps({ data, label }: { data: Stage[]; label: string }): ReactNode {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <ol aria-label={label} className="relative">
      <span aria-hidden className="absolute bottom-6 left-[5px] top-6 border-l border-line" />
      {data.map((d, i) => (
        <li key={d.key}>
          <button type="button" onClick={d.onClick} className="rounded-lg group grid min-h-14 w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 py-1.5 text-left hover:bg-sunken/50">
            <span aria-hidden className={`relative size-[11px] rounded-full border-2 ${d.count ? 'border-leaf bg-leaf' : 'border-line bg-surface'}`} />
            <span className="min-w-0">
              <span className="flex items-baseline gap-2 text-sm"><span className="font-semibold">{d.label}</span><span className="truncate text-xs text-ink-3">{d.note}</span></span>
              <span className="mt-1.5 block h-2 bg-sunken"><motion.span className="block h-full origin-left rounded-r-[4px] bg-leaf" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.7, delay: i * 0.06 }} style={{ width: `${(d.count / max) * 100}%` }} /></span>
            </span>
            <span className="display w-8 text-right text-xl tabular-nums">{d.text}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
