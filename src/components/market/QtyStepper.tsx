import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { formatQuantity, formatUnit, toBanglaDigits } from '../../utils/formatters';
import { readNumber } from '../../utils/number';

/** How much one press adds: 10 kg or liters, one crate. */
export const stepFor = (unit: string, max: number) => (/^(kg|lit(er|re))$/i.test(unit) && max >= 20 ? 10 : 1);

/** A sensible first quantity for a lot. */
export const firstQty = (unit: string, max: number) => Math.max(1, Math.min(max, /^(kg|lit(er|re))$/i.test(unit) ? 50 : 5));

/** Quantity box: press or hold the buttons, or type. Never goes past the stock; says so when you try. */
export default function QtyStepper({ value, max, unit, onChange, name, size = 'md', className = '' }: { value: number; max: number; unit: string; onChange: (q: number) => void; name: string; size?: 'sm' | 'md'; className?: string }) {
  const { language, tr } = useLanguage();
  const show = (n: number) => (language === 'bn' ? toBanglaDigits(n) : String(n));
  const [draft, setDraft] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [odd, setOdd] = useState(false);
  const now = useRef(value);
  now.current = value;
  const timer = useRef(0);
  const step = stepFor(unit, max);

  const set = (n: number) => {
    const next = Math.max(1, Math.min(max, Math.round(n) || 1));
    setOver(n > max);
    if (next !== now.current) {
      now.current = next;
      onChange(next);
    }
  };
  // From 1, +10 lands on 10 and not 11.
  const nudge = (d: 1 | -1) => (setOdd(false), set(d > 0 ? (Math.floor(now.current / step) + 1) * step : (Math.ceil(now.current / step) - 1) * step));
  const stop = () => window.clearTimeout(timer.current);
  const hold = (d: 1 | -1) => {
    let wait = 420;
    const go = () => {
      nudge(d);
      wait = Math.max(45, wait * (wait > 400 ? 0.4 : 0.9));
      timer.current = window.setTimeout(go, wait);
    };
    go();
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (!over && !odd) return;
    const t = window.setTimeout(() => { setOver(false); setOdd(false); }, 5000);
    return () => window.clearTimeout(t);
  }, [over, odd]);

  const h = size === 'sm' ? 'h-11 sm:h-10' : 'h-12';
  const btn = `grid rounded-xl ${h} w-11 shrink-0 place-items-center text-ink-2 transition-colors hover:bg-leaf hover:text-on-leaf disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-ink-2 touch-manipulation select-none`;
  const press = (d: 1 | -1) => ({
    type: 'button' as const,
    className: btn,
    onPointerDown: (e: React.PointerEvent) => e.button === 0 && hold(d),
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Keyboard and assistive tech send a click with no pointer.
    onClick: (e: React.MouseEvent) => e.detail === 0 && nudge(d)
  });

  return (
    <div className={`min-w-0 ${className}`}>
      <div className={`rounded-xl flex w-full items-stretch border border-line bg-surface focus-within:border-leaf ${h}`}>
        <button {...press(-1)} disabled={value <= 1} aria-label={tr(`Less ${name}`, `${name} কমান`)}><Minus className="size-4" strokeWidth={1.75} /></button>
        <label className="flex min-w-0 flex-1 cursor-text items-center justify-center gap-1 border-x border-line px-1.5">
          <span className="sr-only">{tr(`Quantity of ${name}, in ${unit}`, `${name}, পরিমাণ (${formatUnit(unit, 'bn')})`)}</span>
          <input
            inputMode="numeric"
            value={draft ?? show(value)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const text = e.target.value.replace(/[^\d০-৯.,-]/g, '').slice(0, 9);
              const n = readNumber(text);
              setDraft(text);
              setOdd(text !== '' && (n === null || n < 1 || !Number.isInteger(n)));
              if (n !== null && n >= 1) set(Math.floor(n));
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                setDraft(null);
                nudge(e.key === 'ArrowUp' ? 1 : -1);
              } else if (e.key === 'Enter') setDraft(null);
            }}
            style={{ width: `${Math.max(2, (draft ?? String(value)).length) + 0.4}ch` }}
            className="min-w-0 max-w-full bg-transparent text-right font-mono text-base font-semibold tabular-nums outline-none"
          />
          <span className="text-sm text-ink-3">{formatUnit(unit, language)}</span>
        </label>
        <button {...press(1)} disabled={value >= max} aria-label={tr(`More ${name}`, `${name} বাড়ান`)}><Plus className="size-4" strokeWidth={1.75} /></button>
      </div>
      <p role="status" className={over || odd ? 'mt-1 text-sm text-chili' : 'sr-only'}>
        {over ? tr(`Only ${formatQuantity(max, unit, 'en')} left in this lot.`, `এই লটে আর আছে ${formatQuantity(max, unit, 'bn')}।`) : odd ? tr(`Whole ${unit} only. Set to ${formatQuantity(value, unit, 'en')}.`, `পূর্ণ সংখ্যায় দিন। এখন ${formatQuantity(value, unit, 'bn')} ধরা আছে।`) : ''}
      </p>
    </div>
  );
}
