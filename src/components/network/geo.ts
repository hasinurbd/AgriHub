/* Where things are, and which road joins them. Routes follow the main highways, drawn roughly:
   good enough to read on a country map, not for navigation. */
import { project } from '../../data/bangladeshMap';
import { placeXY } from '../market/places';

export type Pt = [number, number];

interface Stop {
  /** English and Bangla names. */
  en: string;
  bn: string;
  lon: number;
  lat: number;
  /** Other words that mean this place in an address or a hub name. */
  also?: string[];
}

const S = (en: string, bn: string, lon: number, lat: number, also?: string[]): Stop => ({ en, bn, lon, lat, also });

export const STOPS = {
  dhaka: S('Dhaka', 'ঢাকা', 90.4, 23.77, ['tejgaon', 'gulshan', 'banani', 'mirpur', 'uttara', 'dhanmondi', 'motijheel', 'bashundhara', 'savar']),
  postogola: S('Postogola Bridge', 'পোস্তগোলা সেতু', 90.43, 23.68),
  munshiganj: S('Munshiganj', 'মুন্সীগঞ্জ', 90.5, 23.53),
  narayanganj: S('Narayanganj', 'নারায়ণগঞ্জ', 90.5, 23.62, ['chashara']),
  gazipur: S('Gazipur', 'গাজীপুর', 90.4, 23.99, ['tongi']),
  chandra: S('Chandra', 'চন্দ্রা', 90.22, 24.05, ['kaliakair']),
  tangail: S('Tangail', 'টাঙ্গাইল', 89.95, 24.25, ['elenga']),
  jamuna: S('Jamuna Bridge', 'যমুনা সেতু', 89.79, 24.4),
  sirajganj: S('Sirajganj', 'সিরাজগঞ্জ', 89.68, 24.46),
  hatikumrul: S('Hatikumrul', 'হাটিকুমরুল', 89.55, 24.42),
  sherpur: S('Sherpur, Bogura', 'শেরপুর, বগুড়া', 89.42, 24.66),
  bogura: S('Bogura', 'বগুড়া', 89.37, 24.85, ['bogra', 'satmatha']),
  gobindaganj: S('Gobindaganj', 'গোবিন্দগঞ্জ', 89.39, 25.13),
  rangpur: S('Rangpur', 'রংপুর', 89.25, 25.74),
  dinajpur: S('Dinajpur', 'দিনাজপুর', 88.64, 25.63),
  thakurgaon: S('Thakurgaon', 'ঠাকুরগাঁও', 88.46, 26.03),
  naogaon: S('Naogaon', 'নওগাঁ', 88.94, 24.8),
  natore: S('Natore', 'নাটোর', 88.99, 24.41),
  rajshahi: S('Rajshahi', 'রাজশাহী', 88.6, 24.37, ['godagari']),
  chapai: S('Chapainawabganj', 'চাঁপাইনবাবগঞ্জ', 88.27, 24.6),
  pabna: S('Pabna', 'পাবনা', 89.24, 24.01),
  kushtia: S('Kushtia', 'কুষ্টিয়া', 89.12, 23.9),
  jashore: S('Jashore', 'যশোর', 89.21, 23.17, ['jessore']),
  khulna: S('Khulna', 'খুলনা', 89.55, 22.82, ['sonadanga']),
  bhanga: S('Bhanga', 'ভাঙ্গা', 89.98, 23.38),
  barishal: S('Barishal', 'বরিশাল', 90.36, 22.7, ['barisal']),
  mymensingh: S('Mymensingh', 'ময়মনসিংহ', 90.41, 24.75),
  bhairab: S('Bhairab', 'ভৈরব', 90.98, 24.05),
  shaistaganj: S('Shaistaganj', 'শায়েস্তাগঞ্জ', 91.45, 24.28),
  sylhet: S('Sylhet', 'সিলেট', 91.87, 24.89, ['sreemangal', 'zindabazar']),
  daudkandi: S('Daudkandi', 'দাউদকান্দি', 90.72, 23.53),
  cumilla: S('Cumilla', 'কুমিল্লা', 91.18, 23.46, ['comilla', 'kandirpar']),
  feni: S('Feni', 'ফেনী', 91.4, 23.02),
  chattogram: S('Chattogram', 'চট্টগ্রাম', 91.8, 22.34, ['chittagong', 'halishahar', 'agrabad']),
  coxsbazar: S("Cox's Bazar", 'কক্সবাজার', 91.98, 21.44, ['kolatoli'])
} satisfies Record<string, Stop>;

export type StopId = keyof typeof STOPS;

