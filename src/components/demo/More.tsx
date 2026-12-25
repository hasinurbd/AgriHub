/* What follows the demo on the front page: a pause, what changes, the four desks and the short facts. */
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowRight, FileText, Languages, MoonStar, Smartphone, Snowflake, WifiOff } from 'lucide-react';
import { sampleSignIn } from '../portal/roles';
import { useLanguage } from '../../context/LanguageContext';
import Photo from '../../ui/Photo';
import { useMedia } from '../../ui/hooks';

const WIDE = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const H2 = 'display text-balance text-2xl sm:text-4xl';

/** One sentence that lights up word by word as it is scrolled past. */
export function Pause() {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const box = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ['start 0.75', 'end 0.85'] });
  const lit = useMotionValue(2);
  const words = tr('The farmer knows the price. The buyer knows the farm. And nobody has to ask where the truck is.', 'কৃষক জানেন দাম কত। ক্রেতা জানেন কোন খেতের। আর ট্রাক কোথায়, কাউকে জিজ্ঞেস করতে হয় না।').split(' ');
  return (
    <section ref={box} data-theme="dark" data-stage className="relative overflow-hidden bg-canvas text-ink">
      <div aria-hidden className="absolute inset-0 opacity-60"><Photo name="hero" /></div>
      <div aria-hidden className="absolute inset-0 bg-linear-to-b from-canvas via-canvas/60 to-canvas/80" />
      <div className={`${WIDE} relative py-28 lg:py-44`}>
        <p className="display max-w-5xl text-balance text-3xl leading-[1.2]! sm:text-5xl lg:text-6xl">
          {words.map((w, i) => <Word key={`${i}-${w}`} at={reduce ? lit : scrollYProgress} from={i / words.length} to={(i + 1.5) / words.length}>{w}</Word>)}
        </p>
      </div>
    </section>
  );
}

function Word({ at, from, to, children }: { at: MotionValue<number>; from: number; to: number; children: string }) {
  // Read through a function: a native scroll timeline would drop back to the first value at the end.
  const opacity = useTransform(at, (v) => 0.22 + 0.78 * Math.min(1, Math.max(0, (v - from) / (to - from))));
  return <><motion.span style={{ opacity }}>{children}</motion.span>{' '}</>;
}

