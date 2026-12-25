/* The grower books a carrier for a packed order. The run appears in that carrier's workspace. */
import { useId, useState, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { offlineDb, onServer, type OfflineOrder, type OfflineProduct } from '../../lib/offlineDb';
import { stopNow } from '../../lib/orderFlow';
import { Dialog, Field } from '../../ui';
import { formatNumber, localStamp } from '../../utils/formatters';
import { placeText } from '../market/names';
import { at, buildRoute, dist, stopFor } from '../network/geo';
import { etaLabel } from '../network/run';
import type { Run } from './kit';
import { useRecords, type Records } from './records';
import { personText } from './roles';

export default function BookTruck({ order, lots, goods, records, onClose, run, busy }: { order: OfflineOrder; lots: OfflineProduct[]; goods: string; records: Records; onClose: () => void; run: Run; busy: string | null }) {
  const { language, tr } = useLanguage();
  const { saveShipmentOfflineFirst } = useOfflineSync();
  const formId = useId();
  const farm = lots[0]?.farmLocation || '';
  const carriers = records.users.filter((u) => u.role === 'supplier');
  const [carrier, setCarrier] = useState(String(carriers[0]?.id ?? ''));
  const [eta, setEta] = useState(() => `${localStamp(new Date(Date.now() + 24 * 36e5)).slice(0, 13).replace(' ', 'T')}:00`);
  const [error, setError] = useState('');
  const saved = useRecords(() => offlineDb.warehouses.toArray());
  const hubs = saved && !(saved instanceof Error) ? saved : [];
  const xy = (text: string) => at(stopFor(text) ?? 'dhaka');
  const near = (text: string) => [...hubs].sort((a, b) => dist(xy(a.region), xy(text)) - dist(xy(b.region), xy(text)))[0]?.name ?? '';
  const [from, setFrom] = useState<string | null>(null), [to, setTo] = useState<string | null>(null);
  const origin = from ?? near(farm), dest = to ?? near(order.deliveryAddress || 'Dhaka');
  const a = stopFor(origin), b = stopFor(dest), km = a && b ? buildRoute(a, b).km : 0;
  const chosen = carriers.find((c) => String(c.id) === carrier);
  const temp = Math.min(...lots.map((l) => l.storageTempCelsius).filter(Number.isFinite), 25);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const when = new Date(eta);
    if (!chosen) return setError(tr('Choose a carrier.', 'পরিবহনকারী বেছে নিন।'));
    if (!(when.getTime() > Date.now())) return setError(tr('Choose an arrival time that is still ahead.', 'সামনের কোনো সময় দিন।'));
    setError('');
    const ok = await run('book', async () => {
      const all = await offlineDb.shipments.toArray(), used = new Set(all.map((s) => s.trackingCode));
      let code = '';
      do code = `TRK-${temp >= 15 ? 'DRY' : 'COLD'}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      while (used.has(code));
      const vehicleNumber = all.filter((s) => s.supplierName === chosen.business_name && s.driverName === chosen.full_name).pop()?.vehicleNumber ?? '';
      await saveShipmentOfflineFirst({
        trackingCode: code, orderNumber: order.orderNumber, product: `${order.productTitle} (${order.quantity.toLocaleString('en-US')} ${order.unitType})`, supplierName: chosen.business_name || chosen.full_name, vehicleNumber,
        driverName: chosen.full_name, driverPhone: chosen.phone, currentTempCelsius: temp, targetTempCelsius: temp, originHub: origin, destinationHub: dest, status: 'assigned', eta: etaLabel(when), etaAt: when.toISOString(),
        checkpoints: [stopNow(farm || origin, 'Packed and ready to load')]
      }, 'create', {
        order_id: order.id, supplier_id: chosen.id, origin_hub: origin, destination_hub: dest, vehicle_number: vehicleNumber, driver_name: chosen.full_name, driver_phone: chosen.phone, temperature_celsius: temp, target_temp_celsius: temp, estimated_delivery: `${localStamp(when)}:00`
      });
    }, chosen ? tr(`${chosen.business_name || chosen.full_name} has the run on their list.`, `${personText(chosen.business_name || chosen.full_name, 'bn')} তালিকায় ট্রিপটি পেয়েছে।`) : '');
    if (ok) onClose();
  };

  return (
    <Dialog open onClose={onClose} title={tr('Book a truck', 'ট্রাক বুক করুন')} footer={<button type="submit" form={formId} disabled={busy !== null || !carriers.length || !origin} className="agri-btn agri-btn-primary w-full">{busy === 'book' ? tr('Booking…', 'বুক হচ্ছে…') : tr('Book this truck', 'এই ট্রাক বুক করুন')}</button>}>
      <form id={formId} onSubmit={submit} noValidate>
        <p className="text-ink-2">{goods}, {tr(`to ${order.buyerName}`, `যাবে ${personText(order.buyerName, 'bn')}`)}</p>
        {carriers.length === 0 ? <p className="mt-4 border-l-2 border-chili pl-4 text-chili">{onServer ? tr('No verified carrier is on the list yet.', 'তালিকায় এখনও যাচাই করা কোনো পরিবহনকারী নেই।') : tr('No carrier has an account yet.', 'এখনও কোনো পরিবহনকারীর অ্যাকাউন্ট নেই।')}</p> : (
          <fieldset className="mt-5">
            <legend className="mb-2 font-semibold">{tr('Carrier', 'পরিবহনকারী')}</legend>
            <div className="max-h-60 overflow-y-auto border-t border-line">
              {carriers.map((c) => {
                const open = records.shipments.filter((s) => s.supplierName === (c.business_name || c.full_name) && s.status !== 'delivered').length;
                return (
                  <label key={c.id} className={`rounded-lg flex min-h-14 cursor-pointer items-center gap-3 border-b border-line px-2 py-2 ${carrier === String(c.id) ? 'bg-leaf-soft' : 'hover:bg-sunken'}`}>
                    <input type="radio" name="carrier" checked={carrier === String(c.id)} onChange={() => setCarrier(String(c.id))} className="size-5 accent-leaf" />
                    <span><span className="block font-semibold">{personText(c.business_name || c.full_name, language)}</span><span className="text-sm text-ink-2">{personText(c.full_name, language)}{(open > 0 || !onServer) && ', '}{open ? tr(`${open} ${open === 1 ? 'run' : 'runs'} open`, `${formatNumber(open, 'bn')}টি ট্রিপ চলছে`) : onServer ? '' : tr('free now', 'এখন ফাঁকা')}</span></span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {([[tr('Leaves from', 'যাত্রা শুরু'), origin, setFrom], [tr('Delivers to', 'পৌঁছাবে'), dest, setTo]] as const).map(([label, value, set]) => (
            <Field key={label} label={label}>{(p) => <select {...p} value={value} onChange={(e) => set(e.target.value)} className="agri-input">{hubs.map((h) => <option key={h.id} value={h.name}>{placeText(h.name, language)}</option>)}</select>}</Field>
          ))}
          <Field className="sm:col-span-2" label={tr('Should arrive by', 'পৌঁছানোর সময়')} error={error} hint={tr(`${km ? `About ${km} km. ` : ''}Keep at ${temp}°C.`, `${km ? `প্রায় ${formatNumber(km, 'bn')} কিমি। ` : ''}${formatNumber(temp, 'bn')}°C-তে রাখতে হবে।`)}>{(p) => <input {...p} type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} className="agri-input" />}</Field>
        </div>
      </form>
    </Dialog>
  );
}
