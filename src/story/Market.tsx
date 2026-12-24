import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { MAP_H, MAP_PATH, MAP_W, project } from '../data/bangladeshMap';
import { INITIAL_LOGISTICS, INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_WAREHOUSES, type LogisticsShipment, type OrderItem } from '../mockData';
import { Chip, type Tone } from '../ui';
import { useWipeTo } from '../ui/wipe';
import { EASE, clamp01, smoothstep, useRange } from './bits';
import { FACTS, LOT, ORDER, SHIPMENT, useStory } from './data';

/* The marketplace as one surface, seen from above. Scrolling flies a camera from panel to panel.
   Every panel is built from the same sample records the product opens with. */

/* ---------- panels ---------- */

function Panel({ title, meta, children }: { title: string; meta: ReactNode; children: ReactNode }) {
  return (
    <section className="@container flex h-full flex-col border border-line bg-surface" aria-label={title}>
      <header className="flex items-baseline justify-between gap-4 border-b border-line px-4 py-3 @2xl:px-6 @2xl:py-4">
        <h3 className="text-[17px] font-semibold @2xl:text-[21px]">{title}</h3>
        <p className="text-right text-[14px] text-ink-3 @2xl:text-[16px]">{meta}</p>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}

const place = (s: string) => s.split(',')[0];

function LotsPanel() {
  const { tr, name, money, num, temp } = useStory();
  const open = INITIAL_PRODUCTS.filter((p) => p.quantityAvailable > 0);
  return (
    <Panel title={tr("Today's lots", 'আজকের লট')} meta={tr(`${num(open.length)} with stock`, `${num(open.length)}টি লটে মজুত আছে`)}>
      {open.slice(0, 8).map((l) => (
        <Link key={l.id} to={`/marketplace/${l.batchNumber}`} className={`grid h-[12.5%] grid-cols-[1fr_auto] items-center gap-x-4 border-b border-line px-4 last:border-0 hover:bg-sunken @2xl:grid-cols-[1fr_8.5rem_9rem_5.5rem] @2xl:px-6 ${l.id === LOT.id ? 'shadow-[inset_4px_0_0_var(--color-mustard)]' : ''}`}>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold leading-snug @2xl:text-[18px]">{name(l.title)}</span>
            <span className="block truncate text-[13px] text-ink-3 @2xl:text-[15px]">{name(place(l.farmLocation))}<span className="@2xl:hidden">, {num(l.quantityAvailable)} {name(l.unitType)}</span></span>
          </span>
          <span className="text-right text-[15px] font-semibold @2xl:text-[18px]">{money(l.unitPrice)}<span className="hidden font-normal text-ink-3 @2xl:inline"> / {name(l.unitType)}</span></span>
          <span className="hidden text-right text-[17px] text-ink-2 @2xl:block">{num(l.quantityAvailable)} {name(l.unitType)}</span>
          <span className="hidden text-right text-[17px] text-river @2xl:block">{temp(l.storageTempCelsius, Number.isInteger(l.storageTempCelsius) ? 0 : 1)}</span>
        </Link>
      ))}
    </Panel>
  );
}

const TONE: Record<OrderItem['orderStatus'], Tone> = { placed: 'grain', confirmed: 'leaf', processing: 'river', shipped: 'river', delivered: 'plain', cancelled: 'chili' };

function OrdersPanel() {
  const { tr, name, money, num } = useStory();
  const label: Record<OrderItem['orderStatus'], string> = {
    placed: tr('New', 'নতুন'), confirmed: tr('Confirmed', 'নিশ্চিত'), processing: tr('Packing', 'প্যাকিং'), shipped: tr('On the road', 'পথে'), delivered: tr('Delivered', 'পৌঁছেছে'), cancelled: tr('Cancelled', 'বাতিল')
  };
  const live = INITIAL_ORDERS.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus)).length;
  return (
    <Panel title={tr('Order book', 'অর্ডার খাতা')} meta={tr(`${num(live)} open of ${num(INITIAL_ORDERS.length)}`, `${num(INITIAL_ORDERS.length)}টির মধ্যে ${num(live)}টি চলমান`)}>
      {INITIAL_ORDERS.slice(0, 8).map((o) => (
        <div key={o.id} className={`grid h-[12.5%] grid-cols-[1fr_auto] items-center gap-x-4 border-b border-line px-4 last:border-0 @2xl:grid-cols-[4rem_1fr_8.5rem_9.5rem] @2xl:px-6 ${o.id === ORDER.id ? 'shadow-[inset_4px_0_0_var(--color-mustard)]' : ''}`}>
          <span className="hidden font-mono text-[16px] text-ink-3 @2xl:block">{o.orderNumber.slice(-3)}</span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold leading-snug @2xl:text-[18px]">{name(o.buyerName)}</span>
            <span className="block truncate text-[13px] text-ink-3 @2xl:text-[15px]">{name(o.productTitle)}, {num(o.quantity)} {name(o.unitType)}</span>
          </span>
          <span className="hidden @2xl:block"><Chip tone={TONE[o.orderStatus]} className="!text-[15px]">{label[o.orderStatus]}</Chip></span>
          <span className="text-right text-[15px] font-semibold @2xl:text-[18px]">{money(o.totalAmount)}<span className="block text-[13px] font-normal text-ink-3 @2xl:hidden">{label[o.orderStatus]}</span></span>
        </div>
      ))}
    </Panel>
  );
}

