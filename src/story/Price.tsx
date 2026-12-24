/* One kilo of tomatoes, drawn as 120 tomatoes, and how its shop price is shared out.
   The usual chain is an example the visitor edits; the AgriHub side follows the checkout rules. */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { useMedia } from '../ui/hooks';
import { calculateShippingFee, STANDARD_TAX_RATE } from '../utils/pricing';
import { FACTS, useStory } from './data';
import { Opening, Slide, TOMATO_BODY, TOMATO_CALYX } from './b-ui';

const COUNT = 120;
/* Taka per kilo leaving the farm: farmer, local trader, truck, wholesaler, spoiled, shop. */
const EXAMPLE = [42, 14, 8, 16, 12, 28];
const FARMER = 0, SPOILED = 4;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Look = 'farmer' | 'grain' | 'river' | 'plain' | 'spoiled' | 'shop';
const LOOK: Record<Exclude<Look, 'farmer'>, string> = {
  grain: 'fill-grain-soft stroke-grain',
  river: 'fill-river-soft stroke-river',
  plain: 'fill-sunken stroke-ink-2',
  spoiled: 'fill-ink-3 stroke-ink-2',
  shop: 'fill-surface stroke-ink-3'
};

function Tomato({ look, x = 0, y = 0 }: { look: Look; x?: number; y?: number }) {
  const mine = look === 'farmer';
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={TOMATO_BODY} strokeWidth={1} className={mine ? 'fill-chili stroke-chili' : `${LOOK[look]} transition-colors duration-200`} />
      <g style={{ transform: mine ? 'none' : 'scale(0)', transformOrigin: '12px 7px', transition: 'transform .35s cubic-bezier(.3,1.6,.5,1)' }}>
        <path d={TOMATO_CALYX} className="fill-leaf" />
        <path d="M5.9 14.4c-.5-2 .1-4 1.4-5" fill="none" strokeWidth={1.3} strokeLinecap="round" className="stroke-surface" opacity={0.75} />
      </g>
      {look !== 'spoiled' && !mine && <path d="M12 9.2V6.4M12 9.2 8.8 8.4M12 9.2l3.2-.8" fill="none" strokeWidth={1} className={LOOK[look]} />}
      {look === 'spoiled' && <path d="M7 13.5c1.6-1 2.6.8 4.2 0M12.6 16.6c1.4-.8 2.4.6 3.8-.2M13 10.6c1-.5 1.8.4 2.8 0" fill="none" strokeWidth={1.1} className="stroke-canvas" />}
    </g>
  );
}

const Swatch = ({ look }: { look: Look }) => (
  <svg viewBox="2 1 20 21" className="size-5 shrink-0" aria-hidden="true"><Tomato look={look} /></svg>
);

function Pile({ parts, looks, rows, label }: { parts: number[]; looks: Look[]; rows: number; label: string }) {
  const cols = COUNT / rows, total = sum(parts);
  const ends = parts.map((_, i) => sum(parts.slice(0, i + 1)) / total);
  return (
    <svg viewBox={`0 0 ${cols * 24} ${rows * 23}`} className="block w-full" role="img" aria-label={label}>
      {Array.from({ length: COUNT }, (_, i) => {
        const at = (i + 0.5) / COUNT;
        const seg = ends.findIndex((e) => at <= e + 1e-9);
        return <Tomato key={i} look={looks[seg < 0 ? parts.length - 1 : seg]} x={Math.floor(i / rows) * 24} y={(i % rows) * 23} />;
      })}
    </svg>
  );
}

