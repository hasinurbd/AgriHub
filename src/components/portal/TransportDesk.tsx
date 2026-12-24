/* The carrier's workspace: one run at a time on the map, with the next step always in reach.
   Carriers see goods, places and temperatures. They never see prices, totals or invoices. */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { onServer, type OfflineShipment } from '../../lib/offlineDb';
import { canMoveShipment, isWarm, stopNow, type ShipmentStatus } from '../../lib/orderFlow';
import { Dialog, EmptyState, Field, HoldButton } from '../../ui';
import { formatNumber, localStamp, toBanglaDigits } from '../../utils/formatters';
import { placeText } from '../market/names';
import { STOPS } from '../network/geo';
import RouteMap, { usePlayedProgress } from '../network/RouteMap';
import { etaLabel, etaText, progressOf, readingOf, routeOf, RUN_STATUS, shareOf, goodsName, goodsText, type Run as Trip } from '../network/run';
import TempTrace, { useTemp } from '../network/TempTrace';
import { blockedOn, Desk, useActions } from './kit';
import OpenLoads from './OpenLoads';
import ProfilePanel from './ProfilePanel';
import type { Records } from './records';
import { needed, num } from './validate';

const same = (a?: string, b?: string) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
const ORDER: ShipmentStatus[] = ['delayed', 'customs_inspection', 'arrived', 'in_transit', 'dispatched', 'assigned', 'delivered'];

type Save = (trip: OfflineShipment, change: Partial<OfflineShipment> & { status?: ShipmentStatus }, stop: { location: string; note: string; temp?: number }, done: string) => Promise<boolean>;

