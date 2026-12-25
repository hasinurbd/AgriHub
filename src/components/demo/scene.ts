/* The picture behind the demo: grains that gather into Bangladesh, the roads into Dhaka, and a camera that
   follows one order. It draws on a canvas and moves the few HTML pieces pinned to the map. */
import { MAP_H, MAP_PATH, MAP_RINGS, MAP_W, project } from '../../data/bangladeshMap';
import { STOPS, along, at, buildRoute, type Pt, type Route, type StopId } from '../network/geo';

/** N5, Jamuna Bridge, N4: plotted by hand, close enough to read on a country map. */
export const ROAD: Pt[] = curve(([
  [89.373, 24.848], [89.41, 24.67], [89.47, 24.52], [89.55, 24.42], [89.69, 24.41], [89.742, 24.398], [89.8, 24.392], [89.905, 24.33],
  [89.93, 24.24], [90.08, 24.11], [90.21, 24.06], [90.33, 24.01], [90.395, 23.97], [90.4, 23.88], [90.402, 23.765]
] as Pt[]).map(([x, y]) => project(x, y)));

/** Rounds off the corners between hand-plotted points. */
function curve(pts: Pt[], steps = 8): Pt[] {
  const out: Pt[] = [];
  pts.slice(0, -1).forEach((p1, i) => {
    const p0 = pts[i - 1] ?? p1, p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    for (let n = 0; n < steps; n++) {
      const t = n / steps, on = (k: 0 | 1) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
      out.push([on(0), on(1)]);
    }
  });
  return [...out, pts[pts.length - 1]];
}

function measured(pts: Pt[], km: number): Route {
  let run = 0;
  const legs = pts.map((p, i) => (run += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  return { stops: ['bogura', 'dhaka'], pts, share: legs.map((l) => l / run), km };
}
export const ROUTE = measured(ROAD, buildRoute('bogura', 'dhaka').km);
const START = ROAD[0], END = ROAD[ROAD.length - 1];
const ON_ROAD: [StopId, 1 | -1][] = [['bogura', -1], ['jamuna', -1], ['tangail', 1], ['dhaka', 1]];

/** Other roads into the capital, with a truck on each. */
export const FEEDERS = (['rangpur', 'rajshahi', 'khulna', 'sylhet', 'chattogram', 'barishal', 'mymensingh'] as StopId[]).map((id, i) => ({ route: buildRoute(id, 'dhaka'), pace: [0.06, 0.09, 0.08, 0.085, 0.07, 0.1, 0.13][i], off: (i * 0.37) % 1 }));

export const RIVER_PTS: Pt[][] = [
  [[89.72, 25.75], [89.66, 25.35], [89.72, 25.0], [89.68, 24.7], [89.77, 24.4], [89.73, 24.1], [89.75, 23.82]],
  [[88.55, 24.36], [89.0, 24.08], [89.35, 23.95], [89.75, 23.82], [90.05, 23.6], [90.35, 23.42], [90.6, 23.25], [90.65, 22.95], [90.8, 22.6]]
].map((r) => curve(r.map(([x, y]) => project(x, y))));

export const CHAPTERS = 6;

/** What the page tells the picture. The page owns this object and changes it in place. */
export interface Live {
  /** Where the story is: 0 to 6, a whole number at the start of each chapter. */
  s: number;
  /** How far the truck has driven, 0 to 1. */
  t: number;
  hot: boolean;
  paid: boolean;
  bn: boolean;
  /** The truck's door. */
  open: boolean;
  crates: number;
  price: number;
  /** Districts with something on sale, how much, and which one is picked. */
  hubs: { at: Pt; n: number }[];
  hub: number;
}

/** An element that stays on a point of the map. Its own corner or middle is up to its CSS. */
export interface Pin {
  el: HTMLElement;
  at: Pt | 'truck' | 'money';
  /** Keeps the whole element inside the picture, above the point or below it. */
  card?: boolean;
  /** How high above the ground it hangs, on the 3D map. */
  up?: number;
}

export const smoothstep = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};

/** How tall a district's light column is on the 3D map, for a number of lots. */
export const pillarHeight = (n: number) => 0.14 + Math.min(n, 8) * 0.055;

/** Where a horizontal line crosses the border, west to east: inside is between the 1st and 2nd, the 3rd and 4th, and so on. */
function crossings(y: number) {
  const out: number[] = [];
  for (const ring of MAP_RINGS)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y) out.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
  return out.sort((a, b) => a - b);
}
const ROWS = 1200; // lines across the map, about half a unit apart; each is worked out once, when first needed
const rows: number[][] = [];
function inside(x: number, y: number) {
  const r = Math.floor((y / MAP_H) * ROWS), row = (rows[r] ??= crossings(((r + 0.5) / ROWS) * MAP_H));
  let n = 0;
  while (n < row.length && row[n] < x) n++;
  return n % 2 === 1;
}

