/* The same lot on four desks. The tiles are one record: they move, grow and cover up
   as the person looking at it changes, by scroll or by pressing a name. */
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import { INITIAL_LOGISTICS, INITIAL_ORDERS, INITIAL_USERS } from '../mockData';
import { useMedia } from '../ui/hooks';
import { formatOrderStatusLabel } from '../utils/invoiceGenerator';
import { AT_BRIDGE, AT_HUB, FACTS, LOT, ORDER, SHIPMENT, useStory } from './data';
import { RouteMap, STOPS, STOP_AT } from './b-route';
import { TOMATO_BODY, TOMATO_CALYX } from './b-ui';

type Key = 'M' | 'S' | 'L' | 'T' | 'R' | 'B' | 'D' | 'I' | 'Q';
const KEYS: Key[] = ['M', 'S', 'L', 'T', 'R', 'B', 'D', 'I', 'Q'];

/* Where each tile sits for the farmer, buyer, transporter and operations desk. */
const WIDE = [
  ['MMMSST', 'MMMSSD', 'LLRRBB', 'LLRRIQ'],
  ['LLLRRT', 'LLLRRT', 'MMBBDD', 'MMSSIQ'],
  ['RRRTTT', 'RRRBBD', 'RRRLLS', 'MIQLLS'],
  ['QQQRRR', 'QQQRRR', 'MMTDBB', 'MMISLL']
];
const TALL = [
  ['MMMM', 'MMMM', 'LLSS', 'RRTT', 'RRBB', 'DDIQ'],
  ['LLLL', 'LLLL', 'RRTT', 'RRMM', 'BBDD', 'SSIQ'],
  ['RRRR', 'RRRR', 'TTLL', 'TTBB', 'DDSS', 'MMIQ'],
  ['QQQQ', 'QQQQ', 'RRMM', 'RRBB', 'TTDD', 'IISL']
];
const FOCUS: Key[] = ['M', 'L', 'R', 'Q'];
const areas = (rows: string[]) => rows.map((r) => `"${r.split('').join(' ')}"`).join(' ');
const sizeOf = (rows: string[], k: Key) => rows.join('').split(k).length - 1;

const open = INITIAL_ORDERS.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus));
const toConfirm = open.filter((o) => o.orderStatus === 'placed');
const warm = INITIAL_LOGISTICS.filter((s) => s.status === 'delayed');
const heldNow = INITIAL_ORDERS.filter((o) => o.paymentStatus === 'escrow_held').reduce((a, o) => a + o.totalAmount, 0);
const growerId = INITIAL_USERS.find((u) => u.full_name === FACTS.farmer)?.tax_or_nid_no ?? '';
const atHub = Number(AT_HUB.note.match(/([\d.]+)°C/)?.[1] ?? FACTS.now);
const TRUCK_AT = (STOP_AT[STOPS.findIndex((s) => s.id === 'Jamuna Bridge')] + STOP_AT[STOPS.findIndex((s) => s.id === 'Tangail')]) / 2;

type Tile = { label: string; value: string; cap: string; hidden?: boolean };

