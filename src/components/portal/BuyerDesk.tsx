/* The buyer's workspace: the truck on its way, every order they placed, and where deliveries go. */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineOrder, OfflineShipment } from '../../lib/offlineDb';
import { isWarm } from '../../lib/orderFlow';
import { Dialog, EmptyState, Field } from '../../ui';
import CropArt from '../../ui/CropArt';
import { formatCurrency, formatDate, formatNumber, formatQuantity } from '../../utils/formatters';
import { buildInvoiceFromOrder, formatPaymentMethodLabel, formatPaymentStatusLabel } from '../../utils/invoiceGenerator';
import { lotTitle } from '../market/names';
import { isOwnOrder } from '../market/orderAccess';
import RouteMap, { usePlayedProgress } from '../network/RouteMap';
import { etaText, progressOf, routeOf, RUN_STATUS, goodsName, type Run as Trip } from '../network/run';
import { useTemp } from '../network/TempTrace';
import { Desk, moneyBack, useActions, type Run } from './kit';
import ProfilePanel from './ProfilePanel';
import type { Records } from './records';
import StageLine from './StageLine';
import { bdPhone, emailError, focusFirstError, needed, phoneError } from './validate';

const linesOf = (o: OfflineOrder) => (o.items?.length ? o.items : [{ productId: undefined, title: o.productTitle, batchNumber: o.batchNumber, quantity: o.quantity, unitType: o.unitType, unitPrice: o.unitPrice ?? 0, lineTotal: 0 }]);