const HUB_AT: Record<string, [number, number]> = { Dhaka: project(90.41, 23.81), Rajshahi: project(88.6, 24.37), Bogura: project(89.37, 24.85), Chattogram: project(91.8, 22.35), Sylhet: project(91.87, 24.9) };
const FROM: Record<string, [number, number]> = { [SHIPMENT.trackingCode]: HUB_AT.Bogura, 'TRK-DRY-2026-7731': project(88.64, 25.63), 'TRK-COLD-2026-8813': project(90.53, 23.54), 'TRK-COLD-2026-8806': project(89.7, 24.45) };
const ALONG: Record<LogisticsShipment['status'], number> = { assigned: 0, dispatched: 0.2, in_transit: 0.5, customs_inspection: 0.6, delayed: 0.45, arrived: 0.95, delivered: 1 };
const TRUCK_TONE: Record<LogisticsShipment['status'], [string, string]> = {
  assigned: ['text-ink-3', 'fill-ink-3'], dispatched: ['text-river', 'fill-river'], in_transit: ['text-river', 'fill-river'], customs_inspection: ['text-grain', 'fill-grain'], arrived: ['text-leaf', 'fill-leaf'], delivered: ['text-leaf', 'fill-leaf'], delayed: ['text-chili', 'fill-chili']
};

function useTruckState() {
  const { tr } = useStory();
  return (s: LogisticsShipment['status']) => ({ assigned: tr('Loading', 'লোড হচ্ছে'), dispatched: tr('Left', 'ছেড়েছে'), in_transit: tr('On the road', 'পথে'), customs_inspection: tr('At inspection', 'পরিদর্শনে'), arrived: tr('Arrived', 'এসেছে'), delivered: tr('Delivered', 'পৌঁছেছে'), delayed: tr('Held up', 'আটকে আছে') })[s];
}