/** colour: 0 leaf, 1 pale, 2 grain. */
export interface Grain { x: number; y: number; vx: number; vy: number; u: number; v: number; ang: number; rest: number; delay: number; colour: number; edge: boolean; seed: number; size: number }
const ROW = 1.745; // furrows run a little off vertical

export function plant(n: number): Grain[] {
  const out: Grain[] = [];
  const add = (u: number, v: number, rest: number, edge: boolean) => {
    const r = Math.random();
    out.push({ x: 0, y: 0, vx: 0, vy: 0, u, v, rest, edge, ang: Math.random() * 6.283, delay: Math.random() * 0.7 + (v / MAP_H) * 0.3, colour: r < 0.6 ? 0 : r < 0.86 ? 1 : 2, seed: Math.random() * 100, size: 0.8 + Math.random() * 0.5 });
  };
  const segs: { a: Pt; b: Pt; len: number }[] = [];
  let total = 0;
  for (const ring of MAP_RINGS)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 0) { segs.push({ a, b, len }); total += len; }
    });
  const edges = Math.round(n * 0.4);
  let s = 0, walked = 0;
  for (let i = 0; i < edges; i++) {
    const want = ((i + 0.5) / edges) * total;
    while (s < segs.length - 1 && walked + segs[s].len < want) walked += segs[s++].len;
    const { a, b, len } = segs[s], f = (want - walked) / len, off = (Math.random() + Math.random() - 1) * 3;
    add(a[0] + (b[0] - a[0]) * f + off, a[1] + (b[1] - a[1]) * f + off, Math.atan2(b[1] - a[1], b[0] - a[0]), true);
  }
  const cos = Math.cos(ROW), sin = Math.sin(ROW), step = 13;
  while (out.length < n) {
    const x0 = Math.random() * MAP_W, y0 = Math.random() * MAP_H;
    const across = Math.round((-x0 * sin + y0 * cos) / step) * step + (Math.random() - 0.5) * 2.4, down = x0 * cos + y0 * sin;
    const x = down * cos - across * sin, y = down * sin + across * cos;
    if (inside(x, y)) add(x, y, ROW + (Math.random() - 0.5) * 0.5, false);
  }
  return out;
}

type RGB = [number, number, number];
const css = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
interface Camera { x: number; y: number; k: number; sx: number; sy: number }

