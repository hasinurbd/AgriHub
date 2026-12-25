/* The grower's workspace: what needs doing, their lots, the orders for them and the money.
   A grower sees amounts for their own lots only, never the total of a buyer's order. */
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useConsoleSettings } from '../../lib/consoleSettings';
import { onServer, type OfflineOrder, type OfflineProduct, type OfflineShipment } from '../../lib/offlineDb';
import { canMoveOrder, stockStatus } from '../../lib/orderFlow';
import type { OrderItem } from '../../mockData';
import { Chip, Dialog, EmptyState } from '../../ui';
import CropArt from '../../ui/CropArt';
import { daysSince, formatCurrency, formatDate, formatNumber, formatQuantity, formatTemp, formatUnit } from '../../utils/formatters';
import { formatPaymentMethodLabel } from '../../utils/invoiceGenerator';
import { lotTitle, placeText } from '../market/names';
import { etaText, RUN_STATUS } from '../network/run';
import BookTruck from './BookTruck';
import { blockedOn, Desk, moneyBack, Tasks, useActions, type Task } from './kit';
import LotForm, { lotPayload } from './LotForm';
import { num } from './validate';
import ProfilePanel from './ProfilePanel';
import type { Records } from './records';
import { personText } from './roles';
import StageLine from './StageLine';
import { useUnsent } from './Unsent';

interface Mine { order: OfflineOrder; lines: { title: string; batch: string; quantity: number; unit: string; total: number }[]; amount: number; shared: boolean; truck?: OfflineShipment }

/** The part of each order that is for this grower's lots. */
function ordersFor(lots: OfflineProduct[], { orders, shipments }: Records): Mine[] {
  const ids = new Set(lots.map((l) => l.id)), batches = new Set(lots.map((l) => l.batchNumber));
  return orders.flatMap((order) => {
    const all = order.items?.length ? order.items : [{ productId: undefined, title: order.productTitle, batchNumber: order.batchNumber, quantity: order.quantity, unitType: order.unitType, lineTotal: (order.unitPrice ?? 0) * order.quantity }];
    const own = all.filter((i) => (i.productId ? ids.has(i.productId) : batches.has(i.batchNumber)));
    if (!own.length) return [];
    const lines = own.map((i) => ({ title: i.title, batch: i.batchNumber, quantity: i.quantity, unit: i.unitType, total: i.lineTotal }));
    return [{ order, lines, amount: lines.reduce((a, l) => a + l.total, 0), shared: own.length < all.length, truck: shipments.find((s) => s.orderNumber === order.orderNumber) }];
  });
}