/** Who stands between the farmer and the buyer, the usual way and here. */
export function Chain() {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const [here, setHere] = useState(false);
  const farmer = tr('Farmer', 'কৃষক'), buyer = tr('Buyer', 'ক্রেতা');
  const hands = here
    ? [farmer, tr('AgriHub truck', 'অ্যাগ্রিহাব ট্রাক'), buyer]
    : [farmer, tr('Village trader', 'ফড়িয়া'), tr('Wholesaler', 'বেপারি'), tr('Commission agent', 'আড়তদার'), tr('Retailer', 'খুচরা বিক্রেতা'), buyer];
  const says = here
    ? [tr('The farmer sets the price', 'দাম ঠিক করেন কৃষক'), tr('The buyer sees who grew it, and when it was picked', 'কে ফলিয়েছেন, কবে তোলা, ক্রেতা দেখতে পান'), tr('The temperature is written down on the road', 'পথের তাপমাত্রা লেখা থাকে'), tr('Money is held until the goods arrive', 'পণ্য না পৌঁছানো পর্যন্ত টাকা আটকে থাকে')]
    : [tr('Each hand adds its own cut', 'প্রতি হাতে দাম বাড়ে'), tr('The farmer rarely learns the final price', 'শেষ দাম কত, কৃষক প্রায়ই জানেন না'), tr('Nobody writes down how warm it got', 'পথে কত গরম হলো, কেউ লিখে রাখে না'), tr('Payment can take days', 'টাকা পেতে কয়েক দিন লেগে যায়')];
  const tab = (on: boolean, label: string) => (
    <button type="button" aria-pressed={here === on} onClick={() => setHere(on)} className={`relative min-h-11 rounded-full px-5 font-semibold transition-colors ${here === on ? 'text-on-leaf' : 'text-ink-2 hover:text-ink'}`}>
      {here === on && <motion.span layoutId={reduce ? undefined : 'chain-tab'} className="absolute inset-0 rounded-full bg-leaf" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
      <span className="relative">{label}</span>
    </button>
  );
  return (
    <section aria-labelledby="chain-h" className={`${WIDE} py-14 lg:py-20`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h2 id="chain-h" className={H2}>{tr('What changes', 'কী বদলায়')}</h2>
        <div className="flex rounded-full border border-line bg-surface p-1">{tab(false, tr('The usual way', 'এখন যেমন'))}{tab(true, tr('With AgriHub', 'অ্যাগ্রিহাবে'))}</div>
      </div>
      <ol className="mt-8 flex flex-col md:min-h-24 md:flex-row md:items-center md:gap-0">
        <AnimatePresence mode="popLayout" initial={false}>
          {hands.map((h, i) => {
            const end = i === 0 || i === hands.length - 1;
            return (
              <motion.li key={h} layout={!reduce} initial={reduce ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? undefined : { opacity: 0, scale: 0.6 }} transition={{ duration: 0.4 }} className="flex items-center max-md:flex-col md:flex-1 md:last:flex-none">
                <span className={`rounded-2xl border px-4 py-3 text-center font-bold max-md:w-64 ${end || here ? 'border-leaf bg-leaf text-on-leaf' : 'border-line bg-surface text-ink-2'}`}>{h}</span>
                {i < hands.length - 1 && <span aria-hidden className={`border-dashed max-md:h-5 max-md:border-l-2 md:mx-2 md:h-0 md:flex-1 md:border-t-2 ${here ? 'border-bright' : 'border-ink-3/50'}`} />}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
      <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
        {says.map((s, i) => (
          <motion.li key={s} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.3 }} className={`rounded-2xl p-4 font-semibold ${here ? 'bg-leaf-soft text-leaf' : 'bg-chili-soft text-chili'}`}>{s}</motion.li>
        ))}
      </ul>
    </section>
  );
}

/** Pictures of the four desks, taken from this site. */
export function Inside() {
  const { tr, language } = useLanguage();
  const reduce = useReducedMotion();
  const phone = useMedia('(max-width: 639px)');
  const [at, setAt] = useState(0);
  const desks = [
    { shot: 'farmer', name: tr('Farmer', 'কৃষক'), say: tr('Puts crops on sale, confirms orders, books a truck and sees what has been paid.', 'ফসল বিক্রিতে দেন, অর্ডার নিশ্চিত করেন, ট্রাক ডাকেন, কত টাকা পেলেন দেখেন।'), to: sampleSignIn('farmer') },
    { shot: 'buyer', name: tr('Buyer', 'ক্রেতা'), say: tr('Follows every order and its temperature, downloads invoices, orders the same again.', 'প্রতিটি অর্ডার ও তাপমাত্রা দেখেন, ইনভয়েস নামান, একই অর্ডার আবার দেন।'), to: sampleSignIn('buyer') },
    { shot: 'carrier', name: tr('Carrier', 'পরিবহনকারী'), say: tr('Takes open loads and writes down each stop with its temperature.', 'খোলা লোড নেন, প্রতিটি থামা ও তাপমাত্রা লেখেন।'), to: sampleSignIn('supplier') },
    { shot: 'console', name: tr('Administrator', 'অ্যাডমিন'), say: tr('Sees all orders, trucks, members and reports in one console.', 'সব অর্ডার, ট্রাক, সদস্য ও রিপোর্ট এক জায়গায় দেখেন।'), to: '/admin/login' }
  ];
  const d = desks[at];
  return (
    <section aria-labelledby="inside-h" className="border-y border-line bg-sunken">
      <div className={`${WIDE} py-14 lg:py-20`}>
        <h2 id="inside-h" className={H2}>{tr('A desk for everyone', 'সবার জন্য আলাদা ডেস্ক')}</h2>
        <div className="-mx-4 mt-6 flex gap-2 relative overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {desks.map((x, i) => <button key={x.shot} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-11 shrink-0 rounded-full border px-5 text-sm font-semibold transition-colors ${i === at ? 'border-leaf bg-leaf text-on-leaf' : 'border-line bg-surface hover:border-bright hover:text-leaf'}`}>{x.name}</button>)}
        </div>
        <div className="mt-6 grid items-center gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-12">
          <div className="relative aspect-[39/50] overflow-hidden rounded-2xl border border-line bg-surface shadow-lg sm:aspect-[16/10]">
            <AnimatePresence initial={false}>
              <motion.img
                key={`${d.shot}-${language}-${phone}`}
                src={`/photos/desks/${d.shot}-${language}${phone ? '-phone' : ''}.webp`}
                alt={tr(`The ${d.name.toLowerCase()} desk`, `${d.name} ডেস্ক`)}
                loading="lazy"
                initial={reduce ? false : { opacity: 0, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="absolute inset-0 size-full object-cover object-top"
              />
            </AnimatePresence>
          </div>
          <div aria-live="polite">
            <h3 className="text-xl font-bold">{d.name}</h3>
            <p className="mt-2 text-[1.05rem] leading-relaxed text-ink-2">{d.say}</p>
            <Link to={d.to} className="agri-btn agri-btn-secondary mt-5">{tr('Try this desk', 'এই ডেস্ক খুলে দেখুন')}<ArrowRight aria-hidden className="size-4" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Facts() {
  const { tr } = useLanguage();
  const facts = [
    [Languages, tr('English and Bangla', 'বাংলা ও ইংরেজি'), tr('Every page, invoice and message, in both.', 'প্রতিটি পাতা, ইনভয়েস ও বার্তা দুই ভাষায়।')],
    [Smartphone, tr('Made for phones', 'ফোনের জন্য তৈরি'), tr('Works in the browser, with nothing to install.', 'ব্রাউজারেই চলে, কিছু নামাতে হয় না।')],
    [WifiOff, tr('Weak signal is fine', 'দুর্বল নেটেও চলে'), tr('If the line drops, your entries wait on the device.', 'নেট চলে গেলেও লেখা ডিভাইসে থেকে যায়।')],
    [Snowflake, tr('Cold chain on record', 'ঠান্ডার হিসাব থাকে'), tr('Each stop and its temperature can be checked later.', 'প্রতিটি থামা ও তাপমাত্রা পরেও দেখা যায়।')],
    [FileText, tr('Invoices as PDF', 'পিডিএফ ইনভয়েস'), tr('For every order, with VAT and delivery shown.', 'প্রতিটি অর্ডারে, ভ্যাট ও ডেলিভারিসহ।')],
    [MoonStar, tr('Light and dark', 'আলো ও অন্ধকার থিম'), tr('Readable in the sun and at night.', 'রোদে ও রাতে সমান পড়া যায়।')]
  ] as const;
  return (
    <section aria-labelledby="facts-h" className={`${WIDE} py-14 lg:py-20`}>
      <h2 id="facts-h" className={H2}>{tr('Good to know', 'জেনে রাখুন')}</h2>
      <ul className="mt-6 grid gap-x-10 border-t border-line sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([Icon, title, say]) => (
          <li key={title} className="flex gap-4 border-b border-line py-5">
            <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-leaf" strokeWidth={1.75} />
            <span><b className="block">{title}</b><span className="text-ink-2">{say}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