export default function BuyerDesk({ user, records }: { user: any; records: Records }) {
  const { language, tr } = useLanguage();
  const { openInvoice, addToCart, openCartDrawer } = useCart();
  const { saveOrderStatusOfflineFirst } = useOfflineSync();
  const { busy, run, note } = useActions();
  const [cancelling, setCancelling] = useState<OfflineOrder | null>(null);

  const orders = records.orders.filter((o) => isOwnOrder(user, o));
  const truckOf = (o: OfflineOrder) => records.shipments.find((s) => s.orderNumber === o.orderNumber);
  const open = orders.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus)), past = orders.filter((o) => ['delivered', 'cancelled'].includes(o.orderStatus));
  const moving = open.flatMap((o) => { const t = truckOf(o); return t && t.status !== 'assigned' && t.status !== 'delivered' ? [t] : []; });

  const pdf = (o: OfflineOrder) => run(`pdf-${o.id}`, async () => {
    const { downloadInvoicePdf } = await import('../../utils/pdfExport');
    await downloadInvoicePdf(buildInvoiceFromOrder(o), language);
  }, tr('The invoice is downloaded.', 'ইনভয়েস ডাউনলোড হয়েছে।'));

  const again = (o: OfflineOrder) => {
    const missing: string[] = [], short: string[] = [];
    let added = 0;
    for (const line of linesOf(o)) {
      const lot = records.lots.find((l) => (line.productId ? l.id === line.productId : l.batchNumber === line.batchNumber));
      if (!lot || lot.status === 'archived' || lot.quantityAvailable <= 0) { missing.push(lotTitle(line.title, language)); continue; }
      if (lot.quantityAvailable < line.quantity) short.push(lotTitle(line.title, language));
      addToCart(lot, Math.min(line.quantity, lot.quantityAvailable));
      added += 1;
    }
    if (added) openCartDrawer();
    if (missing.length || !added) void run('again', async () => { throw new Error(tr(`${missing.join(', ')}: no longer on sale.`, `${missing.join(', ')}: আর বিক্রিতে নেই।`)); }, '');
    else if (short.length) void run('again', async () => undefined, tr(`Less than last time is left of ${short.join(', ')}; the cart has all of it.`, `${short.join(', ')} আগের চেয়ে কম আছে; যতটা আছে কার্টে দেওয়া হয়েছে।`));
  };

  const card = (o: OfflineOrder) => {
    const truck = truckOf(o), lines = linesOf(o), first = lines[0];
    return (
      <li key={o.id} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-5 border-b border-line py-7 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-x-6 lg:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="aspect-square overflow-hidden"><CropArt title={first.title} /></div>
        <div className="min-w-0">
          <p className="flex flex-wrap gap-x-3 text-sm text-ink-3"><span className="font-mono">{o.orderNumber}</span><span>{formatDate(o.createdAt, language)}</span></p>
          <h3 className="display mt-1 text-2xl leading-tight">{lines.length > 1 ? tr(`${lotTitle(first.title, 'en')} and ${lines.length - 1} more`, `${lotTitle(first.title, 'bn')} ও আরও ${formatNumber(lines.length - 1, 'bn')}টি`) : lotTitle(first.title, language)}</h3>
          <p className="mt-1 text-ink-2">{lines.map((l) => formatQuantity(l.quantity, l.unitType, language)).join(' + ')}, <span className="font-semibold text-ink">{formatCurrency(o.totalAmount, language)}</span></p>
          <p className="text-sm text-ink-3">{formatPaymentMethodLabel(o.paymentMethod, language)}, {formatPaymentStatusLabel(o.paymentStatus, language)}</p>
        </div>
        <div className="col-span-2 lg:col-span-1">
          <StageLine status={o.orderStatus} late={truck?.status === 'delayed'} />
          <p className="mt-3 text-ink-2">{o.orderStatus === 'placed' ? tr('Waiting for the grower to confirm.', 'চাষির নিশ্চিত করার অপেক্ষায়।') : o.orderStatus === 'confirmed' ? tr('The grower is packing it.', 'চাষি প্যাক করছেন।') : o.orderStatus === 'processing' ? (truck ? tr('A truck is booked.', 'ট্রাক ঠিক হয়েছে।') : tr('Packed, waiting for a truck.', 'প্যাক করা, ট্রাকের অপেক্ষায়।')) : o.orderStatus === 'shipped' && truck ? `${tr(...RUN_STATUS[truck.status])}, ${etaText(truck, language)}` : ''}</p>
          <div className="mt-3 flex flex-wrap gap-x-1 gap-y-1">
            {truck && <Link to={`/track/${truck.trackingCode}`} className="agri-btn agri-btn-secondary">{tr('Track', 'ট্র্যাক করুন')}</Link>}
            <button type="button" onClick={() => openInvoice(o)} className="agri-btn agri-btn-secondary">{tr('Invoice', 'ইনভয়েস')}</button>
            <button type="button" disabled={busy !== null} onClick={() => pdf(o)} className="agri-btn agri-btn-ghost">{busy === `pdf-${o.id}` ? tr('Preparing…', 'তৈরি হচ্ছে…') : tr('Download PDF', 'পিডিএফ নামান')}</button>
            <button type="button" onClick={() => again(o)} className="agri-btn agri-btn-ghost">{tr('Order again', 'আবার অর্ডার')}</button>
            {o.orderStatus === 'placed' && <button type="button" onClick={() => setCancelling(o)} className="agri-btn agri-btn-ghost text-chili!">{tr('Cancel', 'বাতিল')}</button>}
          </div>
        </div>
      </li>
    );
  };

  const panel = orders.length === 0 ? (
    <EmptyState title={tr('No orders yet', 'এখনও কোনো অর্ডার নেই')} action={<Link to="/marketplace" className="agri-btn agri-btn-primary">{tr('Open the market', 'বাজার খুলুন')}</Link>}>{tr('When you order, you can follow it from the farm to your door here.', 'অর্ডার দিলে খামার থেকে আপনার দরজা পর্যন্ত এখানে দেখতে পাবেন।')}</EmptyState>
  ) : (
    <div className="space-y-12">
      {moving.length > 0 && <OnTheRoad trips={moving} />}
      {open.length > 0 && <section aria-labelledby="open-h"><h2 id="open-h" className="display text-3xl">{tr('Under way', 'চলছে')}</h2><ul className="mt-4 border-t border-line">{open.map(card)}</ul></section>}
      {past.length > 0 && <section aria-labelledby="past-h"><h2 id="past-h" className="display text-3xl">{tr('Finished', 'শেষ হয়েছে')}</h2><ul className="mt-4 border-t border-line">{past.map(card)}</ul></section>}
    </div>
  );

  const n = moving.length;
  return (
    <>
      <Desk
        user={user}
        run={run}
        busy={busy}
        title={n ? <>{tr(n === 1 ? 'One truck is' : `${n} trucks are`, `${formatNumber(n, 'bn')}টি ট্রাক`)} <em className="text-grain">{tr('on its way'.replace('its', n === 1 ? 'its' : 'their'), 'আসছে')}</em></> : open.length ? <>{tr(`${open.length} ${open.length === 1 ? 'order' : 'orders'}`, `${formatNumber(open.length, 'bn')}টি অর্ডার`)} <em className="text-grain">{tr('being prepared', 'তৈরি হচ্ছে')}</em></> : <>{tr('What do you need', 'এবার কী')} <em className="text-grain">{tr('next?', 'লাগবে?')}</em></>}
        tabs={[
          { id: 'orders', label: tr('Orders', 'অর্ডার'), count: open.length, panel },
          { id: 'delivery', label: tr('Delivery details', 'ডেলিভারির ঠিকানা'), panel: <Delivery run={run} /> },
          { id: 'profile', label: tr('Profile', 'প্রোফাইল'), panel: <ProfilePanel run={run} busy={busy} /> }
        ]}
      />
      <Dialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title={tr('Cancel this order?', 'অর্ডারটি বাতিল করবেন?')}
        footer={<div className="flex flex-wrap gap-2"><button type="button" disabled={busy !== null} onClick={async () => { await run('cancel', () => saveOrderStatusOfflineFirst(cancelling!, 'cancelled'), tr('Order cancelled.', 'অর্ডার বাতিল হয়েছে।')); setCancelling(null); }} className="agri-btn agri-btn-danger">{tr('Cancel the order', 'অর্ডার বাতিল করুন')}</button><button type="button" onClick={() => setCancelling(null)} className="agri-btn agri-btn-secondary">{tr('Keep it', 'থাক')}</button></div>}
      >
        {cancelling && <p className="leading-relaxed text-ink-2">{tr(`${cancelling.orderNumber}, ${formatCurrency(cancelling.totalAmount, 'en')}. The grower has not confirmed it yet, so you can still cancel. The goods go back on sale.`, `${cancelling.orderNumber}, ${formatCurrency(cancelling.totalAmount, 'bn')}। চাষি এখনও নিশ্চিত করেননি, তাই বাতিল করা যাবে। পণ্য আবার বিক্রিতে যাবে।`)} {moneyBack(cancelling.paymentStatus, tr)}</p>}
      </Dialog>
      {note}
    </>
  );
}

