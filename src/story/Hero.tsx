import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { MAP_H, MAP_RINGS, MAP_W, project } from '../data/bangladeshMap';
import { INITIAL_WAREHOUSES } from '../mockData';
import { useWipeTo } from '../ui/wipe';
import { EASE, smoothstep } from './bits';
import { FACTS, useStory } from './data';

/* ------------------------------------------------------------------ *
 * Grain becomes a map. Each grain drifts on a slow flow-field, then is
 * pulled to a point on or inside the outline of Bangladesh. Moving the
 * pointer pushes the grains aside; scrolling on blows them off again.
 * ------------------------------------------------------------------ */

const HUBS: { region: string; at: [number, number]; side: 1 | -1 }[] = [
  { region: 'Dhaka', at: project(90.41, 23.81), side: 1 },
  { region: 'Rajshahi', at: project(88.6, 24.37), side: 1 },
  { region: 'Bogura', at: project(89.37, 24.85), side: 1 },
  { region: 'Chattogram', at: project(91.8, 22.35), side: -1 },
  { region: 'Sylhet', at: project(91.87, 24.9), side: -1 }
];
const ROUTES = [2, 1, 4, 3].map((i, n) => {
  const [x0, y0] = HUBS[i].at, [x1, y1] = HUBS[0].at;
  const bend = [26, -34, 30, -40][n];
  const len = Math.hypot(x1 - x0, y1 - y0);
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2 + ((y1 - y0) / len) * bend, cy: (y0 + y1) / 2 - ((x1 - x0) / len) * bend, speed: [0.17, 0.12, 0.11, 0.1][n], off: [0, 0.4, 0.7, 0.2][n] };
});

const TALK = ['Price today?', 'দাম কত?', 'Truck left?', '650 kg tomatoes', 'ট্রাক কোথায়?', 'Still cold?', 'কত কেজি?', 'Which field?', 'Paid yet?', 'টাকা পেয়েছি?', '85 per kg', 'কে পাঠাল?', 'Call the driver', 'Challan missing', 'আজকের ভাড়া?', '3 missed calls'];

/** Even-odd test over every ring: islands count, holes do not. */
function inside(x: number, y: number) {
  let c = false;
  for (const ring of MAP_RINGS)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
  return c;
}

/** kind 0 rice stroke, 1 dot, 2 leaf tick. colour 0 ivory, 1 straw, 2 leaf, 3 mustard, 4 chili. */
type Grain = { x: number; y: number; vx: number; vy: number; u: number; v: number; ang: number; rest: number; delay: number; kind: number; colour: number; edge: boolean; seed: number; size: number };

const ROW = 1.745; // the furrow angle used across the site, in radians

function plant(n: number): Grain[] {
  const out: Grain[] = [];
  const add = (u: number, v: number, rest: number, edge: boolean, hub = false) => {
    const r = Math.random(), k = Math.random();
    out.push({
      x: 0, y: 0, vx: 0, vy: 0, u, v, rest, edge,
      ang: Math.random() * 6.283,
      delay: Math.random() * 0.85 + (v / MAP_H) * 0.35,
      kind: hub ? 1 : edge ? (k < 0.8 ? 0 : 1) : k < 0.66 ? 0 : k < 0.84 ? 1 : 2,
      colour: hub ? 3 : r < 0.34 ? 0 : r < 0.6 ? 1 : r < 0.86 ? 2 : r < 0.975 ? 3 : 4,
      seed: Math.random() * 100,
      size: 0.8 + Math.random() * 0.5
    });
  };
  // the border, walked at an even pace
  const segs: { a: [number, number]; b: [number, number]; len: number }[] = [];
  let total = 0;
  for (const ring of MAP_RINGS)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > 0) { segs.push({ a, b, len }); total += len; }
    });
  const edgeN = Math.round(n * 0.44);
  let s = 0, walked = 0;
  for (let i = 0; i < edgeN; i++) {
    const at = ((i + 0.5) / edgeN) * total;
    while (s < segs.length - 1 && walked + segs[s].len < at) walked += segs[s++].len;
    const { a, b, len } = segs[s], f = (at - walked) / len, off = (Math.random() + Math.random() - 1) * 3.4;
    add(a[0] + (b[0] - a[0]) * f + off, a[1] + (b[1] - a[1]) * f + off, Math.atan2(b[1] - a[1], b[0] - a[0]), true);
  }
  for (const h of HUBS)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283;
      add(h.at[0] + Math.cos(a) * 13, h.at[1] + Math.sin(a) * 13, a, false, true);
    }
  // the interior, in planted rows
  const cos = Math.cos(ROW), sin = Math.sin(ROW), step = 13;
  while (out.length < n) {
    const x0 = Math.random() * MAP_W, y0 = Math.random() * MAP_H;
    const across = Math.round((-x0 * sin + y0 * cos) / step) * step + (Math.random() - 0.5) * 2.6, along = x0 * cos + y0 * sin;
    const x = along * cos - across * sin, y = along * sin + across * cos;
    if (inside(x, y)) add(x, y, ROW + (Math.random() - 0.5) * 0.5, false);
  }
  return out;
}

