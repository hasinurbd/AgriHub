/* Add or edit a lot. The drawing and the market's prices follow what is typed. */
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { offlineDb, type OfflineProduct } from '../../lib/offlineDb';
import { stockStatus } from '../../lib/orderFlow';
import { Dialog, Field } from '../../ui';
import CropArt from '../../ui/CropArt';
import { formatCurrency, formatUnit, localStamp } from '../../utils/formatters';
import { districtOf } from '../market/places';
import type { Run } from './kit';
import { useRecords } from './records';
import { focusFirstError, latinDigits, needed } from './validate';

const UNITS = ['kg', 'ton', 'crate', 'liter', 'bag', 'piece'];
export const numberIn = (s: string) => (s.trim() === '' ? NaN : Number(latinDigits(s).replace(/,/g, '')));

export function lotPayload(p: OfflineProduct) {
  return {
    title: p.title, category_id: p.category_id, farmer_id: p.farmer_id, batch_number: p.batchNumber, harvest_date: p.harvestDate, expiry_date: p.expiryDate || null,
    unit_price: p.unitPrice, unit_type: p.unitType, quantity_available: p.quantityAvailable, storage_temp_celsius: p.storageTempCelsius, is_organic: p.isOrganic, status: p.status
  };
}

type SaveLot = (lot: any, operation: 'create' | 'update', payload: Record<string, any>) => Promise<OfflineProduct>;

