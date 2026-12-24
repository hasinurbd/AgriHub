/* The trade, working. Each step hands something to the next, and three figures keep the account.
   A step the visitor scrolls past completes itself, except the last: releasing money takes a person. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useReducedMotion, useScroll } from 'motion/react';
import { Check, RotateCcw } from 'lucide-react';
import { HoldButton } from '../ui';
import { useMedia } from '../ui/hooks';
import { calculateOrderBreakdown } from '../utils/pricing';
import { AT_BRIDGE, AT_HUB, FACTS, LOT, useStory } from './data';
import { RouteMap, STOPS, STOP_AT } from './b-route';
import { Opening, Slide, TOMATO_BODY, TOMATO_CALYX } from './b-ui';

const STOCK = LOT.quantityAvailable + FACTS.kg;
const MAX = 2000, MIN = 50, PER = 20;
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const degrees = (s: string) => Number(s.match(/([\d.]+)°C/)?.[1]);
const BRIDGE = STOP_AT[STOPS.findIndex((s) => s.id === 'Jamuna Bridge')];
const YARD = 24;

/** Clock and thermometer between the readings on the shipment record. */
function readingAt(t: number) {
  const [a, b, f] = t < BRIDGE ? [mins(AT_HUB.time), mins(AT_BRIDGE.time), t / BRIDGE] : [mins(AT_BRIDGE.time), mins(FACTS.etaTime), (t - BRIDGE) / (1 - BRIDGE)];
  const m = Math.round(a + (b - a) * f);
  const c0 = degrees(AT_HUB.note), c1 = degrees(AT_BRIDGE.note);
  return { clock: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, c: t < BRIDGE ? c0 + (c1 - c0) * f : c1 };
}

/** A figure that rolls to its new value and lights up while it moves. */
function Rolling({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  const reduce = useReducedMotion();
  const fmt = useRef(format);
  fmt.current = format;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = last.current;
    if (reduce || from === value) {
      el.textContent = fmt.current(value);
      last.current = value;
      return;
    }
    el.style.color = 'var(--grain)';
    const run = animate(from, value, {
      duration: 0.55,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (n) => { last.current = n; el.textContent = fmt.current(Math.round(n)); },
      onComplete: () => { last.current = value; el.textContent = fmt.current(value); el.style.color = ''; }
    });
    return () => { run.stop(); el.style.color = ''; };
  }, [value, reduce, format]);
  return (
    <>
      <span ref={ref} aria-hidden="true" className="transition-colors duration-500" />
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

function Stage({ word, done, now, children, note, box }: { word: string; done: boolean; now: boolean; children: ReactNode; note: ReactNode; box: (el: HTMLElement | null) => void }) {
  return (
    <li ref={box} className="relative pb-20 pl-9 md:pb-32 md:pl-16">
      <span aria-hidden="true" className={`absolute left-0 top-2.5 grid size-[19px] place-items-center rounded-full border transition-colors duration-300 md:top-6 md:size-[27px] ${done ? 'border-mustard bg-mustard text-night' : now ? 'border-mustard bg-canvas' : 'border-ink-3 bg-canvas'}`}>
        {done ? <Check className="size-3 md:size-4" strokeWidth={3} /> : now && <i className="pulse-dot size-2 rounded-full bg-mustard" />}
      </span>
      <h3 className={`display text-[clamp(2.3rem,5.2vw,4.6rem)] transition-colors duration-500 ${done || now ? 'text-ink' : 'text-ink-3'}`}>{word}</h3>
      <p className="mt-2 max-w-lg text-pretty text-ink-2">{note}</p>
      <div className="mt-6">{children}</div>
    </li>
  );
}

/** Replaces a pressed button, and takes its focus so the keyboard stays in place. */
function Done({ children, focus }: { children: ReactNode; focus: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (focus) ref.current?.focus({ preventScroll: true }); }, [focus]);
  return <p ref={ref} tabIndex={-1} className="outline-none flex min-h-[3.25rem] items-center gap-2.5 font-semibold text-leaf"><Check className="size-5 shrink-0" strokeWidth={2} />{children}</p>;
}

