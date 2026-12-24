import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import CountryMap, { MapLabel, useScale } from '../../components/network/CountryMap';
import { at } from '../../components/network/geo';
import { bdPhone, emailError, focusFirstError, phoneError } from '../../components/portal/validate';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { submitInquiry, type Inquiry } from '../../lib/inquiries';
import { INITIAL_USERS, INITIAL_WAREHOUSES } from '../../mockData';
import { Field } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { toBanglaDigits } from '../../utils/formatters';

type Who = Inquiry['role'];
const EMPTY = { name: '', organization: '', email: '', phone: '', message: '' };
type Errors = Partial<Record<keyof typeof EMPTY, string | null>>;
const OFFICE = INITIAL_WAREHOUSES[0];
const DESK = INITIAL_USERS.find((u) => u.role === 'admin')!;

export default function ContactPage() {
  const { language, tr } = useLanguage();
  const { currentUser } = useAuth();
  const [params] = useSearchParams();
  const asked = params.get('role') as Who | null;
  const [who, setWho] = useState<Who>(asked && ['farmer', 'buyer', 'supplier', 'other'].includes(asked) ? asked : 'farmer');
  const [v, setV] = useState({ ...EMPTY, message: params.get('about') ? `${params.get('about')}: ` : '' });
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Inquiry | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLDivElement>(null);
  usePageTitle(tr('Contact', 'যোগাযোগ'));

  // Someone signed in should not have to type who they are.
  useEffect(() => {
    if (!currentUser) return;
    setV((x) => ({ ...x, name: x.name || currentUser.full_name || '', organization: x.organization || currentUser.business_name || '', email: x.email || currentUser.email || '', phone: x.phone || currentUser.phone || '' }));
    if (!asked && ['farmer', 'buyer', 'supplier'].includes(currentUser.role)) setWho(currentUser.role);
  }, [currentUser, asked]);

  useEffect(() => {
    if (sent) done.current?.focus();
  }, [sent]);

  const people: { id: Who; label: string; ask: string; hint: string }[] = [
    { id: 'farmer', label: tr('a grower', 'চাষি'), ask: tr('What do you grow, and how much is ready?', 'কী ফলান, আর কতটা তৈরি আছে?'), hint: tr('For example: 3 tonnes of tomatoes from Sherpur, Bogura, ready from the second week of January.', 'যেমন: শেরপুর, বগুড়া থেকে ৩ টন টমেটো, জানুয়ারির দ্বিতীয় সপ্তাহ থেকে।') },
    { id: 'buyer', label: tr('a buyer', 'ক্রেতা'), ask: tr('What do you need, and where should it go?', 'কী দরকার, আর কোথায় পাঠাতে হবে?'), hint: tr('For example: 500 kg of potatoes a week, delivered to Mirpur, Dhaka.', 'যেমন: সপ্তাহে ৫০০ কেজি আলু, মিরপুর, ঢাকায়।') },
    { id: 'supplier', label: tr('a carrier', 'পরিবহনকারী'), ask: tr('Which roads do you run, and with what trucks?', 'কোন পথে, কী ট্রাক চালান?'), hint: tr('For example: two 5-tonne refrigerated trucks, Rajshahi to Dhaka, three nights a week.', 'যেমন: দুটি ৫ টনের ফ্রিজার ট্রাক, রাজশাহী থেকে ঢাকা, সপ্তাহে তিন রাত।') },
    { id: 'other', label: tr('someone else', 'অন্য কেউ'), ask: tr('What would you like to tell us?', 'কী জানাতে চান?'), hint: tr('A question, a problem with an account, or a mistake you found.', 'প্রশ্ন, অ্যাকাউন্টের সমস্যা, বা কোনো ভুল চোখে পড়লে।') }
  ];
  const now = people.find((p) => p.id === who)!;

  const check = (x: typeof EMPTY): Errors => ({
    name: x.name.trim().length < 2 ? tr('Enter your name.', 'আপনার নাম লিখুন।') : null,
    email: emailError(x.email, tr),
    phone: x.phone.trim() ? phoneError(x.phone, tr) : null,
    message: x.message.trim().length < 10 ? tr('Write a sentence or two, so we can answer properly.', 'দু-এক বাক্য লিখুন, যাতে ঠিকমতো উত্তর দেওয়া যায়।') : null
  });
  const field = (k: keyof typeof EMPTY) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) => {
      const x = { ...v, [k]: e.target.value };
      setV(x);
      if (errors[k]) setErrors({ ...errors, [k]: check(x)[k] });
    }
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = check(v);
    setErrors(found);
    setFailed(false);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    setBusy(true);
    try {
      setSent(await submitInquiry({ name: v.name.trim(), organization: v.organization.trim(), email: v.email.trim(), phone: v.phone.trim() ? bdPhone(v.phone)! : '', role: who, message: v.message.trim() }));
      setV({ ...v, message: '' });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const phone = language === 'bn' ? toBanglaDigits(DESK.phone) : DESK.phone;
  return (
    <div>
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-12 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:px-8 lg:py-16">
        <section aria-live="polite">
          {sent ? (
            <div ref={done} tabIndex={-1} className="outline-none">
              <h1 className="display text-[clamp(2.6rem,6vw,4.6rem)]">{tr('Written down,', 'লিখে রাখা হলো,')} <em className="text-grain">{tr('and saved.', 'হারাবে না।')}</em></h1>
              <dl className="mt-8 border-y border-line">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-b border-line py-4">
                  <dt className="text-ink-2">{tr('Your reference', 'আপনার রেফারেন্স')}</dt>
                  <dd className="select-all font-mono text-2xl font-semibold">{sent.reference}</dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 py-4">
                  <dt className="text-ink-2">{tr('Reply goes to', 'উত্তর যাবে')}</dt>
                  <dd className="min-w-0 break-all">{sent.email}{sent.phone && `, ${language === 'bn' ? toBanglaDigits(sent.phone) : sent.phone}`}</dd>
                </div>
              </dl>
              <p className="mt-6 max-w-xl text-[1.05rem] leading-relaxed text-ink-2">
                {tr('Your message is in the admin console, marked new. Someone there opens it and answers you directly; no automatic e-mail is sent. Quote the reference if you write again.', 'আপনার বার্তা অ্যাডমিন কনসোলে “নতুন” হিসেবে আছে। সেখান থেকে কেউ দেখে সরাসরি উত্তর দেবেন; কোনো স্বয়ংক্রিয় ইমেইল যায় না। আবার লিখলে রেফারেন্সটি উল্লেখ করুন।')}
              </p>
              <div className="mt-7 flex flex-wrap gap-2">
                <Link to="/marketplace" className="agri-btn agri-btn-primary">{tr('Browse the market', 'বাজার দেখুন')}</Link>
                <button type="button" onClick={() => setSent(null)} className="agri-btn agri-btn-secondary">{tr('Write another message', 'আরেকটি বার্তা লিখুন')}</button>
              </div>
            </div>
          ) : (
            <form ref={form} onSubmit={submit} noValidate>
              <h1 className="display text-[clamp(2.6rem,6vw,4.6rem)]">{tr('Hello, I am', 'আমি একজন')} <em className="text-grain">{now.label}</em></h1>
              <div role="radiogroup" aria-label={tr('Who are you?', 'আপনি কে?')} className="mt-6 grid grid-cols-2 border-l border-t border-line sm:grid-cols-4">
                {people.map((p) => (
                  <label key={p.id} className={`flex min-h-12 cursor-pointer items-center justify-center whitespace-nowrap border-b border-r border-line px-4 font-semibold transition-colors focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-grain ${who === p.id ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-sunken'}`}>
                    <input type="radio" name="who" className="sr-only" checked={who === p.id} onChange={() => setWho(p.id)} />
                    {{ farmer: tr('Grower', 'চাষি'), buyer: tr('Buyer', 'ক্রেতা'), supplier: tr('Carrier', 'পরিবহন'), other: tr('Someone else', 'অন্য কেউ') }[p.id]}
                  </label>
                ))}
              </div>

              <div className="mt-8 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                {failed && <p role="alert" className="border-l-2 border-chili bg-chili-soft px-4 py-3 text-chili sm:col-span-2">{tr('Your message was not saved: this browser is blocking storage or is full. Copy it, free some space or leave private browsing, and press Send again.', 'বার্তাটি রাখা যায়নি: এই ব্রাউজার তথ্য রাখতে দিচ্ছে না বা জায়গা শেষ। লেখাটি কপি করুন, জায়গা খালি করুন বা প্রাইভেট মোড থেকে বেরিয়ে আবার পাঠান।')}</p>}
                <Field className="sm:col-span-2" label={<span className="display text-2xl font-normal">{now.ask}</span>} error={errors.message} hint={now.hint}>
                  {(p) => <textarea {...p} {...field('message')} rows={5} maxLength={2000} className="agri-input resize-y" />}
                </Field>
                <Field label={tr('Name', 'নাম')} error={errors.name}>{(p) => <input {...p} {...field('name')} autoComplete="name" className="agri-input" />}</Field>
                <Field label={tr('Farm or company (optional)', 'খামার বা প্রতিষ্ঠান (ঐচ্ছিক)')}>{(p) => <input {...p} {...field('organization')} autoComplete="organization" className="agri-input" />}</Field>
                <Field label={tr('E-mail', 'ইমেইল')} error={errors.email}>{(p) => <input {...p} {...field('email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className="agri-input" />}</Field>
                <Field label={tr('Mobile number (optional)', 'মোবাইল নম্বর (ঐচ্ছিক)')} error={errors.phone}>{(p) => <input {...p} {...field('phone')} type="tel" inputMode="tel" autoComplete="tel" className="agri-input" />}</Field>
              </div>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button type="submit" disabled={busy} className="agri-btn agri-btn-primary agri-btn-lg w-full sm:w-auto">{busy ? tr('Sending…', 'পাঠানো হচ্ছে…') : tr('Send message', 'বার্তা পাঠান')}</button>
                <p className="text-sm text-ink-3">{tr('You get a reference number at once.', 'সাথে সাথেই একটি রেফারেন্স নম্বর পাবেন।')}</p>
              </div>
            </form>
          )}
        </section>

        <aside className="lg:pt-4">
          <CountryMap className="h-64 border border-line bg-canvas" focus={[at('jamuna'), at('bhanga'), at('cumilla')]} label={tr('Our office is in Tejgaon, Dhaka', 'আমাদের অফিস তেজগাঁও, ঢাকায়')}>
            <OfficePin name={tr('Tejgaon, Dhaka', 'তেজগাঁও, ঢাকা')} />
          </CountryMap>
          <dl className="divide-y divide-line border-b border-line">
            <div className="py-4">
              <dt className="text-sm text-ink-3">{tr('Office', 'অফিস')}</dt>
              <dd className="mt-1 font-semibold">{tr(OFFICE.address, 'প্লট ৮বি, তেজগাঁও শিল্প এলাকা, ঢাকা')}</dd>
            </div>
            <div className="py-4">
              <dt className="text-sm text-ink-3">{tr('Phone', 'ফোন')}</dt>
              <dd className="mt-1"><a href={`tel:${DESK.phone.replace(/[^+\d]/g, '')}`} className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{phone}</a></dd>
            </div>
            <div className="py-4">
              <dt className="text-sm text-ink-3">{tr('Already have an order?', 'অর্ডার আগেই দিয়েছেন?')}</dt>
              <dd className="mt-1"><Link to="/track" className="inline-flex min-h-11 items-center font-semibold text-leaf underline-offset-4 hover:underline">{tr('Track it by its number', 'নম্বর দিয়ে ট্র্যাক করুন')}</Link></dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-ink-3">{tr('The office and phone number are part of the sample data.', 'অফিস ও ফোন নম্বর নমুনা তথ্যের অংশ।')}</p>
        </aside>
      </div>
    </div>
  );
}

function OfficePin({ name }: { name: string }) {
  const k = useScale(), [x, y] = at('dhaka');
  return (
    <g>
      <circle cx={x} cy={y} r={16 * k} fill="var(--color-mustard)" opacity="0.35" className="pulse-dot" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
      <rect x={x - 6 * k} y={y - 6 * k} width={12 * k} height={12 * k} fill="var(--color-mustard)" stroke="var(--ink)" strokeWidth={1.6 * k} />
      <MapLabel x={x} y={y} dx={14} dy={5} size={14}>{name}</MapLabel>
    </g>
  );
}
