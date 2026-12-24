/* Name, contact and business details, the password, and signing out. */
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PasswordForm } from '../../pages/public/ForgotPasswordPage';
import { Field } from '../../ui';
import { formatDate } from '../../utils/formatters';
import type { Run } from './kit';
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
  const [errors, setErrors] = useState<Partial<Record<Key, string | null>>>({});
  const [changing, setChanging] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const role = currentUser?.role;
  const dirty = KEYS.some((k) => v[k] !== (currentUser?.[k] ?? ''));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = {
      full_name: needed(v.full_name, tr('Enter your name.', 'আপনার নাম লিখুন।')),
      business_name: needed(v.business_name, tr('Enter the farm or company name.', 'খামার বা প্রতিষ্ঠানের নাম লিখুন।')),
      phone: phoneError(v.phone, tr),
      email: emailError(v.email, tr),
      tax_or_nid_no: v.tax_or_nid_no === (currentUser?.tax_or_nid_no ?? '') ? null : licenceError(v.tax_or_nid_no, tr),
      address: needed(v.address, tr('Enter an address with the district.', 'জেলাসহ ঠিকানা লিখুন।'))
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    let taken = false;
    await run('profile', async () => {
      try {
        const next = { ...v, phone: bdPhone(v.phone)! };
        await updateCurrentUserProfile(next);
        setV({ ...next, email: next.email.trim().toLowerCase() });
      } catch (err: any) {
        taken = err?.code === 'email_taken';
        throw taken ? new Error(tr('Another account already uses that e-mail.', 'এই ইমেইলে আরেকটি অ্যাকাউন্ট আছে।')) : err;
      }
    }, tr('Your details are saved.', 'আপনার তথ্য রাখা হয়েছে।'));
    if (taken) {
      setErrors({ email: tr('Another account already uses that e-mail.', 'এই ইমেইলে আরেকটি অ্যাকাউন্ট আছে।') });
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
        <h2 className="display text-3xl">{tr('Your details', 'আপনার তথ্য')}</h2>
        <p className="mt-2 max-w-lg text-ink-2">{role === 'farmer' ? tr('Buyers see your name, farm and district on every lot.', 'প্রতিটি লটে ক্রেতারা আপনার নাম, খামার ও জেলা দেখেন।') : role === 'supplier' ? tr('Growers see your name and company when they book a truck.', 'ট্রাক বুক করার সময় চাষিরা আপনার নাম ও প্রতিষ্ঠান দেখেন।') : tr('Growers see your company and address on your orders.', 'আপনার অর্ডারে চাষিরা প্রতিষ্ঠান ও ঠিকানা দেখেন।')}</p>
        <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {KEYS.map((k) => (
            <Field key={k} label={labels[k]} error={errors[k]} className={k === 'address' ? 'sm:col-span-2' : ''}>
              {(p) => <input {...p} {...extra[k]} value={v[k]} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); }} className="agri-input" />}
            </Field>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="submit" disabled={!dirty || busy !== null} className="agri-btn agri-btn-primary">{busy === 'profile' ? tr('Saving…', 'রাখা হচ্ছে…') : tr('Save details', 'তথ্য রাখুন')}</button>
          {dirty && <button type="button" onClick={() => { setV(start()); setErrors({}); }} className="agri-btn agri-btn-ghost">{tr('Undo changes', 'বদল বাদ দিন')}</button>}
        </div>
      </form>

      <div>
        <h2 className="display text-3xl">{tr('Account', 'অ্যাকাউন্ট')}</h2>
        <dl className="mt-4 border-t border-line">
          <div className="flex justify-between gap-4 border-b border-line py-3"><dt className="text-ink-2">{tr('Verification', 'যাচাই')}</dt><dd className="font-semibold">{currentUser?.is_verified === false ? tr('Being checked', 'দেখা হচ্ছে') : tr('Verified', 'যাচাই হয়েছে')}</dd></div>
          {currentUser?.created_at && <div className="flex justify-between gap-4 border-b border-line py-3"><dt className="text-ink-2">{tr('Joined', 'যোগদান')}</dt><dd>{formatDate(currentUser.created_at, language)}</dd></div>}
        </dl>
        <div className="border-b border-line py-3">
          {isSample(currentUser) ? (
            <p className="text-ink-2">{tr('This is a sample account. It opens with one press, so it has no password to change.', 'এটি নমুনা অ্যাকাউন্ট। এক চাপে খোলে, তাই বদলানোর মতো পাসওয়ার্ড নেই।')}</p>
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
