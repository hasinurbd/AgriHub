import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { Check, ChevronRight, Link2 } from 'lucide-react';
import type { ProductItem } from '../../mockData';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { offlineDb } from '../../lib/offlineDb';
import { isWarm, linesOf } from '../../lib/orderFlow';
import { calculateOrderBreakdown, DELIVERY_FEES } from '../../utils/pricing';
import { daysSince, formatCurrency, formatDate, formatNumber, formatQuantity, formatTemp, formatUnit, toBanglaDigits } from '../../utils/formatters';
import { useRecords } from '../../components/portal/records';
import RouteMap, { usePlayedProgress } from '../../components/network/RouteMap';
import CountryMap, { MapLabel, useScale } from '../../components/network/CountryMap';
import { etaText, progressOf, readingsOf, routeOf, RUN_STATUS, type Run } from '../../components/network/run';
import TempTrace from '../../components/network/TempTrace';
import FreeDelivery from '../../components/market/FreeDelivery';
import { lotPath, useAge } from '../../components/market/LotCard';
import { farmOf, lotTitle, placeText } from '../../components/market/names';
import { districtName, districtOf, placeXY } from '../../components/market/places';
import QtyStepper, { firstQty } from '../../components/market/QtyStepper';
import Totals from '../../components/market/Totals';
import { useLots } from '../../components/market/useLots';
import { CropArt } from '../../ui/CropArt';
import { Chip, EmptyState, Reveal } from '../../ui';
import { useMedia, usePageTitle } from '../../ui/hooks';
import { pastSellBy } from '../../lib/orderFlow';

export default function LotPage() {
  const { batch = '' } = useParams();
  const { language, tr } = useLanguage();
  const { lots, refreshing, problem, reload } = useLots(true);
  const want = batch.trim().toLowerCase();
  const lot = lots?.find((l) => l.batchNumber.toLowerCase() === want) ?? lots?.find((l) => String(l.id) === want);
  usePageTitle(lot ? lotTitle(lot.title, language) : tr('Lot', 'লট'));

  if (lot && lots) return <Lot key={lot.id} lot={lot} lots={lots.filter((l) => !pastSellBy(l))} />;
  if ((!lots || refreshing) && problem !== 'unreadable') {
    return (
      <div role="status" className="mx-auto max-w-7xl animate-pulse px-4 py-10 motion-reduce:animate-none sm:px-6 lg:px-8">
        <span className="sr-only">{tr('Opening the lot…', 'লট খোলা হচ্ছে…')}</span>
        <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr]"><div className="aspect-[4/3] bg-sunken" /><div className="h-96 bg-sunken" /></div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
      {problem === 'unreadable' ? (
        <EmptyState page title={tr('This lot did not open', 'লটটি খোলা যায়নি')} action={<button type="button" onClick={reload} className="agri-btn agri-btn-primary">{tr('Try again', 'আবার চেষ্টা করুন')}</button>}>{tr('Your browser is blocking saved data for this site, or it is full.', 'ব্রাউজার এই সাইটের তথ্য রাখতে দিচ্ছে না, অথবা জায়গা নেই।')}</EmptyState>
      ) : (
        <EmptyState
          page
          title={tr('No lot has that batch number', 'এই ব্যাচ নম্বরের কোনো লট নেই')}
          action={<><Link to="/marketplace" className="agri-btn agri-btn-primary">{tr('See every lot', 'সব লট দেখুন')}</Link><Link to="/track" className="agri-btn agri-btn-secondary">{tr('Track an order', 'অর্ডার ট্র্যাক করুন')}</Link></>}
        >
          <span className="break-all font-mono text-sm">{batch}</span><br />
          {tr('Check the number on the crate or invoice. The farm may also have taken the lot off sale.', 'ক্রেট বা ইনভয়েসের নম্বরটি মিলিয়ে দেখুন। খামার লটটি তুলেও নিতে পারে।')}
        </EmptyState>
      )}
    </div>
  );
}

