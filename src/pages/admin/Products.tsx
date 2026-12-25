import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { ImageField } from '../../components/admin/ImageField';
import { Choices, Confirm, DataTable, Facts, FormFoot, SearchBox, SheetTitle, Two, type Column } from '../../components/admin/kit';
import { lotHay, matches, wordsIn } from '../../components/admin/find';
import { FormError } from '../../components/admin/tasks';
import { useForm } from '../../components/admin/useForm';
import { farmOf, lotTitle, placeText } from '../../components/market/names';
import { latinDigits, num } from '../../components/portal/validate';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineProduct } from '../../lib/offlineDb';
import { stockStatus } from '../../lib/orderFlow';
import { Chip, Dialog, EmptyState, Field } from '../../ui';
import CropArt from '../../ui/CropArt';
import { formatCurrency, formatDate, formatNumber, formatQuantity, formatTemp, formatUnit } from '../../utils/formatters';
import { Head } from './Head';
import { lotWords, orderWords } from './labels';
import { recordPath } from './needs';
import { nextBatch, ordersOfLot } from './rules';
import { useDesk, useOpen, useParam } from './state';

/** Units the server accepts and both languages name. */
const UNITS = ['kg', 'ton', 'crate', 'liter'];

export default function Products() {
  const { language, tr } = useLanguage();
  const { products, categories, settings, task } = useDesk();
  const [, setParams] = useSearchParams();
  const [status, setStatus] = useParam('status', 'all');
  const [category, setCategory] = useParam('category', 'all');
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [edit, setEdit] = useParam('edit');
  const [leaving, setLeaving] = useState<OfflineProduct | null>(null);

  const stateOf = (p: OfflineProduct) => stockStatus(p.quantityAvailable, p.status, settings.lowStock);
  const words = wordsIn(q);
  const matching = products.filter((p) => {
    if (category !== 'all' && String(p.category_id) !== category) return false;
    return matches(words, lotHay(p, settings.lowStock));
  });
  const rows = matching.filter((p) => status === 'all' || stateOf(p) === status);
  const opened = products.find((p) => p.batchNumber === openId);
  const editing = edit === 'new' ? null : products.find((p) => String(p.id) === edit);
  const stock = (p: OfflineProduct) => <span className={['active', 'archived'].includes(stateOf(p)) ? '' : 'font-semibold'}>{formatQuantity(p.quantityAvailable, p.unitType, language)}</span>;

  const columns: Column<OfflineProduct>[] = [
    {
      key: 'lot', head: tr('Lot', 'লট'), sort: (p) => p.title,
      cell: (p) => <span className="flex items-center gap-3"><span className="size-10 shrink-0 overflow-hidden bg-sunken rounded-lg"><CropArt title={p.title} category={p.category} imageUrl={p.imageUrl} /></span><Two a={lotTitle(p.title, language)} b={<span className="font-mono">{p.batchNumber}</span>} /></span>
    },
    { key: 'grower', head: tr('Grower', 'কৃষক'), from: 'lg', sort: (p) => p.farmerName, cell: (p) => { const f = farmOf(p.farmerName, language); return <Two a={<span className="font-normal">{f.person}</span>} b={f.farm} />; } },
    { key: 'cat', head: tr('Category', 'ক্যাটাগরি'), from: '2xl', sort: (p) => p.category, cell: (p) => translateCategoryName(p.category, language) },
    { key: 'price', head: tr('Price', 'দাম'), right: true, sort: (p) => p.unitPrice, cell: (p) => <span className="whitespace-nowrap font-mono text-[13px]">{formatCurrency(p.unitPrice, language)}<span className="text-ink-3">/{formatUnit(p.unitType, language)}</span></span> },
    { key: 'stock', head: tr('In stock', 'মজুত'), right: true, sort: (p) => p.quantityAvailable, cell: (p) => <span className="whitespace-nowrap">{stock(p)}</span> },
    { key: 'use', head: tr('Use by', 'শেষ দিন'), from: 'xl', sort: (p) => p.expiryDate ?? '', cell: (p) => <span className="whitespace-nowrap">{p.expiryDate ? formatDate(p.expiryDate, language, { year: false }) : ''}</span> },
    { key: 'status', head: tr('Status', 'অবস্থা'), sort: (p) => lotWords.keys.indexOf(stateOf(p)), cell: (p) => <Chip tone={lotWords.tone(stateOf(p))}>{lotWords.text(stateOf(p), language)}</Chip> },
    { key: 'do', head: tr('Change', 'পরিবর্তন'), right: true, cell: (p) => <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm" onClick={() => setEdit(String(p.id))}>{tr('Edit', 'সম্পাদনা')}</button> }
  ];

  return (
    <>
      <Head title={tr('Lots', 'লট')} lead={tr(`Everything growers have for sale. A lot counts as low at ${formatNumber(settings.lowStock)} or less.`, `কৃষকদের বিক্রির সব লট। ${formatNumber(settings.lowStock, 'bn')} বা কম থাকলে “কম আছে” দেখানো হয়।`)}>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => setEdit('new')}><Plus className="size-4" strokeWidth={1.75} />{tr('Add a lot', 'লট যোগ করুন')}</button>
      </Head>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} label={tr('Produce, batch, grower or place', 'পণ্য, ব্যাচ, কৃষক বা স্থান')} />
        <select aria-label={tr('Category', 'ক্যাটাগরি')} value={category} onChange={(e) => setCategory(e.target.value)} className="agri-input w-full sm:w-56">
          <option value="all">{tr('All categories', 'সব ক্যাটাগরি')}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{translateCategoryName(c.name, language)}</option>)}
        </select>
        <Choices label={tr('Filter by stock', 'মজুত অনুযায়ী')} value={status} onChange={setStatus} items={[{ key: 'all', label: tr('All', 'সব'), count: matching.length }, ...lotWords.keys.map((k) => ({ key: k as string, label: lotWords.text(k, language), count: matching.filter((p) => stateOf(p) === k).length }))]} />
      </div>
      <DataTable
        caption={tr('Lots', 'লট')}
        rows={rows}
        columns={columns}
        idOf={(p) => p.id}
        nameOf={(p) => lotTitle(p.title, language)}
        onOpen={(p) => setOpen(p.batchNumber)}
        resetKey={status + category + q}
        card={(p) => (
          <div className="flex gap-3">
            <span className="size-16 shrink-0 overflow-hidden bg-sunken rounded-lg"><CropArt title={p.title} category={p.category} imageUrl={p.imageUrl} /></span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2"><Two a={lotTitle(p.title, language)} b={<span className="font-mono">{p.batchNumber}</span>} /><Chip tone={lotWords.tone(stateOf(p))}>{lotWords.text(stateOf(p), language)}</Chip></div>
              <div className="mt-1 flex min-h-11 items-center justify-between gap-3 text-sm"><span>{stock(p)} <span className="text-ink-3">· {formatCurrency(p.unitPrice, language)}/{formatUnit(p.unitType, language)}</span></span><button type="button" className="agri-btn agri-btn-secondary agri-btn-sm min-h-11" onClick={() => setEdit(String(p.id))}>{tr('Edit', 'সম্পাদনা')}</button></div>
            </div>
          </div>
        )}
        empty={<EmptyState title={tr('No lots here', 'এখানে কোনো লট নেই')} action={<button type="button" className="agri-btn agri-btn-secondary" onClick={() => setParams({}, { replace: true })}>{tr('Show all lots', 'সব লট দেখুন')}</button>}>{q ? tr(`Nothing matches “${q}”.`, `“${q}” মেলেনি।`) : tr('No lot has this status now.', 'এখন এই অবস্থায় কোনো লট নেই।')}</EmptyState>}
      />
      {opened && !task && !edit && !leaving && <LotSheet lot={opened} onClose={() => setOpen(null)} onEdit={() => setEdit(String(opened.id))} onDelete={() => setLeaving(opened)} />}
      {(edit === 'new' || editing) && <LotForm key={edit} lot={editing ?? undefined} onClose={() => setEdit('')} />}
      {leaving && <RemoveLot lot={leaving} onClose={() => setLeaving(null)} onGone={() => { setLeaving(null); setOpen(null); }} />}
    </>
  );
}

