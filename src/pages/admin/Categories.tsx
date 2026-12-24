import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Confirm, DataTable, FormFoot, SearchBox, Two, type Column } from '../../components/admin/kit';
import { categoryHay, matches, wordsIn } from '../../components/admin/find';
import { FormError } from '../../components/admin/tasks';
import { useForm } from '../../components/admin/useForm';
import { num } from '../../components/portal/validate';
import { translateCategoryDescription, translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineCategory } from '../../lib/offlineDb';
import { Dialog, EmptyState, Field } from '../../ui';
import { formatNumber } from '../../utils/formatters';
import { Head } from './Head';
import { compact, degrees, degreesText } from './when';
import { lotsIn, slugOf } from './rules';
import { useDesk, useOpen, useParam } from './state';

export default function Categories() {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { categories, run } = desk;
  const { deleteCategoryOfflineFirst } = useOfflineSync();
  const navigate = useNavigate();
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [leaving, setLeaving] = useState<OfflineCategory | null>(null);
  const words = wordsIn(q);
  const rows = categories.filter((c) => matches(words, categoryHay(c)));
  const editing = categories.find((c) => String(c.id) === openId);
  const worth = (c: OfflineCategory) => lotsIn(desk, c).filter((p) => p.status !== 'archived').reduce((s, p) => s + p.unitPrice * p.quantityAvailable, 0);
  const lots = (c: OfflineCategory) => {
    const n = lotsIn(desk, c).length;
    return (
      <button type="button" className="min-h-9 whitespace-nowrap underline decoration-line underline-offset-4 hover:decoration-ink max-md:min-h-11" onClick={() => navigate(`/admin/products?category=${c.id}`)}>
        {tr(`${n} ${n === 1 ? 'lot' : 'lots'}`, `${formatNumber(n, 'bn')}টি লট`)}
      </button>
    );
  };
  const remove = (c: OfflineCategory) => <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm text-chili max-md:min-h-11" aria-label={tr(`Delete ${c.name}`, `${translateCategoryName(c.name, 'bn')} মুছুন`)} onClick={() => setLeaving(c)}>{tr('Delete', 'মুছুন')}</button>;

  const columns: Column<OfflineCategory>[] = [
    { key: 'name', head: tr('Name', 'নাম'), sort: (c) => c.name, cell: (c) => <Two a={translateCategoryName(c.name, language)} b={<span className="font-mono">{c.slug}</span>} /> },
    { key: 'about', head: tr('What buyers read', 'ক্রেতারা যা পড়েন'), from: 'lg', cell: (c) => <span className="line-clamp-2 max-w-md text-ink-2">{translateCategoryDescription(c.name, c.description, language)}</span> },
    { key: 'temp', head: tr('Kept at', 'তাপমাত্রা'), cell: (c) => <span className="whitespace-nowrap">{degreesText(c.tempRange, language)}</span> },
    { key: 'lots', head: tr('Lots', 'লট'), right: true, sort: (c) => lotsIn(desk, c).length, cell: lots },
    { key: 'worth', head: tr('Stock value', 'মজুতের মূল্য'), right: true, from: 'xl', sort: worth, cell: (c) => <span className="whitespace-nowrap font-mono text-[13px]">{compact(worth(c), language)}</span> },
    { key: 'do', head: tr('Change', 'পরিবর্তন'), right: true, cell: remove }
  ];
  const linked = leaving ? lotsIn(desk, leaving).length : 0;
  const leavingName = leaving ? translateCategoryName(leaving.name, language) : '';
  return (
    <>
      <Head title={tr('Categories', 'ক্যাটাগরি')} lead={tr('How the marketplace is sorted. Renaming one renames it on every lot.', 'মার্কেটপ্লেস যেভাবে সাজানো। নাম বদলালে সব লটেই বদলে যায়।')}>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => setOpen('new')}><Plus className="size-4" strokeWidth={1.75} />{tr('Add a category', 'ক্যাটাগরি যোগ করুন')}</button>
      </Head>
      <div className="mb-3 flex"><SearchBox value={q} onChange={setQ} label={tr('Search categories', 'ক্যাটাগরি খুঁজুন')} /></div>
      <DataTable
        caption={tr('Categories', 'ক্যাটাগরি')}
        rows={rows}
        columns={columns}
        idOf={(c) => c.id}
        nameOf={(c) => translateCategoryName(c.name, language)}
        onOpen={(c) => setOpen(String(c.id))}
        card={(c) => (
          <>
            <Two a={translateCategoryName(c.name, language)} b={degreesText(c.tempRange, language)} />
            <p className="mt-1.5 text-sm text-ink-2">{translateCategoryDescription(c.name, c.description, language)}</p>
            <div className="mt-1 flex items-center justify-between text-sm">{lots(c)}{remove(c)}</div>
          </>
        )}
        empty={<EmptyState title={tr('No category matches', 'কোনো ক্যাটাগরি মেলেনি')}>{tr('Try another word.', 'অন্য শব্দ দিয়ে দেখুন।')}</EmptyState>}
      />
      {(openId === 'new' || editing) && !leaving && <CategoryForm key={openId} category={editing} onClose={() => setOpen(null)} />}
      {leaving && (linked ? (
        <Dialog open onClose={() => setLeaving(null)} title={tr('This category is in use', 'ক্যাটাগরিটি ব্যবহৃত হচ্ছে')} footer={<button type="button" className="agri-btn agri-btn-primary w-full sm:w-auto" onClick={() => navigate(`/admin/products?category=${leaving.id}`)}>{tr('See those lots', 'লটগুলো দেখুন')}</button>}>
          <p className="text-ink-2">{tr(`${linked === 1 ? 'One lot is' : `${linked} lots are`} in ${leavingName}. Move ${linked === 1 ? 'it' : 'them'} to another category first; then it can be deleted.`, `${leavingName}-এ ${formatNumber(linked, 'bn')}টি লট আছে। আগে সেগুলো অন্য ক্যাটাগরিতে নিন, তারপর মোছা যাবে।`)}</p>
        </Dialog>
      ) : (
        <Confirm open onClose={() => setLeaving(null)} title={tr('Delete this category?', 'ক্যাটাগরিটি মুছবেন?')} action={tr('Delete category', 'ক্যাটাগরি মুছুন')} onConfirm={async () => { await run(() => deleteCategoryOfflineFirst(leaving), tr(`${leavingName} deleted.`, `${leavingName} মুছে ফেলা হয়েছে।`)); setLeaving(null); }}>
          <p>{tr(`${leavingName} has no lots. It disappears from the marketplace filters.`, `${leavingName}-এ কোনো লট নেই। মার্কেটপ্লেসের ফিল্টার থেকে চলে যাবে।`)}</p>
        </Confirm>
      ))}
    </>
  );
}

