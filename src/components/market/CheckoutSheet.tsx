/* The cart and checkout: lots, then delivery and payment, then what happens next. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, FileText, Trash2 } from 'lucide-react';
import type { OrderItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { AVAILABLE_COUPONS, DELIVERY_FEES, type CheckoutCartItem, type DeliveryZone, type OrderPricingBreakdown, type PaymentMethod } from '../../utils/pricing';
import { payText } from '../../lib/paymentDetails';
import { formatCurrency, formatNumber, formatQuantity, formatUnit } from '../../utils/formatters';
import { formatPaymentMethodLabel } from '../../utils/invoiceGenerator';
import { CropArt } from '../../ui/CropArt';
import { Dialog, Field, HoldButton } from '../../ui';
import { emailError, needed, phoneError } from '../portal/validate';
import FreeDelivery from './FreeDelivery';
import QtyStepper from './QtyStepper';
import Totals from './Totals';
import { farmOf, lotTitle } from './names';
import { districtName, districtOf } from './places';

export interface CheckoutInfo {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
}

export type CheckoutStep = 'cart' | 'details' | 'done';
/** Something about a line changed since it went in the cart. */
export type LineNote = { kind: 'gone' } | { kind: 'less'; available: number } | { kind: 'price'; was: number };

interface Props {
  open: boolean;
  onClose: () => void;
  step: CheckoutStep;
  setStep: (s: CheckoutStep) => void;
  items: CheckoutCartItem[];
  notes: Record<number, LineNote>;
  setQuantity: (id: number, q: number) => void;
  remove: (id: number) => void;
  clear: () => void;
  breakdown: OrderPricingBreakdown;
  coupon: string;
  applyCoupon: (code: string) => void;
  zone: DeliveryZone;
  setZone: (z: DeliveryZone) => void;
  payment: PaymentMethod;
  setPayment: (p: PaymentMethod) => void;
  info: CheckoutInfo;
  setInfo: (i: CheckoutInfo) => void;
  orderNote: string;
  setOrderNote: (s: string) => void;
  signedInEmail?: string;
  /** False for farmers and carriers, who cannot place orders. */
  mayOrder: boolean;
  submitting: boolean;
  error: string | null;
  placeOrder: () => Promise<void>;
  placed: OrderItem | null;
  openInvoice: (o: OrderItem) => void;
}

type Errors = Partial<Record<keyof CheckoutInfo | 'zone', string | null>>;

