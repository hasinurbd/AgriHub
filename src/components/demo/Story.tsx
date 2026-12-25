/* One tomato order from the field to the shop. The visitor plays every part; nothing here is saved or sent. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Banknote, Check, Lock, Pause, Play, RotateCcw, ShoppingBasket, Snowflake, Sprout, Store, Truck as Lorry, TriangleAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { HoldButton } from '../../ui';
import CropArt from '../../ui/CropArt';
import { formatCurrency, formatNumber, formatQuantity, formatTemp } from '../../utils/formatters';
import { calculateOrderBreakdown } from '../../utils/pricing';
import CountryMap, { MapLabel, Truck, useScale } from '../network/CountryMap';
import { STOPS, along, at, buildRoute, linePath, pathUpTo } from '../network/geo';

const ROUTE = buildRoute('bogura', 'dhaka');
const VIEW = [at('rangpur'), at('jashore'), at('sylhet')]; // enough of the country to recognise it
const TARGET = 11;
const CRATE = 20; // kilos
const DRIVE_MS = 8000;
const START = { price: 45, kilos: 100 };

export default function Story() {
  const { language, tr } = useLanguage();
  const reduce = useReducedMotion();
  const { warmMargin } = useConsoleSettings();
  const [step, setStep] = useState(0);
  const [price, setPrice] = useState(START.price);
  const [kilos, setKilos] = useState(START.kilos);
  const [t, setT] = useState(0);
  const [temp, setTemp] = useState(TARGET);
  const [open, setOpen] = useState(false);
  const [driving, setDriving] = useState(false);
  const [wasWarm, setWasWarm] = useState(false);
  const [paid, setPaid] = useState(false);
  const [auto, setAuto] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const money = (v: number) => formatCurrency(v, language);
  const n = (v: number) => formatNumber(v, language);
  const amount = formatQuantity(kilos, 'kg', language);
  const bill = useMemo(() => calculateOrderBreakdown({ items: [{ productId: 0, title: '', batchNumber: '', unitPrice: price, unitType: 'kg', quantity: kilos }], deliveryZone: 'dhaka' }), [price, kilos]);
  const hot = temp > TARGET + warmMargin;
  const arrived = t >= 1;

  const go = useCallback((to: number) => {
    setStep(to);
    setOpen(false);
    if (to < 2) { // a new order starts from the hub
      setT(0);
      setTemp(TARGET);
      setWasWarm(false);
    }
    setDriving(false);
    if (to > 2) {
      setT(1);
      setTemp((v) => Math.min(v, TARGET + 0.4));
    }
    setPaid(to > 3);
  }, []);
  const restart = () => {
    setPrice(START.price);
    setKilos(START.kilos);
    go(0);
  };

  // The road: the truck moves, and the box warms up while its door is open.
  useEffect(() => {
    if (step !== 2 || (!driving && !open && temp <= TARGET + 0.05)) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now(), ms = Math.min(200, now - last);
      last = now;
      if (driving) setT((v) => Math.min(1, v + ms / DRIVE_MS));
      setTemp((v) => (open ? Math.min(19, v + ms / 550) : Math.max(TARGET, v - ms / 700)));
    }, 60);
    return () => clearInterval(id);
  }, [step, driving, open, temp <= TARGET + 0.05]);
  useEffect(() => { if (hot) setWasWarm(true); }, [hot]);
  useEffect(() => { if (arrived) { setDriving(false); setOpen(false); } }, [arrived]);

  // "Play it for me": the same controls, moved by a timer. Any press on the story hands it back.
  const doorTried = useRef(false);
  useEffect(() => {
    if (!auto) return;
    const later = (ms: number, what: () => void) => { const id = setTimeout(what, ms); return () => clearTimeout(id); };
    if (step === 0) return price < 52 ? later(price === START.price ? 1600 : 190, () => setPrice(price + 1)) : later(1700, () => go(1));
    if (step === 1) return kilos < 200 ? later(kilos === START.kilos ? 1500 : 420, () => setKilos(kilos + CRATE)) : later(2000, () => { doorTried.current = false; go(2); });
    if (step === 2) {
      if (arrived) return later(2000, () => go(3));
      if (!driving) return later(900, () => setDriving(true));
      if (open) return hot ? later(1500, () => setOpen(false)) : undefined;
      if (t > 0.4 && !doorTried.current) { doorTried.current = true; setOpen(true); }
      return;
    }
    if (step === 3) return paid ? later(2600, () => { setAuto(false); setStep(4); }) : later(2200, () => setPaid(true));
    setAuto(false);
  }, [auto, step, price, kilos, arrived, driving, open, hot, paid, t > 0.4, go]);
  const play = () => {
    if (auto) return setAuto(false);
    doorTried.current = false;
    restart();
    setAuto(true);
    top.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  const steps = [
    { icon: Sprout, who: tr('Farmer', 'কৃষক'), title: tr('You are the farmer. Set your price.', 'আপনি কৃষক। দাম ঠিক করুন।') },
    { icon: ShoppingBasket, who: tr('Buyer', 'ক্রেতা'), title: tr('You run a shop in Dhaka. Order some.', 'ঢাকায় আপনার দোকান। অর্ডার দিন।') },
    { icon: Lorry, who: tr('Truck', 'ট্রাক'), title: tr('You drive the cold truck. Keep it cold.', 'আপনি ট্রাক চালান। ঠান্ডা রাখুন।') },
    { icon: Banknote, who: tr('Payment', 'টাকা'), title: tr('You are at the shop. Hand them over.', 'দোকানে পৌঁছেছেন। বুঝিয়ে দিন।') },
    { icon: Check, who: tr('Done', 'শেষ'), title: tr('Everybody got what they agreed to.', 'যার যা পাওনা, সবাই পেলেন।') }
  ];

  const range = (id: string, label: string, value: number, shown: string, set: (v: number) => void, min: number, max: number, by: number) => (
    <div>
      <label htmlFor={id} className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">{label}<span className="display text-2xl tabular-nums text-leaf">{shown}</span></label>
      <input id={id} type="range" min={min} max={max} step={by} value={value} onChange={(e) => set(Number(e.target.value))} aria-valuetext={shown} className="mt-2 h-11 w-full cursor-ew-resize accent-leaf" />
    </div>
  );
  const row = (k: string, v: string, strong = false) => (
    <div className={`flex items-baseline justify-between gap-4 py-2.5 ${strong ? 'font-bold' : ''}`}><dt className={strong ? '' : 'text-ink-2'}>{k}</dt><dd className="tabular-nums">{v}</dd></div>
  );

  const scenes: ReactNode[] = [
    <Listing key="l" price={money(price)} />,
    <Crates key="c" count={Math.round(kilos / CRATE)} amount={amount} />,
    <Road key="r" t={t} temp={temp} hot={hot} open={open} moving={driving} />,
    <Handover key="h" paid={paid} total={money(bill.grandTotal)} farmer={money(bill.subtotal)} />,
    <Record key="d" price={money(price)} amount={amount} warm={wasWarm} farmer={money(bill.subtotal)} />
  ];

  const controls: ReactNode[] = [
    <>
      <p className="text-ink-2">{tr('No middleman decides it for you. Move the slider and watch the tag on your tomatoes.', 'মাঝখানে কেউ ঠিক করে দেয় না। স্লাইডার সরিয়ে টমেটোর গায়ের দাম দেখুন।')}</p>
      {range('demo-price', tr('Price per kilo', 'কেজি প্রতি দাম'), price, money(price), setPrice, 30, 80, 1)}
    </>,
    <>
      <p className="text-ink-2">{tr(`The farmer asks ${money(price)} a kilo, and that is what you pay for the tomatoes.`, `কৃষক চান কেজিতে ${money(price)}, টমেটোর জন্য আপনি ঠিক সেটাই দেন।`)}</p>
      {range('demo-kilos', tr('How much?', 'কতটুকু?'), kilos, amount, setKilos, CRATE, 400, CRATE)}
      <dl className="divide-y divide-line border-y border-line">
        {row(tr('Tomatoes', 'টমেটো'), money(bill.subtotal))}
        {row(tr('Delivery to Dhaka', 'ঢাকায় ডেলিভারি'), money(bill.shipping))}
        {row(tr('VAT, 5%', 'ভ্যাট, ৫%'), money(bill.tax))}
        {row(tr('You pay', 'আপনি দেন'), money(bill.grandTotal), true)}
      </dl>
    </>,
    <>
      <p className="text-ink-2">{tr(`Tomatoes should travel at ${formatTemp(TARGET, 'en')}. Start the truck, then try leaving its door open.`, `টমেটো ${formatTemp(TARGET, 'bn')}-এ থাকার কথা। ট্রাক ছাড়ুন, তারপর দরজা খোলা রেখে দেখুন।`)}</p>
      <div className="flex flex-wrap gap-2">
        {arrived ? (
          <button type="button" onClick={() => { setT(0); setTemp(TARGET); setWasWarm(false); setDriving(true); }} className="agri-btn agri-btn-secondary"><RotateCcw aria-hidden className="size-4" />{tr('Drive it again', 'আবার চালান')}</button>
        ) : (
          <button type="button" onClick={() => setDriving(!driving)} className="agri-btn agri-btn-primary">{driving ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}{driving ? tr('Stop the truck', 'ট্রাক থামান') : tr('Start the truck', 'ট্রাক ছাড়ুন')}</button>
        )}
        <button type="button" aria-pressed={open} disabled={arrived} onClick={() => setOpen(!open)} className="agri-btn agri-btn-secondary">{open ? tr('Close the door', 'দরজা বন্ধ করুন') : tr('Leave the door open', 'দরজা খোলা রাখুন')}</button>
      </div>
      <p role="status" className={`flex min-h-[4.5rem] items-start gap-3 rounded-xl px-4 py-3 ${hot ? 'bg-chili-soft text-chili' : 'bg-leaf-soft text-leaf'}`}>
        {hot ? <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" /> : <Snowflake aria-hidden className="mt-0.5 size-5 shrink-0" />}
        <span className="font-semibold">
          {hot
            ? tr('Too warm! The buyer, the driver and AgriHub all see this warning.', 'বেশি গরম! ক্রেতা, চালক ও অ্যাগ্রিহাব সবাই এই সতর্কতা দেখেন।')
            : arrived ? tr('Arrived in Dhaka.', 'ঢাকায় পৌঁছেছে।')
            : wasWarm ? tr('Cooling down again. The warm reading stays on the record.', 'আবার ঠান্ডা হচ্ছে। গরম হওয়ার কথা হিসাবে লেখা থাকে।')
            : tr('Cold enough. The buyer can follow it live.', 'ঠিকমতো ঠান্ডা। ক্রেতা সরাসরি দেখতে পান।')}
        </span>
      </p>
    </>,
    <>
      <p className="text-ink-2">{paid ? tr(`${money(bill.subtotal)} is now the farmer’s. That is the full price they asked for.`, `${money(bill.subtotal)} এখন কৃষকের। তিনি যে দাম চেয়েছিলেন, পুরোটাই।`) : tr('Until now the buyer’s money was only held. Once the tomatoes are checked at the door, press and hold.', 'এতক্ষণ ক্রেতার টাকা শুধু আটকে ছিল। দরজায় টমেটো দেখে নেওয়া হলে চেপে ধরুন।')}</p>
      {paid
        ? <p role="status" className="flex items-center gap-3 rounded-xl bg-leaf-soft px-4 py-3 font-semibold text-leaf"><Check aria-hidden className="size-5" />{tr('Delivered. The farmer has been paid.', 'পৌঁছে গেছে। কৃষক টাকা পেয়েছেন।')}</p>
        : <HoldButton key={String(auto)} ms={900} onConfirm={() => setPaid(true)} className="w-full text-center!">{tr('Hold to hand over the tomatoes', 'টমেটো বুঝিয়ে দিতে চেপে ধরুন')}</HoldButton>}
    </>,
    <>
      <p className="text-ink-2">{tr('That is AgriHub: one order that the farmer, the buyer and the driver all see the same way.', 'এটাই অ্যাগ্রিহাব: একটি অর্ডার, কৃষক, ক্রেতা ও চালক সবাই একই হিসাব দেখেন।')}</p>
      <dl className="divide-y divide-line border-y border-line">
        {row(tr('Farmer received', 'কৃষক পেয়েছেন'), money(bill.subtotal), true)}
        {row(tr('Buyer received', 'ক্রেতা পেয়েছেন'), tr(`${amount} of tomatoes`, `${amount} টমেটো`), true)}
        {row(tr('Truck drove', 'ট্রাক চলেছে'), tr(`${n(ROUTE.km)} km`, `${n(ROUTE.km)} কিমি`), true)}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Link to="/marketplace" className="agri-btn agri-btn-primary">{tr('Open the real market', 'আসল বাজার খুলুন')}</Link>
        <button type="button" onClick={restart} className="agri-btn agri-btn-secondary"><RotateCcw aria-hidden className="size-4" />{tr('Start again', 'আবার শুরু')}</button>
      </div>
    </>
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={play} className="agri-btn agri-btn-primary agri-btn-lg">{auto ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}{auto ? tr('Pause', 'থামান') : tr('Play it for me', 'আমাকে চালিয়ে দেখান')}</button>
        <p className="text-ink-2">{auto ? tr('Press anything below to take over.', 'নিজে চালাতে নিচে যেকোনো কিছু চাপুন।') : tr('or go through it yourself, step by step.', 'অথবা নিজেই ধাপে ধাপে দেখুন।')}</p>
      </div>

      <div ref={top} onPointerDown={() => setAuto(false)} onKeyDown={(e) => e.key !== 'Tab' && setAuto(false)} className="agri-card mt-6 scroll-mt-20 overflow-hidden rounded-3xl! shadow-lg!">
        <ol className="grid grid-cols-5 border-b border-line">
          {steps.map((s, i) => (
            <li key={i}>
              <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => go(i)} className={`relative flex min-h-16 w-full flex-col items-center justify-center gap-1 px-1 py-2.5 text-xs font-semibold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${i === step ? 'text-leaf' : 'text-ink-3 hover:text-ink'}`}>
                <span aria-hidden className={`grid size-7 place-items-center rounded-full transition-colors duration-500 ${i < step ? 'bg-leaf text-on-leaf' : i === step ? 'bg-leaf-soft text-leaf' : 'bg-sunken'}`}>{i < step ? <Check className="size-4" strokeWidth={2.6} /> : <s.icon className="size-4" strokeWidth={2} />}</span>
                {s.who}
                <span aria-hidden className="absolute inset-x-0 -bottom-px h-[3px] origin-left bg-bright transition-transform duration-500" style={{ transform: `scaleX(${i <= step ? 1 : 0})` }} />
              </button>
            </li>
          ))}
        </ol>
        <div className="grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <div className="relative h-72 overflow-hidden bg-leaf-soft sm:h-96 lg:h-auto lg:min-h-[30rem]">
            <AnimatePresence initial={false}>
              <motion.div key={step} className="absolute inset-0" initial={reduce ? false : { opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -40 }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}>
                {scenes[step]}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="flex flex-col p-5 sm:p-8">
            <h2 className="display text-balance text-2xl sm:text-3xl">{steps[step].title}</h2>
            <div className="mt-4 flex-1 space-y-5">{controls[step]}</div>
            <div className="mt-8 flex items-center justify-between gap-2">
              <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className="agri-btn agri-btn-ghost -ml-2 disabled:invisible"><ArrowLeft aria-hidden className="size-4" />{tr('Back', 'আগের ধাপ')}</button>
              {step < 4 && <button type="button" onClick={() => go(step + 1)} className={`agri-btn ${(step === 2 && !arrived) || (step === 3 && !paid) ? 'agri-btn-secondary' : 'agri-btn-primary'}`}>{tr('Next', 'পরের ধাপ')}<ArrowRight aria-hidden className="size-4" /></button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- The five pictures ---------- */

