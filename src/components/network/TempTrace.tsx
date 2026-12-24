/* The temperatures written down on a trip, against the target and the limit. */
import { useEffect, useId, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { formatNumber, toBanglaDigits } from '../../utils/formatters';
import { placeText } from '../market/names';
import { readingsOf, type Run } from './run';

export function useTemp() {
  const { language } = useLanguage();
  return (n: number) => `${formatNumber(n, language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°C`;
}

export default function TempTrace({ run, height = 168 }: { run: Run; height?: number }) {
  const { language, tr } = useLanguage();
  const { warmMargin } = useConsoleSettings();
  const temp = useTemp();
  const host = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const clip = useId();

  const list = readingsOf(run), empty = !list.length;

  // A truck that has just been booked has no readings, so there is nothing to measure until the first one arrives.
  useEffect(() => {
    if (!host.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(host.current);
    return () => ro.disconnect();
  }, [empty]);

  const target = run.targetTempCelsius, limit = target + warmMargin;
  if (empty) {
    return <p className="border-y border-line py-5 text-ink-2">{tr('No temperature has been written down yet.', 'এখনও কোনো তাপমাত্রা লেখা হয়নি।')}</p>;
  }

  const lo = Math.min(target, ...list.map((r) => r.temp)) - 1.2, hi = Math.max(limit, ...list.map((r) => r.temp)) + 1.2;
  const L = 4, R = 74, T = 14, B = 30;
  const x = (i: number) => (list.length === 1 ? L + (w - L - R) / 2 : L + 8 + (i / (list.length - 1)) * (w - L - R - 16));
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (height - T - B);
  const line = list.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r.temp).toFixed(1)}`).join('');
  const shown = pick !== null && pick < list.length ? pick : list.length - 1, r = list[shown], hot = r.temp > limit;
  const when = (l: string) => (l ? (language === 'bn' ? toBanglaDigits(l) : l) : tr('Latest', 'সর্বশেষ'));

  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-live="polite">
        <span className={`display text-3xl ${hot ? 'text-chili' : ''}`}>{temp(r.temp)}</span>
        <span className="text-sm text-ink-2">
          {when(r.label)}
          {r.place && <>{language === 'bn' ? ', ' : ' at '}{placeText(r.place, language)}</>}
          {hot && <span className="font-semibold text-chili"> · {tr(`${temp(r.temp - target)} above target`, `লক্ষ্যের চেয়ে ${temp(r.temp - target)} বেশি`)}</span>}
        </span>
      </p>
      <div ref={host} className="mt-3" onPointerLeave={() => setPick(null)}>
        {w > 0 && (
          <svg width={w} height={height} className="block" role="img" aria-label={list.map((q) => `${q.label || tr('latest', 'সর্বশেষ')} ${temp(q.temp)}`).join(', ')}>
            <defs><clipPath id={clip}><rect x="0" y="0" width={w} height={y(limit)} /></clipPath></defs>
            <rect x={L} y={T - 8} width={w - L - R} height={Math.max(0, y(limit) - T + 8)} fill="var(--chili-soft)" opacity="0.55" />
            <line x1={L} x2={w - R} y1={y(limit)} y2={y(limit)} stroke="var(--chili)" strokeWidth="1" strokeDasharray="3 4" />
            <line x1={L} x2={w - R} y1={y(target)} y2={y(target)} stroke="var(--ink-3)" strokeWidth="1" />
            {[[limit, tr('Limit', 'সীমা'), 'var(--chili)'], [target, tr('Target', 'লক্ষ্য'), 'var(--ink-2)']].map(([v, name, c]) => (
              <text key={String(name)} x={w - R + 8} y={y(Number(v)) + 4} fontSize="12" fill={String(c)}>{name} {formatNumber(Number(v), language)}°</text>
            ))}
            <path d={line} fill="none" stroke="var(--leaf)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            <path d={line} fill="none" stroke="var(--chili)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" clipPath={`url(#${clip})`} />
            {list.map((q, i) => (
              <g key={i} onPointerEnter={() => setPick(i)} onClick={() => setPick(i)}>
                <rect x={x(i) - 22} y={0} width={44} height={height} fill="transparent" />
                <circle cx={x(i)} cy={y(q.temp)} r={i === shown ? 6 : 4} fill={q.temp > limit ? 'var(--chili)' : 'var(--leaf)'} stroke="var(--surface)" strokeWidth="2" />
                {(list.length < 7 || i === shown || i === 0) && <text x={x(i)} y={height - 8} fontSize="12" textAnchor={i === 0 && list.length > 1 ? 'start' : 'middle'} dx={i === 0 && list.length > 1 ? -8 : 0} fill="var(--ink-3)" className="font-mono">{when(q.label)}</text>}
              </g>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}
