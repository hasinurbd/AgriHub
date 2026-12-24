/* Packed orders on the server that have no truck. A carrier sees the goods, the districts and the weight; who
   ordered and the full address appear once the run is theirs. */
import { useId, useState, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineOrder } from '../../lib/offlineDb';
import { linesOf, stopNow } from '../../lib/orderFlow';
import { Dialog, Field } from '../../ui';
import { formatNumber, formatQuantity, formatTemp, localStamp } from '../../utils/formatters';
import { lotTitle, placeText } from '../market/names';
import { etaLabel } from '../network/run';
import type { Run } from './kit';
import { focusFirstError, needed } from './validate';

export default function OpenLoads({ orders, user, run, busy, blocked }: { orders: OfflineOrder[]; user: any; run: Run; busy: string | null; blocked: boolean }) {
  const { language, tr } = useLanguage();
  const [taking, setTaking] = useState<OfflineOrder | null>(null);
  if (!orders.length) return null;
  const goods = (o: OfflineOrder) => (o.items ?? []).map((i) => `${formatQuantity(i.quantity, i.unitType, language)} ${lotTitle(i.title, language)}`).join(', ');
  const place = (p: string) => (p ? placeText(p, language) : tr('a district not given', 'জেলা দেওয়া নেই'));
  return (
    <section className="mt-12" aria-labelledby="loads-h">
      <h2 id="loads-h" className="display text-3xl">{tr('Loads without a truck', 'ট্রাক ছাড়া মাল')}</h2>
      <ul className="mt-4 border-t border-line">
        {orders.map((o) => {
          const r = o.openRun!;
          return (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-line py-4">
              <div className="min-w-0">
                <p className="text-lg font-semibold">{place(r.from[0] ?? '')} {tr('to', 'থেকে')} {place(r.to)}</p>
                <p className="text-ink-2">{goods(o)}</p>
                <p className="text-sm text-ink-3">{[o.orderNumber, r.weightKg ? tr(`${formatNumber(r.weightKg)} kg in all`, `মোট ${formatNumber(r.weightKg, 'bn')} কেজি`) : '', r.tempCelsius !== null ? tr(`keep at ${formatTemp(r.tempCelsius)}`, `${formatTemp(r.tempCelsius, 'bn')}-তে রাখতে হবে`) : ''].filter(Boolean).join(', ')}</p>
              </div>
              <button type="button" disabled={busy !== null || blocked} onClick={() => setTaking(o)} className="agri-btn agri-btn-primary">{tr('Take this run', 'ট্রিপটি নিন')}</button>
            </li>
          );
        })}
      </ul>
      {taking && <Take order={taking} goods={goods(taking)} user={user} run={run} busy={busy} onClose={() => setTaking(null)} />}
    </section>
  );
}

function Take({ order, goods, user, run, busy, onClose }: { order: OfflineOrder; goods: string; user: any; run: Run; busy: string | null; onClose: () => void }) {
  const { tr } = useLanguage();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const id = useId();
  const r = order.openRun!;
  const [v, setV] = useState({ truck: '', from: r.from[0] ?? '', to: r.to, due: `${localStamp(new Date(Date.now() + 24 * 36e5)).slice(0, 13).replace(' ', 'T')}:00` });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof v, string | null>>>({});
  const text = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); } });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const when = new Date(v.due);
    const found: typeof errors = {
      truck: v.truck.trim().length >= 3 ? null : tr('Enter the truck number.', 'ট্রাকের নম্বর লিখুন।'),
      from: needed(v.from, tr('Say where it leaves from.', 'কোথা থেকে যাবে লিখুন।')),
      to: needed(v.to, tr('Say where it goes.', 'কোথায় যাবে লিখুন।')),
      due: when.getTime() > Date.now() ? null : tr('Pick a time still to come.', 'সামনের কোনো সময় দিন।')
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(e.currentTarget);
    const truck = v.truck.trim().toUpperCase(), temp = r.tempCelsius ?? 25, line = linesOf(order)[0];
    const ok = await run('take', () => saveShipmentOfflineFirst(
      {
        trackingCode: `TRK-${order.orderNumber.replace(/^.*?-(?=\d{4}-)/, '')}`, orderNumber: order.orderNumber, product: `${order.productTitle} (${line.quantity} ${order.unitType})`, supplierName: user.business_name || user.full_name, vehicleNumber: truck,
        driverName: user.full_name, driverPhone: user.phone ?? '', currentTempCelsius: temp, targetTempCelsius: temp, originHub: v.from.trim(), destinationHub: v.to.trim(), status: 'assigned', eta: etaLabel(when), etaAt: when.toISOString(),
        checkpoints: [stopNow(v.from.trim(), 'Truck booked')]
      },
      'create',
      { order_id: order.id, origin_hub: v.from.trim(), destination_hub: v.to.trim(), vehicle_number: truck, driver_name: user.full_name, driver_phone: user.phone, target_temp_celsius: r.tempCelsius ?? undefined, estimated_delivery: `${localStamp(when)}:00` }
    ), tr('The run is yours. It is at the top of your list.', 'ট্রিপটি আপনার। তালিকার ওপরে আছে।'));
    if (ok) onClose();
  };

  return (
    <Dialog open onClose={onClose} title={tr('Take this run', 'ট্রিপটি নিন')} footer={<button type="submit" form={id} disabled={busy !== null} className="agri-btn agri-btn-primary w-full">{busy === 'take' ? tr('Booking…', 'বুক হচ্ছে…') : tr('Take it', 'নিন')}</button>}>
      <form id={id} onSubmit={submit} noValidate className="grid gap-5 sm:grid-cols-2">
        <p className="text-ink-2 sm:col-span-2">{goods}</p>
        <Field className="sm:col-span-2" label={tr('Truck number', 'ট্রাকের নম্বর')} error={errors.truck}>{(p) => <input {...p} {...text('truck')} data-autofocus maxLength={40} placeholder="DHAKA METRO TA 11-2233" className="agri-input font-mono" />}</Field>
        <Field label={tr('Leaves from', 'যাত্রা শুরু')} error={errors.from}>{(p) => <input {...p} {...text('from')} maxLength={150} className="agri-input" />}</Field>
        <Field label={tr('Delivers to', 'পৌঁছাবে')} error={errors.to}>{(p) => <input {...p} {...text('to')} maxLength={150} className="agri-input" />}</Field>
        <Field className="sm:col-span-2" label={tr('Should arrive by', 'পৌঁছানোর সময়')} error={errors.due}>{(p) => <input {...p} {...text('due')} type="datetime-local" className="agri-input" />}</Field>
      </form>
    </Dialog>
  );
}
