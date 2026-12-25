/* Where the lots come from: one mark per district, sized by how many lots it has. */
import { memo } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { formatNumber } from '../../utils/formatters';
import CountryMap, { MapLabel, useScale } from '../network/CountryMap';
import { districtName, placeXY } from './places';

interface Props { counts: [district: string, lots: number][]; selected: string; hot: string | null; onHot: (d: string | null) => void; onSelect: (d: string) => void }

function DistrictMap({ className = '', ...p }: Props & { className?: string }) {
  const { tr } = useLanguage();
  return (
    <CountryMap className={className} pad={{ top: 10, right: 10, bottom: 10, left: 10 }} label={tr('Lots by district', 'জেলা অনুযায়ী লট')} onBackground={() => p.selected && p.onSelect('')}>
      <Marks {...p} />
    </CountryMap>
  );
}
export default memo(DistrictMap);

function Marks({ counts, selected, hot, onHot, onSelect }: Props) {
  const { language, tr } = useLanguage();
  const k = useScale();
  const focus = hot ?? selected;
  // The one being looked at is drawn last, over its neighbours.
  const order = [...counts].sort(([a], [b]) => Number(a === focus) - Number(b === focus));
  return (
    <g>
      {order.map(([d, count]) => {
        const at = placeXY(d);
        if (!at) return null;
        const on = d === selected, now = d === focus, r = 4 + Math.sqrt(count) * 2.6;
        return (
          <g
            key={d}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={tr(`${d}, ${count} ${count === 1 ? 'lot' : 'lots'}`, `${districtName(d, 'bn')}, ${formatNumber(count, 'bn')}টি লট`)}
            className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-[var(--grain)]"
            onPointerEnter={() => onHot(d)}
            onPointerLeave={() => onHot(null)}
            onFocus={() => onHot(d)}
            onBlur={() => onHot(null)}
            onClick={() => onSelect(on ? '' : d)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(on ? '' : d))}
          >
            <circle cx={at[0]} cy={at[1]} r={Math.max(13, r) * k} fill="transparent" />
            <rect
              x={-r}
              y={-r}
              width={r * 2}
              height={r * 2}
              rx={r}
              fill={now || on ? 'var(--ink)' : 'var(--leaf)'}
              stroke={now || on ? 'var(--surface)' : 'var(--surface)'}
              strokeWidth="1.5"
              style={{ transform: `translate(${at[0]}px, ${at[1]}px) scale(${k * (now ? 1.25 : 1)}) `, transition: 'transform 0.2s ease, fill 0.2s ease' }}
            />
          </g>
        );
      })}
      {focus && placeXY(focus) && (() => {
        const [x, y] = placeXY(focus)!, count = counts.find(([d]) => d === focus)?.[1] ?? 0;
        // Names in the east open to the west, so they stay on the map.
        const east = x > 390;
        return <MapLabel x={x} y={y} dx={east ? -17 : 17} dy={5} anchor={east ? 'end' : 'start'} size={15}>{`${districtName(focus, language)} ${formatNumber(count, language)}`}</MapLabel>;
      })()}
    </g>
  );
}
