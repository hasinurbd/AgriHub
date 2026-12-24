/* Every lot by the day it was harvested. Drag the marker to keep only the freshest. */
import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import type { ProductItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { formatNumber } from '../../utils/formatters';
import { ageOf } from './filters';
import { lotTitle } from './names';

const THUMB = 28;

function HarvestTape({ lots, fresh, hot, onFresh, onHot }: { lots: ProductItem[]; fresh: number | null; hot: number | null; onFresh: (days: number | null) => void; onHot: (id: number | null) => void }) {
  const { language, tr } = useLanguage();
  const n = (v: number) => formatNumber(v, language);
  const { days, last, undated } = useMemo(() => {
    const by = new Map<number, ProductItem[]>();
    for (const lot of lots) {
      const age = ageOf(lot);
      if (age !== null) by.set(age, [...(by.get(age) ?? []), lot]);
    }
    return { days: by, last: Math.max(7, ...by.keys()), undated: lots.filter((l) => ageOf(l) === null).length };
  }, [lots]);
  if (lots.length === undated) return null;

  const limit = fresh === null ? last : Math.min(fresh, last);
  const x = (d: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${d / last})`;
  const kept = lots.filter((l) => fresh === null || (ageOf(l) ?? Infinity) <= limit).length;
  const hotLot = hot === null ? undefined : lots.find((l) => l.id === hot);
  const ago = (d: number) => (d === 0 ? tr('today', 'আজ') : d === 1 ? tr('yesterday', 'গতকাল') : tr(`${d} days ago`, `${n(d)} দিন আগে`));
  const tallest = Math.max(...[...days.values()].map((l) => l.length));
  const every = last > 24 ? 7 : last > 12 ? 5 : 2;

  return (
    <section aria-label={tr('Lots by harvest day', 'তোলার দিন অনুযায়ী লট')} className="select-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[15px] font-semibold">
          {fresh === null ? tr('Harvested on', 'ফসল তোলার দিন') : limit === 0 ? tr('Harvested today', 'আজ তোলা') : tr(`Harvested in the last ${limit} days`, `গত ${n(limit)} দিনে তোলা`)}
          <span className="ml-3 font-normal text-ink-3">{tr(`${kept} of ${lots.length} lots`, `${n(lots.length)}টির মধ্যে ${n(kept)}টি লট`)}</span>
        </h2>
        <p className="min-h-6 truncate text-sm text-ink-2" aria-hidden="true">{hotLot ? <><b className="font-semibold text-ink">{lotTitle(hotLot.title, language)}</b>, {ago(ageOf(hotLot) ?? 0)}</> : tr('Drag the marker to keep only the freshest.', 'শুধু তাজাগুলো রাখতে দাগটি টানুন।')}</p>
      </div>

      <div className="relative mt-3" style={{ height: `${Math.min(tallest, 12) * 14 + 6}px` }}>
        <div aria-hidden className="absolute inset-y-0 left-0 w-full origin-left bg-leaf-soft/60" style={{ transform: `scaleX(${(limit / last) * 0.985 + 0.015})` }} />
        {[...days].map(([d, list]) => (
          <div key={d} className="absolute bottom-1 flex w-0 flex-col-reverse items-center gap-[3px]" style={{ left: x(d) }}>
            {list.slice(0, 12).map((lot, i) => {
              const on = d <= limit, now = lot.id === hot;
              return (
                <Link
                  key={lot.id}
                  to={`/marketplace/${encodeURIComponent(lot.batchNumber)}`}
                  tabIndex={-1}
                  aria-hidden="true"
                  onPointerEnter={() => onHot(lot.id)}
                  onPointerLeave={() => onHot(null)}
                  className="grid h-[11px] w-[22px] place-items-center"
                >
                  <motion.span
                    initial={{ opacity: 0, y: -16 }}
                    animate={{ opacity: on || now ? 1 : 0.3, y: 0, scale: now ? 1.55 : 1 }}
                    transition={{ duration: 0.3, delay: now ? 0 : Math.min(0.5, (last - d) * 0.012 + i * 0.02) }}
                    className={`block size-[11px] ${now ? 'bg-mustard ring-1 ring-ink' : on ? 'bg-leaf' : 'border border-ink-3'}`}
                  />
                </Link>
              );
            })}
          </div>
        ))}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-ink" style={{ left: x(limit) }} />
      </div>

      <div className="relative h-11 border-t border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-grain">
        {Array.from({ length: last + 1 }, (_, d) => d).map((d) => (
          <span key={d} aria-hidden className="absolute top-0 w-0" style={{ left: x(d) }}>
            <span className={`block w-px bg-ink-3 ${d % every ? 'h-1' : 'h-2'}`} />
            {d % every === 0 && d !== limit && last - d !== 1 && <span className="absolute left-0 top-3 -translate-x-1/2 whitespace-nowrap text-sm tabular-nums text-ink-3">{d === 0 ? tr('today', 'আজ') : tr(`${d} d`, `${n(d)} দিন`)}</span>}
          </span>
        ))}
        <span aria-hidden className="pointer-events-none absolute top-0 h-9 w-7 -translate-x-1/2 bg-ink text-canvas [clip-path:polygon(50%_0,100%_26%,100%_100%,0_100%,0_26%)]" style={{ left: x(limit) }}>
          <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[13px] font-semibold">{n(limit)}</span>
        </span>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={limit}
          onChange={(e) => onFresh(Number(e.target.value) >= last ? null : Number(e.target.value))}
          aria-label={tr('Most days since harvest', 'তোলার পর সর্বোচ্চ কত দিন')}
          aria-valuetext={fresh === null ? tr('Any day', 'যেকোনো দিন') : tr(`${limit} days, ${kept} lots`, `${n(limit)} দিন, ${n(kept)}টি লট`)}
          className="tape-range absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0 touch-pan-y"
          style={{ ['--thumb' as string]: `${THUMB}px` }}
        />
      </div>
    </section>
  );
}

export default memo(HarvestTape);
