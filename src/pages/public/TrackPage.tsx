import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { AgriHubApi, ApiError, hasConfiguredBackend } from '../../api';
import { placeText } from '../../components/market/names';
import CountryMap, { MapLabel, Truck, useScale } from '../../components/network/CountryMap';
import { along, at, linePath, STOPS } from '../../components/network/geo';
import RouteMap, { usePlayedProgress } from '../../components/network/RouteMap';
import { etaText, progressOf, readingOf, routeOf, RUN_STATUS, shareOf, goodsName, goodsText, type Run } from '../../components/network/run';
import TempTrace, { useTemp } from '../../components/network/TempTrace';
import { personText } from '../../components/portal/roles';
import { useRecords } from '../../components/portal/records';
import StageLine from '../../components/portal/StageLine';
import { latinDigits } from '../../components/portal/validate';
import { useLanguage } from '../../context/LanguageContext';
import { offlineDb } from '../../lib/offlineDb';
import { isWarm } from '../../lib/orderFlow';
import type { OrderItem } from '../../mockData';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber, toBanglaDigits } from '../../utils/formatters';

const SAMPLES = ['TRK-COLD-2026-8812', 'TRK-COLD-2026-8813'];
const clean = (s: string) => latinDigits(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

/** What the public may see: no phone number, no buyer, no price. */
type Found = { run?: Run; status: OrderItem['orderStatus']; orderNumber: string };

async function onServer(code: string): Promise<Found | null> {
  const res = await AgriHubApi.track(code);
  const d: any = res.data;
  if (!res.success || !d) return null;
  const goods = (d.produce_batches || []).map((b: any) => b.produce_title);
  return {
    orderNumber: d.order_number,
    status: d.status === 'delivered' ? 'delivered' : d.status === 'assigned' ? 'processing' : 'shipped',
    run: {
      id: 0, trackingCode: d.tracking_code, orderNumber: d.order_number, product: goods.join(', '), supplierName: d.carrier || '', vehicleNumber: d.vehicle_number || '', driverName: '', driverPhone: '',
      currentTempCelsius: Number(d.temperature_celsius), targetTempCelsius: Number(d.target_temp_celsius ?? d.produce_batches?.[0]?.storage_temp_celsius ?? d.temperature_celsius),
      originHub: d.origin_hub, destinationHub: d.destination_hub, status: d.status, eta: d.estimated_delivery || '', etaAt: d.estimated_delivery ? new Date(d.estimated_delivery.replace(' ', 'T')).toISOString() : undefined,
      checkpoints: d.checkpoints || []
    }
  };
}

export default function TrackPage() {
  const { code } = useParams();
  const { tr } = useLanguage();
  const [server, setServer] = useState<{ code: string; found: Found | null } | null>(null);
  const [waiting, setWaiting] = useState(false);
  usePageTitle(code ? tr(`Tracking ${code}`, `${code} ট্র্যাকিং`) : tr('Track a shipment', 'চালান ট্র্যাক করুন'));

  const local = useRecords(async () => {
    const [shipments, orders] = await Promise.all([offlineDb.shipments.toArray(), offlineDb.orders.toArray()]);
    return { shipments: shipments as Run[], orders };
  });

  useEffect(() => {
    if (!code || !hasConfiguredBackend()) return;
    let gone = false;
    setWaiting(true);
    onServer(code)
      .then((found) => !gone && setServer({ code, found }))
      .catch((e) => !gone && setServer(e instanceof ApiError && e.status === 404 ? { code, found: null } : null))
      .finally(() => !gone && setWaiting(false));
    return () => {
      gone = true;
    };
  }, [code]);

  const found = useMemo<Found | null | undefined>(() => {
    if (!code) return null;
    if (server?.code === code && server.found) return server.found;
    if (!local || local instanceof Error) return local ? null : undefined;
    const want = clean(code);
    const billed = local.orders.find((o) => clean(o.invoiceNumber || '') === want);
    const run = local.shipments.find((s) => clean(s.trackingCode) === want || clean(s.orderNumber) === (billed ? clean(billed.orderNumber) : want));
    const order = local.orders.find((o) => (run ? clean(o.orderNumber) === clean(run.orderNumber) : clean(o.orderNumber) === want || clean(o.invoiceNumber || '') === want));
    if (run) return { run, orderNumber: run.orderNumber, status: order?.orderStatus ?? (run.status === 'delivered' ? 'delivered' : 'shipped') };
    if (order) return { orderNumber: order.orderNumber, status: order.orderStatus };
    return waiting ? undefined : null;
  }, [code, server, local, waiting]);

  const shipments = local && !(local instanceof Error) ? local.shipments : [];
  if (code && found === undefined) return <Waiting />;
  if (code && found?.run) return <Trip key={found.run.trackingCode} run={found.run} status={found.status} />;
  return <Ask missing={code && !found ? code : ''} order={found ?? undefined} shipments={shipments} />;
}

function Waiting() {
  const { tr } = useLanguage();
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4" role="status">
      <p className="display text-3xl text-ink-2">{tr('Looking for the truck…', 'ট্রাক খোঁজা হচ্ছে…')}</p>
    </div>
  );
}