type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const v = parseInt(h.trim().slice(1), 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const css = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export default function Hero() {
  const s = useStory();
  const { tr, language, dig, name } = s;
  const still = !!useReducedMotion();
  const go = useWipeTo();
  const host = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const stateRef = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(still);
  const words = useRef(s);
  words.current = s;
  const hurry = useRef(false);
  const redraw = useRef<() => void>(() => {});

  // The name arrives by itself, and at once for anyone who is already moving.
  useEffect(() => {
    if (still) return setReady(true);
    const now = () => { hurry.current = true; setReady(true); };
    const t = setTimeout(() => setReady(true), 2300);
    const events = ['scroll', 'pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((e) => addEventListener(e, now, { once: true, passive: true }));
    return () => {
      clearTimeout(t);
      events.forEach((e) => removeEventListener(e, now));
    };
  }, [still]);

  useEffect(() => {
    const canvas = canvasRef.current!, box = host.current!;
    const ctx = canvas.getContext('2d')!;
    const token = (n: string) => hex(getComputedStyle(box).getPropertyValue(n));
    const ivory = token('--ink'), dim = token('--ink-3'), mustard = token('--color-mustard'), leaf = token('--leaf'), chili = token('--chili'), night = token('--canvas');
    const base: RGB[] = [ivory, mix(ivory, mustard, 0.5), leaf, mustard, chili];
    // drifting, settled inside, settled on the border, lit by the wind passing over
    const paint = base.map((c) => [css(mix(c, night, 0.3), 0.8), css(mix(c, night, 0.3), 0.95), css(mix(c, ivory, 0.15), 0.95), css(mix(c, ivory, 0.45), 1)]);

    let W = 0, H = 0, raf = 0, last = 0, t = 0, statAt = 0, slow = 0, frames = 0;
    let k = 1, ox = 0, oy = 0, seen = true;
    let type = { r: 0, t: 0, b: 0 }; // where the wordmark sits, so no label hides behind it
    let grains: Grain[] = [];
    const wind = { x: -9999, y: -9999, px: 0, py: 0, vx: 0, vy: 0, on: false, burst: 0 };
    const talk = TALK.map((text, i) => ({ text, x: 0, y: 0, fx: ((i * 0.618) % 1), fy: ((i * 0.383 + 0.08) % 1), seed: i * 7.3 }));
    const bins: number[][] = Array.from({ length: 3 * 5 * 4 }, () => []);

    const layout = () => {
      W = Math.max(320, box.clientWidth);
      H = Math.max(480, box.clientHeight);
      const dpr = Math.min(devicePixelRatio || 1, W < 700 ? 1.75 : 1.6);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const h1 = box.querySelector('h1')!, a = h1.getBoundingClientRect(), o = box.getBoundingClientRect();
      const last = h1.lastElementChild!.getBoundingClientRect();
      type = { r: last.right - o.left, t: a.top - o.top, b: a.bottom - o.top };
      if (W >= 1024) {
        k = Math.min((H * 0.95) / MAP_H, (W * 0.5) / MAP_W);
        ox = Math.min(W * 0.73 - (MAP_W * k) / 2, W - MAP_W * k - 84);
        oy = (H - MAP_H * k) / 2;
      } else if (W >= 640) {
        k = Math.min((H * 0.66) / MAP_H, (W * 0.7) / MAP_W);
        ox = W * 0.58 - (MAP_W * k) / 2;
        oy = 56;
      } else {
        // stop at the foot of the wordmark so the questions below stay clear
        k = Math.min((H * 0.53) / MAP_H, (W * 0.86) / MAP_W, (type.b + 14 - 56) / MAP_H);
        ox = (W - MAP_W * k) / 2 + W * 0.03;
        oy = 56;
      }
      if (!grains.length) {
        grains = plant(W < 700 ? 1500 : 3000);
        for (const g of grains) {
          g.x = still ? ox + g.u * k : Math.random() * W;
          g.y = still ? oy + g.v * k : Math.random() * H;
          if (still) g.ang = g.rest;
        }
        talk.forEach((l) => { l.x = l.fx * W; l.y = 70 + l.fy * (H - 110); });
      }
    };

    const readout = (pct: number) => {
      const { num, tr } = words.current;
      if (countRef.current) countRef.current.textContent = num(grains.length);
      if (pctRef.current) pctRef.current.textContent = `${num(pct)}%`;
      if (stateRef.current) stateRef.current.textContent = pct < 6 ? tr('Drifting', 'ভাসছে') : pct < 97 ? tr('Gathering', 'জড়ো হচ্ছে') : tr('Settled', 'থিতু');
    };

    const overlay = (alpha: number, time: number) => {
      // routes into Dhaka, with a light travelling each one
      ctx.lineCap = 'round';
      ROUTES.forEach((r, i) => {
        ctx.beginPath();
        ctx.moveTo(ox + r.x0 * k, oy + r.y0 * k);
        ctx.quadraticCurveTo(ox + r.cx * k, oy + r.cy * k, ox + r.x1 * k, oy + r.y1 * k);
        ctx.strokeStyle = css(i ? ivory : mustard, (i ? 0.28 : 0.75) * alpha);
        ctx.lineWidth = i ? 1 : 1.6;
        ctx.stroke();
        const head = still ? 0.55 : (time * r.speed + r.off) % 1;
        for (let n = 0; n < 9; n++) {
          const q = head - n * 0.013;
          if (q < 0) break;
          const a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q;
          const x = ox + (a * r.x0 + b * r.cx + c * r.x1) * k, y = oy + (a * r.y0 + b * r.cy + c * r.y1) * k;
          ctx.fillStyle = css(i ? ivory : mustard, alpha * (1 - n / 9) * (i ? 0.75 : 1));
          ctx.beginPath();
          ctx.arc(x, y, (i ? 2.1 : 3.6) * (1 - n / 14), 0, 6.283);
          ctx.fill();
        }
      });
      const small = W < 640;
      ctx.textBaseline = 'middle';
      for (const h of HUBS) {
        const x = ox + h.at[0] * k, y = oy + h.at[1] * k;
        const pulse = still ? 0.4 : (time * 0.45 + h.at[0] * 0.01) % 1;
        ctx.strokeStyle = css(mustard, alpha * (1 - pulse) * 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 6 + pulse * 20, 0, 6.283);
        ctx.stroke();
        ctx.fillStyle = css(ivory, alpha);
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, 6.283);
        ctx.fill();
        // press or hover near a hub to read what it is holding
        const near = wind.on && Math.hypot(wind.x - x, wind.y - y) < 46;
        const { name, num, tr } = words.current;
        const store = INITIAL_WAREHOUSES.find((w) => w.region === h.region)!;
        const label = near ? `${name(h.region)}  ${num(store.occupiedTons)} / ${num(store.capacityTons)} ${tr('t stored', 'টন মজুত')}` : name(h.region);
        ctx.font = `600 ${small ? 13 : 15}px "Anek Latin Variable","Anek Bangla Variable",sans-serif`;
        const w = ctx.measureText(label).width;
        const lx = h.side === 1 ? x + 14 : x - 14 - w;
        if (lx < type.r + 6 && y > type.t - 6 && y < type.b) continue;
        ctx.fillStyle = css(night, 0.72 * alpha);
        ctx.fillRect(lx - 5, y - 11, w + 10, 22);
        ctx.fillStyle = css(near ? mustard : ivory, alpha);
        ctx.fillText(label, lx, y + 1);
      }
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016), f = dt * 60;
      last = now;
      if (hurry.current && t < 1.1) t = 1.1;
      t += dt * (hurry.current && t < 3.4 ? 1.7 : 1);
      ctx.clearRect(0, 0, W, H);
      for (const b of bins) b.length = 0;
      const gone = still ? 0 : smoothstep((scrollY / H - 0.12) / 0.6);
      wind.vx *= Math.pow(0.88, f);
      wind.vy *= Math.pow(0.88, f);
      wind.burst *= Math.pow(0.86, f);
      const reach = 135 + wind.burst * 110, reach2 = reach * reach;
      const front = ((t * 0.16) % 1.7) * 1.25 - 0.3; // a gust that crosses the country
      let sum = 0;

      for (let i = 0; i < grains.length; i++) {
        const g = grains[i];
        const a = still ? 1 : smoothstep((t - 1 - g.delay) / 1.45) * (1 - gone);
        sum += a;
        if (!still) {
          const free = 1 - a;
          if (free > 0.001) {
            g.vx += (Math.sin(g.y * 0.0062 + t * 0.42 + g.seed) + Math.cos(g.x * 0.004 - t * 0.2) * 0.7 + gone * 3.2) * 0.05 * free * f;
            g.vy += (Math.cos(g.x * 0.0058 - t * 0.33 + g.seed) + Math.sin(g.y * 0.0042 + t * 0.24) * 0.6 - gone * 1.1) * 0.05 * free * f;
          }
          if (a > 0) {
            const pull = 0.01 + a * a * 0.03;
            g.vx += (ox + g.u * k - g.x) * pull * f;
            g.vy += (oy + g.v * k - g.y) * pull * f;
          }
          if (wind.on) {
            const dx = g.x - wind.x, dy = g.y - wind.y, d2 = dx * dx + dy * dy;
            if (d2 < reach2) {
              const d = Math.sqrt(d2) + 0.01, near = 1 - d / reach, push = near * (2.6 + wind.burst * 13) * f;
              g.vx += (dx / d) * push + wind.vx * near * 0.09 * f;
              g.vy += (dy / d) * push + wind.vy * near * 0.09 * f;
            }
          }
          const damp = Math.pow(0.935 - 0.13 * a, f);
          g.vx *= damp;
          g.vy *= damp;
          g.x += g.vx * f;
          g.y += g.vy * f;
          if (a < 0.02) {
            if (g.x < -10) g.x = W + 10; else if (g.x > W + 10) g.x = -10;
            if (g.y < -10) g.y = H + 10; else if (g.y > H + 10) g.y = -10;
          }
          const speed = Math.abs(g.vx) + Math.abs(g.vy);
          const want = g.rest + Math.sin(t * 0.9 + g.u * 0.012) * 0.12;
          g.ang += (Math.sin(want - g.ang) * 0.09 * a + (free * 0.012 + speed * 0.012) * (g.seed > 50 ? 1 : -1)) * f;
        }
        let level = 0;
        if (a > 0.7) {
          const gust = Math.abs((g.u + g.v * 0.35) / MAP_W - front) < 0.05 + (g.seed % 7) * 0.004;
          level = gust && !still ? 3 : g.edge ? 2 : 1;
        }
        bins[(g.kind * 5 + g.colour) * 4 + level].push(i);
      }

      ctx.lineCap = 'round';
      for (let b = 0; b < bins.length; b++) {
        const list = bins[b];
        if (!list.length) continue;
        const level = b % 4, colour = (b >> 2) % 5, kind = Math.floor(b / 20);
        ctx.strokeStyle = paint[colour][level];
        ctx.lineWidth = (kind === 0 ? 2.1 : kind === 1 ? 2.4 : 1.3) * (W < 700 ? 0.85 : 1);
        ctx.beginPath();
        for (const i of list) {
          const g = grains[i], x = g.x, y = g.y;
          if (kind === 1) { ctx.moveTo(x, y); ctx.lineTo(x + 0.01, y); continue; }
          const len = (kind === 0 ? 3 : 3.4) * g.size, c = Math.cos(g.ang) * len, n = Math.sin(g.ang) * len;
          if (kind === 0) { ctx.moveTo(x - c, y - n); ctx.lineTo(x + c, y + n); }
          else { ctx.moveTo(x + c - n * 0.7, y + n + c * 0.7); ctx.lineTo(x, y); ctx.lineTo(x + c + n * 0.7, y + n - c * 0.7); }
        }
        ctx.stroke();
      }

      const pct = Math.round((sum / grains.length) * 100);
      const talkA = still ? 0 : 1 - smoothstep((t - 1.1) / 1.4);
      if (talkA > 0.01) {
        ctx.textBaseline = 'middle';
        ctx.font = `500 ${W < 700 ? 14 : 15}px "Anek Latin Variable","Anek Bangla Variable",sans-serif`;
        for (const l of talk) {
          l.x += (Math.sin(t * 0.4 + l.seed) * 0.35) * f;
          l.y += (Math.cos(t * 0.33 + l.seed) * 0.22) * f;
          // keep the middle clear for the sentence
          const clear = Math.max(Math.abs(l.x + 50 - W / 2) - Math.min(380, W * 0.46), Math.abs(l.y - H * 0.44) - 64);
          const a = talkA * smoothstep((t - l.seed * 0.004) / 0.5) * smoothstep(clear / 50);
          ctx.fillStyle = css(mix(dim, ivory, 0.45), a);
          ctx.fillText(l.text, l.x, l.y);
          ctx.fillStyle = css(mustard, a);
          ctx.fillRect(l.x - 9, l.y - 2, 4, 4);
        }
      }
      const settled = still ? 1 : smoothstep((t - 2.4) / 0.9) * (1 - smoothstep(gone * 2.4));
      if (settled > 0.01) overlay(settled, t);

      if (now - statAt > 120 || still) { statAt = now; readout(pct); }
      // a slow machine gets fewer grains, once
      if (++frames < 150 && frames > 20 && dt > 0.026 && ++slow === 45) grains = grains.filter((g, i) => g.edge || i % 2);
    };

    const loop = (now: number) => { raf = requestAnimationFrame(loop); draw(now); };
    const start = () => {
      if (still) return void draw(performance.now());
      if (!raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    layout();
    start();
    redraw.current = () => still && draw(performance.now());
    document.fonts?.ready.then(() => redraw.current());

    const point = (e: PointerEvent) => {
      const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (wind.on) { wind.vx += (x - wind.px) * 0.35; wind.vy += (y - wind.py) * 0.35; }
      wind.px = wind.x = x;
      wind.py = wind.y = y;
      wind.on = true;
      redraw.current();
    };
    let calm = 0;
    const press = (e: PointerEvent) => {
      point(e);
      wind.burst = 1;
      clearTimeout(calm);
      if (e.pointerType !== 'mouse') calm = window.setTimeout(leave, 700);
    };
    const leave = () => { wind.on = false; redraw.current(); };
    const mouseOut = (e: PointerEvent) => e.pointerType === 'mouse' && leave();
    box.addEventListener('pointermove', point);
    box.addEventListener('pointerdown', press);
    box.addEventListener('pointerleave', mouseOut);

    const ro = new ResizeObserver(() => { layout(); redraw.current(); });
    ro.observe(box);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; seen ? start() : stop(); });
    io.observe(box);
    const vis = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', vis);
    return () => {
      stop();
      clearTimeout(calm);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
      box.removeEventListener('pointermove', point);
      box.removeEventListener('pointerdown', press);
      box.removeEventListener('pointerleave', mouseOut);
    };
  }, [still]);

  useEffect(() => void redraw.current(), [language]);

  const rise = (delay: number) => ({
    initial: still ? false : { opacity: 0, y: 18 },
    animate: ready ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 0.7, delay, ease: EASE }
  });
  const questions = [tr('Where was it grown?', 'কোথায় ফলেছে?'), tr('Is it still cold?', 'এখনও ঠান্ডা আছে?'), tr('What does the farmer get?', 'কৃষক কত পান?')];

  return (
    <section id="top" data-theme="dark" data-story className="bg-canvas text-ink">
      <div ref={host} className="relative h-[100svh] min-h-[600px] w-full touch-pan-y overflow-hidden">
        <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />

        {!still && (
          <motion.p
            aria-hidden="true"
            className="display pointer-events-none absolute left-1/2 top-[44%] w-[86vw] max-w-3xl -translate-x-1/2 -translate-y-1/2 text-balance text-center text-[clamp(1.9rem,4vw,3.4rem)] italic"
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 0 : 1 }}
            transition={{ duration: ready ? 0.35 : 0.6, delay: ready ? 0 : 0.15 }}
          >
            {tr('Everyone is asking about the same tomatoes.', 'সবাই একই টমেটোর খোঁজ করছে।')}
          </motion.p>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-[5.25rem] sm:px-8 lg:px-10">
          <h1 aria-label="AgriHub" className="display -ml-[0.03em] whitespace-nowrap text-[24.5vw] !leading-[0.9] !tracking-[-0.04em] sm:text-[20vw] lg:text-[min(17vw,34svh)]">
            {'AgriHub'.split('').map((c, i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className="inline-block"
                initial={still ? false : { opacity: 0, y: '0.22em', rotate: i % 2 ? 5 : -5 }}
                animate={ready ? { opacity: 1, y: 0, rotate: 0 } : undefined}
                transition={{ duration: 0.85, delay: i * 0.05, ease: EASE }}
              >
                {c}
              </motion.span>
            ))}
          </h1>
          <motion.p {...rise(0.35)} className="mt-3 text-[1.05rem] text-ink-2 sm:text-[1.15rem] lg:mt-3">{tr('The farm-to-buyer market for Bangladesh.', 'বাংলাদেশের খামার থেকে ক্রেতার বাজার।')}</motion.p>
          <ul className="mt-4 sm:w-[23rem] lg:mt-5">
            {questions.map((q, i) => (
              <motion.li key={i} {...rise(0.45 + i * 0.13)} className="display border-t border-ink/20 py-1.5 text-[1.3rem] !leading-snug last:border-b sm:text-[1.55rem]">
                {i === 1 ? <em className="text-mustard">{q}</em> : q}
              </motion.li>
            ))}
          </ul>
          <motion.div {...rise(0.85)} className="pointer-events-auto mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 lg:mt-6">
            <Link to="/marketplace" onClick={(e) => go(e, '/marketplace')} className="agri-btn agri-btn-accent agri-btn-lg">{tr('Open the market', 'বাজার খুলুন')}</Link>
            <a href="#field" onClick={(e) => { e.preventDefault(); document.getElementById('field')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' }); }} className="inline-flex min-h-11 items-center font-semibold underline decoration-ink/40 decoration-1 underline-offset-[6px] hover:decoration-mustard">
              {tr('See how a lot travels', 'একটি লটের যাত্রা দেখুন')}
            </a>
          </motion.div>
        </div>

        <dl aria-hidden="true" className="label absolute bottom-7 left-10 hidden gap-x-8 text-ink-3 lg:flex">
          <div className="flex gap-2"><dt>{tr('Grains', 'দানা')}</dt><dd ref={countRef} className="text-ink">0</dd></div>
          <div className="flex gap-2"><dt>{tr('Gathered', 'জড়ো')}</dt><dd ref={pctRef} className="w-[4ch] text-ink">0%</dd></div>
          <div className="flex gap-2"><dt>{tr('State', 'অবস্থা')}</dt><dd ref={stateRef} className="text-mustard">{tr('Drifting', 'ভাসছে')}</dd></div>
        </dl>
        <p className="sr-only">{tr(`On the map: hubs in Dhaka, Rajshahi, Bogura, Chattogram and Sylhet, and the truck carrying ${FACTS.kg} kg of tomatoes from Bogura to Dhaka.`, `মানচিত্রে: ঢাকা, রাজশাহী, বগুড়া, চট্টগ্রাম ও সিলেটের হাব, আর বগুড়া থেকে ঢাকার পথে ${dig(FACTS.kg)} কেজি টমেটোর ট্রাক (${name('Rafiqul Islam')})।`)}</p>
      </div>
    </section>
  );
}
