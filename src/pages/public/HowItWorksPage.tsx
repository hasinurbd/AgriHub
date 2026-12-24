import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { readSettings } from '../../lib/consoleSettings';
import { INITIAL_LOGISTICS, INITIAL_ORDERS } from '../../mockData';
import CropArt from '../../ui/CropArt';
import { useMedia, usePageTitle } from '../../ui/hooks';
import { formatCurrency, formatNumber, formatQuantity, toBanglaDigits } from '../../utils/formatters';
import { AVAILABLE_COUPONS, calculateOrderBreakdown, DELIVERY_FEES, FREE_SHIPPING_THRESHOLD, STANDARD_TAX_RATE, type DeliveryZone } from '../../utils/pricing';

/* The tomato order the home page follows. */
const ORDER = INITIAL_ORDERS[0];
const RUN = INITIAL_LOGISTICS.find((r) => r.orderNumber === ORDER.orderNumber)!;
/* Which of the four holders has the goods and the money at each stage: grower, AgriHub, truck, buyer. */
const GOODS_AT = [0, 0, 2, 3];
const MONEY_AT = [3, 1, 1, 0];

export default function HowItWorksPage() {
  const { language, tr } = useLanguage();
  usePageTitle(tr('How it works', 'যেভাবে চলে'));
  const warm = formatNumber(readSettings().warmMargin, language);

  const faqs: [string, ReactNode][] = [
    [tr('When does the grower get the money?', 'চাষি টাকা কখন পান?'), tr('When the order is marked delivered. Until then money paid by mobile wallet or bank is held, and both sides see it marked as held. With cash on delivery, the buyer pays when the goods arrive.', 'অর্ডার পৌঁছালে। তার আগে মোবাইল বা ব্যাংকে দেওয়া টাকা আটকে রাখা থাকে, আর দুই পক্ষই তা দেখতে পান। ক্যাশ অন ডেলিভারিতে পণ্য হাতে পেয়ে ক্রেতা টাকা দেন।')],
    [tr('Can I cancel an order?', 'অর্ডার বাতিল করা যায়?'), tr('A buyer can cancel from their workspace until the grower confirms. The goods go back on sale and anything already paid is marked refunded. After that, write to us and quote the order number.', 'চাষি নিশ্চিত করার আগ পর্যন্ত ক্রেতা নিজেই বাতিল করতে পারেন। পণ্য আবার বিক্রিতে ফেরে, টাকা ফেরত হিসেবে চিহ্নিত হয়। এরপর হলে অর্ডার নম্বরসহ আমাদের লিখুন।')],
    [tr('What if the load gets warm?', 'পণ্য গরম হয়ে গেলে?'), tr(`Every lot carries a target temperature. If a reading on the road is more than ${warm}°C above it, the driver, the buyer and AgriHub all see the warning on the tracking page. Check the goods at the door before you sign.`, `প্রতিটি লটের একটি লক্ষ্য তাপমাত্রা থাকে। পথে মাপা তাপমাত্রা তার চেয়ে ${warm}°C-এর বেশি হলে চালক, ক্রেতা ও অ্যাগ্রিহাব সবাই ট্র্যাকিং পাতায় সতর্কতা দেখেন। বুঝে নেওয়ার আগে পণ্য দেখে নিন।`)],
    [tr('Do I need an account to look around?', 'দেখতে কি অ্যাকাউন্ট লাগে?'), <>{tr('No. The market, the network map and tracking are open to everyone. You need an account to order, sell or drive.', 'না। বাজার, নেটওয়ার্ক মানচিত্র ও ট্র্যাকিং সবার জন্য খোলা। কিনতে, বেচতে বা পরিবহন করতে অ্যাকাউন্ট লাগে।')} <Link to="/login" className="font-semibold text-leaf underline underline-offset-4">{tr('The sample accounts open with one press.', 'নমুনা অ্যাকাউন্ট এক চাপে খোলে।')}</Link></>],
    [tr('Why does my new account say "not verified"?', 'নতুন অ্যাকাউন্টে “যাচাই হয়নি” লেখা কেন?'), tr('Someone at AgriHub checks the trade licence or national ID you gave. You can use the workspace in the meantime.', 'আপনার দেওয়া ট্রেড লাইসেন্স বা জাতীয় পরিচয়পত্র অ্যাগ্রিহাবের কেউ মিলিয়ে দেখেন। ততক্ষণ ওয়ার্কস্পেস ব্যবহার করতে পারবেন।')]
  ];

  return (
    <div>
      <Walkthrough />
      <Costs />

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24" aria-labelledby="faq-h">
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <h2 id="faq-h" className="display text-balance text-[clamp(2.2rem,4.4vw,3.4rem)]">{tr('Questions people ask', 'যা অনেকে জানতে চান')}</h2>
          <div className="border-t border-line">
            {faqs.map(([q, a], i) => (
              <details key={i} name="faq" open={i === 0} className="group border-b border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="relative size-4 shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-[2px] before:-translate-y-1/2 before:bg-grain after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] after:-translate-x-1/2 after:bg-grain after:transition-transform group-open:after:scale-y-0" />
                </summary>
                <p className="max-w-2xl pb-6 leading-relaxed text-ink-2">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section data-theme="dark" className="bg-canvas text-ink" aria-labelledby="next-h">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <h2 id="next-h" className="display text-[clamp(2.2rem,4.4vw,3.4rem)]">{tr('Your first step', 'আপনার প্রথম কাজ')}</h2>
          <ul className="mt-8 border-t border-line">
            {([
              ['farmer', tr('I grow', 'আমি ফলাই'), tr('Open an account and add one lot: crop, kilos, price and harvest date.', 'অ্যাকাউন্ট খুলে একটি লট দিন: ফসল, পরিমাণ, দাম ও তোলার তারিখ।'), '/register?role=farmer', tr('Join as a grower', 'চাষি হিসেবে যোগ দিন')],
              ['buyer', tr('I buy', 'আমি কিনি'), tr('Look through the market. You only need an account when you order.', 'আগে বাজার ঘুরে দেখুন। অ্যাকাউন্ট লাগবে অর্ডারের সময়।'), '/marketplace', tr('Open the market', 'বাজার খুলুন')],
              ['supplier', tr('I drive', 'আমি পরিবহন করি'), tr('Register your company, then take the runs growers book with you.', 'প্রতিষ্ঠান নিবন্ধন করুন, তারপর চাষিরা যে ট্রিপ বুক করেন তা চালান।'), '/register?role=supplier', tr('Join as a carrier', 'পরিবহনকারী হিসেবে যোগ দিন')]
            ] as const).map(([k, who, say, to, go]) => (
              <li key={k} className="grid items-center gap-x-10 gap-y-3 border-b border-line py-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                <span className="display text-3xl text-mustard">{who}</span>
                <span className="text-[1.05rem] text-ink-2">{say}</span>
                <Link to={to} className={`agri-btn ${k === 'buyer' ? 'agri-btn-accent' : 'agri-btn-secondary'} justify-self-start`}>{go}</Link>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-ink-2">{tr('Something else on your mind?', 'অন্য কিছু জানতে চান?')} <Link to="/contact" className="font-semibold text-mustard underline underline-offset-4">{tr('Write to us', 'আমাদের লিখুন')}</Link></p>
        </div>
      </section>
    </div>
  );
}

function Walkthrough() {
  const { language, tr } = useLanguage();
  const bn = language === 'bn', warm = formatNumber(readSettings().warmMargin, language);
  const reduce = useReducedMotion();
  const tall = useMedia('(min-height: 740px)');
  const wide = useMedia('(min-width: 1024px)');
  const scrolls = !reduce && tall;
  const [stage, setStage] = useState(0);
  const host = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!scrolls) return;
    const on = () => {
      const el = host.current!, room = el.offsetHeight - window.innerHeight;
      setStage(Math.max(0, Math.min(3, Math.floor(((-el.getBoundingClientRect().top + 64) / room) * 4))));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [scrolls]);

  const go = (i: number) => {
    if (!scrolls) return setStage(i);
    const el = host.current!, room = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: el.offsetTop - 64 + (room * (i + 0.5)) / 4, behavior: 'smooth' });
  };
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' ? Math.min(3, stage + 1) : e.key === 'ArrowLeft' ? Math.max(0, stage - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? 3 : -1;
    if (to < 0) return;
    e.preventDefault();
    go(to);
    tabs.current[to]?.focus({ preventScroll: true });
  };

  const total = formatCurrency(Math.round(ORDER.totalAmount), language);
  const kilos = formatQuantity(ORDER.quantity, ORDER.unitType, language);
  const code = bn ? toBanglaDigits(RUN.trackingCode) : RUN.trackingCode;
  const stages = [
    {
      name: tr('Listed', 'বিক্রিতে'),
      title: [tr('The grower sets', 'দাম ঠিক করেন'), tr('the price', 'চাষি')],
      rows: [
        [tr('Grower', 'চাষি'), tr('Adds a lot: crop, amount, price, harvest date and how cold to keep it.', 'একটি লট দেন: ফসল, পরিমাণ, দাম, তোলার তারিখ ও কত ঠান্ডায় রাখতে হবে।')],
        [tr('Buyer', 'ক্রেতা'), tr('Finds it in the market, with the farm and batch number on it.', 'বাজারে খামার ও ব্যাচ নম্বরসহ লটটি দেখেন।')],
        [tr('Carrier', 'পরিবহন'), tr('Nothing to do yet.', 'এখনও কোনো কাজ নেই।')]
      ]
    },
    {
      name: tr('Ordered', 'অর্ডার'),
      title: [tr('The money is', 'টাকা আটকে'), tr('held', 'রাখা হয়')],
      rows: [
        [tr('Grower', 'চাষি'), tr('Confirms the order, packs it and books a truck. The amount left on sale drops at once.', 'অর্ডার নিশ্চিত করে প্যাক করেন, ট্রাক বুক করেন। বিক্রির পরিমাণ সাথে সাথে কমে।')],
        [tr('Buyer', 'ক্রেতা'), tr('Pays by mobile wallet or bank and the money is held, or chooses cash on delivery.', 'মোবাইল বা ব্যাংকে টাকা দেন, তা আটকে থাকে; অথবা ক্যাশ অন ডেলিভারি নেন।')],
        [tr('Carrier', 'পরিবহন'), tr('Sees the run on their list.', 'তালিকায় ট্রিপটি দেখেন।')]
      ]
    },
    {
      name: tr('Carried', 'পথে'),
      title: [tr('The truck keeps', 'ট্রাক রাখে'), tr('it cold', 'ঠান্ডা')],
      rows: [
        [tr('Carrier', 'পরিবহন'), tr(`Records each stop and the temperature. More than ${warm}°C over target raises a warning.`, `প্রতিটি বিরতি ও তাপমাত্রা লেখেন। লক্ষ্যের চেয়ে ${warm}°C বেশি হলেই সতর্কতা।`)],
        [tr('Buyer', 'ক্রেতা'), <>{tr('Follows the truck with a tracking code.', 'ট্র্যাকিং কোড দিয়ে ট্রাক দেখেন।')} <Link to={`/track/${RUN.trackingCode}`} className="whitespace-nowrap font-mono text-sm text-mustard underline underline-offset-4">{code}</Link></>],
        [tr('Grower', 'চাষি'), tr('Sees the same page.', 'একই পাতা দেখেন।')]
      ]
    },
    {
      name: tr('Paid', 'পরিশোধ'),
      title: [tr('Delivered, then', 'পৌঁছালেই'), tr('paid', 'টাকা')],
      rows: [
        [tr('Carrier', 'পরিবহন'), tr('Marks the load delivered at the buyer’s door.', 'ক্রেতার দরজায় পণ্য পৌঁছেছে বলে জানান।')],
        [tr('Grower', 'চাষি'), tr('The held money is released to them.', 'আটকে রাখা টাকা চাষির কাছে ছাড়া হয়।')],
        [tr('Buyer', 'ক্রেতা'), tr('Keeps the goods, the invoice and the whole record.', 'পণ্য, ইনভয়েস ও পুরো হিসাব হাতে পান।')]
      ]
    }
  ] as { name: string; title: [string, string]; rows: [string, ReactNode][] }[];
  const s = stages[stage];
  const holders = [tr('Grower', 'চাষি'), 'AgriHub', tr('Truck', 'ট্রাক'), tr('Buyer', 'ক্রেতা')];
  const move = { type: 'spring', stiffness: 70, damping: 17 } as const;
  const x = (i: number) => `${12.5 + i * 25}%`;
  const size = wide ? 168 : 72;

  return (
    <section ref={host} data-theme="dark" className="bg-canvas text-ink" style={scrolls ? { height: '360vh' } : undefined} aria-labelledby="how-h">
      <div className={`flex flex-col ${scrolls ? 'sticky top-16 h-[calc(100dvh-4rem)]' : ''}`}>
        <div className="mx-auto w-full max-w-7xl px-4 pt-7 sm:px-6 lg:px-8 lg:pt-12">
          <h1 id="how-h" className="text-sm text-ink-2 sm:text-base">{tr(`How it works, followed through one order: ${kilos} of Bogura tomatoes`, `যেভাবে চলে, একটি অর্ডার ধরে: বগুড়ার ${kilos} টমেটো`)}</h1>
          <motion.h2 key={stage} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className="display mt-2 text-[clamp(2.3rem,6.4vw,5.2rem)]">{s.title[0]} <em className="text-mustard">{s.title[1]}</em></motion.h2>
        </div>

        <div className="mx-auto mt-6 w-full max-w-7xl px-4 sm:px-6 lg:mt-10 lg:px-8" role="img" aria-label={tr(`The goods are with: ${holders[GOODS_AT[stage]]}. The money is with: ${holders[MONEY_AT[stage]]}.`, `পণ্য আছে: ${holders[GOODS_AT[stage]]}। টাকা আছে: ${holders[MONEY_AT[stage]]}।`)}>
          <div className="grid grid-cols-4 border-b border-line text-center">
            {holders.map((h, i) => <span key={h} className={`pb-2 text-sm font-semibold transition-colors duration-500 sm:text-base ${GOODS_AT[stage] === i || MONEY_AT[stage] === i ? 'text-ink' : 'text-ink-3'}`}>{h}</span>)}
          </div>
          <div className="furrows relative overflow-clip" style={{ height: size + 90 }}>
            {[1, 2, 3].map((i) => <span key={i} className="absolute inset-y-0 w-px bg-line" style={{ left: `${i * 25}%` }} />)}
            <span className="absolute inset-x-0 border-t border-dashed border-ink-3/60" style={{ top: 14 + size / 2 }} />
            <span className="absolute inset-x-0 border-t border-dashed border-ink-3/60" style={{ top: size + 54 }} />
            <motion.span className="absolute top-3.5 overflow-hidden border-2 border-paper bg-surface" style={{ width: size, height: size, marginLeft: -size / 2 }} initial={false} animate={{ left: x(GOODS_AT[stage]), rotate: stage === 2 ? -3 : 0 }} transition={reduce ? { duration: 0 } : move}>
              <CropArt title={ORDER.productTitle} />
            </motion.span>
            <motion.span className="absolute" style={{ top: size + 54 }} initial={false} animate={{ left: x(MONEY_AT[stage]) }} transition={reduce ? { duration: 0 } : { ...move, delay: 0.12 }}>
              <span className={`block -translate-x-1/2 -translate-y-1/2 whitespace-nowrap px-2 py-1.5 font-mono text-[12.5px] font-semibold transition-colors duration-500 sm:px-4 sm:text-base ${stage === 1 || stage === 2 ? 'bg-canvas text-mustard outline-2 outline-dashed outline-mustard' : 'bg-mustard text-night'}`}>{total}</span>
            </motion.span>
          </div>
        </div>

        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div role="tablist" aria-label={tr('Four stages', 'চার ধাপ')} onKeyDown={onKey} className="grid grid-cols-4 border-y border-line">
          {stages.map((q, i) => (
            <button key={q.name} ref={(el) => { tabs.current[i] = el; }} role="tab" id={`stage-${i}`} aria-selected={i === stage} aria-controls="stage-panel" tabIndex={i === stage ? 0 : -1} type="button" onClick={() => go(i)} className={`relative min-h-12 text-sm font-semibold transition-colors sm:text-base ${i === stage ? 'text-ink' : 'text-ink-3 hover:text-ink'}`}>
              <span aria-hidden className="absolute inset-x-0 -top-px h-[3px] origin-left bg-mustard transition-transform duration-500" style={{ transform: `scaleX(${i <= stage ? 1 : 0})` }} />
              <span className="font-mono text-[12px] text-ink-3">{formatNumber(i + 1, language)}</span> {q.name}
            </button>
          ))}
        </div>
        </div>

        <div id="stage-panel" role="tabpanel" aria-labelledby={`stage-${stage}`} className="mx-auto w-full max-w-7xl flex-1 px-4 pb-6 sm:px-6 lg:px-8">
          <dl className="lg:grid lg:grid-cols-3 lg:gap-x-10">
            {s.rows.map(([who, what]) => (
              <div key={who} className="grid grid-cols-[4.6rem_minmax(0,1fr)] gap-x-3 border-b border-line py-3 last:border-b-0 lg:block lg:border-b-0 lg:py-6">
                <dt className="font-semibold text-mustard lg:text-lg">{who}</dt>
                <dd className="leading-snug text-ink-2 lg:mt-1.5 lg:text-[1.05rem] lg:leading-relaxed">{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function Costs() {
  const { language, tr } = useLanguage();
  const [value, setValue] = useState(32000);
  const [zone, setZone] = useState<DeliveryZone>('dhaka');
  const [coupon, setCoupon] = useState('');
  const b = calculateOrderBreakdown({ items: [{ productId: 0, title: '', batchNumber: '', unitPrice: value, unitType: '', quantity: 1 }], couponCode: coupon, deliveryZone: zone });
  const money = (v: number) => formatCurrency(v, language);
  const pct = formatNumber(STANDARD_TAX_RATE * 100, language);
  const rows: [string, string, string?][] = [
    [tr('Produce', 'পণ্য'), money(b.subtotal)],
    ...(b.discount ? [[tr('Coupon', 'কুপন'), `−${money(b.discount)}`, 'text-leaf'] as [string, string, string]] : []),
    [tr('Delivery', 'ডেলিভারি'), b.shipping ? money(b.shipping) : tr('Free', 'ফ্রি'), b.shipping ? undefined : 'text-leaf'],
    [tr(`VAT, ${pct}%`, `ভ্যাট, ${pct}%`), money(b.tax)]
  ];
  const pill = (on: boolean) => `min-h-11 border px-4 font-semibold transition-colors ${on ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-2 hover:border-ink-3 hover:text-ink'}`;
  return (
    <section className="border-b border-line bg-surface" aria-labelledby="cost-h">
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-10 px-4 py-16 sm:px-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:px-8 lg:py-24">
        <div>
          <h2 id="cost-h" className="display text-balance text-[clamp(2.2rem,4.4vw,3.4rem)]">{tr('What it costs, and', 'খরচ কত, আর')} <em className="text-grain">{tr('who pays', 'দেন কে')}</em></h2>
          <p className="mt-4 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">{tr('The buyer pays for the produce, delivery and VAT. Growers and carriers are charged nothing to use AgriHub.', 'ক্রেতা দেন পণ্যের দাম, ডেলিভারি ও কর। অ্যাগ্রিহাব ব্যবহারে চাষি ও পরিবহনকারীর কোনো ফি নেই।')}</p>
          <div className="mt-9">
            <label htmlFor="value" className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold">{tr('Produce worth', 'পণ্যের দাম')} <span className="display text-3xl font-normal">{money(value)}</span></label>
            <input id="value" type="range" min={1000} max={150000} step={1000} value={value} onChange={(e) => setValue(+e.target.value)} aria-valuetext={money(value)} className="mt-2 h-11 w-full cursor-ew-resize accent-leaf" />
            <p className="text-sm text-ink-3" aria-live="polite">{value >= FREE_SHIPPING_THRESHOLD ? tr('Delivery is free at this size.', 'এই পরিমাণে ডেলিভারি ফ্রি।') : tr(`Delivery becomes free at ${money(FREE_SHIPPING_THRESHOLD)}.`, `${money(FREE_SHIPPING_THRESHOLD)} হলে ডেলিভারি ফ্রি।`)}</p>
          </div>
          <div className="mt-7 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-2 font-semibold">{tr('Deliver to', 'যাবে কোথায়')}</legend>
              <div className="flex flex-wrap gap-2">
                {([['dhaka', tr('Dhaka', 'ঢাকা')], ['regional', tr('Elsewhere', 'ঢাকার বাইরে')]] as const).map(([z, l]) => <button key={z} type="button" aria-pressed={zone === z} onClick={() => setZone(z)} className={pill(zone === z)}>{l}, {formatNumber(DELIVERY_FEES[z], language)}</button>)}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 font-semibold">{tr('Coupon', 'কুপন')}</legend>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_COUPONS.map((c) => <button key={c.code} type="button" aria-pressed={coupon === c.code} onClick={() => setCoupon(coupon === c.code ? '' : c.code)} className={`${pill(coupon === c.code)} font-mono text-sm`}>{c.code}</button>)}
              </div>
              <p className="mt-2 text-sm text-ink-3" aria-live="polite">{b.couponErrorEn ? tr(b.couponErrorEn, b.couponErrorBn!) : (() => { const c = AVAILABLE_COUPONS.find((q) => q.code === coupon); return c ? tr(c.labelEn, c.labelBn) : tr('Press one to try it.', 'চাপ দিয়ে দেখুন।'); })()}</p>
            </fieldset>
          </div>
        </div>
        <div className="self-end border border-line bg-canvas p-5 sm:p-7">
          <dl aria-live="polite">
            {rows.map(([k, v, tone]) => <div key={k} className="flex items-baseline justify-between gap-4 border-b border-line py-3"><dt className="text-ink-2">{k}</dt><dd className={`font-mono tabular-nums ${tone ?? ''}`}>{v}</dd></div>)}
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 pt-5"><dt className="font-semibold">{tr('The buyer pays', 'ক্রেতা দেন')}</dt><dd className="display text-4xl tabular-nums">{money(b.grandTotal)}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
