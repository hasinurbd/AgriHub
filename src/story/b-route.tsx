/* The road from Bogura to Dhaka, plotted by hand along the N5, the Jamuna Bridge and the N4,
   with the two great rivers it crosses country between. Positions are approximate. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAP_PATH, project } from '../data/bangladeshMap';
import { smoothPath } from '../ui/hooks';

const ROAD: [number, number][] = [
  [89.373, 24.848], [89.41, 24.67], [89.47, 24.52], [89.55, 24.42], [89.69, 24.41], [89.742, 24.398], [89.8, 24.392], [89.905, 24.33],
  [89.93, 24.24], [90.08, 24.11], [90.21, 24.06], [90.33, 24.01], [90.395, 23.97], [90.4, 23.88], [90.402, 23.765]
];
const JAMUNA: [number, number][] = [[89.72, 25.75], [89.66, 25.35], [89.72, 25.0], [89.68, 24.7], [89.77, 24.4], [89.73, 24.1], [89.75, 23.82]];
const PADMA: [number, number][] = [[88.55, 24.36], [89.0, 24.08], [89.35, 23.95], [89.75, 23.82], [90.05, 23.6], [90.35, 23.42], [90.6, 23.25], [90.65, 22.95], [90.8, 22.6]];
const at = (pts: [number, number][]) => smoothPath(pts.map(([x, y]) => project(x, y)));
export const ROAD_PATH = at(ROAD);
const RIVERS = [at(JAMUNA), at(PADMA)];

export type Stop = { id: string; lon: number; lat: number; dx: number; dy: number; end?: boolean };
export const STOPS: Stop[] = [
  { id: 'Bogura', lon: 89.373, lat: 24.848, dx: -10, dy: -8, end: true },
  { id: 'Sirajganj', lon: 89.55, lat: 24.42, dx: -10, dy: 4, end: true },
  { id: 'Jamuna Bridge', lon: 89.771, lat: 24.395, dx: 8, dy: -8 },
  { id: 'Tangail', lon: 89.93, lat: 24.24, dx: 10, dy: 2 },
  { id: 'Gazipur', lon: 90.395, lat: 23.98, dx: 10, dy: 2 },
  { id: 'Dhaka', lon: 90.402, lat: 23.765, dx: 10, dy: 8 }
];

/** Where each stop sits along the road, 0 to 1. Straight-line lengths are close enough for the curve. */
const lens = ROAD.map((_, i) => (i ? Math.hypot(...([0, 1].map((k) => project(...ROAD[i])[k] - project(...ROAD[i - 1])[k]) as [number, number])) : 0));
const total = lens.reduce((a, b) => a + b, 0);
export const STOP_AT = STOPS.map(({ lon, lat }) => {
  let best = 0, bd = Infinity, run = 0;
  ROAD.forEach(([x, y], i) => {
    run += lens[i];
    const d = Math.hypot(x - lon, y - lat);
    if (d < bd) { bd = d; best = run / total; }
  });
  return best;
});

const VIEW = '120 262 350 238';

/** The map with the road, the stretch already driven, and a truck at `t`. `onSeek` lets it be dragged along the road;
    `fit` keeps the whole `view` in sight and lets the land run on past it. */
export function RouteMap({ t, name, onSeek, labels = true, view = VIEW, size = 9.5, fit = false, className = '', children }: { t: number; name?: (s: string) => string; onSeek?: (t: number) => void; labels?: boolean; view?: string; size?: number; fit?: boolean; className?: string; children?: ReactNode }) {
  const road = useRef<SVGPathElement>(null);
  const [len, setLen] = useState(0);
  useEffect(() => setLen(road.current?.getTotalLength() ?? 0), []);
  const p = len && road.current ? road.current.getPointAtLength(t * len) : { x: 0, y: 0 };
  const q = len && road.current ? road.current.getPointAtLength(Math.min(len, t * len + 1.5)) : p;
  const back = q.x < p.x;

  const seek = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onSeek || !road.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const m = e.currentTarget.getScreenCTM();
    if (!m) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    let best = 0, bd = Infinity;
    for (let i = 0; i <= 160; i++) {
      const c = road.current.getPointAtLength((i / 160) * len);
      const d = (c.x - at.x) ** 2 + (c.y - at.y) ** 2;
      if (d < bd) { bd = d; best = i / 160; }
    }
    onSeek(best);
  };

  return (
    <svg
      viewBox={view}
      preserveAspectRatio={fit ? 'xMidYMin meet' : 'xMidYMid slice'}
      aria-hidden="true"
      className={`block size-full ${fit ? 'overflow-visible' : ''} ${onSeek ? 'cursor-grab touch-pan-y active:cursor-grabbing' : ''} ${className}`}
      onPointerDown={onSeek && ((e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); })}
      onPointerMove={onSeek && seek}
    >
      <path d={MAP_PATH} className="fill-sunken stroke-ink-3" strokeWidth={0.8} />
      {RIVERS.map((d) => <path key={d} d={d} fill="none" strokeWidth={6} strokeLinecap="round" className="stroke-river" opacity={0.28} />)}
      <path ref={road} d={ROAD_PATH} fill="none" className="stroke-ink-3" strokeWidth={1.6} strokeDasharray="1.5 3.5" strokeLinecap="round" />
      <path d={ROAD_PATH} pathLength={1} fill="none" className="stroke-grain" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${t} 1.2`} opacity={t > 0.002 ? 1 : 0} />
      {STOPS.map((s, i) => {
        const [x, y] = project(s.lon, s.lat);
        const passed = t >= STOP_AT[i] - 0.004;
        return (
          <g key={s.id}>
            <circle cx={x} cy={y} r={3.4} strokeWidth={1.4} className={`stroke-ink transition-colors ${passed ? 'fill-mustard' : 'fill-canvas'}`} />
            {labels && <text x={x + s.dx} y={y + s.dy} textAnchor={s.end ? 'end' : 'start'} fontSize={size} className={`font-sans font-semibold transition-colors ${passed ? 'fill-ink' : 'fill-ink-2'}`}>{name ? name(s.id) : s.id}</text>}
          </g>
        );
      })}
      {len > 0 && (
        <g transform={`translate(${p.x} ${p.y})`}>
          <circle r={size * 1.6} className="fill-mustard" opacity={0.18} />
          <Truck flip={back} k={size / 10} />
        </g>
      )}
      {children}
    </svg>
  );
}

function Truck({ flip, k }: { flip?: boolean; k: number }) {
  return (
    <g transform={`scale(${flip ? -k : k} ${k}) translate(-11 -14)`}>
      <path d="M0 2h13v10H0z" className="fill-mustard stroke-night" strokeWidth={0.9} />
      <path d="M13 5h4.5l3.5 3.6V12h-8z" className="fill-paper stroke-night" strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M3 4.6h7M3 7h7" className="stroke-night" strokeWidth={0.7} />
      <circle cx={4.5} cy={12.6} r={2.1} className="fill-night stroke-paper" strokeWidth={0.7} />
      <circle cx={16.8} cy={12.6} r={2.1} className="fill-night stroke-paper" strokeWidth={0.7} />
    </g>
  );
}
