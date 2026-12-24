/* Back to the field. The loose grain of the opening falls into rows, takes root and moves with the pointer. */
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { useWipeTo } from '../ui/wipe';
import { useStory } from './data';

type Grain = { sx: number; sy: number; x: number; z: number; late: number; ph: number; tall: number; spin: number };
const ROWS = 12;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** A fixed seed, so the field is the same field on every visit. */
function plant(perRow: number): Grain[][] {
  let n = 105;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: ROWS }, (_, j) => {
    const z = j / (ROWS - 1), count = Math.round(perRow * (1.35 - 0.7 * z));
    return Array.from({ length: count }, (_, i) => ({
      sx: rnd(), sy: rnd(), x: (i + 0.5 + (rnd() - 0.5) * 0.5) / count, z, late: rnd() * 0.35, ph: rnd() * 6.3, tall: 0.78 + rnd() * 0.44, spin: rnd() * 3.1
    }));
  });
}

export default function Finale() {
  const { tr, bn } = useStory();
  const go = useWipeTo();
  const reduce = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = section.current, cv = canvas.current, ctx = cv?.getContext('2d');
    if (!el || !cv || !ctx) return;
    const css = getComputedStyle(el);
    const ink = { leaf: css.getPropertyValue('--leaf').trim(), grain: css.getPropertyValue('--grain').trim() };
    let W = 0, H = 0, base = 0, rows: Grain[][] = [], raf = 0, seen = false;
    const wind = { x: -999, y: 0, on: 0, to: 0, v: 0, last: -999 };

    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      base = last.current ? last.current.offsetTop + last.current.offsetHeight + 26 : 0;
      rows = plant(W < 640 ? 26 : 50);
    };

    const draw = (ms: number) => {
      const t = ms / 1000;
      const box = el.getBoundingClientRect();
      const p = reduce ? 1 : Math.min(1, Math.max(0, (window.innerHeight * 0.85 - box.top) / (window.innerHeight * 1.15)));
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      // the field starts below the words, whatever the language or screen
      const horizon = Math.min(H * 0.84, Math.max(H * 0.66, base));
      wind.on += (wind.to - wind.on) * 0.06;
      wind.v *= 0.94;
      for (const row of rows) {
        const z = row[0].z, near = Math.pow(z, 1.7);
        const y0 = horizon + (H * 1.02 - horizon) * near;
        const tall = (H < 700 ? 0.85 : 1) * (12 + 88 * near), ear = 1.5 + 3.6 * near, wide = 1.06 + 0.5 * near;
        const stems = new Path2D(), ears = new Path2D(), loose = new Path2D();
        for (const g of row) {
          const tx = W / 2 + (g.x - 0.5) * W * wide, ty = y0;
          const e = smooth((p - g.late * 0.6) / 0.55), up = smooth((p - 0.52 - g.late * 0.5) / 0.3);
          const x = g.sx * W + (tx - g.sx * W) * e + Math.sin(t * 0.5 + g.ph) * 9 * (1 - e);
          const y = g.sy * H * 0.95 + (ty - g.sy * H * 0.95) * e * e + Math.cos(t * 0.4 + g.ph) * 9 * (1 - e);
          if (up <= 0.01) {
            loose.moveTo(x + 3, y);
            loose.ellipse(x, y, 1.4 + ear * 0.5, 0.9 + ear * 0.25, g.spin + (1 - e) * t * 0.4, 0, 6.3);
            continue;
          }
          const h = tall * g.tall * up;
          const d = (x - wind.x) / (110 + 90 * near), push = Math.exp(-d * d) * wind.on * (d >= 0 ? 1 : -1);
          const gust = Math.exp(-d * d * 0.5) * wind.v;
          const sway = h * (Math.sin(t * 1.15 + x * 0.011 + z * 3) * 0.1 + Math.sin(t * 2.3 + g.ph) * 0.03 + push * 0.42 + gust * 0.5 + 0.1);
          const ex = x + sway, ey = y - h + Math.abs(sway) * 0.35;
          stems.moveTo(x, y);
          stems.quadraticCurveTo(x + sway * 0.15, y - h * 0.6, ex, ey);
          if (near > 0.06) {
            stems.moveTo(x, y - h * 0.18);
            stems.quadraticCurveTo(x + h * 0.12 + sway * 0.2, y - h * 0.5, x + h * 0.3 + sway * 0.35, y - h * 0.42);
          }
          // the ear: grains hanging along the last of the stem
          const lean = Math.atan2(h, sway * 2.2 + h * 0.2);
          for (let k = 0; k < 5; k++) {
            const f = k * ear * 1.05, side = k % 2 ? 1 : -1;
            const gx = ex + f * 0.55 + side * ear * 0.42, gy = ey + f * 0.75;
            ears.moveTo(gx + ear, gy);
            ears.ellipse(gx, gy, ear, ear * 0.46, 1.1 + side * 0.3 - lean * 0.12, 0, 6.3);
          }
        }
        ctx.globalAlpha = 0.28 + 0.62 * near;
        ctx.strokeStyle = ink.leaf;
        ctx.lineWidth = 0.7 + 1.5 * near;
        ctx.stroke(stems);
        ctx.fillStyle = ink.grain;
        ctx.globalAlpha = 0.4 + 0.6 * near;
        ctx.fill(ears);
        ctx.globalAlpha = 0.75;
        ctx.fill(loose);
      }
      ctx.globalAlpha = 1;
    };
    const loop = (ms: number) => {
      draw(ms);
      raf = seen && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => { if (!raf && seen && !document.hidden && !reduce) raf = requestAnimationFrame(loop); };

    const resize = new ResizeObserver(() => { size(); draw(performance.now()); });
    resize.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); });
    io.observe(cv);
    const over = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left;
      if (wind.last > -900) wind.v = Math.max(-1, Math.min(1, wind.v + (x - wind.last) / 420));
      wind.x = wind.last = x;
      wind.to = 1;
    };
    const out = () => { wind.to = 0; wind.last = -999; };
    el.addEventListener('pointermove', over);
    el.addEventListener('pointerleave', out);
    document.addEventListener('visibilitychange', wake);
    document.fonts?.ready.then(() => { if (cv.isConnected) size(); });
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      io.disconnect();
      el.removeEventListener('pointermove', over);
      el.removeEventListener('pointerleave', out);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [reduce, bn]);

  return (
    <section id="start" data-theme="dark" data-story ref={section} className="relative h-[150svh] bg-canvas text-ink motion-reduce:h-svh">
      <div className="sticky top-0 h-svh min-h-[36rem] overflow-hidden">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
        <div className="relative mx-auto flex h-full max-w-[1376px] flex-col px-5 pt-[14svh] md:px-8 lg:px-12 md:pt-[15svh]">
          <h2 className="display max-w-[15ch] text-balance text-[clamp(2.4rem,min(8vw,12.5svh),7.4rem)]">
            {bn ? <>প্রতিটি লট আসে কোনো একটি মাঠ থেকে। <em className="text-grain">এবার দেখুন, কোনটি।</em></> : <>Every lot leaves a field. <em className="text-grain">Now you can see which one.</em></>}
          </h2>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link to="/marketplace" onClick={(e) => go(e, '/marketplace')} className="agri-btn agri-btn-lg agri-btn-accent max-sm:w-full">{tr('Open the market', 'বাজার খুলুন')}</Link>
            <Link to="/register" onClick={(e) => go(e, '/register')} className="agri-btn agri-btn-lg agri-btn-secondary not-hover:bg-canvas max-sm:w-full">{tr('Join as a farmer or buyer', 'কৃষক বা ক্রেতা হিসেবে যোগ দিন')}</Link>
          </div>
          <p ref={last} className="mt-5 text-sm text-ink-3">{tr('The lots, people and prices in this story are sample data.', 'এই গল্পের লট, মানুষ ও দাম নমুনা তথ্য।')}</p>
        </div>
      </div>
    </section>
  );
}