export default function Loop() {
  const { tr, bn, name, num, money, kg, temp, dig } = useStory();
  const reduce = useReducedMotion();
  const wide = useMedia('(min-width: 768px)');
  const list = useRef<HTMLOListElement>(null);
  const stages = useRef<(HTMLElement | null)[]>([]);
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 60%', 'end 60%'] });

  /* 0 listed, 1 ordered, 2 held, 3 loaded, 4 delivered, 5 paid. */
  const [step, setStep] = useState(0);
  const [qty, setQty] = useState(FACTS.kg);
  const [method, setMethod] = useState<'mobile' | 'bank'>('bank');
  const [air, setAir] = useState(YARD);
  const [drive, setDrive] = useState(0);
  const [runs, setRuns] = useState(0);
  const [pressed, setPressed] = useState(0);
  const driving = useRef<{ stop: () => void } | null>(null);
  const cooling = useRef<{ stop: () => void } | null>(null);
  const steered = useRef(false);
  const wait = useRef(false);

  const cool = useCallback(() => {
    if (reduce) return setAir(FACTS.target);
    cooling.current?.stop();
    cooling.current = animate(YARD, FACTS.target, { duration: 0.9, ease: [0.2, 0.7, 0.2, 1], onUpdate: (n) => setAir(n) });
  }, [reduce]);

  /** Reach at least step `n`; anything skipped on the way counts as done. */
  const reach = useCallback((n: number) => {
    setStep((s) => {
      if (n >= 3 && s < 3) queueMicrotask(cool);
      return Math.max(s, n);
    });
  }, [cool]);

  const press = (n: number) => { setPressed(n); reach(n); };

  const seek = useCallback((t: number) => {
    setDrive(t);
    reach(t >= 0.995 ? 4 : 3);
  }, [reach]);

  const startDrive = () => {
    steered.current = true;
    reach(3);
    driving.current?.stop();
    if (reduce) return seek(1);
    const from = drive >= 0.99 ? 0 : drive;
    driving.current = animate(from, 1, { duration: 4.2 * (1 - from) + 0.3, ease: 'linear', onUpdate: seek });
  };
  const steer = (t: number) => {
    steered.current = true;
    driving.current?.stop();
    seek(t);
  };

  const clear = useCallback(() => {
    driving.current?.stop();
    cooling.current?.stop();
    steered.current = false;
    setStep(0);
    setPressed(0);
    setAir(YARD);
    setDrive(0);
    setRuns((r) => r + 1);
  }, []);

  useEffect(() => {
    const on = () => {
      const H = window.innerHeight;
      const rects = stages.current.map((el) => el?.getBoundingClientRect());
      if (wait.current) {
        if (rects[0] && rects[0].bottom > H * 0.5) wait.current = false;
        return;
      }
      for (const i of [0, 1, 2]) if (rects[i] && rects[i]!.bottom < H * 0.42) reach(i + 1);
      const m = rects[4];
      if (m && !steered.current) {
        const t = Math.min(1, Math.max(0, (H * 0.55 - m.top) / (m.height * 0.75)));
        if (t > 0) {
          setDrive((d) => Math.max(d, t));
          reach(t >= 0.995 ? 4 : 3);
        }
      } else if (m && m.bottom < H * 0.42) seek(1);
      if (rects[3] && rects[3].bottom < H * 0.42) reach(3);
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [reach, seek]);
  useEffect(() => () => { driving.current?.stop(); cooling.current?.stop(); }, []);

  const again = () => {
    wait.current = true;
    clear();
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  const pick = (q: number) => {
    setQty(q);
    if (step) clear();
  };

  const bill = calculateOrderBreakdown({ items: [{ productId: LOT.id, title: LOT.title, batchNumber: LOT.batchNumber, unitPrice: FACTS.unitPrice, unitType: 'kg', quantity: qty }], deliveryZone: 'dhaka' });
  const stock = STOCK - (step >= 1 ? qty : 0);
  const held = step >= 2 && step < 5 ? bill.grandTotal : 0;
  const balance = step >= 5 ? bill.subtotal : 0;
  const read = readingAt(drive);
  const cols = wide ? 25 : 20;
  const cells = MAX / PER;
  const passed = STOPS.filter((_, i) => drive >= STOP_AT[i] - 0.004).pop()!;
  const place = (s: string) => (s === 'Jamuna Bridge' ? tr(s, 'যমুনা সেতু') : name(s));

  const account: [string, number, (n: number) => string][] = [
    [tr('Farm stock', 'খামারে মজুত'), stock, kg],
    [tr('Payment held', 'জমা রাখা টাকা'), held, money],
    [tr('Farmer’s balance', 'কৃষকের প্রাপ্তি'), balance, money]
  ];
  const log = [
    tr(`${kg(qty)} set aside for the buyer`, `ক্রেতার জন্য ${kg(qty)} আলাদা`),
    tr(`${money(bill.grandTotal)} paid in and held`, `${money(bill.grandTotal)} জমা, আটকে রাখা`),
    tr(`Loaded at ${temp(FACTS.target, 0)}`, `${temp(FACTS.target, 0)}-এ বোঝাই`),
    tr('Delivered at the Dhaka hub', 'ঢাকা হাবে পৌঁছেছে'),
    tr(`${money(bill.subtotal)} to the farmer`, `${money(bill.subtotal)} কৃষকের`)
  ];

  const stage = (i: number) => ({ done: step > i || (i === 5 && step === 5), now: step === i, box: (el: HTMLElement | null) => { stages.current[i] = el; } });
  const main = 'agri-btn agri-btn-lg agri-btn-accent max-sm:w-full';

  return (
    <section id="loop" data-theme="dark" data-story className="furrows bg-canvas px-5 py-24 text-ink md:px-8 lg:px-12 md:py-36">
      <div className="mx-auto max-w-[1280px]">
        <Opening lead={tr('Six steps, one order. Work them yourself, or scroll and watch the account keep itself. This is a practice run: nothing is bought.', 'ছয়টি ধাপ, একটি অর্ডার। নিজে করে দেখুন, কিংবা স্ক্রল করে হিসাবটা দেখুন। এটি মহড়া, সত্যি কিছু কেনা হচ্ছে না।')}>
          {bn ? <>পুরো কেনাবেচা, <em className="text-grain">নিজের হাতে।</em></> : <>Run the whole trade <em className="text-grain">yourself.</em></>}
        </Opening>

        <div className="mt-14 grid gap-x-16 md:mt-24 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* the account, always in view */}
          <aside aria-label={tr('The account', 'হিসাব')} className="sticky top-[4.25rem] z-[31] -mx-5 mb-12 self-start border-y border-line bg-canvas px-5 py-3 md:-mx-8 md:px-8 lg:order-2 lg:top-28 lg:mx-0 lg:mb-0 lg:border lg:bg-surface lg:p-6">
            <dl className="grid grid-cols-[0.85fr_1.2fr_1fr] gap-3 lg:grid-cols-1 lg:gap-0">
              {account.map(([label, v, f]) => (
                <div key={label} className="min-w-0 lg:border-b lg:border-line lg:py-4 lg:first:pt-0">
                  <dt className="text-[12.5px] leading-tight text-ink-3 lg:text-[15px] lg:text-ink-2">{label}</dt>
                  <dd className="display mt-1 whitespace-nowrap text-[1.08rem] tabular-nums md:text-2xl lg:text-[2.1rem]"><Rolling value={v} format={f} /></dd>
                </div>
              ))}
            </dl>
            <ol className="mt-4 hidden space-y-1.5 text-[15px] lg:block" aria-live="polite">
              {log.map((l, i) => (
                <li key={i} className={`flex gap-2.5 transition-colors duration-300 ${step > i ? 'text-ink' : 'text-ink-3'}`}>
                  <Check aria-hidden="true" className={`mt-1 size-4 shrink-0 text-leaf transition-opacity ${step > i ? '' : 'opacity-0'}`} strokeWidth={2.25} />
                  {l}
                </li>
              ))}
            </ol>
          </aside>

          <div className="relative min-w-0 lg:order-1">
            <div aria-hidden="true" className="absolute bottom-0 left-[9px] top-4 w-px bg-line md:left-[13px]" />
            <motion.div aria-hidden="true" className="absolute bottom-0 left-[9px] top-4 w-px origin-top bg-mustard md:left-[13px]" style={{ scaleY: reduce ? 1 : scrollYProgress }} />
            <ol ref={list} tabIndex={-1} className="outline-none scroll-mt-40 lg:scroll-mt-28">
              <Stage {...stage(0)} done now={false} word={tr('Listed', 'তালিকায়')} note={tr(`${FACTS.farmer} puts ${kg(STOCK)} of red tomatoes on the market at ${money(FACTS.unitPrice)} a kilo. How much would you take?`, `${name(FACTS.farmer)} ${kg(STOCK)} লাল টমেটো বাজারে তুলেছেন, কেজি ${money(FACTS.unitPrice)}। আপনি কতটা নেবেন?`)}>
                <div className="max-w-2xl">
                  <svg viewBox={`0 0 ${cols * 24} ${(cells / cols) * 23}`} className="w-full" aria-hidden="true">
                    {Array.from({ length: cells }, (_, i) => {
                      const on = i < Math.ceil(qty / PER);
                      return (
                        <g key={i} data-theme={on ? 'light' : undefined} transform={`translate(${(i % cols) * 24} ${Math.floor(i / cols) * 23})`}>
                          <path d={TOMATO_BODY} className={`transition-colors duration-150 ${on ? 'fill-chili stroke-chili' : 'fill-transparent stroke-ink opacity-30'}`} />
                          {on && <path data-theme="dark" d={TOMATO_CALYX} className="fill-leaf" />}
                        </g>
                      );
                    })}
                  </svg>
                  <label className="mt-4 flex items-center gap-5">
                    <span className="display w-[6.4rem] shrink-0 whitespace-nowrap text-[1.35rem] tabular-nums md:w-32 md:text-3xl">{kg(qty)}</span>
                    <Slide min={MIN} max={MAX} step={50} value={qty} aria-label={tr('Kilos to order', 'কত কেজি অর্ডার')} aria-valuetext={kg(qty)} onChange={(e) => pick(Number(e.target.value))} />
                  </label>
                  <p className="text-sm text-ink-3">{tr(`One tomato stands for ${kg(PER)}.`, `একটি টমেটো মানে ${kg(PER)}।`)}</p>
                </div>
              </Stage>

              <Stage {...stage(1)} done={step >= 1} now={step === 0} word={tr('Ordered', 'অর্ডার')} note={tr('The kilos are set aside at once, so nobody else can buy them.', 'কেজিগুলো সঙ্গে সঙ্গে আলাদা হয়ে যায়, আর কেউ কিনতে পারে না।')}>
                <dl className="mb-5 max-w-md">
                  {([[`${kg(qty)} × ${money(FACTS.unitPrice)}`, bill.subtotal], [tr('Delivery in Dhaka', 'ঢাকায় ডেলিভারি'), bill.shipping], [tr(`VAT, ${bill.taxRate * 100}%`, `ভ্যাট, ${num(bill.taxRate * 100)}%`), bill.tax]] as [string, number][]).map(([l, v]) => (
                    <div key={l} className="flex justify-between gap-4 border-b border-line py-2"><dt className="text-ink-2">{l}</dt><dd className="tabular-nums">{v ? money(v) : tr('Free', 'ফ্রি')}</dd></div>
                  ))}
                  <div className="flex items-baseline justify-between gap-4 pt-3"><dt className="font-semibold">{tr('Total', 'মোট')}</dt><dd className="display text-2xl tabular-nums">{money(bill.grandTotal)}</dd></div>
                </dl>
                {step >= 1 ? <Done focus={pressed === 1}>{tr(`Order placed for ${kg(qty)}`, `${kg(qty)}র অর্ডার হয়েছে`)}</Done> : <button type="button" className={main} onClick={() => press(1)}>{tr(`Order ${kg(qty)}`, `${kg(qty)} অর্ডার করুন`)}</button>}
              </Stage>

              <Stage {...stage(2)} done={step >= 2} now={step === 1} word={tr('Payment held', 'টাকা জমা')} note={tr('The buyer pays now. The money is marked as held: the farmer can see it is there, and it stays there until the lot arrives.', 'ক্রেতা এখনই টাকা দেন। টাকা জমা হিসেবে থাকে: কৃষক দেখতে পান, তবে লট পৌঁছানো পর্যন্ত তা আটকে থাকে।')}>
                <fieldset className="mb-5 flex max-w-md flex-wrap gap-2" disabled={step >= 2}>
                  <legend className="mb-2 text-sm text-ink-3">{tr('Pay with', 'যেভাবে দেবেন')}</legend>
                  {([['bank', tr('Bank transfer', 'ব্যাংক')], ['mobile', tr('bKash or Nagad', 'বিকাশ বা নগদ')]] as const).map(([id, l]) => (
                    <label key={id} className={`flex min-h-11 cursor-pointer items-center border px-4 font-semibold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-grain ${method === id ? 'border-ink bg-ink text-canvas' : 'border-ink-3 text-ink-2 hover:border-ink hover:text-ink'}`}>
                      <input type="radio" name="loop-pay" className="sr-only" checked={method === id} onChange={() => setMethod(id)} />
                      {l}
                    </label>
                  ))}
                </fieldset>
                {step >= 2 ? <Done focus={pressed === 2}>{step >= 5 ? tr('Held until delivery, now released', 'পৌঁছানো পর্যন্ত জমা ছিল, এখন ছাড়া হয়েছে') : tr(`${money(bill.grandTotal)} held`, `${money(bill.grandTotal)} জমা আছে`)}</Done> : <button type="button" className={main} onClick={() => press(2)}>{tr(`Pay ${money(bill.grandTotal)}`, `${money(bill.grandTotal)} দিন`)}</button>}
              </Stage>

              <Stage {...stage(3)} done={step >= 3} now={step === 2} word={tr('Loaded', 'বোঝাই')} note={tr(`The truck is brought down to the lot’s temperature before the crates go in.`, 'ক্রেট তোলার আগে ট্রাক লটের তাপমাত্রায় নামানো হয়।')}>
                <div className="mb-6 max-w-md">
                  <p className="display text-[clamp(2.6rem,5vw,4rem)] tabular-nums">{temp(step >= 3 ? air : YARD, 0)}</p>
                  <div className="relative mt-3 h-2.5 bg-sunken">
                    <div className={`absolute inset-0 origin-left transition-colors duration-300 ${(step >= 3 ? air : YARD) < 12 ? 'bg-river' : 'bg-chili'}`} style={{ transform: `scaleX(${(step >= 3 ? air : YARD) / 30})` }} />
                    <span className="absolute -inset-y-1.5 w-0.5 bg-ink" style={{ left: `${(FACTS.target / 30) * 100}%` }} />
                  </div>
                  <p className="mt-2.5 text-sm text-ink-3" style={{ paddingLeft: `${(FACTS.target / 30) * 100 - 6}%` }}>{tr(`Target ${temp(FACTS.target, 0)}`, `লক্ষ্য ${temp(FACTS.target, 0)}`)}</p>
                </div>
                {step >= 3 ? <Done focus={pressed === 3}>{tr(`${kg(qty)} on the truck with ${FACTS.driver}`, `${name(FACTS.driver)}-এর ট্রাকে ${kg(qty)}`)}</Done> : <button type="button" className={main} onClick={() => press(3)}>{tr(`Cool to ${temp(FACTS.target, 0)} and load`, `${temp(FACTS.target, 0)}-এ নামিয়ে বোঝাই দিন`)}</button>}
              </Stage>

              <Stage {...stage(4)} done={step >= 4} now={step === 3} word={tr('Delivered', 'পৌঁছেছে')} note={tr('From the Bogura hub, over the Jamuna Bridge, to Dhaka. Drag the truck, or let it drive.', 'বগুড়া হাব থেকে যমুনা সেতু পেরিয়ে ঢাকা। ট্রাক টেনে নিন, কিংবা চলতে দিন।')}>
                <div className="border border-line">
                  <div className="aspect-[10/9] w-full sm:aspect-[16/10]">
                    <RouteMap t={drive} name={place} onSeek={steer} size={wide ? 9.5 : 13} view={wide ? '70 262 460 238' : '108 246 322 290'} />
                  </div>
                  <div className="grid gap-x-6 border-t border-line p-4 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                    <p className="flex items-baseline gap-4 sm:w-64" >
                      <span className="display text-3xl tabular-nums">{dig(read.clock)}</span>
                      <span className="text-[15px] leading-tight text-ink-2">{place(passed.id)}<br /><span className="tabular-nums text-river">{temp(read.c)}</span></span>
                    </p>
                    <Slide min={0} max={1} step={0.01} value={drive} aria-label={tr('Truck along the road', 'রাস্তায় ট্রাকের অবস্থান')} aria-valuetext={`${place(passed.id)}, ${dig(read.clock)}, ${temp(read.c)}`} onChange={(e) => steer(Number(e.target.value))} />
                    <button type="button" className="agri-btn agri-btn-accent" onClick={startDrive}>{drive >= 0.99 ? tr('Drive it again', 'আবার চালান') : tr('Drive to Dhaka', 'ঢাকায় চালান')}</button>
                  </div>
                </div>
              </Stage>

              <Stage {...stage(5)} done={step >= 5} now={step === 4} word={tr('Farmer paid', 'কৃষক টাকা পান')} note={tr('Marking the order delivered releases the payment. This step never happens by itself, so hold the button.', 'অর্ডার পৌঁছেছে বলে চিহ্নিত করলেই টাকা ছাড়া হয়। এই ধাপ নিজে থেকে হয় না, তাই বোতামটি চেপে ধরে রাখুন।')}>
                <div className="max-w-md">
                  <HoldButton key={runs} ms={900} className="w-full" onConfirm={() => { driving.current?.stop(); steered.current = true; setDrive(1); reach(5); }} done={tr('Released', 'ছাড়া হয়েছে')}>
                    {tr(`Hold to release ${money(bill.subtotal)}`, `${money(bill.subtotal)} ছাড়তে চেপে ধরুন`)}
                  </HoldButton>
                  {step >= 5 && (
                    <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                      <p className="display mt-6 text-balance text-[1.7rem] leading-tight">
                        {bn ? <>{name(FACTS.farmer)} পেলেন <em className="text-grain">{money(bill.subtotal)}</em>, তালিকার পুরো দাম।</> : <>{FACTS.farmer} has <em className="text-grain">{money(bill.subtotal)}</em>, the full listed price.</>}
                      </p>
                      <p className="mt-2 text-ink-2">{tr(`The other ${money(bill.shipping + bill.tax)} was ${bill.shipping ? 'delivery and VAT' : 'VAT'}.`, `বাকি ${money(bill.shipping + bill.tax)} ${bill.shipping ? 'ডেলিভারি ও ভ্যাট' : 'কর'}।`)}</p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        <button type="button" onClick={again} className="agri-btn agri-btn-secondary"><RotateCcw className="size-4" strokeWidth={1.75} />{tr('Run it again', 'আবার শুরু')}</button>
                        <Link to={FACTS.trackPath} className="agri-btn agri-btn-ghost">{tr('Track the sample truck', 'নমুনা ট্রাকটি ট্র্যাক করুন')}</Link>
                      </div>
                    </motion.div>
                  )}
                </div>
              </Stage>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