function OnTheRoad({ trips }: { trips: OfflineShipment[] }) {
  const { language, tr } = useLanguage();
  const temp = useTemp();
  const [code, setCode] = useState(trips[0].trackingCode);
  const [now, setNow] = useState(() => new Date());
  const trip = (trips.find((t) => t.trackingCode === code) ?? trips[0]) as Trip;
  const route = useMemo(() => routeOf(trip), [trip.originHub, trip.destinationHub]);
  const stage = useRef<HTMLDivElement>(null);
  const t = usePlayedProgress(progressOf(trip, route, now), stage);
  const warm = isWarm(trip);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section data-theme="dark" className="grid border border-line bg-canvas text-ink lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" aria-label={tr('On the road now', 'এখন পথে')}>
      <div ref={stage}><RouteMap run={trip} route={route} t={t} className="h-72 lg:h-[24rem]" /></div>
      <div className="flex flex-col justify-between border-t border-line p-5 sm:p-7 lg:border-l lg:border-t-0">
        <div>
          {trips.length > 1 && <div className="mb-4 flex flex-wrap gap-2">{trips.map((q) => <button key={q.trackingCode} type="button" aria-pressed={q === trip} onClick={() => setCode(q.trackingCode)} className={`min-h-11 border px-3 font-mono text-sm ${q === trip ? 'border-mustard text-mustard' : 'border-line text-ink-2'}`}>{q.trackingCode.slice(-4)}</button>)}</div>}
          <p className="display text-3xl">{goodsName(trip.product, language)}</p>
          <p className={`mt-1 ${warm || trip.status === 'delayed' ? 'text-chili' : 'text-ink-2'}`}>{tr(...RUN_STATUS[trip.status])}{warm && `, ${tr('warmer than it should be', 'যতটা থাকার কথা তার চেয়ে গরম')}`}</p>
        </div>
        <dl className="mt-6 grid grid-cols-2 border-y border-line">
          <div className="py-3"><dt className="text-sm text-ink-3">{tr('Due', 'পৌঁছানোর কথা')}</dt><dd className="display mt-1 text-2xl">{etaText(trip, language)}</dd></div>
          <div className="border-l border-line py-3 pl-5"><dt className="text-sm text-ink-3">{tr('Inside', 'ভেতরে')}</dt><dd className={`display mt-1 text-2xl ${warm ? 'text-chili' : ''}`}>{temp(trip.currentTempCelsius)}</dd></div>
        </dl>
        <Link to={`/track/${trip.trackingCode}`} className="agri-btn agri-btn-accent mt-6 self-start">{tr('Follow this truck', 'ট্রাকটি দেখুন')}</Link>
      </div>
    </section>
  );
}