export default function TransportDesk({ user, records }: { user: any; records: Records }) {
  const { language, tr } = useLanguage();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const { busy, run, note } = useActions();
  const [code, setCode] = useState('');
  const panel = useRef<HTMLDivElement>(null);

  const trips = records.shipments
    // A server sends a carrier their own runs only, whoever drives.
    .filter((s) => onServer || same(s.supplierName, user.business_name) || same(s.driverName, user.full_name))
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.id - a.id);
  const open = trips.filter((t) => t.status !== 'delivered'), done = trips.filter((t) => t.status === 'delivered');
  const trip = trips.find((t) => t.trackingCode === code) ?? open[0] ?? done[0];
  const blocked = blockedOn(user);
  const booked = new Set(trips.map((t) => t.orderNumber));
  const loads = records.orders.filter((o) => o.openRun && !booked.has(o.orderNumber));
  const alarms = open.filter((t) => isWarm(t) || t.status === 'delayed').length;

  const save: Save = (t, change, stop, said) => {
    setCode(t.trackingCode); // stay on this run when the list re-sorts
    const status = change.status ?? t.status, reading = stop.temp ?? t.currentTempCelsius;
    return run(t.trackingCode, () => saveShipmentOfflineFirst(
      { ...t, ...change, status, currentTempCelsius: reading, checkpoints: [...t.checkpoints, stopNow(stop.location, stop.note, stop.temp)] },
      'update',
      { shipment_id: t.id, status, temperature_celsius: reading, checkpoint_location: stop.location, checkpoint_note: stop.note, ...(change.vehicleNumber ? { vehicle_number: change.vehicleNumber } : {}) }
    ), said);
  };

  const row = (t: OfflineShipment) => {
    const warm = isWarm(t), bad = warm || t.status === 'delayed';
    return (
      <li key={t.trackingCode} className="border-b border-line">
        <button type="button" aria-pressed={t === trip} onClick={() => { setCode(t.trackingCode); if (window.innerWidth < 1024) setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }} className={`relative block w-full px-4 py-3.5 text-left transition-colors ${t === trip ? 'bg-surface' : 'hover:bg-surface/60'}`}>
          {t === trip && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-mustard" />}
          <span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{goodsName(t.product, language)}</span><span className="font-mono text-sm text-ink-3">{t.trackingCode.slice(-4)}</span></span>
          <span className={`mt-0.5 block text-sm ${bad ? 'text-chili' : 'text-ink-2'}`}>{tr(...RUN_STATUS[t.status])}{warm && `, ${tr('warm', 'গরম')}`}{t.status !== 'delivered' && `, ${etaText(t, language)}`}</span>
        </button>
      </li>
    );
  };

  const runs = !trip ? (
    <EmptyState title={tr('No runs yet', 'এখনও কোনো ট্রিপ নেই')}>{tr('When a grower books you for a packed order, the run appears here with its road and target temperature.', 'কোনো চাষি আপনাকে বুক করলে ট্রিপটি পথ ও লক্ষ্য তাপমাত্রাসহ এখানে আসবে।')}</EmptyState>
  ) : (
    <div data-theme="dark" className="border border-line bg-canvas text-ink lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label={tr('Your runs', 'আপনার ট্রিপ')} className="border-b border-line lg:border-b-0 lg:border-r">
        <ul>{open.map(row)}</ul>
        {done.length > 0 && <details className="group" open={!open.length}><summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold text-ink-2">{tr(`Delivered, ${done.length}`, `পৌঁছেছে, ${formatNumber(done.length, 'bn')}টি`)}</summary><ul className="border-t border-line">{done.map(row)}</ul></details>}
      </nav>
      <div ref={panel} className="min-w-0 scroll-mt-16"><OneRun key={trip.trackingCode} trip={trip} save={save} busy={busy !== null || blocked} /></div>
    </div>
  );

  return (
    <>
      <Desk
        user={user}
        run={run}
        busy={busy}
        title={alarms ? <>{tr(`${alarms} ${alarms === 1 ? 'run needs' : 'runs need'}`, `${formatNumber(alarms, 'bn')}টি ট্রিপে`)} <em className="text-chili">{tr('attention', 'নজর দিন')}</em></> : open.length ? <>{tr(`${open.length} ${open.length === 1 ? 'run' : 'runs'}`, `${formatNumber(open.length, 'bn')}টি ট্রিপ`)} <em className="text-grain">{tr('in hand', 'হাতে আছে')}</em></> : <>{tr('The road is', 'পথ এখন')} <em className="text-grain">{tr('clear', 'ফাঁকা')}</em></>}
        tabs={[
          { id: 'runs', label: tr('Runs', 'ট্রিপ'), count: open.length, panel: <>{runs}<OpenLoads orders={loads} user={user} run={run} busy={busy} blocked={blocked} /></> },
          { id: 'profile', label: tr('Profile', 'প্রোফাইল'), panel: <ProfilePanel run={run} busy={busy} /> }
        ]}
      />
      {note}
    </>
  );
}

function OneRun({ trip, save, busy }: { trip: OfflineShipment; save: Save; busy: boolean }) {
  const { language, tr } = useLanguage();
  const temp = useTemp();
  const { warmMargin } = useConsoleSettings();
  const stage = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [delaying, setDelaying] = useState(false);
  const [tries, setTries] = useState(0);
  const view = trip as Trip;
  const route = useMemo(() => routeOf(view), [trip.originHub, trip.destinationHub]);
  const here = progressOf(view, route, now), t = usePlayedProgress(here, stage);
  const warm = isWarm(trip), live = trip.status !== 'assigned' && trip.status !== 'delivered';
  const digits = (s: string) => (language === 'bn' ? toBanglaDigits(s) : s);
  const lastStop = trip.checkpoints[trip.checkpoints.length - 1]?.location ?? trip.originHub;

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);

  const deliver = async () => {
    if (!(await save(trip, { status: 'delivered' }, { location: trip.destinationHub, note: 'Delivered and signed for' }, tr('Delivered. The grower’s payment is released.', 'পৌঁছেছে। চাষির টাকা ছাড়া হয়েছে।')))) setTries((n) => n + 1);
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-4 py-4 sm:px-6">
        <div>
          <h2 className="display text-2xl sm:text-3xl">{placeText(trip.originHub, language)} <span className="text-ink-3">{tr('to', 'থেকে')}</span> {placeText(trip.destinationHub, language)}</h2>
          <p className="mt-1 text-ink-2">{goodsText(trip.product, language)}</p>
        </div>
        <Link to={`/track/${trip.trackingCode}`} className="inline-flex min-h-11 items-center font-mono text-sm text-mustard underline-offset-4 hover:underline">{trip.trackingCode}</Link>
      </div>

      <div ref={stage}><RouteMap run={view} route={route} t={t} className="h-72 border-b border-line sm:h-80" /></div>

      <dl className="grid grid-cols-2 border-b border-line sm:grid-cols-4">
        {([
          [tr('Due', 'পৌঁছানোর কথা'), etaText(view, language) || '…', ''],
          [tr('Still to go', 'বাকি পথ'), trip.status === 'delivered' ? tr('None', 'নেই') : tr(`about ${Math.round(route.km * (1 - here))} km`, `প্রায় ${formatNumber(Math.round(route.km * (1 - here)), 'bn')} কিমি`), ''],
          [tr('Inside', 'ভেতরে'), trip.status === 'assigned' ? tr('Not loaded', 'বোঝাই হয়নি') : temp(trip.currentTempCelsius), warm ? 'text-chili' : ''],
          [tr('Keep at', 'রাখতে হবে'), temp(trip.targetTempCelsius), '']
        ] as const).map(([k, v, tone], i) => <div key={k} className={`px-4 py-3 sm:px-6 ${i % 2 ? 'border-l border-line' : ''} ${i > 1 ? 'max-sm:border-t' : ''} ${i === 2 ? 'sm:border-l' : ''} border-line`}><dt className="text-sm text-ink-3">{k}</dt><dd className={`display mt-0.5 text-xl ${tone}`}>{v}</dd></div>)}
      </dl>

      {warm && (
        <p role="alert" className="border-b border-chili bg-chili-soft px-4 py-4 text-chili sm:px-6">
          <strong>{tr(`${temp(trip.currentTempCelsius - trip.targetTempCelsius)} over target.`, `লক্ষ্যের চেয়ে ${temp(trip.currentTempCelsius - trip.targetTempCelsius)} বেশি।`)}</strong> {tr(`Check the doors and the cooling unit, then write a new reading. The warning clears below ${temp(trip.targetTempCelsius + warmMargin)}.`, `দরজা ও কুলিং ইউনিট দেখুন, তারপর নতুন তাপমাত্রা লিখুন। ${temp(trip.targetTempCelsius + warmMargin)}-এর নিচে নামলে সতর্কতা চলে যাবে।`)}
        </p>
      )}

      <div className="grid lg:grid-cols-2">
        <div className="border-b border-line p-4 sm:p-6 lg:border-b-0 lg:border-r">
          {trip.status === 'assigned' ? <StartForm trip={trip} save={save} busy={busy} /> : trip.status === 'delivered' ? (
            <><h3 className="display text-2xl">{tr('This run is finished', 'ট্রিপটি শেষ')}</h3><p className="mt-2 text-ink-2">{tr('The buyer has the goods and the order is closed.', 'ক্রেতা পণ্য পেয়েছেন, অর্ডার শেষ হয়েছে।')}</p></>
          ) : (
            <>
              <StopForm trip={trip} save={save} busy={busy} />
              <div className="mt-6 flex flex-wrap items-stretch gap-2 border-t border-line pt-6">
                <HoldButton key={`${trip.status}-${tries}`} onConfirm={deliver} disabled={busy} done={tr('Delivered', 'পৌঁছেছে')} className="flex-1">{tr('Hold to mark delivered', 'পৌঁছেছে জানাতে চেপে ধরুন')}</HoldButton>
                {trip.status === 'delayed' || trip.status === 'customs_inspection'
                  ? <button type="button" disabled={busy} onClick={() => save(trip, { status: 'in_transit' }, { location: lastStop, note: 'Moving again' }, tr('Back on the road.', 'আবার পথে।'))} className="agri-btn agri-btn-secondary min-h-12!">{tr('Moving again', 'আবার চলছে')}</button>
                  : canMoveShipment(trip.status, 'delayed') && <button type="button" disabled={busy} onClick={() => setDelaying(true)} className="agri-btn agri-btn-secondary min-h-12!">{tr('Report a delay', 'দেরি জানান')}</button>}
              </div>
            </>
          )}
        </div>
        <div className="p-4 sm:p-6">
          <h3 className="display text-2xl">{tr('Temperature', 'তাপমাত্রা')}</h3>
          <div className="mt-3"><TempTrace run={view} height={150} /></div>
          <h3 className="display mt-7 text-2xl">{tr('Log', 'লেখা আছে')}</h3>
          <ol className="mt-3 border-t border-line">
            {[...view.checkpoints].reverse().map((c, i) => {
              const r = readingOf(c);
              return <li key={view.checkpoints.length - i} className="grid grid-cols-[3.4rem_minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2.5"><span className="font-mono text-sm text-ink-3">{digits(c.time)}</span><span className="min-w-0"><span className="block font-semibold">{placeText(c.location, language)}</span><span className="text-ink-2">{noteText(c.note, language)}</span></span>{r !== null && <span className={`font-mono text-sm ${isWarm({ status: 'in_transit', currentTempCelsius: r, targetTempCelsius: trip.targetTempCelsius }) ? 'text-chili' : 'text-ink-2'}`}>{temp(r)}</span>}</li>;
            })}
          </ol>
        </div>
      </div>
      {live && delaying && <DelayDialog trip={trip} last={lastStop} save={save} busy={busy} onClose={() => setDelaying(false)} />}
    </div>
  );
}