export default function CheckoutSheet(p: Props) {
  const { language, tr } = useLanguage();
  const { items, breakdown: b, info, zone, step } = p;
  const [touched, setTouched] = useState<Partial<Record<keyof Errors, boolean>>>({});
  const [holdKey, setHoldKey] = useState(0);
  const [code, setCode] = useState(p.coupon);
  const form = useRef<HTMLDivElement>(null);
  const gone = items.some((i) => p.notes[i.productId]?.kind === 'gone');

  useEffect(() => setCode(p.coupon), [p.coupon]);
  // A failed attempt gives the hold button back.
  useEffect(() => { if (!p.submitting) setHoldKey((k) => k + 1); }, [p.submitting, p.error]);

  const district = districtOf(info.deliveryAddress);
  const errors: Errors = {
    customerName: needed(info.customerName, tr('Enter the name for the invoice.', 'ইনভয়েসের জন্য নাম লিখুন।')),
    customerPhone: phoneError(info.customerPhone, tr),
    customerEmail: emailError(info.customerEmail, tr),
    deliveryAddress: info.deliveryAddress.trim().length >= 8 ? null : tr('Enter the road, area and district.', 'রাস্তা, এলাকা ও জেলা লিখুন।'),
    zone: zone === 'dhaka' && district && district !== 'Dhaka'
      ? tr(`Your address is in ${district}. Choose “Outside Dhaka”.`, `আপনার ঠিকানা ${districtName(district, 'bn')} জেলায়। “ঢাকার বাইরে” বেছে নিন।`)
      : null
  };
  const err = (k: keyof Errors) => (touched[k] ? errors[k] : null);
  const text = (k: keyof CheckoutInfo) => ({
    value: info[k],
    onChange: (e: { target: { value: string } }) => p.setInfo({ ...info, [k]: e.target.value }),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true, ...(k === 'deliveryAddress' ? { zone: true } : {}) }))
  });

  const submit = async () => {
    if (Object.values(errors).some(Boolean)) {
      setTouched({ customerName: true, customerPhone: true, customerEmail: true, deliveryAddress: true, zone: true });
      setHoldKey((k) => k + 1);
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus());
      return;
    }
    await p.placeOrder();
  };

  const title = step === 'done' ? tr('Order placed', 'অর্ডার হয়েছে') : step === 'details' ? tr('Delivery and payment', 'ডেলিভারি ও পেমেন্ট') : tr('Your cart', 'আপনার কার্ট');

  const footer =
    items.length > 0 && step !== 'done' && !p.mayOrder ? (
      <p role="note" className="rounded-xl bg-grain-soft px-4 py-3 text-grain">{tr('Farmer and carrier accounts cannot order. Sign out and use a buyer account.', 'কৃষক ও পরিবহনকারীর অ্যাকাউন্ট থেকে অর্ডার দেওয়া যায় না। সাইন আউট করে ক্রেতা অ্যাকাউন্ট নিন।')}</p>
    ) : step === 'cart' && items.length > 0 ? (
      <button type="button" disabled={gone} onClick={() => p.setStep('details')} className="agri-btn agri-btn-primary agri-btn-lg w-full justify-between">
        <span>{tr('Delivery and payment', 'ডেলিভারি ও পেমেন্ট')}</span>
        <span className="tabular-nums">{formatCurrency(b.grandTotal, language)}</span>
      </button>
    ) : step === 'details' && items.length > 0 ? (
      <div>
        {/* Light in both themes: the label has to read on the mustard that fills in behind it. */}
        <div data-theme="light">
          <HoldButton key={holdKey} onConfirm={submit} disabled={p.submitting} done={tr('Placing the order…', 'অর্ডার হচ্ছে…')} className="min-h-14 w-full bg-grain-soft text-base! text-ink [&>span:nth-child(2)]:block">
            <span className="flex items-center justify-between gap-4">
              <span>{tr('Hold to place the order', 'অর্ডার দিতে চেপে ধরে রাখুন')}</span>
              <span className="tabular-nums">{formatCurrency(b.grandTotal, language)}</span>
            </span>
          </HoldButton>
        </div>
        <p className="mt-2 text-sm text-ink-3">{tr('Nothing is charged now. The invoice says how to pay.', 'এখন কোনো টাকা কাটা হবে না। কীভাবে টাকা দেবেন তা ইনভয়েসে থাকবে।')}</p>
      </div>
    ) : undefined;

  return (
    <Dialog open={p.open} onClose={p.onClose} title={title} side footer={footer}>
      {step === 'done' && p.placed ? (
        <Done order={p.placed} close={p.onClose} openInvoice={p.openInvoice} signedInEmail={p.signedInEmail} />
      ) : items.length === 0 ? (
        <div className="grid h-full content-center justify-items-start">
          <div className="rounded-xl mb-6 aspect-[4/3] w-full max-w-xs overflow-hidden opacity-90"><CropArt title="Miniket rice" /></div>
          <p className="display text-2xl">{tr('Nothing in the cart yet', 'কার্টে এখনও কিছু নেই')}</p>
          <p className="mt-2 text-ink-2">{tr('Add a lot from the market and its price, delivery and VAT are worked out here.', 'বাজার থেকে লট যোগ করুন, দাম, ডেলিভারি ও ভ্যাটের হিসাব এখানেই দেখা যাবে।')}</p>
          <Link to="/marketplace" onClick={p.onClose} className="agri-btn agri-btn-primary mt-5">{tr('Go to the market', 'বাজারে যান')}</Link>
        </div>
      ) : step === 'cart' ? (
        <div className="-mt-2">
          <ul>
            <AnimatePresence initial={false}>
              {items.map((i) => {
                const note = p.notes[i.productId], name = lotTitle(i.title, language);
                return (
                  <motion.li key={i.productId} layout exit={{ opacity: 0, x: 40 }} transition={{ duration: 0.25 }} className="grid grid-cols-[4.5rem_1fr] gap-x-4 border-b border-line py-4">
                    <Link to={`/marketplace/${encodeURIComponent(i.batchNumber)}`} onClick={p.onClose} tabIndex={-1} aria-hidden="true" className="block size-[4.5rem] overflow-hidden rounded-xl"><CropArt title={i.title} category={i.category} /></Link>
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link to={`/marketplace/${encodeURIComponent(i.batchNumber)}`} onClick={p.onClose} className="font-semibold leading-snug hover:underline">{name}</Link>
                          <p className="text-sm text-ink-3">{farmOf(i.farmerName, language).farm || farmOf(i.farmerName, language).person}</p>
                        </div>
                        <button type="button" onClick={() => p.remove(i.productId)} aria-label={tr(`Remove ${name}`, `${name} সরান`)} className="rounded-xl -mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-ink-3 hover:bg-chili-soft hover:text-chili"><Trash2 className="size-4" strokeWidth={1.75} /></button>
                      </div>
                      {note?.kind !== 'gone' && (
                        <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                          <QtyStepper size="sm" value={i.quantity} max={i.maxAvailable} unit={i.unitType} name={name} onChange={(q) => p.setQuantity(i.productId, q)} className="w-48" />
                          <div className="ml-auto text-right">
                            <p className="font-semibold tabular-nums">{formatCurrency(b.items.find((l) => l.productId === i.productId)?.lineTotal ?? 0, language)}</p>
                            <p className="text-sm text-ink-3">{formatCurrency(i.unitPrice, language)} / {formatUnit(i.unitType, language)}</p>
                          </div>
                        </div>
                      )}
                      {note && (
                        <p role="alert" className={`mt-2 text-sm ${note.kind === 'price' ? 'text-grain' : 'text-chili'}`}>
                          {note.kind === 'gone'
                            ? tr('This lot has sold out. Remove it to go on.', 'এই লট বিক্রি হয়ে গেছে। এগোতে হলে সরিয়ে দিন।')
                            : note.kind === 'less'
                            ? tr(`Only ${formatQuantity(note.available, i.unitType, 'en')} left, so we lowered the quantity.`, `আর আছে ${formatQuantity(note.available, i.unitType, 'bn')}, তাই পরিমাণ কমানো হয়েছে।`)
                            : tr(`The farm changed the price. It was ${formatCurrency(note.was, 'en')}.`, `খামার দাম বদলেছে। আগে ছিল ${formatCurrency(note.was, 'bn')}।`)}
                        </p>
                      )}
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          <div className="flex justify-end"><button type="button" onClick={p.clear} className="min-h-11 text-sm font-semibold text-ink-3 underline-offset-4 hover:text-chili hover:underline">{tr('Empty the cart', 'কার্ট খালি করুন')}</button></div>

          <div className="mt-2"><FreeDelivery subtotal={b.subtotal} /></div>

          <form className="mt-6" onSubmit={(e) => { e.preventDefault(); p.applyCoupon(code); }}>
            <Field label={tr('Coupon', 'কুপন')} error={p.coupon && !b.couponApplied ? (language === 'bn' ? b.couponErrorBn : b.couponErrorEn) : null}>
              {(f) => (
                <div className="flex gap-2">
                  <input {...f} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" spellCheck={false} className="agri-input font-mono" />
                  {b.couponApplied && code === b.couponCode
                    ? <button type="button" onClick={() => p.applyCoupon('')} className="agri-btn agri-btn-secondary">{tr('Remove', 'সরান')}</button>
                    : <button type="submit" disabled={!code.trim()} className="agri-btn agri-btn-secondary">{tr('Apply', 'প্রয়োগ')}</button>}
                </div>
              )}
            </Field>
            <ul className="mt-2">
              {AVAILABLE_COUPONS.map((c) => {
                const on = b.couponApplied && b.couponCode === c.code;
                return (
                  <li key={c.code}>
                    <button type="button" aria-pressed={on} onClick={() => p.applyCoupon(on ? '' : c.code)} className="rounded-lg flex min-h-11 w-full items-center gap-3 text-left text-sm hover:bg-sunken">
                      <span className={`rounded-xl w-24 shrink-0 border px-2 py-1 text-center font-mono text-[13px] ${on ? 'border-leaf bg-leaf text-on-leaf' : 'border-dashed border-ink-3 text-ink'}`}>{c.code}</span>
                      <span className="text-ink-2">{language === 'bn' ? c.labelBn : c.labelEn}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </form>

          <div className="mt-6">
            <Totals b={b} />
            <p className="mt-2 text-sm text-ink-3">{zone === 'dhaka' ? tr('Delivery shown for Dhaka. You can change it in the next step.', 'ডেলিভারি ঢাকার জন্য দেখানো হয়েছে। পরের ধাপে বদলানো যাবে।') : tr('Delivery shown for outside Dhaka. You can change it in the next step.', 'ডেলিভারি ঢাকার বাইরের জন্য দেখানো হয়েছে। পরের ধাপে বদলানো যাবে।')}</p>
          </div>
        </div>
      ) : (
        <div ref={form} className="space-y-7">
          <button type="button" onClick={() => p.setStep('cart')} className="rounded-lg -ml-2 -mt-2 inline-flex min-h-11 items-center gap-2 px-2 text-sm font-semibold text-ink-2 hover:bg-sunken hover:text-ink"><ArrowLeft className="size-4" strokeWidth={1.75} />{tr(`Back to the cart (${items.length})`, `কার্টে ফিরুন (${formatNumber(items.length, 'bn')})`)}</button>
          {p.error && <p role="alert" className="rounded-lg bg-chili-soft px-4 py-3 text-chili">{p.error}</p>}

          <Choice
            legend={tr('Where to', 'কোথায় যাবে')}
            name="zone"
            value={zone}
            onChange={(z) => p.setZone(z as DeliveryZone)}
            error={err('zone')}
            options={(['dhaka', 'regional'] as const).map((z) => ({
              id: z,
              label: z === 'dhaka' ? tr('Inside Dhaka', 'ঢাকার ভেতরে') : tr('Outside Dhaka', 'ঢাকার বাইরে'),
              side: b.shipping === 0 ? tr('Free', 'ফ্রি') : formatCurrency(DELIVERY_FEES[z], language)
            }))}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('Name or business', 'নাম বা প্রতিষ্ঠান')} error={err('customerName')} className="sm:col-span-2">
              {(f) => <input {...f} {...text('customerName')} autoComplete="organization" className="agri-input" />}
            </Field>
            <Field label={tr('Mobile number', 'মোবাইল নম্বর')} error={err('customerPhone')}>
              {(f) => <input {...f} {...text('customerPhone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="01711-111111" className="agri-input" />}
            </Field>
            <Field label={tr('E-mail for the invoice', 'ইনভয়েসের ইমেইল')} error={err('customerEmail')}>
              {(f) => <input {...f} {...text('customerEmail')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} className="agri-input" />}
            </Field>
            <Field label={tr('Delivery address', 'ডেলিভারির ঠিকানা')} error={err('deliveryAddress')} className="sm:col-span-2">
              {(f) => <textarea {...f} {...text('deliveryAddress')} rows={2} autoComplete="street-address" placeholder={tr('House, road, area, district', 'বাসা, রাস্তা, এলাকা, জেলা')} className="agri-input resize-y" />}
            </Field>
            <Field label={tr('Note for the driver (optional)', 'চালকের জন্য নোট (ঐচ্ছিক)')} className="sm:col-span-2">
              {(f) => <input {...f} value={p.orderNote} onChange={(e) => p.setOrderNote(e.target.value)} maxLength={240} placeholder={tr('Loading bay, opening hours', 'মাল নামানোর জায়গা, খোলার সময়')} className="agri-input" />}
            </Field>
          </div>

          <Choice
            legend={tr('How you will pay', 'যেভাবে টাকা দেবেন')}
            name="payment"
            value={p.payment}
            onChange={(v) => p.setPayment(v as PaymentMethod)}
            options={[
              { id: 'bkash_nagad', label: tr('bKash or Nagad', 'বিকাশ বা নগদ'), note: tr('Pay from your phone, quoting the invoice number.', 'ফোন থেকে টাকা দিন, ইনভয়েস নম্বর উল্লেখ করুন।') },
              { id: 'bank_escrow', label: tr('Bank transfer', 'ব্যাংক ট্রান্সফার'), note: tr('Held until the goods are delivered.', 'পণ্য পৌঁছানো পর্যন্ত টাকা জমা থাকে।') },
              { id: 'cod', label: tr('Cash on delivery', 'ক্যাশ অন ডেলিভারি'), note: tr('Pay the driver when the goods arrive.', 'পণ্য পৌঁছালে চালককে টাকা দিন।') }
            ]}
          />
          <Totals b={b} />
        </div>
      )}
    </Dialog>
  );
}

function Choice({ legend, name, value, onChange, options, error }: { legend: string; name: string; value: string; onChange: (v: string) => void; options: { id: string; label: string; note?: string; side?: string }[]; error?: string | null }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="border-y border-line">
        {options.map((o, i) => (
          <label key={o.id} className={`rounded-lg flex min-h-12 cursor-pointer items-start gap-3 px-2 py-3 transition-colors hover:bg-sunken has-checked:bg-leaf-soft has-focus-visible:outline-2 has-focus-visible:outline-leaf ${i ? 'border-t border-line' : ''}`}>
            <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} {...(error && !i ? { 'data-invalid': true, 'aria-describedby': `${name}-e` } : {})} className="mt-0.5 size-[18px] shrink-0 accent-leaf outline-none" />
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{o.label}</span>
              {o.note && <span className="block text-sm text-ink-2">{o.note}</span>}
            </span>
            {o.side && <span className="text-sm tabular-nums text-ink-2">{o.side}</span>}
          </label>
        ))}
      </div>
      {error && <p id={`${name}-e`} role="alert" className="mt-1 text-sm text-chili">{error}</p>}
    </fieldset>
  );
}

function Done({ order, close, openInvoice, signedInEmail }: { order: OrderItem; close: () => void; openInvoice: (o: OrderItem) => void; signedInEmail?: string }) {
  const { language, tr } = useLanguage();
  const [copied, setCopied] = useState(false);
  const total = formatCurrency(order.totalAmount, language);
  const pay = payText(order.paymentMethod, total, order.invoiceNumber ?? order.orderNumber, language);
  const steps: [string, string][] = [
    [tr('Payment', 'পেমেন্ট'), pay],
    [tr('Loading', 'লোডিং'), tr('The farm grades and loads the lot, and a truck is assigned.', 'খামার লট বাছাই করে তোলে এবং একটি ট্রাক ঠিক করা হয়।')],
    [tr('On the road', 'পথে'), tr('Follow the truck’s stops and temperature with your order number.', 'অর্ডার নম্বর দিয়ে ট্রাকের অবস্থান ও তাপমাত্রা দেখুন।')]
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // No clipboard access: the number is selectable text.
    }
  };
  return (
    <div>
      <div className="-mx-5 -mt-5 bg-canvas px-5 pb-6 pt-7 text-ink">
        <motion.svg viewBox="0 0 48 48" className="size-12 text-leaf" aria-hidden="true">
          <motion.path d="M5 26 L18 39 L43 9" fill="none" stroke="currentColor" strokeWidth={3} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, delay: 0.1, ease: [0.6, 0, 0.2, 1] }} />
        </motion.svg>
        <p className="mt-4 text-ink-2">{tr('Your order number', 'আপনার অর্ডার নম্বর')}</p>
        <button type="button" onClick={copy} className="group mt-0.5 min-h-11 text-left">
          <span className="font-mono text-2xl font-semibold tabular-nums">{order.orderNumber}</span>
          <span className="ml-3 text-sm text-leaf">{copied ? tr('Copied', 'কপি হয়েছে') : tr('Copy', 'কপি')}</span>
        </button>
        <p className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3"><span className="text-ink-2">{formatPaymentMethodLabel(order.paymentMethod, language)}</span><span className="display text-2xl">{total}</span></p>
      </div>

      <ol className="relative mt-6 border-l border-line">
        {steps.map(([t, d], i) => (
          <motion.li key={t} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.12, duration: 0.45 }} className="relative pb-5 pl-5">
            <span aria-hidden className={`absolute -left-[5px] top-1.5 size-[9px] rounded-full ${i ? 'border border-ink-3 bg-surface' : 'bg-bright'}`} />
            <p className="font-semibold">{t}</p>
            <p className="text-ink-2">{d}</p>
          </motion.li>
        ))}
      </ol>

      <ul className="border-t border-line">
        {order.items?.map((i) => (
          <li key={i.batchNumber} className="flex justify-between gap-4 border-b border-line py-2.5"><span>{lotTitle(i.title, language)}</span><span className="shrink-0 tabular-nums text-ink-2">{formatQuantity(i.quantity, i.unitType, language)}</span></li>
        ))}
      </ul>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <button type="button" data-autofocus onClick={() => openInvoice(order)} className="agri-btn agri-btn-primary"><FileText className="size-4" strokeWidth={1.75} />{tr('Open the invoice', 'ইনভয়েস খুলুন')}</button>
        <Link to={`/track/${encodeURIComponent(order.orderNumber)}`} onClick={close} className="agri-btn agri-btn-secondary">{tr('Track this order', 'অর্ডার ট্র্যাক করুন')}</Link>
      </div>
      <p className="mt-5 text-sm text-ink-2">
        {signedInEmail ? (
          <>{tr('It is saved in', 'এটি সংরক্ষিত আছে')} <Link to="/portal" onClick={close} className="font-semibold text-leaf underline underline-offset-4">{tr('your workspace', 'আপনার ওয়ার্কস্পেসে')}</Link>{tr('.', '।')}</>
        ) : (
          <>{tr('Keep the invoice.', 'ইনভয়েসটি রেখে দিন।')} <Link to="/register" onClick={close} className="font-semibold text-leaf underline underline-offset-4">{tr('Create an account', 'অ্যাকাউন্ট খুলুন')}</Link> {tr(`with ${order.buyerEmail} to see this order whenever you sign in.`, `${order.buyerEmail} দিয়ে, তাহলে সাইন ইন করলেই অর্ডারটি দেখতে পাবেন।`)}</>
        )}
      </p>
    </div>
  );
}

