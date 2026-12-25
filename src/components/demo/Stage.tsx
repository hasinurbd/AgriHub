/* The front page's demo: one tomato order, from a field in Bogura to a shop in Dhaka, over a live map.
   Scrolling moves the story on; every stop has something to press. Nothing here is saved or sent. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowRight, Banknote, Box, Check, Map as MapIcon, Move3d, MapPin, Pause, Play, RotateCcw, ShoppingBasket, Snowflake, Sprout, TriangleAlert, Truck as Lorry } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import type { ProductItem } from '../../mockData';
import { HoldButton } from '../../ui';
import CropArt from '../../ui/CropArt';
import Photo from '../../ui/Photo';
import { formatCurrency, formatNumber, formatQuantity, formatTemp, formatUnit } from '../../utils/formatters';
import { calculateOrderBreakdown } from '../../utils/pricing';
import { lotTitle } from '../market/names';
import { districtName, districtOf } from '../market/places';
import { STOPS, at, type Pt, type StopId } from '../network/geo';
import { CHAPTERS, ROUTE, pillarHeight, runScene, type Live, type Pin, type Scene } from './scene';

const TARGET = 11;
const CRATE = 20; // kilos
const BEGIN = { price: 45, kilos: 100 };
/** Screens of scrolling each chapter takes, and where they start. The road gets the longest. */
const LENGTH = [0.7, 0.8, 0.8, 1.6, 0.8, 0.6];
const FROM = LENGTH.map((_, i) => LENGTH.slice(0, i).reduce((a, b) => a + b, 0));
const TOTAL = LENGTH.reduce((a, b) => a + b, 0);
/** The part of the road chapter in which the truck moves. */
const SET_OFF = 0.12, ARRIVE = 0.86;
const HERO_STOPS: StopId[] = ['rangpur', 'dinajpur', 'bogura', 'rajshahi', 'natore', 'mymensingh', 'sylhet', 'jashore', 'khulna', 'barishal', 'cumilla', 'chattogram'];

