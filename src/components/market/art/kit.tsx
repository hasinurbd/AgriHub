/* Drawing kit for the crop plates: solid shapes, tapered contour strokes, light from the top left.
   The produce palette is fixed so a tomato is the same red in both themes; plate grounds use tokens. */
import type { ReactNode } from 'react';

export const C = {
  ink: '#1f2a1b', cream: '#f5edd3', white: '#fbf8ea', husk: '#e2cd96', straw: '#cfa84f', gold: '#e3a72f', amber: '#c4801d',
  leaf: '#4f8f45', leafD: '#2f6236', leafL: '#86b85c', lime: '#b4cc5a', limeD: '#82a03a',
  red: '#cf3d26', redD: '#96261a', redL: '#ec7a58', pink: '#f0a493', pinkD: '#d8705f',
  orange: '#e98524', orangeD: '#b95a13', orangeL: '#f7b55c', yellow: '#f0c33c', yellowD: '#c78d1c', yellowL: '#f9e08a',
  soil: '#a87a4a', soilD: '#74502f', tan: '#d9b27c', tanL: '#efd7ae', bark: '#5b3f27',
  steel: '#a9b8b4', steelD: '#6d807e', steelL: '#dfe8e2', glass: '#cfe0d6', plum: '#7a4468', plumD: '#48263d', plumL: '#b07a9c', sky: '#8fb4bd',
  guava: '#a9c358', guavaD: '#6f9238', guavaL: '#dbe6a0', malta: '#cdb93d', maltaD: '#8f9330', maltaL: '#eee08a', maltaPore: '#7c8228',
  coco: '#83a946', cocoD: '#527a34', cocoL: '#c3d57c'
};

const f = (n: number) => Math.round(n * 10) / 10;
const RAD = Math.PI / 180;

/** Same numbers every time, so a plate never changes between renders. */
export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A line that swells in the middle and tapers to nothing, like a burin cut. */
export function cut(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w = 3): string {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * w, ny = (dx / l) * w;
  return `M${f(x0)} ${f(y0)}Q${f(cx + nx)} ${f(cy + ny)} ${f(x1)} ${f(y1)}Q${f(cx - nx)} ${f(cy - ny)} ${f(x0)} ${f(y0)}Z`;
}

/** Crescent cut inside an ellipse at scale k, spanning ±span degrees around the shadow side. */
export function crescent(cx: number, cy: number, rx: number, ry: number, rot: number, k: number, span: number, w: number, dir = 50): string {
  const d = (dir - rot) * RAD, mid = Math.atan2(ry * Math.sin(d), rx * Math.cos(d));
  const c = Math.cos(rot * RAD), s = Math.sin(rot * RAD), N = 16, out: string[] = [];
  const at = (t: number, kk: number) => {
    const x = rx * kk * Math.cos(t), y = ry * kk * Math.sin(t);
    return `${f(cx + x * c - y * s)} ${f(cy + x * s + y * c)}`;
  };
  for (let i = 0; i <= N; i++) out.push(at(mid + (i / N - 0.5) * 2 * span * RAD, k));
  for (let i = N; i >= 0; i--) out.push(at(mid + (i / N - 0.5) * 2 * span * RAD, k - (w / Math.min(rx, ry)) * Math.sin((i / N) * Math.PI)));
  return `M${out.join('L')}Z`;
}

export type Skin = [base: string, shade: string, light: string];

/** Round fruit: base, shaded side, contour hatching, highlight, outline. */
export function Round({ x, y, rx, ry = rx, rot = 0, skin, lines = 5, children }: { x: number; y: number; rx: number; ry?: number; rot?: number; skin: Skin; lines?: number; children?: ReactNode }) {
  const m = Math.min(rx, ry);
  return (
    <g>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${rot} ${x} ${y})`} fill={skin[0]} />
      <path d={crescent(x, y, rx, ry, rot, 1, 88, m * 0.34)} fill={skin[1]} />
      <path
        d={Array.from({ length: lines }, (_, i) => crescent(x, y, rx, ry, rot, 0.94 - i * 0.085, 74 - i * 9, Math.max(1.1, m * 0.036 - i * 0.35))).join('')}
        fill={C.ink}
        opacity={0.8}
      />
      <path d={crescent(x, y, rx, ry, rot, 0.84, 30, m * 0.13, 228) + crescent(x, y, rx, ry, rot, 0.64, 17, m * 0.06, 226)} fill={skin[2]} />
      {children}
      <ellipse cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${rot} ${x} ${y})`} fill="none" stroke={C.ink} strokeWidth={2.4} />
    </g>
  );
}

