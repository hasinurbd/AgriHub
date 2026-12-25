import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { isDemoModeEnabled } from '../../api';
import { AuthError, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { PasswordInput } from '../../components/portal/PasswordInput';
import SampleAccounts from '../../components/portal/SampleAccounts';
import { ROLES, SAMPLE_PASSWORD, pathOf, personText, sampleOf, type Role } from '../../components/portal/roles';
import { emailError, focusFirstError, needed, safeNext } from '../../components/portal/validate';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';

export default function LoginPage() {
  const { language, tr } = useLanguage();
  const navigate = useNavigate();
  const { currentUser, login, logout, backendConnected } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const samples = isDemoModeEnabled() && backendConnected !== true;
  const asked = samples ? ROLES.find((r) => r === params.get('as')) ?? null : null;
  const [picked, setPicked] = useState<Role | null>(asked);
  const [email, setEmail] = useState(asked ? sampleOf(asked).email : params.get('email') ?? '');
  const [password, setPassword] = useState(asked ? SAMPLE_PASSWORD : '');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  usePageTitle(tr('Sign in', 'সাইন ইন'));

  const pick = (role: Role) => {
    setPicked(role);
    setEmail(sampleOf(role).email);
    setPassword(SAMPLE_PASSWORD);
    setErrors({});
    setFailed('');
    const button = form.current?.querySelector<HTMLElement>('button[type="submit"]');
    button?.focus({ preventScroll: true });
    // Only move the page when the button is out of sight, and then to the heading above the form.
    const seen = button?.getBoundingClientRect();
    if (seen && (seen.top < 64 || seen.bottom > window.innerHeight)) document.querySelector('h1')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // A server answered after all: its members are real, so a sample login does not belong in the form.
  useEffect(() => {
    if (samples || !picked) return;
    setPicked(null);
    setEmail('');
    setPassword('');
  }, [samples, picked]);

  if (currentUser && !busy && next) return <Navigate to={next} replace />;
  if (currentUser && !busy) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-20 sm:px-0 lg:py-28">
        <h1 className="display scroll-mt-24 text-3xl sm:text-4xl">{tr('You are signed in', 'আপনি সাইন ইন করা আছেন')}</h1>
        <p className="mt-4 text-ink-2">{tr(`This browser is signed in as ${currentUser.full_name}, ${currentUser.email}.`, `এই ব্রাউজারে ${personText(currentUser.full_name, language)}, ${currentUser.email} সাইন ইন করা আছেন।`)}</p>
        <div className="mt-8 flex flex-wrap gap-2">
          <Link to={pathOf(currentUser.role)} className="agri-btn agri-btn-primary agri-btn-lg">{tr('Go to my workspace', 'আমার ওয়ার্কস্পেসে যান')}</Link>
          <button type="button" onClick={() => void logout()} className="agri-btn agri-btn-secondary agri-btn-lg">{tr('Sign out', 'সাইন আউট')}</button>
        </div>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = { email: emailError(email, tr), password: needed(password, tr('Enter your password.', 'আপনার পাসওয়ার্ড লিখুন।')) };
    setErrors(found);
    setFailed('');
    if (found.email || found.password) return focusFirstError(form.current);
    setBusy(true);
    try {
      const user = await login(email, password, { remember });
      if (user) return navigate(next || pathOf(user.role), { replace: true }); // still busy until the desk is on screen
      setFailed(picked ? tr('The password of this sample account was changed in this browser. Type the new one.', 'এই ব্রাউজারে নমুনা অ্যাকাউন্টের পাসওয়ার্ড বদলানো হয়েছে। নতুনটি লিখুন।') : tr('That e-mail and password do not match an account. Check both, or reset your password.', 'এই ইমেইল ও পাসওয়ার্ড কোনো অ্যাকাউন্টের সাথে মেলেনি। দুটোই দেখে নিন, অথবা পাসওয়ার্ড রিসেট করুন।'));
    } catch (err: any) {
      const code = err instanceof AuthError ? err.code : '';
      setFailed(
        code === 'removed'
          ? tr('This account has been closed. Write to us from the contact page if that is a mistake.', 'এই অ্যাকাউন্টটি বন্ধ করা হয়েছে। ভুল হলে যোগাযোগ পাতা থেকে লিখুন।')
          : code === 'unavailable'
          ? tr('Sign-in is not available right now. Try again in a few minutes.', 'এখন সাইন ইন করা যাচ্ছে না। কয়েক মিনিট পর আবার চেষ্টা করুন।')
          : err?.message || tr('Sign-in did not work. Try again.', 'সাইন ইন হয়নি। আবার চেষ্টা করুন।')
      );
    }
    setBusy(false);
  };

  const keep = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <div className={`grid min-h-[calc(100dvh-4rem)] ${samples ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : ''}`}>
      <section className="flex flex-col justify-center px-4 py-12 sm:px-8 lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <h1 className="display scroll-mt-24 text-3xl sm:text-4xl">
            {next ? tr('Sign in to', 'সাইন ইন করে') : tr('Good to see you', 'আবার দেখা হয়ে')}{' '}
            {next ? tr('carry on', 'এগিয়ে যান') : tr('again', 'ভালো লাগল')}
          </h1>
          {next && <p className="mt-3 text-ink-2">{tr('You will go straight back to the page you were opening.', 'যে পাতা খুলছিলেন, সরাসরি সেখানেই ফিরবেন।')}</p>}

          <form ref={form} onSubmit={submit} noValidate className="mt-9 space-y-5">
            {picked && !failed && <p role="status" className="rounded-lg bg-leaf-soft px-4 py-3 text-leaf">{{ farmer: tr('The sample farmer is filled in.', 'নমুনা কৃষকের লগইন বসানো হয়েছে।'), buyer: tr('The sample buyer is filled in.', 'নমুনা ক্রেতার লগইন বসানো হয়েছে।'), supplier: tr('The sample carrier is filled in.', 'নমুনা পরিবহনকারীর লগইন বসানো হয়েছে।') }[picked]} {tr('Press Sign in to open the workspace.', 'ওয়ার্কস্পেস খুলতে সাইন ইন চাপুন।')}</p>}
            {failed && <p role="alert" className="rounded-lg bg-chili-soft px-4 py-3 text-chili">{failed}</p>}
            <Field label={tr('E-mail', 'ইমেইল')} error={errors.email}>
              {(p) => <input {...p} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => { setEmail(e.target.value); setPicked(null); }} onBlur={() => email && setErrors((x) => ({ ...x, email: emailError(email, tr) }))} className="agri-input" />}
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
      {samples && <SampleAccounts picked={picked} onPick={pick} />}
    </div>
  );
}