const ROADS: [StopId, StopId][] = [
  ['dhaka', 'gazipur'], ['dhaka', 'chandra'], ['gazipur', 'chandra'], ['chandra', 'tangail'], ['tangail', 'jamuna'], ['jamuna', 'sirajganj'], ['jamuna', 'hatikumrul'], ['sirajganj', 'hatikumrul'],
  ['hatikumrul', 'sherpur'], ['sherpur', 'bogura'], ['bogura', 'gobindaganj'], ['gobindaganj', 'rangpur'], ['gobindaganj', 'dinajpur'], ['dinajpur', 'thakurgaon'], ['bogura', 'naogaon'],
  ['hatikumrul', 'natore'], ['hatikumrul', 'pabna'], ['pabna', 'kushtia'], ['pabna', 'natore'], ['natore', 'rajshahi'], ['rajshahi', 'chapai'], ['naogaon', 'rajshahi'], ['kushtia', 'jashore'], ['jashore', 'khulna'],
  ['jashore', 'bhanga'], ['khulna', 'bhanga'], ['bhanga', 'barishal'], ['bhanga', 'postogola'], ['postogola', 'dhaka'], ['postogola', 'munshiganj'], ['postogola', 'narayanganj'], ['gazipur', 'mymensingh'],
  ['dhaka', 'bhairab'], ['bhairab', 'shaistaganj'], ['shaistaganj', 'sylhet'], ['dhaka', 'daudkandi'], ['narayanganj', 'daudkandi'], ['daudkandi', 'cumilla'], ['cumilla', 'feni'], ['feni', 'chattogram'], ['chattogram', 'coxsbazar']
];

export const at = (id: StopId): Pt => project(STOPS[id].lon, STOPS[id].lat);

/** Kilometres in a straight line; roads are about a fifth longer. */
function km(a: StopId, b: StopId): number {
  const r = Math.PI / 180, p = STOPS[a], q = STOPS[b];
  const h = Math.sin(((q.lat - p.lat) * r) / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(((q.lon - p.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.2;
}

const WORDS: [string, StopId][] = (Object.keys(STOPS) as StopId[])
  .flatMap((id) => {
    const s: Stop = STOPS[id];
    return [s.en.split(',')[0], s.bn.split(',')[0], ...(s.also ?? [])].map((w) => [w.toLowerCase(), id] as [string, StopId]);
  })
  .sort((a, b) => b[0].length - a[0].length);

/** Finds the place an address or hub name talks about: "Shaheb Bazar, Rajshahi" is Rajshahi.
    The last place named wins, because addresses run from small to large. */
export function placeOf(text: string | undefined): StopId | null {
  const t = (text || '').toLowerCase();
  let best: StopId | null = null, where = -1;
  for (const [word, id] of WORDS) {
    const i = t.lastIndexOf(word);
    if (i > where) [best, where] = [id, i];
  }
  return best;
}

/** Shortest way along the listed roads. */
export function roadBetween(from: StopId, to: StopId): StopId[] {
  const dist = new Map<StopId, number>([[from, 0]]), back = new Map<StopId, StopId>(), open = new Set<StopId>([from]);
  while (open.size) {
    const here = [...open].reduce((a, b) => (dist.get(a)! <= dist.get(b)! ? a : b));
    if (here === to) break;
    open.delete(here);
    for (const [a, b] of ROADS) {
      const next = a === here ? b : b === here ? a : null;
      if (!next) continue;
      const d = dist.get(here)! + km(here, next);
      if (d < (dist.get(next) ?? Infinity)) {
        dist.set(next, d);
        back.set(next, here);
        open.add(next);
      }
    }
  }
  const path: StopId[] = [to];
  while (path[0] !== from && back.has(path[0])) path.unshift(back.get(path[0])!);
  return path[0] === from ? path : [from, to];
}

export interface Route {
  stops: StopId[];
  pts: Pt[];
  /** How far along the road each stop is, 0 to 1. */
  share: number[];
  km: number;
}

export function buildRoute(from: StopId, to: StopId): Route {
  const stops = from === to ? [from] : roadBetween(from, to);
  const pts = stops.map(at);
  const legs = stops.slice(1).map((s, i) => km(stops[i], s));
  const total = legs.reduce((a, b) => a + b, 0);
  let run = 0;
  const share = [0, ...legs.map((l) => (run += l) / (total || 1))];
  return { stops, pts, share, km: Math.round(total) };
}

/** Position and heading at `t` (0 to 1) along the route. */
export function along(route: Route, t: number): { x: number; y: number; angle: number } {
  const { pts, share } = route;
  if (pts.length < 2) return { x: pts[0][0], y: pts[0][1], angle: 0 };
  const v = Math.max(0, Math.min(1, t));
  let i = 1;
  while (i < share.length - 1 && share[i] < v) i++;
  const span = share[i] - share[i - 1] || 1, f = (v - share[i - 1]) / span;
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f, angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI };
}

/** The part of the road already driven. */
export function pathUpTo(route: Route, t: number): string {
  const p = along(route, t);
  const passed = route.pts.filter((_, i) => i === 0 || route.share[i] < t);
  return linePath([...passed, [p.x, p.y]]);
}

export const linePath = (pts: Pt[]) => 'M' + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');

/** The stop on the road network nearest to whatever place a text names, or null when it names none. */
export function stopFor(text: string | undefined): StopId | null {
  const named = placeOf(text);
  if (named) return named;
  const xy = placeXY(text);
  if (!xy) return null;
  return (Object.keys(STOPS) as StopId[]).reduce((a, b) => (dist(at(a), xy) <= dist(at(b), xy) ? a : b));
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
