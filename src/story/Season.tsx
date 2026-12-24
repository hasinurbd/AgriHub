/* The year as a wheel. Twelve months, the Bangla months half a step behind them, and seventeen
   harvests drawn as arcs. Whatever is under the needle is in season. */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { INITIAL_PRODUCTS } from '../mockData';
import { CROPS, CropArt, inSeason, type Crop } from './b-crops';
import { useStory } from './data';

const MONTHS: [string, string][] = [['January', 'জানুয়ারি'], ['February', 'ফেব্রুয়ারি'], ['March', 'মার্চ'], ['April', 'এপ্রিল'], ['May', 'মে'], ['June', 'জুন'], ['July', 'জুলাই'], ['August', 'আগস্ট'], ['September', 'সেপ্টেম্বর'], ['October', 'অক্টোবর'], ['November', 'নভেম্বর'], ['December', 'ডিসেম্বর']];
/** The Bangla month that begins about the middle of each month above. */
const BANGLA: [string, string][] = [['Magh', 'মাঘ'], ['Falgun', 'ফাল্গুন'], ['Choitro', 'চৈত্র'], ['Boishakh', 'বৈশাখ'], ['Joishtho', 'জ্যৈষ্ঠ'], ['Asharh', 'আষাঢ়'], ['Srabon', 'শ্রাবণ'], ['Bhadro', 'ভাদ্র'], ['Ashwin', 'আশ্বিন'], ['Kartik', 'কার্তিক'], ['Ogrohayon', 'অগ্রহায়ণ'], ['Poush', 'পৌষ']];
type SeasonId = 'winter' | 'spring' | 'summer' | 'monsoon' | 'autumn' | 'late';
const SEASON_OF: SeasonId[] = ['winter', 'spring', 'spring', 'summer', 'summer', 'monsoon', 'monsoon', 'autumn', 'autumn', 'late', 'late', 'winter'];
const SEASON_NAME: Record<SeasonId, [string, string]> = { winter: ['Winter', 'শীত'], spring: ['Spring', 'বসন্ত'], summer: ['Summer', 'গ্রীষ্ম'], monsoon: ['Monsoon', 'বর্ষা'], autumn: ['Autumn', 'শরৎ'], late: ['Late autumn', 'হেমন্ত'] };

const laneR = (l: number) => 272 - l * 31;
const BAND = 27;
const rad = (d: number) => (d * Math.PI) / 180;
const pt = (r: number, deg: number) => `${(r * Math.sin(rad(deg))).toFixed(2)} ${(-r * Math.cos(rad(deg))).toFixed(2)}`;
const arc = (r: number, a: number, b: number) => `M${pt(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(r, b)}`;
const mod = (n: number, k: number) => ((n % k) + k) % k;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** Degrees where a crop's band starts and ends. */
const span = (c: Crop): [number, number] => [c.from * 30 - 14, c.to * 30 + 14];
/** Paper on the deep bands, night ink on mustard. */
const TEXT: Record<string, string> = { 'stroke-mustard': 'fill-night', 'stroke-leaf': 'fill-surface', 'stroke-chili': 'fill-surface', 'stroke-grain': 'fill-surface' };

const now = new Date();
const THIS_MONTH = now.getMonth();
const TODAY = THIS_MONTH * 30 - 15 + ((now.getDate() - 0.5) / new Date(now.getFullYear(), THIS_MONTH + 1, 0).getDate()) * 30;

const lotsFor = (c: Crop) => (c.q ? INITIAL_PRODUCTS.filter((p) => p.title.toLowerCase().includes(c.q!.toLowerCase())).length : 0);

