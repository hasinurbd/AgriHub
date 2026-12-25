/* The jobs an operator does most, each in its own dialog, opened from any screen. */
import { useMemo, useState } from 'react';
import { Dialog, Field } from '../../ui';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { generateTempId } from '../../lib/syncService';
import { onServer, type OfflineOrder, type OfflineProduct, type OfflineShipment } from '../../lib/offlineDb';
import { pastSellBy, nextOrderNumber, placeOrder, SHIPMENT_NEXT, stopNow, withLastStop, type ShipmentStatus } from '../../lib/orderFlow';
import { useDesk } from '../../pages/admin/state';
import { shipmentWords } from '../../pages/admin/labels';
import { calculateOrderBreakdown, type DeliveryZone, type PaymentMethod } from '../../utils/pricing';
import { formatPaymentMethodLabel } from '../../utils/invoiceGenerator';
import { formatCurrency, formatNumber, formatQuantity, formatTemp, localStamp, toBanglaDigits } from '../../utils/formatters';
import { lotTitle, placeText } from '../market/names';
import { STOPS } from '../network/geo';
import { etaLabel, etaText, readingOf, routeOf, type Checkpoint, type Run } from '../network/run';
import { PasswordInput } from '../portal/PasswordInput';
import { moneyBack } from '../portal/kit';
import { bdPhone, emailError, num, phoneError } from '../portal/validate';
import { Confirm, FormFoot } from './kit';
import { useForm } from './useForm';

const localInput = (d: Date) => localStamp(d).replace(' ', 'T');
const FormError = ({ text }: { text?: string | null }) => (text ? <p role="alert" className="rounded-lg bg-chili-soft px-3 py-2 text-sm text-chili">{text}</p> : null);

/** Whichever dialog the desk has asked for. */
export function TaskDialogs() {
  const { task, start } = useDesk();
  const close = () => start(null);
  if (!task) return null;
  if (task.kind === 'truck') return <BookTruck order={task.order} onClose={close} />;
  if (task.kind === 'stop') return <LogStop shipment={task.shipment} onClose={close} />;
  if (task.kind === 'correct') return <CorrectStop shipment={task.shipment} onClose={close} />;
  if (task.kind === 'cancel') return <CancelOrder order={task.order} onClose={close} />;
  if (task.kind === 'order') return <RecordOrder lot={task.lot} onClose={close} />;
  return <ServerSignIn onClose={close} />;
}

