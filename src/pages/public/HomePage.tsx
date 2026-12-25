import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Banknote, Carrot, Cherry, Droplets, LayoutGrid, Milk, Play, ShoppingCart, Sprout, Truck, Wheat } from 'lucide-react';
import CropSearch from '../../components/home/CropSearch';
import LotCard from '../../components/market/LotCard';
import { districtOf } from '../../components/market/places';
import { useLots } from '../../components/market/useLots';
import { useCart } from '../../context/CartContext';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { INITIAL_LOGISTICS, type ProductItem } from '../../mockData';
import Photo from '../../ui/Photo';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber, formatTemp } from '../../utils/formatters';

const WIDE = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const H2 = 'display text-balance text-2xl sm:text-4xl';
const TRUCK = INITIAL_LOGISTICS[0];

export default function HomePage() {
  usePageTitle('');
  const { lots } = useLots();
  const onSale = useMemo(() => (lots ?? []).filter((l) => l.quantityAvailable > 0), [lots]);
  return (
    <>
      <Hero lots={onSale} />
      <OnSale lots={onSale} ready={lots !== undefined} />
      <Steps />
      <Start />
    </>
  );
}

function Hero({ lots }: { lots: ProductItem[] }) {
  const { tr, language } = useLanguage();
  const districts = new Set(lots.map((l) => districtOf(l.farmLocation)).filter(Boolean)).size;
  const n = (v: number) => formatNumber(v, language);
  const quick: [string, string][] = [[tr('Tomato', 'টমেটো'), 'tomato'], [tr('Rice', 'চাল'), 'rice'], [tr('Guava', 'পেয়ারা'), 'guava'], [tr('Milk', 'দুধ'), 'milk']];
  return (
    <section className="border-b border-line bg-linear-to-b from-leaf-soft/55 via-surface to-canvas">
      <div className={`${WIDE} grid items-center gap-10 pb-14 pt-10 sm:pt-14 lg:grid-cols-12 lg:gap-12 lg:pb-20`}>
        <div className="lg:col-span-6">
          <h1 className="display text-balance text-[2.35rem] leading-[1.12] sm:text-5xl lg:text-[3.4rem]">
            {tr('Fresh crops, straight from the', 'তাজা ফসল, সরাসরি')} <span className="text-leaf">{tr('farmer', 'কৃষকের কাছ থেকে')}</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-2">
            {tr('Buy by the kilo from farms across Bangladesh. A cold truck brings it to your door.', 'সারা বাংলাদেশের খামার থেকে কেজি দরে কিনুন। ঠান্ডা ট্রাকে পৌঁছে যাবে আপনার দরজায়।')}
          </p>
          <div className="mt-7 max-w-xl"><CropSearch lots={lots} /></div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-3">{tr('Popular:', 'জনপ্রিয়:')}</span>
            {quick.map(([label, q]) => (
              <Link key={q} to={`/marketplace?q=${q}`} className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface px-3.5 font-semibold transition-colors hover:border-bright hover:bg-leaf-soft hover:text-leaf">{label}</Link>
            ))}
          </div>
          <Link to="/demo" className="agri-btn agri-btn-secondary mt-7"><Play aria-hidden className="size-4 fill-current text-leaf" />{tr('See how it works in one minute', 'এক মিনিটে দেখে নিন')}</Link>
          {lots.length > 0 && (
            <p className="mt-5 text-ink-2">
              {language === 'bn'
                ? <><b className="text-ink">{n(districts)}টি জেলা</b> থেকে <b className="text-ink">{n(lots.length)}টি লট</b> এখন বিক্রিতে</>
                : <><b className="text-ink">{n(lots.length)} lots</b> on sale now, from <b className="text-ink">{n(districts)} districts</b></>}
            </p>
          )}
        </div>
        <div className="relative lg:col-span-6">
          <div className="aspect-[5/4] overflow-hidden rounded-3xl border-4 border-surface shadow-xl">
            <Photo name="hero" eager sizes="(min-width: 1024px) 50vw, 100vw" alt={tr('A vegetable seller weighs an order for a customer', 'সবজি বিক্রেতা ক্রেতার জন্য সবজি ওজন করছেন')} />
          </div>
          <Link to={`/track/${TRUCK.trackingCode}`} className="agri-card agri-card-interactive absolute -bottom-6 left-4 right-4 flex items-center gap-3 p-3.5 shadow-lg sm:left-6 sm:right-auto sm:pr-5">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-leaf-soft text-leaf"><Truck className="size-5" strokeWidth={1.75} /></span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-bold"><span aria-hidden className="pulse-dot size-2 rounded-full bg-bright" />{tr('Tomatoes on the way to Dhaka', 'টমেটো ঢাকার পথে')}</span>
              <span className="block text-sm text-ink-2">{tr(`${formatTemp(TRUCK.currentTempCelsius, 'en')} inside. Follow this truck`, `ভেতরে ${formatTemp(TRUCK.currentTempCelsius, 'bn')}। ট্রাকটি দেখুন`)}</span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

const KINDS = [
  ['Vegetables', Carrot], ['Fruits & Berries', Cherry], ['Grains & Cereals', Wheat], ['Dairy & Cold Chain', Milk], ['Oils & Seeds', Droplets]
] as const;

function OnSale({ lots, ready }: { lots: ProductItem[]; ready: boolean }) {
  const { tr, language } = useLanguage();
  const { cartItems, addToCart } = useCart();
  const { lowStock } = useConsoleSettings();
  const [kind, setKind] = useState('');
  const [hot, setHot] = useState<number | null>(null);
  const onAdd = useCallback((lot: ProductItem, q: number) => addToCart(lot, q), [addToCart]);

  // One lot of each crop, freshest first; "All" takes turns between the kinds so it shows a bit of everything.
  const shown = useMemo(() => {
    const crops = new Map<string, ProductItem>();
    for (const l of [...lots].sort((a, b) => b.harvestDate.localeCompare(a.harvestDate))) {
      const crop = l.title.replace(/\s+—\s+Lot \d+$/, '');
      if (!crops.has(crop)) crops.set(crop, l);
    }
    const all = [...crops.values()];
    if (kind) return all.filter((l) => l.category === kind).slice(0, 8);
    const rows = KINDS.map(([k]) => all.filter((l) => l.category === k));
    const mixed = Array.from({ length: 8 }, (_, i) => rows.flatMap((r) => r[i] ?? [])).flat();
    return [...mixed, ...all.filter((l) => !mixed.includes(l))].slice(0, 8);
  }, [lots, kind]);

  const tab = (id: string, label: string, Icon: typeof Carrot) => (
    <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${kind === id ? 'border-leaf bg-leaf text-on-leaf' : 'border-line bg-surface hover:border-bright hover:text-leaf'}`}>
      <Icon aria-hidden className="size-4" strokeWidth={1.9} />{label}
    </button>
  );
  return (
    <section aria-labelledby="sale-h" className={`${WIDE} py-14 lg:py-20`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="sale-h" className={H2}>{tr('Fresh this week', 'এ সপ্তাহের তাজা পণ্য')}</h2>
        <Link to="/marketplace" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-leaf underline-offset-4 hover:underline">{tr('See the whole market', 'পুরো বাজার দেখুন')}<ArrowRight aria-hidden className="size-4" strokeWidth={2} /></Link>
      </div>
      <div className="-mx-4 mt-6 flex gap-2 relative overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {tab('', tr('All', 'সব'), LayoutGrid)}
        {KINDS.map(([k, Icon]) => tab(k, translateCategoryName(k, language), Icon))}
      </div>
      {!ready ? (
        <div aria-hidden className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-sunken" />)}</div>
      ) : shown.length ? (
        <ul className="-mx-4 mt-6 flex snap-x scroll-px-4 gap-4 relative overflow-x-auto px-4 pb-2 [scrollbar-width:none] max-sm:*:w-[74vw] max-sm:*:shrink-0 max-sm:*:snap-start sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((l) => <LotCard key={l.id} lot={l} hot={hot === l.id} inCart={cartItems.find((c) => c.productId === l.id)?.quantity ?? 0} lowStock={lowStock} onHot={setHot} onAdd={onAdd} />)}
          </AnimatePresence>
        </ul>
      ) : (
        <p role="status" className="mt-6 rounded-2xl bg-sunken px-5 py-10 text-center text-ink-2">{tr('Nothing of this kind is on sale right now.', 'এই ধরনের কিছু এখন বিক্রিতে নেই।')}</p>
      )}
    </section>
  );
}

function Steps() {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const [at, setAt] = useState(0);
  const steps = [
    { icon: Sprout, photo: 'step-farm', title: tr('The farmer lists the harvest', 'কৃষক ফসল তোলেন ও জানান'), say: tr('Price, amount and harvest date, set by the person who grew it.', 'দাম, পরিমাণ ও তোলার তারিখ, যিনি ফলিয়েছেন তিনিই ঠিক করেন।') },
    { icon: ShoppingCart, photo: 'step-order', title: tr('You order what you need', 'আপনি দরকার মতো অর্ডার দেন'), say: tr('Pay by bKash, bank or cash on delivery.', 'বিকাশ, ব্যাংক বা ক্যাশ অন ডেলিভারিতে টাকা দিন।') },
    { icon: Truck, photo: 'step-truck', title: tr('A cold truck brings it', 'ঠান্ডা ট্রাকে পৌঁছে যায়'), say: tr('See where it is and how cold it is, all the way.', 'কোথায় আছে, কত ঠান্ডা, পুরো পথ দেখুন।') },
    { icon: Banknote, photo: 'step-paid', title: tr('The farmer gets paid', 'কৃষক টাকা পান'), say: tr('Your money is released once the goods have arrived.', 'পণ্য পৌঁছালে তবেই আপনার টাকা ছাড়া হয়।') }
  ];
  return (
    <section aria-labelledby="how-h" className="border-y border-line bg-sunken">
      <div className={`${WIDE} py-14 lg:py-20`}>
        <h2 id="how-h" className={H2}>{tr('How it works', 'যেভাবে চলে')}</h2>
        <div className="mt-8 grid gap-6 lg:grid-cols-2 lg:gap-10">
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={s.photo}>
                <button type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition-[background-color,border-color,box-shadow] duration-200 sm:p-5 ${i === at ? 'border-bright bg-surface shadow-[var(--lift)]' : 'border-transparent hover:bg-surface'}`}>
                  <span aria-hidden className={`grid size-12 shrink-0 place-items-center rounded-xl transition-colors ${i === at ? 'bg-leaf text-on-leaf' : 'bg-leaf-soft text-leaf'}`}><s.icon className="size-5" strokeWidth={1.75} /></span>
                  <span>
                    <span className="block font-bold sm:text-lg">{s.title}</span>
                    <span className="mt-0.5 block text-ink-2">{s.say}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="relative overflow-hidden rounded-3xl bg-leaf-soft lg:min-h-64 max-lg:-order-1 max-lg:aspect-[16/10]">
            <AnimatePresence initial={false}>
              <motion.div key={at} className="absolute inset-0" initial={reduce ? false : { opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
                <Photo name={steps[at].photo} sizes="(min-width: 1024px) 50vw, 100vw" />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

function Start() {
  const { tr } = useLanguage();
  const doors = [
    { to: '/marketplace', photo: 'start-buy', title: tr('I want to buy', 'আমি কিনতে চাই'), say: tr('For shops, restaurants and homes.', 'দোকান, রেস্তোরাঁ ও ঘরের জন্য।'), go: tr('Go to the market', 'বাজারে যান') },
    { to: '/register?role=farmer', photo: 'start-sell', title: tr('I want to sell', 'আমি বেচতে চাই'), say: tr('Put your harvest in front of buyers.', 'ক্রেতার কাছে আপনার ফসল তুলে ধরুন।'), go: tr('Join as a farmer', 'কৃষক হিসেবে যোগ দিন') },
    { to: '/register?role=supplier', photo: 'start-drive', title: tr('I have a truck', 'আমার ট্রাক আছে'), say: tr('Pick up loads that go your way.', 'আপনার পথের লোড তুলে নিন।'), go: tr('Join as a carrier', 'পরিবহনকারী হিসেবে যোগ দিন') }
  ];
  return (
    <section aria-labelledby="start-h" className={`${WIDE} py-14 lg:py-20`}>
      <h2 id="start-h" className={H2}>{tr('Where do you want to start?', 'কোথা থেকে শুরু করবেন?')}</h2>
      <ul className="mt-8 grid gap-4 md:grid-cols-3">
        {doors.map((d) => (
          <li key={d.to}>
            <Link to={d.to} className="agri-card agri-card-interactive group flex h-full flex-col overflow-hidden">
              <span className="block aspect-[16/10] overflow-hidden"><Photo name={d.photo} sizes="(min-width: 768px) 33vw, 100vw" className="transition-transform duration-500 group-hover:scale-105" /></span>
              <span className="flex flex-1 flex-col p-5">
                <span className="text-xl font-bold">{d.title}</span>
                <span className="mt-1 text-ink-2">{d.say}</span>
                <span className="mt-4 inline-flex items-center gap-1.5 font-semibold text-leaf">{d.go}<ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" strokeWidth={2} /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
