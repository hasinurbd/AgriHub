import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import { useMedia } from '../ui/hooks';
import { EASE, useRange } from './bits';
import { AT_BRIDGE, AT_HUB, FACTS, SHIPMENT, useStory } from './data';

/* The tomato truck, if it were held at the bridge. One small model draws the trace, picks the
   state word, times the events and counts the hours, so everything answers to the same slider. */

const clockOf = (s: string) => { const [h, m] = s.split(':').map(Number); return h + m / 60; };
const degrees = (s: string) => Number(s.match(/([\d.]+)°C/)![1]);
const LEAVES = clockOf(AT_HUB.time), BRIDGE = clockOf(AT_BRIDGE.time), CLOSE = 20;
const T0 = degrees(AT_HUB.note), T1 = degrees(AT_BRIDGE.note), TARGET = FACTS.target;
const WARM = 2; // °C an hour while standing
const COOL = 4; // °C an hour once in a cold room
const MAX_HOLD = 5;

function model(hold: number) {
  const peak = T1 + WARM * hold;
  const free = BRIDGE + hold;
  const over = Math.max(0, peak - TARGET);
  const warming = over / WARM, cooling = over / COOL;
  const back = free + cooling;
  const at = (t: number) =>
    t <= BRIDGE ? T0 + ((T1 - T0) * (t - LEAVES)) / (BRIDGE - LEAVES) : t <= free ? T1 + WARM * (t - BRIDGE) : Math.max(Math.min(peak, TARGET), peak - COOL * (t - free));
  return { peak, free, back, warming, cooling, above: warming + cooling, at };
}

type State = 'ok' | 'warm' | 'risk' | 'back';
const STATES: State[] = ['ok', 'warm', 'risk', 'back'];
const judge = (deg: number): State => (deg <= TARGET + 1 ? 'ok' : deg <= TARGET + 3.5 ? 'warm' : 'risk');
const WORD_TONE: Record<State, string> = { ok: 'text-leaf', warm: 'text-grain', risk: 'text-chili', back: 'text-leaf' };

