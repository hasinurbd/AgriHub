import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, type MotionValue } from 'motion/react';
import { PhoneMissed } from 'lucide-react';
import { smoothPath, useMedia } from '../ui/hooks';
import { EASE, useRange } from './bits';
import { AT_FARM, FACTS, LOT, SHIPMENT, useStory } from './data';

/* The facts of one lot, in the seven places people really keep them. Each sentence lights the
   places it is about; then a hand-drawn line joins them, and they fall into one record. */

type Group = 'weight' | 'price' | 'truck' | 'money';
type Place = { id: string; group: Group; d: [number, number]; m: [number, number]; w: [number, number]; rot: number; node: ReactNode };

function Card({ place, i, p, phone, dim, hot, drag, still }: { place: Place; i: number; p: MotionValue<number>; phone: boolean; dim: boolean; hot: boolean; drag: boolean; still: boolean }) {
  const [x, y] = phone ? place.m : place.d;
  const w = phone ? place.w[1] : place.w[0];
  // arrive from the edges, and at the end fall towards one point
  const from = [(x - 50) * 1.1, (y - 50) * 1.5 + 30];
  const a = 0.005 + i * 0.012;
  const tx = useRange(p, [0, a, a + 0.08, 0.89, 0.99], [`${from[0]}vw`, `${from[0]}vw`, '0vw', '0vw', `${(50 - x) * 0.94}vw`]);
  const ty = useRange(p, [0, a, a + 0.08, 0.89, 0.99], [`${from[1]}vh`, `${from[1]}vh`, '0vh', '0vh', `${(66 - y) * 0.63}vh`]);
  const scale = useRange(p, [0, 0.89, 0.99], [1, 1, 0.05]);
  const spin = useRange(p, [0, 0.89, 0.99], [place.rot, place.rot, place.rot * 14]);
  const gone = useRange(p, [0, 0.95, 0.99], [1, 1, 0]);
  return (
    <motion.li data-place={place.id} className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, marginLeft: `${-w / 2}%`, zIndex: hot ? 5 : undefined, ...(still ? {} : { x: tx, y: ty, opacity: gone }) }}>
      <motion.div style={still ? { rotate: place.rot } : { scale, rotate: spin }} className="-translate-y-1/2">
        <motion.div
          drag={drag}
          dragSnapToOrigin
          dragElastic={0.5}
          dragTransition={{ bounceStiffness: 240, bounceDamping: 20 }}
          whileDrag={{ scale: 1.06, zIndex: 9 }}
          animate={{ opacity: dim ? 0.2 : 1, scale: hot ? 1.06 : 1 }}
          transition={{ duration: 0.45, ease: EASE }}
          className={drag ? 'cursor-grab active:cursor-grabbing' : ''}
        >
          {place.node}
        </motion.div>
      </motion.div>
    </motion.li>
  );
}

