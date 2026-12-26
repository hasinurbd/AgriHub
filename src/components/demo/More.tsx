/* What follows the demo on the front page: a pause, a crate to pass on, the four desks, and facts to try. */
import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowLeft, ArrowRight, FileText, Languages, MoonStar, RotateCcw, Smartphone, Snowflake, Sun, Wifi, WifiOff } from 'lucide-react';
import { sampleSignIn } from '../portal/roles';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import Photo from '../../ui/Photo';
import { useMedia } from '../../ui/hooks';
import { useTilt } from '../../ui/useTilt';
import { wipeTheme } from '../../ui/wipe';
import { formatNumber } from '../../utils/formatters';

const WIDE = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
const H2 = 'display text-balance text-2xl sm:text-4xl';

/** One sentence that lights up word by word as it is scrolled past. */
export function Pause() {
  const { tr } = useLanguage();
  const reduce = useReducedMotion();
  const box = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ['start 0.75', 'end 0.85'] });
  const lit = useMotionValue(2);
  const words = tr('The farmer knows the price. The buyer knows the farm. And nobody has to ask where the truck is.', 'কৃষক জানেন দাম কত। ক্রেতা জানেন কোন খেতের। আর ট্রাক কোথায়, কাউকে জিজ্ঞেস করতে হয় না।').split(' ');
  return (
    <section ref={box} data-theme="dark" data-stage className="relative overflow-hidden bg-canvas text-ink">
      <div aria-hidden className="absolute inset-0 opacity-60"><Photo name="hero" /></div>
      <div aria-hidden className="absolute inset-0 bg-linear-to-b from-canvas via-canvas/60 to-canvas/80" />
      <div className={`${WIDE} relative py-28 lg:py-44`}>
        <p className="display max-w-5xl text-balance text-3xl leading-[1.2]! sm:text-5xl lg:text-6xl">
          {words.map((w, i) => <Word key={`${i}-${w}`} at={reduce ? lit : scrollYProgress} from={i / words.length} to={(i + 1.5) / words.length}>{w}</Word>)}
        </p>
      </div>
    </section>
  );
}

function Word({ at, from, to, children }: { at: MotionValue<number>; from: number; to: number; children: string }) {
  // Read through a function: a native scroll timeline would drop back to the first value at the end.
  const opacity = useTransform(at, (v) => 0.22 + 0.78 * Math.min(1, Math.max(0, (v - from) / (to - from))));
  const rotateX = useTransform(at, (v) => 55 * (1 - Math.min(1, Math.max(0, (v - from) / (to - from)))));
  return <><motion.span style={{ opacity, rotateX, transformPerspective: 500 }} className="inline-block origin-bottom">{children}</motion.span>{' '}</>;
}

type Hand = { name: string; says: string };