function Lot({ lot, lots }: { lot: ProductItem; lots: ProductItem[] }) {
  const { language, tr } = useLanguage();
  const { cartItems, addToCart, openOrderCheckout, deliveryZone, setDeliveryZone } = useCart();
  const { lowStock } = useConsoleSettings();
  const age = useAge();
  const left = lot.quantityAvailable, past = pastSellBy(lot), soldOut = left <= 0 || past, unit = lot.unitType || 'kg';
  const inCart = cartItems.find((i) => i.productId === lot.id)?.quantity ?? 0;
  const [wanted, setWanted] = useState(() => firstQty(unit, left));
  const qty = Math.max(1, Math.min(wanted, left || 1));
  const price = useMemo(
    () => calculateOrderBreakdown({ items: [{ productId: lot.id, title: lot.title, batchNumber: lot.batchNumber, unitPrice: lot.unitPrice, unitType: unit, quantity: qty }], deliveryZone }),
    [lot, qty, unit, deliveryZone]
  );
  const name = lotTitle(lot.title, language), farm = farmOf(lot.farmerName, language), district = districtOf(lot.farmLocation);

  /* A short bar with the price and button follows on phones once the panel is out of sight. */
  const panel = useRef<HTMLDivElement>(null);
  const panelSeen = useInView(panel, { margin: '-80px 0px 0px 0px' });
  const phone = useMedia('(max-width: 1023px)');

  const facts: [string, ReactNode][] = [
    [age.day(lot), <>{formatDate(lot.harvestDate, language)}</>],
    [tr('Best before', 'মেয়াদ'), lot.expiryDate ? <>{formatDate(lot.expiryDate, language)}</> : null],
    [tr('Keep at', 'রাখার তাপমাত্রা'), Number.isFinite(lot.storageTempCelsius) ? formatTemp(lot.storageTempCelsius, language) : null],
    [tr('Batch', 'ব্যাচ'), <span className="text-base">{lot.batchNumber}</span>]
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8">
      <nav aria-label={tr('Where you are', 'আপনি যেখানে আছেন')} className="flex items-center justify-between gap-4 text-sm">
        <ol className="flex min-w-0 items-center gap-1.5 text-ink-2">
          <li><Link to="/marketplace" className="inline-flex min-h-11 items-center hover:text-ink hover:underline">{tr('Market', 'বাজার')}</Link></li>
          <li aria-hidden><ChevronRight className="size-4 text-ink-3" strokeWidth={1.75} /></li>
          <li className="min-w-0"><Link to={`/marketplace?category=${encodeURIComponent(lot.category)}`} className="inline-flex min-h-11 items-center truncate hover:text-ink hover:underline">{translateCategoryName(lot.category, language)}</Link></li>
        </ol>
        <CopyLink lot={lot} />
      </nav>

      <div className="mt-2 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <h1 className="display text-balance text-3xl sm:text-5xl">{name}</h1>
          <p className="mt-3 text-[1.1rem] text-ink-2">
            {tr('from', 'খামার:')} <a href="#farm" className="font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-leaf">{farm.farm || farm.person}</a>{district && `, ${districtName(district, language)}`}
          </p>
          <motion.div className="relative mt-6 overflow-hidden" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} transition={{ duration: 0.8, ease: [0.6, 0, 0.15, 1] }}>
            <div className={`aspect-[4/3] sm:aspect-[16/10] ${soldOut ? 'opacity-60 grayscale' : ''}`}><CropArt title={lot.title} category={lot.category} imageUrl={lot.imageUrl} eager label={tr(`Photo of ${name}`, `${name}-এর ছবি`)} /></div>
            <div className="absolute left-0 top-0 flex">
              {lot.isOrganic && <Chip tone="leaf" className="px-3! py-1.5! text-sm!">{tr('Organic', 'অর্গানিক')}</Chip>}
              {soldOut ? <Chip tone="chili" className="px-3! py-1.5! text-sm!">{past ? tr('Past its date', 'মেয়াদ শেষ') : tr('Sold out', 'শেষ')}</Chip> : left <= lowStock && <Chip tone="grain" className="px-3! py-1.5! text-sm!">{tr('Running low', 'কমে আসছে')}</Chip>}
            </div>
          </motion.div>
          <dl className="grid grid-cols-2 border-b border-line sm:grid-cols-[1fr_1fr_0.75fr_1.45fr]">
            {facts.filter(([, v]) => v).map(([k, v], i) => (
              <div key={k} className={`py-4 pr-3 ${i ? 'sm:border-l sm:border-line sm:pl-4' : ''} ${i > 1 ? 'max-sm:border-t max-sm:border-line' : ''} ${i % 2 ? 'max-sm:border-l max-sm:border-line max-sm:pl-4' : ''}`}>
                <dt className="text-sm text-ink-3">{k}</dt>
                <dd className="mt-0.5 text-[1.05rem] font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <aside ref={panel} aria-label={tr('Buy this lot', 'এই লট কিনুন')} className="rounded-2xl self-start border border-line shadow-[var(--lift)] bg-surface p-5 sm:p-6 lg:sticky lg:top-24">
          <div className="flex items-end justify-between gap-4">
            <p><span className="display text-[2.7rem] tabular-nums">{formatCurrency(lot.unitPrice, language)}</span> <span className="text-ink-2">/ {formatUnit(unit, language)}</span></p>
          </div>
          <p className="mt-1.5 text-[15px] text-ink-2">{age(lot)}{!soldOut && <>, {tr(`${formatQuantity(left, unit, 'en')} left`, `আছে ${formatQuantity(left, unit, 'bn')}`)}</>}</p>

          {soldOut ? (
            <div className="mt-6 border-t border-line pt-5">
              <p className="font-semibold">{past ? tr('This lot is past its sell-by date, so it is no longer sold.', 'এই লটের বিক্রির তারিখ পেরিয়েছে, তাই আর বিক্রি হচ্ছে না।') : tr('This lot has sold out.', 'এই লট বিক্রি হয়ে গেছে।')}</p>
              <p className="mt-1 text-ink-2">{tr('Its record stays here. Similar lots are further down.', 'এর রেকর্ড এখানেই থাকবে। কাছাকাছি লট নিচে আছে।')}</p>
              <Link to={`/marketplace?category=${encodeURIComponent(lot.category)}`} className="agri-btn agri-btn-primary mt-4">{tr('See lots like this', 'এমন আরও লট')}</Link>
            </div>
          ) : (
            <>
              <QtyStepper className="mt-5" value={qty} max={left} unit={unit} name={name} onChange={setWanted} />
              <fieldset className="mt-4">
                <legend className="sr-only">{tr('Delivery to', 'ডেলিভারি')}</legend>
                <div className="rounded-xl grid grid-cols-2 border border-line">
                  {(['dhaka', 'regional'] as const).map((z) => (
                    <label key={z} className="rounded-lg flex min-h-12 cursor-pointer flex-col justify-center px-3 py-1.5 text-sm transition-colors hover:bg-sunken has-checked:bg-leaf-soft has-focus-visible:outline-2 has-focus-visible:outline-leaf [&+label]:border-l [&+label]:border-line">
                      <input type="radio" name="lot-zone" checked={deliveryZone === z} onChange={() => setDeliveryZone(z)} className="sr-only" />
                      <span className="font-semibold">{z === 'dhaka' ? tr('Inside Dhaka', 'ঢাকার ভেতরে') : tr('Outside Dhaka', 'ঢাকার বাইরে')}</span>
                      <span className="text-ink-2">{price.shipping === 0 ? tr('Free delivery', 'ডেলিভারি ফ্রি') : formatCurrency(DELIVERY_FEES[z], language)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="mt-4"><Totals b={price} compact /></div>
              <div className="mt-4"><FreeDelivery subtotal={price.subtotal} /></div>
              <div className="mt-5 grid gap-2">
                <button type="button" onClick={() => addToCart(lot, qty)} className="agri-btn agri-btn-primary agri-btn-lg">{tr(`Add ${formatQuantity(qty, unit, 'en')} to the cart`, `${formatQuantity(qty, unit, 'bn')} কার্টে নিন`)}</button>
                <button type="button" onClick={() => openOrderCheckout(lot, qty)} className="agri-btn agri-btn-secondary agri-btn-lg">{tr('Order now', 'এখনই অর্ডার করুন')}</button>
              </div>
              {inCart > 0 && <p className="mt-3 text-sm font-semibold text-leaf">{tr(`${formatQuantity(inCart, unit, 'en')} of this lot is in your cart.`, `এই লটের ${formatQuantity(inCart, unit, 'bn')} আপনার কার্টে আছে।`)}</p>}
            </>
          )}
        </aside>
      </div>

      <History lot={lot} />
      <Farm lot={lot} lots={lots} />

      {phone && !panelSeen && !soldOut && (
        <motion.div initial={{ y: 80 }} animate={{ y: 0 }} transition={{ duration: 0.25, ease: [0.2, 0.7, 0.2, 1] }} className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-ink bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          <p className="min-w-0"><span className="block truncate text-sm text-ink-2">{formatQuantity(qty, unit, language)}</span><span className="text-lg font-semibold tabular-nums">{formatCurrency(price.subtotal, language)}</span></p>
          <button type="button" onClick={() => addToCart(lot, qty)} className="agri-btn agri-btn-primary">{tr('Add to cart', 'কার্টে নিন')}</button>
        </motion.div>
      )}
    </div>
  );
}

function CopyLink({ lot }: { lot: ProductItem }) {
  const { tr } = useLanguage();
  const [state, setState] = useState<'idle' | 'copied' | 'shown'>('idle');
  const url = `${window.location.origin}${lotPath(lot)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
      window.setTimeout(() => setState('idle'), 2000);
    } catch {
      setState('shown'); // no clipboard access: show the address to copy by hand
    }
  };
  if (state === 'shown') return <input readOnly autoFocus value={url} aria-label={tr('Link to this lot', 'এই লটের লিংক')} onFocus={(e) => e.target.select()} onBlur={() => setState('idle')} className="agri-input max-w-72" />;
  return (
    <button type="button" onClick={copy} className="inline-flex min-h-11 shrink-0 items-center gap-2 font-semibold text-ink-2 hover:text-ink">
      {state === 'copied' ? <Check className="size-4 text-leaf" strokeWidth={2} /> : <Link2 className="size-4" strokeWidth={1.75} />}
      <span aria-live="polite">{state === 'copied' ? tr('Link copied', 'লিংক কপি হয়েছে') : tr('Copy link', 'লিংক কপি')}</span>
    </button>
  );
}

/* ---------- What is on record about this lot ---------- */

interface Event { key: string; when: string; what: string; detail?: ReactNode; at?: string; ahead?: boolean }

function History({ lot }: { lot: ProductItem }) {
  const { language, tr } = useLanguage();
  const age = useAge();
  const [picked, setPicked] = useState<string | null>(null);
  const records = useRecords(async () => {
    const [orders, shipments, activity] = await Promise.all([offlineDb.orders.toArray(), offlineDb.shipments.toArray(), offlineDb.activity.toArray()]);
    // A lot page is public: how much was ordered and when, never by whom.
    const own = orders
      .filter((o) => o.orderStatus !== 'cancelled')
      .flatMap((o) => {
        const q = linesOf(o).filter((l) => l.batchNumber === lot.batchNumber).reduce((s, l) => s + l.quantity, 0);
        return q > 0 ? [{ number: o.orderNumber, createdAt: o.createdAt, quantity: q }] : [];
      });
    const numbers = new Set(own.map((o) => o.number));
    return {
      orders: own.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      runs: (shipments as Run[]).filter((s) => numbers.has(s.orderNumber)),
      listed: activity.find((a) => a.target === lot.batchNumber && /REGISTERED|CREATED/i.test(a.action))?.createdAt
    };
  }, [lot.batchNumber]);
  const data = records && !(records instanceof Error) ? records : { orders: [], runs: [], listed: undefined };
  const live = data.runs.filter((r) => r.status !== 'delivered');
  const run = data.runs.find((r) => r.trackingCode === picked) ?? live[0] ?? data.runs[0];

  const events: Event[] = [
    ...[
    { key: 'harvest', when: formatDate(lot.harvestDate, language), what: age(lot), detail: language === 'bn' && districtOf(lot.farmLocation) ? districtName(districtOf(lot.farmLocation)!, 'bn') : lot.farmLocation, at: lot.harvestDate },
    ...(data.listed ? [{ key: 'listed', when: formatDate(data.listed, language, { time: true }), what: tr('Put on sale by the farm', 'খামার বিক্রিতে দিয়েছে'), at: data.listed }] : []),
    ...data.orders.map((o) => ({ key: o.number, when: formatDate(o.createdAt, language), what: tr(`${formatQuantity(o.quantity, lot.unitType, 'en')} ordered`, `${formatQuantity(o.quantity, lot.unitType, 'bn')} অর্ডার হয়েছে`), at: o.createdAt }))
    ].sort((a, b) => (a.at || '').localeCompare(b.at || '')),
    { key: 'stock', when: tr('Now', 'এখন'), what: lot.quantityAvailable > 0 ? tr(`${formatQuantity(lot.quantityAvailable, lot.unitType, 'en')} still for sale`, `${formatQuantity(lot.quantityAvailable, lot.unitType, 'bn')} এখনও বিক্রিতে`) : tr('Nothing left to sell', 'আর কিছু বিক্রির নেই') },
    ...(lot.expiryDate ? [{ key: 'expiry', when: formatDate(lot.expiryDate, language), what: bestBefore(daysSince(lot.expiryDate)), ahead: (daysSince(lot.expiryDate) ?? 0) <= 0 }] : [])
  ];
  function bestBefore(d: number | null) {
    if (d === null) return tr('Best before', 'মেয়াদ');
    if (d > 0) return tr('Past its best-before day', 'মেয়াদ পেরিয়ে গেছে');
    return d === 0 ? tr('Best before today', 'মেয়াদ আজ পর্যন্ত') : tr(`Best before, ${-d} ${d === -1 ? 'day' : 'days'} from now`, `মেয়াদ, আর ${formatNumber(-d, 'bn')} দিন`);
  }

  return (
    <section aria-labelledby="record" className="mt-20 sm:mt-28">
      <h2 id="record" className="display max-w-3xl text-balance text-2xl sm:text-4xl">{tr('The story of this lot', 'এই লটের পথচলা')}</h2>
      <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <ol className="relative self-start lg:sticky lg:top-24">
          <Thread />
          {events.map((e, i) => (
            <li key={e.key} className="relative pb-7 pl-8 last:pb-0">
              <span aria-hidden className={`absolute left-0 top-1.5 size-[11px] rounded-full ${e.ahead ? 'border border-ink-3 bg-canvas' : e.key === 'stock' ? 'bg-bright' : 'bg-leaf'}`} />
              <Reveal delay={Math.min(i, 5) * 0.06}>
                <p className="text-sm tabular-nums text-ink-3">{e.when}</p>
                <p className="text-[1.1rem] font-semibold leading-snug">{e.what}</p>
                {e.detail && <p className="text-ink-2">{e.detail}</p>}
              </Reveal>
            </li>
          ))}
        </ol>

        <div className="min-w-0">
          {run ? (
            <>
              {data.runs.length > 1 && (
                <div role="group" aria-label={tr('Trucks that carried this lot', 'যেসব ট্রাক এই লট বয়েছে')} className="mb-4 flex flex-wrap gap-2">
                  {data.runs.map((r) => <button key={r.trackingCode} type="button" aria-pressed={r === run} onClick={() => setPicked(r.trackingCode)} className={`rounded-xl min-h-11 border px-3 font-mono text-sm ${r === run ? 'border-leaf bg-leaf text-on-leaf' : 'border-ink/35 hover:bg-sunken'}`}>{r.trackingCode}</button>)}
                </div>
              )}
              <Trip key={run.trackingCode} run={run} />
            </>
          ) : (
            <div className="border-y border-line">
              <Waiting lot={lot} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The line between the events draws itself as it is scrolled into view. */
function Thread() {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -20% 0px' });
  const reduce = useReducedMotion();
  return <span ref={ref} aria-hidden className="absolute bottom-3 left-[5px] top-3 w-px bg-line"><motion.span className="block h-full w-full origin-top bg-leaf" initial={false} animate={{ scaleY: seen || reduce ? 1 : 0 }} transition={{ duration: reduce ? 0 : 1.3, ease: [0.5, 0, 0.2, 1] }} /></span>;
}

function Trip({ run }: { run: Run }) {
  const { language, tr } = useLanguage();
  const host = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const route = useMemo(() => routeOf(run), [run]);
  const t = usePlayedProgress(progressOf(run, route, now), host);
  const warm = isWarm(run), status = RUN_STATUS[run.status];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="display text-[1.7rem]">{tr(...status)}</h3>
        <Link to={`/track/${encodeURIComponent(run.trackingCode)}`} className="inline-flex min-h-11 items-center font-mono text-sm font-semibold text-leaf underline underline-offset-4">{run.trackingCode}</Link>
      </div>
      <p className="text-ink-2">{placeText(run.originHub, language)} {tr('to', 'থেকে')} {placeText(run.destinationHub, language)}{run.status !== 'delivered' && etaText(run, language) && <>{tr('. Due', '। পৌঁছাবে')} {etaText(run, language).replace(/^T/, 't')}</>}</p>
      <div ref={host} className="rounded-xl mt-4 border border-line bg-canvas"><RouteMap run={run} route={route} t={t} className="h-72 sm:h-[24rem]" /></div>
      <ol className="mt-4">
        {run.checkpoints.map((c, i) => (
          <li key={i} className="grid grid-cols-[4rem_1fr] gap-x-3 border-b border-line py-2.5">
            <span className="pt-px font-mono text-sm tabular-nums text-ink-3">{language === 'bn' ? toBanglaDigits(c.time) : c.time}</span>
            <span><span className="font-semibold">{placeText(c.location, language)}</span><span className="block text-ink-2">{placeText(c.note, language)}</span></span>
          </li>
        ))}
      </ol>
      {readingsOf(run).length > 0 ? (
        <>
          <h3 className="display mt-9 text-[1.7rem]">{warm ? tr('Warmer than it should be', 'যতটা হওয়ার কথা তার চেয়ে গরম') : tr('The temperature on the way', 'পথের তাপমাত্রা')}</h3>
          <div className="mt-3"><TempTrace run={run} /></div>
        </>
      ) : (
        <p className="mt-5 text-ink-2">{tr(`No temperature has been written down yet. It has to stay near ${formatTemp(run.targetTempCelsius, 'en')}.`, `এখনও কোনো তাপমাত্রা লেখা হয়নি। এটি ${formatTemp(run.targetTempCelsius, 'bn')}-এর কাছাকাছি রাখতে হবে।`)}</p>
      )}
    </div>
  );
}

/** Before a truck: where the lot is, and the temperature it has to be kept at. */
function Waiting({ lot }: { lot: ProductItem }) {
  const { language, tr } = useLanguage();
  const at = placeXY(lot.farmLocation), d = districtOf(lot.farmLocation);
  return (
    <div className={`grid gap-6 py-6 ${at ? 'sm:grid-cols-[1.2fr_1fr] sm:items-center' : ''}`}>
      {at && (
        <CountryMap className="rounded-xl h-72 border border-line bg-canvas" focus={[at]} label={tr(`The farm is in ${d}`, `খামারটি ${districtName(d!, 'bn')} জেলায়`)}>
          <Pin at={at} name={districtName(d!, language)} />
        </CountryMap>
      )}
      <div>
        <h3 className="display text-[1.7rem]">{tr('Still at the farm', 'এখনও খামারে')}</h3>
        <p className="mt-2 text-ink-2">
          {Number.isFinite(lot.storageTempCelsius)
            ? tr(`Nobody has booked a truck for it yet. When one is loaded, its temperature is written down at every stop and checked against ${formatTemp(lot.storageTempCelsius, 'en')}.`, `এখনও কোনো ট্রাক ঠিক হয়নি। ট্রাকে ওঠার পর প্রতিটি বিরতিতে তাপমাত্রা লেখা হবে এবং ${formatTemp(lot.storageTempCelsius, 'bn')}-এর সাথে মেলানো হবে।`)
            : tr('Nobody has booked a truck for it yet. Its stops and temperature will show here once it is loaded.', 'এখনও কোনো ট্রাক ঠিক হয়নি। ট্রাকে ওঠার পর বিরতি ও তাপমাত্রা এখানে দেখা যাবে।')}
        </p>
      </div>
    </div>
  );
}

function Pin({ at, name }: { at: [number, number]; name: string }) {
  const k = useScale();
  return <g><rect x={-7} y={-7} width={14} height={14} rx={7} fill="var(--leaf)" stroke="var(--surface)" strokeWidth={1.5} transform={`translate(${at[0]} ${at[1]}) scale(${k}) rotate(45)`} /><MapLabel x={at[0]} y={at[1]} dx={16} dy={5} size={15}>{name}</MapLabel></g>;
}

/* ---------- The farm, and what else to buy ---------- */

function Farm({ lot, lots }: { lot: ProductItem; lots: ProductItem[] }) {
  const { language, tr } = useLanguage();
  const farm = farmOf(lot.farmerName, language), district = districtOf(lot.farmLocation);
  const user = useRecords(async () => (lot.farmer_id ? (await offlineDb.users.get(lot.farmer_id)) ?? null : null), [lot.farmer_id]);
  const verified = user && !(user instanceof Error) && user.role === 'farmer' && user.is_verified;
  const selling = lots.filter((l) => l.id !== lot.id && l.quantityAvailable > 0);
  const own = selling.filter((l) => (lot.farmer_id ? l.farmer_id === lot.farmer_id : l.farmerName === lot.farmerName));
  const like = selling.filter((l) => l.category === lot.category && !own.includes(l)).slice(0, 4);
  return (
    <>
      <section id="farm" aria-labelledby="farm-name" className="-mx-4 mt-20 scroll-mt-20 bg-canvas px-4 py-12 text-ink sm:-mx-6 sm:mt-28 sm:px-10 sm:py-16 lg:mx-0">
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 id="farm-name" className="display text-balance text-2xl sm:text-4xl">{farm.farm || farm.person}</h2>
            <dl className="mt-6 max-w-md text-[15px]">
              {farm.farm && farm.person && <Row k={tr('Grower', 'চাষি')}>{farm.person}</Row>}
              {lot.farmLocation && <Row k={tr('Farm', 'খামার')}>{language === 'bn' && district ? districtName(district, 'bn') : lot.farmLocation}</Row>}
              {verified && <Row k={tr('Papers', 'কাগজপত্র')}>{tr('Checked by AgriHub', 'AgriHub যাচাই করেছে')}</Row>}
              <Row k={tr('On sale now', 'এখন বিক্রিতে')}>{tr(`${own.length + (lot.quantityAvailable > 0 && !pastSellBy(lot) ? 1 : 0)} lots`, `${formatNumber(own.length + (lot.quantityAvailable > 0 && !pastSellBy(lot) ? 1 : 0), 'bn')}টি লট`)}</Row>
            </dl>
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-ink-2">{own.length ? tr('Also from this farm', 'এই খামারের আরও লট') : tr('This is the farm’s only lot on sale.', 'এই খামারের এটিই একমাত্র লট।')}</h3>
            {own.length > 0 && <ul className="mt-3 border-t border-line">{own.slice(0, 5).map((l) => <Line key={l.id} lot={l} />)}</ul>}
          </div>
        </div>
      </section>
      {like.length > 0 && (
        <section aria-labelledby="like" className="mt-16">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2 id="like" className="display text-[2rem]">{tr('Lots like this one', 'এমন আরও লট')}</h2>
            <Link to={`/marketplace?category=${encodeURIComponent(lot.category)}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4">{tr('See them all', 'সব দেখুন')}</Link>
          </div>
          <ul className="mt-3 grid border-t border-line sm:grid-cols-2 sm:gap-x-10">{like.map((l) => <Line key={l.id} lot={l} />)}</ul>
        </section>
      )}
    </>
  );
}

const Row = ({ k, children }: { k: string; children: ReactNode }) => <div className="flex justify-between gap-6 border-b border-line py-2.5"><dt className="text-ink-3">{k}</dt><dd className="text-right font-semibold">{children}</dd></div>;

function Line({ lot }: { lot: ProductItem }) {
  const { language } = useLanguage();
  const age = useAge();
  return (
    <li className="border-b border-line">
      <Link to={lotPath(lot)} className="group flex items-center gap-4 py-3">
        <span className="size-16 shrink-0 overflow-hidden rounded-lg"><span className="block size-full transition-transform duration-500 group-hover:scale-110"><CropArt title={lot.title} category={lot.category} imageUrl={lot.imageUrl} /></span></span>
        <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug group-hover:underline">{lotTitle(lot.title, language)}</span><span className="text-sm text-ink-3">{age(lot)}</span></span>
        <span className="shrink-0 text-right font-semibold tabular-nums">{formatCurrency(lot.unitPrice, language)}<span className="block text-sm font-normal text-ink-3">/ {formatUnit(lot.unitType, language)}</span></span>
      </Link>
    </li>
  );
}
