import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Download } from 'lucide-react';
import { FormError } from '../../components/admin/tasks';
import { SyncMonitor } from '../../components/admin/SyncMonitor';
import { useForm } from '../../components/admin/useForm';
import { PasswordInput, PasswordStrength } from '../../components/portal/PasswordInput';
import { bdPhone, emailError, phoneError } from '../../components/portal/validate';
import { probeServer } from '../../api';
import { AuthError, MIN_PASSWORD, profileNeedsPassword, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useTheme } from '../../context/ThemeContext';
import { DEFAULT_SETTINGS, saveSettings, type ConsoleSettings } from '../../lib/consoleSettings';
import { offlineDb, onServer } from '../../lib/offlineDb';
import { isWarm, stockStatus } from '../../lib/orderFlow';
import { Field } from '../../ui';
import { wipeTheme } from '../../ui/wipe';
import { hashPassword, readLocalAccounts, saveLocalAccount } from '../../utils/accountVault';
import { formatNumber } from '../../utils/formatters';
import { Head } from './Head';
import { useDesk } from './state';

export default function Settings() {
  const { tr } = useLanguage();
  const { hash } = useLocation();
  // The console's own data can arrive after the page has scrolled, so scroll once more here.
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 200);
    return () => clearTimeout(t);
  }, [hash]);
  return (
    <div className="mx-auto max-w-4xl">
      <Head title={tr('Settings', 'সেটিংস')} lead={tr('Changes apply at once and stay on this browser.', 'পরিবর্তন সঙ্গে সঙ্গে কার্যকর হয় এবং এই ব্রাউজারে থাকে।')} />
      <div className="space-y-3">
        <Section id="look" title={tr('Language and theme', 'ভাষা ও থিম')}><Look /></Section>
        <Section id="limits" title={tr('When to warn', 'কখন সতর্ক করবে')} about={tr('Used by the Today list, the bell, the map and every table.', 'আজকের তালিকা, ঘণ্টা, মানচিত্র ও সব টেবিলে ব্যবহৃত হয়।')}><Limits /></Section>
        <Section id="profile" title={tr('Your details', 'আপনার তথ্য')}><Profile /></Section>
        <Section id="password" title={tr('Your password', 'আপনার পাসওয়ার্ড')}><Password /></Section>
        <Section id="server" title={tr('Server', 'সার্ভার')} about={tr('Optional. With a server, the whole team sees the same records.', 'ঐচ্ছিক। সার্ভার থাকলে পুরো দল একই তথ্য দেখে।')}><Server /></Section>
        <Section id="sync" title={tr('Saving and sending', 'সংরক্ষণ ও পাঠানো')}><SyncMonitor /></Section>
        <Section id="copy" title={tr('Full copy', 'পুরো কপি')} about={tr('For whoever sets up the server.', 'যিনি সার্ভার বসাবেন তাঁর জন্য।')}><FullCopy /></Section>
      </div>
    </div>
  );
}

function Section({ id, title, about, children }: { id: string; title: string; about?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="rounded-xl grid scroll-mt-20 gap-x-8 gap-y-4 border border-line bg-surface p-4 sm:p-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div><h2 id={`${id}-h`} className="text-lg font-semibold">{title}</h2>{about && <p className="mt-1 text-sm text-ink-3">{about}</p>}</div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Pick<K extends string>({ label, value, items, onPick }: { label: string; value: K; items: [K, string][]; onPick: (k: K, e: React.MouseEvent) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">{label}</p>
      <div role="group" aria-label={label} className="rounded-xl inline-flex border border-line">
        {items.map(([k, text]) => <button key={k} type="button" aria-pressed={value === k} onClick={(e) => value !== k && onPick(k, e)} className={`rounded-lg min-h-11 px-5 text-sm transition-colors ${value === k ? 'bg-leaf font-semibold text-on-leaf' : 'text-ink-2 hover:bg-sunken'}`}>{text}</button>)}
      </div>
    </div>
  );
}

function Look() {
  const { language, setLanguage, tr } = useLanguage();
  const { isDark, toggleTheme } = useTheme();
  return (
    <div className="flex flex-wrap gap-8">
      <Pick label={tr('Language', 'ভাষা')} value={language} items={[['en', 'English'], ['bn', 'বাংলা']]} onPick={setLanguage} />
      <Pick label={tr('Theme', 'থিম')} value={isDark ? 'dark' : 'light'} items={[['light', tr('Light', 'লাইট')], ['dark', tr('Dark', 'ডার্ক')]]} onPick={(_, e) => wipeTheme(e, toggleTheme)} />
    </div>
  );
}