/** The name and address checkout fills in. */
function Delivery({ run }: { run: Run }) {
  const { tr } = useLanguage();
  const { checkoutInfo, saveCheckoutInfo } = useCart();
  const [v, setV] = useState(checkoutInfo);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof v, string | null>>>({});
  const form = useRef<HTMLFormElement>(null);
  const keys = ['customerName', 'customerPhone', 'customerEmail', 'deliveryAddress'] as const;
  const dirty = keys.some((k) => v[k] !== checkoutInfo[k]);
  const labels = { customerName: tr('Deliver to', 'কার কাছে'), customerPhone: tr('Mobile number at the door', 'ডেলিভারির সময় ফোন নম্বর'), customerEmail: tr('Invoice e-mail', 'ইনভয়েসের ইমেইল'), deliveryAddress: tr('Address, with the district', 'ঠিকানা, জেলাসহ') };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: typeof errors = { customerName: needed(v.customerName, tr('Enter a name.', 'নাম লিখুন।')), customerPhone: phoneError(v.customerPhone, tr), customerEmail: emailError(v.customerEmail, tr), deliveryAddress: needed(v.deliveryAddress, tr('Enter the address.', 'ঠিকানা লিখুন।')) };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return focusFirstError(form.current);
    const next = { ...v, customerPhone: bdPhone(v.customerPhone)! };
    if (await run('delivery', async () => saveCheckoutInfo(next), tr('Saved. Your next checkout starts with these.', 'রাখা হয়েছে। পরের অর্ডারে এগুলোই আসবে।'))) setV(next);
  };
  return (
    <form ref={form} onSubmit={submit} noValidate className="max-w-2xl">
      <h2 className="display text-3xl">{tr('Where your orders go', 'আপনার অর্ডার যেখানে যায়')}</h2>
      <p className="mt-2 text-ink-2">{tr('Checkout fills these in for you. You can still change them for a single order.', 'অর্ডারের সময় এগুলো নিজে থেকেই বসে। একটি অর্ডারের জন্য আলাদা ঠিকানাও দিতে পারবেন।')}</p>
      <div className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {keys.map((k) => (
          <Field key={k} label={labels[k]} error={errors[k]} className={k === 'customerPhone' ? '' : 'sm:col-span-2'}>
            {(p) => {
              const set = (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setErrors({ ...errors, [k]: null }); };
              return k === 'deliveryAddress' ? <textarea {...p} rows={3} value={v[k]} onChange={set} autoComplete="street-address" className="agri-input resize-y" /> : <input {...p} value={v[k]} onChange={set} type={k === 'customerPhone' ? 'tel' : k === 'customerEmail' ? 'email' : 'text'} autoComplete={k === 'customerPhone' ? 'tel' : k === 'customerEmail' ? 'email' : 'organization'} className="agri-input" />;
            }}
          </Field>
        ))}
      </div>
      <button type="submit" disabled={!dirty} className="agri-btn agri-btn-primary mt-6">{tr('Save delivery details', 'ডেলিভারির তথ্য রাখুন')}</button>
    </form>
  );
}