/** One crate, two ways to the buyer. Every press passes it on. */
export function Chain() {
  const { tr, language } = useLanguage();
  const [at, setAt] = useState(0);
  const farmer = tr('Farmer', 'কৃষক'), buyer = tr('Buyer', 'ক্রেতা');
  const usual: Hand[] = [
    { name: farmer, says: tr('Rarely learns the final price', 'শেষ দাম প্রায়ই জানেন না') },
    { name: tr('Village trader', 'ফড়িয়া'), says: tr('Adds a cut', 'নিজের ভাগ যোগ করেন') },
    { name: tr('Wholesaler', 'বেপারি'), says: tr('Adds a cut', 'নিজের ভাগ যোগ করেন') },
    { name: tr('Commission agent', 'আড়তদার'), says: tr('Takes a fee', 'কমিশন নেন') },
    { name: tr('Retailer', 'খুচরা বিক্রেতা'), says: tr('Adds a cut', 'নিজের ভাগ যোগ করেন') },
    { name: buyer, says: tr('Cannot see which farm it came from', 'কোন খেতের, জানতে পারেন না') }
  ];
  const ours: Hand[] = [
    { name: farmer, says: tr('Sets the price', 'দাম ঠিক করেন') },
    { name: tr('AgriHub truck', 'অ্যাগ্রিহাব ট্রাক'), says: tr('Writes down the temperature', 'তাপমাত্রা লিখে রাখে') },
    { name: buyer, says: tr('Sees the farm and the harvest day', 'কোন খেতের, কবে তোলা, দেখতে পান') }
  ];
  const last = usual.length - 1, done = at === last;
  const count = (n: number) => tr(n === 1 ? 'Passed on once' : `Passed on ${n} times`, `হাত বদল ${formatNumber(n, language)} বার`);
  const lane = (title: string, hands: Hand[], good: boolean) => {
    const here = Math.min(at, hands.length - 1);
    return (
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h3 className="text-lg font-bold">{title}</h3><p className={`font-semibold tabular-nums ${good ? 'text-leaf' : 'text-chili'}`}>{count(here)}</p></div>
        <ol className={`mt-4 grid gap-2.5 [perspective:1200px] sm:gap-4 ${good ? 'grid-cols-3' : 'grid-cols-3 lg:grid-cols-6'}`}>
          {hands.map((h, i) => {
            const open = i <= here;
            return (
              <li key={i} className="relative">
                <div className={`grid min-h-28 transition-transform duration-700 [transform-style:preserve-3d] motion-reduce:transition-none sm:min-h-32 *:col-start-1 *:row-start-1 *:rounded-2xl *:border *:p-3 *:backface-hidden sm:*:p-4 ${open ? '[transform:rotateY(180deg)]' : ''}`}>
                  <div aria-hidden={open} className="grid place-items-center border-line bg-surface text-center font-bold text-ink-2">{h.name}</div>
                  <div aria-hidden={!open} className={`flex flex-col justify-end [transform:rotateY(180deg)] ${good ? 'border-leaf bg-leaf text-on-leaf' : 'border-chili/40 bg-chili-soft text-chili'}`}>
                    <b className="leading-tight">{h.name}</b><span className="mt-1 text-sm leading-snug">{h.says}</span>
                  </div>
                </div>
                {i === here && <motion.span layoutId={good ? 'crate-ours' : 'crate-usual'} transition={{ type: 'spring', stiffness: 260, damping: 24 }} className="absolute -right-1.5 -top-4 z-10 block w-12 drop-shadow-lg sm:-right-2 sm:w-16"><Crate /></motion.span>}
              </li>
            );
          })}
        </ol>
      </div>
    );
  };
  return (
    <section aria-labelledby="chain-h" className={`${WIDE} py-14 lg:py-20`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div>
          <h2 id="chain-h" className={H2}>{tr('Two ways to the same buyer', 'একই ক্রেতার কাছে দুই পথ')}</h2>
          <p className="mt-2 text-ink-2">{tr('Pass the crate along and count the hands.', 'ক্রেটটি এগিয়ে দিন, কত হাত ঘোরে গুনুন।')}</p>
        </div>
        <button type="button" onClick={() => setAt(done ? 0 : at + 1)} className="agri-btn agri-btn-primary agri-btn-lg min-w-44">{done ? <><RotateCcw aria-hidden className="size-4" />{tr('Start again', 'আবার শুরু')}</> : <>{tr('Pass it on', 'এগিয়ে দিন')}<ArrowRight aria-hidden className="size-4" /></>}</button>
      </div>
      <div className="mt-8 grid gap-8">
        {lane(tr('The usual way', 'এখন যেমন'), usual, false)}
        {lane(tr('With AgriHub', 'অ্যাগ্রিহাবে'), ours, true)}
      </div>
      <p role="status" className="mt-6 min-h-7 text-lg font-semibold">{done ? tr('Five hands the usual way, two with AgriHub.', 'এখন হাত বদল হয় পাঁচবার, অ্যাগ্রিহাবে দুবার।') : ''}</p>
    </section>
  );
}

const Crate = () => (
  <svg viewBox="0 0 80 54" aria-hidden className="block w-full">
    {[14, 31, 49, 66].map((x, k) => <circle key={x} cx={x} cy={k % 2 ? 15 : 18} r="11" fill={k % 2 ? '#ef4444' : '#dc2626'} />)}
    <rect x="1.5" y="20" width="77" height="32" rx="4" fill="#d97706" />
    <path d="M5 30.5h70M5 41.5h70" stroke="#92400e" strokeWidth="2.5" />
    <path d="M12 20v32M68 20v32" stroke="#b45309" strokeWidth="5" />
  </svg>
);

/** The four desks on a turntable. The pictures are taken from this site. */
export function Inside() {
  const { tr, language } = useLanguage();
  const phone = useMedia('(max-width: 639px)');
  const [at, setAt] = useState(0);
  const from = useRef<number | null>(null);
  const tilt = useTilt(4);
  const desks = [
    { shot: 'farmer', name: tr('Farmer', 'কৃষক'), say: tr('Puts crops on sale, confirms orders, books a truck and sees what has been paid.', 'ফসল বিক্রিতে দেন, অর্ডার নিশ্চিত করেন, ট্রাক ডাকেন, কত টাকা পেলেন দেখেন।'), to: sampleSignIn('farmer') },
    { shot: 'buyer', name: tr('Buyer', 'ক্রেতা'), say: tr('Follows every order and its temperature, downloads invoices, orders the same again.', 'প্রতিটি অর্ডার ও তাপমাত্রা দেখেন, ইনভয়েস নামান, একই অর্ডার আবার দেন।'), to: sampleSignIn('buyer') },
    { shot: 'carrier', name: tr('Carrier', 'পরিবহনকারী'), say: tr('Takes open loads and writes down each stop with its temperature.', 'খোলা লোড নেন, প্রতিটি থামা ও তাপমাত্রা লেখেন।'), to: sampleSignIn('supplier') },
    { shot: 'console', name: tr('Administrator', 'অ্যাডমিন'), say: tr('Sees all orders, trucks, members and reports in one console.', 'সব অর্ডার, ট্রাক, সদস্য ও রিপোর্ট এক জায়গায় দেখেন।'), to: '' }
  ];
  const n = desks.length, d = desks[at];
  const turn = (by: number) => setAt((v) => (v + by + n) % n);
  /** Steps from the front: 0 is in front, -1 to its left, 1 to its right, 2 behind. */
  const place = (i: number) => { const s = (i - at + n) % n; return s === n - 1 ? -1 : s; };
  const nudge = (by: number, label: string, Icon: typeof ArrowRight) => <button type="button" aria-label={label} onClick={() => turn(by)} className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-surface transition-colors hover:border-bright hover:text-leaf"><Icon aria-hidden className="size-5" /></button>;
  return (
    <section aria-labelledby="inside-h" className="overflow-hidden border-y border-line bg-sunken">
      <div className={`${WIDE} py-14 lg:py-20`}>
        <h2 id="inside-h" className={H2}>{tr('A desk for everyone', 'সবার জন্য আলাদা ডেস্ক')}</h2>
        <div className="-mx-4 mt-6 flex gap-2 relative overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {desks.map((x, i) => <button key={x.shot} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={`min-h-11 shrink-0 rounded-full border px-5 text-sm font-semibold transition-colors ${i === at ? 'border-leaf bg-leaf text-on-leaf' : 'border-line bg-surface hover:border-bright hover:text-leaf'}`}>{x.name}</button>)}
        </div>
        <motion.div
          onPointerMove={tilt.onPointerMove}
          onPointerLeave={tilt.level}
          onPointerDown={(e) => { from.current = e.clientX; }}
          onPointerUp={(e) => { const dx = e.clientX - (from.current ?? e.clientX); from.current = null; if (Math.abs(dx) > 45) turn(dx < 0 ? 1 : -1); }}
          onPointerCancel={() => { from.current = null; }}
          className="relative mx-auto mt-10 aspect-[39/50] w-[72%] max-w-72 cursor-grab touch-pan-y select-none [perspective:1500px] active:cursor-grabbing sm:aspect-[16/10] sm:w-[64%] sm:max-w-2xl"
        >
          <motion.div style={{ rotateX: tilt.style.rotateX, rotateY: tilt.style.rotateY }} className="absolute inset-0 [transform-style:preserve-3d]">
            {desks.map((x, i) => {
              const s = place(i), front = s === 0;
              return (
                <button
                  key={x.shot}
                  type="button"
                  tabIndex={-1}
                  aria-hidden={!front}
                  aria-label={tr(`The ${x.name.toLowerCase()} desk`, `${x.name} ডেস্ক`)}
                  onClick={(e) => { if (!front && e.detail) setAt(i); }}
                  className={`absolute inset-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_30px_60px_-25px_rgb(0_0_0/.45)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${front ? 'cursor-grab' : 'cursor-pointer'}`}
                  style={{ transform: `translate3d(${s === 2 ? 0 : s * 62}%, 0, ${front ? 0 : s === 2 ? -900 : -420}px) rotateY(${s === 2 ? 0 : s * -38}deg)`, opacity: front ? 1 : s === 2 ? 0 : 0.75, zIndex: front ? 3 : s === 2 ? 0 : 1 }}
                >
                  <img src={`/photos/desks/${x.shot}-${language}${phone ? '-phone' : ''}.webp`} alt="" draggable={false} loading="lazy" className="size-full object-cover object-top" />
                </button>
              );
            })}
          </motion.div>
        </motion.div>
        <div className="mt-9 flex items-center justify-between gap-4">
          {nudge(-1, tr('Previous desk', 'আগের ডেস্ক'), ArrowLeft)}
          <div aria-live="polite" className="flex min-h-36 max-w-xl flex-col items-center text-center sm:min-h-32">
            <h3 className="text-xl font-bold">{d.name}</h3>
            <p className="mt-1 text-pretty text-ink-2">{d.say}</p>
            {d.to
              ? <Link to={d.to} className="agri-btn agri-btn-primary mt-4">{tr('Try this desk', 'এই ডেস্ক খুলে দেখুন')}<ArrowRight aria-hidden className="size-4" /></Link>
              : <p className="mt-4 flex min-h-11 items-center font-semibold text-ink-3">{tr('For the AgriHub team only', 'শুধু অ্যাগ্রিহাব দলের জন্য')}</p>}
          </div>
          {nudge(1, tr('Next desk', 'পরের ডেস্ক'), ArrowRight)}
        </div>
      </div>
    </section>
  );
}

/** The short facts, each with something to press that really does it. */
export function Facts() {
  const { tr, language, setLanguage } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  const [online, setOnline] = useState(true);
  const [waiting, setWaiting] = useState(0);
  const [link, setLink] = useState('');
  const [pdf, setPdf] = useState<'' | 'busy' | 'done' | 'failed'>('');
  const share = async () => {
    const url = window.location.origin;
    try {
      if (navigator.share) { await navigator.share({ title: 'AgriHub', url }); setLink(''); }
      else { await navigator.clipboard.writeText(url); setLink(tr('Link copied. Open it on your phone.', 'লিংক কপি হয়েছে। ফোনে খুলুন।')); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setLink(url);
    }
  };
  const invoice = async () => {
    setPdf('busy');
    try {
      const [{ downloadInvoicePdf }, { buildInvoiceFromOrder }, { INITIAL_ORDERS }] = await Promise.all([import('../../utils/pdfExport'), import('../../utils/invoiceGenerator'), import('../../mockData')]);
      await downloadInvoicePdf(buildInvoiceFromOrder(INITIAL_ORDERS[0]), language);
      setPdf('done');
    } catch {
      setPdf('failed');
    }
  };
  const act = (label: string, onClick: (e: MouseEvent<HTMLButtonElement>) => void, busy = false) => <button type="button" disabled={busy} onClick={onClick} className="agri-btn agri-btn-secondary">{label}</button>;
  const entries = tr(`${waiting} ${waiting === 1 ? 'entry' : 'entries'}`, `${formatNumber(waiting, 'bn')}টি লেখা`);
  return (
    <section aria-labelledby="facts-h" className={`${WIDE} py-14 lg:py-20`}>
      <h2 id="facts-h" className={H2}>{tr('Try it yourself', 'নিজে চালিয়ে দেখুন')}</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Fact icon={Languages} title={tr('English and Bangla', 'বাংলা ও ইংরেজি')} say={tr('Every page, invoice and message, in both.', 'প্রতিটি পাতা, ইনভয়েস ও বার্তা দুই ভাষায়।')}>{act(language === 'en' ? 'বাংলায় দেখুন' : 'See it in English', () => setLanguage(language === 'en' ? 'bn' : 'en'))}</Fact>
        <Fact icon={online ? Wifi : WifiOff} title={tr('Weak signal is fine', 'দুর্বল নেটেও চলে')} say={
          online ? (waiting ? tr(`Signal is back. ${entries} sent.`, `নেট ফিরেছে। ${entries} পাঠানো হয়েছে।`) : tr('If the line drops, your entries wait on the device.', 'নেট চলে গেলেও লেখা ডিভাইসে থেকে যায়।'))
            : waiting ? tr(`${entries} waiting on this device.`, `${entries} এই ডিভাইসে অপেক্ষায়।`) : tr('No signal. Keep working anyway.', 'নেট নেই। তবু কাজ চালিয়ে যান।')
        } alert={!online}>
          {online ? act(tr('Cut the signal', 'নেট কেটে দিন'), () => { setOnline(false); setWaiting(0); }) : <>{act(tr('Write an entry', 'একটি লেখা দিন'), () => setWaiting(waiting + 1))}{act(tr('Bring it back', 'নেট ফেরান'), () => setOnline(true))}</>}
        </Fact>
        <Fact icon={FileText} title={tr('Invoices as PDF', 'পিডিএফ ইনভয়েস')} say={pdf === 'done' ? tr('Saved to your downloads.', 'ডাউনলোডে জমা হয়েছে।') : pdf === 'failed' ? tr('That did not work. Please try again.', 'হলো না। আবার চেষ্টা করুন।') : tr('For every order, with VAT and delivery shown.', 'প্রতিটি অর্ডারে, ভ্যাট ও ডেলিভারিসহ।')}>{act(pdf === 'busy' ? tr('Making it', 'তৈরি হচ্ছে') : tr('Download a sample', 'নমুনা নামান'), () => void invoice(), pdf === 'busy')}</Fact>
        <Fact icon={Snowflake} title={tr('Cold chain on record', 'ঠান্ডার হিসাব থাকে')} say={tr('Each stop and its temperature can be checked later.', 'প্রতিটি থামা ও তাপমাত্রা পরেও দেখা যায়।')}><Link to="/track/TRK-COLD-2026-8812" className="agri-btn agri-btn-secondary">{tr('Look up a truck', 'একটি ট্রাক দেখুন')}</Link></Fact>
        <Fact icon={Smartphone} title={tr('Made for phones', 'ফোনের জন্য তৈরি')} say={link || tr('Works in the browser, with nothing to install.', 'ব্রাউজারেই চলে, কিছু নামাতে হয় না।')}>{act(tr('Send the link', 'লিংক পাঠান'), () => void share())}</Fact>
        <Fact icon={isDark ? MoonStar : Sun} title={tr('Light and dark', 'আলো ও অন্ধকার থিম')} say={tr('Readable in the sun and at night.', 'রোদে ও রাতে সমান পড়া যায়।')}>{act(isDark ? tr('Turn on the light', 'আলো জ্বালান') : tr('Make it night', 'রাত করে দিন'), (e) => wipeTheme(e, toggleTheme))}</Fact>
      </ul>
    </section>
  );
}

function Fact({ icon: Icon, title, say, alert, children }: { icon: typeof Sun; title: string; say: string; alert?: boolean; children: ReactNode }) {
  const tilt = useTilt(6);
  return (
    <motion.li style={tilt.style} onPointerMove={tilt.onPointerMove} onPointerLeave={tilt.level} className={`flex flex-col rounded-2xl border bg-surface p-5 transition-[border-color,box-shadow] duration-200 hover:shadow-[var(--lift)] ${alert ? 'border-chili' : 'border-line hover:border-bright'}`}>
      <Icon aria-hidden className={`size-7 ${alert ? 'text-chili' : 'text-leaf'}`} strokeWidth={1.75} />
      <b className="mt-4 text-lg">{title}</b>
      <p aria-live="polite" className="mt-1 min-h-12 text-ink-2">{say}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-4">{children}</div>
    </motion.li>
  );
}