export default function Price() {
  const { tr, num, money, kg, name, bn } = useStory();
  const [v, setV] = useState(EXAMPLE);
  const [touched, setTouched] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const wide = useMedia('(min-width: 768px)');
  const rows = wide ? 3 : 6;

  const price = sum(v);
  const spoil = v[SPOILED] / price;
  const set = (next: number[]) => {
    setTouched(true);
    setV(next);
  };

  const names = [tr('Farmer', 'কৃষক'), tr('Local trader', 'স্থানীয় ফড়িয়া'), tr('Truck hire', 'ট্রাক ভাড়া'), tr('Wholesaler', 'আড়তদার'), tr('Spoiled on the way', 'পথে নষ্ট'), tr('Shop', 'দোকান')];
  const looks: Look[] = ['farmer', 'grain', 'river', 'plain', 'spoiled', 'shop'];

  /* A step's change comes out of the farmer's part, because the shop price stays where it is. */
  const setStep = (i: number, to: number) => {
    const next = [...v];
    const d = clamp(to, 0, v[i] + v[FARMER]) - v[i];
    next[i] += d;
    next[FARMER] -= d;
    set(next);
  };
  /* A better farm price is found in the three margins, in proportion. */
  const setFarm = (to: number) => {
    const pool = v[1] + v[3] + v[5] + v[FARMER];
    const farm = clamp(to, 0, pool), left = pool - farm;
    const w = [v[1], v[3], v[5]].map((x) => x + 0.001);
    const a = Math.round((left * w[0]) / sum(w)), b = Math.min(left - a, Math.round((left * w[1]) / sum(w)));
    set([farm, a, v[2], b, v[SPOILED], left - a - b]);
  };
  const setPrice = (to: number) => {
    const fixed = v[1] + v[2] + v[3] + v[5];
    const p = Math.max(to, Math.ceil(fixed / (1 - spoil)));
    const lost = p * spoil;
    set([p - fixed - lost, v[1], v[2], v[3], lost, v[5]]);
  };

  /* Dividers: move taka between two neighbours. */
  const setEdge = (k: number, left: number) => {
    const pair = v[k] + v[k + 1];
    const to = clamp(left, 0, pair);
    const next = [...v];
    next[k] = to;
    next[k + 1] = pair - to;
    set(next);
  };
  const drag = (k: number) => (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || !bar.current) return;
    const r = bar.current.getBoundingClientRect();
    setEdge(k, Math.round(((e.clientX - r.left) / r.width) * price - sum(v.slice(0, k))));
  };
  const keys = (k: number) => (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: -999, End: 999 }[e.key];
    if (!step) return;
    e.preventDefault();
    setEdge(k, v[k] + step);
  };

  /* The same kilo at checkout. The listed price is the farmer's; delivery and tax are added to the buyer's bill. */
  const listed = FACTS.unitPrice;
  const freight = calculateShippingFee(listed * FACTS.kg, 'dhaka') / FACTS.kg;
  const tax = listed * STANDARD_TAX_RATE;
  const lost = price * spoil;
  const shopLeft = price - listed - freight - tax - lost;
  const direct = [listed, freight, tax, lost, Math.max(0, shopLeft)];
  const directLooks: Look[] = ['farmer', 'river', 'plain', 'spoiled', 'shop'];
  const directNames = [tr('Farmer, the listed price', 'কৃষক, তালিকার দর'), tr('Delivery', 'ডেলিভারি'), tr(`VAT, ${STANDARD_TAX_RATE * 100}%`, `ভ্যাট, ${num(STANDARD_TAX_RATE * 100)}%`), tr('Spoiled, same share', 'নষ্ট, একই হার'), tr('Left for the shop', 'দোকানের জন্য থাকে')];
  const gap = (listed - v[FARMER]) * FACTS.kg;
  const taka = (n: number) => money(Math.round(n * 100) / 100);

  const fig = 'display tabular-nums leading-none text-[clamp(2.6rem,5.4vw,4.6rem)]';
  return (
    <section id="price" data-theme="light" data-story className="furrows bg-canvas px-5 py-24 text-ink md:px-8 lg:px-12 md:py-32">
      <div className="mx-auto max-w-[1280px]">
        <Opening lead={tr('A shop price is easy to see. The farm price inside it is not. Here is one example kilo of tomatoes: pull any part of it and watch who gets less.', 'দোকানের দাম চোখে পড়ে, তার ভেতরে কৃষকের ভাগটা পড়ে না। এখানে এক কেজি টমেটোর একটি উদাহরণ: যেকোনো অংশ টেনে দেখুন, কার ভাগ কমে।')}>
          {bn ? <>জিজ্ঞেস করুন, <em className="text-grain">কৃষকের হাতে কত যায়।</em></> : <>Ask what <em className="text-grain">reaches the farmer.</em></>}
        </Opening>

        <div className="mt-12 border-t border-ink/30 pt-6 md:mt-16">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <div>
              <h3 className="text-lg font-semibold">{tr('Through the usual chain', 'প্রচলিত পথে')}</h3>
              <p className="text-sm text-ink-3">{tr('Example figures, yours to change. Not a national average.', 'উদাহরণের সংখ্যা, আপনি বদলাতে পারেন। এটি জাতীয় গড় নয়।')}</p>
            </div>
            <p className="flex items-end gap-3">
              <span className={`${fig} text-chili`}>{taka(v[FARMER])}</span>
              <span className="pb-1 text-sm leading-tight text-ink-2">{tr('of', '')} {taka(price)}{bn && '-এর মধ্যে'}<br />{tr('reaches the farmer', 'কৃষক পান')}</span>
            </p>
          </div>

          <div ref={bar} className="relative mt-5 border-b-4 border-ink pb-1 pt-6">
            <Pile parts={v} looks={looks} rows={rows} label={names.map((n, i) => `${n} ${taka(v[i])}`).join(', ')} />
            {names.slice(0, 5).map((n, k) => (
              <div
                key={k}
                role="slider"
                tabIndex={0}
                aria-label={tr(`Line between ${n} and ${names[k + 1]}`, `${n} ও ${names[k + 1]}-এর মাঝের দাগ`)}
                aria-valuemin={0}
                aria-valuemax={Math.round(v[k] + v[k + 1])}
                aria-valuenow={Math.round(v[k])}
                aria-valuetext={`${n} ${taka(v[k])}, ${names[k + 1]} ${taka(v[k + 1])}`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.focus({ preventScroll: true });
                }}
                onPointerMove={drag(k)}
                onKeyDown={keys(k)}
                className={`group absolute inset-y-0 w-7 -translate-x-1/2 cursor-ew-resize touch-pan-y select-none outline-none max-md:w-11 ${k ? 'max-md:hidden' : 'z-10'}`}
                style={{ left: `${(sum(v.slice(0, k + 1)) / price) * 100}%` }}
              >
                <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-ink group-focus-visible:w-1 group-focus-visible:bg-grain" />
                <span className={`absolute left-1/2 top-0 -translate-x-1/2 rounded-full border-2 border-ink transition-transform group-hover:scale-125 group-focus-visible:scale-125 group-active:scale-110 ${k ? 'mt-1 size-3.5 bg-canvas' : 'size-6 bg-mustard'}`}>
                  {!k && !touched && <span className="pulse-dot absolute -inset-2 rounded-full border border-grain" />}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-x-6 md:grid-cols-3 lg:grid-cols-6">
            {names.map((n, i) => {
              const isSpoil = i === SPOILED;
              const pct = Math.round(spoil * 1000) / 10;
              return (
                <label key={i} className="border-b border-line pt-3">
                  <span className="flex items-center gap-2 text-sm text-ink-2"><Swatch look={looks[i]} />{n}</span>
                  <span className="display mt-1 block text-2xl tabular-nums">
                    {taka(v[i])}
                    {isSpoil && <span className="font-sans text-sm text-ink-3"> · {num(pct, pct % 1 ? 1 : 0)}%</span>}
                  </span>
                  <Slide
                    min={0}
                    max={isSpoil ? 35 : i === FARMER ? Math.max(price - v[2] - v[SPOILED], 1) : 60}
                    step={1}
                    value={isSpoil ? pct : v[i]}
                    aria-label={isSpoil ? tr('Share of kilos spoiled on the way, percent', 'পথে নষ্ট হওয়া অংশ, শতাংশ') : tr(`${n}, taka per kilo`, `${n}, প্রতি কেজিতে টাকা`)}
                    aria-valuetext={isSpoil ? `${num(pct)}%` : taka(v[i])}
                    onChange={(e) => {
                      const to = Number(e.target.value);
                      if (isSpoil) setStep(i, (to / 100) * price);
                      else if (i === FARMER) setFarm(to);
                      else setStep(i, to);
                    }}
                  />
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1">
            <label className="flex min-w-0 flex-1 basis-72 items-center gap-4 text-sm text-ink-2 sm:max-w-md">
              <span className="shrink-0">{tr('Shop price', 'দোকানের দাম')} <b className="tabular-nums text-ink">{taka(price)}</b></span>
              <Slide min={60} max={200} step={1} value={Math.round(price)} aria-valuetext={taka(price)} onChange={(e) => setPrice(Number(e.target.value))} />
            </label>
            <button type="button" onClick={() => { setV(EXAMPLE); setTouched(false); }} disabled={v === EXAMPLE} className="agri-btn agri-btn-ghost">
              <RotateCcw className="size-4" strokeWidth={1.75} />
              {tr('Reset the example', 'উদাহরণ আগের মতো')}
            </button>
          </div>
        </div>

        <div className="mt-12 border-t border-ink/30 pt-6">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <div>
              <h3 className="text-lg font-semibold">{tr('Sold as a lot on AgriHub', 'অ্যাগ্রিহাবে লট হিসেবে বিক্রি')}</h3>
              <p className="text-sm text-ink-3">{tr(`${name('Bogura Red Tomatoes')}, ${kg(FACTS.kg)}, at the checkout’s own rules.`, `${name('Bogura Red Tomatoes')}, ${kg(FACTS.kg)}, চেকআউটের নিয়মে হিসাব।`)}</p>
            </div>
            <p className="flex items-end gap-3">
              <span className={`${fig} text-chili`}>{taka(listed)}</span>
              <span className="pb-1 text-sm leading-tight text-ink-2">{tr('of', '')} {taka(price)}{bn && '-এর মধ্যে'}<br />{tr('reaches the farmer', 'কৃষক পান')}</span>
            </p>
          </div>
          <div className="mt-5 border-b-4 border-ink pb-1">
            <Pile parts={direct} looks={directLooks} rows={rows} label={directNames.map((n, i) => `${n} ${taka(direct[i])}`).join(', ')} />
          </div>
          <dl className="mt-3 grid gap-x-6 text-sm sm:grid-cols-2 lg:grid-cols-5">
            {directNames.map((n, i) => (
              <div key={i} className="flex items-baseline justify-between gap-3 border-b border-line py-2 lg:block">
                <dt className="flex items-center gap-2 text-ink-2"><Swatch look={directLooks[i]} />{n}</dt>
                <dd className={`display text-xl tabular-nums ${i === 4 && shopLeft < 0 ? 'text-chili' : ''}`}>
                  {i === 4 && shopLeft < 0 ? tr(`${taka(-shopLeft)} short`, `${taka(-shopLeft)} ঘাটতি`) : taka(direct[i])}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-12 grid gap-x-12 gap-y-5 lg:grid-cols-[1.7fr_1fr] lg:items-end">
          <p aria-live="polite" className="display text-balance text-[clamp(1.8rem,3.6vw,3.2rem)] leading-tight">
            {gap === 0
              ? tr('With these numbers the farmer earns the same either way.', 'এই হিসাবে দুই পথেই কৃষকের আয় সমান।')
              : bn
                ? <>{kg(FACTS.kg)}র এই লটে {name(FACTS.farmer)} পান <em className="text-grain">{taka(Math.abs(gap))} {gap > 0 ? 'বেশি' : 'কম'}।</em></>
                : <>On this {kg(FACTS.kg)} lot, that is <em className="text-grain">{taka(Math.abs(gap))} {gap > 0 ? 'more' : 'less'}</em> for {name(FACTS.farmer)}.</>}
          </p>
          <p className="max-w-md text-sm leading-relaxed text-ink-3">
            {tr(
              `At checkout the listed price goes to the farmer. Delivery inside Dhaka (${money(calculateShippingFee(1))} an order, free from ${money(100000)}) and tax are added to the buyer’s bill. There is no commission line. Your spoilage share is applied to both piles.`,
              `চেকআউটে তালিকার পুরো দাম কৃষকের। ঢাকায় ডেলিভারি (অর্ডারপ্রতি ${money(calculateShippingFee(1))}, ${money(100000)} থেকে ফ্রি) আর কর যোগ হয় ক্রেতার বিলে। কোনো কমিশন নেই। নষ্টের একই হার দুই স্তূপেই ধরা হয়েছে।`
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