/** Notes this workspace writes itself, so they can be shown in either language. */
const NOTES: Record<string, string> = {
  'Loaded, doors sealed': 'বোঝাই হয়েছে, দরজা সিল করা', 'Moving again': 'আবার চলছে', 'Delivered and signed for': 'পৌঁছেছে, বুঝে নেওয়া হয়েছে', 'Passed, all in order': 'পার হয়েছে, সব ঠিক', 'Packed and ready to load': 'প্যাক করা, তোলার জন্য তৈরি', 'Left the hub': 'হাব ছেড়েছে',
  'Held in traffic': 'যানজটে আটকে', 'Breakdown': 'গাড়ি নষ্ট', 'Bad weather': 'খারাপ আবহাওয়া', 'Waiting at a ferry or toll': 'ফেরি বা টোলে অপেক্ষা', 'Cooling unit fault': 'কুলিং ইউনিটে সমস্যা'
};
export const noteText = (note: string, language: 'en' | 'bn') => (language === 'bn' ? NOTES[note] ?? placeText(note, language) : note);

function TempField({ value, onChange, error, target }: { value: string; onChange: (s: string) => void; error?: string; target: number }) {
  const { tr } = useLanguage();
  const temp = useTemp();
  const { warmMargin } = useConsoleSettings();
  const n = num(value), hot = Number.isFinite(n) && n > target + warmMargin;
  const nudge = (by: number) => onChange(String(Math.round(((Number.isFinite(n) ? n : target) + by) * 10) / 10));
  return (
    <Field label={tr('Temperature inside, °C', 'ভেতরের তাপমাত্রা, °C')} error={error} hint={hot ? <span className="text-chili">{tr(`More than ${temp(target + warmMargin)}: saving this raises a warning.`, `${temp(target + warmMargin)}-এর বেশি: রাখলে সতর্কতা উঠবে।`)}</span> : tr(`Target ${temp(target)}`, `লক্ষ্য ${temp(target)}`)}>
      {(p) => (
        <span className="flex">
          <button type="button" aria-label={tr('Colder', 'কম')} onClick={() => nudge(-0.1)} className="min-h-12 w-12 shrink-0 border border-r-0 border-ink-3 text-xl hover:bg-sunken">−</button>
          <input {...p} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" className={`agri-input min-h-12! min-w-0 rounded-none! text-center font-mono text-xl! ${hot ? 'text-chili!' : ''}`} />
          <button type="button" aria-label={tr('Warmer', 'বেশি')} onClick={() => nudge(0.1)} className="min-h-12 w-12 shrink-0 border border-l-0 border-ink-3 text-xl hover:bg-sunken">+</button>
        </span>
      )}
    </Field>
  );
}

