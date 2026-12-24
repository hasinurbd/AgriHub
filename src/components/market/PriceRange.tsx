/* Lowest and highest price, over the prices actually on the market. Each step of a slider is one
   price in the list, so ghee at 1,150 does not squash everything else into the first centimetre. */
import { useMemo } from 'react';
import type { ProductItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency } from '../../utils/formatters';

export default function PriceRange({ lots, min, max, onChange }: { lots: ProductItem[]; min: number | null; max: number | null; onChange: (min: number | null, max: number | null) => void }) {
  const { language, tr } = useLanguage();
  const prices = useMemo(() => [...new Set(lots.map((l) => l.unitPrice))].sort((a, b) => a - b), [lots]);
  const top = prices.length - 1;
  if (top < 1) return null;
  const from = min === null ? -1 : prices.findIndex((p) => p >= min);
  const lo = min === null ? 0 : from < 0 ? top : from;
  const hi = Math.max(lo, max === null ? top : prices.reduce((at, p, i) => (p <= max ? i : at), 0));
  const set = (a: number, b: number) => onChange(a <= 0 ? null : prices[a], b >= top ? null : prices[b]);
  const money = (n: number) => formatCurrency(n, language);
  const range = 'price-range absolute inset-x-0 top-0 m-0 h-11 w-full appearance-none bg-transparent';
  return (
    <fieldset>
      <legend className="flex w-full items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{tr('Price per unit', 'প্রতি এককের দাম')}</span>
      </legend>
      <p className="mt-1 text-sm tabular-nums text-ink-2">{money(prices[lo])} – {money(prices[hi])}</p>
      <div className="relative mt-1 h-11">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-ink-3" />
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 origin-left bg-leaf" style={{ transform: `translateX(${(lo / top) * 100}%) scaleX(${(hi - lo) / top})` }} />
        <input type="range" min={0} max={top} value={lo} onChange={(e) => set(Math.min(Number(e.target.value), hi), hi)} aria-label={tr('Lowest price', 'সর্বনিম্ন দাম')} aria-valuetext={money(prices[lo])} className={range} style={{ zIndex: lo > top / 2 ? 2 : 1 }} />
        <input type="range" min={0} max={top} value={hi} onChange={(e) => set(lo, Math.max(Number(e.target.value), lo))} aria-label={tr('Highest price', 'সর্বোচ্চ দাম')} aria-valuetext={money(prices[hi])} className={range} style={{ zIndex: 1 }} />
      </div>
    </fieldset>
  );
}