export default function Season() {
  const { tr, bn } = useStory();
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const near = useInView(box, { margin: '20% 0px' });
  const wheel = useRef<SVGGElement>(null);
  const beads = useRef<(SVGGElement | null)[]>([]);
  const rings = useRef<(SVGTextPathElement | null)[]>([]);
  const [month, setMonth] = useState(THIS_MONTH);
  const [spun, setSpun] = useState(false);
  const lang = bn ? 1 : 0;

  /* Animated by hand: the wheel's angle, and for each crop where its bead sits and how far its name pushes it aside. */
  const s = useRef({ angle: -THIS_MONTH * 30 + (reduce ? 0 : 75), target: -THIS_MONTH * 30, held: false, raf: 0, at: CROPS.map(() => NaN), side: CROPS.map(() => 0), half: CROPS.map(() => 30) });

  const goals = useCallback((m: number) => CROPS.map((c, i) => {
    const mid = ((c.from + c.to) / 2) * 30;
    if (!inSeason(c, m)) return { at: mid, side: 0 };
    const r = laneR(c.lane), [a, b] = span(c);
    const reach = ((s.current.half[i] + 25) / r) * (180 / Math.PI);
    const here = (m >= c.from ? m : m + 12) * 30;
    return { at: b - a < reach * 2 ? mid : clamp(here, a + reach, b - reach), side: ((s.current.half[i] + 8) / r) * (180 / Math.PI) };
  }), []);

  const paint = useCallback(() => {
    const v = s.current;
    wheel.current?.setAttribute('transform', `rotate(${v.angle.toFixed(2)})`);
    CROPS.forEach((c, i) => {
      const g = beads.current[i];
      if (!g) return;
      const at = v.at[i], bead = at - v.side[i];
      g.setAttribute('transform', `rotate(${at.toFixed(2)})`);
      const dot = g.lastElementChild!;
      dot.setAttribute('transform', `rotate(${(-v.side[i]).toFixed(2)}) translate(0 ${-laneR(c.lane)}) rotate(${(-(bead + v.angle)).toFixed(2)})`);
    });
  }, []);

  const run = useCallback(() => {
    const v = s.current;
    if (v.raf) return;
    let last = performance.now();
    const tick = (t: number) => {
      const k = Math.min(3, (t - last) / 16.7);
      last = t;
      const ease = (r: number) => (reduce ? 1 : 1 - Math.pow(1 - r, k));
      let moving = v.held;
      if (!v.held) {
        const d = v.target - v.angle;
        v.angle += d * ease(0.13);
        if (Math.abs(d) > 0.03) moving = true; else v.angle = v.target;
      }
      const m = mod(Math.round(-v.angle / 30), 12);
      goals(m).forEach((g, i) => {
        if (Number.isNaN(v.at[i])) { v.at[i] = g.at; v.side[i] = g.side; }
        const a = g.at - v.at[i], b = g.side - v.side[i];
        v.at[i] += a * ease(0.16);
        v.side[i] += b * ease(0.16);
        if (Math.abs(a) + Math.abs(b) > 0.05) moving = true;
      });
      setMonth(m);
      paint();
      v.raf = moving ? requestAnimationFrame(tick) : 0;
    };
    v.raf = requestAnimationFrame(tick);
  }, [goals, paint, reduce]);

  /* The names' widths decide where the beads rest; measure again when the language or the font changes. */
  useEffect(() => {
    let live = true;
    const measure = () => {
      if (!live) return;
      rings.current.forEach((t, i) => { if (t) s.current.half[i] = t.getComputedTextLength() / 2; });
      run();
    };
    measure();
    document.fonts?.ready.then(measure);
    return () => { live = false; };
  }, [lang, run]);
  useEffect(() => () => { cancelAnimationFrame(s.current.raf); s.current.raf = 0; }, []);
  /* The opening quarter turn waits until the wheel is seen. */
  useEffect(() => { if (near) run(); }, [near, run]);

  const turnTo = useCallback((m: number) => {
    const v = s.current;
    const base = -m * 30;
    v.target = base + Math.round((v.target - base) / 360) * 360;
    setSpun(true);
    run();
  }, [run]);
  const turnBy = useCallback((n: number) => {
    s.current.target = Math.round(s.current.target / 30) * 30 - n * 30;
    setSpun(true);
    run();
  }, [run]);

  /* Dragging: the wheel follows the pointer's bearing, then coasts to the nearest month. */
  const grab = useRef({ id: -1, last: 0, t: 0, speed: 0, moved: 0 });
  const bearing = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { deg: (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.width / 2 - e.clientY) * 180) / Math.PI, r: (Math.hypot(e.clientX - r.left - r.width / 2, r.top + r.width / 2 - e.clientY) / r.width) * 800 };
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button) return;
    grab.current = { id: e.pointerId, last: bearing(e).deg, t: performance.now(), speed: 0, moved: 0 };
    s.current.held = true;
    run();
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const g = grab.current;
    if (g.id !== e.pointerId) return;
    const deg = bearing(e).deg, t = performance.now();
    const d = mod(deg - g.last + 180, 360) - 180;
    g.moved += Math.abs(d);
    if (g.moved > 1.5 && !e.currentTarget.hasPointerCapture(e.pointerId)) { e.currentTarget.setPointerCapture(e.pointerId); setSpun(true); }
    s.current.angle += d;
    g.speed = g.speed * 0.6 + (d / Math.max(1, t - g.t)) * 0.4;
    g.last = deg;
    g.t = t;
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    const g = grab.current;
    if (g.id !== e.pointerId) return;
    g.id = -1;
    const v = s.current;
    v.held = false;
    if (g.moved < 1.5 && e.type === 'pointerup') {
      /* A tap: on the rim it brings that month up, on a band that harvest. */
      v.target = Math.round(v.angle / 30) * 30;
      const { deg, r } = bearing(e);
      const m = mod(Math.round((deg - v.angle) / 30), 12);
      const lane = Math.round((272 - r) / 31);
      const crop = r > 292 ? undefined : CROPS.find((c) => c.lane === lane && inSeason(c, m));
      if (r > 292 || crop) turnTo(m);
      return run();
    }
    const coast = performance.now() - g.t < 80 ? clamp(g.speed * 190, -150, 150) : 0;
    v.target = Math.round((v.angle + coast) / 30) * 30;
    run();
  };
  const keys = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 3, PageDown: -3 }[e.key];
    if (by) turnBy(by);
    else if (e.key === 'Home') turnTo(0);
    else if (e.key === 'End') turnTo(11);
    else return;
    e.preventDefault();
  };

  const crops = useMemo(() => CROPS.filter((c) => inSeason(c, month)), [month]);
  const season = SEASON_OF[month];
  const pair = [BANGLA[mod(month - 1, 12)], BANGLA[month]];
  const windowOf = (c: Crop) => {
    const a = MONTHS[c.from % 12][lang], b = MONTHS[c.to % 12][lang];
    return tr(`${a} to ${b}`, `${a} থেকে ${b}`);
  };

  return (
    <section id="season" data-theme="light" data-story className="furrows overflow-hidden bg-canvas px-5 py-24 text-ink md:px-8 lg:px-12 md:py-32">
      <div className="mx-auto grid max-w-[1280px] gap-x-14 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)] lg:items-center">
        <div className="lg:col-start-2 lg:self-end">
          <h2 className="display text-balance text-[clamp(2.7rem,5vw,4.7rem)]">
            {bn ? <>মাঠ এখন <em className="text-grain">কী দিচ্ছে?</em></> : <>What is the field giving <em className="text-grain">this month?</em></>}
          </h2>
          <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-ink-2">{tr('Spin the year. Whatever stops under the needle is being harvested.', 'বছরটা ঘোরান। কাঁটার নিচে যা থামে, তখন সেই ফসল ওঠে।')}</p>
        </div>

        <div ref={box} className="relative -mx-5 mt-8 h-[27rem] overflow-hidden [mask-image:linear-gradient(black_86%,transparent)] md:mx-0 md:[mask-image:none] md:h-auto md:overflow-visible lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mt-0">
          <svg
            viewBox="-400 -400 800 800"
            role="slider"
            tabIndex={0}
            aria-label={tr('Month wheel', 'মাসের চাকা')}
            aria-valuemin={1}
            aria-valuemax={12}
            aria-valuenow={month + 1}
            aria-valuetext={`${MONTHS[month][lang]}, ${crops.map((c) => (bn ? c.bn : c.en)).join(', ')}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onKeyDown={keys}
            className="absolute left-1/2 top-0 aspect-square w-[38rem] -translate-x-1/2 cursor-grab touch-pan-y select-none rounded-full outline-offset-4 active:cursor-grabbing md:static md:mx-auto md:w-full md:max-w-[min(100%,calc(100svh-5.5rem))] md:translate-x-0"
          >
            <circle r={396} className="fill-surface stroke-ink" strokeWidth={1.5} />
            <circle r={318} className="fill-canvas stroke-line" />
            <g ref={wheel}>
              {/* the rim: months, days, Bangla months */}
              {Array.from({ length: 72 }, (_, i) => (
                <path key={i} d={`M0 -396V${i % 6 === 3 ? -318 : -388}`} transform={`rotate(${i * 5})`} className={i % 6 === 3 ? 'stroke-line' : 'stroke-ink-3'} strokeWidth={1} />
              ))}
              {MONTHS.map((m, i) => (
                <g key={i} transform={`rotate(${i * 30})`}>
                  <path id={`rim-${i}`} d={arc(bn ? 344 : 350, -14, 14)} fill="none" />
                  <text className={`display transition-colors duration-200 ${i === month ? 'fill-ink' : 'fill-ink-3'}`} style={{ fontSize: i === month ? 33 : 24, transition: 'font-size .25s' }} textAnchor="middle">
                    <textPath href={`#rim-${i}`} startOffset="50%">{i === month || bn ? m[lang] : m[0].slice(0, 3)}</textPath>
                  </text>
                </g>
              ))}
              {BANGLA.map((m, i) => (
                <g key={i} transform={`rotate(${i * 30 + 15})`}>
                  <path id={`bangla-${i}`} d={arc(296, -14, 14)} fill="none" />
                  <text className={`font-sans font-semibold ${m === pair[0] || m === pair[1] ? 'fill-grain' : 'fill-ink-3'}`} fontSize={14.5} textAnchor="middle">
                    <textPath href={`#bangla-${i}`} startOffset="50%">{m[1]}</textPath>
                  </text>
                </g>
              ))}
              <circle r={4.5} cy={-388} transform={`rotate(${TODAY})`} className="fill-chili" />
              {/* the harvests */}
              {CROPS.map((c) => {
                const on = inSeason(c, month), r = laneR(c.lane), cap = (BAND / 2 / r) * (180 / Math.PI), [a, b] = span(c);
                return (
                  <g key={c.id} fill="none" strokeLinecap="round">
                    <path d={arc(r, a + cap, b - cap)} strokeWidth={BAND} className="stroke-line" opacity={0.5} />
                    <path d={arc(r, a + cap, b - cap)} strokeWidth={BAND} className={`${c.tone} transition-opacity duration-300`} opacity={on ? 1 : 0} />
                  </g>
                );
              })}
              {CROPS.map((c, i) => {
                const on = inSeason(c, month), r = laneR(c.lane);
                return (
                  <g key={c.id} ref={(el) => { beads.current[i] = el; }}>
                    <path id={`lane-${c.id}`} d={arc(r - 4.8, -89, 89)} fill="none" />
                    <text textAnchor="middle" fontSize={bn ? 15.5 : 15} className={`font-sans font-semibold transition-opacity duration-200 ${TEXT[c.tone]}`} opacity={on ? 1 : 0}>
                      <textPath ref={(el) => { rings.current[i] = el; }} href={`#lane-${c.id}`} startOffset={`${50 + (14 / (Math.PI * r)) * 100}%`}>{bn ? c.bn : c.en}</textPath>
                    </text>
                    <g>
                      <circle r={16.5} className={`fill-surface transition-colors duration-300 ${on ? c.tone : 'stroke-line'}`} strokeWidth={2} />
                      <g transform="translate(-12.5 -12.5) scale(.52)" className="transition-opacity duration-300" opacity={on ? 1 : 0.42}><CropArt id={c.id} /></g>
                    </g>
                  </g>
                );
              })}
            </g>
            <Scene season={season} label={SEASON_NAME[season][lang]} />
            {/* the needle */}
            <path d="M0 -318V-291" className="stroke-ink" strokeWidth={2} />
            <path d="M-11 -404h22L0 -385Z" className="fill-mustard stroke-ink" strokeWidth={1.5} strokeLinejoin="round" />
          </svg>
          {!spun && !reduce && near && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-ink px-3 py-1.5 text-sm font-semibold text-canvas md:-bottom-6">
              {tr('Drag to spin', 'টেনে ঘোরান')}
            </motion.p>
          )}
        </div>

        <div className="mt-5 lg:col-start-2 lg:mt-7 lg:self-start">
          <div className="flex items-center gap-1 border-b border-ink/40 pb-2">
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="display text-[2.1rem] leading-tight">{MONTHS[month][lang]}</p>
              <p className="text-[15px] text-ink-2">{bn ? `${pair[0][1]} ও ${pair[1][1]}` : <>{pair[0][0]} and {pair[1][0]} <span lang="bn" className="text-ink-3">{pair[0][1]}, {pair[1][1]}</span></>}</p>
            </div>
            {month !== THIS_MONTH && <button type="button" onClick={() => turnTo(THIS_MONTH)} className="agri-btn agri-btn-ghost !px-3">{tr('This month', 'এই মাস')}</button>}
            <button type="button" onClick={() => turnBy(-1)} aria-label={tr('Previous month', 'আগের মাস')} className="grid size-11 place-items-center border border-ink/30 hover:bg-ink hover:text-canvas"><ChevronLeft className="size-5" strokeWidth={1.75} /></button>
            <button type="button" onClick={() => turnBy(1)} aria-label={tr('Next month', 'পরের মাস')} className="grid size-11 place-items-center border border-ink/30 hover:bg-ink hover:text-canvas"><ChevronRight className="size-5" strokeWidth={1.75} /></button>
          </div>
          <ul className="min-h-[24.5rem]">
              {crops.map((c) => (
                <motion.li key={c.id} layout={!reduce} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }} className="flex min-h-[4.05rem] items-center gap-3.5 border-b border-line py-2">
                  <svg viewBox="0 0 48 48" className="size-11 shrink-0" aria-hidden="true"><CropArt id={c.id} /></svg>
                  <div className="min-w-0 flex-1">
                    <p className="display text-[1.45rem] leading-tight">{bn ? c.bn : c.en}{!bn && <span lang="bn" className="ml-2 font-sans text-[15px] tracking-normal text-ink-3">{c.bn}</span>}</p>
                    <p className="text-sm leading-snug text-ink-2">{c.place[lang]}<span className="text-ink-3">, {windowOf(c)}</span></p>
                  </div>
                  {lotsFor(c) > 0 && (
                    <Link to={`/marketplace?q=${encodeURIComponent(c.q!)}`} className="inline-flex min-h-11 shrink-0 items-center text-[15px] font-semibold text-leaf underline decoration-1 underline-offset-4 hover:text-ink">{tr('See lots', 'লট দেখুন')}<span className="sr-only">: {bn ? c.bn : c.en}</span></Link>
                  )}
                </motion.li>
              ))}
          </ul>
          <p className="mt-3 text-sm text-ink-3">{tr('Harvest windows are approximate and shift with the variety and the weather.', 'ফসল তোলার সময় আনুমানিক; জাত ও আবহাওয়ায় বদলায়।')}</p>
        </div>
      </div>
    </section>
  );
}