const tempProblem = (s: string, tr: (en: string, bn: string) => string) => {
  const n = num(s);
  return n >= -40 && n <= 60 ? '' : tr('Enter the reading, for example 4.2.', 'তাপমাত্রা লিখুন, যেমন ৪.২।');
};

function StartForm({ trip, save, busy }: { trip: OfflineShipment; save: Save; busy: boolean }) {
  const { tr } = useLanguage();
  const [reading, setReading] = useState(String(trip.targetTempCelsius));
  const [truck, setTruck] = useState(trip.vehicleNumber);
  const [errors, setErrors] = useState<{ reading?: string; truck?: string }>({});
  const [tries, setTries] = useState(0);
  const start = async () => {
    const found = { reading: tempProblem(reading, tr), truck: needed(truck, tr('Enter the number plate.', 'গাড়ির নম্বর লিখুন।')) ?? '' };
    setErrors(found);
    const ok = !found.reading && !found.truck && (await save(trip, { status: 'in_transit', vehicleNumber: truck.trim() }, { location: trip.originHub, note: 'Loaded, doors sealed', temp: num(reading) }, tr('On the road. The buyer can follow you now.', 'পথে নেমেছেন। ক্রেতা এখন দেখতে পাচ্ছেন।')));
    if (!ok) setTries((n) => n + 1);
  };
  return (
    <div>
      <h3 className="display text-2xl">{tr('Load and leave', 'বোঝাই করে রওনা দিন')}</h3>
      <div className="mt-4 space-y-5">
        <TempField value={reading} onChange={setReading} error={errors.reading} target={trip.targetTempCelsius} />
        <Field label={tr('Truck number plate', 'ট্রাকের নম্বর')} error={errors.truck}>{(p) => <input {...p} value={truck} onChange={(e) => setTruck(e.target.value)} autoCapitalize="characters" className="agri-input font-mono" />}</Field>
        <HoldButton key={tries} onConfirm={start} disabled={busy} done={tr('On the road', 'পথে')} className="w-full">{tr('Hold to start the trip', 'যাত্রা শুরু করতে চেপে ধরুন')}</HoldButton>
      </div>
    </div>
  );
}