export default function People() {
  const { tr, bn, name, num, money, kg, temp, dig, language } = useStory();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const wide = useMedia('(min-width: 768px)');
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const [role, setRole] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (v) => setRole(Math.min(3, Math.max(0, Math.floor(v * 4)))));

  const go = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (el.offsetHeight - window.innerHeight) * ((i + 0.5) / 4), behavior: reduce ? 'auto' : 'smooth' });
  };

  const ROLES = [
    { name: tr('Farmer', 'কৃষক'), who: name(FACTS.farmer), q: tr('Is my money safe, and when does it come?', 'আমার টাকা নিরাপদ তো, আসবে কবে?'), sees: tr('Their own lots, what each one earned, and where the truck is.', 'নিজের লট, কোন লটে কত আয়, আর ট্রাক এখন কোথায়।'), to: '/farmer', cta: tr('Open the farmer workspace', 'কৃষকের ওয়ার্কস্পেস খুলুন') },
    { name: tr('Buyer', 'ক্রেতা'), who: name(FACTS.buyer), q: tr('What am I getting, and who grew it?', 'কী পাচ্ছি, আর কে ফলিয়েছে?'), sees: tr('The lot, its harvest date, the bill and the arrival time.', 'লট, তোলার তারিখ, বিল আর পৌঁছানোর সময়।'), to: '/buyer', cta: tr('Open the buyer workspace', 'ক্রেতার ওয়ার্কস্পেস খুলুন') },
    { name: tr('Transporter', 'পরিবহন'), who: name(FACTS.driver), q: tr('Where next, and how cold?', 'এবার কোথায়, আর কত ঠান্ডা রাখব?'), sees: tr('The route, the target temperature and the address. No prices.', 'রুট, নির্দিষ্ট তাপমাত্রা আর ঠিকানা। কোনো দাম নয়।'), to: '/logistics', cta: tr('Open the transport workspace', 'পরিবহনের ওয়ার্কস্পেস খুলুন') },
    { name: tr('Operations', 'অপারেশনস'), who: name('Dhaka Central Cold Hub'), q: tr('What needs a person now?', 'এখন কোথায় মানুষের হাত দরকার?'), sees: tr('Every order and truck, starting with the ones that are stuck.', 'সব অর্ডার আর ট্রাক, আটকে থাকাগুলো আগে।'), to: '/admin/login', cta: tr('Open the admin console', 'অ্যাডমিন কনসোল খুলুন') }
  ];

  const lotName = name(LOT.title);
  const picked = new Date(`${LOT.harvestDate}T00:00:00`).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: bn ? 'long' : 'short' });
  const eta = dig(FACTS.etaTime);
  const area = tr('Tejgaon, Dhaka', 'তেজগাঁও, ঢাকা');
  const onlyOps = tr('Only operations sees this', 'শুধু অপারেশনস দেখে');
  const hide = (label: string, cap: string): Tile => ({ label, cap, value: '', hidden: true });

  const money4 = tr('Payment', 'পেমেন্ট'), idL = tr('Farmer ID', 'আইডি'), openL = tr('All orders', 'সব অর্ডার'), roadL = tr('On the road', 'পথে আছে');
  const tiles: Record<Key, Tile[]> = {
    M: [
      { label: tr('Your payment', 'আপনার টাকা'), value: money(FACTS.subtotal), cap: tr('held, and yours when the lot is delivered', 'জমা আছে, লট পৌঁছালেই আপনার') },
      { label: tr('Your bill', 'আপনার বিল'), value: money(FACTS.total), cap: tr('with delivery and VAT, held until it arrives', 'ডেলিভারি ও ভ্যাটসহ, পৌঁছানো পর্যন্ত জমা') },
      hide(money4, tr('Not on the driver’s sheet', 'চালকের কাগজে নেই')),
      { label: money4, value: money(FACTS.total), cap: tr(`held on ${ORDER.orderNumber}`, `${dig(ORDER.orderNumber)}-এ জমা`) }
    ],
    S: [0, 1, 2, 3].map((r) => ({ label: tr('Still for sale', 'এখনও আছে'), value: kg(LOT.quantityAvailable), cap: r === 0 ? tr('left in this lot', 'এই লটে বাকি') : r === 1 ? tr('if you need more', 'আরও লাগলে') : tr('in the lot', 'লটে আছে') })),
    L: [
      { label: tr('Sold', 'বিক্রি হয়েছে'), value: kg(FACTS.kg), cap: lotName },
      { label: lotName, value: kg(FACTS.kg), cap: tr(`picked ${picked}, ${money(FACTS.unitPrice)} a kilo, organic`, `${picked} তোলা, কেজি ${money(FACTS.unitPrice)}, অর্গানিক`) },
      { label: tr('Load', 'বোঝা'), value: kg(FACTS.kg), cap: lotName },
      { label: tr('Lot', 'লট'), value: kg(FACTS.kg), cap: dig(LOT.batchNumber) }
    ],
    T: [
      { label: tr('In the truck', 'ট্রাকের ভেতর'), value: temp(FACTS.now), cap: tr('steady', 'স্থির') },
      { label: tr('In the truck', 'ট্রাকের ভেতর'), value: temp(FACTS.now), cap: tr(`target ${temp(FACTS.target, 0)}`, `লক্ষ্য ${temp(FACTS.target, 0)}`) },
      { label: tr('Keep at', 'রাখতে হবে'), value: temp(FACTS.target, 0), cap: tr(`${temp(FACTS.now)} at Jamuna Bridge, ${AT_BRIDGE.time}`, `যমুনা সেতুতে ${temp(FACTS.now)}, ${dig(AT_BRIDGE.time)}`) },
      { label: tr('Temperature', 'তাপমাত্রা'), value: temp(FACTS.now), cap: tr('in range', 'সীমার মধ্যে') }
    ],
    R: [
      { label: roadL, value: eta, cap: tr('expected in Dhaka today', 'আজ ঢাকায় পৌঁছানোর কথা') },
      { label: tr('Arrives', 'পৌঁছাবে'), value: eta, cap: tr('today, at the Dhaka hub', 'আজ, ঢাকা হাবে') },
      { label: tr('Your route', 'আপনার রুট'), value: tr('Dhaka by ', 'ঢাকা, ') + eta, cap: tr('Bogura hub, Jamuna Bridge, Tangail, Gazipur', 'বগুড়া হাব, যমুনা সেতু, টাঙ্গাইল, গাজীপুর') },
      { label: tr('Trucks out now', 'এখন পথে ট্রাক'), value: num(INITIAL_LOGISTICS.filter((s) => ['in_transit', 'delayed'].includes(s.status)).length), cap: `${dig(SHIPMENT.trackingCode)}, ${eta}` }
    ],
    B: [
      { label: tr('Bought by', 'কিনেছে'), value: name(FACTS.buyer), cap: area },
      { label: tr('Grown by', 'ফলিয়েছেন'), value: name(FACTS.farmer), cap: name(FACTS.coop) },
      { label: tr('Deliver to', 'পৌঁছে দিন'), value: name(FACTS.buyer), cap: area },
      { label: tr('Between', 'দুই পক্ষ'), value: name(FACTS.buyer), cap: tr(`and ${FACTS.farmer}, Bogura`, `ও ${name(FACTS.farmer)}, বগুড়া`) }
    ],
    D: [
      { label: tr('Driver', 'চালক'), value: name(FACTS.driver), cap: tr('carrying your lot', 'আপনার লট নিয়ে যাচ্ছেন') },
      { label: tr('Driver', 'চালক'), value: name(FACTS.driver), cap: tr('at the wheel', 'গাড়ি চালাচ্ছেন') },
      { label: tr('Your truck', 'আপনার ট্রাক'), value: dig(SHIPMENT.vehicleNumber.replace('REEFER-', '')), cap: tr('refrigerated', 'হিমায়িত') },
      { label: tr('Driver', 'চালক'), value: name(FACTS.driver), cap: dig(SHIPMENT.vehicleNumber) }
    ],
    I: [
      { label: tr('Your ID', 'আইডি'), value: dig(growerId.replace('FARM-BD-', '')), cap: tr('checked', 'যাচাই করা') },
      hide(idL, onlyOps),
      hide(idL, onlyOps),
      { label: idL, value: dig(growerId.replace('FARM-BD-', '')), cap: tr('checked', 'যাচাই করা') }
    ],
    Q: [
      hide(openL, onlyOps),
      hide(openL, onlyOps),
      hide(openL, onlyOps),
      { label: tr('Open orders', 'চলমান অর্ডার'), value: num(open.length), cap: tr(`${money(heldNow)} held across the platform`, `মোট ${money(heldNow)} জমা আছে`) }
    ]
  };

  const steps: ('placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered')[] = ['placed', 'confirmed', 'processing', 'shipped', 'delivered'];
  const stepNow = steps.indexOf(ORDER.orderStatus as 'shipped');
  const extra: Partial<Record<Key, ReactNode>> = {
    M: (
      <ol className="mt-5 grid grid-cols-5 gap-1.5 text-[13px] leading-tight max-md:mt-3">
        {steps.map((s, i) => (
          <li key={s} className={i === stepNow ? 'text-mustard' : i < stepNow ? 'text-ink-2' : 'text-ink-3'}>
            <span className={`mb-2 block h-1 ${i === stepNow ? 'bg-mustard' : i < stepNow ? 'bg-ink-2' : 'bg-line'}`} />
            <span className="max-md:hidden">{formatOrderStatusLabel(s, language)}</span>
          </li>
        ))}
      </ol>
    ),
    Q: (
      <ul className="mt-4 border-t border-line text-[15px] max-md:mt-2 max-md:text-sm">
        {warm.map((s) => (
          <li key={s.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2 max-md:py-1.5">
            <span className="min-w-0 truncate">{dig(s.trackingCode)}, {tr('running warm', 'গরম হচ্ছে')}</span>
            <b className="whitespace-nowrap font-semibold text-chili">{temp(s.currentTempCelsius)} / {temp(s.targetTempCelsius, 0)}</b>
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-3 border-b border-line py-2 max-md:py-1.5 max-md:[@media(max-height:720px)]:hidden">
          <span>{tr('Orders waiting to be confirmed', 'নিশ্চিত হওয়ার অপেক্ষায় অর্ডার')}</span>
          <b className="font-semibold text-mustard">{num(toConfirm.length)}</b>
        </li>
      </ul>
    )
  };

  /* What a big, quiet tile has room to show. */
  const bill: [string, number][] = [[tr('Lot', 'লট'), FACTS.subtotal], [tr('Delivery', 'ডেলিভারি'), FACTS.freight], [tr('VAT', 'ভ্যাট'), FACTS.tax]];
  const stock = FACTS.kg + LOT.quantityAvailable;
  const fill: Partial<Record<Key, ReactNode>> = {
    M: (
      <dl className="mt-3 text-[13.5px]">
        {bill.map(([n, x]) => <div key={n} className="flex justify-between gap-2 border-b border-line py-1.5"><dt className="text-ink-2">{n}</dt><dd className="tabular-nums">{money(x)}</dd></div>)}
      </dl>
    ),
    L: (
      <svg viewBox="0 0 240 116" className="mt-3 w-full" aria-hidden="true">
        {Array.from({ length: 50 }, (_, i) => (
          <g key={i} transform={`translate(${(i % 10) * 24} ${Math.floor(i / 10) * 23})`}><path d={TOMATO_BODY} className="fill-chili" /><path d={TOMATO_CALYX} className="fill-leaf" /></g>
        ))}
      </svg>
    ),
    S: (
      <div className="mt-3 flex h-16 gap-[3px]" aria-hidden="true">
        {Array.from({ length: 24 }, (_, i) => <i key={i} className={`flex-1 ${i / 24 < LOT.quantityAvailable / stock ? 'bg-leaf' : 'border border-ink/30'}`} />)}
      </div>
    ),
    T: (
      <svg viewBox="0 0 220 96" className="mt-3 w-full" aria-hidden="true">
        {[13, 11, 9].map((c) => (
          <g key={c}>
            <path d={`M28 ${(14 - c) * 16}H220`} className={c === 11 ? 'stroke-leaf' : 'stroke-line'} strokeDasharray={c === 11 ? undefined : '2 4'} />
            <text x={0} y={(14 - c) * 16 + 4} fontSize={wide ? 12 : 17} className="fill-ink-3">{num(c)}°</text>
          </g>
        ))}
        {/* The two readings on the shipment: the hub, then the bridge. */}
        <path d={`M60 ${(14 - atHub) * 16}L160 ${(14 - FACTS.now) * 16}`} strokeWidth={2} className="stroke-ink" />
        {[[60, atHub], [160, FACTS.now]].map(([x, c]) => <circle key={x} cx={x} cy={(14 - c) * 16} r={5} strokeWidth={2} className="fill-mustard stroke-ink" />)}
      </svg>
    )
  };

  const rows = (wide ? WIDE : TALL)[role];
  const spring = { type: 'spring', stiffness: 190, damping: 27 } as const;
  const r = ROLES[role];

  return (
    <section id="people" data-theme="light" data-story ref={ref} className="relative h-[380vh] bg-canvas text-ink">
      <div className="furrows sticky top-0 flex h-svh flex-col overflow-hidden px-5 pb-5 pt-[4.5rem] md:px-8 lg:px-12 md:pb-8 md:pt-24">
        <div className="mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 flex-col lg:grid lg:grid-cols-[0.72fr_1.5fr] lg:gap-14">
          <div className="flex flex-col lg:justify-between">
            <h2 className="display text-balance text-[clamp(1.75rem,3.7vw,3.4rem)]">
              {bn ? <>একই লট, <em className="text-grain">চার জনের চোখে।</em></> : <>One lot, <em className="text-grain">four people looking.</em></>}
            </h2>
            <div role="group" aria-label={tr('Whose view', 'কার চোখে')} className="mt-3 flex gap-1 max-lg:-mx-1 lg:mt-0 lg:flex-col lg:gap-0">
              {ROLES.map((x, i) => (
                <button
                  key={x.to}
                  type="button"
                  aria-pressed={role === i}
                  onClick={() => go(i)}
                  className={`group flex min-h-11 items-baseline justify-between gap-3 text-left transition-colors duration-300 max-lg:flex-1 max-lg:items-center max-lg:justify-center max-lg:border max-lg:px-1.5 lg:border-b lg:py-[clamp(.2rem,.9svh,.625rem)] ${
                    role === i ? 'border-ink text-ink max-lg:bg-ink max-lg:text-canvas' : 'border-ink/25 text-ink-3 hover:border-ink hover:text-ink'
                  }`}
                >
                  <span className="whitespace-nowrap font-semibold max-lg:text-[13.5px] lg:font-normal lg:[font-family:var(--font-display)] lg:text-[clamp(1.6rem,min(3vw,4.6svh),2.9rem)] lg:leading-tight lg:tracking-tight">{x.name}</span>
                  <span className={`text-sm transition-opacity max-lg:hidden ${role === i ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>{x.who}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 min-h-[5.6rem] max-md:[@media(max-height:720px)]:mt-2 max-md:[@media(max-height:720px)]:min-h-0 lg:mt-0 lg:min-h-[11.5rem]" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={role} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
                  <p className="display text-balance text-[clamp(1.35rem,min(2.5vw,3.8svh),2.15rem)] italic leading-[1.12] max-md:[@media(max-height:720px)]:text-[1.1rem]">“{r.q}”</p>
                  <p className="mt-2 max-w-sm text-[15px] text-ink-2 max-lg:hidden">{r.sees}</p>
                  <Link to={r.to} className="mt-1 inline-flex min-h-11 items-center max-md:[@media(max-height:720px)]:mt-0 text-[15px] font-semibold text-leaf underline decoration-1 underline-offset-4 hover:text-ink">{r.cta}</Link>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div
            className="mt-3 grid min-h-0 flex-1 auto-cols-fr gap-1.5 md:gap-2 lg:mt-0"
            style={{ gridTemplateAreas: areas(rows), gridTemplateRows: wide ? `repeat(${rows.length}, minmax(0, 1fr))` : 'repeat(2, minmax(0, 1.4fr)) repeat(4, minmax(0, 1fr))' }}
          >
            {KEYS.map((k) => {
              const t = tiles[k][role];
              const focus = FOCUS[role] === k;
              const cells = sizeOf(rows, k);
              const mid = !focus && cells >= (wide ? 2 : 2);
              const map = k === 'R' && (focus || cells >= 4);
              return (
                <motion.div
                  key={k}
                  layout={!reduce}
                  transition={spring}
                  data-theme={focus ? 'dark' : undefined}
                  style={{ gridArea: k }}
                  className={`relative flex min-w-0 flex-col justify-between overflow-hidden border p-2 max-md:[@media(max-height:720px)]:py-1 md:p-3.5 ${focus ? 'border-canvas bg-canvas text-ink md:p-6' : t.hidden ? 'border-dashed border-ink/25' : mid ? 'border-ink/25 bg-surface' : 'border-line bg-canvas'}`}
                >
                  {map && (
                    <motion.div layout={!reduce} transition={spring} className={`absolute inset-0 ${focus ? '' : 'opacity-60'}`}>
                      <RouteMap t={TRUCK_AT} labels={focus && wide} name={(s) => (s === 'Jamuna Bridge' ? tr(s, 'যমুনা সেতু') : name(s))} fit view={focus ? (wide ? '140 238 290 370' : '70 270 380 215') : '186 236 190 262'} />
                      <div className={`absolute inset-0 ${focus ? 'bg-linear-to-t from-canvas via-canvas/30 to-transparent' : 'bg-linear-to-t from-surface via-surface/50 to-transparent'}`} />
                    </motion.div>
                  )}
                  {k === 'L' && focus && (
                    <motion.div layout={!reduce} transition={spring} className="absolute inset-0">
                      <svg className="size-full bg-night" aria-hidden="true">
                        <defs>
                          <pattern data-theme="light" id="tomato-wall" width="56" height="96" patternUnits="userSpaceOnUse" patternTransform="translate(-8 -14)">
                            {[[1, 0], [-27, 48], [29, 48]].map(([x, y]) => (
                              <g key={`${x}`} transform={`translate(${x} ${y}) scale(2.25)`}>
                                <path d={TOMATO_BODY} className="fill-chili" />
                                <path data-theme="dark" d={TOMATO_CALYX} className="fill-leaf" />
                                <path d="M5.9 14.4c-.5-2 .1-4 1.4-5" fill="none" strokeWidth={1.1} strokeLinecap="round" className="stroke-paper" opacity={0.7} />
                              </g>
                            ))}
                          </pattern>
                        </defs>
                        <rect width="100%" height="100%" fill="url(#tomato-wall)" />
                      </svg>
                      <div className="absolute inset-0 bg-linear-to-t from-night from-20% via-night/45 via-65% to-night/80" />
                    </motion.div>
                  )}
                  <motion.p layout={reduce ? false : 'position'} className={`relative truncate leading-tight ${focus ? 'text-[15px] text-ink-2' : 'text-[12px] text-ink-3 md:text-[13.5px]'}`}>{t.label}</motion.p>
                  {(wide || k === 'T') && !focus && !t.hidden && cells >= 4 && k !== 'R' && (
                    <motion.div layout={reduce ? false : 'position'} className="relative max-md:[@media(max-height:720px)]:hidden">{fill[k]}</motion.div>
                  )}
                  <motion.div layout={reduce ? false : 'position'} className="relative">
                    {t.hidden ? (
                      <Covered cap={t.cap} wide={wide || cells > 1} word={tr('Covered', 'ঢাকা')} />
                    ) : (
                      <>
                        <p className={`display tabular-nums ${bn ? '!leading-[1.15]' : '!leading-none'} ${focus ? 'text-[clamp(2.3rem,min(5.6vw,8.6svh),5rem)]' : cells >= 4 ? 'text-[1.2rem] md:text-[clamp(1.6rem,2.6vw,2.5rem)]' : mid ? 'text-[1.2rem] md:text-[clamp(1.3rem,1.9vw,1.8rem)]' : 'max-md:whitespace-nowrap text-[0.95rem] md:text-[clamp(1.05rem,1.45vw,1.4rem)]'}`}>{t.value}</p>
                        <p className={`mt-1 leading-tight ${focus ? 'text-[15px] text-ink-2 md:text-base' : `text-[12px] text-ink-2 md:text-[13.5px] ${cells < 2 ? 'max-md:hidden' : 'max-md:truncate'}`}`}>{t.cap}</p>
                        {focus && extra[k]}
                      </>
                    )}
                  </motion.div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A value struck out with ink, the way a clerk would. */
function Covered({ cap, word, wide }: { cap: string; word: string; wide: boolean }) {
  return (
    <>
      <span className="sr-only">{word}. </span>
      <motion.span aria-hidden="true" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.45, delay: 0.15, ease: [0.2, 0.7, 0.2, 1] }} className="mb-1.5 block h-5 w-4/5 origin-left bg-ink max-md:[@media(max-height:720px)]:mb-0.5 max-md:[@media(max-height:720px)]:h-2 md:h-6" />
      <span className={`block text-[12px] leading-tight text-ink-3 md:text-[13px] ${wide ? '' : 'sr-only'}`}>{cap}</span>
    </>
  );
}