export default function FarmerDesk({ user, records }: { user: any; records: Records }) {
  const { language, tr } = useLanguage();
  const { saveProductOfflineFirst, saveOrderStatusOfflineFirst } = useOfflineSync();
  const { lowStock } = useConsoleSettings();
  const { busy, run, note } = useActions();
  const [form, setForm] = useState<OfflineProduct | 'new' | null>(null);
  const [booking, setBooking] = useState<Mine | null>(null);
  const [refusing, setRefusing] = useState<Mine | null>(null);

  const lots = records.lots.filter((l) => Number(l.farmer_id) === Number(user.id));
  const live = lots.filter((l) => l.status !== 'archived');
  const orders = ordersFor(lots, records);
  const open = orders.filter((o) => !['delivered', 'cancelled'].includes(o.order.orderStatus));
  const money = (n: number) => formatCurrency(Math.round(n), language);
  const sum = (list: Mine[]) => list.reduce((a, o) => a + o.amount, 0);
  const goods = (o: Mine) => o.lines.map((l) => `${formatQuantity(l.quantity, l.unit, language)} ${lotTitle(l.title, language)}`).join(', ');

  const move = (o: Mine, to: OrderItem['orderStatus'], done: string) => run(`${o.order.id}`, () => saveOrderStatusOfflineFirst(o.order, to), done);
  const saveLot = (lot: OfflineProduct, change: Partial<OfflineProduct>, done: string) => {
    const next = { ...lot, ...change };
    next.status = change.status ?? stockStatus(next.quantityAvailable, lot.status, lowStock);
    return run(`lot-${lot.id}`, () => saveProductOfflineFirst(next, 'update', lotPayload(next)), done);
  };

  const blocked = blockedOn(user);
  const step = (o: Mine) => {
    const wait = busy !== null || blocked;
    if (o.order.orderStatus === 'placed') {
      return (
        <>
          <button type="button" disabled={wait} onClick={() => move(o, 'confirmed', tr(`${o.order.orderNumber} confirmed.`, `${o.order.orderNumber} নিশ্চিত হয়েছে।`))} className="agri-btn agri-btn-primary">{tr('Confirm', 'নিশ্চিত করুন')}</button>
          <button type="button" disabled={wait} onClick={() => setRefusing(o)} className="agri-btn agri-btn-ghost">{tr('Cannot supply', 'দিতে পারব না')}</button>
        </>
      );
    }
    if (o.order.orderStatus === 'confirmed') return <button type="button" disabled={wait} onClick={() => move(o, 'processing', tr('Marked as packed. Book a truck next.', 'প্যাক করা হিসেবে রাখা হয়েছে। এবার ট্রাক বুক করুন।'))} className="agri-btn agri-btn-primary">{tr('Mark as packed', 'প্যাক হয়েছে')}</button>;
    if (o.order.orderStatus === 'processing' && !o.truck) return <button type="button" disabled={wait} onClick={() => setBooking(o)} className="agri-btn agri-btn-primary">{tr('Book a truck', 'ট্রাক বুক করুন')}</button>;
    return o.truck ? <Link to={`/track/${o.truck.trackingCode}`} className="agri-btn agri-btn-secondary">{tr('See the truck', 'ট্রাক দেখুন')}</Link> : null;
  };

  const tasks: Task[] = [], waiting: Task[] = [];
  const RANK = ['placed', 'confirmed', 'processing', 'shipped'];
  for (const o of [...open].sort((a, b) => RANK.indexOf(a.order.orderStatus) - RANK.indexOf(b.order.orderStatus) || a.order.createdAt.localeCompare(b.order.createdAt))) {
    const { order, truck } = o, who = personText(order.buyerName, language), key = `o-${order.id}`;
    if (order.orderStatus === 'placed') tasks.push({ key, tone: 'grain', ask: tr(`Confirm ${goods(o)} for ${who}`, `${who}-এর জন্য ${goods(o)} নিশ্চিত করুন`), detail: tr(`Ordered ${formatDate(order.createdAt, 'en')}, ${money(o.amount)} to you`, `${formatDate(order.createdAt, 'bn')} তারিখের অর্ডার, আপনার ${money(o.amount)}`), action: step(o) });
    else if (order.orderStatus === 'confirmed') tasks.push({ key, tone: 'grain', ask: tr(`Pack ${goods(o)}`, `${goods(o)} প্যাক করুন`), detail: tr(`For ${who}, ${order.orderNumber}`, `${who}, ${order.orderNumber}`), action: step(o) });
    else if (order.orderStatus === 'processing' && !truck) tasks.push({ key, tone: 'grain', ask: tr(`Book a truck for ${goods(o)}`, `${goods(o)} পাঠাতে ট্রাক বুক করুন`), detail: tr(`Packed and waiting, ${order.orderNumber}`, `প্যাক করা আছে, ${order.orderNumber}`), action: step(o) });
    else waiting.push({ key, tone: 'leaf', ask: goods(o), detail: truck ? `${tr(...RUN_STATUS[truck.status])}, ${etaText(truck, language)}` : tr('On its way to the buyer', 'ক্রেতার কাছে যাচ্ছে'), action: step(o) });
  }
  for (const l of live) {
    const name = lotTitle(l.title, language), left = l.expiryDate ? -(daysSince(l.expiryDate) ?? -99) : 99;
    const edit = <button type="button" disabled={blocked} onClick={() => setForm(l)} className="agri-btn agri-btn-secondary">{tr('Update lot', 'লট বদলান')}</button>;
    if (l.quantityAvailable <= 0) tasks.push({ key: `l-${l.id}`, tone: 'chili', ask: tr(`${name} has sold out`, `${name} শেষ হয়ে গেছে`), detail: tr('Add stock, or take the lot off the market.', 'পরিমাণ যোগ করুন, অথবা বাজার থেকে সরান।'), action: edit });
    else if (left <= 3) tasks.push({ key: `l-${l.id}`, tone: 'chili', ask: left < 0 ? tr(`${name} is past its sell-by date`, `${name} বিক্রির তারিখ পেরিয়ে গেছে`) : tr(`${name} must sell by ${formatDate(l.expiryDate, 'en', { year: false })}`, `${formatDate(l.expiryDate, 'bn', { year: false })}-এর মধ্যে ${name} বিক্রি করতে হবে`), detail: tr(`${formatQuantity(l.quantityAvailable, l.unitType, 'en')} left at ${money(l.unitPrice)}. A lower price may move it.`, `${formatQuantity(l.quantityAvailable, l.unitType, 'bn')} বাকি, দাম ${money(l.unitPrice)}। দাম কমালে বিক্রি বাড়তে পারে।`), action: edit });
    else if (l.quantityAvailable <= lowStock) tasks.push({ key: `l-${l.id}`, tone: 'grain', ask: tr(`Only ${formatQuantity(l.quantityAvailable, l.unitType, 'en')} of ${name} left`, `${name} বাকি মাত্র ${formatQuantity(l.quantityAvailable, l.unitType, 'bn')}`), detail: tr('Add stock if you have more.', 'আরও থাকলে যোগ করুন।'), action: edit });
  }

  const held = orders.filter((o) => o.order.paymentStatus === 'escrow_held'), paid = orders.filter((o) => o.order.paymentStatus === 'paid'), due = open.filter((o) => o.order.paymentStatus === 'pending');
  const n = tasks.length, add = <button type="button" disabled={blocked} onClick={() => setForm('new')} className="agri-btn agri-btn-primary"><Plus className="size-4" strokeWidth={2} />{tr('Add a lot', 'লট দিন')}</button>;

  const today = lots.length === 0 ? (
    <EmptyState title={tr('Start with one lot', 'একটি লট দিয়ে শুরু করুন')} action={add}>{tr('Say what you have, how much, and your price. Buyers see it in the market at once.', 'কী আছে, কতটা আছে আর দাম কত জানান। ক্রেতারা সাথে সাথেই বাজারে দেখবেন।')}</EmptyState>
  ) : (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
      <div>
        <Tasks tasks={tasks} waiting={waiting} clear={tr('Nothing is waiting for you. New orders appear here.', 'আপনার জন্য কিছু বাকি নেই। নতুন অর্ডার এলে এখানে দেখবেন।')} />
        <Freshness lots={live.filter((l) => l.expiryDate && l.quantityAvailable > 0)} />
      </div>
      <MoneyFlow held={sum(held)} paid={sum(paid)} due={sum(due)} counts={[due.length, held.length, paid.length]} />
    </div>
  );

  return (
    <>
      <Desk
        user={user}
        run={run}
        busy={busy}
        title={n ? <>{tr(`${n} ${n === 1 ? 'thing needs' : 'things need'} you`, `${formatNumber(n, 'bn')}টি কাজ`)} {tr('today', 'আজ')}</> : <>{tr('All clear', 'আজ সব')} {tr('for today', 'গোছানো')}</>}
        tabs={[
          { id: 'today', label: tr('Today', 'আজ'), count: n, panel: today },
          { id: 'lots', label: tr('My lots', 'আমার লট'), count: live.length, panel: <Lots lots={lots} blocked={blocked} busy={busy} add={add} onEdit={setForm} save={saveLot} /> },
          { id: 'orders', label: tr('Orders', 'অর্ডার'), count: open.length, panel: <Orders orders={orders} step={step} money={money} /> },
          { id: 'profile', label: tr('Profile', 'প্রোফাইল'), panel: <ProfilePanel run={run} busy={busy} /> }
        ]}
      />
      {form && <LotForm lot={form === 'new' ? null : form} lots={records.lots} onClose={() => setForm(null)} save={saveProductOfflineFirst} run={run} busy={busy} />}
      {booking && <BookTruck order={booking.order} lots={lots.filter((l) => booking.lines.some((q) => q.batch === l.batchNumber))} goods={goods(booking)} records={records} onClose={() => setBooking(null)} run={run} busy={busy} />}
      <Dialog
        open={!!refusing}
        onClose={() => setRefusing(null)}
        title={tr('Turn this order down?', 'অর্ডারটি ফিরিয়ে দেবেন?')}
        footer={<div className="flex flex-wrap gap-2"><button type="button" disabled={busy !== null} onClick={async () => { if (await move(refusing!, 'cancelled', tr('Order cancelled. The goods are back on sale.', 'অর্ডার বাতিল হয়েছে। পণ্য আবার বিক্রিতে।'))) setRefusing(null); }} className="agri-btn agri-btn-danger">{tr('Cancel the order', 'অর্ডার বাতিল করুন')}</button><button type="button" onClick={() => setRefusing(null)} className="agri-btn agri-btn-secondary">{tr('Keep it', 'থাক')}</button></div>}
      >
        {refusing && <p className="leading-relaxed text-ink-2">{tr(`${refusing.order.buyerName} will see the order as cancelled. ${goods(refusing)} goes back on sale.`, `${personText(refusing.order.buyerName, 'bn')} অর্ডারটি বাতিল দেখবেন। ${goods(refusing)} আবার বিক্রিতে যাবে।`)} {moneyBack(refusing.order.paymentStatus, tr)}{refusing.shared && ` ${tr('The order also has goods from other growers; they are cancelled too.', 'এই অর্ডারে অন্য চাষির পণ্যও আছে; সেগুলোও বাতিল হবে।')}`}</p>}
      </Dialog>
      {note}
    </>
  );
}