export default function Scattered() {
  const s = useStory();
  const { tr, dig, money, kg, name, temp, num } = s;
  const ref = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const pen = useRef<SVGGElement>(null);
  const still = !!useReducedMotion();
  const phone = useMedia('(max-width: 767px)');
  const mouse = useMedia('(hover: hover) and (pointer: fine)');
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [step, setStep] = useState(0);
  const [box, setBox] = useState({ w: 1000, h: 500 });

  useMotionValueEvent(p, 'change', (v) => setStep(v < 0.12 ? 0 : v < 0.27 ? 1 : v < 0.42 ? 2 : v < 0.56 ? 3 : v < 0.68 ? 4 : v < 0.93 ? 5 : 6));

  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paper = 'border border-line bg-surface shadow-[0_10px_24px_-14px_color-mix(in_srgb,var(--ink)_55%,transparent)]';
  const written = 'font-display italic';

  const places: Place[] = [
    {
      id: 'challan', group: 'weight', d: [15, 24], m: [26, 14], w: [23, 48], rot: -2.2,
      node: (
        <div className={`${paper} px-3 pb-3 pt-2 md:px-4`}>
          <p className="flex items-baseline justify-between gap-2 border-b-2 border-double border-ink/40 pb-1 font-semibold"><span className="text-[14px]">{tr('Delivery challan', 'চালান')}</span><span className={`${written} whitespace-nowrap text-[14px] text-chili md:text-[17px]`}>{tr('No. 417', 'নং ৪১৭')}</span></p>
          <p className={`${written} mt-2 border-b border-dotted border-ink/40 text-[17px] leading-7 md:text-[19px]`}>{tr('Tomato, red', 'লাল টমেটো')}</p>
          <p className={`${written} border-b border-dotted border-ink/40 text-[17px] leading-7 md:text-[19px]`}>{kg(FACTS.kg)}</p>
          <p className="mt-2 text-[13px] text-ink-3 max-md:[@media(max-height:740px)]:hidden">{tr('Received by: smudged', 'গ্রহণকারী: অস্পষ্ট')}</p>
        </div>
      )
    },
    {
      id: 'notebook', group: 'weight', d: [33, 61], m: [27, 47], w: [21, 46], rot: 1.8,
      node: (
        <div className={`${paper} relative bg-[repeating-linear-gradient(180deg,transparent_0_27px,var(--river-soft)_27px_28px)] py-2 pl-8 pr-3 before:absolute before:inset-y-0 before:left-6 before:w-px before:bg-chili/50`}>
          <p className={`${written} text-[17px] leading-7`}>{tr('32 crates x 20', '৩২ ক্রেট x ২০')}<br />{tr('+ 10 loose', '+ ১০ খোলা')}<br />{tr(`= ${num(FACTS.kg)}? weigh again`, `= ${num(FACTS.kg)}? আবার মাপতে হবে`)}</p>
        </div>
      )
    },
    {
      id: 'board', group: 'price', d: [47, 23], m: [76, 13], w: [20, 43], rot: 1.2,
      node: (
        <div data-theme="dark" className="border-[7px] border-grain-soft bg-sunken px-3 py-3 text-ink shadow-lg">
          <p className="border-b border-ink/30 pb-1 text-[14px] text-ink-2">{tr('Haat, today', 'আজকের হাট')}</p>
          <p className="display mt-2 flex items-baseline justify-between text-[21px] md:text-[25px]"><span>{tr('Tomato', 'টমেটো')}</span><span className="text-mustard">{dig(LOT.unitPrice)}</span></p>
          <p className="display flex items-baseline justify-between text-[17px] text-ink-3 line-through md:text-[19px]"><span>{tr('Yesterday', 'গতকাল')}</span><span>{dig(LOT.unitPrice - 6)}</span></p>
        </div>
      )
    },
    {
      id: 'chat', group: 'price', d: [77, 22], m: [73, 43], w: [24, 49], rot: -1.4,
      node: (
        <div className={`${paper} space-y-1.5 bg-sunken p-3 text-[14px] leading-snug md:text-[15px]`}>
          <p className="w-fit max-w-[92%] bg-surface px-2.5 py-1.5">{tr('80? Last week it was 80', '৮০? গত সপ্তাহে তো ৮০ ছিল')}</p>
          <p className="ml-auto w-fit max-w-[92%] bg-leaf-soft px-2.5 py-1.5">{tr(`${LOT.unitPrice} is the price, brother`, `ভাই, দাম ${dig(LOT.unitPrice)}`)}</p>
          <p className="w-fit max-w-[92%] bg-surface px-2.5 py-1.5 max-md:[@media(max-height:740px)]:hidden">{tr('ok send photo', 'ঠিক আছে, ছবি পাঠান')}</p>
        </div>
      )
    },
    {
      id: 'driver', group: 'truck', d: [56, 66], m: [74, 72], w: [22, 48], rot: -1.6,
      node: (
        <div className={`${paper} px-3 py-2.5`}>
          <p className="flex justify-between text-[13px] text-ink-3"><span className="font-semibold text-ink">{name(SHIPMENT.driverName).split(' ')[0]}</span><span>{dig('11:45')}</span></p>
          <p className="mt-1 text-[15px] leading-snug md:text-[16px]">{tr('At the bridge now. Reading 10 or 11, light is bad', 'এখন সেতুতে। ১০ না ১১ দেখাচ্ছে, আলো কম')}</p>
        </div>
      )
    },
    {
      id: 'call', group: 'truck', d: [81, 58], m: [25, 72], w: [19, 45], rot: 2,
      node: (
        <div data-theme="dark" className="border border-line bg-canvas px-3 py-3 text-ink shadow-lg md:px-4">
          <p className="flex items-center gap-2 text-[14px] text-chili"><PhoneMissed className="size-4 shrink-0" strokeWidth={1.75} />{tr('3 missed calls', '৩টি মিসড কল')}</p>
          <p className="display mt-1.5 text-[20px] !leading-tight md:text-[23px]">{name(FACTS.farmer)}</p>
          <p className="mt-1 text-[13px] text-ink-2">{tr('“Has it arrived yet?”', '“পৌঁছেছে কি?”')}</p>
        </div>
      )
    },
    {
      id: 'bank', group: 'money', d: [11, 72], m: [50, 92], w: [20, 62], rot: -1.2,
      node: (
        <div className={`${paper} border-l-4 border-l-river px-3 py-2.5`}>
          <p className="text-[13px] font-semibold text-river">{tr('Bank message', 'ব্যাংকের বার্তা')}</p>
          <p className="mt-1 text-[14px] leading-snug md:text-[15px]">{tr(`${money(FACTS.total)} held for order 081`, `${money(FACTS.total)} জমা আছে, অর্ডার ০৮১`)}</p>
        </div>
      )
    }
  ];

  const lines: { group: Group | 'all' | null; text: ReactNode }[] = [
    { group: null, text: <em>{tr('One lot of tomatoes, seven places to ask.', 'এক লট টমেটো, খোঁজ সাত জায়গায়।')}</em> },
    { group: 'weight', text: tr('The weight is on paper.', 'ওজন লেখা কাগজে।') },
    { group: 'price', text: tr('The price is on a board, and argued in a chat.', 'দাম হাটের বোর্ডে, দরকষাকষি চ্যাটে।') },
    { group: 'truck', text: tr('The truck is one text and three missed calls.', 'ট্রাকের খবর এক মেসেজ আর তিন মিসড কল।') },
    { group: 'money', text: tr('The money is a line from the bank.', 'টাকার খবর ব্যাংকের এক লাইনে।') },
    { group: 'all', text: <>{tr('And someone joins it all up', 'আর কেউ একজন সব মেলান')} <em className="text-chili">{tr('by hand.', 'হাতে হাতে।')}</em></> },
    { group: 'all', text: '' }
  ];
  const now = still ? 5 : step;
  const cur = lines[now];

  // The line is drawn in real pixels, with a slight tremble so it reads as a pen.
  const d = useMemo(() => {
    const order = ['challan', 'notebook', 'bank', 'driver', 'board', 'chat', 'call'];
    const pts: [number, number][] = [];
    order.forEach((id, n) => {
      const q = places.find((c) => c.id === id)!, [x, y] = phone ? q.m : q.d;
      const at: [number, number] = [(x / 100) * box.w, (y / 100) * box.h];
      const prev = pts[pts.length - 1];
      if (prev) for (const f of [0.33, 0.66]) pts.push([prev[0] + (at[0] - prev[0]) * f + Math.sin(n * 7 + f * 40) * box.w * 0.014, prev[1] + (at[1] - prev[1]) * f + Math.cos(n * 5 + f * 30) * box.h * 0.045]);
      pts.push(at);
    });
    return smoothPath(pts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, box]);

  const draw = useRange(p, [0, 0.69, 0.87, 1], [0, 0, 1, 1]);
  const ink = useRange(p, [0, 0.68, 0.7, 0.9, 0.94, 1], [0, 0, 1, 1, 0, 0]);
  const dot = useRange(p, [0, 0.94, 0.985, 1], [0, 0, 1, 1]);
  useMotionValueEvent(draw, 'change', (v) => {
    const el = line.current;
    if (!el || !pen.current) return;
    const at = el.getPointAtLength(el.getTotalLength() * v);
    pen.current.setAttribute('transform', `translate(${at.x} ${at.y})`);
  });

  return (
    <section id="scattered" ref={ref} data-theme="light" data-story aria-label={tr('Where the facts live today', 'এখন তথ্য কোথায় থাকে')} className={`relative bg-canvas text-ink ${still ? '' : 'h-[430vh]'}`}>
      <div className="furrows sticky top-0 h-[100svh] min-h-[620px] overflow-hidden">
        <div ref={stage} className="absolute inset-x-[2%] top-[max(9%,80px)] h-[60%] md:inset-x-[3%] md:h-[64%]">
          <ul>
            {places.map((place, i) => (
              <Card key={place.id} place={place} i={i} p={p} phone={phone} still={still} drag={mouse && !still} dim={!!cur.group && cur.group !== 'all' && cur.group !== place.group} hot={cur.group === place.group} />
            ))}
          </ul>
          <motion.svg aria-hidden="true" style={{ opacity: still ? 1 : ink }} className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" width={box.w} height={box.h}>
            <motion.path ref={line} d={d} fill="none" className="stroke-chili" strokeWidth={2.2} strokeLinecap="round" style={{ pathLength: still ? 1 : draw }} />
            <g ref={pen}><circle r={11} className="fill-chili/20" /><circle r={4.5} className="fill-chili" /></g>
          </motion.svg>
          {/* everything ends up here, and the next chapter starts from it */}
          <motion.span aria-hidden="true" style={{ opacity: still ? 0 : dot, scale: dot }} className="absolute left-1/2 top-[66%] -ml-2 -mt-2 size-4 rounded-full bg-leaf ring-8 ring-leaf/20" />
        </div>

        <div className="pointer-events-none absolute inset-x-5 bottom-[4.75rem] z-20 sm:inset-x-8 lg:inset-x-10 lg:bottom-10">
          <div className="relative h-[clamp(6rem,15vw,12rem)]" aria-live="off">
              <motion.h2
                key={now}
                className="display absolute inset-x-0 bottom-0 max-w-[19ch] text-balance text-[clamp(2.3rem,5.8vw,6rem)]"
                initial={still ? false : { opacity: 0, y: 26 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE }}
              >
                {cur.text}
              </motion.h2>
          </div>
        </div>
        <p className="sr-only">{tr(`The weight, ${kg(FACTS.kg)}, is on a paper challan and in a notebook. The price, ${money(LOT.unitPrice)} a kilo, is on a market board and in a chat. The truck is in a driver's text and three missed calls. The payment is a bank message. The recorded farm-gate load time was ${AT_FARM.time}.`, `ওজন ${kg(FACTS.kg)} কাগজের চালানে ও খাতায়। দাম কেজি প্রতি ${money(LOT.unitPrice)} হাটের বোর্ডে ও চ্যাটে। ট্রাকের খবর চালকের মেসেজে ও তিনটি মিসড কলে। টাকার খবর ব্যাংকের বার্তায়।`)}</p>
      </div>
    </section>
  );
}
