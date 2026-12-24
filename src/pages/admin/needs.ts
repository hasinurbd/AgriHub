/* What needs a person now, worst first, each with its reason. Used by the dashboard and the bell. */
import { isWarm, stockStatus } from '../../lib/orderFlow';
import type { OfflineOrder, OfflineShipment } from '../../lib/offlineDb';
import type { Language } from '../../context/LanguageContext';
import type { Tone } from '../../ui';
import { etaText, type Run } from '../../components/network/run';
import { lotTitle, placeText } from '../../components/market/names';
import { formatCurrency, formatQuantity, formatTemp } from '../../utils/formatters';
import { loadName, roleWords } from './labels';
import type { Task, useDesk } from './state';

export interface Need {
  key: string;
  tone: Exclude<Tone, 'plain' | 'leaf'>;
  /** What to do, or what is wrong. */
  ask: string;
  reason: string;
  code: string;
  cta: string;
  /** Opens a dialog, confirms an order at once, or goes to the record. */
  act: { task: Task } | { confirm: OfflineOrder } | { to: string };
  to: string;
}

type Data = Pick<ReturnType<typeof useDesk>, 'orders' | 'shipments' | 'products' | 'users' | 'inquiries' | 'settings'>;

export const recordPath = (view: string, id: string | number) => `/admin/${view}?open=${encodeURIComponent(String(id))}`;

export function shipmentTrouble(s: OfflineShipment, margin: number): 'late_warm' | 'warm' | 'late' | null {
  const warm = isWarm(s, margin);
  return s.status === 'delayed' ? (warm ? 'late_warm' : 'late') : warm ? 'warm' : null;
}

export function needsOf({ orders, shipments, products, users, inquiries, settings }: Data, language: Language): Need[] {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const list: Need[] = [];

  for (const s of shipments) {
    const trouble = shipmentTrouble(s, settings.warmMargin);
    if (!trouble) continue;
    const name = lotTitle(loadName(s), language);
    const last = s.checkpoints[s.checkpoints.length - 1];
    list.push({
      key: `s${s.id}`,
      tone: trouble === 'late' ? 'grain' : 'chili',
      ask: trouble === 'late_warm' ? tr(`${name}: late and too warm`, `${name}: দেরি হচ্ছে, তাপমাত্রাও বেশি`) : trouble === 'warm' ? tr(`${name}: too warm`, `${name}: তাপমাত্রা বেশি`) : tr(`${name}: running late`, `${name}: দেরি হচ্ছে`),
      reason: [
        tr(`${formatTemp(s.currentTempCelsius)}, should be ${formatTemp(s.targetTempCelsius)}`, `এখন ${formatTemp(s.currentTempCelsius, 'bn')}, থাকার কথা ${formatTemp(s.targetTempCelsius, 'bn')}`),
        last && tr(`last at ${last.location}`, `শেষ দেখা ${placeText(last.location, 'bn')}`),
        tr(`due ${etaText(s as Run, 'en')}`, `পৌঁছাবে ${etaText(s as Run, 'bn')}`)
      ].filter(Boolean).join(' · '),
      code: s.trackingCode,
      cta: tr('Log a stop', 'তথ্য লিখুন'),
      act: { task: { kind: 'stop', shipment: s } },
      to: recordPath('logistics', s.trackingCode)
    });
  }

  const booked = new Set(shipments.map((s) => s.orderNumber));
  const orderReason = (o: OfflineOrder) => `${lotTitle(o.productTitle, language)}, ${formatQuantity(o.quantity, o.unitType, language)} · ${formatCurrency(o.totalAmount, language)}`;
  // The longest wait comes first.
  for (const o of [...orders].reverse()) {
    if (o.orderStatus === 'placed') {
      list.push({ key: `o${o.id}`, tone: 'grain', ask: tr(`Confirm the order from ${o.buyerName}`, `${o.buyerName}-এর অর্ডার নিশ্চিত করুন`), reason: orderReason(o), code: o.orderNumber, cta: tr('Confirm', 'নিশ্চিত করুন'), act: { confirm: o }, to: recordPath('orders', o.orderNumber) });
    }
  }
  for (const o of [...orders].reverse()) {
    if ((o.orderStatus === 'confirmed' || o.orderStatus === 'processing') && !booked.has(o.orderNumber)) {
      list.push({ key: `t${o.id}`, tone: 'river', ask: tr(`Book a truck for ${o.buyerName}`, `${o.buyerName}-এর জন্য ট্রাক ঠিক করুন`), reason: orderReason(o), code: o.orderNumber, cta: tr('Book', 'ঠিক করুন'), act: { task: { kind: 'truck', order: o } }, to: recordPath('orders', o.orderNumber) });
    }
  }

  for (const q of inquiries) {
    if (q.status !== 'new') continue;
    list.push({ key: `q${q.id}`, tone: 'grain', ask: tr(`Answer ${q.name}`, `${q.name}-কে উত্তর দিন`), reason: q.message.replace(/\s+/g, ' ').slice(0, 140), code: q.reference, cta: tr('Read', 'পড়ুন'), act: { to: recordPath('enquiries', q.id) }, to: recordPath('enquiries', q.id) });
  }

  for (const p of products) {
    const status = stockStatus(p.quantityAvailable, p.status, settings.lowStock);
    if (status !== 'low_stock' && status !== 'out_of_stock') continue;
    const name = lotTitle(p.title, language);
    list.push({
      key: `p${p.id}`,
      tone: status === 'out_of_stock' ? 'chili' : 'grain',
      ask: status === 'out_of_stock' ? tr(`${name} is sold out`, `${name} শেষ হয়ে গেছে`) : tr(`${name} is running low`, `${name} কমে এসেছে`),
      reason: status === 'out_of_stock' ? tr('Buyers still see it. Restock or archive it.', 'ক্রেতারা এখনও দেখছেন। মজুত যোগ করুন বা আর্কাইভ করুন।') : tr(`${formatQuantity(p.quantityAvailable, p.unitType)} left. You asked to hear at ${formatQuantity(settings.lowStock, p.unitType)}.`, `আছে ${formatQuantity(p.quantityAvailable, p.unitType, 'bn')}। সীমা ${formatQuantity(settings.lowStock, p.unitType, 'bn')}।`),
      code: p.batchNumber,
      cta: tr('Restock', 'মজুত যোগ'),
      act: { to: `/admin/products?edit=${p.id}` },
      to: recordPath('products', p.batchNumber)
    });
  }

  for (const u of users) {
    if (u.is_verified || u.role === 'admin') continue;
    list.push({ key: `u${u.id}`, tone: 'river', ask: tr(`Check ${u.full_name}`, `${u.full_name}-এর তথ্য যাচাই করুন`), reason: [roleWords.text(u.role, language), u.business_name, u.tax_or_nid_no || tr('no licence number given', 'লাইসেন্স নম্বর দেননি')].filter(Boolean).join(' · '), code: '', cta: tr('Check', 'যাচাই'), act: { to: recordPath('users', u.id) }, to: recordPath('users', u.id) });
  }
  return list;
}
