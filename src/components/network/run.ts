/* What a shipment record says about a trip: the road, where the truck is on it, the temperatures
   that were written down, and when it is due. */
import type { Language } from '../../context/LanguageContext';
import type { LogisticsShipment } from '../../mockData';
import { formatQuantity, toBanglaDigits } from '../../utils/formatters';
import { lotTitle } from '../market/names';
import { buildRoute, stopFor, type Route, type StopId } from './geo';

/** Checkpoints written by the driver's workspace, or by the server, also carry the reading and the moment. */
export type Checkpoint = LogisticsShipment['checkpoints'][number] & { at?: string; temp?: number | null; temperature_celsius?: number | null };
export type Run = Omit<LogisticsShipment, 'checkpoints'> & { checkpoints: Checkpoint[]; etaAt?: string; supplier_id?: number };

const AMOUNT = /\s*\(([\d.,]+)\s+([a-z]+)\)$/i;

/** What is on the truck. Records keep it as "Name (650 kg)", and a name may have brackets of its own. */
export const goodsName = (product: string, language: Language) => lotTitle(product.replace(AMOUNT, ''), language);
export function goodsText(product: string, language: Language): string {
  const m = AMOUNT.exec(product);
  return goodsName(product, language) + (m ? `, ${formatQuantity(Number(m[1].replace(/,/g, '')), m[2], language)}` : '');
}

export interface Reading { label: string; place: string; temp: number; minutes: number | null }

const minutesOf = (time: string | undefined): number | null => {
  const m = /(\d{1,2}):(\d{2})/.exec(time || '');
  if (!m) return null;
  const pm = /pm/i.test(time!) && Number(m[1]) < 12 ? 720 : /am/i.test(time!) && Number(m[1]) === 12 ? -720 : 0;
  return Number(m[1]) * 60 + Number(m[2]) + pm;
};

export function readingOf(c: Checkpoint): number | null {
  const stored = c.temp ?? c.temperature_celsius;
  if (stored !== undefined && stored !== null) return Number(stored);
  const m = /(-?\d+(?:\.\d+)?)\s*°C/.exec(c.note || '');
  return m ? Number(m[1]) : null;
}

/** Every temperature on the record, oldest first, ending with the latest one. */
export function readingsOf(run: Run): Reading[] {
  const list = run.checkpoints.flatMap((c) => {
    const temp = readingOf(c);
    return temp === null ? [] : [{ label: c.time, place: c.location, temp, minutes: minutesOf(c.time) }];
  });
  const last = list[list.length - 1];
  if (run.status !== 'assigned' && Number.isFinite(run.currentTempCelsius) && last?.temp !== run.currentTempCelsius) {
    list.push({ label: '', place: '', temp: run.currentTempCelsius, minutes: null });
  }
  return list;
}

export function routeOf(run: Pick<Run, 'originHub' | 'destinationHub'>): Route {
  const to: StopId = stopFor(run.destinationHub) ?? 'dhaka';
  return buildRoute(stopFor(run.originHub) ?? to, to);
}

/** How far along the road a checkpoint was written, or null when its place is not on this road. */
export function shareOf(route: Route, location: string): number | null {
  const stop = stopFor(location);
  const i = stop ? route.stops.indexOf(stop) : -1;
  return i < 0 ? null : route.share[i];
}

/** Where the truck is now, 0 to 1. Between checkpoints it is an estimate from the arrival time;
    a delayed truck stays at its last checkpoint until someone writes the next one. */
export function progressOf(run: Run, route: Route, now = new Date()): number {
  if (run.status === 'delivered' || run.status === 'arrived') return 1;
  if (run.status === 'assigned') return 0;
  const done = run.checkpoints.map((c) => shareOf(route, c.location) ?? 0);
  const base = Math.min(0.97, Math.max(0, ...done));
  if (run.status === 'delayed' || run.status === 'customs_inspection') return base;

  const last = run.checkpoints[run.checkpoints.length - 1];
  let f = 0;
  if (last?.at && run.etaAt) f = (now.getTime() - Date.parse(last.at)) / (Date.parse(run.etaAt) - Date.parse(last.at));
  else {
    const from = minutesOf(last?.time), to = minutesOf(run.eta), t = now.getHours() * 60 + now.getMinutes();
    if (from !== null && to !== null && to > from) f = (t - from) / (to - from);
  }
  return base + (0.97 - base) * Math.max(0, Math.min(1, Number.isFinite(f) ? f : 0)) * 0.95;
}

export function clock(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "Today, 18:30" for a moment, in the words every screen already uses. */
export function etaLabel(when: Date, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(when) - day(now)) / 864e5);
  const name = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${name}, ${clock(when)}`;
}

export function etaText(run: Pick<Run, 'eta' | 'etaAt' | 'status'>, language: Language): string {
  const text = run.status === 'delivered' ? 'Delivered' : run.etaAt ? etaLabel(new Date(run.etaAt)) : run.eta || '';
  if (language !== 'bn') return text;
  const words: [RegExp, string][] = [
    [/Today/i, 'আজ'], [/Tomorrow/i, 'আগামীকাল'], [/Delivered/i, 'পৌঁছে গেছে'], [/hours?/i, 'ঘণ্টা'],
    [/Jan/, 'জানু'], [/Feb/, 'ফেব্রু'], [/Mar/, 'মার্চ'], [/Apr/, 'এপ্রিল'], [/May/, 'মে'], [/Jun/, 'জুন'], [/Jul/, 'জুলাই'], [/Aug/, 'আগস্ট'], [/Sep/, 'সেপ্টে'], [/Oct/, 'অক্টো'], [/Nov/, 'নভে'], [/Dec/, 'ডিসে']
  ];
  return toBanglaDigits(words.reduce((t, [re, to]) => t.replace(re, to), text));
}

export const RUN_STATUS: Record<Run['status'], [string, string]> = {
  assigned: ['Truck booked', 'ট্রাক ঠিক হয়েছে'],
  dispatched: ['Left the hub', 'হাব ছেড়েছে'],
  in_transit: ['On the road', 'পথে আছে'],
  customs_inspection: ['Held for inspection', 'পরিদর্শনে আটকে'],
  arrived: ['Arrived, being unloaded', 'পৌঁছেছে, নামানো হচ্ছে'],
  delivered: ['Delivered', 'পৌঁছে গেছে'],
  delayed: ['Delayed', 'দেরি হচ্ছে']
};