/** Each lot from its harvest to its sell-by date, with today marked. */
function Freshness({ lots }: { lots: OfflineProduct[] }) {
  const { language, tr } = useLanguage();
  if (!lots.length) return null;
  const left = (l: OfflineProduct) => -(daysSince(l.expiryDate) ?? 0);
  return (
    <section className="mt-12" aria-labelledby="fresh-h">
      <h2 id="fresh-h" className="display text-2xl">{tr('Time left to sell', 'বিক্রির সময় বাকি')}</h2>
      <ul className="mt-4 border-t border-line">
        {[...lots].sort((a, b) => left(a) - left(b)).slice(0, 6).map((l) => {
          const gone = daysSince(l.harvestDate) ?? 0, days = left(l), at = Math.max(0, Math.min(1, gone / Math.max(1, gone + days))), soon = days <= 3;
          return (
            <li key={l.id} className="border-b border-line py-4">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{lotTitle(l.title, language)}, <span className="font-normal text-ink-2">{formatQuantity(l.quantityAvailable, l.unitType, language)}</span></span><span className={soon ? 'font-semibold text-chili' : 'text-ink-2'}>{days < 0 ? tr('Past its date', 'তারিখ পেরিয়েছে') : days === 0 ? tr('Last day', 'আজই শেষ দিন') : tr(`${days} ${days === 1 ? 'day' : 'days'} left`, `${formatNumber(days, 'bn')} দিন বাকি`)}</span></p>
              <div aria-hidden className="relative mt-3 h-1.5 bg-leaf-soft"><span className={`absolute inset-y-0 left-0 ${soon ? 'bg-chili' : 'bg-leaf'}`} style={{ width: `${at * 100}%` }} /><span className="absolute -inset-y-1.5 w-0.5 bg-ink" style={{ left: `${at * 100}%` }} /></div>
              <p aria-hidden className="mt-2 flex justify-between text-sm text-ink-3"><span>{tr('Harvested', 'তোলা')} {formatDate(l.harvestDate, language, { year: false })}</span><span>{tr('Sell by', 'শেষ দিন')} {formatDate(l.expiryDate, language, { year: false })}</span></p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The grower's money as one bar: paid, held, still to come. */
function MoneyFlow({ held, paid, due, counts }: { held: number; paid: number; due: number; counts: number[] }) {
  const { language, tr } = useLanguage();
  const total = held + paid + due;
  const rows = [
    { label: tr('Paid to you', 'আপনি পেয়েছেন'), v: paid, c: counts[2], tone: 'bg-leaf', say: tr('delivered', 'পৌঁছেছে') },
    { label: tr('Held until delivery', 'পৌঁছানো পর্যন্ত আটকে'), v: held, c: counts[1], tone: 'bg-bright', say: tr('on the way', 'চলছে') },
    { label: tr('Not paid yet', 'এখনও দেওয়া হয়নি'), v: due, c: counts[0], tone: 'bg-ink-3', say: tr('payment to come', 'টাকা আসবে') }
  ];
  return (
    <section aria-labelledby="money-h">
      <h2 id="money-h" className="display text-2xl">{tr('Your money', 'আপনার টাকা')}</h2>
      <div aria-hidden className="mt-5 flex h-3 gap-px bg-sunken">{total > 0 && rows.map((r) => r.v > 0 && <span key={r.label} className={`${r.tone} transition-[flex-grow] duration-700`} style={{ flexGrow: r.v / total }} />)}</div>
      <dl className="mt-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
            <dt className="flex items-baseline gap-2.5"><span aria-hidden className={`size-2.5 shrink-0 ${r.tone}`} /><span>{r.label}<span className="block text-sm text-ink-3">{tr(`${r.c} ${r.c === 1 ? 'order' : 'orders'}, ${r.say}`, `${formatNumber(r.c, 'bn')}টি অর্ডার, ${r.say}`)}</span></span></dt>
            <dd className="display shrink-0 text-xl tabular-nums">{formatCurrency(Math.round(r.v), language)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-ink-3">{tr('Your lots only, before any delivery charge or VAT the buyer pays.', 'শুধু আপনার লটের হিসাব; ক্রেতার ডেলিভারি ও ভ্যাট এতে নেই।')}</p>
    </section>
  );
}

function Lots({ lots, blocked, busy, add, onEdit, save }: { lots: OfflineProduct[]; blocked: boolean; busy: string | null; add: ReactNode; onEdit: (l: OfflineProduct) => void; save: (l: OfflineProduct, c: Partial<OfflineProduct>, done: string) => Promise<boolean> }) {
  const { language, tr } = useLanguage();
  const [old, setOld] = useState(false);
  const unsent = useUnsent('product');
  const { lowStock } = useConsoleSettings();
  const live = lots.filter((l) => l.status !== 'archived'), archived = lots.filter((l) => l.status === 'archived');
  const shown = old ? archived : live;
  // A lot the server has not numbered is on sale nowhere yet.
  const worth = live.filter((l) => !onServer || l.id > 0).reduce((a, l) => a + l.quantityAvailable * l.unitPrice, 0);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-ink-2">{tr(`On sale now, worth ${formatCurrency(Math.round(worth), 'en')} at your prices. Press an amount or a price to change it.`, `এখন বিক্রিতে, আপনার দামে মোট ${formatCurrency(Math.round(worth), 'bn')}। বদলাতে পরিমাণ বা দামে চাপ দিন।`)}</p>
        {add}
      </div>
      {archived.length > 0 && (
        <div className="mt-5 flex gap-2">
          {[false, true].map((k) => <button key={String(k)} type="button" aria-pressed={old === k} onClick={() => setOld(k)} className={`rounded-xl min-h-11 border px-4 font-semibold ${old === k ? 'border-leaf bg-leaf text-on-leaf' : 'border-line text-ink-2 hover:border-ink-3'}`}>{k ? tr('Taken off', 'সরানো') : tr('On sale', 'বিক্রিতে')} <span className="font-mono text-sm">{formatNumber(k ? archived.length : live.length, language)}</span></button>)}
        </div>
      )}
      {shown.length === 0 ? (
        <div className="mt-8"><EmptyState title={old ? tr('Nothing taken off', 'কিছু সরানো হয়নি') : tr('No lots on sale', 'বিক্রিতে কোনো লট নেই')}>{old ? undefined : tr('Add a lot and buyers see it at once.', 'লট দিলে ক্রেতারা সাথে সাথেই দেখবেন।')}</EmptyState></div>
      ) : (
        <ul className="mt-6 border-t border-line">
          {shown.map((l) => {
            const name = lotTitle(l.title, language), wait = busy === `lot-${l.id}`, open = unsent(l.id);
            return (
              <li key={l.id} className={`grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-line py-5 transition-opacity lg:grid-cols-[6rem_minmax(0,1fr)_10rem_10rem_auto] lg:items-center lg:gap-x-6 ${wait ? 'opacity-60' : ''}`}>
                <div className="rounded-xl aspect-square overflow-hidden"><CropArt title={l.title} category={l.category} imageUrl={l.imageUrl} /></div>
                <div className="min-w-0">
                  <h2 className="display text-lg leading-tight sm:text-xl"><Link to={`/marketplace/${l.batchNumber}`} className="underline-offset-4 hover:underline">{name}</Link></h2>
                  <p className="mt-1 break-all font-mono text-sm text-ink-3">{l.batchNumber}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                    <span>{tr('Harvested', 'তোলা')} {formatDate(l.harvestDate, language, { year: false })}</span>{Number.isFinite(l.storageTempCelsius) && <span>{formatTemp(l.storageTempCelsius, language)}</span>}
                    {l.isOrganic && <Chip tone="leaf">{tr('Organic', 'অর্গানিক')}</Chip>}
                    {l.status !== 'archived' && (l.quantityAvailable <= 0 ? <Chip tone="chili">{tr('Sold out', 'শেষ')}</Chip> : l.quantityAvailable <= lowStock && <Chip tone="grain">{tr('Running low', 'কমে এসেছে')}</Chip>)}
                  </p>
                  {open && <p className={`mt-1 text-sm font-semibold ${open.refused ? 'text-chili' : 'text-grain'}`}>{open.text}</p>}
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-4 lg:contents">
                  <Editable blocked={blocked} label={tr(`Amount of ${name}`, `${name}, পরিমাণ`)} caption={tr('In stock', 'মজুত')} value={l.quantityAvailable} show={formatQuantity(l.quantityAvailable, l.unitType, language)} min={0} step={l.unitType === 'kg' || l.unitType === 'liter' ? 50 : 1} onSave={(v) => save(l, { quantityAvailable: v }, tr(`${name}: ${formatQuantity(v, l.unitType, 'en')} in stock.`, `${name}: মজুত ${formatQuantity(v, l.unitType, 'bn')}।`))} />
                  <Editable blocked={blocked} label={tr(`Price of ${name}`, `${name}, দাম`)} caption={tr(`Price per ${l.unitType}`, `প্রতি ${formatUnit(l.unitType, 'bn')} দাম`)} value={l.unitPrice} show={formatCurrency(l.unitPrice, language)} min={0.01} step={1} onSave={(v) => save(l, { unitPrice: v }, tr(`${name}: ${formatCurrency(v, 'en')} for one ${l.unitType}.`, `${name}: প্রতি ${formatUnit(l.unitType, 'bn')} ${formatCurrency(v, 'bn')}।`))} />
                </div>
                <div className="col-span-2 flex flex-wrap gap-1 lg:col-span-1 lg:flex-col lg:items-start">
                  <button type="button" disabled={blocked} onClick={() => onEdit(l)} className="agri-btn agri-btn-secondary agri-btn-sm min-h-11!">{tr('Edit', 'বদলান')}</button>
                  {l.status === 'archived'
                    ? <button type="button" disabled={busy !== null || blocked} onClick={() => save(l, { status: stockStatus(l.quantityAvailable, 'active', lowStock) }, tr(`${name} is back on sale.`, `${name} আবার বিক্রিতে।`))} className="agri-btn agri-btn-ghost agri-btn-sm min-h-11!">{tr('Put back on sale', 'আবার বিক্রিতে দিন')}</button>
                    : <button type="button" disabled={busy !== null || blocked} onClick={() => save(l, { status: 'archived' }, tr(`${name} is off the market.`, `${name} বাজার থেকে সরানো হয়েছে।`))} className="agri-btn agri-btn-ghost agri-btn-sm min-h-11!">{tr('Take off', 'সরিয়ে নিন')}</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** A figure that turns into a field when pressed. Enter saves, Escape leaves it as it was. */
function Editable({ blocked, label, caption, value, show, min, step, onSave }: { blocked: boolean; label: string; caption: string; value: number; show: string; min: number; step: number; onSave: (v: number) => Promise<boolean> }) {
  const { tr } = useLanguage();
  const [text, setText] = useState<string | null>(null);
  const v = text === null ? value : num(text), bad = text !== null && !(v >= min);
  const nudge = (by: number) => setText(String(Math.max(0, Math.round(((Number.isFinite(v) ? v : value) + by) * 100) / 100)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (bad) return;
    if (v === value || (await onSave(v))) setText(null);
  };
  if (text === null) {
    return (
      <button type="button" disabled={blocked} onClick={() => setText(String(value))} className="group min-h-11 justify-self-start text-left">
        <span className="block text-sm text-ink-3">{caption}</span>
        <span className="display border-b border-dashed border-ink-3 text-lg tabular-nums group-hover:border-solid group-hover:border-leaf group-hover:text-leaf">{show}</span>
        <span className="sr-only">, {label}. {tr('Change', 'বদলান')}</span>
      </button>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="max-lg:col-span-2" onKeyDown={(e) => e.key === 'Escape' && setText(null)}>
      <span className="block text-sm text-ink-3">{caption}</span>
      <span className="mt-1 flex">
        <button type="button" aria-label={tr('Less', 'কম')} onClick={() => nudge(-step)} className="min-h-11 w-11 shrink-0 rounded-l-xl border border-r-0 border-line bg-surface text-lg hover:bg-sunken">−</button>
        <input autoFocus onFocus={(e) => e.target.select()} aria-label={label} aria-invalid={bad || undefined} value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" className="agri-input min-w-0 rounded-none! px-1! text-center font-mono" />
        <button type="button" aria-label={tr('More', 'বেশি')} onClick={() => nudge(step)} className="min-h-11 w-11 shrink-0 rounded-r-xl border border-l-0 border-line bg-surface text-lg hover:bg-sunken">+</button>
      </span>
      {bad && <p role="alert" className="mt-1 text-sm text-chili">{min > 0 ? tr('Above zero, please.', 'শূন্যের বেশি দিন।') : tr('Enter a number.', 'সংখ্যা লিখুন।')}</p>}
      <span className="mt-1 flex gap-1"><button type="submit" disabled={bad} className="agri-btn agri-btn-primary agri-btn-sm min-h-11! flex-1">{tr('Save', 'রাখুন')}</button><button type="button" onClick={() => setText(null)} className="agri-btn agri-btn-ghost agri-btn-sm min-h-11!">{tr('Cancel', 'বাদ')}</button></span>
    </form>
  );
}

function Orders({ orders, step, money }: { orders: Mine[]; step: (o: Mine) => ReactNode; money: (n: number) => string }) {
  const { language, tr } = useLanguage();
  if (!orders.length) return <EmptyState title={tr('No orders yet', 'এখনও কোনো অর্ডার নেই')}>{tr('When a buyer orders one of your lots, it appears here and under Today.', 'কেউ আপনার লট অর্ডার করলে এখানে ও “আজ” ট্যাবে দেখবেন।')}</EmptyState>;
  const unsent = useUnsent('order');
  const pay: Record<OrderItem['paymentStatus'], string> = { paid: tr('Paid to you', 'আপনি পেয়েছেন'), escrow_held: tr('Held until delivery', 'পৌঁছানো পর্যন্ত আটকে'), pending: tr('Not paid yet', 'এখনও দেওয়া হয়নি'), refunded: tr('Refunded to the buyer', 'ক্রেতাকে ফেরত') };
  return (
    <ul className="border-t border-line">
      {orders.map((o) => {
        const { order, truck } = o, open = unsent(order.id);
        return (
          <li key={order.id} className="grid gap-x-10 gap-y-5 border-b border-line py-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-ink-3"><span className="font-mono">{order.orderNumber}</span><span>{formatDate(order.createdAt, language)}</span></p>
              <h2 className="display mt-1 text-xl">{personText(order.buyerName, language)}</h2>
              <ul className="mt-2">{o.lines.map((l) => <li key={l.batch} className="flex items-baseline justify-between gap-4 py-1"><span>{lotTitle(l.title, language)}, <span className="text-ink-2">{formatQuantity(l.quantity, l.unit, language)}</span></span><span className="shrink-0 font-mono text-sm">{money(l.total)}</span></li>)}</ul>
              {o.shared && <p className="mt-1 text-sm text-ink-3">{tr('This order also has goods from other growers.', 'এই অর্ডারে অন্য চাষির পণ্যও আছে।')}</p>}
              {order.deliveryAddress && <p className="mt-2 text-ink-2">{tr('Goes to', 'যাবে')} {order.deliveryAddress}</p>}
            </div>
            <div>
              <StageLine status={order.orderStatus} late={truck?.status === 'delayed'} />
              <p className="mt-4 text-ink-2">{order.orderStatus === 'cancelled' && order.paymentStatus === 'pending' ? tr('Nothing was paid', 'কোনো টাকা দেওয়া হয়নি') : pay[order.paymentStatus]}, {formatPaymentMethodLabel(order.paymentMethod, language)}</p>
              {open && <p className={`mt-1 font-semibold ${open.refused ? 'text-chili' : 'text-grain'}`}>{open.text}</p>}
              {truck && order.orderStatus !== 'delivered' && <p className="mt-1 text-ink-2">{placeText(personText(truck.supplierName, language), language)}: {tr(...RUN_STATUS[truck.status])}, {etaText(truck, language)}</p>}
              {order.orderStatus !== 'cancelled' && <div className="mt-4 flex flex-wrap gap-2">{step(o)}{order.buyerPhone && canMoveOrder(order.orderStatus, 'cancelled') && <a href={`tel:${order.buyerPhone.replace(/[^+\d]/g, '')}`} className="agri-btn agri-btn-ghost">{tr('Call the buyer', 'ক্রেতাকে ফোন')}</a>}</div>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
