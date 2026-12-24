/* Seventeen crops: when each is harvested, where it is known for, and a drawing on a 48-unit square.
   Windows are the generally known ones and are approximate; they shift with variety and weather. */
import type { ReactNode } from 'react';
import { TOMATO_BODY, TOMATO_CALYX } from './b-ui';

export type Crop = {
  id: string;
  en: string;
  bn: string;
  /** First and last month, 0 = January. Past 11 means the next year. */
  from: number;
  to: number;
  place: [string, string];
  /** Marketplace search, when the catalogue has it. */
  q?: string;
  /** Ring on the dial, 0 outermost. */
  lane: number;
  tone: string;
};

const LEAF = 'stroke-leaf', CHILI = 'stroke-chili', GRAIN = 'stroke-grain', MUST = 'stroke-mustard';

export const CROPS: Crop[] = [
  { id: 'mango', en: 'Mango', bn: 'আম', from: 4, to: 7, place: ['Chapainawabganj, Rajshahi', 'চাঁপাইনবাবগঞ্জ, রাজশাহী'], q: 'Mango', lane: 0, tone: MUST },
  { id: 'cabbage', en: 'Cabbage', bn: 'বাঁধাকপি', from: 10, to: 14, place: ['Jashore, Cumilla', 'যশোর, কুমিল্লা'], q: 'Cabbage', lane: 0, tone: LEAF },
  { id: 'guava', en: 'Guava', bn: 'পেয়ারা', from: 6, to: 9, place: ['Pirojpur, Jhalokathi', 'পিরোজপুর, ঝালকাঠি'], q: 'Guava', lane: 1, tone: LEAF },
  { id: 'beans', en: 'Flat beans', bn: 'শিম', from: 10, to: 14, place: ['Sitakunda, Chattogram', 'সীতাকুণ্ড, চট্টগ্রাম'], q: 'Beans', lane: 1, tone: LEAF },
  { id: 'boro', en: 'Boro rice', bn: 'বোরো ধান', from: 3, to: 4, place: ['Sunamganj, Netrokona', 'সুনামগঞ্জ, নেত্রকোনা'], q: 'Rice', lane: 1, tone: MUST },
  { id: 'tomato', en: 'Tomato', bn: 'টমেটো', from: 11, to: 14, place: ['Rajshahi, Bogura', 'রাজশাহী, বগুড়া'], q: 'Tomato', lane: 2, tone: CHILI },
  { id: 'jackfruit', en: 'Jackfruit', bn: 'কাঁঠাল', from: 5, to: 7, place: ['Gazipur', 'গাজীপুর'], q: 'Jackfruit', lane: 2, tone: LEAF },
  { id: 'potato', en: 'Potato', bn: 'আলু', from: 0, to: 2, place: ['Munshiganj', 'মুন্সীগঞ্জ'], q: 'Potato', lane: 3, tone: GRAIN },
  { id: 'pineapple', en: 'Pineapple', bn: 'আনারস', from: 5, to: 7, place: ['Madhupur, Tangail', 'মধুপুর, টাঙ্গাইল'], q: 'Pineapple', lane: 3, tone: MUST },
  { id: 'aman', en: 'Aman rice', bn: 'আমন ধান', from: 10, to: 11, place: ['Dinajpur, Naogaon', 'দিনাজপুর, নওগাঁ'], q: 'Rice', lane: 3, tone: MUST },
  { id: 'jaggery', en: 'Date-palm jaggery', bn: 'খেজুরের গুড়', from: 11, to: 13, place: ['Jashore', 'যশোর'], q: 'Jaggery', lane: 4, tone: GRAIN },
  { id: 'watermelon', en: 'Watermelon', bn: 'তরমুজ', from: 2, to: 4, place: ['Patuakhali, Bhola', 'পটুয়াখালী, ভোলা'], q: 'Watermelon', lane: 4, tone: CHILI },
  { id: 'amra', en: 'Hog plum', bn: 'আমড়া', from: 7, to: 9, place: ['Barishal, Jhalokathi', 'বরিশাল, ঝালকাঠি'], q: 'Hog plum', lane: 4, tone: LEAF },
  { id: 'mustard', en: 'Mustard', bn: 'সরিষা', from: 0, to: 1, place: ['Sirajganj, Tangail', 'সিরাজগঞ্জ, টাঙ্গাইল'], q: 'Mustard', lane: 5, tone: MUST },
  { id: 'onion', en: 'Onion', bn: 'পেঁয়াজ', from: 2, to: 3, place: ['Pabna, Faridpur', 'পাবনা, ফরিদপুর'], q: 'Onion', lane: 5, tone: CHILI },
  { id: 'litchi', en: 'Litchi', bn: 'লিচু', from: 4, to: 5, place: ['Dinajpur', 'দিনাজপুর'], q: 'Litchi', lane: 5, tone: CHILI },
  { id: 'jute', en: 'Jute', bn: 'পাট', from: 6, to: 8, place: ['Faridpur', 'ফরিদপুর'], q: 'Jute', lane: 5, tone: GRAIN }
];