/** Lots carry their stock state, and the marketplace reads it: it follows the new limit. */
const restate = (lowStock: number) => offlineDb.products.toCollection().modify((p) => { p.status = stockStatus(p.quantityAvailable, p.status, lowStock); });

function Limits() {
  const { language, tr } = useLanguage();
  const { settings, shipments, products, say } = useDesk();
  const set = (next: ConsoleSettings) => {
    saveSettings(next);
    if (next.lowStock !== settings.lowStock) void restate(next.lowStock);
  };
  const warm = shipments.filter((s) => isWarm(s, settings.warmMargin)).length;
  const low = products.filter((p) => stockStatus(p.quantityAvailable, p.status, settings.lowStock) === 'low_stock').length;
  const same = settings.warmMargin === DEFAULT_SETTINGS.warmMargin && settings.lowStock === DEFAULT_SETTINGS.lowStock;
  const row = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6';
  return (
    <div className="space-y-7">
      <div className={row}>
        <label htmlFor="warm" className="text-sm font-semibold">{tr('A load is warm above its target by', 'লক্ষ্যের চেয়ে এতটা বেশি হলে চালান গরম')}</label>
        <output htmlFor="warm" className="display text-2xl">{formatNumber(settings.warmMargin, language)}°C</output>
        <input id="warm" type="range" min={0.5} max={8} step={0.5} value={settings.warmMargin} onChange={(e) => set({ ...settings, warmMargin: Number(e.target.value) })} aria-valuetext={`${settings.warmMargin}°C`} className="col-span-2 h-11 w-full accent-leaf" />
        <p className="col-span-2 text-sm text-ink-3">{warm ? tr(`${warm} ${warm === 1 ? 'load counts' : 'loads count'} as warm right now.`, `এই মুহূর্তে ${formatNumber(warm, 'bn')}টি চালান গরম হিসেবে ধরা হচ্ছে।`) : tr('No load counts as warm right now.', 'এই মুহূর্তে কোনো চালান গরম নয়।')}</p>
      </div>
      <div className={row}>
        <label htmlFor="low" className="text-sm font-semibold">{tr('A lot is low at', 'এতটা বা কম থাকলে লট “কম আছে”')}</label>
        <output htmlFor="low" className="display text-2xl">{formatNumber(settings.lowStock, language)}</output>
        <input id="low" type="range" min={0} max={2000} step={20} value={settings.lowStock} onChange={(e) => set({ ...settings, lowStock: Number(e.target.value) })} className="col-span-2 h-11 w-full accent-leaf" />
        <p className="col-span-2 text-sm text-ink-3">{tr(`${low} ${low === 1 ? 'lot is' : 'lots are'} low right now. The figure is in each lot’s own unit.`, `এখন ${formatNumber(low, 'bn')}টি লট কম আছে। হিসাব প্রতিটি লটের নিজের এককে।`)}</p>
      </div>
      {!same && <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm max-md:min-h-11" onClick={() => { set({ ...DEFAULT_SETTINGS }); say(tr('Back to the usual limits.', 'আগের সীমায় ফেরানো হয়েছে।')); }}>{tr(`Back to ${DEFAULT_SETTINGS.warmMargin}°C and ${DEFAULT_SETTINGS.lowStock}`, `${formatNumber(DEFAULT_SETTINGS.warmMargin, 'bn')}°C ও ${formatNumber(DEFAULT_SETTINGS.lowStock, 'bn')}-এ ফিরুন`)}</button>}
    </div>
  );
}

function Profile() {
  const { tr } = useLanguage();
  const { currentUser, updateCurrentUserProfile } = useAuth();
  const { say, users } = useDesk();
  const moved = (email: string) => profileNeedsPassword(currentUser) && email.trim().toLowerCase() !== String(currentUser?.email ?? '').toLowerCase();
  const f = useForm(
    { name: currentUser?.full_name ?? '', email: currentUser?.email ?? '', phone: currentUser?.phone ?? '', business: currentUser?.business_name ?? '', address: currentUser?.address ?? '', password: '' },
    (v) => ({ password: moved(v.email) && !v.password ? tr('Enter your current password to change the e-mail.', 'ইমেইল বদলাতে বর্তমান পাসওয়ার্ড দিন।') : null, name: v.name.trim().length < 2 ? tr('Enter your name.', 'আপনার নাম লিখুন।') : null, email: emailError(v.email, tr), phone: phoneError(v.phone, tr) }),
    async (v): Promise<void> => {
      const before = currentUser!;
      const local = !onServer;
      const next = { full_name: v.name.trim(), email: v.email.trim().toLowerCase(), phone: bdPhone(v.phone)!, business_name: v.business.trim(), address: v.address.trim() };
      try {
        await updateCurrentUserProfile({ ...next, current_password: v.password });
      } catch (err) {
        if (err instanceof AuthError && err.code === 'email_taken') return f.setErrors({ email: tr('Another account uses this e-mail.', 'এই ইমেইল অন্য অ্যাকাউন্টে আছে।') });
        if (err instanceof AuthError && err.code === 'wrong_password') return f.setErrors({ password: tr('That is not your current password.', 'এটি আপনার বর্তমান পাসওয়ার্ড নয়।') });
        throw err;
      }
      f.set('password', '');
      // The sample desk account signs in under another e-mail than its row in the members list.
      const { email: _email, ...rest } = next;
      const row = local ? users.find((u) => u.role === 'admin' && u.id === before.id) : undefined;
      if (row) await offlineDb.users.update(row.id, rest);
      f.set('phone', next.phone);
      say(tr('Your details are saved.', 'আপনার তথ্য সংরক্ষিত।'));
    }
  );
  return (
    <form ref={f.form} onSubmit={f.submit} noValidate className="grid gap-4 sm:grid-cols-2">
      <Field label={tr('Name', 'নাম')} error={f.errors.name}>{(p) => <input {...p} {...f.text('name')} autoComplete="name" className="agri-input" maxLength={100} />}</Field>
      <Field label={tr('Mobile', 'মোবাইল')} error={f.errors.phone}>{(p) => <input {...p} {...f.text('phone')} type="tel" autoComplete="tel" className="agri-input" />}</Field>
      <Field label={tr('E-mail', 'ইমেইল')} error={f.errors.email} hint={tr('You sign in with this.', 'এটি দিয়ে সাইন ইন হয়।')}>{(p) => <input {...p} {...f.text('email')} type="email" autoComplete="email" className="agri-input" />}</Field>
      {moved(f.values.email) && <Field label={tr('Current password', 'বর্তমান পাসওয়ার্ড')} error={f.errors.password} className="sm:col-span-2">{(p) => <PasswordInput {...p} {...f.text('password')} autoComplete="current-password" />}</Field>}
      <Field label={tr('Organisation', 'প্রতিষ্ঠান')}>{(p) => <input {...p} {...f.text('business')} autoComplete="organization" className="agri-input" maxLength={150} />}</Field>
      <Field label={tr('Address', 'ঠিকানা')} className="sm:col-span-2">{(p) => <input {...p} {...f.text('address')} className="agri-input" maxLength={250} />}</Field>
      <div className="space-y-3 sm:col-span-2"><FormError text={f.errors.form} /><button type="submit" disabled={f.busy} className="agri-btn agri-btn-primary">{tr('Save details', 'তথ্য সংরক্ষণ')}</button></div>
    </form>
  );
}

function Password() {
  const { tr } = useLanguage();
  const { currentUser, resetPassword } = useAuth();
  const { say } = useDesk();
  const [done, setDone] = useState(0);
  // The sample console opens without a password, so there is none to ask for until one is set.
  const own = !currentUser?.is_demo || readLocalAccounts().some((a) => a.email.toLowerCase() === String(currentUser.email).toLowerCase() && a.secret);
  const f = useForm(
    { current: '', next: '', again: '' },
    (v) => ({
      current: own && !v.current ? tr('Enter your current password.', 'এখনকার পাসওয়ার্ড লিখুন।') : null,
      next: v.next.length < MIN_PASSWORD ? tr(`Use at least ${MIN_PASSWORD} characters.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, 'bn')} অক্ষর দিন।`) : own && v.next === v.current ? tr('Choose one you are not using now.', 'এখনকারটি বাদে অন্য একটি দিন।') : null,
      again: v.again !== v.next ? tr('The two do not match.', 'দুটি মেলেনি।') : null
    }),
    async (v): Promise<void> => {
      if (own) {
        const r = await resetPassword({ email: currentUser!.email, current_password: v.current, new_password: v.next });
        if (!r.success) return f.setErrors(r.code === 'wrong_password' ? { current: tr('That is not your current password.', 'এটি আপনার এখনকার পাসওয়ার্ড নয়।') } : { form: r.message });
      } else {
        const u = currentUser!;
        saveLocalAccount({ id: Number(u.id), role: u.role, full_name: u.full_name, email: String(u.email).toLowerCase(), phone: u.phone ?? '', business_name: u.business_name ?? '', address: u.address ?? '', is_verified: true, secret: await hashPassword(v.next) });
      }
      f.set('current', ''); f.set('next', ''); f.set('again', '');
      setDone(done + 1);
      say(tr('Password changed.', 'পাসওয়ার্ড বদলেছে।'));
    }
  );
  return (
    <form ref={f.form} onSubmit={f.submit} noValidate className="max-w-md space-y-4">
      <input type="text" name="username" autoComplete="username" value={currentUser?.email ?? ''} readOnly hidden />
      {own
        ? <Field label={tr('Current password', 'এখনকার পাসওয়ার্ড')} error={f.errors.current}>{(p) => <PasswordInput {...p} {...f.text('current')} autoComplete="current-password" />}</Field>
        : <p className="text-sm text-ink-2">{tr(`You opened the sample console without a password. Set one to sign in as ${currentUser?.email} on this browser.`, `আপনি পাসওয়ার্ড ছাড়াই নমুনা কনসোল খুলেছেন। এই ব্রাউজারে ${currentUser?.email} দিয়ে সাইন ইন করতে একটি পাসওয়ার্ড দিন।`)}</p>}
      <Field label={tr('New password', 'নতুন পাসওয়ার্ড')} error={f.errors.next} hint={<PasswordStrength value={f.values.next} />}>{(p) => <PasswordInput {...p} {...f.text('next')} autoComplete="new-password" />}</Field>
      <Field label={tr('Once more', 'আবার লিখুন')} error={f.errors.again}>{(p) => <PasswordInput {...p} {...f.text('again')} autoComplete="new-password" />}</Field>
      <FormError text={f.errors.form} />
      <button type="submit" disabled={f.busy} className="agri-btn agri-btn-primary">{own ? tr('Change password', 'পাসওয়ার্ড বদলান') : tr('Set password', 'পাসওয়ার্ড দিন')}</button>
    </form>
  );
}

function Server() {
  const { tr } = useLanguage();
  const { apiUrl, setApiUrl } = useAuth();
  const { saveMode, recheckConnectivity } = useOfflineSync();
  const { say, start, needsSignIn, refresh, refreshing } = useDesk();
  const f = useForm(
    { url: apiUrl },
    (v) => {
      const url = v.url.trim();
      if (!url) return { url: apiUrl ? null : tr('Paste the address first.', 'আগে ঠিকানা দিন।') };
      try {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol)) throw new Error();
        if (u.protocol === 'http:' && location.protocol === 'https:') return { url: tr('This site is secure, so the server must start with https://', 'এই সাইট নিরাপদ, তাই সার্ভারের ঠিকানা https:// দিয়ে শুরু হতে হবে') };
        const here = /^(localhost|127\.0\.0\.1)$/;
        if (here.test(u.hostname) && !here.test(location.hostname)) return { url: tr('localhost means your own computer, and this site is not running there. Use the server’s public address.', 'localhost মানে আপনার নিজের কম্পিউটার, এই সাইট সেখানে চলছে না। সার্ভারের আসল ঠিকানা দিন।') };
        return { url: null };
      } catch {
        return { url: tr('Paste the full address, such as https://example.com/agrihub/api', 'পুরো ঠিকানা দিন, যেমন https://example.com/agrihub/api') };
      }
    },
    async (v): Promise<void> => {
      const url = v.url.trim();
      if (url && !(await probeServer(url))) {
        return f.setErrors({ url: tr('No AgriHub server answers at that address, so nothing was changed. Check the address, and that the server allows this site.', 'ওই ঠিকানায় কোনো অ্যাগ্রিহাব সার্ভার সাড়া দেয়নি, তাই কিছু বদলানো হয়নি। ঠিকানা দেখুন, আর সার্ভার এই সাইটকে অনুমতি দেয় কি না দেখুন।') });
      }
      await setApiUrl(url); // a new address loads the page again
      const ok = await recheckConnectivity();
      say(!v.url.trim() ? tr('Server removed. Everything stays on this device.', 'সার্ভার সরানো হয়েছে। সব তথ্য এই ডিভাইসে থাকবে।') : ok ? tr('Connected.', 'সংযুক্ত হয়েছে।') : tr('Saved, but nothing answers at that address yet.', 'সংরক্ষিত, তবে ওই ঠিকানায় এখনও কেউ সাড়া দিচ্ছে না।'), !v.url.trim() || ok);
    }
  );
  useEffect(() => f.set('url', apiUrl), [apiUrl]);
  const line = saveMode === 'device'
    ? tr('None is set. Records are kept in this browser, and they stay when you close it.', 'কোনো সার্ভার নেই। তথ্য এই ব্রাউজারে থাকে, বন্ধ করলেও থেকে যায়।')
    : saveMode === 'server'
    ? needsSignIn ? tr('It answers, but your sign-in has ended. Sign in again to see its records and send your changes.', 'সার্ভার সাড়া দিচ্ছে, তবে আপনার সাইন ইন শেষ হয়ে গেছে। তথ্য দেখতে ও পরিবর্তন পাঠাতে আবার সাইন ইন করুন।') : tr('Connected and signed in.', 'সংযুক্ত ও সাইন ইন করা আছে।')
    : tr('It is not answering. Work goes on here; changes are sent when it is back.', 'সাড়া দিচ্ছে না। কাজ চলবে; সার্ভার ফিরলে পরিবর্তন পাঠানো হবে।');
  return (
    <form ref={f.form} onSubmit={f.submit} noValidate className="space-y-4">
      <p className="text-ink-2" role="status">{line}</p>
      <Field label={tr('Server address', 'সার্ভারের ঠিকানা')} error={f.errors.url}>{(p) => <input {...p} {...f.text('url')} type="url" inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://" className="agri-input font-mono text-sm" />}</Field>
      <p className="text-sm text-ink-3">{tr('With a new address the page loads again and asks for your account on that server. What you changed here before stays in this browser and is not sent; to take it along, use the full copy below.', 'ঠিকানা বদলালে পেজ আবার লোড হয় এবং ওই সার্ভারের অ্যাকাউন্ট চায়। আগে এখানে যা বদলেছেন তা এই ব্রাউজারেই থাকে, পাঠানো হয় না; সঙ্গে নিতে নিচের পুরো কপি ব্যবহার করুন।')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={f.busy} className="agri-btn agri-btn-primary">{f.busy ? tr('Checking', 'দেখা হচ্ছে') : tr('Save and check', 'সংরক্ষণ করে দেখুন')}</button>
        {saveMode === 'server' && needsSignIn && <button type="button" className="agri-btn agri-btn-secondary" onClick={() => start({ kind: 'server' })}>{tr('Sign in to the server', 'সার্ভারে সাইন ইন')}</button>}
        {saveMode === 'server' && !needsSignIn && <button type="button" disabled={refreshing} className="agri-btn agri-btn-secondary" onClick={() => refresh().then(() => say(tr('Records refreshed.', 'তথ্য হালনাগাদ হয়েছে।')))}>{refreshing ? tr('Reading', 'আনা হচ্ছে') : tr('Read records again', 'আবার তথ্য আনুন')}</button>}
        {apiUrl && <button type="button" className="agri-btn agri-btn-ghost" onClick={() => void setApiUrl('')}>{tr('Remove', 'সরান')}</button>}
      </div>
    </form>
  );
}

function FullCopy() {
  const { tr } = useLanguage();
  const { say } = useDesk();
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="text-ink-2">{tr('A MySQL file with every table and every record in this console. Nobody can sign in from it until an administrator sets a password; the first lines of the file say how.', 'এই কনসোলের সব টেবিল ও তথ্যসহ একটি MySQL ফাইল। অ্যাডমিন পাসওয়ার্ড না দেওয়া পর্যন্ত কেউ সাইন ইন করতে পারবেন না; নিয়ম ফাইলের শুরুতে লেখা আছে।')}</p>
      <button type="button" disabled={busy} className="agri-btn agri-btn-secondary mt-4" onClick={async () => {
        setBusy(true);
        try {
          const { downloadUpdatedSqlFile } = await import('../../utils/sqlExport');
          const r = await downloadUpdatedSqlFile();
          const n = Object.values(r.counts).reduce((a, b) => a + b, 0);
          say(tr(`${r.filename} saved with ${n} records.`, `${r.filename} নামানো হয়েছে, ${formatNumber(n, 'bn')}টি তথ্যসহ।`));
        } catch {
          say(tr('The file could not be made. Try again.', 'ফাইলটি তৈরি করা যায়নি। আবার চেষ্টা করুন।'), false);
        } finally {
          setBusy(false);
        }
      }}><Download className="size-4" strokeWidth={1.75} />{busy ? tr('Making the file', 'ফাইল তৈরি হচ্ছে') : tr('Download SQL file', 'SQL ফাইল নামান')}</button>
    </div>
  );
}