function CodeForm({ initial = '', compact = false }: { initial?: string; compact?: boolean }) {
  const { tr } = useLanguage();
  const navigate = useNavigate();
  const [text, setText] = useState(initial);
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = latinDigits(text).trim().toUpperCase();
    if (!code) return setError(tr('Type a tracking code or an order number.', 'ট্র্যাকিং কোড বা অর্ডার নম্বর লিখুন।'));
    setError('');
    navigate(`/track/${encodeURIComponent(code)}`);
  };
  return (
    <form onSubmit={submit} noValidate className="w-full max-w-xl">
      <label htmlFor="track-code" className={compact ? 'sr-only' : 'mb-2 block text-sm font-semibold'}>{tr('Tracking code or order number', 'ট্র্যাকিং কোড বা অর্ডার নম্বর')}</label>
      <div className="flex">
        <input id="track-code" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? 'track-error' : undefined} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="TRK-COLD-2026-8812" className={`agri-input min-w-0 flex-1 font-mono ${compact ? '' : 'min-h-14! text-lg!'}`} />
        <button type="submit" className={`agri-btn agri-btn-accent -ml-px shrink-0 ${compact ? 'px-3!' : 'min-h-14!'}`} aria-label={tr('Find it', 'খুঁজুন')}>
          <Search className="size-[18px]" strokeWidth={1.9} />
          {!compact && <span className="hidden sm:inline">{tr('Find it', 'খুঁজুন')}</span>}
        </button>
      </div>
      {error && <p id="track-error" role="alert" className="mt-2 text-chili">{error}</p>}
    </form>
  );
}

