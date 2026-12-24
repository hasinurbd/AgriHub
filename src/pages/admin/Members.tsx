/* Farmers, buyers and everyone: the same list with a different start. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, Plus } from 'lucide-react';
import { AgriHubApi } from '../../api';
import { Choices, Confirm, DataTable, Facts, FormFoot, SearchBox, SheetTitle, Two, type Column } from '../../components/admin/kit';
import { FormError } from '../../components/admin/tasks';
import { useForm } from '../../components/admin/useForm';
import { lotTitle, placeText } from '../../components/market/names';
import { PasswordInput, PasswordStrength } from '../../components/portal/PasswordInput';
import { personText } from '../../components/portal/roles';
import { bdPhone, emailError, latinDigits, licenceError, phoneError } from '../../components/portal/validate';
import { MIN_PASSWORD, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { generateTempId } from '../../lib/syncService';
import type { OfflineUser } from '../../lib/offlineDb';
import { Chip, Dialog, EmptyState, Field } from '../../ui';
import { createLocalLogin } from '../../utils/accountVault';
import { formatCurrency, formatDate, formatNumber, formatQuantity, localStamp } from '../../utils/formatters';
import { Head } from './Head';
import { orderWords, roleWords, shipmentWords } from './labels';
import { recordPath } from './needs';
import { loadsOf, lotsOf, ordersOf } from './rules';
import { useDesk, useOpen, useParam } from './state';

type Role = OfflineUser['role'];

export const Farmers = () => <Members role="farmer" />;
export const Buyers = () => <Members role="buyer" />;
export const Everyone = () => <Members />;

const isMe = (u: OfflineUser, me: any) => !!me && (u.email.toLowerCase() === String(me.email).toLowerCase() || (u.role === 'admin' && me.role === 'admin' && u.id === Number(me.id)));

function Members({ role }: { role?: Role }) {
  const { language, tr } = useLanguage();
  const { currentUser } = useAuth();
  const desk = useDesk();
  const { users } = desk;
  const [show, setShow] = useParam('show', 'all');
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [form, setForm] = useState<OfflineUser | 'new' | null>(null);
  const [password, setPassword] = useState<OfflineUser | null>(null);
  const [leaving, setLeaving] = useState<OfflineUser | null>(null);
  const verify = useVerify();

  const group = users.filter((u) => !role || u.role === role);
  const words = latinDigits(q).toLowerCase().split(/\s+/).filter(Boolean);
  const matching = group.filter((u) => {
    const hay = [u.full_name, personText(u.full_name, 'bn'), u.business_name, u.email, u.phone, u.phone.replace(/\D/g, ''), u.tax_or_nid_no, u.address].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const fits = (u: OfflineUser, key: string) => key === 'all' || (key === 'check' ? !u.is_verified && u.role !== 'admin' : u.role === key);
  const rows = matching.filter((u) => fits(u, show));
  const opened = users.find((u) => String(u.id) === openId);
  const choice = (key: string, label: string) => ({ key, label, count: matching.filter((u) => fits(u, key)).length });
  const work = (u: OfflineUser) => {
    const n = u.role === 'farmer' ? lotsOf(desk, u).length : u.role === 'buyer' ? ordersOf(desk, u).length : u.role === 'supplier' ? loadsOf(desk, u).length : -1;
    if (n < 0) return '';
    const bn = formatNumber(n, 'bn');
    return u.role === 'farmer' ? tr(`${n} ${n === 1 ? 'lot' : 'lots'}`, `${bn}টি লট`) : u.role === 'buyer' ? tr(`${n} ${n === 1 ? 'order' : 'orders'}`, `${bn}টি অর্ডার`) : tr(`${n} ${n === 1 ? 'load' : 'loads'}`, `${bn}টি চালান`);
  };
  const state = (u: OfflineUser) => (u.is_verified ? <Chip tone="leaf">{tr('Verified', 'যাচাই করা')}</Chip> : <Chip tone="grain">{tr('To check', 'যাচাই বাকি')}</Chip>);
  const next = (u: OfflineUser) => (u.is_verified ? null : <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm max-md:min-h-11" onClick={() => verify(u, true)}>{tr('Verify', 'যাচাই করুন')}</button>);

  const columns: Column<OfflineUser>[] = [
    { key: 'name', head: tr('Name', 'নাম'), sort: (u) => u.full_name, cell: (u) => <Two a={personText(u.full_name, language)} b={u.business_name} /> },
    ...(role ? [] : [{ key: 'role', head: tr('Role', 'ভূমিকা'), sort: (u: OfflineUser) => u.role, cell: (u: OfflineUser) => roleWords.text(u.role, language) }]),
    { key: 'phone', head: tr('Phone', 'ফোন'), cell: (u) => <span className="whitespace-nowrap font-mono text-[13px]">{u.phone}</span> },
    { key: 'mail', head: tr('E-mail', 'ইমেইল'), from: 'xl', cell: (u) => <span className="break-all">{u.email}</span> },
    { key: 'place', head: tr('Place', 'স্থান'), from: '2xl', cell: (u) => <span className="line-clamp-2 max-w-56">{placeText(u.address, language)}</span> },
    { key: 'work', head: tr('Work', 'কাজ'), from: 'lg', cell: (u) => <span className="whitespace-nowrap">{work(u)}</span> },
    { key: 'joined', head: tr('Joined', 'যোগদান'), from: 'xl', sort: (u) => u.created_at, cell: (u) => <span className="whitespace-nowrap">{formatDate(u.created_at, language)}</span> },
    { key: 'state', head: tr('Status', 'অবস্থা'), sort: (u) => Number(u.is_verified), cell: state },
    { key: 'do', head: tr('Next', 'পরের ধাপ'), right: true, cell: next }
  ];
  const title = role === 'farmer' ? tr('Farmers', 'কৃষক') : role === 'buyer' ? tr('Buyers', 'ক্রেতা') : tr('All users', 'সব ব্যবহারকারী');
  const unchecked = group.filter((u) => fits(u, 'check')).length;
  const quiet = !form && !password && !leaving && !desk.task;
  return (
    <>
      <Head title={title} lead={unchecked ? tr(`${unchecked} ${unchecked === 1 ? 'member is' : 'members are'} waiting to be checked. Compare the licence or NID number, then verify.`, `${formatNumber(unchecked, 'bn')} জনের যাচাই বাকি। লাইসেন্স বা এনআইডি মিলিয়ে যাচাই করুন।`) : tr('Everyone here has been checked.', 'সবাইকে যাচাই করা হয়েছে।')}>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => setForm('new')}><Plus className="size-4" strokeWidth={1.75} />{role === 'farmer' ? tr('Add a farmer', 'কৃষক যোগ করুন') : role === 'buyer' ? tr('Add a buyer', 'ক্রেতা যোগ করুন') : tr('Add a member', 'সদস্য যোগ করুন')}</button>
      </Head>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} label={tr('Name, business, phone or e-mail', 'নাম, প্রতিষ্ঠান, ফোন বা ইমেইল')} />
        <Choices label={tr('Filter members', 'সদস্য বাছুন')} value={show} onChange={setShow} items={[choice('all', tr('All', 'সব')), choice('check', tr('To check', 'যাচাই বাকি')), ...(role ? [] : roleWords.keys.filter((k) => k !== 'admin').concat('admin').map((k) => choice(k, roleWords.text(k, language))))]} />
      </div>
      <DataTable
        caption={title}
        rows={rows}
        columns={columns}
        idOf={(u) => u.id}
        nameOf={(u) => u.full_name}
        onOpen={(u) => setOpen(String(u.id))}
        resetKey={show + q + (role ?? '')}
        card={(u) => (
          <>
            <div className="flex items-start justify-between gap-3"><Two a={personText(u.full_name, language)} b={u.business_name} />{state(u)}</div>
            <div className="mt-2 flex min-h-11 items-center justify-between gap-3 text-sm"><span className="min-w-0"><span className="block font-mono text-[13px]">{u.phone}</span><span className="text-ink-3">{[roleWords.text(u.role, language), work(u)].filter(Boolean).join(' · ')}</span></span>{next(u)}</div>
          </>
        )}
        empty={<EmptyState title={tr('Nobody here', 'এখানে কেউ নেই')}>{q ? tr(`Nothing matches “${q}”.`, `“${q}” মেলেনি।`) : show === 'check' ? tr('Everyone has been checked.', 'সবাইকে যাচাই করা হয়েছে।') : tr('Members appear here when they join.', 'সদস্যরা যোগ দিলে এখানে দেখা যাবে।')}</EmptyState>}
      />
      {opened && quiet && <MemberSheet user={opened} me={isMe(opened, currentUser)} onClose={() => setOpen(null)} onEdit={() => setForm(opened)} onPassword={() => setPassword(opened)} onDelete={() => setLeaving(opened)} />}
      {form && <MemberForm user={form === 'new' ? undefined : form} role={role} me={form !== 'new' && isMe(form, currentUser)} onClose={() => setForm(null)} />}
      {password && <NewPassword user={password} onClose={() => setPassword(null)} />}
      {leaving && <RemoveMember user={leaving} onClose={() => setLeaving(null)} onGone={() => { setLeaving(null); setOpen(null); }} />}
    </>
  );
}

function useVerify() {
  const { language, tr } = useLanguage();
  const { run } = useDesk();
  const { saveUserOfflineFirst } = useOfflineSync();
  return (u: OfflineUser, yes: boolean) => {
    const name = personText(u.full_name, language);
    return run(() => saveUserOfflineFirst({ ...u, is_verified: yes }, 'update', { ...u, is_verified: yes, _verificationOnly: true }), yes ? tr(`${name} is verified.`, `${name} যাচাই হয়েছে।`) : tr(`${name} is no longer verified.`, `${name}-এর যাচাই তুলে নেওয়া হয়েছে।`));
  };
}

function MemberSheet({ user: u, me, onClose, onEdit, onPassword, onDelete }: { user: OfflineUser; me: boolean; onClose: () => void; onEdit: () => void; onPassword: () => void; onDelete: () => void }) {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const navigate = useNavigate();
  const verify = useVerify();
  const lots = lotsOf(desk, u), orders = ordersOf(desk, u), loads = loadsOf(desk, u);
  const lines = [
    ...lots.map((p) => ({ key: `p${p.id}`, title: lotTitle(p.title, language), sub: p.batchNumber, end: formatQuantity(p.quantityAvailable, p.unitType, language), to: recordPath('products', p.batchNumber) })),
    ...orders.map((o) => ({ key: `o${o.id}`, title: lotTitle(o.productTitle, language), sub: `${o.orderNumber} · ${orderWords.text(o.orderStatus, language)}`, end: formatCurrency(o.totalAmount, language), to: recordPath('orders', o.orderNumber) })),
    ...loads.map((s) => ({ key: `s${s.id}`, title: s.trackingCode, sub: `${s.driverName}, ${s.vehicleNumber}`, end: shipmentWords.text(s.status, language), to: recordPath('logistics', s.trackingCode) }))
  ];
  const spent = orders.filter((o) => o.orderStatus !== 'cancelled').reduce((s, o) => s + o.totalAmount, 0);
  return (
    <Dialog open side onClose={onClose} title={personText(u.full_name, language)} footer={
      <div className="grid grid-cols-2 gap-2">
        {!u.is_verified && <button type="button" className="agri-btn agri-btn-primary col-span-2" onClick={() => verify(u, true)}><BadgeCheck className="size-4" strokeWidth={1.75} />{tr('Verify this member', 'সদস্যকে যাচাই করুন')}</button>}
        <button type="button" className={`agri-btn ${u.is_verified ? 'agri-btn-primary' : 'agri-btn-secondary'}`} onClick={onEdit}>{tr('Edit', 'সম্পাদনা')}</button>
        <button type="button" className="agri-btn agri-btn-secondary" onClick={me ? () => navigate('/admin/settings#password') : onPassword}>{me ? tr('Change password', 'পাসওয়ার্ড বদলান') : tr('Set a password', 'পাসওয়ার্ড দিন')}</button>
        {!me && u.is_verified && <button type="button" className="agri-btn agri-btn-ghost" onClick={() => verify(u, false)}>{tr('Remove verification', 'যাচাই তুলে নিন')}</button>}
        {!me && <button type="button" className={`agri-btn agri-btn-ghost text-chili ${u.is_verified ? '' : 'col-span-2'}`} onClick={onDelete}>{tr('Remove member', 'সদস্য মুছুন')}</button>}
      </div>
    }>
      <p className="flex flex-wrap items-center gap-2 text-ink-2">{roleWords.text(u.role, language)}, {u.business_name || tr('no business name', 'প্রতিষ্ঠানের নাম নেই')} {u.is_verified ? <Chip tone="leaf">{tr('Verified', 'যাচাই করা')}</Chip> : <Chip tone="grain">{tr('To check', 'যাচাই বাকি')}</Chip>}</p>
      <SheetTitle>{tr('Details', 'বিস্তারিত')}</SheetTitle>
      <Facts rows={[
        [tr('Licence or NID', 'লাইসেন্স বা এনআইডি'), u.tax_or_nid_no ? <span className="font-mono text-[13px]">{u.tax_or_nid_no}</span> : <span className="text-chili">{tr('Not given', 'দেননি')}</span>],
        [tr('Phone', 'ফোন'), u.phone && <a className="underline decoration-line underline-offset-4" href={`tel:${u.phone.replace(/[^\d+]/g, '')}`}>{u.phone}</a>],
        [tr('E-mail', 'ইমেইল'), <a className="break-all underline decoration-line underline-offset-4" href={`mailto:${u.email}`}>{u.email}</a>],
        [tr('Address', 'ঠিকানা'), placeText(u.address, language)],
        [tr('Joined', 'যোগদান'), formatDate(u.created_at, language)],
        [tr('Orders so far', 'মোট অর্ডার'), u.role === 'buyer' ? formatCurrency(spent, language) : null]
      ]} />
      {u.role !== 'admin' && <SheetTitle>{u.role === 'farmer' ? tr('Lots', 'লট') : u.role === 'buyer' ? tr('Orders', 'অর্ডার') : tr('Loads', 'চালান')}</SheetTitle>}
      {lines.length ? (
        <ul className="divide-y divide-line border-y border-line text-sm">
          {lines.map((l) => <li key={l.key}><button type="button" onClick={() => navigate(l.to)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left hover:bg-sunken/50"><span className="min-w-0"><span className="block truncate font-semibold">{l.title}</span><span className="block truncate text-xs text-ink-3">{l.sub}</span></span><span className="shrink-0 text-ink-2">{l.end}</span></button></li>)}
        </ul>
      ) : u.role !== 'admin' && <p className="text-sm text-ink-3">{tr('None yet.', 'এখনও নেই।')}</p>}
    </Dialog>
  );
}

function MemberForm({ user: u, role, me, onClose }: { user?: OfflineUser; role?: Role; me: boolean; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { users, say } = useDesk();
  const { saveUserOfflineFirst, saveMode } = useOfflineSync();
  const local = saveMode === 'device';
  const f = useForm(
    { name: u?.full_name ?? '', role: (u?.role ?? role ?? 'farmer') as Role, email: u?.email ?? '', phone: u?.phone ?? '', business: u?.business_name ?? '', licence: u?.tax_or_nid_no ?? '', address: u?.address ?? '', verified: u?.is_verified ?? false, password: '' },
    (v) => ({
      name: v.name.trim().length < 2 ? tr('Enter the full name.', 'পুরো নাম লিখুন।') : null,
      email: u ? null : emailError(v.email, tr) ?? (users.some((x) => x.email.toLowerCase() === v.email.trim().toLowerCase()) ? tr('A member already uses this e-mail.', 'এই ইমেইলে একজন সদস্য আছেন।') : null),
      phone: phoneError(v.phone, tr),
      business: v.role === 'admin' || v.business.trim() ? null : tr('Enter the farm, shop or company name.', 'খামার, দোকান বা প্রতিষ্ঠানের নাম লিখুন।'),
      licence: v.verified && v.role !== 'admin' ? licenceError(v.licence, tr) : null,
      address: v.address.trim().length >= 3 ? null : tr('Enter the address.', 'ঠিকানা লিখুন।'),
      password: !u && local && v.password.length < MIN_PASSWORD ? tr(`Use at least ${MIN_PASSWORD} characters.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, 'bn')} অক্ষর দিন।`) : null
    }),
    async (v) => {
      const record = {
        ...(u ?? { id: generateTempId(), created_at: localStamp() }),
        full_name: v.name.trim(), role: v.role, email: v.email.trim().toLowerCase(), phone: bdPhone(v.phone)!, business_name: v.business.trim(), tax_or_nid_no: v.licence.trim(), address: v.address.trim(), is_verified: v.verified
      };
      const saved = await saveUserOfflineFirst(record, u ? 'update' : 'create', { ...record });
      if (!u && local) await createLocalLogin({ id: saved.id, role: saved.role, full_name: saved.full_name, email: saved.email, phone: saved.phone, business_name: saved.business_name, address: saved.address, tax_or_nid_no: saved.tax_or_nid_no, is_verified: saved.is_verified }, v.password);
      say(u ? tr(`${record.full_name} saved.`, `${record.full_name} সংরক্ষিত।`) : local ? tr(`${record.full_name} added. They can sign in with that password on this device.`, `${record.full_name} যোগ হয়েছেন। এই ডিভাইসে ওই পাসওয়ার্ডে সাইন ইন করতে পারবেন।`) : tr(`${record.full_name} added.`, `${record.full_name} যোগ হয়েছেন।`));
      onClose();
    }
  );
  // Lots, orders and loads belong to a role, so a member who has some keeps it.
  const desk = useDesk();
  const tied = !!u && (lotsOf(desk, u).length || ordersOf(desk, u).length || loadsOf(desk, u).length) > 0;
  const fixed = me || tied;
  return (
    <Dialog open wide onClose={onClose} title={u ? tr('Edit member', 'সদস্যের তথ্য') : tr('Add a member', 'সদস্য যোগ করুন')} footer={<FormFoot form="member" busy={f.busy} save={u ? tr('Save changes', 'পরিবর্তন সংরক্ষণ') : tr('Add member', 'সদস্য যোগ করুন')} onClose={onClose} />}>
      <form id="member" ref={f.form} onSubmit={f.submit} noValidate autoComplete="off" className="grid gap-4 sm:grid-cols-2">
        <Field label={tr('Full name', 'পুরো নাম')} error={f.errors.name}>{(p) => <input {...p} {...f.text('name')} data-autofocus className="agri-input" maxLength={100} />}</Field>
        <Field label={tr('Role', 'ভূমিকা')} hint={me ? tr('You cannot change your own role.', 'নিজের ভূমিকা বদলানো যায় না।') : tied ? tr('Fixed while they have lots, orders or loads.', 'লট, অর্ডার বা চালান থাকলে বদলানো যায় না।') : undefined}>{(p) => <select {...p} {...f.text('role')} disabled={fixed} className="agri-input disabled:opacity-60">{roleWords.keys.map((k) => <option key={k} value={k}>{roleWords.text(k, language)}</option>)}</select>}</Field>
        <Field label={tr('E-mail', 'ইমেইল')} error={f.errors.email} hint={u ? tr('They sign in with this, so it stays.', 'এটি দিয়ে সাইন ইন হয়, তাই বদলানো যায় না।') : undefined}>{(p) => <input {...p} {...f.text('email')} type="email" readOnly={!!u} autoComplete="off" className="agri-input read-only:opacity-60" maxLength={150} />}</Field>
        <Field label={tr('Mobile', 'মোবাইল')} error={f.errors.phone}>{(p) => <input {...p} {...f.text('phone')} type="tel" className="agri-input" maxLength={24} />}</Field>
        <Field label={tr('Farm, shop or company', 'খামার, দোকান বা প্রতিষ্ঠান')} error={f.errors.business}>{(p) => <input {...p} {...f.text('business')} className="agri-input" maxLength={150} />}</Field>
        <Field label={tr('Licence or NID number', 'লাইসেন্স বা এনআইডি নম্বর')} error={f.errors.licence}>{(p) => <input {...p} {...f.text('licence')} className="agri-input" maxLength={60} />}</Field>
        <Field label={tr('Address', 'ঠিকানা')} error={f.errors.address} className="sm:col-span-2">{(p) => <input {...p} {...f.text('address')} className="agri-input" maxLength={250} />}</Field>
        {!u && (local ? (
          <Field label={tr('First password', 'প্রথম পাসওয়ার্ড')} error={f.errors.password} hint={<PasswordStrength value={f.values.password} />} className="sm:col-span-2">{(p) => <PasswordInput {...p} {...f.text('password')} autoComplete="new-password" />}</Field>
        ) : <p className="border-l-2 border-river bg-river-soft px-3 py-2 text-sm sm:col-span-2">{tr('The server makes the first password. It is shown here once, right after the member is added.', 'সার্ভার প্রথম পাসওয়ার্ড তৈরি করবে। সদস্য যোগ হলেই এখানে একবার দেখানো হবে।')}</p>)}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 sm:col-span-2"><input type="checkbox" className="size-5 accent-leaf" disabled={me} checked={f.values.verified} onChange={(e) => f.set('verified', e.target.checked)} />{tr('I have checked their licence or NID', 'লাইসেন্স বা এনআইডি যাচাই করেছি')}</label>
        <div className="empty:hidden sm:col-span-2"><FormError text={f.errors.form} /></div>
      </form>
    </Dialog>
  );
}

function NewPassword({ user: u, onClose }: { user: OfflineUser; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { say } = useDesk();
  const { saveMode } = useOfflineSync();
  const name = personText(u.full_name, language);
  const f = useForm(
    { password: '', again: '' },
    (v) => ({
      password: v.password.length < MIN_PASSWORD ? tr(`Use at least ${MIN_PASSWORD} characters.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, 'bn')} অক্ষর দিন।`) : null,
      again: v.again !== v.password ? tr('The two do not match.', 'দুটি মেলেনি।') : null
    }),
    async (v) => {
      if (saveMode === 'device') {
        await createLocalLogin({ id: u.id, role: u.role, full_name: u.full_name, email: u.email, phone: u.phone, business_name: u.business_name, address: u.address, tax_or_nid_no: u.tax_or_nid_no, is_verified: u.is_verified }, v.password);
      } else {
        if (u.id < 0) throw new Error(tr('This member has not reached the server yet. Send the waiting changes first, under Settings.', 'এই সদস্যের তথ্য এখনও সার্ভারে পৌঁছায়নি। আগে সেটিংস থেকে অপেক্ষমাণ পরিবর্তন পাঠান।'));
        await AgriHubApi.updateUser({ id: u.id, full_name: u.full_name, role: u.role, phone: u.phone, business_name: u.business_name, tax_or_nid_no: u.tax_or_nid_no, address: u.address, is_verified: u.is_verified, password: v.password });
      }
      say(tr(`New password set for ${name}.`, `${name}-এর নতুন পাসওয়ার্ড দেওয়া হয়েছে।`));
      onClose();
    }
  );
  return (
    <Dialog open onClose={onClose} title={tr(`Password for ${name}`, `${name}-এর পাসওয়ার্ড`)} footer={<FormFoot form="password" busy={f.busy} save={tr('Set password', 'পাসওয়ার্ড দিন')} onClose={onClose} />}>
      <p className="mb-5 text-sm text-ink-2">{tr('The old password stops working at once. Tell the member the new one yourself; it is not shown again.', 'পুরোনো পাসওয়ার্ড সঙ্গে সঙ্গে বন্ধ হবে। নতুনটি সদস্যকে নিজে জানান; এটি আর দেখানো হবে না।')}</p>
      <form id="password" ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
        <input type="text" name="username" autoComplete="username" value={u.email} readOnly hidden />
        <Field label={tr('New password', 'নতুন পাসওয়ার্ড')} error={f.errors.password} hint={<PasswordStrength value={f.values.password} />}>{(p) => <PasswordInput {...p} {...f.text('password')} data-autofocus autoComplete="new-password" />}</Field>
        <Field label={tr('Once more', 'আবার লিখুন')} error={f.errors.again}>{(p) => <PasswordInput {...p} {...f.text('again')} autoComplete="new-password" />}</Field>
        <FormError text={f.errors.form} />
      </form>
    </Dialog>
  );
}

function RemoveMember({ user: u, onClose, onGone }: { user: OfflineUser; onClose: () => void; onGone: () => void }) {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const navigate = useNavigate();
  const { deleteUserOfflineFirst } = useOfflineSync();
  const name = personText(u.full_name, language);
  const lots = lotsOf(desk, u).length, orders = ordersOf(desk, u).length, loads = loadsOf(desk, u).length;
  const n = lots || orders || loads;
  if (n) {
    const what = lots ? tr(`${n} ${n === 1 ? 'lot' : 'lots'}`, `${formatNumber(n, 'bn')}টি লট`) : orders ? tr(`${n} ${n === 1 ? 'order' : 'orders'}`, `${formatNumber(n, 'bn')}টি অর্ডার`) : tr(`${n} ${n === 1 ? 'shipment' : 'shipments'}`, `${formatNumber(n, 'bn')}টি চালান`);
    const to = lots ? `/admin/products?q=${encodeURIComponent(u.full_name)}` : orders ? `/admin/orders?q=${encodeURIComponent(u.email)}` : `/admin/logistics?q=${encodeURIComponent(u.business_name)}`;
    return (
      <Dialog open onClose={onClose} title={tr('This member has records', 'এই সদস্যের তথ্য আছে')} footer={<button type="button" className="agri-btn agri-btn-primary w-full sm:w-auto" onClick={() => navigate(to)}>{tr('See them', 'সেগুলো দেখুন')}</button>}>
        <p className="text-ink-2">{tr(`${name} has ${what}, and those have to stay traceable. ${lots ? 'Delete the lots or give them to another grower first.' : 'To stop them trading, remove their verification instead.'}`, `${name}-এর ${what} আছে, সেগুলোর হিসাব রাখতে হবে। ${lots ? 'আগে লটগুলো মুছুন বা অন্য কৃষককে দিন।' : 'লেনদেন বন্ধ করতে যাচাই তুলে নিন।'}`)}</p>
      </Dialog>
    );
  }
  return (
    <Confirm open onClose={onClose} title={tr(`Remove ${name}?`, `${name}-কে মুছবেন?`)} action={tr('Remove member', 'সদস্য মুছুন')} onConfirm={async () => { if (await desk.run(() => deleteUserOfflineFirst(u), tr(`${name} removed.`, `${name}-কে মুছে ফেলা হয়েছে।`))) onGone(); else onClose(); }}>
      <p>{tr(`${name} (${u.email}) can no longer sign in, and their details are deleted. This cannot be undone.`, `${name} (${u.email}) আর সাইন ইন করতে পারবেন না, তথ্য মুছে যাবে। ফেরানো যাবে না।`)}</p>
    </Confirm>
  );
}