/** Above the tomatoes, a little west of the town. */
const BY_THE_FIELD: Pt = [at('bogura')[0] - 48, at('bogura')[1] - 34];
const VIEW_KEY = 'agrihub_view';
type View = '3d' | 'flat';
function storedView(): string | null {
  try { return localStorage.getItem(VIEW_KEY); } catch { return null; /* storage is blocked */ }
}
/** The view the visitor chose before, or 3D wherever the graphics can carry it. */
function firstView(): View {
  const chosen = storedView();
  if (chosen === 'flat') return 'flat';
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: chosen !== '3d' });
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl ? '3d' : 'flat';
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export default function Stage({ lots }: { lots: ProductItem[] }) {
  const { language, tr } = useLanguage();
  const reduce = !!useReducedMotion();
  const { warmMargin } = useConsoleSettings();
  const [chapter, setChapter] = useState(0);
  const [t, setT] = useState(0);
  const [price, setPrice] = useState(BEGIN.price);
  const [kilos, setKilos] = useState(BEGIN.kilos);
  const [temp, setTemp] = useState(TARGET);
  const [open, setOpen] = useState(false);
  const [wasWarm, setWasWarm] = useState(false);
  const [paid, setPaid] = useState(false);
  const [playing, setPlaying] = useState<'story' | 'road' | null>(null);

  const section = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const pins = useRef(new Set<Pin>()).current;
  const live = useRef<Live>({ s: 0, t: 0, hot: false, paid: false, bn: false, open: false, crates: 5, price: 45, hubs: [], hub: 0 }).current;

  const money = (v: number) => formatCurrency(v, language);
  const n = (v: number) => formatNumber(v, language);
  const amount = formatQuantity(kilos, 'kg', language);
  const bill = useMemo(() => calculateOrderBreakdown({ items: [{ productId: 0, title: '', batchNumber: '', unitPrice: price, unitType: 'kg', quantity: kilos }], deliveryZone: 'dhaka' }), [price, kilos]);
  const hot = temp > TARGET + warmMargin;
  const arrived = t >= 1;
  const settled = paid || chapter === 5;

  live.hot = hot && chapter === 3;
  live.paid = settled;
  live.bn = language === 'bn';
  live.open = open;
  live.crates = Math.round(kilos / CRATE);
  live.price = price;

  /* ---------- Scrolling is the clock ---------- */

  /** Scroll positions of the section's start, and of one story length. */
  const span = () => {
    const el = section.current!, top = el.getBoundingClientRect().top + window.scrollY - 64;
    return { top, len: el.offsetHeight - box.current!.offsetHeight };
  };
  const yOf = useCallback((c: number, f: number) => {
    const { top, len } = span();
    return top + ((FROM[c] + LENGTH[c] * f) / TOTAL) * len;
  }, []);

  useEffect(() => {
    const read = () => {
      const { top, len } = span();
      const run = clamp((window.scrollY - top) / len) * TOTAL;
      let c = CHAPTERS - 1;
      while (c > 0 && run < FROM[c] - 0.001) c--;
      const f = clamp((run - FROM[c]) / LENGTH[c]);
      live.s = c + f;
      live.t = c < 3 ? 0 : c > 3 ? 1 : clamp((f - SET_OFF) / (ARRIVE - SET_OFF));
      setChapter(c);
      setT(Math.round(live.t * 200) / 200);
      scene.current?.redraw();
    };
    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('scroll', read);
      window.removeEventListener('resize', read);
    };
  }, [live]);

  const [view, setView] = useState<View>(firstView);
  const [ready, setReady] = useState(false);
  const chosen = useRef(storedView() === '3d'); // then a slow device keeps what its owner asked for
  useEffect(() => {
    // A canvas keeps the first kind of drawing it is asked for, so every view gets a new one.
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 size-full';
    host.current!.append(canvas);
    let gone = false;
    const flat = () => { if (!gone) setView('flat'); };
    const onReady = () => { if (!gone) setReady(true); };
    if (view === 'flat') { scene.current = runScene(canvas, box.current!, live, pins, reduce); onReady(); }
    else import('./world').then(({ runWorld }) => { if (!gone) scene.current = runWorld(canvas, box.current!, live, pins, reduce, { onLost: flat, onSlow: chosen.current ? undefined : flat, onReady }); }).catch(flat);
    return () => {
      gone = true;
      scene.current?.end();
      scene.current = null;
      canvas.remove();
      setReady(false);
    };
  }, [live, pins, reduce, view]);
  const choose = (v: View) => {
    chosen.current = true;
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage is blocked */ }
  };
  useEffect(() => { scene.current?.redraw(); });

  // Going back to the order starts a new one.
  useEffect(() => {
    if (chapter < 3) { setTemp(TARGET); setWasWarm(false); }
    if (chapter < 4) setPaid(false);
    if (chapter !== 3) setOpen(false);
  }, [chapter]);
  useEffect(() => { if (arrived) setOpen(false); }, [arrived]);
  useEffect(() => { if (hot) setWasWarm(true); }, [hot]);

  // The box warms up while its door is open, and cools down again once it is shut.
  const resting = !open && temp <= TARGET + 0.05;
  useEffect(() => {
    if (chapter !== 3 || resting) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now(), ms = Math.min(200, now - last);
      last = now;
      setTemp((v) => (open ? Math.min(19, v + ms / 500) : Math.max(TARGET, v - ms / 650)));
    }, 60);
    return () => clearInterval(id);
  }, [chapter, open, resting]);

  /* ---------- Moving by itself ---------- */

  const turn = useRef(0); // a new number stops whatever was running
  const halt = useCallback(() => { turn.current++; setPlaying(null); }, []);
  useEffect(() => () => { turn.current++; }, []);

  /** Scrolls to a place in the story. Resolves false when something else took over. */
  const travel = useCallback((y: () => number, ms: number, mine: number, even = false) => new Promise<boolean>((done) => {
    if (reduce || ms < 20) {
      window.scrollTo({ top: y(), behavior: 'instant' });
      return void setTimeout(() => done(turn.current === mine), 60);
    }
    const from = window.scrollY, t0 = performance.now();
    const step = (now: number) => {
      if (turn.current !== mine) return done(false);
      const q = clamp((now - t0) / ms), e = even ? q : q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2;
      window.scrollTo({ top: from + (y() - from) * e, behavior: 'instant' });
      if (q < 1) requestAnimationFrame(step); else done(true);
    };
    requestAnimationFrame(step);
  }), [reduce]);

  const goTo = (c: number) => {
    const mine = ++turn.current;
    setPlaying(null);
    void travel(() => yOf(c, c === 0 ? 0 : c === 3 ? SET_OFF * 0.9 : 0.45), 1100, mine);
  };
  const drive = () => {
    if (playing) return halt();
    const mine = ++turn.current;
    setPlaying('road');
    void travel(() => yOf(3, ARRIVE + 0.01), (1 - live.t) * 7000 + 200, mine, true).then((ok) => ok && setPlaying(null));
  };

  const play = async () => {
    if (playing) return halt();
    const mine = ++turn.current;
    const wait = (ms: number) => new Promise<boolean>((r) => setTimeout(() => r(turn.current === mine), ms));
    setPlaying('story');
    setPrice(BEGIN.price);
    setKilos(BEGIN.kilos);
    if (!(await travel(() => yOf(1, 0.45), 1700, mine)) || !(await wait(900))) return;
    for (let p = BEGIN.price + 1; p <= 52; p++) { setPrice(p); if (!(await wait(170))) return; }
    if (!(await wait(1300)) || !(await travel(() => yOf(2, 0.45), 1700, mine)) || !(await wait(900))) return;
    for (let k = BEGIN.kilos + CRATE; k <= 200; k += CRATE) { setKilos(k); if (!(await wait(360))) return; }
    if (!(await wait(1700)) || !(await travel(() => yOf(3, SET_OFF), 1700, mine)) || !(await wait(700))) return;
    if (!(await travel(() => yOf(3, 0.45), 2800, mine, true))) return;
    setOpen(true);
    if (!(await wait(3600))) return;
    setOpen(false);
    if (!(await wait(1300)) || !(await travel(() => yOf(3, ARRIVE + 0.01), 3000, mine, true)) || !(await wait(900))) return;
    if (!(await travel(() => yOf(4, 0.45), 1300, mine)) || !(await wait(1500))) return;
    setPaid(true);
    if (!(await wait(3300)) || !(await travel(() => yOf(5, 0.8), 1800, mine))) return;
    setPlaying(null);
  };

  // Any scroll, tap or arrow key by the visitor takes over.
  useEffect(() => {
    if (!playing) return;
    const key = (e: KeyboardEvent) => ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(e.key) && !(e.target as HTMLElement).closest?.('[data-play]') && halt();
    const press = (e: Event) => !(e.target as HTMLElement).closest?.('[data-play]') && halt();
    window.addEventListener('wheel', halt, { passive: true });
    window.addEventListener('touchmove', halt, { passive: true });
    window.addEventListener('pointerdown', press);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('wheel', halt);
      window.removeEventListener('touchmove', halt);
      window.removeEventListener('pointerdown', press);
      window.removeEventListener('keydown', key);
    };
  }, [playing, halt]);

  /** Moving the truck by hand moves the page to the same moment. */
  const seek = (to: number) => window.scrollTo({ top: yOf(3, SET_OFF + (ARRIVE - SET_OFF) * clamp(to)), behavior: 'instant' });

  /* ---------- Words and controls ---------- */

  const who = [
    { icon: MapPin, name: tr('Start', 'শুরু') },
    { icon: Sprout, name: tr('Farmer', 'কৃষক') },
    { icon: ShoppingBasket, name: tr('Buyer', 'ক্রেতা') },
    { icon: Lorry, name: tr('Truck', 'ট্রাক') },
    { icon: Banknote, name: tr('Payment', 'টাকা') },
    { icon: Check, name: tr('Done', 'শেষ') }
  ];
  const slider = (id: string, label: string, value: number, shown: string, set: (v: number) => void, min: number, max: number, by: number) => (
    <div>
      <label htmlFor={id} className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">{label}<span className="display text-2xl tabular-nums text-leaf lg:text-4xl">{shown}</span></label>
      <input id={id} type="range" min={min} max={max} step={by} value={value} onChange={(e) => set(Number(e.target.value))} aria-valuetext={shown} className="mt-1 h-11 w-full cursor-ew-resize accent-leaf" />
    </div>
  );
  const row = (k: string, v: string, strong = false) => (
    <div className={`flex items-baseline justify-between gap-4 py-1.5 lg:py-2.5 short:py-1 ${strong ? 'font-bold' : ''}`}><dt className={strong ? '' : 'text-ink-2'}>{k}</dt><dd className="tabular-nums">{v}</dd></div>
  );
  const next = (c: number, ready = true) => (
    <button type="button" onClick={() => goTo(c)} className={`agri-btn ${ready ? 'agri-btn-primary' : 'agri-btn-secondary'}`}>{tr('Next', 'পরের ধাপ')}<ArrowRight aria-hidden className="size-4" /></button>
  );
  const districts = useMemo(() => new Set(lots.map((l) => districtOf(l.farmLocation)).filter(Boolean)).size, [lots]);

  const words: ReactNode[] = [
    <>
      <h1 className="display text-balance text-[2.3rem] leading-[1.06]! sm:text-6xl lg:text-[4.4rem] short:text-3xl lg:short:text-6xl">
        {tr('Fresh crops, straight from the', 'তাজা ফসল, সরাসরি')} <span className="text-leaf">{tr('farmer', 'কৃষকের কাছ থেকে')}</span>
      </h1>
      <p className="max-w-lg text-ink-2 sm:text-lg lg:text-xl lg:leading-relaxed short:text-sm lg:short:text-lg tiny:hidden">{tr('Follow one order of tomatoes from a field in Bogura to a shop in Dhaka. You play every part, and it takes a minute.', 'বগুড়ার খেত থেকে ঢাকার দোকান পর্যন্ত এক চালান টমেটোর সঙ্গে চলুন। প্রতিটি ভূমিকায় আপনি, সময় লাগবে এক মিনিট।')}</p>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" data-play onClick={() => void play()} className="agri-btn agri-btn-primary agri-btn-lg"><Play aria-hidden className="size-5 fill-current" />{tr('Play it for me', 'আমাকে চালিয়ে দেখান')}</button>
        <Link to="/marketplace" className="agri-btn agri-btn-secondary agri-btn-lg">{tr('Go to the market', 'বাজারে যান')}</Link>
      </div>
      <button type="button" onClick={() => goTo(1)} className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink-2 hover:text-ink short:text-sm"><ArrowDown aria-hidden className="size-4 motion-safe:animate-bounce" />{tr('or scroll and play it yourself', 'অথবা স্ক্রল করে নিজেই চালান')}</button>
    </>,
    <>
      <h2 className={HEAD}>{tr('You are the farmer. Set your price.', 'আপনি কৃষক। দাম ঠিক করুন।')}</h2>
      <p className={SAY}>{tr('No middleman decides it for you. Move the slider and watch the tag in the field.', 'মাঝখানে কেউ ঠিক করে দেয় না। স্লাইডার সরান, খেতের ট্যাগে দাম বদলাবে।')}</p>
      {slider('demo-price', tr('Price per kilo', 'কেজি প্রতি দাম'), price, money(price), setPrice, 30, 80, 1)}
      {next(2)}
    </>,
    <>
      <h2 className={HEAD}>{tr('You run a shop in Dhaka. Order some.', 'ঢাকায় আপনার দোকান। অর্ডার দিন।')}</h2>
      <p className={`${SAY} max-lg:hidden`}>{tr(`The farmer asks ${money(price)} a kilo, and that is what you pay for the tomatoes.`, `কৃষক চান কেজিতে ${money(price)}, টমেটোর জন্য আপনি ঠিক সেটাই দেন।`)}</p>
      {slider('demo-kilos', tr('How much?', 'কতটুকু?'), kilos, amount, setKilos, CRATE, 400, CRATE)}
      <dl className="divide-y divide-line border-y border-line max-sm:text-sm">
        {row(tr('Tomatoes', 'টমেটো'), money(bill.subtotal))}
        {row(tr('Delivery and 5% VAT', 'ডেলিভারি ও ৫% ভ্যাট'), money(bill.shipping + bill.tax))}
        {row(tr('You pay', 'আপনি দেন'), money(bill.grandTotal), true)}
      </dl>
      {next(3)}
    </>,
    <>
      <h2 className={HEAD}>{tr('You drive the truck. Keep it cold.', 'আপনি ট্রাক চালান। ঠান্ডা রাখুন।')}</h2>
      <p className={SAY}>{tr(`Tomatoes should travel at ${formatTemp(TARGET, 'en')}. Scroll, or drag the truck along the road. Then leave its door open and see what happens.`, `টমেটো ${formatTemp(TARGET, 'bn')}-এ থাকার কথা। স্ক্রল করুন, বা ট্রাকটি রাস্তা ধরে টানুন। তারপর দরজা খোলা রেখে দেখুন।`)}</p>
      <label className="block">
        <span className="sr-only">{tr('Where the truck is', 'ট্রাক কোথায়')}</span>
        <input type="range" min={0} max={100} value={Math.round(t * 100)} onChange={(e) => { halt(); seek(Number(e.target.value) / 100); }} aria-valuetext={tr(`${Math.round(t * ROUTE.km)} of ${ROUTE.km} km`, `${n(ROUTE.km)} কিমির ${n(Math.round(t * ROUTE.km))}`)} className="h-11 w-full cursor-ew-resize accent-leaf" />
      </label>
      <div className="flex flex-wrap gap-2">
        {arrived
          ? <button type="button" onClick={() => seek(0)} className="agri-btn agri-btn-secondary"><RotateCcw aria-hidden className="size-4" />{tr('Drive it again', 'আবার চালান')}</button>
          : <button type="button" data-play onClick={drive} className="agri-btn agri-btn-primary">{playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}{playing ? tr('Stop the truck', 'ট্রাক থামান') : tr('Start the truck', 'ট্রাক ছাড়ুন')}</button>}
        <button type="button" data-play={playing === 'road' ? '' : undefined} aria-pressed={open} disabled={arrived} onClick={() => setOpen(!open)} className="agri-btn agri-btn-secondary">{open ? tr('Close the door', 'দরজা বন্ধ করুন') : tr('Leave the door open', 'দরজা খোলা রাখুন')}</button>
        {arrived && next(4)}
      </div>
      <p role="status" className={`flex min-h-14 short:min-h-10 items-center gap-3 text-pretty font-semibold max-sm:text-sm ${hot ? 'text-chili' : 'text-leaf'}`}>
        {hot ? <TriangleAlert aria-hidden className="size-5 shrink-0" /> : <Snowflake aria-hidden className="size-5 shrink-0" />}
        {hot
          ? tr('Too warm! The buyer, the driver and AgriHub all see this warning.', 'বেশি গরম! ক্রেতা, চালক ও অ্যাগ্রিহাব সবাই এই সতর্কতা দেখেন।')
          : arrived ? tr('Arrived in Dhaka.', 'ঢাকায় পৌঁছেছে।')
          : wasWarm ? tr('Cooling down again. The warm reading stays on the record.', 'আবার ঠান্ডা হচ্ছে। গরম হওয়ার কথা হিসাবে লেখা থাকে।')
          : tr('Cold enough. The buyer can follow it live.', 'ঠিকমতো ঠান্ডা। ক্রেতা সরাসরি দেখতে পান।')}
      </p>
    </>,
    <>
      <h2 className={HEAD}>{settled ? tr('The farmer has the money.', 'টাকা কৃষকের হাতে।') : tr('At the shop door. Hand them over.', 'দোকানের দরজায়। বুঝিয়ে দিন।')}</h2>
      <p className={SAY}>{settled
        ? tr(`${money(bill.subtotal)} went back up the road to Bogura. That is the full price the farmer asked for.`, `${money(bill.subtotal)} বগুড়ায় ফিরে গেছে। কৃষক যে দাম চেয়েছিলেন, পুরোটাই।`)
        : tr(`Until now the ${money(bill.grandTotal)} was only held. Once the tomatoes are checked at the door, press and hold.`, `এতক্ষণ ${money(bill.grandTotal)} শুধু আটকে রাখা ছিল। দরজায় টমেটো দেখে নেওয়ার পর চেপে ধরে রাখুন।`)}</p>
      {settled
        ? <p role="status" className="flex min-h-12 items-center gap-3 font-semibold text-leaf"><Check aria-hidden className="size-5" />{tr('Delivered. The farmer has been paid.', 'পৌঁছে গেছে। কৃষক টাকা পেয়েছেন।')}</p>
        : <HoldButton ms={900} onConfirm={() => setPaid(true)} className="w-full text-center! sm:max-w-sm">{tr('Hold to hand over the tomatoes', 'টমেটো বুঝিয়ে দিতে চেপে ধরুন')}</HoldButton>}
      {next(5, settled)}
    </>,
    <>
      <h2 className={HEAD}>{tr('One order. Everybody saw the same thing.', 'একটি অর্ডার। সবাই একই হিসাব দেখলেন।')}</h2>
      <ol className="divide-y divide-line border-y border-line max-sm:text-sm">
        {([
          [Sprout, tr(`Farmer set ${money(price)} a kilo`, `কৃষক দাম দিলেন কেজি ${money(price)}`)],
          [ShoppingBasket, tr(`Shop ordered ${amount}`, `দোকান নিল ${amount}`)],
          [wasWarm ? TriangleAlert : Snowflake, wasWarm ? tr('The load got warm, and it was written down', 'পণ্য গরম হয়েছিল, সেটি লেখা আছে') : tr(`Stayed cold for ${ROUTE.km} km`, `${n(ROUTE.km)} কিমি ঠান্ডা ছিল`)],
          [Banknote, tr(`Farmer received ${money(bill.subtotal)}`, `কৃষক পেলেন ${money(bill.subtotal)}`)]
        ] as const).map(([Icon, text], i) => (
          <li key={i} className="flex items-center gap-3 py-2 font-semibold lg:py-3 short:py-1.5"><Icon aria-hidden className={`size-5 shrink-0 ${wasWarm && i === 2 ? 'text-chili' : 'text-leaf'}`} strokeWidth={1.9} />{text}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Link to="/marketplace" className="agri-btn agri-btn-primary">{tr('Open the real market', 'আসল বাজার খুলুন')}</Link>
        <button type="button" onClick={() => { setPrice(BEGIN.price); setKilos(BEGIN.kilos); goTo(1); }} className="agri-btn agri-btn-secondary"><RotateCcw aria-hidden className="size-4" />{tr('Start again', 'আবার শুরু')}</button>
      </div>
    </>
  ];

  return (
    <section ref={section} id="top" data-theme="dark" data-stage aria-label={tr('AgriHub in one minute', 'এক মিনিটে অ্যাগ্রিহাব')} className="relative bg-canvas text-ink" style={{ height: `calc(${100 + TOTAL * 100}svh - 4rem)` }}>
      <div ref={box} className="sticky top-16 h-[calc(100svh-4rem)] touch-pan-y [--words:max(53%,21.75rem)] overflow-hidden">
        <div ref={host} aria-hidden className={`absolute inset-0 ${view === '3d' ? 'cursor-grab' : ''}`} />
        <p className="sr-only">{tr('A map of Bangladesh with trucks on the roads to Dhaka.', 'বাংলাদেশের মানচিত্র, ঢাকার পথে ট্রাক চলছে।')}</p>

        <HubPins lots={lots} pins={pins} live={live} show={ready && (chapter === 0 || chapter === 5)} still={reduce} deep={view === '3d'} />

        <Pinned pins={pins} at={view === '3d' ? BY_THE_FIELD : at('bogura')} card up={view === '3d' ? 0.4 : 0} show={ready && chapter === 1}>
          <div data-theme="light" className={`${view === '3d' ? 'w-max sm:w-52' : 'w-40 sm:w-64'} overflow-hidden rounded-2xl bg-surface text-ink shadow-2xl`}>
            <div className={view === '3d' ? 'max-sm:hidden sm:h-24 short:hidden' : 'h-[min(10rem,13svh)] sm:h-[min(10rem,24svh)]'}><CropArt title="Red Tomatoes" eager /></div>
            <div className="px-3.5 py-2.5 sm:p-4">
              <p className="font-bold leading-tight">{tr('Red tomatoes', 'লাল টমেটো')}</p>
              <p className="text-sm text-ink-2 max-sm:hidden">{tr('Bogura. Picked this morning', 'বগুড়া। আজ সকালে তোলা')}</p>
              <p className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap"><motion.span key={price} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.18 }} className="display text-xl tabular-nums text-leaf sm:text-3xl">{money(price)}</motion.span><span className="text-sm text-ink-2">{tr('a kilo', 'কেজি')}</span></p>
            </div>
          </div>
        </Pinned>
        <Pinned pins={pins} at={at('dhaka')} card show={ready && view === 'flat' && chapter === 2}><Crates count={Math.round(kilos / CRATE)} /></Pinned>
        <Pinned pins={pins} at="money" show={ready && chapter === 4}>
          <span className="flex -translate-x-1/2 -translate-y-[170%] items-center gap-1.5 whitespace-nowrap rounded-full bg-bright px-4 py-2 font-bold text-night shadow-xl"><Banknote aria-hidden className="size-5" />{settled ? money(bill.subtotal) : tr(`${money(bill.grandTotal)}, held`, `${money(bill.grandTotal)}, আটকে রাখা`)}</span>
        </Pinned>
        <Pinned pins={pins} at="truck" show={ready && chapter === 3} press>
          <span
            aria-hidden
            data-truck
            onPointerDown={(e) => { halt(); e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId) && scene.current) seek(scene.current.nearest(e.clientX, e.clientY)); }}
            className="block size-16 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full active:cursor-grabbing"
          />
        </Pinned>

        <Gauge show={chapter === 3} temp={temp} hot={hot} open={open} />

        {/* the words stand on the dark side of the picture */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(var(--words)+3.5rem)] bg-linear-to-t from-canvas from-80% via-canvas/85 via-90% to-transparent to-100% side:h-full side:bg-linear-to-r side:from-canvas/95 side:from-25% side:via-canvas/60 side:via-42% side:to-transparent side:to-58%" />
        <div className="pointer-events-none absolute inset-0 mx-auto w-full max-w-7xl">
          {words.map((w, i) => (
            <div
              key={i}
              data-words
              inert={i !== chapter}
              className={`absolute inset-x-0 bottom-0 flex h-(--words) flex-col justify-start px-4 pt-3 short:pt-1 transition-[opacity,transform,filter] duration-500 ease-out motion-reduce:transition-none sm:px-6 side:inset-y-0 side:h-auto side:w-[46%] side:justify-center side:pt-0 lg:px-8 ${i === chapter ? 'pointer-events-auto opacity-100' : `opacity-0 blur-[6px] ${i < chapter ? '-translate-y-10' : 'translate-y-10'}`}`}
            >
              {i > 0 && <p className="mb-1.5 flex items-center gap-2 font-bold text-leaf max-sm:text-sm lg:mb-3 short:mb-0.5 tiny:hidden">{(({ icon: Icon, name }) => <><Icon aria-hidden className="size-5" strokeWidth={1.9} />{name}</>)(who[i])}</p>}
              <div className="flex flex-col items-start gap-2.5 short:gap-1.5 [&>div:not(.flex)]:w-full [&>dl]:w-full [&>label]:w-full [&>ol]:w-full lg:gap-5 lg:short:gap-3">{w}</div>
            </div>
          ))}
        </div>

        <nav aria-label={tr('Steps', 'ধাপ')} className="absolute inset-x-4 top-0 side:inset-x-auto side:right-5 side:top-1/2 side:-translate-y-1/2">
          <ol className="flex gap-1.5 side:flex-col side:gap-0">
            {who.map((w, i) => (
              <li key={i} className="flex-1">
                <button type="button" aria-current={i === chapter ? 'step' : undefined} onClick={() => goTo(i)} className="group flex h-8 w-full items-center justify-end gap-3 side:h-10">
                  <span className={`text-sm font-semibold transition-opacity max-lg:sr-only ${i === chapter ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`}>{w.name}</span>
                  <span aria-hidden className={`h-[3px] w-full origin-right rounded-full transition-[background-color,transform] duration-300 side:w-7 ${i === chapter ? 'bg-bright' : i < chapter ? 'bg-bright/50 side:scale-x-50' : 'bg-ink/25 group-hover:bg-ink/60 side:scale-x-50'}`} />
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className={`absolute z-10 flex flex-col items-end gap-1 transition-opacity duration-300 right-3 bottom-[calc(var(--words)+0.25rem)] side:bottom-auto side:right-5 side:top-4 ${chapter === 0 || chapter === 5 ? '' : 'invisible opacity-0'}`}>
          <button type="button" data-play onClick={() => choose(view === '3d' ? 'flat' : '3d')} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-sm font-semibold backdrop-blur-sm transition-colors hover:border-bright hover:text-leaf">
            {view === '3d' ? <MapIcon aria-hidden className="size-4" /> : <Box aria-hidden className="size-4" />}{view === '3d' ? tr('Flat map', 'সমতল মানচিত্র') : tr('3D map', '৩ডি মানচিত্র')}
          </button>
        </div>
        {view === '3d' && <p aria-hidden className={`pointer-events-none absolute flex items-center gap-2 text-sm text-ink-2 transition-opacity duration-500 max-lg:hidden side:bottom-5 side:left-[47%] tiny:hidden ${ready && chapter === 0 ? '' : 'opacity-0'}`}><Move3d className="size-4" />{tr('Drag to turn the country, tap it to ruffle the crop', 'টেনে দেশটি ঘোরান, চাপ দিলে ফসল দুলবে')}</p>}

        <AnimatePresence>
          {playing === 'story' && (
            <motion.button type="button" data-play onClick={halt} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="agri-btn agri-btn-secondary absolute right-4 top-9 shadow-lg lg:bottom-6 lg:left-1/2 lg:right-auto lg:top-auto lg:-translate-x-1/2"><Pause aria-hidden className="size-4" />{tr('Pause and take over', 'থামান, নিজে চালান')}</motion.button>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

const HEAD = 'display text-balance text-2xl leading-[1.12]! sm:text-4xl lg:text-[3.2rem] short:text-xl lg:short:text-4xl';
const SAY = 'max-w-lg text-ink-2 max-sm:text-[15px] max-sm:leading-snug lg:text-lg lg:leading-relaxed short:text-sm lg:short:text-base tiny:hidden';

/* ---------- Things pinned to the map ---------- */

function Pinned({ pins, at: where, card, up, show, press, children }: { pins: Set<Pin>; at: Pin['at']; card?: boolean; up?: number; show: boolean; press?: boolean; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const key = String(where);
  useEffect(() => {
    const pin: Pin = { el: el.current!, at: where, card, up };
    pins.add(pin);
    return () => { pins.delete(pin); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, key, card, up]);
  return (
    <div ref={el} className={`absolute left-0 top-0 z-10 will-change-transform ${show && press ? '' : 'pointer-events-none'}`}>
      <div className={`transition-[opacity,scale] duration-300 motion-reduce:transition-none ${show ? 'opacity-100' : 'invisible scale-90 opacity-0'}`}>{children}</div>
    </div>
  );
}

/** Districts to tap on the opening map: what is on sale there right now. */
function HubPins({ lots, pins, live, show: wanted, still, deep }: { lots: ProductItem[]; pins: Set<Pin>; live: Live; show: boolean; still: boolean; deep: boolean }) {
  const { language, tr } = useLanguage();
  const places = useMemo(() => HERO_STOPS.flatMap((id) => {
    const here = lots.filter((l) => districtOf(l.farmLocation) === STOPS[id].en).sort((a, b) => b.harvestDate.localeCompare(a.harvestDate));
    return here.length ? [{ id, here }] : [];
  }), [lots]);
  const [on, setOn] = useState(0);
  const [mine, setMine] = useState(false); // the visitor chose; stop showing them round
  const [formed, setFormed] = useState(still); // the grains need a moment to become a map
  useEffect(() => { const id = setTimeout(() => setFormed(true), 1700); return () => clearTimeout(id); }, []);
  const show = wanted && formed;

  useEffect(() => {
    if (mine || still || !show || places.length < 2) return;
    const id = setInterval(() => setOn((v) => (v + 1) % places.length), 3400);
    return () => clearInterval(id);
  }, [mine, still, show, places.length]);

  live.hubs = useMemo(() => places.map(({ id, here }) => ({ at: at(id), n: here.length })), [places]);
  live.hub = on % Math.max(1, places.length);
  const p = places[live.hub];
  if (!p) return null;
  const lot = p.here[0], name = STOPS[p.id].en;
  return (
    <>
      {places.map(({ id, here }, i) => (
        <Pinned key={id} pins={pins} at={at(id)} up={deep ? pillarHeight(here.length) : 0} show={show} press>
          <button
            type="button"
            aria-pressed={i === on}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') { setOn(i); setMine(true); } }}
            onFocus={() => { setOn(i); setMine(true); }}
            onClick={() => { setOn(i); setMine(true); }}
            aria-label={tr(`${STOPS[id].en}: ${here.length} on sale`, `${STOPS[id].bn}: ${formatNumber(here.length, 'bn')}টি বিক্রিতে`)}
            className="group grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
          >
            <span aria-hidden className={`rounded-full border-2 border-canvas transition-all duration-300 ${i === on ? 'size-5 bg-grain' : 'size-3.5 bg-ink group-hover:bg-grain'}`} />
          </button>
        </Pinned>
      ))}
      <Pinned key={`card-${p.id}`} pins={pins} at={at(p.id)} card up={deep ? pillarHeight(p.here.length) + 0.06 : 0} show={show} press>
        <Link data-theme="light" to={`/marketplace?district=${encodeURIComponent(name)}`} className="flex w-56 items-center gap-2.5 rounded-2xl bg-surface p-1.5 pr-3 text-ink shadow-2xl transition-transform hover:-translate-y-0.5 sm:w-72 sm:gap-3 sm:p-2">
          <span className="size-11 shrink-0 overflow-hidden rounded-xl sm:size-16"><CropArt title={lot.title} category={lot.category} imageUrl={lot.imageUrl} /></span>
          <span className="min-w-0 leading-snug">
            <span className="block truncate font-bold max-sm:text-sm">{lotTitle(lot.title, language)}</span>
            <span className="block whitespace-nowrap text-ink-2 max-sm:text-xs sm:text-sm">{districtName(name, language)}, <b className="text-leaf">{formatCurrency(lot.unitPrice, language)}</b> / {formatUnit(lot.unitType || 'kg', language)}</span>
            <span className="block text-sm font-semibold text-leaf max-sm:sr-only">{tr(p.here.length === 1 ? 'See this lot' : `See ${p.here.length} lots here`, p.here.length === 1 ? 'লটটি দেখুন' : `এখানকার ${formatNumber(p.here.length, 'bn')}টি লট দেখুন`)}</span>
          </span>
        </Link>
      </Pinned>
    </>
  );
}

function Gauge({ show, temp, hot, open }: { show: boolean; temp: number; hot: boolean; open: boolean }) {
  const { language, tr } = useLanguage();
  const fill = clamp((temp - 6) / 14);
  return (
    <div className={`pointer-events-none absolute right-4 top-10 z-10 flex items-center gap-3 rounded-2xl border bg-surface/90 p-3 short:p-2 backdrop-blur-sm transition-[opacity,border-color] duration-300 lg:right-40 lg:top-10 lg:gap-4 lg:p-5 ${show ? 'opacity-100' : 'invisible opacity-0'} ${hot ? 'border-chili' : 'border-line'}`}>
      <span aria-hidden className="relative block h-14 w-3 overflow-hidden rounded-full bg-sunken lg:h-24 lg:w-4">
        <span className={`absolute inset-0 origin-bottom rounded-full transition-colors duration-300 ${hot ? 'bg-chili' : 'bg-river'}`} style={{ transform: `scaleY(${fill})` }} />
      </span>
      <span>
        <span className="block text-sm text-ink-2 short:sr-only">{tr('Inside the truck', 'ট্রাকের ভেতরে')}</span>
        <span className={`display block min-w-[4.6rem] text-2xl tabular-nums lg:min-w-[7rem] lg:text-4xl ${hot ? 'text-chili' : ''}`}>{formatNumber(temp, language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°C</span>
        <span className="block text-sm text-ink-2 short:sr-only">{open ? tr('Door open', 'দরজা খোলা') : tr('Door shut', 'দরজা বন্ধ')}</span>
      </span>
    </div>
  );
}

/** Twenty kilos to a crate, stacked from the ground up. */
function Crates({ count }: { count: number }) {
  const { tr } = useLanguage();
  return (
    <div className="w-60 sm:w-80 lg:w-96 tiny:w-56">
      <div className="mx-auto mb-2 h-[9.5svh] w-36 overflow-hidden rounded-xl border-2 border-surface shadow-2xl sm:mb-3 sm:h-40 sm:w-72 sm:rounded-2xl short:hidden"><Photo name="step-order" alt={tr('A market stall in Dhaka', 'ঢাকার বাজারের একটি দোকান')} sizes="288px" className="object-[50%_35%]" /></div>
      <div role="img" aria-label={tr(`${count} ${count === 1 ? 'crate' : 'crates'}`, `${formatNumber(count, 'bn')}টি ক্রেট`)}>
      <div aria-hidden className="flex flex-wrap-reverse justify-center gap-x-1 gap-y-0.5 sm:gap-x-1.5 sm:gap-y-1 tiny:gap-x-0.5 tiny:gap-y-0.5">
        <AnimatePresence>
          {Array.from({ length: count }, (_, i) => (
            <motion.svg key={i} viewBox="0 0 80 54" initial={{ opacity: 0, y: -46 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }} className="block w-[18.5%]">
              {[14, 31, 49, 66].map((x, k) => <circle key={x} cx={x} cy={k % 2 ? 15 : 18} r="11" fill={k % 2 ? '#ef4444' : '#dc2626'} />)}
              {[14, 31, 49, 66].map((x, k) => <path key={x} d={`M${x - 4},${(k % 2 ? 15 : 18) - 9}l4,3 4,-3-1,5h-6z`} fill="#22c55e" />)}
              <rect x="1.5" y="20" width="77" height="32" rx="4" fill="#d97706" />
              <path d="M5 30.5h70M5 41.5h70" stroke="#92400e" strokeWidth="2.5" />
              <path d="M12 20v32M68 20v32" stroke="#b45309" strokeWidth="5" />
            </motion.svg>
          ))}
        </AnimatePresence>
      </div>
      </div>
    </div>
  );
}