function Ask({ missing, order, shipments }: { missing: string; order?: Found; shipments: Run[] }) {
  const { language, tr } = useLanguage();
  const navigate = useNavigate();
  const [on, setOn] = useState('');
  const samples = SAMPLES.flatMap((c) => shipments.find((s) => s.trackingCode === c) ?? []);
  return (
    <div data-theme="dark" className="grid bg-canvas text-ink lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <section className="order-2 px-4 pb-14 pt-8 sm:px-8 lg:order-1 lg:flex lg:flex-col lg:justify-center lg:px-12 xl:pl-20">
        {order ? (
          <div className="mb-10 max-w-xl">
            <h1 className="display text-[clamp(2.4rem,5.5vw,4rem)]">{order.status === 'cancelled' ? tr('This order was', 'এই অর্ডারটি') : tr('No truck', 'এখনও ট্রাক')} <em className="text-grain">{order.status === 'cancelled' ? tr('cancelled.', 'বাতিল হয়েছে।') : tr('yet.', 'ঠিক হয়নি।')}</em></h1>
            <p className="mt-4 text-ink-2">{order.status === 'cancelled' ? tr(`${order.orderNumber} will not be delivered.`, `${order.orderNumber} আর পাঠানো হবে না।`) : tr(`${order.orderNumber} is with the grower. The map appears here once a truck is booked.`, `${order.orderNumber} এখন চাষির কাছে। ট্রাক ঠিক হলে এখানে মানচিত্র দেখা যাবে।`)}</p>
            <div className="mt-6"><StageLine status={order.status} /></div>
          </div>
        ) : missing ? (
          <div role="alert" data-testid="track-missing" className="mb-8 max-w-xl">
            <h1 className="display text-[clamp(2.4rem,5.5vw,4rem)]">{tr('We cannot find', 'পাওয়া যায়নি:')} <em className="break-all text-grain">{missing}</em></h1>
            <p className="mt-4 text-ink-2">{tr('An order number starts with AGRI-ORD and an invoice number with INV. Both are on the invoice. A tracking code starts with TRK and is in your workspace once a truck is booked. A letter O in place of a zero is the usual slip.', 'অর্ডার নম্বর শুরু হয় AGRI-ORD দিয়ে, ইনভয়েস নম্বর INV দিয়ে। দুটোই ইনভয়েসে আছে। ট্র্যাকিং কোড শুরু হয় TRK দিয়ে, ট্রাক ঠিক হলে আপনার ওয়ার্কস্পেসে দেখা যায়। শূন্যের জায়গায় O লেখাই সাধারণ ভুল।')}</p>
          </div>
        ) : (
          <>
            <h1 className="display text-[clamp(2.8rem,7vw,5.4rem)]">{tr('Where is', 'আমার ট্রাক')} <em className="text-grain">{tr('my truck?', 'কোথায়?')}</em></h1>
            <p className="mb-8 mt-4 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">{tr('See the road, the last checkpoint, the temperature inside and when it is due. No sign-in needed.', 'পথ, শেষ চেকপয়েন্ট, ভেতরের তাপমাত্রা ও পৌঁছানোর সময় দেখুন। সাইন ইন লাগে না।')}</p>
          </>
        )}
        <CodeForm key={missing} initial={missing} />
        {samples.length > 0 && (
          <div className="mt-10 max-w-xl">
            <h2 className="text-sm text-ink-3">{tr('No code to hand? Two sample trips are on the road.', 'কোড নেই? দুটি নমুনা ট্রিপ এখন পথে।')}</h2>
            <ul className="mt-2 border-t border-line">
              {samples.map((s) => (
                <li key={s.trackingCode} className="border-b border-line">
                  <Link to={`/track/${s.trackingCode}`} onPointerEnter={() => setOn(s.trackingCode)} onPointerLeave={() => setOn('')} onFocus={() => setOn(s.trackingCode)} onBlur={() => setOn('')} className="group flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                    <span>
                      <span className="block font-mono font-semibold group-hover:text-mustard">{s.trackingCode}</span>
                      <span className="text-sm text-ink-3">{goodsName(s.product, language)}</span>
                    </span>
                    <Status run={s} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
      <CountryMap label={tr('Trucks on the road now', 'এখন পথে থাকা ট্রাক')} className="order-1 h-72 sm:h-96 lg:order-2 lg:h-auto" pad={{ top: 28, bottom: 28 }} focus={[at('rangpur'), at('rajshahi'), at('barishal'), at('cumilla')]}>
        {samples.map((s) => <MiniRun key={s.trackingCode} run={s} on={on === s.trackingCode} onOpen={() => navigate(`/track/${s.trackingCode}`)} />)}
      </CountryMap>
    </div>
  );
}

function MiniRun({ run, on, onOpen }: { run: Run; on: boolean; onOpen: () => void }) {
  const k = useScale();
  const route = useMemo(() => routeOf(run), [run]);
  const p = along(route, progressOf(run, route)), tone = isWarm(run) ? 'var(--chili)' : 'var(--color-mustard)';
  return (
    <g onClick={onOpen} className="cursor-pointer">
      <path d={linePath(route.pts)} fill="none" stroke={tone} strokeWidth={(on ? 4 : 2) * k} className="flow" style={{ strokeDasharray: `${3 * k} ${9 * k}` }} />
      <circle cx={p.x} cy={p.y} r={26 * k} fill="transparent" />
      <Truck {...p} tone={tone} />
      <MapLabel x={p.x} y={p.y} dx={20} dy={-8} size={13} tone={on ? tone : 'var(--ink)'}>{run.trackingCode.slice(-4)}</MapLabel>
    </g>
  );
}

function Status({ run }: { run: Run }) {
  const { tr } = useLanguage();
  const warm = isWarm(run), tone = warm || run.status === 'delayed' ? 'bg-chili' : run.status === 'delivered' ? 'bg-leaf' : 'bg-mustard';
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold">
      <span aria-hidden className={`size-2 rounded-full ${tone} ${run.status === 'delivered' ? '' : 'pulse-dot'}`} />
      <span>{tr(...RUN_STATUS[run.status])}{warm && <span className="text-chili">, {tr('warm', 'গরম')}</span>}</span>
    </span>
  );
}

function Trip({ run, status }: { run: Run; status: OrderItem['orderStatus'] }) {
  const { language, tr } = useLanguage();
  const temp = useTemp();
  const stage = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [held, setHeld] = useState<number | null>(null);
  const route = useMemo(() => routeOf(run), [run.originHub, run.destinationHub]);
  const live = run.status !== 'delivered' && run.status !== 'assigned';
  const target = progressOf(run, route, now);
  const played = usePlayedProgress(target, stage);
  const t = held ?? played;
  const warm = isWarm(run);
  const digits = (s: string) => (language === 'bn' ? toBanglaDigits(s) : s);
  const stops = run.checkpoints.map((c) => ({ c, share: shareOf(route, c.location), reading: readingOf(c) }));
  const left = Math.max(0, Math.round(route.km * (1 - target)));

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, [live]);

  const head: Record<Run['status'], [string, string]> = {
    assigned: [tr('Booked,', 'ট্রাক ঠিক,'), tr('not yet loaded', 'এখনও বোঝাই হয়নি')],
    dispatched: [tr('Just', 'এইমাত্র'), tr('left the hub', 'হাব ছেড়েছে')],
    in_transit: [tr('On the road,', 'পথে আছে,'), warm ? tr('running warm', 'তাপ বেশি') : tr('on temperature', 'তাপমাত্রা ঠিক')],
    customs_inspection: [tr('Stopped for', 'থেমে আছে,'), tr('inspection', 'পরিদর্শন চলছে')],
    arrived: [tr('Arrived,', 'পৌঁছেছে,'), tr('being unloaded', 'নামানো হচ্ছে')],
    delivered: [tr('Delivered', 'পণ্য'), tr('and signed for', 'বুঝে নেওয়া হয়েছে')],
    delayed: [tr('Running late,', 'দেরি হচ্ছে,'), warm ? tr('and warm', 'তাপও বেশি') : tr('but on temperature', 'তবে তাপমাত্রা ঠিক')]
  };
  const bad = warm || run.status === 'delayed';

  return (
    <div>
      <div data-theme="dark" className="relative bg-canvas text-ink">
        <div ref={stage} className="lg:absolute lg:inset-0">
          <RouteMap run={run} route={route} t={t} className="h-[22rem] sm:h-[28rem] lg:h-full" pad={PADS} />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-[52%] bg-linear-to-r from-canvas from-55% to-transparent lg:block" />
        </div>
        <div className="pointer-events-none relative mx-auto flex max-w-7xl flex-col justify-between px-4 pb-8 sm:px-6 lg:min-h-[40rem] lg:px-8 lg:py-10">
          <div className="max-w-md">
            <div className="pointer-events-auto hidden max-w-xs lg:block"><CodeForm compact initial={run.trackingCode} /></div>
            <p className="mt-6 font-mono text-sm text-ink-2 lg:hidden">{run.trackingCode}</p>
            <h1 className="display mt-2 text-[clamp(2.6rem,6vw,4.6rem)] lg:mt-10">{head[run.status][0]} <em className={bad ? 'text-chili' : 'text-mustard'}>{head[run.status][1]}</em></h1>
            <p className="mt-4 text-[1.05rem] text-ink-2">{goodsText(run.product, language)}</p>
          </div>
          <dl className="mt-8 grid max-w-md grid-cols-2 border-t border-line lg:mt-16">
            {[
              [run.status === 'delivered' ? tr('Arrival', 'পৌঁছানো') : run.status === 'delayed' ? tr('New arrival time', 'নতুন সময়') : tr('Due', 'পৌঁছানোর কথা'), etaText(run, language) || tr('Not set', 'ঠিক হয়নি')],
              [tr('Inside the truck', 'ট্রাকের ভেতরে'), run.status === 'assigned' ? tr('Not loaded', 'বোঝাই হয়নি') : `${temp(run.currentTempCelsius)}`]
            ].map(([k, v], i) => (
              <div key={k} className={`border-b border-line py-3 ${i ? 'border-l pl-5' : 'pr-3'}`}>
                <dt className="text-sm text-ink-3">{k}</dt>
                <dd className={`display mt-1 text-[1.65rem] ${i && warm ? 'text-chili' : ''}`}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {run.status !== 'assigned' && (
        <div data-theme="dark" className="border-t border-line bg-surface text-ink">
          <div className="mx-auto flex max-w-7xl flex-col gap-x-8 gap-y-1 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
            <label htmlFor="replay" className="shrink-0 text-sm font-semibold">{tr('Drag to replay the trip', 'টেনে পুরো পথ আবার দেখুন')}</label>
            <input id="replay" type="range" min={0} max={1000} value={Math.round(t * 1000)} onChange={(e) => setHeld(Math.min(target, Number(e.target.value) / 1000))} aria-valuetext={tr(`${Math.round(t * route.km)} of ${route.km} km`, `${formatNumber(route.km, 'bn')} কিমির মধ্যে ${formatNumber(Math.round(t * route.km), 'bn')} কিমি`)} className="h-11 w-full min-w-0 cursor-ew-resize lg:flex-1 accent-mustard" />
            <p className="shrink-0 font-mono text-sm tabular-nums text-ink-2">
              {tr(`${Math.round(t * route.km)} of about ${route.km} km`, `প্রায় ${formatNumber(route.km, 'bn')} কিমির ${formatNumber(Math.round(t * route.km), 'bn')} কিমি`)}
              {held !== null && <button type="button" onClick={() => setHeld(null)} className="ml-3 min-h-11 font-sans font-semibold text-mustard underline-offset-4 hover:underline">{tr('Back to now', 'এখনকার জায়গায়')}</button>}
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-x-14 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-16">
        <section aria-labelledby="stops-h">
          <h2 id="stops-h" className="display text-3xl">{tr('Checkpoints', 'চেকপয়েন্ট')}</h2>
          <ol className="mt-4 border-t border-line">
            {stops.map(({ c, share, reading }, i) => {
              const here = held !== null && share !== null && Math.abs(held - share) < 0.004;
              return (
                <li key={i} className="border-b border-line">
                  <button type="button" disabled={share === null} onClick={() => { setHeld(share); stage.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} aria-pressed={here} className={`grid w-full grid-cols-[3.6rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-3.5 text-left transition-colors enabled:hover:bg-sunken ${here ? 'bg-grain-soft' : ''}`}>
                    <span className="font-mono text-sm text-ink-3">{digits(c.time)}</span>
                    <span>
                      <span className="block font-semibold">{placeText(c.location, language)}</span>
                      <span className="block text-ink-2">{placeText(c.note, language)}</span>
                    </span>
                    {reading !== null && <span className={`font-mono text-sm ${reading > run.targetTempCelsius && isWarm({ ...run, status: 'in_transit', currentTempCelsius: reading }) ? 'font-semibold text-chili' : 'text-ink-2'}`}>{temp(reading)}</span>}
                  </button>
                </li>
              );
            })}
            {live && (
              <li className="grid grid-cols-[3.6rem_minmax(0,1fr)] items-baseline gap-x-3 px-1 py-3.5 text-ink-2">
                <span className="font-mono text-sm text-ink-3">{tr('Next', 'এরপর')}</span>
                <span>{tr(`${placeText(run.destinationHub, language)}, about ${left} km to go`, `${placeText(run.destinationHub, language)}, আর প্রায় ${formatNumber(left, 'bn')} কিমি`)}</span>
              </li>
            )}
          </ol>
        </section>

        <section aria-labelledby="temp-h">
          <h2 id="temp-h" className="display text-3xl">{tr('Temperature', 'তাপমাত্রা')}</h2>
          <div className="mt-4 border-t border-line pt-4"><TempTrace run={run} /></div>
          {warm && <p className="mt-4 border-l-2 border-chili bg-chili-soft px-4 py-3 text-chili">{tr('This load is warmer than it should be. The carrier and AgriHub see the same warning; check the goods when they arrive.', 'পণ্য যতটা ঠান্ডা থাকার কথা তার চেয়ে গরম। পরিবহনকারী ও অ্যাগ্রিহাব একই সতর্কতা দেখছে; পৌঁছালে পণ্য দেখে নিন।')}</p>}
        </section>

        <section className="lg:col-span-2" aria-labelledby="order-h">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6">
            <h2 id="order-h" className="display text-3xl">{tr('The order', 'অর্ডার')}</h2>
            <p className="font-mono text-sm text-ink-2">{run.orderNumber}</p>
          </div>
          <div className="mt-5"><StageLine status={status} late={run.status === 'delayed'} /></div>
          <p className="mt-7 text-ink-2">
            {personText(run.supplierName, language)}{run.vehicleNumber && <>, <span className="font-mono text-sm">{run.vehicleNumber}</span></>}
          </p>
          <p className="mt-1 text-sm text-ink-3">
            {live && tr('Between checkpoints the position is an estimate from the arrival time. ', 'দুই চেকপয়েন্টের মাঝের অবস্থান পৌঁছানোর সময় ধরে আনুমানিক। ')}
            {tr('Something wrong?', 'কিছু ভুল?')} <Link to={`/contact?role=buyer&about=${encodeURIComponent(run.trackingCode)}`} className="font-semibold text-leaf underline underline-offset-4">{tr('Tell us', 'আমাদের জানান')}</Link>
          </p>
        </section>
      </div>
    </div>
  );
}

const PADS = typeof window !== 'undefined' && window.innerWidth >= 1024 ? { left: 620, right: 170, top: 60, bottom: 60 } : { left: 40, right: 96, top: 44, bottom: 44 };
