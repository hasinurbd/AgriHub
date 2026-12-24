/* The country with every load on it. A press on a truck opens its shipment. */
import { useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { MAP_PATH } from '../../data/bangladeshMap';
import type { OfflineShipment, OfflineWarehouse } from '../../lib/offlineDb';
import { shipmentTrouble } from '../../pages/admin/needs';
import { shipmentWords, loadName } from '../../pages/admin/labels';
import { formatTemp } from '../../utils/formatters';
import { lotTitle, placeText } from '../market/names';
import { along, at, linePath, pathUpTo, stopFor } from '../network/geo';
import { etaText, progressOf, routeOf, type Run } from '../network/run';
import { TONE_FILL } from './kit';

const TONE_STROKE = { chili: 'stroke-chili', grain: 'stroke-grain', river: 'stroke-river', plain: 'stroke-ink-3' } as const;
const TONE_SVG = { chili: 'fill-chili', grain: 'fill-grain', river: 'fill-river', plain: 'fill-ink-3' } as const;

export function RunsMap({ shipments, warehouses, margin, onOpen }: { shipments: OfflineShipment[]; warehouses: OfflineWarehouse[]; margin: number; onOpen: (s: OfflineShipment) => void }) {
  const { language, tr } = useLanguage();
  const [hover, setHover] = useState<number | null>(null);
  const runs = useMemo(
    () =>
      shipments.filter((s) => s.status !== 'delivered').map((s) => {
        const route = routeOf(s as Run);
        const t = progressOf(s as Run, route);
        const trouble = shipmentTrouble(s, margin);
        const tone = trouble ? (trouble === 'late' ? 'grain' : 'chili') : s.status === 'assigned' ? 'plain' : 'river';
        return { s, route, t, at: along(route, t), tone: tone as keyof typeof TONE_SVG };
      }),
    [shipments, margin]
  );
  // Trucks at the same spot are set side by side.
  const spots = runs.map((r, i) => ({ ...r, dx: runs.slice(0, i).filter((o) => Math.hypot(o.at.x - r.at.x, o.at.y - r.at.y) < 22).length * 26 }));
  const hubs = warehouses.flatMap((w) => {
    const id = stopFor(w.name) ?? stopFor(w.region);
    return id ? [{ w, xy: at(id) }] : [];
  });

  return (
    <div className="grid min-w-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="furrows flex items-center justify-center border-b border-line p-3 sm:border-b-0 sm:border-r">
        <svg viewBox="-10 0 720 974" className="h-auto max-h-[25rem] w-full" role="img" aria-label={tr('Map of Bangladesh with the trucks now booked or on the road', 'বাংলাদেশের মানচিত্রে এখন ঠিক করা বা পথে থাকা ট্রাক')}>
          <path d={MAP_PATH} className="fill-sunken stroke-line" strokeWidth={2.5} />
          {hubs.map(({ w, xy }) => <rect key={w.id} x={xy[0] - 6} y={xy[1] - 6} width={12} height={12} className="fill-surface stroke-ink-3" strokeWidth={2.5}><title>{placeText(w.name, language)}</title></rect>)}
          {spots.map(({ s, route, t, tone }) => (
            <g key={s.id} opacity={hover === null || hover === s.id ? 1 : 0.3} className="transition-opacity">
              <path d={linePath(route.pts)} className={TONE_STROKE[tone]} strokeWidth={3} fill="none" strokeDasharray="2 9" strokeLinecap="round" />
              {t > 0 && <path d={pathUpTo(route, t)} className={TONE_STROKE[tone]} strokeWidth={5} fill="none" strokeLinecap="round" />}
            </g>
          ))}
          {spots.map(({ s, at: p, tone, dx }) => (
            <g key={s.id} transform={`translate(${p.x + dx},${p.y})`} className="cursor-pointer" onPointerEnter={() => setHover(s.id)} onPointerLeave={() => setHover(null)} onClick={() => onOpen(s)}>
              <circle r={36} fill="transparent" />
              {tone === 'chili' && <circle r={22} className="pulse-dot fill-chili" opacity={0.25} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
              <circle r={hover === s.id ? 14 : 11} className={`${TONE_SVG[tone]} stroke-surface`} strokeWidth={4} />
            </g>
          ))}
        </svg>
      </div>
      <ul className="divide-y divide-line">
        {spots.length === 0 && <li className="p-4 text-sm text-ink-3">{tr('No truck is booked or on the road.', 'এখন কোনো ট্রাক পথে নেই।')}</li>}
        {spots.map(({ s, tone }) => (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s)} onPointerEnter={() => setHover(s.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(s.id)} onBlur={() => setHover(null)} className={`block w-full px-4 py-3 text-left transition-colors hover:bg-sunken/60 ${hover === s.id ? 'bg-sunken/60' : ''}`}>
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-sm font-semibold leading-snug">{lotTitle(loadName(s), language)}</span>
                <span className={`shrink-0 font-mono text-[13px] ${tone === 'chili' ? 'font-semibold text-chili' : 'text-ink-2'}`}>{formatTemp(s.currentTempCelsius, language)}</span>
              </span>
              <span className="mt-1 flex items-center gap-2 text-xs text-ink-3">
                <span aria-hidden className={`size-2 shrink-0 rounded-full ${TONE_FILL[tone]}`} />
                <span className="min-w-0">{shipmentWords.text(s.status, language)} · {etaText(s as Run, language)}</span>
              </span>
              <span className="mt-0.5 block text-xs text-ink-3">{placeText(s.originHub, language)} {tr('to', 'থেকে')} {placeText(s.destinationHub, language)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
