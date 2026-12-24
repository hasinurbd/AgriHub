/* One trip on the map: the road, what has been driven, the checkpoints and the truck. */
import { useEffect, useRef, useState } from 'react';
import { animate, useInView, useReducedMotion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { isWarm } from '../../lib/orderFlow';
import CountryMap, { MapLabel, Truck, useScale, type Pads } from './CountryMap';
import { along, linePath, pathUpTo, STOPS, type Route } from './geo';
import { shareOf, type Run } from './run';

/** Plays the truck forward to `target` when first seen, then follows it. */
export function usePlayedProgress(target: number, ref: React.RefObject<Element | null>): number {
  const reduce = useReducedMotion();
  const seen = useInView(ref, { once: true });
  const [t, setT] = useState(reduce ? target : 0);
  const now = useRef(t);
  useEffect(() => {
    if (reduce) {
      setT(target);
      return;
    }
    if (!seen) return;
    const run = animate(now.current, target, {
      duration: Math.min(2.2, 0.5 + Math.abs(target - now.current) * 2.6),
      ease: [0.4, 0, 0.2, 1],
      onUpdate: (v) => {
        now.current = v;
        setT(v);
      }
    });
    return () => run.stop();
  }, [target, seen, reduce]);
  return t;
}

export default function RouteMap({ run, route, t, pad, className = '' }: { run: Run; route: Route; t: number; pad?: Partial<Pads>; className?: string }) {
  const { language, tr } = useLanguage();
  const names = (id: Route['stops'][number]) => STOPS[id][language === 'bn' ? 'bn' : 'en'];
  return (
    <CountryMap
      className={className}
      focus={route.pts}
      pad={{ top: 56, right: 72, bottom: 56, left: 72, ...pad }}
      label={tr(`Route from ${names(route.stops[0])} to ${names(route.stops[route.stops.length - 1])}`, `${names(route.stops[0])} থেকে ${names(route.stops[route.stops.length - 1])} পর্যন্ত পথ`)}
    >
      <Road run={run} route={route} t={t} names={names} />
    </CountryMap>
  );
}

function Road({ run, route, t, names }: { run: Run; route: Route; t: number; names: (id: Route['stops'][number]) => string }) {
  const k = useScale();
  const p = along(route, t);
  const warm = isWarm(run);
  const tone = warm ? 'var(--chili)' : 'var(--color-mustard)';
  const live = run.status !== 'delivered' && run.status !== 'assigned';
  const visited = new Set(run.checkpoints.map((c) => shareOf(route, c.location)));
  const last = route.stops.length - 1;
  return (
    <g>
      <path d={linePath(route.pts)} fill="none" stroke="var(--ink-3)" strokeWidth={2 * k} strokeDasharray={`${2 * k} ${6 * k}`} strokeLinecap="round" />
      <path d={pathUpTo(route, t)} fill="none" stroke={tone} strokeWidth={3.5 * k} strokeLinecap="round" strokeLinejoin="round" />
      {route.stops.map((id, i) => {
        const [x, y] = route.pts[i], end = i === 0 || i === last, seen = visited.has(route.share[i]);
        const near = Math.hypot(x - p.x, y - p.y) < 26 * k; // keep the name clear of the truck
        const crowded = !end && [0, last].some((j) => Math.hypot(x - route.pts[j][0], y - route.pts[j][1]) < 46 * k);
        const left = i > 0 && route.pts[i][0] < route.pts[i - 1][0];
        return (
          <g key={id}>
            {end ? (
              <rect x={x - 6 * k} y={y - 6 * k} width={12 * k} height={12 * k} fill={i === 0 || t >= 0.999 ? tone : 'var(--surface)'} stroke="var(--ink)" strokeWidth={1.8 * k} />
            ) : (
              <circle cx={x} cy={y} r={(seen ? 5 : 3) * k} fill={seen ? tone : 'var(--surface)'} stroke="var(--ink-2)" strokeWidth={1.4 * k} />
            )}
            {(end || seen) && <MapLabel x={x} y={y} dx={(left ? -1 : 1) * (near ? 20 : 13)} dy={crowded ? 14 : i === 0 || near ? -9 : 5} anchor={left ? 'end' : 'start'} size={end ? 15 : 13}>{names(id)}</MapLabel>}
          </g>
        );
      })}
      <Truck {...p} tone={tone} live={live} />
    </g>
  );
}
