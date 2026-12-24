import { useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AuthError, MIN_PASSWORD, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { districtOf } from '../../components/market/places';
import { PasswordInput, PasswordStrength } from '../../components/portal/PasswordInput';
import { pathOf, type Role } from '../../components/portal/roles';
import { bdPhone, emailError, focusFirstError, latinDigits, licenceError, needed, phoneError, safeNext } from '../../components/portal/validate';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { formatNumber } from '../../utils/formatters';

const PHOTO: Record<Role, { src: string; at: string }> = {
  farmer: { src: 'harvest', at: 'object-[38%_50%]' },
  buyer: { src: 'market', at: 'object-[50%_50%]' },
  supplier: { src: 'harvest', at: 'object-[88%_0%]' }
};

const EMPTY = { name: '', email: '', phone: '', business: '', licence: '', address: '', password: '' };
type Errors = Partial<Record<keyof typeof EMPTY, string | null>>;

export default function RegisterPage() {
  const { language, tr } = useLanguage();
  const { currentUser, register } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const wanted = params.get('role');
  const [role, setRole] = useState<Role>(wanted === 'farmer' || wanted === 'supplier' ? wanted : 'buyer');
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const reduce = useReducedMotion();
  usePageTitle(tr('Open an account', 'অ্যাকাউন্ট খুলুন'));

  if (currentUser && !busy) return <Navigate to={next || pathOf(currentUser.role)} replace />;

  const roles: { id: Role; verb: string; say: string }[] = [
    { id: 'farmer', verb: tr('I grow', 'আমি ফলাই'), say: tr('List a lot with its price, harvest date and storage temperature. Buyers order from it, and you see what is held for you.', 'দাম, ফসল তোলার তারিখ ও সংরক্ষণের তাপমাত্রা দিয়ে লট তুলুন। ক্রেতা সেখান থেকে অর্ডার দেন, আপনার কত টাকা জমা আছে তা দেখতে পান।') },
    { id: 'buyer', verb: tr('I buy', 'আমি কিনি'), say: tr('Order from named growers, follow the truck and its temperature, and keep every invoice in one place.', 'নাম জানা চাষির কাছ থেকে অর্ডার দিন, ট্রাক ও তার তাপমাত্রা দেখুন, সব ইনভয়েস এক জায়গায় রাখুন।') },
    { id: 'supplier', verb: tr('I drive', 'আমি চালাই'), say: tr('See your runs on the map, write down each stop and temperature, and close the order when it is handed over.', 'মানচিত্রে নিজের ট্রিপ দেখুন, প্রতিটি থামা ও তাপমাত্রা লিখুন, পণ্য বুঝিয়ে দিয়ে অর্ডার শেষ করুন।') }
  ];
  const now = roles.find((r) => r.id === role)!;

  const check = (x: typeof EMPTY): Errors => ({
    name: x.name.trim().length < 2 ? tr('Enter your full name.', 'আপনার পুরো নাম লিখুন।') : null,
    email: emailError(x.email, tr),
    phone: phoneError(x.phone, tr),
    business: needed(x.business, role === 'farmer' ? tr('Enter the name of your farm.', 'খামারের নাম লিখুন।') : tr('Enter the name of your business.', 'প্রতিষ্ঠানের নাম লিখুন।')),
    licence: licenceError(x.licence, tr),
    address: !x.address.trim() ? tr('Enter an address.', 'ঠিকানা লিখুন।') : districtOf(x.address) || /[ঀ-৿]/.test(x.address) ? null : tr('End with the district, for example “Sherpur, Bogura”.', 'শেষে জেলার নাম দিন, যেমন “Sherpur, Bogura”।'),
    password: x.password.length >= MIN_PASSWORD ? null : tr(`Use at least ${MIN_PASSWORD} characters.`, `কমপক্ষে ${formatNumber(MIN_PASSWORD, language)} অক্ষর দিন।`)
  });
  const field = (k: keyof typeof EMPTY) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) => {
      const x = { ...v, [k]: e.target.value };
      setV(x);
      if (errors[k]) setErrors({ ...errors, [k]: check(x)[k] });
    },
    onBlur: () => v[k] && setErrors((old) => ({ ...old, [k]: check(v)[k] }))
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = check(v);
    setErrors(found);
    setFailed('');
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    setBusy(true);
    try {
      const ok = await register({
        role,
        full_name: v.name.trim(),
        email: v.email.trim(),
        password: v.password,
        phone: bdPhone(v.phone),
        business_name: v.business.trim(),
        tax_or_nid_no: latinDigits(v.licence).trim(),
        address: v.address.trim()
      });
      if (!ok) setFailed(tr('The account was not opened. Check the details and try again.', 'অ্যাকাউন্ট খোলা যায়নি। তথ্যগুলো দেখে আবার চেষ্টা করুন।'));
    } catch (err: any) {
      if (err instanceof AuthError && err.code === 'email_taken') {
        setErrors((x) => ({ ...x, email: tr('This e-mail already has an account. Sign in instead.', 'এই ইমেইলে আগেই অ্যাকাউন্ট আছে। সাইন ইন করুন।') }));
        focusFirstError(form.current);
      } else setFailed(err?.message || tr('The account was not opened. Try again.', 'অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      setBusy(false);
    }
  };

  const keep = params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : '';
  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative min-h-72 overflow-hidden bg-night lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)]">
        <AnimatePresence initial={false}>
          <motion.img
            key={role}
            src={`/photos/${PHOTO[role].src}-1200.webp`}
            srcSet={`/photos/${PHOTO[role].src}-640.webp 640w, /photos/${PHOTO[role].src}-1200.webp 1200w`}
            sizes="(min-width: 1024px) 60vw, 100vw"
            alt=""
            initial={reduce ? false : { opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: [0.2, 0.7, 0.2, 1] }}
            className={`absolute inset-0 size-full object-cover ${PHOTO[role].at}`}
          />
        </AnimatePresence>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-4/5 bg-linear-to-t from-night via-night/70 to-transparent" />
        <p className="absolute inset-x-0 bottom-0 px-4 pb-6 text-lg leading-relaxed text-paper sm:px-8 lg:px-12 lg:pb-12 lg:text-xl" aria-live="polite">{now.say}</p>
      </aside>

      <section className="px-4 py-10 sm:px-8 lg:px-16 lg:py-14">
        <div className="mx-auto max-w-2xl">
          <h1 className="sr-only">{tr('Open an account', 'অ্যাকাউন্ট খুলুন')}</h1>
          <div role="radiogroup" aria-label={tr('What do you do?', 'আপনি কী করেন?')} className="flex flex-wrap gap-x-5 gap-y-1 sm:gap-x-12">
            {roles.map((r, i) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={role === r.id}
                tabIndex={role === r.id ? 0 : -1}
                onClick={() => setRole(r.id)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 2 : 0;
                  if (!step) return;
                  e.preventDefault();
                  setRole(roles[(i + step) % 3].id);
                  (e.currentTarget.parentElement!.children[(i + step) % 3] as HTMLElement).focus();
                }}
                className={`display min-h-14 border-b-2 ${language === 'bn' ? 'text-[clamp(1.35rem,5.6vw,2.6rem)]' : 'text-[clamp(1.6rem,6.6vw,3.5rem)]'} transition-colors ${role === r.id ? 'border-grain italic text-grain' : 'border-transparent text-ink-3 hover:text-ink'}`}
              >
                {r.verb}
              </button>
            ))}
          </div>

          <form ref={form} onSubmit={submit} noValidate className="mt-9 grid gap-x-6 gap-y-5 sm:grid-cols-2">
            {failed && <p role="alert" className="border-l-2 border-chili bg-chili-soft px-4 py-3 text-chili sm:col-span-2">{failed}</p>}
            <Field label={tr('Full name', 'পুরো নাম')} error={errors.name}>
              {(p) => <input {...p} {...field('name')} autoComplete="name" className="agri-input" />}
            </Field>
            <Field label={role === 'farmer' ? tr('Farm or cooperative', 'খামার বা সমবায়') : role === 'buyer' ? tr('Shop or company', 'দোকান বা প্রতিষ্ঠান') : tr('Fleet or company', 'পরিবহন প্রতিষ্ঠান')} error={errors.business}>
              {(p) => <input {...p} {...field('business')} autoComplete="organization" className="agri-input" />}
            </Field>
            <Field label={tr('E-mail', 'ইমেইল')} error={errors.email}>
              {(p) => <input {...p} {...field('email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className="agri-input" />}
            </Field>
            <Field label={tr('Mobile number', 'মোবাইল নম্বর')} error={errors.phone}>
              {(p) => <input {...p} {...field('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder={tr('01711-111111', '০১৭১১-১১১১১১')} className="agri-input" />}
            </Field>
            <Field className="sm:col-span-2" label={role === 'farmer' ? tr('Where the farm is', 'খামারের ঠিকানা') : role === 'buyer' ? tr('Where goods are delivered', 'পণ্য যেখানে পৌঁছাবে') : tr('Where your trucks start', 'ট্রাক যেখান থেকে ছাড়ে')} error={errors.address} hint={tr('End with the district, for example “Sherpur, Bogura”.', 'শেষে জেলার নাম দিন, যেমন “Sherpur, Bogura”।')}>
              {(p) => <input {...p} {...field('address')} autoComplete="street-address" className="agri-input" />}
            </Field>
            <Field className="sm:col-span-2" label={tr('NID or trade licence number', 'এনআইডি বা ট্রেড লাইসেন্স নম্বর')} error={errors.licence} hint={tr('We check who you are with it, and you need it if you ever reset your password.', 'এটি দিয়ে আপনার পরিচয় যাচাই হয়, আর পাসওয়ার্ড রিসেট করতে এটি লাগবে।')}>
              {(p) => <input {...p} {...field('licence')} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="agri-input" />}
            </Field>
            <Field className="sm:col-span-2" label={tr('Choose a password', 'পাসওয়ার্ড ঠিক করুন')} error={errors.password} hint={<PasswordStrength value={v.password} />}>
              {(p) => <PasswordInput {...p} {...field('password')} autoComplete="new-password" />}
            </Field>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-6 sm:col-span-2">
              <button type="submit" disabled={busy} className="agri-btn agri-btn-primary agri-btn-lg w-full sm:w-auto">{busy ? tr('Opening your account…', 'অ্যাকাউন্ট খোলা হচ্ছে…') : tr('Open my account', 'আমার অ্যাকাউন্ট খুলুন')}</button>
              <p className="text-ink-2">
                {tr('Already have one?', 'আগেই আছে?')}{' '}
                <Link to={`/login${keep}`} className="inline-flex min-h-11 items-center font-semibold text-leaf underline-offset-4 hover:underline">{tr('Sign in', 'সাইন ইন')}</Link>
              </p>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
