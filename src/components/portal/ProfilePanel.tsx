/* Name, contact and business details, the password, and signing out. */
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { profileNeedsPassword, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PasswordForm } from '../../pages/public/ForgotPasswordPage';
import { onServer } from '../../lib/offlineDb';
import { Field } from '../../ui';
import { formatDate } from '../../utils/formatters';
import type { Run } from './kit';
import { PasswordInput } from './PasswordInput';
import { isSample } from './roles';
import { bdPhone, emailError, focusFirstError, licenceError, needed, phoneError } from './validate';

const KEYS = ['full_name', 'business_name', 'phone', 'email', 'tax_or_nid_no', 'address'] as const;
type Key = (typeof KEYS)[number];

export default function ProfilePanel({ run, busy }: { run: Run; busy: string | null }) {
  const { language, tr } = useLanguage();
  const { currentUser, updateCurrentUserProfile, logout } = useAuth();
  const navigate = useNavigate();
  const start = () => Object.fromEntries(KEYS.map((k) => [k, currentUser?.[k] ?? ''])) as Record<Key, string>;
  const [v, setV] = useState(start);
  const [errors, setErrors] = useState<Partial<Record<Key | 'password', string | null>>>({});
  const [password, setPassword] = useState('');
  const [changing, setChanging] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const role = currentUser?.role;
  const dirty = KEYS.some((k) => v[k] !== (currentUser?.[k] ?? ''));

  const had = (k: Key) => String(currentUser?.[k] ?? '');
  const newNumber = v.tax_or_nid_no.trim() !== had('tax_or_nid_no');
  // Both open the account: one is the sign-in, the other proves who asks for a new password.
  const asks = profileNeedsPassword(currentUser) && (newNumber || v.email.trim().toLowerCase() !== had('email').toLowerCase());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {
      full_name: needed(v.full_name, tr('Enter your name.', 'আপনার নাম লিখুন।')),
      business_name: needed(v.business_name, tr('Enter the farm or company name.', 'খামার বা প্রতিষ্ঠানের নাম লিখুন।')),
      phone: phoneError(v.phone, tr),
      email: emailError(v.email, tr),
      tax_or_nid_no: v.tax_or_nid_no === (currentUser?.tax_or_nid_no ?? '') ? null : licenceError(v.tax_or_nid_no, tr),
      password: asks && !password ? tr('Enter your current password to change the e-mail or the number.', 'ইমেইল বা নম্বর বদলাতে বর্তমান পাসওয়ার্ড দিন।') : null,
      address: needed(v.address, tr('Enter an address with the district.', 'জেলাসহ ঠিকানা লিখুন।'))
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    let field: 'email' | 'password' | null = null, said = '';
    await run('profile', async () => {
      try {
        const next = { ...v, phone: bdPhone(v.phone)! };
        const saved = await updateCurrentUserProfile({ ...next, current_password: password });
        setV(Object.fromEntries(KEYS.map((k) => [k, saved?.[k] ?? next[k] ?? ''])) as Record<Key, string>);
        setPassword('');
      } catch (err: any) {
        const [en, bn] = err?.code === 'email_taken' ? ['Another account already uses that e-mail.', 'এই ইমেইলে আরেকটি অ্যাকাউন্ট আছে।']
          : err?.code === 'wrong_password' ? ['That is not your current password. Nothing was saved.', 'এটি আপনার বর্তমান পাসওয়ার্ড নয়। কিছু রাখা হয়নি।']
          : err?.code === 'unavailable' ? ['The server is not answering, so your details were not saved. Try again in a moment.', 'সার্ভার সাড়া দিচ্ছে না, তাই তথ্য রাখা হয়নি। একটু পর আবার চেষ্টা করুন।']
          : [err?.message || 'Your details were not saved. Try again.', `তথ্য রাখা যায়নি। ${err?.message ?? 'আবার চেষ্টা করুন।'}`];
        field = err?.code === 'email_taken' ? 'email' : err?.code === 'wrong_password' ? 'password' : null;
        said = tr(en, bn);
        throw Object.assign(new Error(en), { bn });
      }
    }, onServer && newNumber && role !== 'buyer' ? tr('Your details are saved. We are checking the new number.', 'তথ্য রাখা হয়েছে। নতুন নম্বরটি আমরা দেখছি।') : tr('Your details are saved.', 'আপনার তথ্য রাখা হয়েছে।'));
    if (field) {
      setErrors({ [field]: said });
      focusFirstError(form.current);
    }
  };

  const labels: Record<Key, string> = {
    full_name: tr('Your name', 'আপনার নাম'),
    business_name: role === 'farmer' ? tr('Farm', 'খামার') : tr('Company', 'প্রতিষ্ঠান'),
    phone: tr('Mobile number', 'মোবাইল নম্বর'),
    email: tr('E-mail, also your sign-in', 'ইমেইল, এটি দিয়েই সাইন ইন'),
    tax_or_nid_no: tr('NID or trade licence', 'এনআইডি বা ট্রেড লাইসেন্স'),
    address: role === 'farmer' ? tr('Farm address, with the district', 'খামারের ঠিকানা, জেলাসহ') : tr('Address, with the district', 'ঠিকানা, জেলাসহ')
  };
  const extra: Partial<Record<Key, object>> = {
    full_name: { autoComplete: 'name' }, business_name: { autoComplete: 'organization' }, phone: { type: 'tel', inputMode: 'tel', autoComplete: 'tel' },
    email: { type: 'email', inputMode: 'email', autoComplete: 'email', autoCapitalize: 'none', spellCheck: false }, address: { autoComplete: 'street-address' }
  };

  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <form ref={form} onSubmit={submit} noValidate>
        <h2 className="display text-2xl">{tr('Your details', 'আপনার তথ্য')}</h2>
        <p className="mt-2 max-w-lg text-ink-2">{role === 'farmer' ? tr('Buyers see your name, farm and district on every lot.', 'প্রতিটি লটে ক্রেতারা আপনার নাম, খামার ও জেলা দেখেন।') : role === 'supplier' ? tr('Growers see your name and company when they book a truck.', 'ট্রাক বুক করার সময় চাষিরা আপনার নাম ও প্রতিষ্ঠান দেখেন।') : tr('Growers see your company and address on your orders.', 'আপনার অর্ডারে চাষিরা প্রতিষ্ঠান ও ঠিকানা দেখেন।')}</p>
        <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {KEYS.map((k) => (
            <Field key={k} label={labels[k]} error={errors[k]} hint={k === 'tax_or_nid_no' && onServer && newNumber && role !== 'buyer' ? tr('We check a new number first. Until then you cannot trade.', 'নতুন নম্বর আগে মিলিয়ে দেখা হয়। ততক্ষণ কেনাবেচা বা ট্রিপ বন্ধ থাকবে।') : undefined} className={k === 'address' ? 'sm:col-span-2' : ''}>
              {(p) => <input {...p} {...extra[k]} value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); }} className="agri-input" />}
            </Field>
          ))}
          {asks && (
            <Field label={tr('Current password', 'বর্তমান পাসওয়ার্ড')} error={errors.password} hint={tr('Needed to change the e-mail or the NID or licence number.', 'ইমেইল, এনআইডি বা লাইসেন্স নম্বর বদলাতে লাগে।')} className="sm:col-span-2">
              {(p) => <PasswordInput {...p} value={password} onChange={(e: { target: { value: string } }) => { setPassword(e.target.value); setErrors({ ...errors, password: null }); }} autoComplete="current-password" />}
            </Field>
          )}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="submit" disabled={!dirty || busy !== null} className="agri-btn agri-btn-primary">{busy === 'profile' ? tr('Saving…', 'রাখা হচ্ছে…') : tr('Save details', 'তথ্য রাখুন')}</button>
          {dirty && <button type="button" onClick={() => { setV(start()); setPassword(''); setErrors({}); }} className="agri-btn agri-btn-ghost">{tr('Undo changes', 'বদল বাদ দিন')}</button>}
        </div>
      </form>

      <div>
        <h2 className="display text-2xl">{tr('Account', 'অ্যাকাউন্ট')}</h2>
        <dl className="mt-4 border-t border-line">
          <div className="flex justify-between gap-4 border-b border-line py-3"><dt className="text-ink-2">{tr('Verification', 'যাচাই')}</dt><dd className="font-semibold">{(onServer ? !currentUser?.is_verified : currentUser?.is_verified === false) ? tr('Being checked', 'দেখা হচ্ছে') : tr('Verified', 'যাচাই হয়েছে')}</dd></div>
          {currentUser?.created_at && <div className="flex justify-between gap-4 border-b border-line py-3"><dt className="text-ink-2">{tr('Joined', 'যোগদান')}</dt><dd>{formatDate(currentUser.created_at, language)}</dd></div>}
        </dl>
        <div className="border-b border-line py-3">
          {isSample(currentUser) ? (
            <p className="text-ink-2">{tr('This is a sample account. Everyone uses the same password, so it cannot be changed here.', 'এটি নমুনা অ্যাকাউন্ট। সবাই একই পাসওয়ার্ড ব্যবহার করেন, তাই এখানে বদলানো যায় না।')}</p>
          ) : changing ? (
            <div className="py-3"><PasswordForm onDone={() => { setChanging(false); void run('password', async () => undefined, tr('Your password is changed.', 'পাসওয়ার্ড বদলানো হয়েছে।')); }} /><button type="button" onClick={() => setChanging(false)} className="agri-btn agri-btn-ghost mt-2">{tr('Keep the old one', 'আগেরটাই থাক')}</button></div>
          ) : (
            <button type="button" onClick={() => setChanging(true)} className="agri-btn agri-btn-secondary">{tr('Change password', 'পাসওয়ার্ড বদলান')}</button>
          )}
        </div>
        <button type="button" onClick={async () => { await logout(); navigate('/login'); }} className="agri-btn agri-btn-ghost mt-4 -ml-2">{tr('Sign out', 'সাইন আউট')}</button>
      </div>
    </div>
  );
}
