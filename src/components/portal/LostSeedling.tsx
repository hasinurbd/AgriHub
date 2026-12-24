/* A furrowed field with one seedling out of line. Moving the pointer bends the crop; the odd one leans the other way. */
import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';

const ROWS = 5, COLS = 15;
const plants = Array.from({ length: ROWS * COLS }, (_, i) => {
  const row = Math.floor(i / COLS), col = i % COLS, depth = 0.45 + (row / (ROWS - 1)) * 0.75;
  return { x: 600 + (col - (COLS - 1) / 2) * 92 * depth + (row % 2 ? 20 * depth : 0), y: 90 + row * row * 9 + row * 34, s: depth, odd: row === 3 && col === 9 };
});

export default function LostSeedling({ className = '' }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const el = svg.current!;
    const leaves = [...el.querySelectorAll<SVGGElement>('[data-p]')];
    let raf = 0, wind = 0, target = 0, seen = false;
    const t0 = performance.now();
    const step = (now: number) => {
      wind += (target - wind) * 0.05;
      leaves.forEach((g, i) => {
        const p = plants[i], sway = Math.sin((now - t0) / 900 + p.x / 130 + p.y / 60) * 3 + wind * 16;
        g.style.transform = `rotate(${p.odd ? -sway * 1.2 : sway}deg)`;
      });
      raf = seen ? requestAnimationFrame(step) : 0;
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen && !raf) raf = requestAnimationFrame(step);
    });
    io.observe(el);
    const move = (e: PointerEvent) => (target = (e.clientX / innerWidth - 0.5) * 2);
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [reduce]);

  return (
    <svg ref={svg} viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden className={className}>
      {Array.from({ length: ROWS }, (_, r) => {
        const y = 92 + r * r * 9 + r * 34;
        return <line key={r} x1="0" x2="1200" y1={y} y2={y} stroke="var(--line)" strokeWidth={1 + r * 0.5} />;
      })}
      {plants.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y + (p.odd ? 24 : 0)}) scale(${p.s})`}>
          <g data-p style={{ transformOrigin: '0px 0px' }}>
            <path d="M0 0C1-14-1-24 0-36" fill="none" stroke={p.odd ? 'var(--grain)' : 'var(--leaf)'} strokeWidth="3" strokeLinecap="round" />
            <path d="M0-18C-8-34-22-36-30-32-26-20-14-14 0-18ZM0-28C6-44 20-48 30-44 26-30 14-24 0-28Z" fill={p.odd ? 'var(--grain)' : 'var(--leaf)'} />
          </g>
        </g>
      ))}
    </svg>
  );
}