function StopForm({ trip, save, busy }: { trip: OfflineShipment; save: Save; busy: boolean }) {
  const { language, tr } = useLanguage();
  const route = useMemo(() => routeOf(trip), [trip.originHub, trip.destinationHub]);
  const done = Math.max(0, ...trip.checkpoints.map((c) => shareOf(route, c.location) ?? 0));
  const ahead = route.stops.filter((_, i) => i > 0 && i < route.stops.length - 1 && route.share[i] > done + 0.001);
  const last = trip.checkpoints[trip.checkpoints.length - 1]?.location ?? trip.originHub;
  const [place, setPlace] = useState<string>(ahead[0] ?? 'here');
  const [other, setOther] = useState('');
  const [reading, setReading] = useState(String(trip.currentTempCelsius));
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<{ reading?: string; other?: string }>({});
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = { reading: tempProblem(reading, tr), other: place === 'other' ? needed(other, tr('Name the place.', 'জায়গার নাম লিখুন।')) ?? '' : '' };
    setErrors(found);
    if (found.reading || found.other) return;
    const location = place === 'here' ? last : place === 'other' ? other.trim() : STOPS[place as keyof typeof STOPS].en;
    const onRoad = trip.status === 'dispatched' ? { status: 'in_transit' as const } : {};
    if (await save(trip, onRoad, { location, note: text.trim() || 'Passed, all in order', temp: num(reading) }, tr('Stop and temperature saved.', 'বিরতি ও তাপমাত্রা রাখা হয়েছে।'))) {
      setText('');
      setOther('');
      const next = ahead[ahead.indexOf(place as (typeof ahead)[number]) + 1];
      setPlace(place === 'here' || place === 'other' ? place : next ?? 'here');
    }
  };
  return (
    <form onSubmit={submit} noValidate>
      <h3 className="display text-2xl">{tr('Write a stop', 'বিরতি লিখুন')}</h3>
      <div className="mt-4 space-y-5">
        <TempField value={reading} onChange={setReading} error={errors.reading} target={trip.targetTempCelsius} />
        <Field label={tr('Where are you?', 'কোথায় আছেন?')}>
          {(p) => <select {...p} value={place} onChange={(e) => setPlace(e.target.value)} className="agri-input">{ahead.map((id) => <option key={id} value={id}>{STOPS[id][language]}</option>)}<option value="here">{tr(`Still at ${last}`, `এখনও ${placeText(last, 'bn')}`)}</option><option value="other">{tr('Somewhere else', 'অন্য কোথাও')}</option></select>}
        </Field>
        {place === 'other' && <Field label={tr('Name of the place', 'জায়গার নাম')} error={errors.other}>{(p) => <input {...p} value={other} onChange={(e) => setOther(e.target.value)} className="agri-input" />}</Field>}
        <Field label={tr('Note (optional)', 'কিছু লিখতে চাইলে')}>{(p) => <input {...p} value={text} onChange={(e) => setText(e.target.value)} maxLength={160} className="agri-input" />}</Field>
        <button type="submit" disabled={busy} className="agri-btn agri-btn-primary w-full">{tr('Save stop', 'বিরতি রাখুন')}</button>
      </div>
    </form>
  );
}