/** Any silhouette: fill, clipped detail, outline. */
export function Body({ id, d, fill, children, stroke = 2.4 }: { id: string; d: string; fill: string; children?: ReactNode; stroke?: number }) {
  return (
    <g>
      <clipPath id={`crop-${id}`}><path d={d} /></clipPath>
      <path d={d} fill={fill} />
      <g clipPath={`url(#crop-${id})`}>{children}</g>
      <path d={d} fill="none" stroke={C.ink} strokeWidth={stroke} strokeLinejoin="round" strokeLinecap="round" />
    </g>
  );
}

/** Leaf from its base at (x,y), pointing right before rotation. `bend` curves the midrib. */
export function Leaf({ x, y, len, w, rot = 0, bend = 0, skin = [C.leaf, C.leafD, C.leafL], veins = 6 }: { x: number; y: number; len: number; w: number; rot?: number; bend?: number; skin?: Skin; veins?: number }) {
  const up = `M0 0C${len * 0.18} ${-w + bend * 0.4} ${len * 0.62} ${-w * 0.95 + bend} ${len} ${bend * 0.6}`;
  const mid = (t: number) => 2 * (1 - t) * t * bend * 0.75 + t * t * bend * 0.6;
  const rib: string[] = [];
  for (let i = 1; i <= veins; i++) {
    const t = i / (veins + 1.2), px = len * t, py = mid(t), r = Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) * w * 0.68, step = len * 0.15;
    rib.push(cut(px, py, px + step * 0.6, py - r * 0.4, px + step, py - r, 1.3), cut(px, py, px + step * 0.6, py + r * 0.4, px + step, py + r, 1.3));
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <path d={`${up}C${len * 0.62} ${w * 0.95 + bend} ${len * 0.18} ${w + bend * 0.4} 0 0Z`} fill={skin[0]} />
      <path d={`M0 0Q${len * 0.5} ${bend * 0.75} ${len} ${bend * 0.6}C${len * 0.62} ${w * 0.95 + bend} ${len * 0.18} ${w + bend * 0.4} 0 0Z`} fill={skin[1]} />
      <path d={rib.join('')} fill={C.ink} opacity={0.75} />
      <path d={cut(0, 0, len * 0.5, bend * 0.75, len, bend * 0.6, 2.2)} fill={skin[2]} />
      <path d={`${up}C${len * 0.62} ${w * 0.95 + bend} ${len * 0.18} ${w + bend * 0.4} 0 0Z`} fill="none" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
}

export function Stem({ d, w = 9, fill = C.leafD }: { d: string; w?: number; fill?: string }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={C.ink} strokeWidth={w + 4} />
      <path d={d} stroke={fill} strokeWidth={w} />
    </g>
  );
}

/** One kernel: a pointed lens. */
export function kernel(x: number, y: number, l: number, w: number, a: number): string {
  const c = Math.cos(a) * l * 0.5, s = Math.sin(a) * l * 0.5, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
  return `M${f(x - c)} ${f(y - s)}Q${f(x + nx)} ${f(y + ny)} ${f(x + c)} ${f(y + s)}Q${f(x - nx)} ${f(y - ny)} ${f(x - c)} ${f(y - s)}Z`;
}

type Pile = { seed: number; x0: number; x1: number; top: (x: number) => number; bottom: (x: number) => number; dx: number; dy: number; tones: string[]; line?: number };