function BookTruck({ order: given, onClose }: { order?: OfflineOrder; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { orders, shipments, users, products, warehouses, say } = useDesk();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const booked = new Set(shipments.map((s) => s.orderNumber));
  const waiting = orders.filter((o) => (o.orderStatus === 'confirmed' || o.orderStatus === 'processing') && !booked.has(o.orderNumber));
  // A server takes verified carriers only.
  const carriers = users.filter((u) => u.role === 'supplier' && (!onServer || u.is_verified));
  const lotOf = (o?: OfflineOrder) => o && (products.find((p) => p.id === o.items?.[0]?.productId) ?? products.find((p) => p.batchNumber === o.batchNumber));
  const near = (text = '') => warehouses.find((w) => text.toLowerCase().includes(w.region.toLowerCase()))?.name;

  const preset = (o?: OfflineOrder) => {
    const lot = lotOf(o);
    const target = Number.isFinite(lot?.storageTempCelsius) ? lot!.storageTempCelsius : 5;
    const farm = lot?.farmLocation.split(',')[0] || warehouses[0]?.name || '';
    const to = near(o?.deliveryAddress) ?? near('Dhaka') ?? '';
    const hub = near(lot?.farmLocation) ?? farm;
    return {
      from: hub === to ? farm : hub, // within one district the truck starts at the farm
      to,
      target: String(target),
      reading: String(target)
    };
  };
  const first = given ?? waiting[0];
  const f = useForm(
    { order: first?.orderNumber ?? '', carrier: String(carriers[0]?.id ?? ''), truck: '', driver: carriers[0]?.full_name ?? '', phone: carriers[0]?.phone ?? '', due: localInput(new Date(Date.now() + 8 * 3600e3)), ...preset(first) },
    (v) => ({
      order: v.order ? null : tr('Choose an order.', 'একটি অর্ডার বাছুন।'),
      carrier: v.carrier ? null : tr('Choose a carrier.', 'পরিবহনকারী বাছুন।'),
      truck: v.truck.trim().length >= 3 ? null : tr('Enter the truck number.', 'ট্রাকের নম্বর লিখুন।'),
      driver: v.driver.trim().length >= 2 ? null : tr('Enter the driver’s name.', 'চালকের নাম লিখুন।'),
      phone: phoneError(v.phone, tr),
      from: v.from.trim() ? null : tr('Say where it leaves from.', 'কোথা থেকে যাবে লিখুন।'),
      to: !v.to.trim() ? tr('Say where it goes.', 'কোথায় যাবে লিখুন।') : v.to.trim() === v.from.trim() ? tr('The two places are the same.', 'দুটি জায়গা একই।') : null,
      due: !v.due || new Date(v.due) <= new Date() ? tr('Pick a time still to come.', 'সামনের কোনো সময় দিন।') : null,
      target: num(v.target) >= -30 && num(v.target) <= 40 ? null : tr('Between −30 and 40.', '−৩০ থেকে ৪০-এর মধ্যে।'),
      reading: num(v.reading) >= -30 && num(v.reading) <= 50 ? null : tr('Between −30 and 50.', '−৩০ থেকে ৫০-এর মধ্যে।')
    }),
    async (v) => {
      const order = orders.find((o) => o.orderNumber === v.order)!;
      const carrier = users.find((u) => String(u.id) === v.carrier)!;
      const target = num(v.target);
      const year = new Date().getFullYear();
      const used = shipments.map((s) => Number(/-(\d+)$/.exec(s.trackingCode)?.[1] ?? 0));
      const due = new Date(v.due);
      const saved = await saveShipmentOfflineFirst(
        {
          trackingCode: `TRK-${target >= 15 ? 'DRY' : 'COLD'}-${year}-${Math.max(8800, ...used) + 1}`,
          orderNumber: order.orderNumber,
          product: `${order.productTitle} (${formatNumber(order.quantity)} ${order.unitType})`,
          supplierName: carrier.business_name || carrier.full_name,
          vehicleNumber: v.truck.trim().toUpperCase(),
          driverName: v.driver.trim(),
          driverPhone: bdPhone(v.phone)!,
          currentTempCelsius: num(v.reading),
          targetTempCelsius: target,
          originHub: v.from.trim(),
          destinationHub: v.to.trim(),
          status: 'assigned',
          eta: etaLabel(due),
          etaAt: due.toISOString(),
          checkpoints: [stopNow(v.from.trim(), 'Truck booked', num(v.reading))]
        },
        'create',
        { order_id: order.id, supplier_id: carrier.id, origin_hub: v.from.trim(), destination_hub: v.to.trim(), vehicle_number: v.truck.trim().toUpperCase(), driver_name: v.driver.trim(), driver_phone: bdPhone(v.phone)!, temperature_celsius: num(v.reading), target_temp_celsius: target, estimated_delivery: localStamp(due) }
      );
      say(tr(`Truck booked for ${order.orderNumber}. Tracking code ${saved.trackingCode}.`, `${order.orderNumber}-এর জন্য ট্রাক ঠিক হয়েছে। ট্র্যাকিং কোড ${saved.trackingCode}।`));
      onClose();
    }
  );

  if (!first || !carriers.length) {
    return (
      <Dialog open onClose={onClose} title={tr('Book a truck', 'ট্রাক ঠিক করুন')}>
        <p className="text-ink-2">{first ? tr('There is no carrier in the member list yet. Add one under All users first.', 'সদস্য তালিকায় কোনো পরিবহনকারী নেই। আগে সব ব্যবহারকারী থেকে একজন যোগ করুন।') : tr('No order is waiting for a truck. Confirm an order first; it can be booked after that.', 'কোনো অর্ডার ট্রাকের অপেক্ষায় নেই। আগে একটি অর্ডার নিশ্চিত করুন।')}</p>
      </Dialog>
    );
  }
  const places = [...warehouses.map((w) => w.name), ...Object.values(STOPS).map((s) => s.en)];
  return (
    <Dialog open wide onClose={onClose} title={tr('Book a truck', 'ট্রাক ঠিক করুন')} footer={<FormFoot form="truck" busy={f.busy} save={tr('Book truck', 'ট্রাক ঠিক করুন')} onClose={onClose} />}>
      <form id="truck" ref={f.form} onSubmit={f.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Order', 'অর্ডার')} error={f.errors.order} className="sm:col-span-2">
          {(p) => (
            <select {...p} data-autofocus className="agri-input" value={f.values.order} onChange={(e) => {
              const next = waiting.find((o) => o.orderNumber === e.target.value);
              f.set('order', e.target.value);
              const v = preset(next);
              f.set('from', v.from); f.set('to', v.to); f.set('target', v.target); f.set('reading', v.reading);
            }}>
              {(waiting.some((o) => o.id === first.id) ? waiting : [first, ...waiting]).map((o) => <option key={o.id} value={o.orderNumber}>{`${o.orderNumber}: ${lotTitle(o.productTitle, language)}, ${formatQuantity(o.quantity, o.unitType, language)}, ${o.buyerName}`}</option>)}
            </select>
          )}
        </Field>
        <Field label={tr('Carrier', 'পরিবহনকারী')} error={f.errors.carrier}>
          {(p) => (
            <select {...p} className="agri-input" value={f.values.carrier} onChange={(e) => {
              const u = carriers.find((c) => String(c.id) === e.target.value);
              f.set('carrier', e.target.value);
              if (u) { f.set('driver', u.full_name); f.set('phone', u.phone); }
            }}>
              {carriers.map((c) => <option key={c.id} value={c.id}>{c.business_name || c.full_name}</option>)}
            </select>
          )}
        </Field>
        <Field label={tr('Truck number', 'ট্রাকের নম্বর')} error={f.errors.truck}>{(p) => <input {...p} {...f.text('truck')} className="agri-input uppercase placeholder:normal-case" placeholder="REEFER-BD-4410" maxLength={40} />}</Field>
        <Field label={tr('Driver', 'চালক')} error={f.errors.driver}>{(p) => <input {...p} {...f.text('driver')} className="agri-input" maxLength={100} />}</Field>
        <Field label={tr('Driver’s mobile', 'চালকের মোবাইল')} error={f.errors.phone}>{(p) => <input {...p} {...f.text('phone')} type="tel" className="agri-input" />}</Field>
        <Field label={tr('From', 'কোথা থেকে')} error={f.errors.from}>{(p) => <input {...p} {...f.text('from')} list="places" className="agri-input" maxLength={150} />}</Field>
        <Field label={tr('To', 'কোথায়')} error={f.errors.to}>{(p) => <input {...p} {...f.text('to')} list="places" className="agri-input" maxLength={150} />}</Field>
        <Field label={tr('Due', 'পৌঁছানোর সময়')} error={f.errors.due} className="sm:col-span-2">{(p) => <input {...p} {...f.text('due')} type="datetime-local" className="agri-input" />}</Field>
        <Field label={tr('Keep at (°C)', 'রাখতে হবে (°C)')} error={f.errors.target} hint={tr('From the lot’s storage temperature.', 'লটের সংরক্ষণ তাপমাত্রা থেকে নেওয়া।')}>{(p) => <input {...p} {...f.text('target')} inputMode="decimal" className="agri-input" />}</Field>
        <Field label={tr('Reading now (°C)', 'এখনকার তাপমাত্রা (°C)')} error={f.errors.reading}>{(p) => <input {...p} {...f.text('reading')} inputMode="decimal" className="agri-input" />}</Field>
        <datalist id="places">{[...new Set(places)].map((p) => <option key={p} value={p} />)}</datalist>
        <div className="sm:col-span-2"><FormError text={f.errors.form} /></div>
      </form>
    </Dialog>
  );
}

function LogStop({ shipment: given, onClose }: { shipment: OfflineShipment; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { shipments, settings, say } = useDesk();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const s = shipments.find((x) => x.id === given.id) ?? given;
  const route = routeOf(s as Run);
  const f = useForm(
    { status: s.status as ShipmentStatus, place: '', reading: String(s.currentTempCelsius), note: '', due: '' },
    (v) => ({
      place: v.status === 'delivered' || v.place.trim() ? null : tr('Say where the truck is.', 'ট্রাক কোথায় আছে লিখুন।'),
      reading: num(v.reading) >= -30 && num(v.reading) <= 50 ? null : tr('Enter the temperature on the display, between −30 and 50.', 'ডিসপ্লের তাপমাত্রা লিখুন, −৩০ থেকে ৫০-এর মধ্যে।'),
      due: v.due && new Date(v.due) <= new Date() ? tr('Pick a time still to come.', 'সামনের কোনো সময় দিন।') : null
    }),
    async (v) => {
      const place = v.place.trim() || s.destinationHub;
      const note = v.note.trim() || (v.status !== s.status ? shipmentWords.text(v.status, 'en') : 'Reading taken');
      const due = v.due ? new Date(v.due) : null;
      await saveShipmentOfflineFirst(
        { ...s, status: v.status, currentTempCelsius: num(v.reading), ...(due ? { eta: etaLabel(due), etaAt: due.toISOString() } : {}), checkpoints: [...s.checkpoints, stopNow(place, note, num(v.reading))] },
        'update',
        { status: v.status, temperature_celsius: num(v.reading), checkpoint_location: place, checkpoint_note: note }
      );
      say(v.status === 'delivered' ? tr(`Delivered. ${s.orderNumber} is closed and marked paid.`, `পৌঁছে গেছে। ${s.orderNumber} শেষ হয়েছে, পেমেন্ট পরিশোধিত।`) : tr(`Saved. ${s.trackingCode} is at ${place}.`, `সংরক্ষিত। ${s.trackingCode} এখন ${placeText(place, 'bn')}-এ।`));
      onClose();
    }
  );
  const over = num(f.values.reading) - s.targetTempCelsius;
  const next = SHIPMENT_NEXT[s.status];
  return (
    <Dialog open onClose={onClose} title={tr('Log a stop', 'থামার তথ্য লিখুন')} footer={<FormFoot form="stop" busy={f.busy} save={f.values.status === 'delivered' ? tr('Save as delivered', 'পৌঁছে গেছে হিসেবে রাখুন') : tr('Save', 'সংরক্ষণ')} onClose={onClose} />}>
      <p className="mb-5 text-sm text-ink-3"><span className="font-mono text-[13px]">{s.trackingCode}</span> · {placeText(s.originHub, language)} {tr('to', 'থেকে')} {placeText(s.destinationHub, language)} · {tr('due', 'পৌঁছাবে')} {etaText(s as Run, language)}</p>
      <form id="stop" ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{tr('Where things stand', 'এখনকার অবস্থা')}</legend>
          <div className="flex flex-wrap gap-2">
            {[s.status, ...next].map((k) => (
              <label key={k} className={`rounded-xl flex min-h-11 cursor-pointer items-center border px-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-leaf ${f.values.status === k ? 'border-leaf bg-leaf text-on-leaf' : 'border-line text-ink-2 hover:border-ink-3'}`}>
                <input type="radio" name="status" className="sr-only" checked={f.values.status === k} onChange={() => { f.set('status', k); if (k === 'delivered' || k === 'arrived') f.set('place', s.destinationHub); }} />
                {k === s.status ? tr(`Still: ${shipmentWords.text(k, 'en').toLowerCase()}`, `আগের মতোই: ${shipmentWords.text(k, 'bn')}`) : shipmentWords.text(k, language)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr('Place', 'স্থান')} error={f.errors.place}>{(p) => <><input {...p} {...f.text('place')} data-autofocus list="route-stops" className="agri-input" maxLength={150} /><datalist id="route-stops">{route.stops.map((id) => <option key={id} value={STOPS[id].en} />)}</datalist></>}</Field>
          <Field label={tr('Reading (°C)', 'তাপমাত্রা (°C)')} error={f.errors.reading} hint={over > settings.warmMargin ? <span className="text-chili">{tr(`${formatNumber(over, 'en', { maximumFractionDigits: 1 })}° above target. This load will be flagged as warm.`, `লক্ষ্যের চেয়ে ${formatNumber(over, 'bn', { maximumFractionDigits: 1 })}° বেশি। চালানটি গরম হিসেবে দেখানো হবে।`)}</span> : tr(`Target ${formatTemp(s.targetTempCelsius)}`, `লক্ষ্য ${formatTemp(s.targetTempCelsius, 'bn')}`)}>{(p) => <input {...p} {...f.text('reading')} inputMode="decimal" className="agri-input" />}</Field>
        </div>
        <Field label={tr('Note', 'মন্তব্য')} hint={tr('Optional. Buyers see it on the tracking page.', 'ঐচ্ছিক। ক্রেতারা ট্র্যাকিং পাতায় দেখবেন।')}>{(p) => <input {...p} {...f.text('note')} className="agri-input" maxLength={200} />}</Field>
        {f.values.status !== 'delivered' && <Field label={tr('New arrival time', 'নতুন পৌঁছানোর সময়')} hint={tr('Leave empty if it has not changed.', 'না বদলালে খালি রাখুন।')} error={f.errors.due}>{(p) => <input {...p} {...f.text('due')} type="datetime-local" className="agri-input" />}</Field>}
        {f.values.status === 'delivered' && <p className="rounded-lg bg-leaf-soft px-3 py-2 text-sm">{tr(`This closes order ${s.orderNumber} and marks its payment as paid. It cannot be reopened.`, `এতে অর্ডার ${s.orderNumber} শেষ হবে এবং পেমেন্ট পরিশোধিত হবে। আবার খোলা যাবে না।`)}</p>}
        <FormError text={f.errors.form} />
      </form>
    </Dialog>
  );
}

/** Puts a mistyped stop right, or takes it off. Only the newest one: later readings were judged against the others. */
function CorrectStop({ shipment: given, onClose }: { shipment: OfflineShipment; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { shipments, run } = useDesk();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const [removing, setRemoving] = useState(false);
  const s = shipments.find((x) => x.id === given.id) ?? given;
  const [last] = useState(() => s.checkpoints[s.checkpoints.length - 1] as Checkpoint & { stamp?: string });
  const save = async (stop: { location: string; note: string; temp: number } | null, done: string) => {
    if (onServer && !last.stamp) throw new Error(tr('This stop has not reached the server yet. Try again in a moment.', 'এই তথ্য এখনও সার্ভারে পৌঁছায়নি। একটু পর আবার চেষ্টা করুন।'));
    const sent = stop ? { location: stop.location, note: stop.note, temperature_celsius: stop.temp } : { remove: true };
    if (await run(() => saveShipmentOfflineFirst(withLastStop(s, stop), 'update', { last_stop: { recorded_at: last.stamp, ...sent } }), done)) onClose();
  };
  const f = useForm(
    { place: last.location, reading: String(readingOf(last) ?? s.currentTempCelsius), note: last.note },
    (v) => ({
      place: v.place.trim() ? null : tr('Say where the truck was.', 'ট্রাক কোথায় ছিল লিখুন।'),
      reading: num(v.reading) >= -30 && num(v.reading) <= 50 ? null : tr('Enter the temperature on the display, between −30 and 50.', 'ডিসপ্লের তাপমাত্রা লিখুন, −৩০ থেকে ৫০-এর মধ্যে।')
    }),
    (v) => save({ location: v.place.trim(), note: v.note.trim() || 'Reading taken', temp: num(v.reading) }, tr(`The last stop of ${s.trackingCode} is corrected.`, `${s.trackingCode}-এর শেষ থামার তথ্য ঠিক করা হয়েছে।`))
  );
  if (removing) {
    return (
      <Confirm open title={tr('Remove this stop?', 'এই তথ্য মুছবেন?')} action={tr('Remove stop', 'মুছুন')} onClose={() => setRemoving(false)} onConfirm={() => save(null, tr('Stop removed.', 'তথ্য মোছা হয়েছে।')).catch((e) => { setRemoving(false); f.setErrors({ form: e.message }); })}>
        <p>{tr(`${last.location}, ${last.time}. Buyers no longer see it, and the truck shows the reading before it.`, `${placeText(last.location, 'bn')}, ${toBanglaDigits(last.time)}। ক্রেতারা আর দেখবেন না, আর ট্রাকের আগের তাপমাত্রা দেখানো হবে।`)}</p>
        <p>{tr(`The shipment stays “${shipmentWords.text(s.status, 'en')}”.`, `চালানের অবস্থা “${shipmentWords.text(s.status, 'bn')}” থাকবে।`)}</p>
      </Confirm>
    );
  }
  return (
    <Dialog open onClose={onClose} title={tr('Correct the last stop', 'শেষ থামার তথ্য ঠিক করুন')} footer={<FormFoot form="correct" busy={f.busy} save={tr('Save', 'সংরক্ষণ')} onClose={onClose} />}>
      <p className="mb-5 text-sm text-ink-3"><span className="font-mono text-[13px]">{s.trackingCode}</span> · {tr('written at', 'লেখা হয়েছে')} {language === 'bn' ? toBanglaDigits(last.time) : last.time}</p>
      <form id="correct" ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr('Place', 'স্থান')} error={f.errors.place}>{(p) => <input {...p} {...f.text('place')} className="agri-input" maxLength={150} />}</Field>
          <Field label={tr('Reading (°C)', 'তাপমাত্রা (°C)')} error={f.errors.reading} hint={tr(`Target ${formatTemp(s.targetTempCelsius)}`, `লক্ষ্য ${formatTemp(s.targetTempCelsius, 'bn')}`)}>{(p) => <input {...p} {...f.text('reading')} data-autofocus inputMode="decimal" className="agri-input" />}</Field>
        </div>
        <Field label={tr('Note', 'মন্তব্য')} hint={tr('Buyers see it on the tracking page.', 'ক্রেতারা ট্র্যাকিং পাতায় দেখবেন।')}>{(p) => <input {...p} {...f.text('note')} className="agri-input" maxLength={200} />}</Field>
        <FormError text={f.errors.form} />
        {s.status !== 'delivered' && <button type="button" className="agri-btn agri-btn-ghost text-chili" onClick={() => setRemoving(true)}>{tr('Remove this stop', 'এই তথ্য মুছুন')}</button>}
      </form>
    </Dialog>
  );
}

function CancelOrder({ order, onClose }: { order: OfflineOrder; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { shipments, run } = useDesk();
  const { saveOrderStatusOfflineFirst } = useOfflineSync();
  const load = shipments.find((s) => s.orderNumber === order.orderNumber);
  return (
    <Confirm
      open
      title={tr('Cancel this order?', 'অর্ডারটি বাতিল করবেন?')}
      action={tr('Cancel order', 'অর্ডার বাতিল')}
      onClose={onClose}
      onConfirm={async () => {
        await run(() => saveOrderStatusOfflineFirst(order, 'cancelled'), tr(`${order.orderNumber} cancelled. ${formatQuantity(order.quantity, order.unitType)} is back in stock.`, `${order.orderNumber} বাতিল। ${formatQuantity(order.quantity, order.unitType, 'bn')} মজুতে ফেরত এসেছে।`));
        onClose();
      }}
    >
      <p>{tr(`${order.orderNumber} for ${order.buyerName}, ${formatCurrency(order.totalAmount)}.`, `${order.buyerName}-এর ${order.orderNumber}, ${formatCurrency(order.totalAmount, 'bn')}।`)}</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>{tr(`${formatQuantity(order.quantity, order.unitType)} of ${lotTitle(order.productTitle, 'en')} goes back into stock.`, `${lotTitle(order.productTitle, 'bn')} ${formatQuantity(order.quantity, order.unitType, 'bn')} মজুতে ফেরত যাবে।`)}</li>
        <li>{moneyBack(order.paymentStatus, tr)}</li>
        {load?.status === 'assigned' && <li>{tr(`The booking for ${load.vehicleNumber} is released.`, `${load.vehicleNumber} ট্রাকের বুকিং বাতিল হবে।`)}</li>}
        <li>{tr('A cancelled order cannot be reopened.', 'বাতিল অর্ডার আবার খোলা যায় না।')}</li>
      </ul>
    </Confirm>
  );
}

function RecordOrder({ lot, onClose }: { lot?: OfflineProduct; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { currentUser } = useAuth();
  const { users, products, say } = useDesk();
  const { queueAndSyncMutation } = useOfflineSync();
  const buyers = users.filter((u) => u.role === 'buyer');
  const lots = products.filter((p) => p.quantityAvailable > 0 && p.status !== 'archived' && !pastSellBy(p)).sort((a, b) => a.title.localeCompare(b.title));
  const zoneOf = (address: string): DeliveryZone => (/dhaka|ঢাকা/i.test(address) ? 'dhaka' : 'regional');
  const quote = (v: { lot: string; quantity: string; address: string }) => {
    const p = lots.find((x) => String(x.id) === v.lot);
    const quantity = num(v.quantity);
    return p && quantity > 0 ? calculateOrderBreakdown({ items: [{ productId: p.id, title: p.title, batchNumber: p.batchNumber, unitPrice: p.unitPrice, unitType: p.unitType, quantity }], deliveryZone: zoneOf(v.address) }) : null;
  };
  const f = useForm(
    { buyer: String(buyers[0]?.id ?? ''), lot: String((lot && lots.some((l) => l.id === lot.id) ? lot : lots[0])?.id ?? ''), quantity: '', address: buyers[0]?.address ?? '', payment: 'cod' as PaymentMethod, notes: '' },
    (v) => {
      const p = lots.find((x) => String(x.id) === v.lot);
      const q = num(v.quantity);
      return {
        buyer: v.buyer ? null : tr('Choose a buyer.', 'ক্রেতা বাছুন।'),
        lot: p ? null : tr('Choose a lot.', 'একটি লট বাছুন।'),
        quantity: !(q > 0) ? tr('Enter how much they want.', 'কতটুকু লাগবে লিখুন।') : p && q > p.quantityAvailable ? tr(`Only ${formatQuantity(p.quantityAvailable, p.unitType)} left.`, `আছে মাত্র ${formatQuantity(p.quantityAvailable, p.unitType, 'bn')}।`) : null,
        address: v.address.trim().length >= 5 ? null : tr('Enter the delivery address.', 'ডেলিভারির ঠিকানা লিখুন।')
      };
    },
    async (v) => {
      const buyer = buyers.find((b) => String(b.id) === v.buyer)!;
      const p = lots.find((x) => String(x.id) === v.lot)!;
      const priced = quote(v)!;
      const orderNumber = await nextOrderNumber();
      const id = generateTempId();
      await placeOrder(
        {
          id,
          orderNumber,
          invoiceNumber: orderNumber.replace('AGRI-ORD', 'INV'),
          buyerName: buyer.business_name || buyer.full_name,
          buyerEmail: buyer.email,
          buyerPhone: buyer.phone,
          productTitle: p.title,
          batchNumber: p.batchNumber,
          unitPrice: p.unitPrice,
          quantity: num(v.quantity),
          unitType: p.unitType,
          items: priced.items,
          subtotal: priced.subtotal,
          shippingFee: priced.shipping,
          discountAmount: priced.discount,
          taxAmount: priced.tax,
          totalAmount: priced.grandTotal,
          paymentMethod: v.payment,
          paymentStatus: 'pending',
          orderStatus: 'placed',
          deliveryAddress: v.address.trim(),
          notes: v.notes.trim() || undefined,
          createdAt: localStamp()
        },
        { actor: { name: currentUser?.full_name ?? 'AgriHub', role: currentUser?.role ?? 'admin' } }
      );
      await queueAndSyncMutation({
        entityType: 'order',
        operation: 'create',
        entityId: id,
        entityLabel: orderNumber,
        payload: { items: [{ product_id: p.id, quantity: num(v.quantity) }], buyer_id: buyer.id, delivery_address: v.address.trim(), notes: v.notes.trim() || undefined, delivery_zone: zoneOf(v.address), payment_method: v.payment, contact_name: buyer.full_name, contact_phone: buyer.phone }
      });
      say(tr(`${orderNumber} recorded for ${buyer.business_name || buyer.full_name}. Stock is down by ${formatQuantity(num(v.quantity), p.unitType)}.`, `${orderNumber} লেখা হয়েছে। মজুত ${formatQuantity(num(v.quantity), p.unitType, 'bn')} কমেছে।`));
      onClose();
    }
  );
  const priced = quote(f.values);
  const chosen = lots.find((x) => String(x.id) === f.values.lot);
  return (
    <Dialog open wide onClose={onClose} title={tr('Record an order', 'অর্ডার লিখুন')} footer={<FormFoot form="order" busy={f.busy} save={tr('Record order', 'অর্ডার লিখুন')} onClose={onClose} />}>
      <p className="mb-5 text-sm text-ink-3">{tr('For an order taken by phone or in person.', 'ফোনে বা সরাসরি নেওয়া অর্ডারের জন্য।')}</p>
      <form id="order" ref={f.form} onSubmit={f.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Buyer', 'ক্রেতা')} error={f.errors.buyer} className="sm:col-span-2">
          {(p) => <select {...p} data-autofocus className="agri-input" value={f.values.buyer} onChange={(e) => { f.set('buyer', e.target.value); f.set('address', buyers.find((b) => String(b.id) === e.target.value)?.address ?? ''); }}>{buyers.map((b) => <option key={b.id} value={b.id}>{b.business_name ? `${b.business_name} (${b.full_name})` : b.full_name}</option>)}</select>}
        </Field>
        <Field label={tr('Lot', 'লট')} error={f.errors.lot}>
          {(p) => <select {...p} className="agri-input" value={f.values.lot} onChange={(e) => f.set('lot', e.target.value)}>{lots.map((l) => <option key={l.id} value={l.id}>{lotTitle(l.title, language)}</option>)}</select>}
        </Field>
        <Field label={chosen ? tr(`Quantity (${chosen.unitType})`, `পরিমাণ (${formatQuantity(0, chosen.unitType, 'bn').split(' ')[1]})`) : tr('Quantity', 'পরিমাণ')} error={f.errors.quantity} hint={chosen && tr(`${formatQuantity(chosen.quantityAvailable, chosen.unitType)} in stock`, `মজুত ${formatQuantity(chosen.quantityAvailable, chosen.unitType, 'bn')}`)}>{(p) => <input {...p} {...f.text('quantity')} inputMode="decimal" className="agri-input" />}</Field>
        <Field label={tr('Deliver to', 'ডেলিভারির ঠিকানা')} error={f.errors.address} className="sm:col-span-2">{(p) => <input {...p} {...f.text('address')} className="agri-input" maxLength={250} />}</Field>
        <Field label={tr('Payment', 'পেমেন্ট')}>{(p) => <select {...p} {...f.text('payment')} className="agri-input">{(['cod', 'bkash_nagad', 'bank_escrow'] as const).map((m) => <option key={m} value={m}>{formatPaymentMethodLabel(m, language)}</option>)}</select>}</Field>
        <Field label={tr('Note', 'মন্তব্য')}>{(p) => <input {...p} {...f.text('notes')} className="agri-input" maxLength={250} />}</Field>
        <div className="border-t border-line pt-4 text-sm sm:col-span-2" aria-live="polite">
          {priced ? (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-ink-3">{tr(`Produce ${formatCurrency(priced.subtotal)}, delivery ${formatCurrency(priced.shipping)}, VAT ${formatCurrency(priced.tax)}`, `পণ্য ${formatCurrency(priced.subtotal, 'bn')}, ডেলিভারি ${formatCurrency(priced.shipping, 'bn')}, ভ্যাট ${formatCurrency(priced.tax, 'bn')}`)}</span>
              <span className="display text-xl">{formatCurrency(priced.grandTotal, language)}</span>
            </div>
          ) : <span className="text-ink-3">{tr('Enter a quantity to see the total.', 'মোট দেখতে পরিমাণ লিখুন।')}</span>}
        </div>
        <div className="sm:col-span-2"><FormError text={f.errors.form} /></div>
      </form>
    </Dialog>
  );
}

function ServerSignIn({ onClose }: { onClose: () => void }) {
  const { tr } = useLanguage();
  const { login } = useAuth();
  const { triggerSync } = useOfflineSync();
  const { say } = useDesk();
  const f = useForm(
    { email: '', password: '' },
    (v) => ({ email: emailError(v.email, tr), password: v.password ? null : tr('Enter the password.', 'পাসওয়ার্ড লিখুন।') }),
    async (v) => {
      const user = await login(v.email.trim(), v.password);
      if (!user) throw new Error(tr('That e-mail and password do not match an administrator on the server.', 'ইমেইল ও পাসওয়ার্ড সার্ভারের কোনো অ্যাডমিনের সঙ্গে মেলেনি।'));
      const sent = await triggerSync(true);
      say(sent.synced ? tr(`Signed in. ${sent.synced} waiting changes were sent.`, `সাইন ইন হয়েছে। অপেক্ষমাণ ${formatNumber(sent.synced, 'bn')}টি পরিবর্তন পাঠানো হয়েছে।`) : tr('Signed in to the server.', 'সার্ভারে সাইন ইন হয়েছে।'));
      onClose();
    }
  );
  return (
    <Dialog open onClose={onClose} title={tr('Sign in to the server', 'সার্ভারে সাইন ইন')} footer={<FormFoot form="server-sign-in" busy={f.busy} save={tr('Sign in', 'সাইন ইন')} onClose={onClose} />}>
      <p className="mb-5 text-sm text-ink-2">{tr('Your sign-in has ended. Sign in again and the changes you made with that account are sent.', 'আপনার সাইন ইন শেষ হয়ে গেছে। আবার সাইন ইন করলে ওই অ্যাকাউন্টে করা পরিবর্তনগুলো পাঠানো হবে।')}</p>
      <form id="server-sign-in" ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <Field label={tr('E-mail', 'ইমেইল')} error={f.errors.email}>{(p) => <input {...p} {...f.text('email')} data-autofocus type="email" autoComplete="username" className="agri-input" />}</Field>
        <Field label={tr('Password', 'পাসওয়ার্ড')} error={f.errors.password}>{(p) => <PasswordInput {...p} {...f.text('password')} autoComplete="current-password" />}</Field>
        <FormError text={f.errors.form} />
      </form>
    </Dialog>
  );
}

export { FormError };
