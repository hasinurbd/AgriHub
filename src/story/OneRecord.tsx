import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import { smoothPath, useMedia } from '../ui/hooks';
import { EASE, Say, useRange } from './bits';
import { AT_BRIDGE, AT_FARM, AT_HUB, DEST_HUB, FACTS, ORDER, ORIGIN_HUB, SHIPMENT, useStory } from './data';

type Stop = { id: string; label: string; pop: string; time: string; where: string; who: string; weight: string; temp: string; note: string; due?: boolean; link?: [string, string] };

/* The degrees a checkpoint wrote down, so the figure is never typed twice. */
const readingIn = (note: string) => Number(note.match(/([\d.]+)°C/)?.[1] ?? NaN);

function useStops(): Stop[] {
  const { tr, dig, kg, temp, money, name } = useStory();
  return [
    { id: 'farm', label: tr('Farm', 'খামার'), pop: kg(FACTS.kg), time: dig(AT_FARM.time), where: tr('Farm gate, Bogura', 'খামারের গেট, বগুড়া'), who: name(FACTS.farmer), weight: kg(FACTS.kg), temp: tr('Pre-cooled truck', 'আগে থেকে ঠান্ডা ট্রাক'), note: tr(AT_FARM.note, 'বাছাই করে আগে থেকে ঠান্ডা করা ট্রাকে তোলা হয়েছে'), link: [FACTS.lotPath, tr('See this lot in the market', 'বাজারে এই লট দেখুন')] },
    { id: 'hub', label: tr('Hub', 'হাব'), pop: temp(readingIn(AT_HUB.note)), time: dig(AT_HUB.time), where: name(ORIGIN_HUB.name), who: name(ORIGIN_HUB.managerName), weight: kg(FACTS.kg), temp: temp(readingIn(AT_HUB.note)), note: tr('Seal SL-9941 checked before the truck left', 'ট্রাক ছাড়ার আগে সিল SL-9941 যাচাই করা হয়েছে'), link: ['/network', tr('See the hubs', 'হাবগুলো দেখুন')] },
    { id: 'bridge', label: tr('Bridge', 'সেতু'), pop: temp(readingIn(AT_BRIDGE.note)), time: dig(AT_BRIDGE.time), where: tr('Jamuna Bridge checkpoint', 'যমুনা সেতু চেকপোস্ট'), who: name(FACTS.driver), weight: kg(FACTS.kg), temp: temp(readingIn(AT_BRIDGE.note)), note: tr(`${AT_BRIDGE.note}. Truck ${SHIPMENT.vehicleNumber}`, `সময়মতো চলছে, তাপমাত্রা স্থির। ট্রাক ${SHIPMENT.vehicleNumber}`), link: [FACTS.trackPath, tr('Track this truck', 'এই ট্রাক ট্র্যাক করুন')] },
    { id: 'city', label: tr('City', 'শহর'), pop: dig(FACTS.etaTime), time: dig(FACTS.etaTime), where: name(DEST_HUB.name), who: name(DEST_HUB.managerName), weight: tr('Weighed again on arrival', 'পৌঁছালে আবার ওজন'), temp: tr(`Target ${temp(FACTS.target, 0)}`, `লক্ষ্য ${temp(FACTS.target, 0)}`), note: tr('Expected this evening. The entry is written when the truck is unloaded', 'আজ সন্ধ্যায় পৌঁছানোর কথা। ট্রাক খালাস হলে তথ্য লেখা হবে'), due: true, link: [FACTS.trackPath, tr('Track this truck', 'এই ট্রাক ট্র্যাক করুন')] },
    { id: 'buyer', label: tr('Buyer', 'ক্রেতা'), pop: money(FACTS.total), time: tr('On delivery', 'ডেলিভারিতে'), where: name(ORDER.buyerName), who: name('David Chowdhury'), weight: kg(FACTS.kg), temp: tr('Signed for', 'স্বাক্ষর করে গ্রহণ'), note: tr(`${money(FACTS.total)} is held by the bank until the lot is signed for`, `লট বুঝে নেওয়া পর্যন্ত ${money(FACTS.total)} ব্যাংকে জমা থাকে`), due: true, link: ['/how-it-works', tr('How payment works', 'পেমেন্ট যেভাবে চলে')] }
  ];
}

const AT: [number, number][] = [[0.075, 0.7], [0.27, 0.3], [0.48, 0.68], [0.69, 0.28], [0.895, 0.66]];

export default function OneRecord() {
  const wide = useMedia('(min-width: 1024px)');
  return wide ? <Wide /> : <Tall />;
}

function Heading() {
  const { tr } = useStory();
  return (
    <Say id="record-h" className="text-[clamp(3rem,6.4vw,6.6rem)]">
      {tr('One lot,', 'এক লট,')} <em className="text-leaf">{tr('one record.', 'এক খাতা।')}</em>
    </Say>
  );
}