function LotSheet({ lot: p, onClose, onEdit, onDelete }: { lot: OfflineProduct; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { settings, start, run } = desk;
  const { saveProductOfflineFirst } = useOfflineSync();
  const navigate = useNavigate();
  const state = stockStatus(p.quantityAvailable, p.status, settings.lowStock);
  const orders = ordersOfLot(desk, p);
  const farm = farmOf(p.farmerName, language);
  const archived = p.status === 'archived';
  const flip = () => {
    const status = archived ? stockStatus(p.quantityAvailable, 'active', settings.lowStock) : 'archived';
    return run(() => saveProductOfflineFirst({ ...p, status }, 'update', { ...p, status }), archived ? tr('Back on the marketplace.', 'আবার মার্কেটপ্লেসে।') : tr('Archived. Buyers no longer see it.', 'আর্কাইভ হয়েছে। ক্রেতারা আর দেখবেন না।'));
  };
  return (
    <Dialog open side onClose={onClose} title={lotTitle(p.title, language)} footer={
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="agri-btn agri-btn-primary" onClick={onEdit}>{tr('Edit', 'সম্পাদনা')}</button>
        <button type="button" className="agri-btn agri-btn-secondary" disabled={p.quantityAvailable <= 0 || archived} onClick={() => start({ kind: 'order', lot: p })}>{tr('Record an order', 'অর্ডার লিখুন')}</button>
        <button type="button" className="agri-btn agri-btn-ghost" onClick={flip}>{archived ? tr('Put back on sale', 'আবার বিক্রিতে দিন') : tr('Archive', 'আর্কাইভ')}</button>
        <button type="button" className="agri-btn agri-btn-ghost text-chili" onClick={onDelete}>{tr('Delete', 'মুছুন')}</button>
      </div>
    }>
      <div className="rounded-xl -mx-5 -mt-5 mb-4 aspect-[16/9] overflow-hidden bg-sunken"><CropArt title={p.title} category={p.category} imageUrl={p.imageUrl} label={lotTitle(p.title, language)} /></div>
      <div className="flex items-center justify-between gap-3"><p className="font-mono text-sm text-ink-3">{p.batchNumber}</p><Chip tone={lotWords.tone(state)}>{lotWords.text(state, language)}</Chip></div>
      <div className="rounded-xl mt-4 grid grid-cols-2 border border-line">
        <div className="border-r border-line p-4"><p className="label text-ink-3">{tr('In stock', 'মজুত')}</p><p className="display mt-1 text-2xl">{formatQuantity(p.quantityAvailable, p.unitType, language)}</p></div>
        <div className="p-4"><p className="label text-ink-3">{tr('Price', 'দাম')}</p><p className="display mt-1 text-2xl">{formatCurrency(p.unitPrice, language)}</p><p className="text-xs text-ink-3">{tr(`per ${p.unitType}`, `প্রতি ${formatUnit(p.unitType, 'bn')}`)}</p></div>
      </div>
      <SheetTitle>{tr('Details', 'বিস্তারিত')}</SheetTitle>
      <Facts rows={[
        [tr('Grower', 'কৃষক'), p.farmer_id ? <button type="button" className="text-left underline decoration-line underline-offset-4" onClick={() => navigate(recordPath('users', p.farmer_id!))}>{farm.person}<span className="block font-normal text-ink-3">{farm.farm}</span></button> : farm.person],
        [tr('Place', 'স্থান'), placeText(p.farmLocation, language)],
        [tr('Category', 'ক্যাটাগরি'), translateCategoryName(p.category, language)],
        [tr('Harvested', 'তোলা হয়েছে'), formatDate(p.harvestDate, language)],
        [tr('Use by', 'শেষ দিন'), p.expiryDate ? formatDate(p.expiryDate, language) : null],
        [tr('Store at', 'রাখতে হবে'), Number.isFinite(p.storageTempCelsius) ? formatTemp(p.storageTempCelsius, language) : tr('Not given', 'দেওয়া হয়নি')],
        [tr('Grown', 'চাষ'), p.isOrganic ? tr('Organic', 'অর্গানিক') : tr('Conventional', 'প্রচলিত')]
      ]} />
      <SheetTitle>{tr('Orders for this lot', 'এই লটের অর্ডার')}</SheetTitle>
      {orders.length ? (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {orders.map((o) => <li key={o.id}><button type="button" onClick={() => navigate(recordPath('orders', o.orderNumber))} className="rounded-lg flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left hover:bg-sunken/50"><span className="min-w-0"><span className="block truncate font-semibold">{o.buyerName}</span><span className="font-mono text-xs text-ink-3">{o.orderNumber}</span></span><Chip tone={orderWords.tone(o.orderStatus)}>{orderWords.text(o.orderStatus, language)}</Chip></button></li>)}
        </ul>
      ) : <p className="text-sm text-ink-3">{tr('None yet.', 'এখনও নেই।')}</p>}
      <button type="button" className="agri-btn agri-btn-ghost mt-4 w-full" onClick={() => navigate(`/marketplace/${encodeURIComponent(p.batchNumber)}`)}>{tr('See it on the marketplace', 'মার্কেটপ্লেসে দেখুন')}</button>
    </Dialog>
  );
}

function RemoveLot({ lot, onClose, onGone }: { lot: OfflineProduct; onClose: () => void; onGone: () => void }) {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { saveProductOfflineFirst, deleteProductOfflineFirst } = useOfflineSync();
  const orders = ordersOfLot(desk, lot).length;
  const name = lotTitle(lot.title, language);
  if (orders) {
    return (
      <Confirm open danger={false} onClose={onClose} title={tr('This lot has orders', 'এই লটের অর্ডার আছে')} action={tr('Archive instead', 'আর্কাইভ করুন')} onConfirm={async () => { await desk.run(() => saveProductOfflineFirst({ ...lot, status: 'archived' }, 'update', { ...lot, status: 'archived' }), tr('Archived. Buyers no longer see it.', 'আর্কাইভ হয়েছে। ক্রেতারা আর দেখবেন না।')); onGone(); }}>
        <p>{tr(`${name} is on ${orders} ${orders === 1 ? 'order' : 'orders'}, so its record has to stay. Archiving hides it from buyers and keeps the orders complete.`, `${name} ${formatNumber(orders, 'bn')}টি অর্ডারে আছে, তাই তথ্যটি রাখতে হবে। আর্কাইভ করলে ক্রেতারা দেখবেন না, অর্ডার ঠিক থাকবে।`)}</p>
      </Confirm>
    );
  }
  return (
    <Confirm open onClose={onClose} title={tr('Delete this lot?', 'লটটি মুছবেন?')} action={tr('Delete lot', 'লট মুছুন')} onConfirm={async () => { if (await desk.run(() => deleteProductOfflineFirst(lot), tr(`${name} deleted.`, `${name} মুছে ফেলা হয়েছে।`))) onGone(); else onClose(); }}>
      <p>{tr(`${name} (${lot.batchNumber}), with ${formatQuantity(lot.quantityAvailable, lot.unitType)} in stock, disappears from the marketplace and from this console. This cannot be undone.`, `${name} (${lot.batchNumber}), মজুত ${formatQuantity(lot.quantityAvailable, lot.unitType, 'bn')}, মার্কেটপ্লেস ও এই কনসোল থেকে চলে যাবে। ফেরানো যাবে না।`)}</p>
    </Confirm>
  );
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function LotForm({ lot, onClose }: { lot?: OfflineProduct; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { products, categories, users, settings, say } = useDesk();
  const { saveProductOfflineFirst } = useOfflineSync();
  const growers = useMemo(() => users.filter((u) => u.role === 'farmer'), [users]);
  const middle = (c?: { tempRange: string }) => {
    const n = (c?.tempRange.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    return n.length > 1 ? String(Math.round((n[0] + n[1]) / 2)) : '5';
  };
  const first = categories[0];
  const f = useForm(
    {
      title: lot?.title ?? '',
      category: String(lot?.category_id ?? first?.id ?? ''),
      grower: String(lot?.farmer_id ?? growers[0]?.id ?? ''),
      batch: lot?.batchNumber ?? nextBatch(products, first?.name),
      harvested: lot?.harvestDate?.slice(0, 10) ?? today(),
      useBy: lot?.expiryDate?.slice(0, 10) ?? '',
      price: lot ? String(lot.unitPrice) : '',
      unit: lot?.unitType ?? 'kg',
      quantity: lot ? String(lot.quantityAvailable) : '',
      temp: lot ? (Number.isFinite(lot.storageTempCelsius) ? String(lot.storageTempCelsius) : '') : middle(first),
      organic: lot?.isOrganic ?? false,
      onSale: lot?.status !== 'archived',
      image: lot?.imageUrl ?? ''
    },
    (v) => ({
      title: v.title.trim().length < 2 ? tr('Enter the name of the produce.', 'পণ্যের নাম লিখুন।') : v.title.trim().length > 180 ? tr('Keep the name under 180 characters.', 'নাম ১৮০ অক্ষরের মধ্যে রাখুন।') : null,
      category: v.category ? null : tr('Choose a category.', 'ক্যাটাগরি বাছুন।'),
      grower: v.grower ? null : tr('Choose the grower. If the list is empty, add one under Farmers first.', 'কৃষক বাছুন। তালিকা খালি হলে আগে কৃষক যোগ করুন।'),
      batch: !/^[A-Za-z0-9._-]{3,60}$/.test(v.batch.trim()) ? tr('3 to 60 letters, digits, dots or dashes, no spaces.', '৩ থেকে ৬০টি ইংরেজি অক্ষর, সংখ্যা, ডট বা ড্যাশ; ফাঁকা নয়।') : products.some((p) => p.id !== lot?.id && p.batchNumber.toLowerCase() === v.batch.trim().toLowerCase()) ? tr('Another lot already has this batch number.', 'এই ব্যাচ নম্বর অন্য লটে আছে।') : null,
      harvested: !v.harvested ? tr('Pick the harvest date.', 'তোলার তারিখ দিন।') : v.harvested > today() ? tr('The harvest date is in the future.', 'তোলার তারিখ ভবিষ্যতের।') : null,
      useBy: v.useBy && v.useBy < v.harvested ? tr('This is before the harvest date.', 'এটি তোলার তারিখের আগের।') : null,
      price: num(v.price) > 0 && num(v.price) <= 9999999 ? null : tr('Enter a price above zero.', 'শূন্যের বেশি দাম লিখুন।'),
      quantity: num(v.quantity) >= 0 && num(v.quantity) <= 9999999 ? null : tr('Enter the quantity. Zero means sold out.', 'পরিমাণ লিখুন। শূন্য মানে শেষ।'),
      temp: num(v.temp) >= -30 && num(v.temp) <= 40 ? null : tr('Between −30 and 40.', '−৩০ থেকে ৪০-এর মধ্যে।')
    }),
    async (v) => {
      const category = categories.find((c) => String(c.id) === v.category)!;
      const grower = growers.find((g) => String(g.id) === v.grower);
      const quantity = Math.round(num(v.quantity) * 100) / 100;
      const record = {
        ...(lot ?? {}),
        title: v.title.trim(),
        category: category.name,
        category_id: category.id,
        farmer_id: grower?.id ?? lot?.farmer_id,
        farmerName: grower ? (grower.business_name ? `${grower.full_name} (${grower.business_name})` : grower.full_name) : lot?.farmerName ?? '',
        farmLocation: grower && grower.id !== lot?.farmer_id ? grower.address : lot?.farmLocation ?? '',
        batchNumber: v.batch.trim(),
        harvestDate: v.harvested,
        expiryDate: v.useBy || undefined,
        unitPrice: Math.round(num(v.price) * 100) / 100,
        unitType: v.unit,
        quantityAvailable: quantity,
        storageTempCelsius: num(v.temp),
        isOrganic: v.organic,
        status: stockStatus(quantity, v.onSale ? 'active' : 'archived', settings.lowStock),
        imageUrl: v.image || undefined
      };
      await saveProductOfflineFirst(record, lot ? 'update' : 'create', { ...record, image_url: v.image });
      const name = lotTitle(record.title, language);
      say(lot ? tr(`${name} saved.`, `${name} সংরক্ষিত।`) : tr(`${name} added. ${record.status === 'archived' ? 'Buyers do not see it yet.' : 'Buyers can see it now.'}`, `${name} যোগ হয়েছে।`));
      onClose();
    }
  );
  const category = categories.find((c) => String(c.id) === f.values.category);
  return (
    <Dialog open wide onClose={onClose} title={lot ? tr('Edit lot', 'লট সম্পাদনা') : tr('Add a lot', 'লট যোগ করুন')} footer={<FormFoot form="lot" busy={f.busy} save={lot ? tr('Save changes', 'পরিবর্তন সংরক্ষণ') : tr('Add lot', 'লট যোগ করুন')} onClose={onClose} />}>
      <form id="lot" ref={f.form} onSubmit={f.submit} noValidate className="grid gap-4 sm:grid-cols-6">
        <Field label={tr('Produce', 'পণ্য')} error={f.errors.title} className="sm:col-span-6">{(p) => <input {...p} {...f.text('title')} data-autofocus={!lot || undefined} className="agri-input" maxLength={200} />}</Field>
        <Field label={tr('Category', 'ক্যাটাগরি')} error={f.errors.category} className="sm:col-span-3">
          {(p) => <select {...p} className="agri-input" value={f.values.category} onChange={(e) => {
            const c = categories.find((x) => String(x.id) === e.target.value);
            f.set('category', e.target.value);
            if (!lot && c) { f.set('batch', nextBatch(products, c.name)); f.set('temp', middle(c)); }
          }}>{categories.map((c) => <option key={c.id} value={c.id}>{translateCategoryName(c.name, language)}</option>)}</select>}
        </Field>
        <Field label={tr('Grower', 'কৃষক')} error={f.errors.grower} className="sm:col-span-3">{(p) => <select {...p} {...f.text('grower')} className="agri-input">{!growers.some((g) => String(g.id) === f.values.grower) && <option value={f.values.grower}>{lot?.farmerName ?? tr('No growers yet', 'কোনো কৃষক নেই')}</option>}{growers.map((g) => <option key={g.id} value={g.id}>{g.business_name ? `${g.full_name}, ${g.business_name}` : g.full_name}</option>)}</select>}</Field>
        <Field label={tr('Price (BDT)', 'দাম (টাকা)')} error={f.errors.price} className="sm:col-span-2">{(p) => <input {...p} {...f.text('price')} inputMode="decimal" className="agri-input" />}</Field>
        <Field label={tr('Unit', 'একক')} className="sm:col-span-2">{(p) => <select {...p} {...f.text('unit')} className="agri-input">{[...new Set([...UNITS, f.values.unit])].map((u) => <option key={u} value={u}>{formatUnit(u, language)}</option>)}</select>}</Field>
        <Field label={tr('In stock', 'মজুত')} error={f.errors.quantity} className="sm:col-span-2">{(p) => <input {...p} {...f.text('quantity')} data-autofocus={lot ? true : undefined} inputMode="decimal" className="agri-input" />}</Field>
        <Field label={tr('Harvested', 'তোলার তারিখ')} error={f.errors.harvested} className="sm:col-span-2">{(p) => <input {...p} {...f.text('harvested')} type="date" max={today()} className="agri-input" />}</Field>
        <Field label={tr('Use by', 'শেষ দিন')} error={f.errors.useBy} className="sm:col-span-2">{(p) => <input {...p} {...f.text('useBy')} type="date" className="agri-input" />}</Field>
        <Field label={tr('Store at (°C)', 'রাখতে হবে (°C)')} error={f.errors.temp} className="sm:col-span-2">{(p) => <input {...p} {...f.text('temp')} inputMode="decimal" className="agri-input" />}</Field>
        <Field label={tr('Batch number', 'ব্যাচ নম্বর')} error={f.errors.batch} hint={tr('Buyers trace the lot with this.', 'ক্রেতারা এটি দিয়ে লট খোঁজেন।')} className="sm:col-span-6">{(p) => <input {...p} {...f.text('batch')} className="agri-input font-mono" maxLength={60} />}</Field>
        <div className="flex flex-wrap gap-x-8 sm:col-span-6">
          <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-leaf" checked={f.values.organic} onChange={(e) => f.set('organic', e.target.checked)} />{tr('Grown organically', 'অর্গানিক পদ্ধতিতে চাষ')}</label>
          <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-leaf" checked={f.values.onSale} onChange={(e) => f.set('onSale', e.target.checked)} />{tr('Show to buyers', 'ক্রেতাদের দেখান')}</label>
        </div>
        <div className="sm:col-span-6"><ImageField value={f.values.image} onChange={(url) => f.set('image', url)} title={f.values.title} category={category?.name} /></div>
        <div className="empty:hidden sm:col-span-6"><FormError text={f.errors.form} /></div>
      </form>
    </Dialog>
  );
}