export const inSeason = (c: Crop, m: number) => (m >= c.from && m <= c.to) || (m + 12 >= c.from && m + 12 <= c.to);

const line = { fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const Leaf = ({ d }: { d: string }) => <path d={d} className="fill-leaf" />;
const grains = (pts: [number, number, number][]) => pts.map(([x, y, r]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={2.1} ry={4} transform={`rotate(${r} ${x} ${y})`} className="fill-mustard stroke-grain" strokeWidth={0.8} />);

const ART: Record<string, ReactNode> = {
  mango: (
    <>
      <path d="M27 12c9 1 14 9 12 18S28 43 19 40 7 29 10 22s9-11 17-10Z" className="fill-mustard" />
      <path d="M36.5 18c4 6 3.5 13-.5 17.5S25 42 19 40c9-2 17-11 17.5-22Z" className="fill-chili" opacity={0.7} />
      <path d="M27 12c0-3 .5-5 2.5-7" {...line} className="stroke-grain" />
      <Leaf d="M29 8c5-5 11-5 15-1-4 5-10 5-15 1Z" />
    </>
  ),
  cabbage: (
    <>
      <path d="M24 6c5-3 10 0 11 4 6 1 9 7 7 12 2 6-1 12-6 13-2 5-8 7-12 5-4 2-10 0-12-5-5-1-8-7-6-13-2-5 1-11 7-12 1-4 6-7 11-4Z" className="fill-leaf" />
      <path d="M24 13c8 0 13 6 13 13s-6 13-13 13-13-6-13-13 5-13 13-13Z" className="fill-leaf-soft" />
      <path d="M24 38V18M24 33c-5-1-8-5-9-9M24 33c5-1 8-5 9-9M24 26c-3-1-5-3-6-6M24 26c3-1 5-3 6-6" {...line} strokeWidth={1.5} className="stroke-leaf" />
    </>
  ),
  guava: (
    <>
      <circle cx={18} cy={22} r={13} className="fill-leaf" />
      <path d="M18 9c-1-3 0-5 2-6" {...line} className="stroke-grain" />
      <Leaf d="M20 6c4-4 9-4 12-1-3 4-8 4-12 1Z" />
      <circle cx={31} cy={31} r={12.5} className="fill-leaf-soft stroke-leaf" strokeWidth={2} />
      <circle cx={31} cy={31} r={7} className="fill-chili" opacity={0.65} />
      {[[31, 27], [35, 30], [33.5, 34.5], [28.5, 34.5], [27, 30]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={1.1} className="fill-grain-soft" />)}
    </>
  ),
  beans: (
    <>
      <path d="M8 12c4 16 14 26 30 27 3 0 3-5 0-6C27 31 18 23 14 10c-1-3-7-2-6 2Z" className="fill-leaf" />
      <path d="M20 6c1 12 8 20 20 22 3 0 4-4 1-5-9-3-14-9-15-18-1-3-6-3-6 1Z" className="fill-leaf-soft stroke-leaf" strokeWidth={1.5} />
      {[[14, 19], [19, 26], [26, 32], [33, 35.5]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={2} className="fill-leaf-soft" opacity={0.8} />)}
      {[[25, 13], [29, 19], [35, 24]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={1.7} className="fill-leaf" />)}
    </>
  ),
  boro: (
    <>
      <path d="M24 30C21 22 16 15 10 10M24 30c-1-9-2-16-5-23M24 30V6M24 30c1-9 2-16 5-23M24 30c3-8 8-15 14-20M24 28c-3 5-5 10-9 15M24 28v16M24 28c3 5 5 10 9 15" {...line} strokeWidth={1.6} className="stroke-leaf" />
      {grains([[10, 10, -45], [14.5, 14, -40], [19, 8, -15], [20.5, 14, -12], [24, 6, 0], [24, 13, 0], [29, 8, 15], [27.5, 14, 12], [38, 10, 45], [33.5, 14, 40]])}
      <path d="M17.5 28.5h13v3.6h-13z" className="fill-grain" />
    </>
  ),
  tomato: (
    <g transform="translate(1.5 1) scale(1.88)">
      <path d={TOMATO_BODY} className="fill-chili" />
      <path d={TOMATO_CALYX} className="fill-leaf" />
      <path d="M5.9 14.4c-.5-2 .1-4 1.4-5" {...line} strokeWidth={1.1} className="stroke-grain-soft" />
    </g>
  ),
  jackfruit: (
    <>
      <path d="M24 9c10 0 15 8 15 17s-6 18-15 18S9 35 9 26 14 9 24 9Z" className="fill-leaf" />
      {[[18, 16], [24, 15], [30, 16], [14, 22], [20, 21.5], [27, 21.5], [33.5, 22], [14, 29], [20, 28], [27, 28], [33.5, 29], [17, 35], [24, 34.5], [31, 35], [24, 40]].map(([x, y]) => <path key={`${x}${y}`} d={`M${x} ${y - 1.7}l1.7 1.7-1.7 1.7-1.7-1.7Z`} className="fill-mustard" />)}
      <path d="M24 9c0-3 1-5 3-7" {...line} strokeWidth={2.6} className="stroke-grain" />
      <Leaf d="M26 6c5-4 11-3 14 1-5 3-10 3-14-1Z" />
    </>
  ),
  potato: (
    <>
      <path d="M31 9c8 2 12 9 10 16s-8 14-18 15S6 34 7 25c0-7 5-9 10-12s8-6 14-4Z" className="fill-grain" />
      <path d="M31 11c7 2 9 7 8 13-3-4-6-6-11-6-6 0-9 4-15 4-1 0-3 0-4 1 1-5 5-6 9-8 4-3 7-6 13-4Z" className="fill-mustard" opacity={0.45} />
      {[[17, 25], [25, 23], [32, 29], [21, 33], [35, 20]].map(([x, y]) => <path key={x} d={`M${x - 2} ${y}q2 2 4 0`} {...line} strokeWidth={1.5} className="stroke-canvas" />)}
    </>
  ),
  pineapple: (
    <>
      <path d="M24 17C18 14 14 9 13 5c4 1 6 3 7 5-1-3 0-6 4-9 4 3 5 6 4 9 1-2 3-4 7-5-1 4-5 9-11 12Z" className="fill-leaf" />
      <path d="M24 16c8 0 12 6 12 14s-5 15-12 15-12-7-12-15 4-14 12-14Z" className="fill-mustard" />
      <path d="M15 21l17 19M13 28l13 16M20 17l16 17M33 21 16 40M35 28 22 44M28 17 12 34" {...line} strokeWidth={1.2} className="stroke-grain" />
    </>
  ),
  aman: (
    <>
      <path d="M12 45c2-14 5-27 15-34 6-4 12-2 13 6" {...line} className="stroke-leaf" />
      <Leaf d="M13 38c-6-4-9-11-8-20 6 5 9 12 8 20Z" />
      {grains([[24, 11, 60], [29, 7.5, 75], [28, 14.5, 25], [33.5, 13, 10], [35, 6.5, 100], [38, 18, 0], [42, 13, -25], [40, 25, 5], [43.5, 21, -10], [35, 20, 15], [36.5, 27, 12]])}
    </>
  ),
  jaggery: (
    <>
      <path d="M17 13h14v5c7 3 10 8 10 14 0 8-7 13-17 13S7 40 7 32c0-6 3-11 10-14v-5Z" className="fill-grain" />
      <path d="M14.5 10h19v4.5h-19z" className="fill-mustard" />
      <path d="M12 29c1-4 4-7 8-8" {...line} className="stroke-mustard" />
      <path d="M16 10C16 3 32 3 32 10" {...line} strokeWidth={1.6} className="stroke-ink" />
      <path d="M28 14.5c0 6 1 7 1 11a2.6 2.6 0 0 0 5 0c0-4-2-5-2-11Z" className="fill-mustard" />
    </>
  ),
  watermelon: (
    <>
      <path d="M4 17a20 20 0 0 0 40 0Z" transform="rotate(-12 24 20) translate(0 2)" className="fill-leaf" />
      <path d="M7 17a17 17 0 0 0 34 0Z" transform="rotate(-12 24 20) translate(0 2)" className="fill-leaf-soft" />
      <path d="M9 17a15 15 0 0 0 30 0Z" transform="rotate(-12 24 20) translate(0 2)" className="fill-chili" />
      {[[16, 24], [24, 22.5], [32, 21], [20, 29.5], [28.5, 28], [25, 34]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx={1.2} ry={2} className="fill-night" />)}
    </>
  ),
  amra: (
    <>
      <path d="M24 4c-1 7-5 11-9 15M24 4c1 8 4 12 9 17M24 4v20" {...line} className="stroke-grain" />
      <Leaf d="M24 5c-6-3-12-2-16 3 7 3 12 2 16-3ZM24 5c6-3 12-2 16 3-7 3-12 2-16-3Z" />
      <ellipse cx={14} cy={27} rx={7.5} ry={9.5} className="fill-leaf" />
      <ellipse cx={34} cy={29} rx={7.5} ry={9.5} className="fill-leaf" />
      <ellipse cx={24} cy={34} rx={8} ry={10} className="fill-leaf-soft stroke-leaf" strokeWidth={1.6} />
      <path d="M20 32c0-3 1-4 3-5" {...line} className="stroke-leaf" />
    </>
  ),
  mustard: (
    <>
      <path d="M24 46C24 36 25 28 24 20M24 36c-5 0-8-2-10-6M24.5 30c4 0 7-2 9-6" {...line} className="stroke-leaf" />
      {[[24, 13, 1.15], [11.5, 24, 0.75], [36.5, 20, 0.8]].map(([x, y, k]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
          {[45, 135, 225, 315].map((r) => <ellipse key={r} cx={0} cy={-5.5} rx={4} ry={5.2} transform={`rotate(${r})`} className="fill-mustard stroke-grain" strokeWidth={0.7} />)}
          <circle r={2.2} className="fill-grain" />
        </g>
      ))}
    </>
  ),
  onion: (
    <>
      <path d="M24 14c2 5 16 7 16 18 0 7-7 11-16 11S8 39 8 32c0-11 14-13 16-18Z" className="fill-chili" />
      <path d="M24 16c-3 6-9 9-9 16 0 5 3 9 6 11M24 16c3 6 9 9 9 16 0 5-3 9-6 11M24 16v27" {...line} strokeWidth={1.3} className="stroke-chili-soft" />
      <path d="M24 15c-1-4-4-7-6-11M24 15V3M24 15c1-4 4-6 7-9" {...line} strokeWidth={2.4} className="stroke-leaf" />
      <path d="M20 43c0 2-1 3-2 3M24 43v3M28 43c0 2 1 3 2 3" {...line} strokeWidth={1.2} className="stroke-grain" />
    </>
  ),
  litchi: (
    <>
      <path d="M24 5c-1 6-6 9-9 12M24 5c1 6 6 9 9 13M24 5v20" {...line} className="stroke-grain" />
      <Leaf d="M24 7C18 3 12 4 8 9c7 3 12 2 16-2ZM25 7c5-5 12-5 16-1-5 5-11 5-16 1Z" />
      {[[14, 25], [34, 26], [24, 34]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r={9.2} className="fill-chili stroke-canvas" strokeWidth={1} />
          {[[-4, -3], [0, -5], [4, -3], [-5.5, 1.5], [-1.8, 0], [2.2, 0], [5.5, 1.5], [-3, 4.5], [1, 4.5]].map(([a, b]) => <circle key={`${a}${b}`} cx={a} cy={b} r={0.9} className="fill-chili-soft" />)}
        </g>
      ))}
    </>
  ),
  jute: (
    <>
      <path d="M16 45 20 5M24 45V3M32 45 28 5" {...line} strokeWidth={2.2} className="stroke-grain" />
      <path d="M19 14c-5-1-9 0-13 4 5 2 10 1 13-4ZM18 23c-5 0-8 2-11 6 5 1 9-1 11-6ZM29 14c5-1 9 0 13 4-5 2-10 1-13-4ZM30 23c5 0 8 2 11 6-5 1-9-1-11-6ZM24 8c-2-3-2-5 0-8 2 3 2 5 0 8Z" className="fill-leaf" />
      <path d="M14.5 33h19v4.5h-19z" className="fill-mustard" />
    </>
  )
};

export const CropArt = ({ id }: { id: string }) => <>{ART[id]}</>;
