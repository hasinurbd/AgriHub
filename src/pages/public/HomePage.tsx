/* The front page: the demo first, then what it changes, the desks, and what is on sale. */
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { ArrowRight, Carrot, Cherry, Droplets, LayoutGrid, Milk, Wheat } from 'lucide-react';
import { Chain, Facts, Inside, Pause } from '../../components/demo/More';
import Stage from '../../components/demo/Stage';
import CropSearch from '../../components/home/CropSearch';
import LotCard from '../../components/market/LotCard';
import { useLots } from '../../components/market/useLots';
import { useCart } from '../../context/CartContext';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import type { ProductItem } from '../../mockData';
import Photo from '../../ui/Photo';
import { usePageTitle } from '../../ui/hooks';

const WIDE = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const H2 = 'display text-balance text-2xl sm:text-4xl';

export default function HomePage() {
  usePageTitle('');
  const { lots } = useLots();
  const onSale = useMemo(() => (lots ?? []).filter((l) => l.quantityAvailable > 0), [lots]);
  return (
    <>
      <Stage lots={onSale} />
      <Pause />
      <Chain />
      <Inside />
      <OnSale lots={onSale} ready={lots !== undefined} />
      <Start />
      <Facts />
    </>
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
    if (kind) return all.filter((l) => l.category === kind).slice(0, 4);
    const rows = KINDS.map(([k]) => all.filter((l) => l.category === k));
    const mixed = Array.from({ length: 8 }, (_, i) => rows.flatMap((r) => r[i] ?? [])).flat();
    return [...mixed, ...all.filter((l) => !mixed.includes(l))].slice(0, 4);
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
        <div className="w-full max-w-md sm:order-3 lg:order-none lg:flex-1"><CropSearch lots={lots} /></div>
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