function useLead() {
  const { tr, dig } = useStory();
  return tr(`Each person adds one line to the same page, under the same number: ${FACTS.batch}.`, `প্রত্যেকে একই পাতায় একটি করে লাইন যোগ করেন, একই নম্বরে: ${FACTS.batch}।`);
}

/* Desktop: the route draws itself across the screen while the page below fills in. */
function Wide() {
  const { tr } = useStory();
  const stops = useStops();
  const lead = useLead();
  const still = !!useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const path = useRef<SVGPathElement>(null);
  const tip = useRef<SVGGElement>(null);
  const [box, setBox] = useState({ w: 1200, h: 300 });
  const [marks, setMarks] = useState([0, 0.25, 0.5, 0.75, 1]);
  const [reached, setReached] = useState(still ? 5 : 0);
  const [picked, setPicked] = useState<number | null>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const draw = useRange(p, [0, 0.02, 0.86, 1], [0.03, 0.03, 1, 1]);

  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pts = useMemo(() => AT.map(([x, y]) => [x * box.w, y * box.h] as [number, number]), [box]);
  const d = useMemo(() => smoothPath([[-0.04 * box.w, 0.4 * box.h], ...pts]), [box, pts]);

  // how far along the line each stop sits
  useEffect(() => {
    const el = path.current;
    if (!el) return;
    const total = el.getTotalLength();
    const best = pts.map(() => [Infinity, 0]);
    for (let i = 0; i <= 500; i++) {
      const at = el.getPointAtLength((total * i) / 500);
      pts.forEach(([x, y], n) => {
        const far = Math.hypot(at.x - x, at.y - y);
        if (far < best[n][0]) best[n] = [far, i / 500];
      });
    }
    setMarks(best.map((b) => b[1]));
  }, [d, pts]);

  const place = (v: number) => {
    const el = path.current;
    if (el && tip.current) {
      const at = el.getPointAtLength(el.getTotalLength() * v);
      tip.current.setAttribute('transform', `translate(${at.x} ${at.y})`);
    }
    setReached(still ? 5 : marks.filter((m) => m <= v + 0.004).length);
  };
  useMotionValueEvent(draw, 'change', place);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => place(still ? 1 : draw.get()), [marks]);
  // scrolling on hands the page back to the line
  useEffect(() => setPicked(null), [reached]);

  const open = picked ?? reached - 1;
  return (
    <section id="record" ref={ref} data-theme="light" data-story aria-labelledby="record-h" className={`relative bg-canvas text-ink ${still ? '' : 'h-[340vh]'}`}>
      <div className="sticky top-0 flex h-[100svh] min-h-[640px] flex-col px-10 pb-8 pr-16 pt-[5.6rem]">
        <div className="flex items-end justify-between gap-10">
          <Heading />
          <p className="mb-2 max-w-[24rem] text-[1.05rem] leading-relaxed text-ink-2">{lead}</p>
        </div>

        <div ref={stage} className="relative min-h-0 flex-1">
          <svg aria-hidden="true" width={box.w} height={box.h} className="absolute inset-0 overflow-visible">
            <path d={d} fill="none" className="stroke-ink/20" strokeWidth={1.5} strokeDasharray="2 7" strokeLinecap="round" />
            <motion.path ref={path} d={d} fill="none" className="stroke-leaf" strokeWidth={3} strokeLinecap="round" style={{ pathLength: still ? 1 : draw }} />
            {!still && <g ref={tip}><circle r={13} className="fill-leaf/20" /><circle r={5.5} className="fill-leaf" /></g>}
          </svg>
          {stops.map((s, i) => {
            const on = i < reached, up = AT[i][1] < 0.5;
            return (
              <button
                key={s.id}
                type="button"
                disabled={!on}
                aria-pressed={open === i}
                onClick={() => setPicked(i)}
                style={{ left: `${AT[i][0] * 100}%`, top: `${AT[i][1] * 100}%` }}
                className="group absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
              >
                <motion.span aria-hidden="true" animate={{ scale: on ? 1 : 0.5 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }} className={`size-5 rounded-full border-2 transition-colors ${on ? (open === i ? 'border-leaf bg-mustard' : 'border-leaf bg-canvas group-hover:bg-leaf-soft') : 'border-ink/35 bg-canvas'}`} />
                <motion.span
                  initial={false}
                  animate={{ opacity: on ? 1 : 0, y: on ? 0 : up ? -14 : 14, scale: on ? 1 : 0.86 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className={`absolute whitespace-nowrap text-left ${up ? 'bottom-[88%] origin-bottom' : 'top-[88%] origin-top'}`}
                >
                  <span className={`block text-sm font-semibold ${s.due ? 'text-river' : 'text-ink-3'}`}>{s.label}{s.due ? `, ${tr('due', 'আসছে')}` : ''}</span>
                  <span className="display block text-[clamp(1.6rem,2.5vw,2.5rem)] !leading-[1.05]">{s.pop}</span>
                </motion.span>
              </button>
            );
          })}
        </div>

        <ol className="border-t-2 border-ink text-[15px]">
          {stops.map((s, i) => {
            const on = i < reached, sel = open === i && on;
            return (
              <li key={s.id} className="relative border-b border-line">
                <motion.div aria-hidden={!on} initial={false} animate={{ opacity: on ? 1 : 0, x: on ? 0 : -24 }} transition={{ duration: 0.5, ease: EASE }}>
                  <button type="button" disabled={!on} aria-expanded={sel} onClick={() => setPicked(i)} className={`grid min-h-[2.4rem] w-full grid-cols-[6.5rem_1.45fr_1fr_1.1fr_1fr] items-center gap-4 px-3 text-left transition-colors ${sel ? 'bg-leaf-soft' : 'enabled:hover:bg-sunken'}`}>
                    <span className="font-mono text-[14px]">{s.time}</span>
                    <span className="truncate font-semibold">{s.where}</span>
                    <span className="truncate text-ink-2">{s.who}</span>
                    <span className="truncate">{s.weight}</span>
                    <span className="truncate">{s.temp}</span>
                  </button>
                  {sel && (
                    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-between gap-6 bg-leaf-soft px-3 pb-2.5 pl-[8.2rem] text-ink-2">
                      <span>{s.note}.</span>
                      {s.link && <Link to={s.link[0]} className="shrink-0 font-semibold text-leaf underline underline-offset-4">{s.link[1]}</Link>}
                    </motion.p>
                  )}
                </motion.div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* Phone and tablet: the same route runs down the page, one entry at a time. */
function Tall() {
  const { tr } = useStory();
  const stops = useStops();
  const lead = useLead();
  const still = !!useReducedMotion();
  const list = useRef<HTMLOListElement>(null);
  const [open, setOpen] = useState<number | null>(0);
  const { scrollYProgress: p } = useScroll({ target: list, offset: ['start 0.65', 'end 0.65'] });
  return (
    <section id="record" data-theme="light" data-story aria-labelledby="record-h" className="bg-canvas px-5 pb-24 pt-24 text-ink sm:px-8">
      <Heading />
      <p className="mt-5 max-w-md text-[1.05rem] leading-relaxed text-ink-2">{lead}</p>
      <ol ref={list} className="relative mt-10">
        <span aria-hidden="true" className="absolute bottom-8 left-[9px] top-4 w-[2px] bg-ink/15" />
        <motion.span aria-hidden="true" style={{ scaleY: still ? 1 : p }} className="absolute bottom-8 left-[9px] top-4 w-[2px] origin-top bg-leaf" />
        {stops.map((s, i) => {
          const sel = open === i;
          return (
            <motion.li key={s.id} className="relative pl-10" initial={still ? false : { opacity: 0.15, x: 18 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '0px 0px -32% 0px' }} transition={{ duration: 0.5, ease: EASE }}>
              <span aria-hidden="true" className={`absolute left-0 top-5 size-5 rounded-full border-2 border-leaf ${sel ? 'bg-mustard' : 'bg-canvas'}`} />
              <button type="button" aria-expanded={sel} onClick={() => setOpen(sel ? null : i)} className="flex w-full items-end justify-between gap-4 border-b border-line py-4 text-left">
                <span>
                  <span className={`block text-sm font-semibold ${s.due ? 'text-river' : 'text-ink-3'}`}>{s.label}{s.due ? `, ${tr('due', 'আসছে')}` : ''}</span>
                  <span className="display block text-[2.1rem] !leading-tight">{s.pop}</span>
                </span>
                <span className="shrink-0 pb-1.5 text-sm font-semibold text-leaf underline underline-offset-4">{sel ? tr('Close', 'বন্ধ') : tr('Open entry', 'খুলুন')}</span>
              </button>
              {sel && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="border-b border-line bg-leaf-soft px-4 py-3 text-[15px]">
                  <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5">
                    {[[tr('Time', 'সময়'), s.time], [tr('Place', 'স্থান'), s.where], [tr('Written by', 'লিখেছেন'), s.who], [tr('Weight', 'ওজন'), s.weight], [tr('Cold', 'তাপমাত্রা'), s.temp]].map(([k, v]) => (
                      <div key={k} className="contents"><dt className="text-ink-2">{k}</dt><dd className="font-semibold">{v}</dd></div>
                    ))}
                  </dl>
                  <p className="mt-3 text-ink-2">{s.note}.</p>
                  {s.link && <Link to={s.link[0]} className="mt-1 inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4">{s.link[1]}</Link>}
                </motion.div>
              )}
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}
