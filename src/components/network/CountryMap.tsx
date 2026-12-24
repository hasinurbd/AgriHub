/* Bangladesh, drawn to fill whatever box it is given. Children are SVG in map units;
   `k` is how many map units make one screen pixel, so marks and labels keep their size at any zoom. */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { animate, useReducedMotion } from 'motion/react';
import { MAP_H, MAP_PATH, MAP_W, project } from '../../data/bangladeshMap';
import type { Pt } from './geo';

type Box = [number, number, number, number];
const Scale = createContext(1);
export const useScale = () => useContext(Scale);

const COUNTRY: Pt[] = [[0, 0], [MAP_W, MAP_H]];

export interface Pads { top: number; right: number; bottom: number; left: number }

/** A view box with the container's shape that holds every point, with `pad` pixels to spare on each side. */
function fit(points: Pt[], w: number, h: number, pad: Pads): Box {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const iw = Math.max(40, w - pad.left - pad.right), ih = Math.max(40, h - pad.top - pad.bottom);
  // Never closer than about three districts, so a short trip still reads as a place in the country.
  const k = Math.max(Math.max(x1 - x0, 110) / iw, Math.max(y1 - y0, 110) / ih);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return [cx - (pad.left + iw / 2) * k, cy - (pad.top + ih / 2) * k, w * k, h * k];
}

export default function CountryMap({ focus, pad = 24, label, children, className = '', onBackground }: {
  /** Points to keep in view. Leave out for the whole country. */
  focus?: Pt[];
  pad?: number | Partial<Pads>;
  label: string;
  children?: ReactNode;
  className?: string;
  onBackground?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const [box, setBox] = useState<Box | null>(null);
  const now = useRef<Box | null>(null);
  const reduce = useReducedMotion();
  const furrow = useId();

  useEffect(() => {
    const el = host.current!;
    const ro = new ResizeObserver(([e]) => setSize([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const p = typeof pad === 'number' ? { top: pad, right: pad, bottom: pad, left: pad } : { top: 24, right: 24, bottom: 24, left: 24, ...pad };
  const want = useMemo(
    () => (size[0] && size[1] ? fit(focus?.length ? focus : COUNTRY, size[0], size[1], p) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size[0], size[1], JSON.stringify(focus ?? null), p.top, p.right, p.bottom, p.left]
  );
  const lastSize = useRef(size);

  useEffect(() => {
    if (!want) return;
    const resized = lastSize.current[0] !== size[0] || lastSize.current[1] !== size[1];
    lastSize.current = size;
    const from = now.current;
    if (!from || reduce || resized) {
      now.current = want;
      setBox(want);
      return;
    }
    const run = animate(0, 1, {
      duration: 0.9,
      ease: [0.6, 0, 0.2, 1],
      onUpdate: (t) => {
        now.current = from.map((v, i) => v + (want[i] - v) * t) as Box;
        setBox(now.current);
      }
    });
    return () => run.stop();
  }, [want, reduce]);

  const k = box && size[0] ? box[2] / size[0] : 1;
  return (
    <div ref={host} className={`relative overflow-hidden ${className}`}>
      {box && (
        <svg viewBox={box.join(' ')} width={size[0]} height={size[1]} className="absolute inset-0 block" role="group" aria-label={label} onClick={(e) => e.target === e.currentTarget && onBackground?.()}>
          <defs>
            <pattern id={furrow} width={9 * k} height={9 * k} patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
              <line x1="0" y1="0" x2="0" y2={9 * k} stroke="var(--line)" strokeWidth={k * 0.8} />
            </pattern>
          </defs>
          {/* Whole degrees of latitude and longitude */}
          <g stroke="var(--grid)" strokeWidth={k} pointerEvents="none">
            {[21, 22, 23, 24, 25, 26].map((lat) => <line key={lat} x1={-3000} x2={4000} y1={project(90, lat)[1]} y2={project(90, lat)[1]} />)}
            {[85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95].map((lon) => <line key={lon} y1={-3000} y2={4000} x1={project(lon, 24)[0]} x2={project(lon, 24)[0]} />)}
          </g>
          <g pointerEvents="none">
            <path d={MAP_PATH} fill="var(--surface)" stroke="var(--ink-3)" strokeWidth={k * 1.1} strokeLinejoin="round" />
            <path d={MAP_PATH} fill={`url(#${furrow})`} opacity="0.55" />
          </g>
          <Scale.Provider value={k}>{children}</Scale.Provider>
        </svg>
      )}
    </div>
  );
}

/** Text on the map, with a halo in the land colour so lines behind it do not cut through. */
export function MapLabel({ x, y, dx = 0, dy = 0, anchor = 'start', size = 13, weight = 600, tone = 'var(--ink)', hit = false, children }: { x: number; y: number; dx?: number; dy?: number; anchor?: 'start' | 'middle' | 'end'; size?: number; weight?: number; tone?: string; hit?: boolean; children: ReactNode }) {
  const k = useScale();
  return (
    <text x={x + dx * k} y={y + dy * k} textAnchor={anchor} fontSize={size * k} fontWeight={weight} fill={tone} stroke="var(--surface)" strokeWidth={4 * k} strokeLinejoin="round" style={{ paintOrder: 'stroke' }} pointerEvents={hit ? 'all' : 'none'} className="select-none">
      {children}
    </text>
  );
}

/** A lorry seen from above, pointing along the road. */
export function Truck({ x, y, angle, tone = 'var(--color-mustard)', live = true }: { x: number; y: number; angle: number; tone?: string; live?: boolean }) {
  const k = useScale();
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none">
      {live && <circle r={17 * k} fill={tone} opacity="0.22" className="pulse-dot" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
      <g transform={`rotate(${angle}) scale(${k})`}>
        <rect x="-12" y="-5.5" width="16" height="11" rx="1" fill="var(--ink)" stroke="var(--surface)" strokeWidth="1.5" />
        <rect x="5" y="-5" width="7.5" height="10" rx="2" fill={tone} stroke="var(--surface)" strokeWidth="1.5" />
      </g>
    </g>
  );
}
