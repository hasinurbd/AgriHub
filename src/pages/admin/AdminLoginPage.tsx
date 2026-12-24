/* The way into the console: an administrator's own account, or the sample one, by choice. */
import { useMemo } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { getDefaultApiBaseUrl, isDemoModeEnabled } from '../../api';
import { Logo } from '../../brand/Logo';
import { FormError } from '../../components/admin/tasks';
import { useForm } from '../../components/admin/useForm';
import CountryMap, { Truck } from '../../components/network/CountryMap';
import { along, at, linePath } from '../../components/network/geo';
import { progressOf, routeOf } from '../../components/network/run';
import { PasswordInput } from '../../components/portal/PasswordInput';
import { emailError, needed, safeNext } from '../../components/portal/validate';
import { LanguageSwitch, ThemeButton } from '../../components/public/Navbar';
import { AuthError, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { INITIAL_LOGISTICS, INITIAL_ORDERS } from '../../mockData';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber } from '../../utils/formatters';

/** Only pages of the console itself: another site, "//host" or "/admin/login" is ignored. */
function safeTarget(raw: string | null): string {
  const path = safeNext(raw);
  return path && /^\/admin(\/(?!login\b)|\?|#|$)/.test(path) ? path : '/admin/dashboard';
}

export default function AdminLoginPage() {
  const { currentUser, isAdmin, login, loginDemoRole, apiUrl, setApiUrl } = useAuth();
  const { language, tr } = useLanguage();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const target = safeTarget(params.get('redirect'));
  const sample = isDemoModeEnabled();
  usePageTitle(tr('Console sign-in', 'কনসোলে সাইন ইন'));

  const f = useForm(
    { email: '', password: '' },
    (v) => ({ email: emailError(v.email, tr), password: needed(v.password, tr('Enter your password.', 'আপনার পাসওয়ার্ড লিখুন।')) }),
    async (v) => {
      let user: any = null;
      try {
        user = await login(v.email.trim(), v.password);
      } catch (err: any) {
        if (err instanceof AuthError && err.code === 'removed') throw new Error(tr('This account has been closed.', 'এই অ্যাকাউন্টটি বন্ধ করা হয়েছে।'));
        if (err instanceof AuthError && err.code === 'unavailable') throw new Error(tr('Sign-in is not available right now. Try again in a few minutes.', 'এখন সাইন ইন করা যাচ্ছে না। কয়েক মিনিট পর আবার চেষ্টা করুন।'));
        throw new Error(err?.message || tr('Sign-in did not work. Try again.', 'সাইন ইন হয়নি। আবার চেষ্টা করুন।'));
      }
      if (!user) throw new Error(tr('That e-mail and password do not match an administrator.', 'এই ইমেইল ও পাসওয়ার্ড কোনো অ্যাডমিনের সঙ্গে মেলেনি।'));
      navigate(target, { replace: true });
    }
  );

  const loads = useMemo(() => INITIAL_LOGISTICS.filter((s) => s.status !== 'delivered').map((s) => ({ s, route: routeOf(s), t: progressOf(s, routeOf(s)) })), []);
  if (currentUser && isAdmin) return <Navigate to={target} replace />;

  const waiting = INITIAL_ORDERS.filter((o) => o.orderStatus === 'placed').length;
  const late = loads.filter((l) => l.s.status === 'delayed').length;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4 sm:px-8">
        <Link to="/" aria-label={tr('AgriHub home', 'অ্যাগ্রিহাব হোম')}><Logo size={28} /></Link>
        <div className="flex"><LanguageSwitch /><ThemeButton /></div>
      </header>
      <main className={`grid flex-1 ${sample ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : ''}`}>
        <section className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-12 xl:px-20">
          <div className="mx-auto w-full max-w-md">
            <h1 className="display text-[clamp(2.6rem,6vw,4rem)]">{language === 'bn' ? <>পরিচালনা <em className="text-grain">ডেস্ক</em></> : <>The operations <em className="text-grain">desk</em></>}</h1>
            <p className="mt-3 text-ink-2">{tr('For AgriHub administrators. Farmers, buyers and carriers have their own sign-in.', 'অ্যাগ্রিহাবের অ্যাডমিনদের জন্য। কৃষক, ক্রেতা ও পরিবহনকারীদের সাইন ইন আলাদা।')}</p>
            {currentUser && <p className="mt-6 border-l-2 border-grain bg-grain-soft px-4 py-3 text-sm">{tr(`${currentUser.full_name} is signed in here, but is not an administrator. Signing in below takes over.`, `${currentUser.full_name} সাইন ইন আছেন, তবে অ্যাডমিন নন। নিচে সাইন ইন করলে সেটি বদলে যাবে।`)}</p>}
            <form ref={f.form} onSubmit={f.submit} noValidate className="mt-8 space-y-5">
              <FormError text={f.errors.form} />
              <Field label={tr('E-mail', 'ইমেইল')} error={f.errors.email}>{(p) => <input {...p} {...f.text('email')} type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} className="agri-input" />}</Field>
              <Field label={tr('Password', 'পাসওয়ার্ড')} error={f.errors.password}>{(p) => <PasswordInput {...p} {...f.text('password')} autoComplete="current-password" />}</Field>
              <button type="submit" disabled={f.busy} className="agri-btn agri-btn-primary agri-btn-lg w-full">{f.busy ? tr('Signing in', 'সাইন ইন হচ্ছে') : tr('Sign in', 'সাইন ইন')}</button>
            </form>
            <Link to="/login" className="mt-6 inline-flex min-h-11 items-center text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">{tr('Member sign-in', 'সদস্যদের সাইন ইন')}</Link>
            {apiUrl && apiUrl !== getDefaultApiBaseUrl() && (
              <p className="mt-6 border-t border-line pt-4 text-sm text-ink-2">
                {tr('Someone set this browser to use the server at', 'এই ব্রাউজারে সার্ভার ঠিক করা আছে:')} <span className="break-all font-mono">{apiUrl}</span>
                <button type="button" onClick={() => void setApiUrl('')} className="flex min-h-11 items-center font-semibold underline decoration-line underline-offset-4 hover:text-grain">{tr('Stop using it', 'আর ব্যবহার করব না')}</button>
              </p>
            )}
          </div>
        </section>
        {sample && (
          <section data-theme="dark" aria-labelledby="sample-h" className="flex flex-col bg-canvas text-ink">
            <CountryMap label={tr('Trucks in the sample console', 'নমুনা কনসোলের ট্রাক')} className="h-[17rem] sm:h-[22rem] lg:h-auto lg:min-h-[20rem] lg:flex-1" focus={[at('rangpur'), at('rajshahi'), at('sylhet'), at('chattogram')]} pad={28}>
              {loads.map(({ s, route, t }) => {
                const p = along(route, t);
                const tone = s.status === 'delayed' ? 'var(--chili)' : undefined;
                return <g key={s.id}><path d={linePath(route.pts)} fill="none" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" /><Truck x={p.x} y={p.y} angle={p.angle} tone={tone} live={s.status !== 'assigned'} /></g>;
              })}
            </CountryMap>
            <div className="border-t border-line px-4 pb-10 pt-7 sm:px-8 lg:px-12">
              <h2 id="sample-h" className="display text-3xl">{tr('Or try it with sample records', 'অথবা নমুনা তথ্য দিয়ে দেখুন')}</h2>
              <p className="mt-2 max-w-lg text-ink-2">{tr(`No password. ${formatNumber(waiting)} orders are waiting and ${late === 1 ? 'one truck is' : `${late} trucks are`} late. Whatever you change stays in this browser.`, `পাসওয়ার্ড লাগে না। ${formatNumber(waiting, 'bn')}টি অর্ডার অপেক্ষায়, ${formatNumber(late, 'bn')}টি ট্রাক দেরি করছে। যা বদলাবেন তা শুধু এই ব্রাউজারে থাকবে।`)}</p>
              <button type="button" onClick={() => { loginDemoRole('admin'); navigate(target, { replace: true }); }} className="agri-btn agri-btn-accent agri-btn-lg mt-5 w-full sm:w-auto">{tr('Open the sample console', 'নমুনা কনসোল খুলুন')}</button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
