import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { LayoutGrid, Rows3, Search, SlidersHorizontal, X } from 'lucide-react';
import type { ProductItem } from '../../mockData';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { matching, NO_FILTERS, readFilters, sorted, writeFilters, type Filters, type Sort } from '../../components/market/filters';
import DistrictMap from '../../components/market/DistrictMap';
import Ledger from '../../components/market/Ledger';
import LotCard from '../../components/market/LotCard';
import PriceRange from '../../components/market/PriceRange';
import { farmOf } from '../../components/market/names';
import { districtName, districtOf } from '../../components/market/places';
import { useLots } from '../../components/market/useLots';
import '../../components/market/market.css';
import { Dialog, EmptyState } from '../../ui';
import { useMedia, usePageTitle } from '../../ui/hooks';
import { formatCurrency, formatNumber } from '../../utils/formatters';

const FIRST = 24;

export default function MarketplacePage() {
  const { language, tr } = useLanguage();
  const { cartItems, addToCart } = useCart();
  const { lowStock } = useConsoleSettings();
  const { lots, categories, refreshing, problem, reload } = useLots();
  const [params, setParams] = useSearchParams();
  const desktop = useMedia('(min-width: 1024px)');
  usePageTitle(tr('Market', 'বাজার'));
  const n = (v: number) => formatNumber(v, language);

  /* The address is the state, so a filtered market can be shared, and Back undoes a filter. */
  // The router applies an address a moment later; `ahead` holds it until then, so controls answer at once.
  const [ahead, setAhead] = useState<URLSearchParams | null>(null);
  const address = ahead ?? params;
  const latest = useRef(address);
  latest.current = address;
  useEffect(() => setAhead(null), [params]);
  const filters = useMemo(() => readFilters(address), [address]);
  const set = useCallback((change: Partial<Filters>, replace = false) => {
    const next = writeFilters(latest.current, change);
    if (next.toString() === latest.current.toString()) return;
    latest.current = next;
    setAhead(next);
    setParams(next, { replace, preventScrollReset: true });
  }, [setParams]);
  // A drag is one step in the history, however many values it passes through.
  const dragging = useRef(0);
  const slide = useCallback((change: Partial<Filters>) => {
    set(change, Date.now() - dragging.current < 1200);
    dragging.current = Date.now();
  }, [set]);

  const [typed, setTyped] = useState(filters.q);
  const lastSent = useRef(filters.q);
  useEffect(() => {
    // Back, a footer link or "clear": the box follows the address. Its own typing does not.
    if (filters.q !== lastSent.current) {
      lastSent.current = filters.q;
      setTyped(filters.q);
    }
  }, [filters.q]);
  useEffect(() => {
    if (typed === lastSent.current) return;
    const t = window.setTimeout(() => {
      const fresh = lastSent.current === '';
      lastSent.current = typed;
      set({ q: typed }, !fresh);
    }, 180);
    return () => window.clearTimeout(t);
  }, [typed, set]);

  const shownFilters = useDeferredValue(filters);
  const list = useMemo(() => sorted(matching(lots ?? [], shownFilters), shownFilters.sort), [lots, shownFilters]);
  const base = useMemo(() => matching(lots ?? [], shownFilters, 'category'), [lots, shownFilters]);
  const forPrice = useMemo(() => (lots ?? []).filter((l) => l.quantityAvailable > 0), [lots]);
  const districts = useMemo(() => {
    const by = new Map<string, number>();
    for (const lot of matching(lots ?? [], shownFilters, 'district')) {
      const d = districtOf(lot.farmLocation);
      if (d) by.set(d, (by.get(d) ?? 0) + 1);
    }
    return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [lots, shownFilters]);
  const selling = useMemo(() => (lots ?? []).filter((l) => l.quantityAvailable > 0), [lots]);
  const farms = useMemo(() => new Set(selling.map((l) => farmOf(l.farmerName, 'en').farm || l.farmerName)).size, [selling]);

  /* Two-way hover: a card lights its district; a district lights its cards. */
  const [hotLot, setHotLot] = useState<number | null>(null);
  const [hotDistrict, setHotDistrict] = useState<string | null>(null);
  const lit = (lot: ProductItem) => lot.id === hotLot || (hotDistrict !== null && districtOf(lot.farmLocation) === hotDistrict);
  const mapHot = hotDistrict ?? (hotLot !== null ? districtOf(lots?.find((l) => l.id === hotLot)?.farmLocation) : null);

  const cart = useMemo(() => new Map(cartItems.map((i) => [i.productId, i.quantity])), [cartItems]);
  // Cards are memoised; this keeps their "add" from changing on every cart update.
  const addRef = useRef(addToCart);
  addRef.current = addToCart;
  const add = useCallback((lot: ProductItem, q: number) => addRef.current(lot, q), []);

  const [all, setAll] = useState(false);
  const key = address.toString();
  useEffect(() => setAll(false), [key]);
  const visible = all ? list : list.slice(0, FIRST);

  const [sheet, setSheet] = useState(false);
  useEffect(() => { if (desktop) setSheet(false); }, [desktop]);
  const clear = () => {
    setTyped('');
    lastSent.current = '';
    set(NO_FILTERS);
  };

  const category = categories.find((c) => filters.category && c.name.toLowerCase().includes(filters.category.toLowerCase()));
  const chips: [string, Partial<Filters>][] = [
    ...(filters.q ? [[`“${filters.q}”`, { q: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.category ? [[translateCategoryName(category?.name ?? filters.category, language), { category: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.district ? [[districtName(filters.district, language), { district: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.organic ? [[tr('Organic', 'অর্গানিক'), { organic: false }] as [string, Partial<Filters>]] : []),
    ...(filters.min !== null ? [[tr(`From ${formatCurrency(filters.min, 'en')}`, `${formatCurrency(filters.min, 'bn')} থেকে`), { min: null }] as [string, Partial<Filters>]] : []),
    ...(filters.max !== null ? [[tr(`Up to ${formatCurrency(filters.max, 'en')}`, `${formatCurrency(filters.max, 'bn')} পর্যন্ত`), { max: null }] as [string, Partial<Filters>]] : []),
    ...(filters.fresh !== null ? [[filters.fresh === 0 ? tr('Harvested today', 'আজ তোলা') : tr(`Last ${filters.fresh} days`, `গত ${n(filters.fresh)} দিন`), { fresh: null }] as [string, Partial<Filters>]] : []),
    ...(filters.sold ? [[tr('With sold-out lots', 'শেষ হওয়া লটসহ'), { sold: false }] as [string, Partial<Filters>]] : [])
  ];

  const sorts: Record<Sort, string> = {
    fresh: tr('Freshest first', 'সবচেয়ে তাজা'),
    price_asc: tr('Lowest price', 'কম দাম আগে'),
    price_desc: tr('Highest price', 'বেশি দাম আগে'),
    stock: tr('Most in stock', 'বেশি মজুত আগে'),
    expiry: tr('Best before, soonest', 'মেয়াদ আগে শেষ')
  };

  const controls = (
    <div className="space-y-7">
      <div>
        <DistrictMap className="h-80 lg:h-[21rem]" counts={districts} selected={filters.district} hot={mapHot} onHot={setHotDistrict} onSelect={(d) => set({ district: d })} />
        <label className="mt-2 flex items-center gap-3 text-sm">
          <span className="shrink-0 font-semibold">{tr('District', 'জেলা')}</span>
          <select value={filters.district} onChange={(e) => set({ district: e.target.value })} className="agri-input">
            <option value="">{tr('All districts', 'সব জেলা')}</option>
            {[...new Set([...districts.map(([d]) => d), ...(filters.district ? [filters.district] : [])])].sort().map((d) => <option key={d} value={d}>{districtName(d, language)} ({n(districts.find(([x]) => x === d)?.[1] ?? 0)})</option>)}
          </select>
        </label>
      </div>

      <div role="group" aria-label={tr('Category', 'ধরন')} className="border-t border-line">
        {[{ id: 0, name: '' }, ...categories].map((c) => {
          const on = c.name ? c === category : !filters.category;
          const count = c.name ? base.filter((l) => l.category.toLowerCase() === c.name.toLowerCase()).length : base.length;
          return (
            <button key={c.id} type="button" aria-pressed={on} onClick={() => set({ category: c.name })} className={`rounded-lg flex min-h-11 w-full items-center justify-between gap-3 border-b border-line pr-2 text-left text-[15px] transition-[padding,background-color] duration-200 hover:bg-sunken hover:pl-3 ${on ? 'bg-leaf-soft pl-3 font-semibold text-leaf' : ''}`}>
              <span>{c.name ? translateCategoryName(c.name, language) : tr('Everything', 'সব পণ্য')}</span>
              <span className="font-mono text-sm tabular-nums">{n(count)}</span>
            </button>
          );
        })}
      </div>

      <label className="block text-[15px]">
        <span className="mb-1.5 block font-semibold">{tr('Harvested', 'কবে তোলা')}</span>
        <select value={filters.fresh ?? ''} onChange={(e) => set({ fresh: e.target.value ? Number(e.target.value) : null })} className="agri-input">
          <option value="">{tr('Any time', 'যেকোনো সময়')}</option>
          {[...new Set([1, 3, 7, 14, ...(filters.fresh === null ? [] : [filters.fresh])])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d === 0 ? tr('Today', 'আজ') : d === 1 ? tr('Since yesterday', 'গতকাল থেকে') : tr(`In the last ${d} days`, `গত ${n(d)} দিনে`)}</option>)}
        </select>
      </label>

      <PriceRange lots={forPrice} min={filters.min} max={filters.max} onChange={(min, max) => slide({ min, max })} />

      <div className="text-[15px]">
        <Check on={filters.organic} onChange={(v) => set({ organic: v })}>{tr('Organic only', 'শুধু অর্গানিক')}</Check>
        <Check on={filters.sold} onChange={(v) => set({ sold: v })}>{tr('Show sold-out lots too', 'শেষ হওয়া লটও দেখান')}</Check>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <header>
        <h1 className="display text-balance text-3xl sm:text-5xl">
          {tr('The market', 'বাজার')}
        </h1>
        <p className="mt-3 max-w-2xl text-[1.05rem] leading-relaxed text-ink-2">
          {lots
            ? tr(`${selling.length} lots from ${farms} farms. Each farm sets its own price.`, `${n(farms)}টি খামারের ${n(selling.length)}টি লট। দাম ঠিক করে খামার নিজেই।`)
            : tr('Each farm sets its own price.', 'দাম ঠিক করে খামার নিজেই।')}
        </p>
      </header>

      {problem === 'unreadable' && !lots ? (
        <div className="mt-12"><EmptyState title={tr('The market did not open', 'বাজার খোলা যায়নি')} action={<button type="button" onClick={reload} className="agri-btn agri-btn-primary">{tr('Try again', 'আবার চেষ্টা করুন')}</button>}>{tr('Your browser is blocking saved data for this site, or it is full. Allow it and try again.', 'ব্রাউজার এই সাইটের তথ্য রাখতে দিচ্ছে না, অথবা জায়গা নেই। অনুমতি দিয়ে আবার চেষ্টা করুন।')}</EmptyState></div>
      ) : !lots ? (
        <Loading />
      ) : (
        <>
          <div className="mt-10 grid gap-x-10 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
            {desktop && <aside aria-label={tr('Filters', 'ফিল্টার')} className="sticky top-20 max-h-[calc(100dvh-6rem)] self-start overflow-y-auto overscroll-contain pb-4 pr-1">{controls}</aside>}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <label className="relative min-w-0 flex-1 basis-full sm:basis-60">
                  <span className="sr-only">{tr('Search the market', 'বাজারে খুঁজুন')}</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" strokeWidth={1.75} aria-hidden />
                  <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} enterKeyHint="search" placeholder={tr('Crop, farm, district or batch', 'ফসল, খামার, জেলা বা ব্যাচ')} className="agri-input pl-10! [&::-webkit-search-cancel-button]:hidden" />
                  {typed && <button type="button" onClick={() => setTyped('')} aria-label={tr('Clear the search', 'খোঁজা মুছুন')} className="rounded-xl absolute right-0 top-0 grid size-11 place-items-center text-ink-3 hover:text-ink"><X className="size-4" strokeWidth={1.75} /></button>}
                </label>
                {!desktop && <button type="button" onClick={() => setSheet(true)} className="agri-btn agri-btn-secondary"><SlidersHorizontal className="size-4" strokeWidth={1.75} />{tr('Filters', 'ফিল্টার')}{chips.length > 0 && ` (${n(chips.length)})`}</button>}
                <label className="min-w-0 flex-1 sm:flex-none">
                  <span className="sr-only">{tr('Sort by', 'সাজান')}</span>
                  <select value={filters.sort} onChange={(e) => set({ sort: e.target.value as Sort })} className="agri-input">
                    {(Object.keys(sorts) as Sort[]).map((s) => <option key={s} value={s}>{sorts[s]}</option>)}
                  </select>
                </label>
                <div role="group" aria-label={tr('View', 'দেখার ধরন')} className="rounded-xl flex border border-line bg-surface">
                  {([['grid', LayoutGrid, tr('Cards', 'কার্ড')], ['ledger', Rows3, tr('Table', 'তালিকা')]] as const).map(([v, Icon, label]) => (
                    <button key={v} type="button" aria-pressed={filters.view === v} aria-label={label} title={label} onClick={() => set({ view: v })} className={`rounded-lg grid size-[42px] place-items-center ${filters.view === v ? 'bg-leaf text-on-leaf' : 'text-ink-2 hover:bg-sunken'}`}><Icon className="size-[18px]" strokeWidth={1.75} /></button>
                  ))}
                </div>
              </div>

              <div className="mt-3 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-2">
                <p role="status" className="mr-2 text-[15px] font-semibold tabular-nums">{list.length === 1 ? tr('1 lot', '১টি লট') : tr(`${list.length} lots`, `${n(list.length)}টি লট`)}</p>
                {chips.map(([label, off]) => (
                  <button key={label} type="button" onClick={() => { if ('q' in off) setTyped(''); set(off); }} aria-label={tr(`Remove filter: ${label}`, `ফিল্টার সরান: ${label}`)} className="rounded-lg group/chip relative inline-flex h-8 max-w-60 items-center gap-1.5 bg-leaf-soft px-2.5 text-sm font-semibold text-leaf after:absolute after:-inset-y-1.5 after:inset-x-0 hover:bg-leaf hover:text-on-leaf"><span className="truncate">{label}</span><X className="size-3.5 shrink-0" strokeWidth={2} /></button>
                ))}
                {chips.length > 0 && <button type="button" onClick={clear} className="min-h-11 px-2 text-sm font-semibold text-ink-2 underline underline-offset-4 hover:text-ink">{tr('Clear all', 'সব মুছুন')}</button>}
                {refreshing && <span className="ml-auto text-sm text-ink-3">{tr('Checking for new lots…', 'নতুন লট দেখা হচ্ছে…')}</span>}
                {problem === 'stale' && <span role="status" className="ml-auto text-sm text-grain">{tr('Showing the last saved prices.', 'শেষবারের দাম দেখানো হচ্ছে।')} <button type="button" onClick={reload} className="min-h-11 font-semibold underline underline-offset-4">{tr('Try again', 'আবার চেষ্টা করুন')}</button></span>}
              </div>

              <div className="mt-3">
                {list.length === 0 ? (
                  <EmptyState title={lots.length ? tr('No lot matches all of that', 'এর সাথে কোনো লট মেলে না') : tr('Nothing on sale yet', 'এখনও কিছু বিক্রিতে নেই')} action={lots.length ? <button type="button" onClick={clear} className="agri-btn agri-btn-primary">{tr('Clear all filters', 'সব ফিল্টার মুছুন')}</button> : undefined}>
                    {lots.length ? tr('Take one filter off above, or start again.', 'ওপর থেকে একটি ফিল্টার সরান, অথবা নতুন করে শুরু করুন।') : tr('Lots appear here as soon as a farm lists them.', 'খামার লট দিলেই এখানে দেখা যাবে।')}
                  </EmptyState>
                ) : filters.view === 'ledger' ? (
                  <Ledger lots={visible} hot={lit} cart={cart} sort={filters.sort} onSort={(sort) => set({ sort })} onHot={setHotLot} onAdd={add} />
                ) : (
                  <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {visible.map((lot, i) => <LotCard key={lot.id} lot={lot} wide={i === 0 && visible.length > 2} hot={lit(lot)} inCart={cart.get(lot.id) ?? 0} lowStock={lowStock} onHot={setHotLot} onAdd={add} />)}
                    </AnimatePresence>
                  </ul>
                )}
                {list.length > visible.length && <div className="mt-8 flex justify-center"><button type="button" onClick={() => setAll(true)} className="agri-btn agri-btn-secondary agri-btn-lg">{tr(`Show all ${list.length} lots`, `সব ${n(list.length)}টি লট দেখান`)}</button></div>}
              </div>
            </div>
          </div>
        </>
      )}

      <Dialog open={sheet} onClose={() => setSheet(false)} title={tr('Filters', 'ফিল্টার')} side footer={<div className="flex gap-2">{chips.length > 0 && <button type="button" onClick={clear} className="agri-btn agri-btn-secondary">{tr('Clear all', 'সব মুছুন')}</button>}<button type="button" onClick={() => setSheet(false)} className="agri-btn agri-btn-primary flex-1">{list.length === 1 ? tr('Show 1 lot', '১টি লট দেখান') : tr(`Show ${list.length} lots`, `${n(list.length)}টি লট দেখান`)}</button></div>}>
        {controls}
      </Dialog>
    </div>
  );
}

function Check({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 hover:text-leaf">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-[18px] accent-leaf" />
      {children}
    </label>
  );
}

function Loading() {
  const { tr } = useLanguage();
  return (
    <div role="status" className="mt-10">
      <span className="sr-only">{tr('Opening the market…', 'বাজার খোলা হচ্ছে…')}</span>
      <div aria-hidden className="animate-pulse motion-reduce:animate-none">
                <div className="grid gap-4 sm:grid-cols-2 lg:ml-[20rem] xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-96 rounded-2xl bg-sunken" />)}</div>
      </div>
    </div>
  );
}