export function runScene(canvas: HTMLCanvasElement, box: HTMLElement, live: Live, pins: Set<Pin>, still: boolean) {
  const ctx = canvas.getContext('2d')!;
  const token = (name: string): RGB => {
    const v = parseInt(getComputedStyle(box).getPropertyValue(name).trim().slice(1), 16);
    return [v >> 16, (v >> 8) & 255, v & 255];
  };
  const ink = token('--ink'), leaf = token('--leaf'), grain = token('--grain'), chili = token('--chili'), river = token('--river'), land = token('--land'), shore = token('--shore'), canvasTone = token('--canvas');
  const COLOURS = [leaf, [203, 233, 218] as RGB, grain];
  const country = new Path2D(MAP_PATH), rivers = RIVER_PTS.map((r) => new Path2D('M' + r.join('L')));

  let W = 0, H = 0, floor = 0, dpr = 1, raf = 0, last = 0, clock = 0, seen = true, money = 0;
  let grains: Grain[] = [], shots: Camera[] = [], cam: Camera | null = null;
  const wind = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, on: false, burst: 0 };

  /** One camera position per chapter, for this size of screen. */
  const aim = () => {
    const words = box.querySelector<HTMLElement>('[data-words]')!, wide = words.offsetHeight >= H - 2; // beside the map, or below it
    floor = wide ? H : H - words.offsetHeight;
    const r = wide ? { x: W * 0.45, y: 0, w: W * 0.55 - 56, h: H } : { x: 0, y: 26, w: W, h: floor - 26 };
    const fit = (pts: Pt[], pad: number): Camera => {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min((r.w - pad * 2) / (x1 - x0), (r.h - pad * 2) / (y1 - y0)), sx: r.x + r.w / 2, sy: r.y + r.h / 2 };
    };
    const all = fit([[0, 0], [MAP_W, MAP_H]], wide ? 22 : 6);
    // the point sits low, so the card above it has room
    const near = ([x, y]: Pt): Camera => ({ x, y, k: all.k * 2.7, sx: r.x + r.w / 2, sy: r.y + r.h * (wide ? 0.72 : 0.88) });
    const road = fit(ROAD, wide ? Math.min(110, H * 0.16) : 46);
    const trip = { ...road, k: Math.min(road.k, all.k * 3.4) };
    shots = [all, near(START), near(END), trip, trip, all];
  };

  const layout = () => {
    W = box.clientWidth || 300;
    H = box.clientHeight || 300;
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    aim();
    cam = null;
    if (!grains.length) {
      grains = plant(W < 700 ? 1300 : 2600);
      const c = shots[0];
      for (const g of grains) {
        g.x = still ? c.sx + (g.u - c.x) * c.k : Math.random() * W;
        g.y = still ? c.sy + (g.v - c.y) * c.k : Math.random() * H;
        if (still) g.ang = g.rest;
      }
    }
  };

  const wanted = (): Camera => {
    let c = shots[0];
    for (let j = 1; j < CHAPTERS; j++) {
      const w = smoothstep((live.s - j + 0.25) / 0.4);
      if (!w) break;
      const n = shots[j], m = (a: number, b: number) => a + (b - a) * w;
      c = { x: m(c.x, n.x), y: m(c.y, n.y), k: Math.exp(m(Math.log(c.k), Math.log(n.k))), sx: m(c.sx, n.sx), sy: m(c.sy, n.sy) };
    }
    return c;
  };

  const line = (pts: Pt[], c: Camera) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](c.sx + (x - c.x) * c.k, c.sy + (y - c.y) * c.k));
  };

  const truck = (p: Pt, angle: number, size: number, tone: RGB, alpha: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p[0], p[1]);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.scale(size, size);
    ctx.fillStyle = css(ink, 1);
    ctx.beginPath();
    ctx.roundRect(-13, -6, 17, 12, 1.5);
    ctx.fill();
    ctx.fillStyle = css(tone, 1);
    ctx.beginPath();
    ctx.roundRect(5.4, -5.4, 8, 10.8, 2.4);
    ctx.fill();
    ctx.fillStyle = css(canvasTone, 0.75);
    ctx.fillRect(9.6, -3.8, 1.8, 7.6);
    ctx.restore();
  };

  const draw = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)), f = dt * 60;
    last = now;
    clock += dt;
    // The camera trails a little behind the scroll, so a jump becomes a flight.
    const to = wanted();
    if (!cam || still) cam = { ...to };
    else {
      const e = 1 - Math.pow(0.86, f);
      cam = { x: cam.x + (to.x - cam.x) * e, y: cam.y + (to.y - cam.y) * e, k: cam.k * Math.pow(to.k / cam.k, e), sx: cam.sx + (to.sx - cam.sx) * e, sy: cam.sy + (to.sy - cam.sy) * e };
    }
    const c = cam, X = (u: number) => c.sx + (u - c.x) * c.k, Y = (v: number) => c.sy + (v - c.y) * c.k;
    const close = c.k / shots[0].k, whole = 1 - smoothstep((close - 1.05) / 0.7);
    money = live.paid ? (still ? 1 : Math.min(1, money + dt / 2)) : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const settled = still ? 1 : smoothstep((clock - 0.7) / 1.1);
    ctx.save();
    ctx.translate(c.sx - c.x * c.k, c.sy - c.y * c.k);
    ctx.scale(c.k, c.k);
    ctx.fillStyle = css(land, settled * 0.75);
    ctx.fill(country);
    ctx.strokeStyle = css(shore, settled * 0.9);
    ctx.lineWidth = 1.1 / c.k;
    ctx.stroke(country);
    ctx.strokeStyle = css(river, settled * 0.24);
    ctx.lineWidth = (1.5 + close * 1.4) / c.k;
    ctx.lineCap = 'round';
    rivers.forEach((r) => ctx.stroke(r));
    ctx.restore();

    /* grains */
    wind.vx *= Math.pow(0.88, f);
    wind.vy *= Math.pow(0.88, f);
    wind.burst *= Math.pow(0.86, f);
    const reach = 120 + wind.burst * 110, gust = ((clock * 0.16) % 1.7) * 1.25 - 0.3, scale = Math.min(1.7, Math.sqrt(close)) * (W < 700 ? 0.85 : 1);
    const bins: number[][] = [[], [], [], [], [], []];
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i], tx = X(g.u), ty = Y(g.v);
      if (still) { g.x = tx; g.y = ty; } else {
        const a = smoothstep((clock - 0.35 - g.delay) / 1.2);
        if (a < 1) {
          g.vx += (Math.sin(g.y * 0.0062 + clock * 0.42 + g.seed) + Math.cos(g.x * 0.004) * 0.7) * 0.05 * (1 - a) * f;
          g.vy += (Math.cos(g.x * 0.0058 - clock * 0.33 + g.seed) + Math.sin(g.y * 0.0042) * 0.6) * 0.05 * (1 - a) * f;
        }
        const pull = a * a * 0.045;
        g.vx += (tx - g.x) * pull * f;
        g.vy += (ty - g.y) * pull * f;
        if (wind.on) {
          const dx = g.x - wind.x, dy = g.y - wind.y, d = Math.hypot(dx, dy) + 0.01;
          if (d < reach) {
            const near = 1 - d / reach, push = near * (2.2 + wind.burst * 13) * f;
            g.vx += (dx / d) * push + wind.vx * near * 0.08 * f;
            g.vy += (dy / d) * push + wind.vy * near * 0.08 * f;
          }
        }
        const damp = Math.pow(0.93 - 0.15 * a, f);
        g.vx *= damp;
        g.vy *= damp;
        g.x += g.vx * f;
        g.y += g.vy * f;
        g.ang += (Math.sin(g.rest + Math.sin(clock * 0.9 + g.u * 0.012) * 0.12 - g.ang) * 0.1 * a + (1 - a) * 0.02) * f;
      }
      if (g.x < -9 || g.x > W + 9 || g.y < -9 || g.y > H + 9) continue;
      const lit = !still && Math.abs((g.u + g.v * 0.35) / MAP_W - gust) < 0.05 + (g.seed % 7) * 0.004;
      bins[g.colour * 2 + (lit || g.edge ? 1 : 0)].push(i);
    }
    ctx.lineCap = 'round';
    bins.forEach((list, b) => {
      ctx.strokeStyle = css(COLOURS[b >> 1], b % 2 ? 0.95 : 0.42);
      ctx.lineWidth = 1.7 * scale;
      ctx.beginPath();
      for (const i of list) {
        const g = grains[i], len = 2.5 * g.size * scale, cx = Math.cos(g.ang) * len, cy = Math.sin(g.ang) * len;
        ctx.moveTo(g.x - cx, g.y - cy);
        ctx.lineTo(g.x + cx, g.y + cy);
      }
      ctx.stroke();
    });

    /* roads into the capital */
    ctx.lineJoin = 'round';
    for (const r of FEEDERS) {
      line(r.route.pts, c);
      ctx.strokeStyle = css(ink, settled * (0.1 + whole * 0.14));
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const head = still ? 0.55 : (clock * r.pace + r.off) % 1;
      for (let n = 0; n < 10; n++) {
        const q = head - n * 0.012;
        if (q < 0) break;
        const p = along(r.route, q);
        ctx.fillStyle = css(ink, settled * whole * (1 - n / 10) * 0.9);
        ctx.beginPath();
        ctx.arc(X(p.x), Y(p.y), 2.3 * (1 - n / 15), 0, 6.283);
        ctx.fill();
      }
    }

    /* the road of this order */
    const tone = live.hot ? chili : live.s >= 3.95 && live.paid ? grain : leaf;
    const onRoad = smoothstep((live.s - 2.7) / 0.3) * (1 - smoothstep((live.s - 4.8) / 0.3));
    line(ROAD, c);
    ctx.strokeStyle = css(ink, settled * (0.3 + onRoad * 0.35));
    ctx.lineWidth = 1.4 + onRoad * 1.4;
    ctx.setLineDash(onRoad > 0.5 ? [1, 8] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    const drive = onRoad > 0.01 ? live.t : still ? 0.55 : (clock * 0.11) % 1;
    const here = along(ROUTE, drive), hx = X(here.x), hy = Y(here.y);
    if (onRoad > 0.01) {
      const done: Pt[] = [...ROAD.filter((_, i) => i === 0 || ROUTE.share[i] < drive), [here.x, here.y]];
      line(done, c);
      ctx.strokeStyle = css(tone, onRoad * 0.25);
      ctx.lineWidth = 14;
      ctx.stroke();
      ctx.strokeStyle = css(tone, onRoad);
      ctx.lineWidth = 4.5;
      ctx.stroke();
    }
    const pulse = still ? 0.4 : (clock * 0.7) % 1;
    ctx.strokeStyle = css(onRoad > 0.5 ? tone : leaf, settled * (1 - pulse) * 0.8);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 9 + pulse * (16 + onRoad * 18), 0, 6.283);
    ctx.stroke();
    // while the camera is at the farm or the shop the truck has not set off
    const away = smoothstep((live.s - 0.8) / 0.2) * (1 - smoothstep((live.s - 2.8) / 0.2));
    truck([hx, hy], here.angle, 0.62 + onRoad * (W < 700 ? 0.8 : 1.35), onRoad > 0.5 ? tone : leaf, settled * (1 - away));

    /* names along the road */
    // each end is named while its chapter is on, and both while the truck drives
    const farm = smoothstep((live.s - 0.8) / 0.2) * (1 - smoothstep((live.s - 1.7) / 0.2)) + onRoad, shop = smoothstep((live.s - 1.8) / 0.2), stay = 1 - smoothstep((live.s - 4.8) / 0.3);
    if ((farm + shop) * stay > 0.02) {
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${W < 700 ? 13 : 16}px ${getComputedStyle(box).fontFamily}`;
      for (const [id, side] of ON_ROAD) {
        const end = id === 'bogura' || id === 'dhaka', show = Math.min(1, id === 'bogura' ? farm : id === 'dhaka' ? shop : onRoad) * stay;
        if (show < 0.02) continue;
        const [u, v] = id === 'bogura' ? START : id === 'dhaka' ? END : at(id), x = X(u), y = Y(v);
        ctx.fillStyle = css(end ? ink : canvasTone, show);
        ctx.strokeStyle = css(ink, show);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, end ? 6 : 4, 0, 6.283);
        ctx.fill();
        ctx.stroke();
        const name = STOPS[id][live.bn ? 'bn' : 'en'], w = ctx.measureText(name).width;
        // a name never runs off the picture
        const lx = side === 1 ? Math.min(x + 18, W - w - 10) : Math.max(x - 18 - w, 10), ly = side === -1 && x - 18 - w < 10 ? y - 24 : y;
        ctx.lineWidth = 5;
        ctx.strokeStyle = css(canvasTone, show * 0.85);
        ctx.strokeText(name, lx, ly);
        ctx.fillStyle = css(ink, show * (end ? 1 : 0.8));
        ctx.fillText(name, lx, ly);
      }
    }

    /* HTML pinned to the map */
    for (const pin of pins) {
      const p: Pt = pin.at === 'truck' ? [here.x, here.y] : pin.at === 'money' ? (({ x, y }) => [x, y] as Pt)(along(ROUTE, 1 - smoothstep(money))) : pin.at;
      let x = X(p[0]), y = Y(p[1]);
      if (pin.card) {
        const w = pin.el.offsetWidth, h = pin.el.offsetHeight, top = 34;
        const above = y - h - 18;
        y = above >= top ? above : y + 18 + h <= floor ? y + 18 : top;
        x = Math.min(Math.max(x - w / 2, floor === H ? W * 0.46 : 10), W - w - (floor === H ? 64 : 10));
      }
      pin.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
  };

  const loop = (now: number) => { raf = requestAnimationFrame(loop); draw(now); };
  const start = () => { if (!still && !raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const redraw = () => { if (still) draw(performance.now()); };

  const leave = () => { wind.on = false; };
  const point = (e: PointerEvent) => {
    const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (wind.on) { wind.vx += (x - wind.px) * 0.35; wind.vy += (y - wind.py) * 0.35; }
    wind.px = wind.x = x;
    wind.py = wind.y = y;
    wind.on = true;
  };
  let calm = 0;
  const press = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button,a,input')) return;
    point(e);
    wind.burst = 1;
    clearTimeout(calm);
    if (e.pointerType !== 'mouse') calm = window.setTimeout(leave, 700);
  };
  box.addEventListener('pointermove', point);
  box.addEventListener('pointerdown', press);
  box.addEventListener('pointerleave', leave);
  box.addEventListener('pointercancel', leave);
  const ro = new ResizeObserver(() => { layout(); redraw(); });
  ro.observe(box);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); else stop(); });
  io.observe(box);
  const vis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', vis);
  layout();
  start();
  redraw();
  void document.fonts?.ready.then(redraw);

  return {
    redraw,
    /** The point of this order's road closest to a place on the screen, 0 to 1. */
    nearest(clientX: number, clientY: number): number {
      const r = box.getBoundingClientRect(), c = cam ?? shots[0];
      const u = c.x + (clientX - r.left - c.sx) / c.k, v = c.y + (clientY - r.top - c.sy) / c.k;
      let best = 0, bd = Infinity;
      for (let i = 0; i <= 200; i++) {
        const p = along(ROUTE, i / 200), d = (p.x - u) ** 2 + (p.y - v) ** 2;
        if (d < bd) { bd = d; best = i / 200; }
      }
      return best;
    },
    end() {
      stop();
      clearTimeout(calm);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
      box.removeEventListener('pointermove', point);
      box.removeEventListener('pointerdown', press);
      box.removeEventListener('pointerleave', leave);
      box.removeEventListener('pointercancel', leave);
    }
  };
}
export type Scene = ReturnType<typeof runScene>;