function CategoryForm({ category, onClose }: { category?: OfflineCategory; onClose: () => void }) {
  const { tr } = useLanguage();
  const { categories, say } = useDesk();
  const { saveCategoryOfflineFirst } = useOfflineSync();
  const temps = category ? degrees(category.tempRange) : [2, 8];
  const [slugTouched, touchSlug] = useState(Boolean(category));
  const others = categories.filter((c) => c.id !== category?.id);
  const f = useForm(
    { name: category?.name ?? '', slug: category?.slug ?? '', description: category?.description ?? '', low: String(temps[0] ?? 2), high: String(temps[1] ?? temps[0] ?? 8) },
    (v) => ({
      name: v.name.trim().length < 2 || v.name.trim().length > 100 ? tr('2 to 100 characters.', '২ থেকে ১০০ অক্ষর।') : others.some((c) => c.name.toLowerCase() === v.name.trim().toLowerCase()) ? tr('There is already a category with this name.', 'এই নামে ক্যাটাগরি আছে।') : null,
      slug: !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug.trim()) || v.slug.length > 120 ? tr('Small letters, digits and single dashes only, such as leafy-greens.', 'শুধু ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও ড্যাশ, যেমন leafy-greens।') : others.some((c) => c.slug === v.slug.trim()) ? tr('Another category uses this address.', 'এই ঠিকানা অন্য ক্যাটাগরিতে আছে।') : null,
      description: v.description.trim().length > 500 ? tr('Keep it under 500 characters.', '৫০০ অক্ষরের মধ্যে রাখুন।') : null,
      low: num(v.low) >= -30 && num(v.low) <= 40 ? null : tr('Between −30 and 40.', '−৩০ থেকে ৪০।'),
      high: !(num(v.high) >= -30 && num(v.high) <= 40) ? tr('Between −30 and 40.', '−৩০ থেকে ৪০।') : num(v.high) < num(v.low) ? tr('This is below the coldest.', 'এটি সর্বনিম্নের নিচে।') : null
    }),
    async (v) => {
      const record = { ...(category ?? { skuCount: 0, iconName: 'Sprout' }), name: v.name.trim(), slug: v.slug.trim(), description: v.description.trim(), tempRange: `${num(v.low).toFixed(1)}°C – ${num(v.high).toFixed(1)}°C` };
      await saveCategoryOfflineFirst(record, category ? 'update' : 'create', { name: record.name, slug: record.slug, description: record.description });
      say(category ? tr(`${record.name} saved.`, `${record.name} সংরক্ষিত।`) : tr(`${record.name} added.`, `${record.name} যোগ হয়েছে।`));
      onClose();
    }
  );
  return (
    <Dialog open onClose={onClose} title={category ? tr('Edit category', 'ক্যাটাগরি সম্পাদনা') : tr('Add a category', 'ক্যাটাগরি যোগ করুন')} footer={<FormFoot form="category" busy={f.busy} save={category ? tr('Save changes', 'পরিবর্তন সংরক্ষণ') : tr('Add category', 'যোগ করুন')} onClose={onClose} />}>
      <form id="category" ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <Field label={tr('Name', 'নাম')} error={f.errors.name}>{(p) => <input {...p} data-autofocus className="agri-input" maxLength={110} value={f.values.name} onChange={(e) => { f.set('name', e.target.value); if (!slugTouched) f.set('slug', slugOf(e.target.value)); }} />}</Field>
        <Field label={tr('Web address', 'ওয়েব ঠিকানা')} error={f.errors.slug} hint={tr('Used in links.', 'লিংকে ব্যবহৃত হয়।')}>{(p) => <input {...p} className="agri-input font-mono" maxLength={120} value={f.values.slug} onChange={(e) => { touchSlug(true); f.set('slug', e.target.value); }} />}</Field>
        <Field label={tr('What buyers read', 'ক্রেতারা যা পড়েন')} error={f.errors.description}>{(p) => <textarea {...p} {...f.text('description')} rows={3} className="agri-input" maxLength={520} />}</Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={tr('Coldest (°C)', 'সর্বনিম্ন (°C)')} error={f.errors.low}>{(p) => <input {...p} {...f.text('low')} inputMode="decimal" className="agri-input" />}</Field>
          <Field label={tr('Warmest (°C)', 'সর্বোচ্চ (°C)')} error={f.errors.high}>{(p) => <input {...p} {...f.text('high')} inputMode="decimal" className="agri-input" />}</Field>
        </div>
        <FormError text={f.errors.form} />
      </form>
    </Dialog>
  );
}