/** Lays small things in rows from the back of a heap to the front, so each row covers the last. */
export function Scatter({ seed, x0, x1, top, bottom, dx, dy, tones, line = 1.1, draw }: Pile & { draw: (x: number, y: number, r: () => number) => string }) {
  const r = rng(seed), rows: ReactNode[] = [];
  let hi = Infinity, lo = -Infinity;
  for (let x = x0; x <= x1; x += dx) [hi, lo] = [Math.min(hi, top(x)), Math.max(lo, bottom(x))];
  for (let y = hi, n = 0; y <= lo; y += dy, n++) {
    const d = tones.map(() => '');
    for (let x = x0 + (n % 2) * dx * 0.5; x <= x1; x += dx) {
      const px = x + (r() - 0.5) * dx * 0.7, py = y + (r() - 0.5) * dy * 0.7;
      const k = Math.min(tones.length - 1, Math.floor((r() * 0.72 + ((px - x0) / (x1 - x0)) * 0.42) * tones.length)), g = draw(px, py, r);
      if (py >= top(px) && py <= bottom(px)) d[k] += g;
    }
    tones.forEach((fill, k) => d[k] && rows.push(<path key={`${n}-${k}`} d={d[k]} fill={fill} stroke={C.ink} strokeWidth={line} strokeLinejoin="round" />));
  }
  return <>{rows}</>;
}

/** A heap of rice, seed or kernels. */
export function Heap({ l, w, flat = 0.9, ...pile }: Pile & { l: number; w: number; flat?: number }) {
  return <Scatter {...pile} draw={(x, y, r) => kernel(x, y, l * (0.85 + r() * 0.3), w * (0.85 + r() * 0.3), (r() - 0.5) * Math.PI * flat)} />;
}

/** Tilted discs: lentils, mustard. */
export const disc = (x: number, y: number, s: number, q: number) => `M${f(x - s)} ${f(y)}a${f(s)} ${f(q)} 0 1 0 ${f(2 * s)} 0a${f(s)} ${f(q)} 0 1 0 ${f(-2 * s)} 0Z`;

/** A drooping ear of rice or wheat along a quadratic curve. */
export function Ear({ x0, y0, cx, cy, x1, y1, from = 0.35, n = 13, l = 26, w = 6.5, tones, awn = 0, stem = C.straw }: { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; from?: number; n?: number; l?: number; w?: number; tones: [string, string]; awn?: number; stem?: string }) {
  let a = '', b = '', aw = '';
  for (let i = 0; i < n; i++) {
    const t = from + ((1 - from) * i) / (n - 1), u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const ang = Math.atan2(2 * u * (cy - y0) + 2 * t * (y1 - cy), 2 * u * (cx - x0) + 2 * t * (x1 - cx));
    for (const side of [-1, 1]) {
      const q = ang + side * 0.42, px = x + Math.cos(q) * l * 0.5, py = y + Math.sin(q) * l * 0.5;
      const d = kernel(px, py, l, w, q);
      if (side < 0) a += d; else b += d;
      if (awn) aw += cut(px + Math.cos(q) * l * 0.4, py + Math.sin(q) * l * 0.4, px + Math.cos(q) * awn * 0.6, py + Math.sin(q) * awn * 0.6, px + Math.cos(q - side * 0.2) * awn, py + Math.sin(q - side * 0.2) * awn, 0.8);
    }
  }
  return (
    <g>
      <path d={`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`} fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
      <path d={`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`} fill="none" stroke={stem} strokeWidth={3} strokeLinecap="round" />
      {awn > 0 && <path d={aw} fill={C.ink} opacity={0.8} />}
      <path d={b} fill={tones[1]} stroke={C.ink} strokeWidth={1.5} strokeLinejoin="round" />
      <path d={a} fill={tones[0]} stroke={C.ink} strokeWidth={1.5} strokeLinejoin="round" />
    </g>
  );
}

/** Tapered cuts as one filled path. */
export function Cuts({ d, fill = C.ink, o = 0.8 }: { d: string[]; fill?: string; o?: number }) {
  return <path d={d.join('')} fill={fill} opacity={o} />;
}

/** Parallel curved cuts for vessels and long shapes: n lines from (x0,y0)-(x1,y1), stepping by (sx,sy). */
export function hatch(n: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, sx: number, sy: number, w = 1.6): string[] {
  return Array.from({ length: n }, (_, i) => cut(x0 + sx * i, y0 + sy * i, cx + sx * i, cy + sy * i, x1 + sx * i, y1 + sy * i, Math.max(0.6, w - i * 0.15)));
}
