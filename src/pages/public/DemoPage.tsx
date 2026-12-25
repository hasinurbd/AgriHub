/* AgriHub explained to somebody who has a minute: one playable order, what it changes, and a look inside. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, FileText, Languages, MoonStar, Smartphone, Snowflake, WifiOff } from 'lucide-react';
import Story from '../../components/demo/Story';
import { useLots } from '../../components/market/useLots';
import { districtOf } from '../../components/market/places';
import { sampleSignIn } from '../../components/portal/roles';
import { useLanguage } from '../../context/LanguageContext';
import { Reveal } from '../../ui';
import { useMedia, usePageTitle } from '../../ui/hooks';
import { formatNumber } from '../../utils/formatters';

const WIDE = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const H2 = 'display text-balance text-2xl sm:text-4xl';

export default function DemoPage() {
  const { tr } = useLanguage();
  usePageTitle(tr('Demo', 'ডেমো'));
  return (
    <>
      <section className="border-b border-line bg-linear-to-b from-leaf-soft/55 via-surface to-canvas">
        <div className={`${WIDE} pb-14 pt-10 lg:pb-20 lg:pt-14`}>
          <h1 className="display text-balance text-3xl sm:text-5xl">{tr('See AgriHub in one minute', 'এক মিনিটে অ্যাগ্রিহাব')}</h1>
          <p className="mb-7 mt-4 max-w-2xl text-lg leading-relaxed text-ink-2">{tr('Send tomatoes from a field in Bogura to a shop in Dhaka. You play every part.', 'বগুড়ার খেত থেকে ঢাকার দোকানে টমেটো পাঠান। প্রতিটি ভূমিকায় আপনি।')}</p>
          <Story />
        </div>
      </section>
      <Chain />
      <Inside />
      <Facts />
    </>
  );
}

/** Who stands between the farmer and the buyer, the usual way and here. */
function Chain() {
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
function Inside() {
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

function Facts() {
  const { tr, language } = useLanguage();
  const { lots } = useLots();
  const districts = useMemo(() => new Set((lots ?? []).map((l) => districtOf(l.farmLocation)).filter(Boolean)).size, [lots]);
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
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([Icon, title, say], i) => (
          <li key={title}>
            <Reveal delay={(i % 3) * 0.07} className="agri-card flex h-full gap-4 p-5">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-leaf-soft text-leaf"><Icon className="size-5" strokeWidth={1.75} /></span>
              <span><b className="block">{title}</b><span className="text-ink-2">{say}</span></span>
            </Reveal>
          </li>
        ))}
      </ul>
      <div className="mt-10 flex flex-col gap-6 rounded-3xl bg-leaf-soft p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="display text-2xl text-balance">{lots?.length ? tr(`Now look around: ${lots.length} lots from ${districts} districts`, `এবার ঘুরে দেখুন: ${formatNumber(districts, language)} জেলার ${formatNumber(lots.length, language)}টি লট`) : tr('Now look around', 'এবার ঘুরে দেখুন')}</p>
          <p className="mt-2 max-w-xl text-ink-2">{tr('The people, crops and orders on this site are sample data, and no real money moves.', 'এই সাইটের মানুষ, ফসল ও অর্ডার নমুনা তথ্য। আসল টাকা লেনদেন হয় না।')} <Link to="/docs" className="font-semibold text-leaf underline underline-offset-4">{tr('How it is built', 'কীভাবে তৈরি')}</Link></p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/marketplace" className="agri-btn agri-btn-primary agri-btn-lg">{tr('Open the market', 'বাজার খুলুন')}</Link>
          <Link to="/login" className="agri-btn agri-btn-secondary agri-btn-lg">{tr('Try a sample login', 'নমুনা লগইন নিন')}</Link>
        </div>
      </div>
    </section>
  );
}