export default function Cold() {
  const { tr, bn, num, temp, dig, name, kg } = useStory();
  const still = !!useReducedMotion();
  const phone = useMedia('(max-width: 1023px)');
  const ref = useRef<HTMLElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const head = useRef<SVGGElement>(null);
  const shade = useRef<SVGRectElement>(null);
  const reading = useRef<HTMLSpanElement>(null);
  const hour = useRef<HTMLSpanElement>(null);
  const uid = useId().replace(/:/g, '');
  const [hold, setHold] = useState(2.6);
  const [now, setNow] = useState<State>(still ? 'back' : 'ok');
  const [seen, setSeen] = useState(0);
  const [dark, setDark] = useState(still);
  const [peek, setPeek] = useState(false);
  const [box, setBox] = useState({ w: 900, h: 220 });
  const m = useMemo(() => model(hold), [hold]);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const straw = useRange(p, [0, 0.2, 0.44, 1], [0, 0, 1, 1]);
  const night = useRange(p, [0, 0.46, 0.54, 1], [0, 0, 1, 1]);

  const span = (h: number) => {
    const min = Math.round(h * 60);
    return min < 60 ? tr(`${min} min`, `${num(min)} মিনিট`) : min % 60 ? tr(`${Math.floor(min / 60)} h ${min % 60} min`, `${num(Math.floor(min / 60))} ঘণ্টা ${num(min % 60)} মিনিট`) : tr(`${min / 60} h`, `${num(min / 60)} ঘণ্টা`);
  };
  const time = useCallback((t: number) => { const min = Math.round(t * 60); return dig(`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`); }, [dig]);

  const held = { at: BRIDGE, tone: 'bg-river', title: tr('Held at the bridge', 'সেতুতে আটকে'), text: tr(`${AT_BRIDGE.location.replace(' checkpoint', '')}, ${temp(T1)} inside`, `যমুনা সেতু, ভেতরে ${temp(T1)}`) };
  const calm = m.peak <= TARGET + 1; // a short wait never leaves the band, so nobody is called
  const events = hold < 0.05 ? [
    { at: BRIDGE, tone: 'bg-leaf', title: tr('Crossed the bridge', 'সেতু পার হয়েছে'), text: tr(`No wait, ${temp(T1)} inside`, `অপেক্ষা নেই, ভেতরে ${temp(T1)}`) }
  ] : calm ? [
    held,
    { at: m.free, tone: 'bg-leaf', title: tr('Back on the road', 'আবার পথে'), text: tr(`${temp(m.peak)}, still inside the band`, `${temp(m.peak)}, এখনও সীমার মধ্যে`) }
  ] : [
    held,
    { at: BRIDGE + hold * 0.35, tone: 'bg-mustard', title: tr('Door opened', 'দরজা খোলা হয়েছে'), text: tr('The driver checks the crates', 'চালক ক্রেটগুলো দেখছেন') },
    { at: m.free, tone: m.peak > TARGET + 3.5 ? 'bg-chili' : 'bg-mustard', title: tr(`Reading ${temp(m.peak)}`, `তাপমাত্রা ${temp(m.peak)}`), text: tr(`${temp(m.peak - TARGET)} above the tomato's target`, `টমেটোর লক্ষ্যের চেয়ে ${temp(m.peak - TARGET)} বেশি`) },
    { at: m.free + 0.05, tone: 'bg-river', title: tr('Driver called', 'চালককে ফোন'), text: tr(`${FACTS.driver} is sent to the nearest cold room`, `${name(FACTS.driver)}কে কাছের হিমঘরে পাঠানো হলো`) },
    { at: Math.max(m.back, m.free + 0.1), tone: 'bg-leaf', title: tr('Moved to the hub', 'হাবে নেওয়া হয়েছে'), text: tr(`Back at ${temp(TARGET, 0)}. The buyer sees the whole trace`, `আবার ${temp(TARGET, 0)}। ক্রেতা পুরো রেখাটি দেখতে পান`) }
  ];

  /* ---------- drawing ---------- */
  useEffect(() => {
    const el = chart.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const LOW = 8, HIGH = 22, padB = 26;
  const X = (t: number) => ((t - LEAVES) / (CLOSE - LEAVES)) * box.w;
  const Y = (deg: number) => 8 + (1 - (deg - LOW) / (HIGH - LOW)) * (box.h - padB - 8);
  const trace = `M${X(LEAVES)},${Y(T0)}L${X(BRIDGE)},${Y(T1)}L${X(m.free)},${Y(m.peak)}L${X(m.back)},${Y(Math.min(m.peak, TARGET))}L${X(CLOSE)},${Y(Math.min(m.peak, TARGET))}`;
  const cross = BRIDGE + (TARGET - T1) / WARM;
  const excess = m.peak > TARGET ? `M${X(cross)},${Y(TARGET)}L${X(m.free)},${Y(m.peak)}L${X(m.back)},${Y(TARGET)}Z` : '';

  /** Scroll position to clock time. The long middle belongs to the hold. */
  const clockAt = (v: number) => {
    const from = [0, 0.1, 0.18, 0.6, 0.64, 0.76, 0.86], to = [LEAVES, 11, BRIDGE, m.free, m.free + 0.06, Math.max(m.back, m.free + 0.12), CLOSE];
    if (v >= 0.86) return CLOSE;
    let i = 1;
    while (v > from[i]) i++;
    return to[i - 1] + ((to[i] - to[i - 1]) * (v - from[i - 1])) / (from[i] - from[i - 1]);
  };

  const paint = (v: number) => {
    const t = still ? CLOSE : clockAt(v), deg = m.at(t);
    head.current?.setAttribute('transform', `translate(${X(t)} ${Y(deg)})`);
    shade.current?.setAttribute('width', String(Math.max(0, X(t) + 1)));
    if (reading.current) reading.current.textContent = temp(deg);
    if (hour.current) hour.current.textContent = time(t);
    const s = judge(deg);
    const worst = judge(m.peak);
    setNow(t <= m.free ? s : s === 'ok' ? (worst === 'ok' ? 'ok' : 'back') : worst);
    setSeen(events.filter((e) => t >= e.at - 0.001).length);
    setDark(still || v > 0.5);
  };
  useMotionValueEvent(p, 'change', paint);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => paint(p.get()), [m, box, temp, time]);

  // while the slider moves, the word, reading and hour show the worst the wait would do
  useEffect(() => {
    if (!peek) { paint(p.get()); return; }
    if (reading.current) reading.current.textContent = temp(m.peak);
    if (hour.current) hour.current.textContent = time(m.free);
    const t = setTimeout(() => setPeek(false), 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peek, m]);
  const shown: State = peek ? judge(m.peak) : now;
  const word: Record<State, string> = { ok: tr('In range', 'সীমার মধ্যে'), warm: tr('Warming', 'গরম হচ্ছে'), risk: tr('At risk', 'ঝুঁকিতে'), back: tr('Recovered', 'সুরক্ষিত') };

  const size = bn ? 'text-[clamp(3.6rem,9.4vw,9.4rem)] !leading-[1.3]' : 'text-[clamp(4.2rem,11.4vw,11.6rem)] py-[0.06em] !leading-[1.02]';
  const theme = dark ? 'dark' : 'light';
  return (
    <section id="cold" ref={ref} data-theme={theme} data-story aria-labelledby="cold-h" className={`relative text-ink ${still ? '' : 'h-[500vh]'}`}>
      <div className="sticky top-0 h-[100svh] min-h-[620px] overflow-hidden">
        <div aria-hidden="true" data-theme="light" className="furrows absolute inset-0 bg-canvas" />
        <motion.div aria-hidden="true" data-theme="light" style={{ opacity: still ? 0 : straw }} className="furrows absolute inset-0 bg-grain-soft" />
        <motion.div aria-hidden="true" style={{ opacity: still ? 1 : night }} className="absolute inset-0 bg-night" />

        <div className="relative flex h-full flex-col px-5 pb-5 pt-[4.75rem] sm:px-8 lg:px-10 lg:pb-8 lg:pr-16 lg:pt-24">
          <div className="grid min-h-0 flex-1 lg:grid-cols-[1.5fr_1fr] lg:gap-14">
            <div className="flex min-w-0 flex-col">
              <h2 id="cold-h" className="display text-[clamp(1.55rem,2.7vw,2.7rem)] !leading-[1.12]">
                {tr('Suppose the tomato truck is held at the bridge.', 'ধরুন, টমেটোর ট্রাকটি সেতুতে আটকে গেল।')}
              </h2>
              <p className="mt-1.5 text-[14px] text-ink-2 lg:mt-3 lg:text-[15px]">
                {tr('An example, with assumed rates.', 'এটি একটি উদাহরণ, হার অনুমিত।')}<span className="max-sm:hidden"> {tr(`Truck ${SHIPMENT.trackingCode.slice(-4)}, ${kg(FACTS.kg)}, target ${temp(TARGET, 0)}.`, `ট্রাক ${dig(SHIPMENT.trackingCode.slice(-4))}, ${kg(FACTS.kg)}, লক্ষ্য ${temp(TARGET, 0)}।`)}</span>
              </p>
              <div className="relative mt-1 [overflow-y:clip] lg:mt-auto" aria-live="off">
                {/* holds the height; the words slide through it */}
                <p aria-hidden="true" className={`display invisible whitespace-nowrap ${size}`}>0</p>
                {STATES.map((k, i) => (
                  <motion.p
                    key={k}
                    aria-hidden={k !== shown}
                    initial={false}
                    animate={{ y: `${Math.sign(i - STATES.indexOf(shown)) * 100}%`, opacity: k === shown ? 1 : 0 }}
                    transition={{ duration: still ? 0 : 0.55, ease: EASE }}
                    className={`display absolute inset-x-0 top-0 -ml-[0.03em] whitespace-nowrap ${size} ${WORD_TONE[k]}`}
                  >
                    {word[k]}
                  </motion.p>
                ))}
              </div>
              <p className="mb-2 flex items-baseline gap-4 lg:mb-4 lg:gap-6">
                <span ref={reading} className="display text-[2rem] !leading-none tabular-nums lg:text-[3.2rem]">{temp(T0)}</span>
                <span className="text-[15px] text-ink-2 lg:text-[17px]">{tr('inside, at', 'ভেতরে, সময়')} <span ref={hour} className="font-mono text-ink">{time(LEAVES)}</span></span>
              </p>
            </div>

            {/* what the log records, newest on top on a phone */}
            <ol className="relative h-[5.6rem] max-lg:[@media(max-height:740px)]:h-[3.7rem] lg:flex lg:h-auto lg:flex-col lg:justify-end lg:gap-2.5 lg:pb-4">
                {events.slice(0, seen).map((e, i) => {
                  const depth = seen - 1 - i;
                  return (
                    <motion.li
                      key={i}
                      initial={still ? false : { opacity: 0, x: 90, rotate: 5 }}
                      animate={phone ? { opacity: depth > 2 ? 0 : 1, x: 0, y: -depth * 7, scale: 1 - depth * 0.035, rotate: 0 } : { opacity: 1, x: 0, rotate: [-0.7, 0.6, -0.4, 0.8, -0.5][i] }}
                      transition={{ duration: 0.5, ease: EASE }}
                      className="flex border border-line bg-surface max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0"
                    >
                      <span aria-hidden="true" className={`w-[5px] shrink-0 ${e.tone}`} />
                      <span className="grid flex-1 grid-cols-[1fr_auto] items-baseline gap-x-4 px-4 py-2.5 lg:py-3">
                        <span className="text-[16px] font-semibold lg:text-[17px]">{e.title}</span>
                        <span className="font-mono text-[14px] text-ink-2">{time(e.at)}</span>
                        <span className="col-span-2 truncate text-[14px] text-ink-2 lg:text-[15px] lg:[@media(max-height:780px)]:hidden max-lg:[@media(max-height:740px)]:hidden">{e.text}</span>
                      </span>
                    </motion.li>
                  );
                })}
              {seen === 0 && <li className="border border-dashed border-ink/40 px-4 py-4 max-lg:[@media(max-height:740px)]:py-2 max-lg:[@media(max-height:740px)]:text-[13px] text-[15px] text-ink-2 max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0">{tr('Nothing to report. The truck left the hub on time.', 'কিছু ঘটেনি। ট্রাক সময়মতো হাব ছেড়েছে।')}</li>}
            </ol>
          </div>

          {/* trace */}
          <div ref={chart} className="relative mt-3 h-[20svh] min-h-[120px] shrink-0 lg:h-[25svh]">
            <svg width={box.w} height={box.h} className="absolute inset-0 overflow-visible" role="img" aria-label={tr(`Temperature from ${time(LEAVES)} to ${time(CLOSE)}. Held for ${span(hold)}, the reading peaks at ${temp(m.peak)}.`, `${time(LEAVES)} থেকে ${time(CLOSE)} পর্যন্ত তাপমাত্রা। ${span(hold)} আটকে থাকলে সর্বোচ্চ ${temp(m.peak)}।`)}>
              <defs>
                <clipPath id={`${uid}r`}><rect ref={shade} x={0} y={-20} width={still ? box.w : 0} height={box.h + 20} /></clipPath>
                <clipPath id={`${uid}h`}><rect x={0} y={-20} width={box.w} height={Math.max(0, Y(TARGET + 1) + 20)} /></clipPath>
              </defs>
              <rect x={X(BRIDGE)} y={0} width={X(m.free) - X(BRIDGE)} height={box.h - padB} className="fill-ink/[0.07]" />
              <rect x={0} y={Y(TARGET + 1)} width={box.w} height={Y(TARGET - 1) - Y(TARGET + 1)} className="fill-leaf/20" />
              <line x1={0} x2={box.w} y1={Y(TARGET)} y2={Y(TARGET)} className="stroke-leaf" strokeWidth={1} strokeDasharray="3 5" />
              <line x1={0} x2={box.w} y1={box.h - padB} y2={box.h - padB} className="stroke-ink/35" />
              {[8, 11, 14, 17, 20].map((t) => <text key={t} x={X(t)} y={box.h - 6} textAnchor={t === 8 ? 'start' : t === 20 ? 'end' : 'middle'} className="fill-ink-2 text-[13px]">{time(t)}</text>)}
              <text x={box.w} y={Y(TARGET + 1) - 7} textAnchor="end" className="fill-leaf text-[13px] font-semibold">{tr('Target', 'লক্ষ্য')} {temp(TARGET, 0)} ±{num(1)}</text>
              {hold >= 0.05 && <text x={X(BRIDGE) + 8} y={14} className="fill-ink-2 text-[13px]">{tr('Held', 'আটকে')} {span(hold)}</text>}
              <g clipPath={`url(#${uid}r)`}>
                <path d={excess} className="fill-chili/25" />
                <path d={trace} fill="none" className="stroke-ink" strokeWidth={2.5} strokeLinejoin="round" />
                <path d={trace} fill="none" className="stroke-chili" strokeWidth={3} strokeLinejoin="round" clipPath={`url(#${uid}h)`} />
              </g>
              <g ref={head}><circle r={11} className="fill-mustard/35" /><circle r={5} className="fill-mustard stroke-ink" strokeWidth={1.5} /></g>
            </svg>
          </div>

          {/* the wait, in the visitor's hands */}
          <div className="mt-3 grid shrink-0 items-center gap-x-10 gap-y-1 lg:mt-4 lg:grid-cols-[1.15fr_1fr]">
            <div>
              <label htmlFor={`${uid}s`} className="flex items-baseline justify-between text-[15px] font-semibold"><span>{tr('Time stuck in traffic', 'যানজটে আটকে থাকার সময়')}</span><span className="tabular-nums">{span(hold)}</span></label>
              <input
                id={`${uid}s`}
                type="range"
                min={0}
                max={MAX_HOLD}
                step={0.1}
                value={hold}
                onChange={(e) => { setHold(Number(e.target.value)); setPeek(true); }}
                aria-valuetext={tr(`${span(hold)}, ${num(m.above, 1)} hours above target`, `${span(hold)}, লক্ষ্যের উপরে ${num(m.above, 1)} ঘণ্টা`)}
                className="block h-11 w-full cursor-grab touch-pan-y appearance-none bg-transparent active:cursor-grabbing [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-mustard [&::-moz-range-track]:h-[3px] [&::-moz-range-track]:bg-ink/50 [&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:bg-ink/50 [&::-webkit-slider-thumb]:-mt-[13px] [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-mustard"
              />
            </div>
            <div className="flex items-baseline gap-4 max-lg:pr-16 lg:items-center lg:gap-5 lg:pr-14">
              <p className={`display shrink-0 text-[2rem] !leading-none tabular-nums lg:text-[3.6rem] ${m.above > 0 ? 'text-chili' : 'text-leaf'}`}>{num(m.above, 1)} <span className="text-[1.1rem] lg:text-[1.6rem]">{tr('h', 'ঘণ্টা')}</span></p>
              <p className="text-[14px] leading-snug text-ink-2">
                <span className="font-semibold text-ink">{tr(`above ${temp(TARGET, 0)}.`, `${temp(TARGET, 0)}-এর উপরে।`)}</span>{' '}
                {tr(`${num(m.warming, 1)} h warming at ${WARM}°C an hour`, `ঘণ্টায় ${num(WARM)}°C করে ${num(m.warming, 1)} ঘণ্টা গরম`)}<span className="max-sm:hidden">{tr(' while it stands', ' হওয়া')}</span>{tr(`, plus ${num(m.cooling, 1)} h cooling at ${COOL}°C an hour.`, `, আর ঘণ্টায় ${num(COOL)}°C করে ${num(m.cooling, 1)} ঘণ্টা ঠান্ডা হওয়া।`)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