function MapPanel() {
  const { tr, name, num, temp } = useStory();
  const state = useTruckState();
  const [cx, cy] = HUB_AT.Dhaka;
  return (
    <Panel title={tr('Trucks', 'ট্রাক')} meta={tr(`${num(INITIAL_LOGISTICS.length)} today`, `আজ ${num(INITIAL_LOGISTICS.length)}টি`)}>
      <div className="grid h-full grid-cols-[1.25fr_1fr]">
        <svg viewBox={`-16 -10 ${MAP_W + 32} ${MAP_H + 20}`} className="h-full w-full p-3" aria-hidden="true">
          <path d={MAP_PATH} className="fill-sunken stroke-ink-3" strokeWidth={2} strokeLinejoin="round" />
          {Object.entries(HUB_AT).map(([n, [x, y]]) => (
            <g key={n}>
              <circle cx={x} cy={y} r={9} className="fill-none stroke-mustard" strokeWidth={3} />
              <text x={n === 'Chattogram' || n === 'Sylhet' ? x - 18 : x + 18} y={y + (n === 'Dhaka' ? -14 : 9)} textAnchor={n === 'Chattogram' || n === 'Sylhet' ? 'end' : 'start'} className="fill-ink text-[30px] font-semibold">{name(n)}</text>
            </g>
          ))}
          {INITIAL_LOGISTICS.map((s) => {
            const [x, y] = FROM[s.trackingCode] ?? HUB_AT.Bogura, f = ALONG[s.status];
            return (
              <g key={s.id}>
                <line x1={x} y1={y} x2={cx} y2={cy} className={`stroke-current ${TRUCK_TONE[s.status][0]} ${s.status === 'in_transit' ? 'flow' : ''}`} strokeWidth={4} opacity={0.85} />
                <rect x={x + (cx - x) * f - 11} y={y + (cy - y) * f - 11} width={22} height={22} className={TRUCK_TONE[s.status][1]} />
              </g>
            );
          })}
        </svg>
        <ul className="self-center pr-4 @2xl:pr-6">
          {INITIAL_LOGISTICS.map((s) => (
            <li key={s.id} className="border-b border-line last:border-0">
              <Link to={`/track/${s.trackingCode}`} className="block py-2.5 hover:text-mustard @2xl:py-4">
                <span className={`block text-[14px] font-semibold @2xl:text-[17px] ${TRUCK_TONE[s.status][0]}`}>{state(s.status)}</span>
                <span className="block text-[14px] leading-snug @2xl:text-[17px]">{name(s.product.replace(/ \(.*/, ''))}</span>
                <span className="block text-[13px] text-ink-3 @2xl:text-[15px]">{temp(s.currentTempCelsius)}<span className="hidden @2xl:inline">, {name(s.driverName)}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

function StoragePanel() {
  const { tr, name, num } = useStory();
  const used = INITIAL_WAREHOUSES.reduce((n, w) => n + w.occupiedTons, 0), all = INITIAL_WAREHOUSES.reduce((n, w) => n + w.capacityTons, 0);
  return (
    <Panel title={tr('Storage by hub', 'হাবে মজুত')} meta={tr(`${num(used)} of ${num(all)} t`, `${num(all)} টনের মধ্যে ${num(used)}`)}>
      <ul className="flex h-full flex-col justify-around px-4 py-3 @2xl:px-6">
        {INITIAL_WAREHOUSES.map((w) => {
          const f = w.occupiedTons / w.capacityTons, tight = f >= 0.8;
          return (
            <li key={w.id}>
              <p className="flex items-baseline justify-between gap-3 text-[15px] @2xl:text-[18px]"><span className="font-semibold">{name(w.region)}</span><span className={tight ? 'text-mustard' : 'text-ink-2'}>{num(w.occupiedTons)} / {num(w.capacityTons)} {tr('t', 'টন')}</span></p>
              <div className="mt-1.5 h-4 bg-sunken @2xl:mt-2 @2xl:h-6"><div className={`h-full ${tight ? 'bg-mustard' : 'bg-leaf'}`} style={{ width: `${f * 100}%` }} /></div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const AXIS = 24;
function TemperaturePanel() {
  const { tr, name, num, temp } = useStory();
  return (
    <Panel title={tr('Temperature log', 'তাপমাত্রার খাতা')} meta={tr('Band is target ±1°C', 'ব্যান্ড: লক্ষ্য ±১°C')}>
      <div className="flex h-full flex-col px-4 pb-3 pt-1 @2xl:px-6">
        <ul className="flex flex-1 flex-col justify-around">
          {INITIAL_LOGISTICS.map((s) => {
            const off = Math.abs(s.currentTempCelsius - s.targetTempCelsius) > 1;
            return (
              <li key={s.id}>
                <p className="flex items-baseline justify-between gap-3 text-[15px] @2xl:text-[18px]"><span className="truncate font-semibold">{name(s.product.replace(/ \(.*/, ''))}</span><span className={`shrink-0 ${off ? 'font-semibold text-chili' : 'text-ink-2'}`}>{temp(s.currentTempCelsius)}</span></p>
                <div className="relative mt-2 h-8 border-b border-ink/25 @2xl:h-11">
                  <span className="absolute inset-y-0 bg-leaf/25" style={{ left: `${((s.targetTempCelsius - 1) / AXIS) * 100}%`, width: `${(2 / AXIS) * 100}%` }} />
                  {off && <span className="absolute top-1/2 h-[2px] bg-chili" style={{ left: `${((s.targetTempCelsius + 1) / AXIS) * 100}%`, width: `${((s.currentTempCelsius - s.targetTempCelsius - 1) / AXIS) * 100}%` }} />}
                  <span className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full @2xl:size-4 ${off ? 'bg-chili' : 'bg-leaf'}`} style={{ left: `${(s.currentTempCelsius / AXIS) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
        <p aria-hidden="true" className="flex justify-between pt-1.5 text-[13px] text-ink-3 @2xl:text-[15px]">{[0, 6, 12, 18, 24].map((n) => <span key={n}>{num(n)}°</span>)}</p>
      </div>
    </Panel>
  );
}

function AttentionPanel() {
  const { tr, name, num, temp } = useStory();
  const warm = INITIAL_LOGISTICS.filter((s) => s.status !== 'delivered' && s.currentTempCelsius - s.targetTempCelsius > 1);
  const fresh = INITIAL_ORDERS.filter((o) => o.orderStatus === 'placed');
  const low = INITIAL_PRODUCTS.filter((p) => p.status === 'low_stock');
  const tight = INITIAL_WAREHOUSES.filter((w) => w.occupiedTons / w.capacityTons >= 0.8);
  const rows: { bar: string; title: string; text: string; to?: string }[] = [
    ...warm.map((s) => ({ bar: 'bg-chili', title: tr(`${s.trackingCode.slice(-4)} is ${temp(s.currentTempCelsius - s.targetTempCelsius)} too warm`, `${num(+s.trackingCode.slice(-4)).replace(/,/g, '')} নম্বর ট্রাক ${temp(s.currentTempCelsius - s.targetTempCelsius)} বেশি গরম`), text: `${name(s.product.replace(/ \(.*/, ''))}, ${tr('driver', 'চালক')} ${name(s.driverName)}`, to: `/track/${s.trackingCode}` })),
    { bar: 'bg-mustard', title: tr(`${num(fresh.length)} new orders to confirm`, `${num(fresh.length)}টি নতুন অর্ডার নিশ্চিত করতে হবে`), text: fresh.map((o) => name(o.buyerName)).join(', ') },
    ...tight.map((w) => ({ bar: 'bg-mustard', title: tr(`${w.region} hub is ${num(Math.round((w.occupiedTons / w.capacityTons) * 100))}% full`, `${name(w.region)} হাব ${num(Math.round((w.occupiedTons / w.capacityTons) * 100))}% ভরা`), text: tr(`${num(w.capacityTons - w.occupiedTons)} t of space left`, `${num(w.capacityTons - w.occupiedTons)} টন জায়গা বাকি`), to: '/network' })),
    { bar: 'bg-river', title: tr(`${num(low.length)} lots are running low`, `${num(low.length)}টি লট শেষের পথে`), text: tr('Under 200 left in each', 'প্রতিটিতে ২০০-এর কম বাকি'), to: '/marketplace' }
  ];
  return (
    <Panel title={tr('Needs attention', 'নজর দিন')} meta={tr(`${num(rows.length)} things`, `${num(rows.length)}টি বিষয়`)}>
      <ul className="flex h-full flex-col">
        {rows.map((r) => {
          const body = (
            <>
              <span aria-hidden="true" className={`w-1 self-stretch @2xl:w-1.5 ${r.bar}`} />
              <span className="min-w-0 self-center">
                <span className="display block text-[1.35rem] !leading-tight @2xl:text-[1.85rem]">{r.title}</span>
                <span className="mt-1 block text-[14px] text-ink-3 @2xl:text-[17px]">{r.text}</span>
              </span>
            </>
          );
          const cls = 'flex h-full gap-4 py-3 pr-4 @2xl:gap-6 @2xl:py-4';
          return <li key={r.title} className="min-h-0 flex-1 border-b border-line pl-4 last:border-0 @2xl:pl-6">{r.to ? <Link to={r.to} className={`${cls} hover:text-mustard`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
        })}
      </ul>
    </Panel>
  );
}

/* ---------- the surface ---------- */

type Rect = { x: number; y: number; w: number; h: number };
type Key = 'lots' | 'orders' | 'map' | 'storage' | 'temps' | 'attention';
const ORDER_OF: Key[] = ['lots', 'orders', 'map', 'storage', 'temps', 'attention'];
const PANELS: Record<Key, () => ReactNode> = { lots: LotsPanel, orders: OrdersPanel, map: MapPanel, storage: StoragePanel, temps: TemperaturePanel, attention: AttentionPanel };
const DRIFT: Record<Key, [number, number, number, number]> = { lots: [-700, -420, -500, -9], orders: [-620, 520, -300, 7], map: [60, -620, -800, 6], storage: [-80, 640, -600, -7], temps: [720, 480, -350, 8], attention: [760, -460, -650, -6] };

const BIG = { w: 2720, h: 1500, at: { lots: { x: 60, y: 130, w: 900, h: 640 }, map: { x: 990, y: 130, w: 780, h: 640 }, attention: { x: 1800, y: 130, w: 860, h: 640 }, orders: { x: 60, y: 800, w: 900, h: 640 }, storage: { x: 990, y: 800, w: 780, h: 640 }, temps: { x: 1800, y: 800, w: 860, h: 640 } } as Record<Key, Rect> };
const SMALL = { w: 840, h: 1580, at: { lots: { x: 30, y: 90, w: 380, h: 470 }, map: { x: 430, y: 90, w: 380, h: 470 }, orders: { x: 30, y: 580, w: 380, h: 470 }, storage: { x: 430, y: 580, w: 380, h: 470 }, temps: { x: 430, y: 1070, w: 380, h: 470 }, attention: { x: 30, y: 1070, w: 380, h: 470 } } as Record<Key, Rect> };

const START = 0.13, END = 0.89, SEG = (END - START) / ORDER_OF.length;

function Floating({ k, i, rect, t, dim, live }: { k: Key; i: number; rect: Rect; t: MotionValue<number>; dim: boolean; live: boolean }) {
  const [dx, dy, dz, rz] = DRIFT[k];
  const own = useTransform(t, (v: number) => 1 - smoothstep((v - i * 0.05) / 0.72));
  const x = useTransform(own, (v: number) => dx * v);
  const y = useTransform(own, (v: number) => dy * v);
  const z = useTransform(own, (v: number) => dz * v);
  const rotate = useTransform(own, (v: number) => rz * v);
  const opacity = useTransform(own, (v: number) => 1 - v * 0.85);
  const Body = PANELS[k];
  return (
    <motion.div inert={!live} className="absolute" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, x, y, z, rotate, opacity }}>
      <div className={`h-full transition-opacity duration-500 ${dim ? 'opacity-20' : ''}`}><Body /></div>
    </motion.div>
  );
}

export default function Market() {
  const still = useReducedMotion();
  return still ? <Still /> : <Flight />;
}

function useCopy() {
  const { tr } = useStory();
  const copy: Record<Key, [string, string]> = {
    lots: [tr("Today's lots", 'আজকের লট'), tr('Who grew it, what a kilo costs, how much is left and how cold it is kept. Press a lot to open it.', 'কে ফলিয়েছেন, কেজি কত, কতটুকু আছে, কত ঠান্ডায় রাখা। লট চাপলেই খুলবে।')],
    orders: [tr('Order book', 'অর্ডার খাতা'), tr('Every order with its buyer, its lot and its money. Order 081 is our tomatoes.', 'প্রতিটি অর্ডারের ক্রেতা, লট ও টাকা। অর্ডার ০৮১ আমাদের টমেটো।')],
    map: [tr('Trucks on the map', 'মানচিত্রে ট্রাক'), tr('Where each truck is and what its thermometer says.', 'কোন ট্রাক কোথায়, আর ভেতরে তাপমাত্রা কত।')],
    storage: [tr('Storage by hub', 'হাবে মজুত'), tr('Five cold stores and the room left in each, so nobody sends a truck to a full one.', 'পাঁচটি হিমাগার আর কোথায় কত জায়গা, যাতে ভরা গুদামে ট্রাক না যায়।')],
    temps: [tr('Temperature log', 'তাপমাত্রার খাতা'), tr('Each truck against the range its own crop needs. Outside the band turns red.', 'প্রতিটি ট্রাক তার ফসলের সীমার মধ্যে আছে কি না। বাইরে গেলেই লাল।')],
    attention: [tr('Needs attention', 'নজর দিন'), tr('The short list for the person on duty, worked out from the other five panels.', 'দায়িত্বে থাকা মানুষটির ছোট তালিকা, বাকি পাঁচটি প্যানেল থেকে তৈরি।')]
  };
  return copy;
}

function Invite() {
  const { tr } = useStory();
  const go = useWipeTo();
  return (
    <>
      <h2 className="display text-[clamp(2.7rem,5.2vw,5.2rem)]">{tr('It is open.', 'বাজার খোলা।')} <em className="block text-mustard">{tr('Come in.', 'ভেতরে আসুন।')}</em></h2>
      <div className="pointer-events-auto mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link to="/marketplace" onClick={(e) => go(e, '/marketplace')} className="agri-btn agri-btn-accent agri-btn-lg">{tr('Open the market', 'বাজার খুলুন')}</Link>
        <Link to={FACTS.trackPath} className="inline-flex min-h-11 items-center font-semibold underline decoration-ink/40 underline-offset-[6px] hover:decoration-mustard">{tr('Track the tomato truck', 'টমেটোর ট্রাক ট্র্যাক করুন')}</Link>
      </div>
    </>
  );
}

function Still() {
  const { tr } = useStory();
  const copy = useCopy();
  return (
    <section id="market" data-theme="dark" data-story className="furrows bg-canvas px-5 py-24 text-ink sm:px-8 lg:px-10 lg:pr-16">
      <h2 className="display max-w-[14ch] text-[clamp(2.7rem,6vw,6rem)]">{tr('The whole market,', 'গোটা বাজার,')} <em className="text-mustard">{tr('on one table.', 'এক টেবিলে।')}</em></h2>
      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        {ORDER_OF.map((k) => {
          const Body = PANELS[k];
          return <div key={k}><p className="mb-3 max-w-prose text-ink-2">{copy[k][1]}</p><div className="h-[30rem]"><Body /></div></div>;
        })}
      </div>
      <div className="mt-16"><Invite /></div>
    </section>
  );
}

function Flight() {
  const { tr, num } = useStory();
  const copy = useCopy();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const { scrollYProgress: enter } = useScroll({ target: ref, offset: ['start end', 'start start'] });
  const [view, setView] = useState({ w: innerWidth, h: innerHeight });
  const [focus, setFocus] = useState(-1); // -1 overview, 0..5 a panel, 6 the invitation
  const phone = view.w < 1024;
  const stage = phone ? SMALL : BIG;

  useEffect(() => {
    const on = () => setView({ w: innerWidth, h: innerHeight });
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  }, []);

  const stops = useMemo(() => {
    const { w: W, h: H } = view;
    const fit = Math.min((W * 0.96) / stage.w, (H * (phone ? 0.62 : 0.8)) / stage.h);
    const all = { x: W / 2 - (stage.w / 2) * fit, y: H * (phone ? 0.4 : 0.47) - (stage.h / 2) * fit, s: fit };
    const list = [{ p: 0, ...all }, { p: START - 0.03, ...all }];
    ORDER_OF.forEach((k, i) => {
      const r = stage.at[k];
      const s = phone ? Math.min((W - 24) / r.w, (H * 0.58) / r.h) : Math.min((W * 0.6) / r.w, (H * 0.76) / r.h);
      const at = { x: (phone ? W / 2 : W * 0.635) - (r.x + r.w / 2) * s, y: (phone ? 72 + (r.h * s) / 2 : H * 0.525) - (r.y + r.h / 2) * s, s };
      list.push({ p: START + SEG * (i + 0.3), ...at }, { p: START + SEG * (i + 0.95), ...at });
    });
    list.push({ p: 0.95, ...all }, { p: 1, ...all });
    return list;
  }, [view, phone, stage]);
  const cam = useRef(stops);
  cam.current = stops;
  const at = (key: 'x' | 'y' | 's') => (v: number) => {
    const c = cam.current;
    let i = 1;
    while (i < c.length - 1 && v > c[i].p) i++;
    const a = c[i - 1], b = c[i];
    return a[key] + (b[key] - a[key]) * smoothstep((v - a.p) / (b.p - a.p || 1));
  };
  const x = useTransform(p, at('x'));
  const y = useTransform(p, at('y'));
  const scale = useTransform(p, at('s'));
  // a new viewport needs a new camera even if nobody scrolls
  useEffect(() => { x.set(at('x')(p.get())); y.set(at('y')(p.get())); scale.set(at('s')(p.get())); }, [stops]); // eslint-disable-line react-hooks/exhaustive-deps

  const settle = useTransform([enter, p], ([e, v]: number[]) => clamp01(e * 0.62 + (v / 0.07) * 0.38));
  const mx = useSpring(0, { stiffness: 60, damping: 18 });
  const my = useSpring(0, { stiffness: 60, damping: 18 });
  const lean = useTransform(p, (v: number) => 1 - smoothstep(v / 0.14) + smoothstep((v - 0.9) / 0.08) * 0.55);
  const rotateX = useTransform([lean, my], ([l, m]: number[]) => l * (phone ? 26 : 32) - m * 2);
  const rotateY = useTransform([lean, mx], ([l, m]: number[]) => l * -6 + m * 2.6);
  const rotateZ = useTransform(lean, (l: number) => l * -7);

  useEffect(() => {
    const el = ref.current!;
    if (phone) return;
    const on = (e: PointerEvent) => {
      mx.set((e.clientX / innerWidth - 0.5) * 2);
      my.set((e.clientY / innerHeight - 0.5) * 2);
    };
    el.addEventListener('pointermove', on);
    return () => el.removeEventListener('pointermove', on);
  }, [phone, mx, my]);

  useMotionValueEvent(p, 'change', (v) => setFocus(v < START ? -1 : v >= 0.91 ? 6 : Math.min(5, Math.floor((v - START) / SEG))));

  const key = focus >= 0 && focus < 6 ? ORDER_OF[focus] : null;
  const jump = (i: number) => {
    const el = ref.current!;
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + (el.offsetHeight - innerHeight) * (START + SEG * (i + 0.6)), behavior: 'smooth' });
  };

  return (
    <section id="market" ref={ref} data-theme="dark" data-story className="relative h-[680vh] bg-canvas text-ink">
      <div className="furrows sticky top-0 h-[100svh] overflow-hidden">
        <div className="absolute inset-0" style={{ perspective: 1900, perspectiveOrigin: '50% 40%' }}>
          <motion.div className="absolute inset-0" style={{ rotateX, rotateY, rotateZ, transformStyle: 'preserve-3d' }}>
            <motion.div className="absolute left-0 top-0" style={{ width: stage.w, height: stage.h, x, y, scale, transformOrigin: '0 0', transformStyle: 'preserve-3d' }}>
              <div aria-hidden="true" className="absolute flex items-baseline justify-between border-b border-ink/25 pb-3" style={{ left: stage.at.lots.x, right: 60, top: phone ? 26 : 46 }}>
                <span className="display text-[30px] lg:text-[44px]">AgriHub</span>
                <span className="text-[16px] text-ink-3 lg:text-[22px]">{tr('Sample data', 'নমুনা তথ্য')}</span>
              </div>
              {ORDER_OF.map((k, i) => <Floating key={k} k={k} i={i} rect={stage.at[k]} t={settle} dim={!!key && key !== k} live={key === k} />)}
            </motion.div>
          </motion.div>
        </div>

        {/* the captions sit over the surface, so the ground behind them is darkened */}
        <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-[44%] w-full bg-[linear-gradient(0deg,var(--canvas)_52%,transparent)] lg:hidden" />
        <div aria-hidden="true" className={`pointer-events-none absolute bottom-0 left-0 hidden h-[85%] w-[60%] bg-[radial-gradient(100%_100%_at_0%_100%,var(--canvas)_38%,transparent_76%)] transition-opacity duration-500 lg:block ${key ? 'opacity-0' : ''}`} />
        <div aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-0 hidden w-[32%] bg-[linear-gradient(90deg,var(--canvas)_60%,transparent)] transition-opacity duration-500 lg:block ${key ? '' : 'opacity-0'}`} />

        <div className="pointer-events-none absolute inset-x-5 bottom-20 sm:inset-x-8 lg:right-auto lg:bottom-12 lg:left-10">
            <motion.div key={focus} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }} className={key ? 'lg:w-[min(27vw,25rem)]' : 'max-w-[46rem]'}>
              {focus === -1 && (
                <>
                  <h2 className="display text-[clamp(2.7rem,6vw,6.2rem)]">{tr('The whole market,', 'গোটা বাজার,')} <em className="block text-mustard">{tr('on one table.', 'এক টেবিলে।')}</em></h2>
                  <p className="mt-3 text-[1.05rem] text-ink-2">{tr('Keep scrolling to move across it.', 'স্ক্রল করে এক প্যানেল থেকে আরেকটিতে যান।')}</p>
                </>
              )}
              {key && (
                <>
                  <h3 className="display text-[clamp(2rem,3.7vw,3.9rem)]">{copy[key][0]}</h3>
                  <p className="mt-2 max-w-[30rem] text-[1rem] leading-relaxed text-ink-2 lg:mt-4 lg:text-[1.05rem]">{copy[key][1]}</p>
                </>
              )}
              {focus === 6 && <Invite />}
            </motion.div>
        </div>

        {/* where the camera is; each mark is also a way to get there */}
        <div className={`absolute bottom-3 left-3 flex sm:left-6 lg:bottom-2 lg:left-8 ${key ? '' : 'invisible'}`}>
          {ORDER_OF.map((k, i) => (
            <button key={k} type="button" onClick={() => jump(i)} aria-label={tr(`Go to ${copy[k][0]}`, `${copy[k][0]} দেখুন`)} aria-current={focus === i ? 'true' : undefined} className="group grid h-11 w-10 place-items-center lg:h-9">
              <span className={`h-[3px] w-7 transition-colors ${focus === i ? 'bg-mustard' : 'bg-ink/30 group-hover:bg-ink/70'}`} />
            </button>
          ))}
          <span className="sr-only">{focus >= 0 && focus < 6 ? `${num(focus + 1)} / ${num(6)}` : ''}</span>
        </div>
      </div>
    </section>
  );
}