function Listing({ price }: { price: string }) {
  const { tr } = useLanguage();
  return (
    <div className="relative size-full">
      <CropArt title="Red Tomatoes" eager />
      <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-surface p-4 shadow-xl sm:inset-x-auto sm:bottom-8 sm:left-8 sm:w-80 sm:p-5">
        <p className="text-sm text-ink-2">{tr('Sherpur, Bogura. Picked this morning', 'শেরপুর, বগুড়া। আজ সকালে তোলা')}</p>
        <p className="mt-0.5 text-lg font-bold">{tr('Red tomatoes', 'লাল টমেটো')}</p>
        <p className="mt-2 flex items-baseline gap-1.5">
          <motion.span key={price} initial={{ y: -7, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.18 }} className="display text-3xl tabular-nums text-leaf">{price}</motion.span>
          <span className="text-ink-2">{tr('a kilo', 'প্রতি কেজি')}</span>
        </p>
      </div>
    </div>
  );
}

function Crates({ count, amount }: { count: number; amount: string }) {
  const { tr } = useLanguage();
  return (
    <div className="flex size-full flex-col justify-end p-5 sm:p-8" role="img" aria-label={tr(`${count} ${count === 1 ? 'crate' : 'crates'}, ${amount}`, `${formatNumber(count, 'bn')}টি ক্রেট, ${amount}`)}>
      <p className="mb-auto text-lg font-bold text-leaf">{tr(`${count} ${count === 1 ? 'crate' : 'crates'}`, `${formatNumber(count, 'bn')}টি ক্রেট`)}</p>
      <div aria-hidden className="mx-auto grid w-full max-w-lg grid-cols-5 gap-x-2 gap-y-1.5 [direction:ltr] [transform:scaleY(-1)]">
        <AnimatePresence>
          {Array.from({ length: count }, (_, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 46 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
              <svg viewBox="0 0 80 54" className="block w-full [transform:scaleY(-1)]">
                {[14, 31, 49, 66].map((x, k) => <circle key={x} cx={x} cy={k % 2 ? 15 : 18} r="11" fill={k % 2 ? '#ef4444' : '#dc2626'} />)}
                {[14, 31, 49, 66].map((x, k) => <path key={x} d={`M${x - 4},${(k % 2 ? 15 : 18) - 9}l4,3 4,-3-1,5h-6z`} fill="#15803d" />)}
                <rect x="1.5" y="20" width="77" height="32" rx="4" fill="#b45309" />
                <path d="M5 30.5h70M5 41.5h70" stroke="#78350f" strokeWidth="2.5" />
                <path d="M12 20v32M68 20v32" stroke="#92400e" strokeWidth="5" />
              </svg>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Road({ t, temp, hot, open, moving }: { t: number; temp: number; hot: boolean; open: boolean; moving: boolean }) {
  const { language, tr } = useLanguage();
  const pct = Math.max(0, Math.min(1, (temp - 6) / 14));
  return (
    <div className="relative size-full bg-sunken">
      <CountryMap className="size-full" focus={VIEW} pad={{ top: 20, right: 20, bottom: 20, left: 20 }} label={tr('The road from Bogura to Dhaka', 'বগুড়া থেকে ঢাকার পথ')}>
        <Trip t={t} hot={hot} moving={moving} />
      </CountryMap>
      <div className="absolute right-4 top-4 flex items-center gap-3 rounded-2xl bg-surface p-3.5 shadow-lg sm:right-6 sm:top-6 sm:p-4">
        <span aria-hidden className="relative block h-20 w-3.5 overflow-hidden rounded-full bg-sunken">
          <span className={`absolute inset-x-0 bottom-0 rounded-full transition-colors duration-300 ${hot ? 'bg-chili' : 'bg-river'}`} style={{ height: `${pct * 100}%` }} />
        </span>
        <span>
          <span className="block text-sm text-ink-2">{tr('Inside', 'ভেতরে')}</span>
          <span className={`display block min-w-[4.6rem] text-2xl tabular-nums ${hot ? 'text-chili' : ''}`}>{formatNumber(temp, language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°C</span>
          <span className="block text-sm text-ink-2">{open ? tr('Door open', 'দরজা খোলা') : tr('Door shut', 'দরজা বন্ধ')}</span>
        </span>
      </div>
    </div>
  );
}

function Trip({ t, hot, moving }: { t: number; hot: boolean; moving: boolean }) {
  const { language } = useLanguage();
  const k = useScale();
  const tone = hot ? 'var(--chili)' : 'var(--river)';
  const last = ROUTE.pts.length - 1;
  const name = (i: number) => STOPS[ROUTE.stops[i]][language === 'bn' ? 'bn' : 'en'];
  return (
    <g>
      <path d={linePath(ROUTE.pts)} fill="none" stroke="var(--ink-3)" strokeWidth={2.5 * k} strokeDasharray={`${2 * k} ${7 * k}`} strokeLinecap="round" />
      <path d={pathUpTo(ROUTE, t)} fill="none" stroke={tone} strokeWidth={5 * k} strokeLinecap="round" strokeLinejoin="round" />
      {[0, last].map((i) => (
        <g key={i}>
          <circle cx={ROUTE.pts[i][0]} cy={ROUTE.pts[i][1]} r={8 * k} fill={i === 0 || t >= 1 ? tone : 'var(--surface)'} stroke="var(--ink)" strokeWidth={2 * k} />
          <MapLabel x={ROUTE.pts[i][0]} y={ROUTE.pts[i][1]} dx={i ? 26 : 0} dy={i ? 5 : -17} anchor={i ? 'start' : 'middle'} size={16} weight={700}>{name(i)}</MapLabel>
        </g>
      ))}
      <Truck {...along(ROUTE, t)} tone={tone} live={moving} />
    </g>
  );
}

function Handover({ paid, total, farmer }: { paid: boolean; total: string; farmer: string }) {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const people = [
    { icon: Store, name: tr('Buyer', 'ক্রেতা') },
    { icon: Lock, name: tr('Held safe', 'নিরাপদে রাখা') },
    { icon: Sprout, name: tr('Farmer', 'কৃষক') }
  ];
  return (
    <div className="flex size-full flex-col justify-center px-3 sm:px-8" role="img" aria-label={paid ? tr(`${farmer} has gone to the farmer`, `${farmer} কৃষকের কাছে গেছে`) : tr(`${total} from the buyer is being held`, `ক্রেতার ${total} আটকে রাখা আছে`)}>
      <div aria-hidden className="relative">
        <div className="absolute inset-x-[16.66%] top-10 border-t-4 border-dotted border-bright/70 sm:top-14" />
        <div className="grid grid-cols-3">
          {people.map((p, i) => {
            const on = i === (paid ? 2 : 1);
            return (
              <div key={p.name} className="relative flex flex-col items-center gap-3 text-center">
                <motion.span initial={false} animate={{ scale: on && !reduce ? [1, 1.12, 1] : 1 }} transition={{ duration: 0.5, delay: on ? 0.55 : 0 }} className={`grid size-20 place-items-center rounded-full border-4 border-surface shadow-lg transition-colors duration-500 sm:size-28 ${on ? 'bg-leaf text-on-leaf' : 'bg-surface text-leaf'}`}><p.icon className="size-8 sm:size-11" strokeWidth={1.6} /></motion.span>
                <span className="font-bold sm:text-lg">{p.name}</span>
              </div>
            );
          })}
        </div>
        <motion.span className="absolute top-[8.6rem] sm:top-[11.6rem]" initial={reduce ? false : { left: '16.66%' }} animate={{ left: paid ? '83.33%' : '50%' }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 60, damping: 15 }}>
          <span className="flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-bright px-3 py-1.5 text-sm font-bold text-night shadow-md sm:px-4 sm:text-base"><Banknote className="size-4 sm:size-5" strokeWidth={2} />{paid ? farmer : total}</span>
        </motion.span>
        <div className="h-16" />
      </div>
    </div>
  );
}

function Record({ price, amount, warm, farmer }: { price: string; amount: string; warm: boolean; farmer: string }) {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const lines = [
    [Sprout, tr(`Farmer set ${price} a kilo`, `কৃষক দাম দিলেন কেজি ${price}`)],
    [ShoppingBasket, tr(`Buyer ordered ${amount}`, `ক্রেতা নিলেন ${amount}`)],
    [warm ? TriangleAlert : Snowflake, warm ? tr('The load got warm, and it was written down', 'পণ্য গরম হয়েছিল, সেটি লেখা আছে') : tr('Stayed cold all the way to Dhaka', 'ঢাকা পর্যন্ত ঠান্ডা ছিল')],
    [Lorry, tr('Handed over at the shop door', 'দোকানের দরজায় বুঝিয়ে দেওয়া হয়েছে')],
    [Banknote, tr(`Farmer paid ${farmer}`, `কৃষক পেলেন ${farmer}`)]
  ] as const;
  return (
    <div className="grid size-full place-items-center px-4 py-2 sm:p-8">
      <ol className="w-full max-w-md space-y-1.5 sm:space-y-3">
        {lines.map(([Icon, text], i) => (
          <motion.li key={i} initial={reduce ? false : { opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.22, duration: 0.4 }} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-1.5 text-sm font-semibold shadow-sm sm:px-4 sm:py-3 sm:text-base">
            <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full sm:size-8 ${warm && i === 2 ? 'bg-chili-soft text-chili' : 'bg-leaf-soft text-leaf'}`}><Icon className="size-4" strokeWidth={2} /></span>
            {text}
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
