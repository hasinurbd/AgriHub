import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { isDemoModeEnabled } from '../../api';
import { AuthError, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PasswordInput } from '../../components/portal/PasswordInput';
import SampleAccounts from '../../components/portal/SampleAccounts';
import { pathOf } from '../../components/portal/roles';
import { emailError, focusFirstError, needed, safeNext } from '../../components/portal/validate';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';

export default function LoginPage() {
  const { tr } = useLanguage();
  const { currentUser, login, backendConnected } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  usePageTitle(tr('Sign in', 'সাইন ইন'));

  if (currentUser && !busy) return <Navigate to={next || pathOf(currentUser.role)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = { email: emailError(email, tr), password: needed(password, tr('Enter your password.', 'আপনার পাসওয়ার্ড লিখুন।')) };
    setErrors(found);
    setFailed('');
    if (found.email || found.password) return focusFirstError(form.current);
    setBusy(true);
    try {
      const user = await login(email, password, { remember });
      if (!user) {
        setFailed(tr('That e-mail and password do not match an account. Check both, or reset your password.', 'এই ইমেইল ও পাসওয়ার্ড কোনো অ্যাকাউন্টের সাথে মেলেনি। দুটোই দেখে নিন, অথবা পাসওয়ার্ড রিসেট করুন।'));
      }
    } catch (err: any) {
      const code = err instanceof AuthError ? err.code : '';
      setFailed(
        code === 'removed'
          ? tr('This account has been closed. Write to us from the contact page if that is a mistake.', 'এই অ্যাকাউন্টটি বন্ধ করা হয়েছে। ভুল হলে যোগাযোগ পাতা থেকে লিখুন।')
          : code === 'unavailable'
          ? tr('Sign-in is not available right now. Try again in a few minutes.', 'এখন সাইন ইন করা যাচ্ছে না। কয়েক মিনিট পর আবার চেষ্টা করুন।')
          : err?.message || tr('Sign-in did not work. Try again.', 'সাইন ইন হয়নি। আবার চেষ্টা করুন।')
      );
    } finally {
      setBusy(false);
    }
  };

  const samples = isDemoModeEnabled() && backendConnected !== true;
  const keep = params.toString() ? `?${params}` : '';
  return (
    <div className={`grid min-h-[calc(100dvh-4rem)] ${samples ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : ''}`}>
      <section className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <h1 className="display text-[clamp(2.6rem,6vw,4rem)]">
            {next ? tr('Sign in to', 'সাইন ইন করে') : tr('Good to see you', 'আবার দেখা হয়ে')}{' '}
            <em className="text-grain">{next ? tr('carry on', 'এগিয়ে যান') : tr('again', 'ভালো লাগল')}</em>
          </h1>
          {next && <p className="mt-3 text-ink-2">{tr('You will go straight back to the page you were opening.', 'যে পাতা খুলছিলেন, সরাসরি সেখানেই ফিরবেন।')}</p>}

          <form ref={form} onSubmit={submit} noValidate className="mt-9 space-y-5">
            {failed && <p role="alert" className="border-l-2 border-chili bg-chili-soft px-4 py-3 text-chili">{failed}</p>}
            <Field label={tr('E-mail', 'ইমেইল')} error={errors.email}>
              {(p) => <input {...p} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => email && setErrors((x) => ({ ...x, email: emailError(email, tr) }))} className="agri-input" />}
            </Field>
            <Field label={tr('Password', 'পাসওয়ার্ড')} error={errors.password}>
              {(p) => <PasswordInput {...p} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setErrors((x) => ({ ...x, password: null })); }} />}
            </Field>
            <label className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-leaf" />
              <span>
                <span className="block font-semibold leading-tight">{tr('Keep me signed in', 'সাইন ইন করে রাখুন')}</span>
                <span className="text-sm text-ink-3">{remember ? tr('On this browser, until you sign out.', 'এই ব্রাউজারে, সাইন আউট না করা পর্যন্ত।') : tr('You are signed out when you close this tab.', 'এই ট্যাব বন্ধ করলেই সাইন আউট হবে।')}</span>
              </span>
            </label>
            <button type="submit" disabled={busy} className="agri-btn agri-btn-primary agri-btn-lg w-full">{busy ? tr('Signing in…', 'সাইন ইন হচ্ছে…') : tr('Sign in', 'সাইন ইন')}</button>
          </form>

          <div className="mt-8 flex flex-wrap justify-between gap-x-6 border-t border-line pt-3">
            <Link to={`/register${keep}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline-offset-4 hover:underline">{tr('Open an account', 'অ্যাকাউন্ট খুলুন')}</Link>
            <Link to="/forgot-password" className="inline-flex min-h-11 items-center text-ink-2 underline-offset-4 hover:underline">{tr('Forgot your password?', 'পাসওয়ার্ড ভুলে গেছেন?')}</Link>
          </div>
        </div>
      </section>
      {samples && <SampleAccounts next={next} />}
    </div>
  );
}