function DelayDialog({ trip, last, save, busy, onClose }: { trip: OfflineShipment; last: string; save: Save; busy: boolean; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const formId = useId();
  const reasons = ['Held in traffic', 'Breakdown', 'Bad weather', 'Waiting at a ferry or toll', 'Cooling unit fault'];
  const [reason, setReason] = useState(reasons[0]);
  const [eta, setEta] = useState(() => localStamp(new Date(Math.max(Date.now(), trip.etaAt ? Date.parse(trip.etaAt) : 0) + 2 * 36e5)).replace(' ', 'T'));
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const when = new Date(eta);
    if (!(when.getTime() > Date.now())) return setError(tr('Choose a time that is still ahead.', 'সামনের কোনো সময় দিন।'));
    if (await save(trip, { status: 'delayed', eta: etaLabel(when), etaAt: when.toISOString() }, { location: last, note: reason }, tr('Delay reported. The buyer sees the new time.', 'দেরি জানানো হয়েছে। ক্রেতা নতুন সময় দেখছেন।'))) onClose();
  };
  return (
    <Dialog open onClose={onClose} title={tr('Report a delay', 'দেরি জানান')} footer={<button type="submit" form={formId} disabled={busy} className="agri-btn agri-btn-primary w-full">{tr('Tell the buyer', 'ক্রেতাকে জানান')}</button>}>
      <form id={formId} onSubmit={submit} noValidate className="space-y-5">
        <Field label={tr('What happened?', 'কী হয়েছে?')}>{(p) => <select {...p} data-autofocus value={reason} onChange={(e) => setReason(e.target.value)} className="agri-input">{reasons.map((r) => <option key={r} value={r}>{noteText(r, language)}</option>)}</select>}</Field>
        <Field label={tr('New arrival time', 'নতুন পৌঁছানোর সময়')} error={error}>{(p) => <input {...p} type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} className="agri-input" />}</Field>
      </form>
    </Dialog>
  );
}