/** The middle of the wheel: the same field in six weathers. */
function Scene({ season, label }: { season: SeasonId; label: string }) {
  const show = (id: SeasonId, art: ReactNode) => <g key={id} opacity={season === id ? 1 : 0} className="transition-opacity duration-500">{art}</g>;
  const rows = [-60, -36, -12, 12, 36, 60];
  return (
    <g pointerEvents="none">
      <clipPath id="season-disc"><circle r={94} /></clipPath>
      <circle r={98} className="fill-surface stroke-ink" strokeWidth={1.5} />
      <g clipPath="url(#season-disc)">
        {show('summer', <><circle cy={0} r={100} className="fill-grain-soft" /><circle cx={26} cy={-40} r={24} className="fill-mustard" />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M0 -30V-37" transform={`translate(26 -40) rotate(${i * 30})`} className="stroke-mustard" strokeWidth={3} strokeLinecap="round" />)}</>)}
        {show('monsoon', <><circle r={100} className="fill-river-soft" /><path d="M-62 -34c-2-14 14-20 22-12 4-16 30-18 34 0 10-8 26 0 22 12Z" className="fill-river" /><path d="M-26 -58c2-12 20-14 26-4 8-8 24-2 24 10 14-4 24 12 12 20H-14Z" className="fill-river" opacity={0.55} />{Array.from({ length: 14 }, (_, i) => <path key={i} d="M0 0l-5 13" transform={`translate(${-54 + (i % 7) * 18} ${-24 + Math.floor(i / 7) * 20 + (i % 2) * 6})`} className="stroke-river" strokeWidth={2} strokeLinecap="round" />)}</>)}
        {show('autumn', <><circle r={100} className="fill-river-soft" /><path d="M-70 -46c0-10 14-14 20-6 4-12 24-10 24 4 8-2 12 8 4 12h-42c-6 0-8-6-6-10ZM16 -62c2-8 14-10 18-2 6-6 18 0 16 8 8 0 10 10 2 12H18c-10 0-10-16-2-18Z" className="fill-surface" />{[-66, -52, -40, 44, 56, 70].map((x, i) => <g key={x} transform={`translate(${x} 18)`}><path d={`M0 20Q${i % 2 ? 6 : -4} -10 ${i % 2 ? 9 : -6} -30`} fill="none" className="stroke-leaf" strokeWidth={1.6} /><path d={`M${i % 2 ? 3 : -2} -6Q${i % 2 ? 14 : -14} -24 ${i % 2 ? 12 : -8} -42Q${i % 2 ? 0 : 4} -24 ${i % 2 ? 3 : -2} -6Z`} className="fill-surface stroke-line" strokeWidth={0.8} /></g>)}</>)}
        {show('late', <><circle r={100} className="fill-grain-soft" /><circle cx={-24} cy={-28} r={20} className="fill-grain" opacity={0.55} />{Array.from({ length: 17 }, (_, i) => { const x = -72 + i * 9; return <g key={i} transform={`translate(${x} ${20 - (i % 3) * 3})`}><path d="M0 22C0 6 2 -8 9 -14" fill="none" className="stroke-grain" strokeWidth={1.5} /><path d="M5 -10q5 -8 10 0q-2 8 -4 9q-3 -4 -6 -9Z" className="fill-mustard" /></g>; })}</>)}
        {show('winter', <><circle r={100} className="fill-sunken" /><circle cx={18} cy={-38} r={17} className="fill-grain-soft stroke-mustard" strokeWidth={1.5} />{[-22, -10, 2, 14].map((y, i) => <path key={y} d={`M${-80 + i * 14} ${y}h${70 + i * 10}M${10 + i * 12} ${y}h60`} className="stroke-surface" strokeWidth={6} strokeLinecap="round" />)}</>)}
        {show('spring', <><circle r={100} className="fill-leaf-soft" /><path d="M-90 -58Q-30 -64 20 -34M-34 -58Q-26 -40 -30 -26M-6 -48Q12 -56 26 -62" fill="none" className="stroke-grain" strokeWidth={4} strokeLinecap="round" />{[[-52, -56], [-30, -26], [-4, -46], [22, -34], [28, -62], [-72, -40]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${i * 40})`}>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cy={-7} rx={4.5} ry={8} transform={`rotate(${r})`} className="fill-chili" />)}<circle r={3} className="fill-mustard" /></g>)}</>)}
        <path d="M-100 34Q0 22 100 34V100H-100Z" className="fill-leaf" />
        {rows.map((x) => <path key={x} d={`M${x * 0.5} 30Q${x} 60 ${x * 1.9} 100`} fill="none" className="stroke-surface" strokeWidth={1} opacity={0.35} />)}
      </g>
      <text y={64} textAnchor="middle" className="display fill-surface" fontSize={27}>{label}</text>
    </g>
  );
}
