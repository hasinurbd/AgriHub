import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MIN_PASSWORD, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PasswordInput, PasswordStrength } from '../../components/portal/PasswordInput';
import { pathOf } from '../../components/portal/roles';
import { emailError, focusFirstError, licenceError, needed } from '../../components/portal/validate';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber } from '../../utils/formatters';

/** Reset by NID or trade licence when signed out; change with the current password when signed in. */
export function PasswordForm({ onDone }: { onDone: () => void }) {
  const { language, tr } = useLanguage();
  const { currentUser, resetPassword } = useAuth();
  const [v, setV] = useState({ email: '', ref: '', current: '', fresh: '', again: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof v, string | null>>>({});
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const field = (k: keyof typeof v) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) => {
      setV({ ...v, [k]: e.target.value });
      setErrors({ ...errors, [k]: null });
    }
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFailed('');
    const found = {
      email: currentUser ? null : emailError(v.email, tr),
      ref: currentUser ? null : licenceError(v.ref, tr),
      current: currentUser ? needed(v.current, tr('Enter the password you use now.', 'এখনকার পাসওয়ার্ড লিখুন।')) : null,
      fresh: v.fresh.length >= MIN_PASSWORD ? null : tr(`Use at least ${MIN_PASSWORD} characters.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, language)} অক্ষর দিন।`),
      again: v.again === v.fresh ? null : tr('The two passwords are different.', 'দুটি পাসওয়ার্ড এক নয়।')
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    setBusy(true);
    try {
      const res = await resetPassword(currentUser ? { current_password: v.current, new_password: v.fresh } : { email: v.email.trim(), verification_ref: v.ref.trim(), new_password: v.fresh });
      if (res.success) return onDone();
      if (res.code === 'wrong_password') {
        setErrors({ current: tr('That is not your current password.', 'এটি আপনার এখনকার পাসওয়ার্ড নয়।') });
        focusFirstError(form.current);
      } else if (res.code === 'no_match') {
        setFailed(tr('The e-mail and number do not match an account. Use the NID or trade licence number you gave when you opened it. If you no longer have it, write to us from the contact page.', 'ইমেইল ও নম্বর কোনো অ্যাকাউন্টের সাথে মেলেনি। অ্যাকাউন্ট খোলার সময় যে এনআইডি বা ট্রেড লাইসেন্স নম্বর দিয়েছিলেন সেটি দিন। না থাকলে যোগাযোগ পাতা থেকে লিখুন।'));
      } else setFailed(res.message || tr('The password was not changed. Try again.', 'পাসওয়ার্ড বদলানো যায়নি। আবার চেষ্টা করুন।'));
    } catch (err: any) {
      setFailed(err?.status === 401 && currentUser ? tr('That is not your current password.', 'এটি আপনার এখনকার পাসওয়ার্ড নয়।') : err?.message || tr('The password was not changed. Try again.', 'পাসওয়ার্ড বদলানো যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-5">
      {failed && <p role="alert" className="border-l-2 border-chili bg-chili-soft px-4 py-3 text-chili">{failed}</p>}
      {currentUser ? (
        <Field label={tr('Current password', 'এখনকার পাসওয়ার্ড')} error={errors.current}>
          {(p) => <PasswordInput {...p} {...field('current')} autoComplete="current-password" />}
        </Field>
      ) : (
        <>
          <Field label={tr('E-mail', 'ইমেইল')} error={errors.email}>
            {(p) => <input {...p} {...field('email')} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} className="agri-input" />}
          </Field>
          <Field label={tr('NID or trade licence number', 'এনআইডি বা ট্রেড লাইসেন্স নম্বর')} error={errors.ref} hint={tr('The number you gave when you opened the account.', 'অ্যাকাউন্ট খোলার সময় যে নম্বর দিয়েছিলেন।')}>
            {(p) => <input {...p} {...field('ref')} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="agri-input" />}
          </Field>
        </>
      )}
      <Field label={tr('New password', 'নতুন পাসওয়ার্ড')} error={errors.fresh} hint={<PasswordStrength value={v.fresh} />}>
        {(p) => <PasswordInput {...p} {...field('fresh')} autoComplete="new-password" />}
      </Field>
      <Field label={tr('New password again', 'নতুন পাসওয়ার্ড আবার')} error={errors.again}>
        {(p) => <PasswordInput {...p} {...field('again')} autoComplete="new-password" />}
      </Field>
      <button type="submit" disabled={busy} className="agri-btn agri-btn-primary agri-btn-lg w-full sm:w-auto">{busy ? tr('Changing…', 'বদলানো হচ্ছে…') : tr('Change password', 'পাসওয়ার্ড বদলান')}</button>
    </form>
  );
}

export default function ForgotPasswordPage() {
  const { tr } = useLanguage();
  const { currentUser } = useAuth();
  const [done, setDone] = useState(false);
  usePageTitle(currentUser ? tr('Change password', 'পাসওয়ার্ড বদলান') : tr('Reset password', 'পাসওয়ার্ড রিসেট'));

  return (
    <div className="furrows min-h-[calc(100dvh-4rem)]">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-4 py-12 sm:px-6 lg:grid-cols-[5fr_6fr] lg:px-8 lg:py-20">
        <div>
          <h1 className="display text-balance text-[clamp(2.6rem,6vw,4.4rem)]">
            {done ? (
              <>{tr('Password', 'পাসওয়ার্ড')} <em className="text-grain">{tr('changed.', 'বদলানো হয়েছে।')}</em></>
            ) : currentUser ? (
              <>{tr('Change your', 'আপনার পাসওয়ার্ড')} <em className="text-grain">{tr('password', 'বদলান')}</em></>
            ) : (
              <>{tr('Lost the key?', 'চাবি হারিয়েছেন?')} <em className="text-grain">{tr('Cut a new one.', 'নতুন একটি বানান।')}</em></>
            )}
          </h1>
          {!done && (
            <p className="mt-5 max-w-md text-[1.05rem] leading-relaxed text-ink-2">
              {currentUser
                ? tr('Type the password you use now, then the new one twice.', 'এখনকার পাসওয়ার্ড লিখুন, তারপর নতুনটি দুবার।')
                : tr('No e-mail is sent. Your NID or trade licence number shows the account is yours, and the new password works at once.', 'কোনো ইমেইল যাবে না। এনআইডি বা ট্রেড লাইসেন্স নম্বর দেখায় যে অ্যাকাউন্টটি আপনার, আর নতুন পাসওয়ার্ড সাথে সাথেই কাজ করে।')}
            </p>
          )}
          {!done && <Link to={currentUser ? pathOf(currentUser.role) : '/login'} className="mt-6 inline-flex min-h-11 items-center font-semibold text-leaf underline-offset-4 hover:underline">{currentUser ? tr('Back to my workspace', 'আমার ওয়ার্কস্পেসে ফিরুন') : tr('Back to sign in', 'সাইন ইনে ফিরুন')}</Link>}
        </div>
        <div className="border border-line bg-surface p-5 sm:p-8 lg:mt-2">
          {done ? (
            <div role="status">
              <p className="text-[1.05rem] leading-relaxed text-ink-2">{tr('Use the new password from now on. The old one no longer works.', 'এখন থেকে নতুন পাসওয়ার্ড ব্যবহার করুন। পুরোনোটি আর কাজ করবে না।')}</p>
              <Link to={currentUser ? pathOf(currentUser.role) : '/login'} className="agri-btn agri-btn-primary agri-btn-lg mt-6">{currentUser ? tr('Open my workspace', 'আমার ওয়ার্কস্পেস খুলুন') : tr('Sign in', 'সাইন ইন')}</Link>
            </div>
          ) : (
            <PasswordForm onDone={() => setDone(true)} />
          )}
        </div>
      </div>
    </div>
  );
}