export default function LotForm({ lot, lots, onClose, save, run, busy }: { lot: OfflineProduct | null; lots: OfflineProduct[]; onClose: () => void; save: SaveLot; run: Run; busy: string | null }) {
  const { language, tr } = useLanguage();
  const { currentUser } = useAuth();
  const form = useRef<HTMLFormElement>(null);
  const formId = useId();
  const today = localStamp().slice(0, 10);
  const categories = useRecords(() => offlineDb.categories.toArray());
  const cats = categories && !(categories instanceof Error) ? categories : [];
  const [v, setV] = useState({
    title: lot?.title ?? '', category: String(lot?.category_id ?? ''), unit: lot?.unitType ?? 'kg', quantity: lot ? String(lot.quantityAvailable) : '', price: lot ? String(lot.unitPrice) : '',
    harvest: lot?.harvestDate?.slice(0, 10) ?? today, expiry: lot?.expiryDate?.slice(0, 10) ?? '', temp: lot ? String(lot.storageTempCelsius) : '', place: lot?.farmLocation ?? currentUser?.address ?? '', organic: lot?.isOrganic ?? false
  });
  type K = keyof typeof v;
  const [errors, setErrors] = useState<Partial<Record<K, string | null>>>({});
  const category = cats.find((c) => String(c.id) === v.category);

  /** What others ask in the same category and unit. */
  const others = useMemo(() => {
    const p = lots.filter((l) => l.status !== 'archived' && l.id !== lot?.id && String(l.category_id) === v.category && l.unitType === v.unit).map((l) => l.unitPrice);
    return p.length > 1 ? [Math.min(...p), Math.max(...p)] : null;
  }, [lots, v.category, v.unit, lot?.id]);

  const set = (k: K) => (e: { target: { value: string } }) => {
    setV({ ...v, [k]: e.target.value });
    setErrors({ ...errors, [k]: null });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const quantity = numberIn(v.quantity), price = numberIn(v.price), temp = numberIn(v.temp);
    const found: typeof errors = {
      title: v.title.trim().length < 3 ? tr('Name the crop, for example Rajshahi guava.', 'ফসলের নাম লিখুন, যেমন রাজশাহীর পেয়ারা।') : null,
      category: needed(v.category, tr('Choose a category.', 'একটি ধরন বেছে নিন।')),
      quantity: quantity > 0 || (lot && quantity === 0) ? null : tr('Enter how much you have, as a number.', 'কতটা আছে, সংখ্যায় লিখুন।'),
      price: price > 0 ? null : tr('Enter a price above zero.', 'শূন্যের বেশি দাম লিখুন।'),
      temp: temp >= -30 && temp <= 40 ? null : tr('Enter a temperature between -30 and 40°C.', '-৩০ থেকে ৪০°C-এর মধ্যে তাপমাত্রা লিখুন।'),
      harvest: !v.harvest ? tr('Choose the harvest date.', 'তোলার তারিখ দিন।') : v.harvest > today ? tr('The harvest date is in the future.', 'তোলার তারিখ ভবিষ্যতে হতে পারে না।') : null,
      expiry: v.expiry && v.expiry <= v.harvest ? tr('This must be after the harvest date.', 'এটি তোলার তারিখের পরে হতে হবে।') : null,
      place: districtOf(v.place) ? null : tr('Include the district, for example Paba, Rajshahi.', 'জেলার নাম ইংরেজিতে দিন, যেমন Paba, Rajshahi।')
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);

    const ok = await run('lot', async () => {
      let batch = lot?.batchNumber;
      if (!batch) {
        const used = new Set((await offlineDb.products.toArray()).map((p) => p.batchNumber));
        const code = (category?.name ?? 'LOT').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
        do batch = `BATCH-${today.slice(0, 4)}-${code}-${Math.floor(1000 + Math.random() * 9000)}`;
        while (used.has(batch));
      }
      const { syncStatus: _s, localUpdatedAt: _l, ...before } = lot ?? ({} as OfflineProduct);
      const next = {
        ...before,
        farmer_id: Number(lot?.farmer_id ?? currentUser.id),
        farmerName: lot?.farmerName ?? (currentUser.business_name ? `${currentUser.full_name} (${currentUser.business_name})` : currentUser.full_name),
        farmLocation: v.place.trim(), category: category!.name, category_id: category!.id, title: v.title.trim(), batchNumber: batch, harvestDate: v.harvest, expiryDate: v.expiry,
        unitPrice: price, unitType: v.unit, quantityAvailable: quantity, storageTempCelsius: temp, isOrganic: v.organic, status: stockStatus(quantity, lot?.status === 'archived' ? 'archived' : 'active')
      };
      await save(next, lot ? 'update' : 'create', lotPayload(next as OfflineProduct));
    }, lot ? tr('The lot is updated.', 'লটটি হালনাগাদ হয়েছে।') : tr('Your lot is on sale.', 'আপনার লট এখন বিক্রিতে।'));
    if (ok) onClose();
  };

  const money = (n: number) => formatCurrency(n, language);
  return (
    <Dialog
      open
      side
      onClose={onClose}
      title={lot ? tr('Edit lot', 'লট বদলান') : tr('Add a lot', 'লট দিন')}
      footer={<div className="flex gap-2"><button type="submit" form={formId} disabled={busy !== null} className="agri-btn agri-btn-primary flex-1">{busy === 'lot' ? tr('Saving…', 'রাখা হচ্ছে…') : lot ? tr('Save lot', 'লট রাখুন') : tr('Put on sale', 'বিক্রিতে দিন')}</button><button type="button" onClick={onClose} className="agri-btn agri-btn-secondary">{tr('Cancel', 'বাদ দিন')}</button></div>}
    >
      <form ref={form} id={formId} onSubmit={submit} noValidate className="grid grid-cols-2 gap-x-4 gap-y-5">
        <div className="col-span-2 h-36 overflow-hidden"><CropArt title={v.title} category={category?.name} imageUrl={lot?.imageUrl} /></div>
        <Field className="col-span-2" label={tr('What are you selling?', 'কী বিক্রি করছেন?')} error={errors.title}>{(p) => <input {...p} data-autofocus value={v.title} onChange={set('title')} maxLength={90} placeholder={tr('Rajshahi guava', 'রাজশাহীর পেয়ারা')} className="agri-input" />}</Field>
        <Field className="col-span-2" label={tr('Category', 'ধরন')} error={errors.category}>
          {(p) => <select {...p} value={v.category} onChange={set('category')} className="agri-input"><option value="">{tr('Choose', 'বেছে নিন')}</option>{cats.map((c) => <option key={c.id} value={c.id}>{translateCategoryName(c.name, language)}</option>)}</select>}
        </Field>
        <Field label={tr('Amount', 'পরিমাণ')} error={errors.quantity}>{(p) => <input {...p} value={v.quantity} onChange={set('quantity')} inputMode="decimal" className="agri-input font-mono" />}</Field>
        <Field label={tr('Counted in', 'একক')}>{(p) => <select {...p} value={v.unit} onChange={set('unit')} className="agri-input">{[...new Set([v.unit, ...UNITS])].map((u) => <option key={u} value={u}>{formatUnit(u, language)}</option>)}</select>}</Field>
        <Field className="col-span-2" label={tr(`Price for one ${v.unit}, in taka`, `প্রতি ${formatUnit(v.unit, 'bn')} দাম, টাকায়`)} error={errors.price} hint={others ? tr(`Others in this category ask ${money(others[0])} to ${money(others[1])}.`, `এই ধরনে অন্যরা চান ${money(others[0])} থেকে ${money(others[1])}।`) : undefined}>{(p) => <input {...p} value={v.price} onChange={set('price')} inputMode="decimal" className="agri-input font-mono" />}</Field>
        <Field label={tr('Harvested on', 'তোলার তারিখ')} error={errors.harvest}>{(p) => <input {...p} type="date" max={today} value={v.harvest} onChange={set('harvest')} className="agri-input" />}</Field>
        <Field label={tr('Sell by (optional)', 'শেষ দিন (ঐচ্ছিক)')} error={errors.expiry}>{(p) => <input {...p} type="date" min={v.harvest} value={v.expiry} onChange={set('expiry')} className="agri-input" />}</Field>
        <Field className="col-span-2" label={tr('Keep at, °C', 'রাখতে হবে, °C')} error={errors.temp} hint={tr('Carriers are warned when the truck gets too warm for this.', 'ট্রাক বেশি গরম হলে পরিবহনকারী সতর্কতা পান।')}>{(p) => <input {...p} value={v.temp} onChange={set('temp')} placeholder="4" className="agri-input font-mono" />}</Field>
        <Field className="col-span-2" label={tr('Where it was grown', 'কোথায় ফলানো')} error={errors.place}>{(p) => <input {...p} value={v.place} onChange={set('place')} placeholder="Paba, Rajshahi" className="agri-input" />}</Field>
        <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
          <input type="checkbox" checked={v.organic} onChange={(e) => setV({ ...v, organic: e.target.checked })} className="size-5 accent-leaf" />
          {tr('Grown organically', 'জৈব পদ্ধতিতে ফলানো')}
        </label>
      </form>
    </Dialog>
  );
}
