import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Confirm, FormFoot, Meter, SearchBox } from '../../components/admin/kit';
import { warehouseHay, matches, wordsIn } from '../../components/admin/find';
import { FormError } from '../../components/admin/tasks';
import { useForm } from '../../components/admin/useForm';
import { num } from '../../components/portal/validate';
import { lotTitle, placeText } from '../../components/market/names';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineWarehouse } from '../../lib/offlineDb';
import { Chip, Dialog, EmptyState, Field } from '../../ui';
import { formatNumber } from '../../utils/formatters';
import { Head } from './Head';
import { loadName, storeWords } from './labels';
import { recordPath } from './needs';
import { fullness, loadsAt } from './rules';
import { useDesk, useOpen, useParam } from './state';
import { degrees, degreesText } from './when';

/** Open and nearly full follow from the figures; only a repair is set by hand. */
const stateOf = (w: Pick<OfflineWarehouse, 'occupiedTons' | 'capacityTons'>, repair: boolean): OfflineWarehouse['status'] => (repair ? 'maintenance' : fullness(w) >= 80 ? 'near_capacity' : 'operational');

export default function Warehouses() {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { warehouses, run } = desk;
  const { deleteWarehouseOfflineFirst } = useOfflineSync();
  const navigate = useNavigate();
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [leaving, setLeaving] = useState<OfflineWarehouse | null>(null);
  const words = wordsIn(q);
  const rows = warehouses.filter((w) => matches(words, warehouseHay(w)));
  const editing = warehouses.find((w) => w.code === openId);
  const stored = warehouses.reduce((s, w) => s + w.occupiedTons, 0);
  const room = warehouses.reduce((s, w) => s + w.capacityTons, 0);
  const t = (n: number) => (language === 'bn' ? `${formatNumber(n, 'bn')} টন` : `${formatNumber(n)} t`);
  const linked = leaving ? loadsAt(desk, leaving) : [];

  return (
    <>
      <Head title={tr('Warehouses', 'গুদাম')} lead={room ? tr(`${t(stored)} stored of ${t(room)} in ${warehouses.length} places.`, `${formatNumber(warehouses.length, 'bn')}টি গুদামে ${t(room)}-এর মধ্যে ${t(stored)} মজুত।`) : undefined}>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => setOpen('new')}><Plus className="size-4" strokeWidth={1.75} />{tr('Add a warehouse', 'গুদাম যোগ করুন')}</button>
      </Head>
      <div className="mb-3 flex"><SearchBox value={q} onChange={setQ} label={tr('Name, code, place or manager', 'নাম, কোড, স্থান বা ব্যবস্থাপক')} /></div>
      {rows.length ? (
        <ul className="rounded-xl divide-y divide-line border border-line bg-surface">
          {rows.map((w) => {
            const full = fullness(w);
            const loads = loadsAt(desk, w);
            return (
              <li key={w.id} className="grid gap-x-8 gap-y-4 p-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center lg:py-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><h2 className="text-lg font-semibold leading-snug">{placeText(w.name, language)}</h2><Chip tone={storeWords.tone(w.status)}>{storeWords.text(w.status, language)}</Chip></div>
                  <p className="mt-1 text-sm text-ink-3">{placeText(w.address, language)}</p>
                  <p className="font-mono text-xs text-ink-3">{w.code}</p>
                </div>
                <div className="min-w-0">
                  <p className="flex items-baseline justify-between gap-3 text-sm"><span>{t(w.occupiedTons)} <span className="text-ink-3">{tr('of', '/')} {t(w.capacityTons)}</span></span><span className="display text-xl">{formatNumber(Math.round(full), language)}%</span></p>
                  <div className="mt-2"><Meter value={full} tone={full >= 95 ? 'chili' : full >= 80 ? 'grain' : 'leaf'} label={tr(`${w.name}: how full`, `${placeText(w.name, 'bn')}: কতটা ভরা`)} /></div>
                </div>
                <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-ink-3">{tr('Kept at', 'তাপমাত্রা')}</dt><dd>{degreesText(w.tempRangeCelsius, language)}</dd>
                  <dt className="text-ink-3">{tr('Manager', 'ব্যবস্থাপক')}</dt><dd className="break-words">{w.managerName}</dd>
                  <dt className="text-ink-3">{tr('Trucks', 'ট্রাক')}</dt>
                  <dd>{loads.length ? loads.map((s) => <button key={s.id} type="button" title={s.trackingCode} className="block max-w-full truncate py-1 text-left underline decoration-line underline-offset-4 hover:decoration-ink max-md:min-h-11" onClick={() => navigate(recordPath('logistics', s.trackingCode))}>{lotTitle(loadName(s), language)}</button>) : <span className="text-ink-3">{tr('none now', 'এখন নেই')}</span>}</dd>
                </dl>
                <div className="flex gap-2 lg:flex-col">
                  <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm max-lg:min-h-11" aria-label={tr(`Edit ${w.name}`, `${placeText(w.name, 'bn')} সম্পাদনা`)} onClick={() => setOpen(w.code)}>{tr('Edit', 'সম্পাদনা')}</button>
                  <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm text-chili max-lg:min-h-11" aria-label={tr(`Delete ${w.name}`, `${placeText(w.name, 'bn')} মুছুন`)} onClick={() => setLeaving(w)}>{tr('Delete', 'মুছুন')}</button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <EmptyState title={tr('No warehouse here', 'কোনো গুদাম নেই')}>{q ? tr(`Nothing matches “${q}”.`, `“${q}” মেলেনি।`) : tr('Add the first one to start.', 'শুরু করতে একটি যোগ করুন।')}</EmptyState>}

      {(openId === 'new' || editing) && <WarehouseForm key={openId} warehouse={editing} onClose={() => setOpen(null)} />}
      {leaving && (linked.length ? (
        <Dialog open onClose={() => setLeaving(null)} title={tr('Trucks are still using it', 'ট্রাক এখনও ব্যবহার করছে')} footer={<button type="button" className="agri-btn agri-btn-primary w-full sm:w-auto" onClick={() => navigate(`/admin/logistics?q=${encodeURIComponent(leaving.name)}`)}>{tr('See those shipments', 'চালানগুলো দেখুন')}</button>}>
          <p className="text-ink-2">{tr(`${linked.length} open ${linked.length === 1 ? 'shipment starts or ends' : 'shipments start or end'} at ${leaving.name}. Close ${linked.length === 1 ? 'it' : 'them'} first.`, `${placeText(leaving.name, 'bn')}-এ ${formatNumber(linked.length, 'bn')}টি চলমান চালান আছে। আগে সেগুলো শেষ করুন।`)}</p>
        </Dialog>
      ) : (
        <Confirm open onClose={() => setLeaving(null)} title={tr('Delete this warehouse?', 'গুদামটি মুছবেন?')} action={tr('Delete warehouse', 'গুদাম মুছুন')} onConfirm={async () => { await run(() => deleteWarehouseOfflineFirst(leaving), tr(`${leaving.name} deleted.`, `${placeText(leaving.name, 'bn')} মুছে ফেলা হয়েছে।`)); setLeaving(null); }}>
          <p>{tr(`${leaving.name} and its record of ${t(leaving.occupiedTons)} stored are removed. This cannot be undone.`, `${placeText(leaving.name, 'bn')} ও এর ${t(leaving.occupiedTons)} মজুতের তথ্য মুছে যাবে। ফেরানো যাবে না।`)}</p>
        </Confirm>
      ))}
    </>
  );
}

function WarehouseForm({ warehouse: w, onClose }: { warehouse?: OfflineWarehouse; onClose: () => void }) {
  const { tr } = useLanguage();
  const { warehouses, say } = useDesk();
  const { saveWarehouseOfflineFirst } = useOfflineSync();
  const temps = w ? degrees(w.tempRangeCelsius) : [2, 8];
  const nextCode = (region: string) => `WH-${region.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase() || 'NEW'}-${String(Math.max(0, ...warehouses.map((x) => Number(/(\d+)$/.exec(x.code)?.[1] ?? 0))) + 1).padStart(2, '0')}`;
  const [codeTouched, touchCode] = useState(Boolean(w));
  const f = useForm(
    { name: w?.name ?? '', region: w?.region ?? '', code: w?.code ?? nextCode(''), address: w?.address ?? '', manager: w?.managerName ?? '', capacity: w ? String(w.capacityTons) : '', stored: w ? String(w.occupiedTons) : '0', low: String(temps[0] ?? 2), high: String(temps[1] ?? temps[0] ?? 8), repair: w?.status === 'maintenance' },
    (v) => ({
      name: v.name.trim().length < 2 ? tr('Enter a name.', 'নাম লিখুন।') : warehouses.some((x) => x.id !== w?.id && x.name.toLowerCase() === v.name.trim().toLowerCase()) ? tr('There is already a warehouse with this name.', 'এই নামে গুদাম আছে।') : null,
      region: v.region.trim() ? null : tr('Enter the district.', 'জেলা লিখুন।'),
      code: !/^[A-Za-z0-9-]{3,30}$/.test(v.code.trim()) ? tr('3 to 30 letters, digits or dashes.', '৩ থেকে ৩০টি ইংরেজি অক্ষর, সংখ্যা বা ড্যাশ।') : warehouses.some((x) => x.id !== w?.id && x.code.toLowerCase() === v.code.trim().toLowerCase()) ? tr('Another warehouse has this code.', 'এই কোড অন্য গুদামে আছে।') : null,
      address: v.address.trim().length >= 5 ? null : tr('Enter the address.', 'ঠিকানা লিখুন।'),
      manager: v.manager.trim().length >= 2 ? null : tr('Enter the manager’s name.', 'ব্যবস্থাপকের নাম লিখুন।'),
      capacity: num(v.capacity) > 0 && num(v.capacity) <= 1e6 ? null : tr('Enter how much it holds.', 'ধারণক্ষমতা লিখুন।'),
      stored: !(num(v.stored) >= 0) ? tr('Enter zero or more.', 'শূন্য বা বেশি লিখুন।') : num(v.stored) > num(v.capacity) ? tr('This is more than it holds.', 'এটি ধারণক্ষমতার বেশি।') : null,
      low: num(v.low) >= -30 && num(v.low) <= 40 ? null : tr('Between −30 and 40.', '−৩০ থেকে ৪০।'),
      high: !(num(v.high) >= -30 && num(v.high) <= 40) ? tr('Between −30 and 40.', '−৩০ থেকে ৪০।') : num(v.high) < num(v.low) ? tr('This is below the coldest.', 'এটি সর্বনিম্নের নিচে।') : null
    }),
    async (v) => {
      const size = { capacityTons: num(v.capacity), occupiedTons: num(v.stored) };
      await saveWarehouseOfflineFirst({ ...(w ?? {}), name: v.name.trim(), region: v.region.trim(), code: v.code.trim().toUpperCase(), address: v.address.trim(), managerName: v.manager.trim(), ...size, tempRangeCelsius: `${num(v.low)}°C - ${num(v.high)}°C`, status: stateOf(size, v.repair) }, w ? 'update' : 'create');
      say(w ? tr(`${v.name.trim()} saved.`, `${v.name.trim()} সংরক্ষিত।`) : tr(`${v.name.trim()} added.`, `${v.name.trim()} যোগ হয়েছে।`));
      onClose();
    }
  );
  const input = (key: 'name' | 'address' | 'manager' | 'capacity' | 'stored' | 'low' | 'high', label: string, cls = '', decimal = false) => (
    <Field label={label} error={f.errors[key]} className={cls}>{(p) => <input {...p} {...f.text(key)} data-autofocus={key === 'name' || undefined} inputMode={decimal ? 'decimal' : undefined} className="agri-input" maxLength={200} />}</Field>
  );
  return (
    <Dialog open wide onClose={onClose} title={w ? tr('Edit warehouse', 'গুদাম সম্পাদনা') : tr('Add a warehouse', 'গুদাম যোগ করুন')} footer={<FormFoot form="warehouse" busy={f.busy} save={w ? tr('Save changes', 'পরিবর্তন সংরক্ষণ') : tr('Add warehouse', 'গুদাম যোগ করুন')} onClose={onClose} />}>
      <form id="warehouse" ref={f.form} onSubmit={f.submit} noValidate className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {input('name', tr('Name', 'নাম'), 'col-span-2 sm:col-span-4')}
        <Field label={tr('District', 'জেলা')} error={f.errors.region} className="sm:col-span-2">{(p) => <input {...p} className="agri-input" maxLength={60} value={f.values.region} onChange={(e) => { f.set('region', e.target.value); if (!codeTouched) f.set('code', nextCode(e.target.value)); }} />}</Field>
        <Field label={tr('Code', 'কোড')} error={f.errors.code} className="sm:col-span-2">{(p) => <input {...p} className="agri-input font-mono uppercase" maxLength={30} value={f.values.code} onChange={(e) => { touchCode(true); f.set('code', e.target.value); }} />}</Field>
        {input('address', tr('Address', 'ঠিকানা'), 'col-span-2 sm:col-span-4')}
        {input('manager', tr('Manager', 'ব্যবস্থাপক'), 'col-span-2 sm:col-span-4')}
        {input('capacity', tr('Holds (tonnes)', 'ধারণক্ষমতা (টন)'), '', true)}
        {input('stored', tr('Stored (tonnes)', 'মজুত (টন)'), '', true)}
        {input('low', tr('Coldest (°C)', 'সর্বনিম্ন (°C)'), '', true)}
        {input('high', tr('Warmest (°C)', 'সর্বোচ্চ (°C)'), '', true)}
        <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-4"><input type="checkbox" className="size-5 accent-leaf" checked={f.values.repair} onChange={(e) => f.set('repair', e.target.checked)} />{tr('Closed for repairs', 'মেরামতের জন্য বন্ধ')}</label>
        <div className="col-span-2 empty:hidden sm:col-span-4"><FormError text={f.errors.form} /></div>
      </form>
    </Dialog>
  );
}
