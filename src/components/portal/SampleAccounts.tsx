/* The three sample people, placed where they are in the country. Press one and you are signed in as them. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { INITIAL_LOGISTICS } from '../../mockData';
import CountryMap, { MapLabel, Truck, useScale } from '../network/CountryMap';
import { along, at, linePath, type Pt } from '../network/geo';
import { routeOf } from '../network/run';
import { ROLES, pathOf, personText, sampleOf, type Role } from './roles';

const RUN = INITIAL_LOGISTICS[0];
const ROUTE = routeOf(RUN);
const TRUCK = along(ROUTE, 0.62);
const SPOT: Record<Role, Pt> = { farmer: at('rajshahi'), buyer: at('dhaka'), supplier: [TRUCK.x, TRUCK.y] };

export default function SampleAccounts({ next, heading }: { next?: string | null; heading?: React.ReactNode }) {
  const { tr, language } = useLanguage();
  const { loginDemoRole } = useAuth();
  const navigate = useNavigate();
  const [on, setOn] = useState<Role | null>(null);

  const words: Record<Role, { go: string; who: string }> = {
    farmer: { go: tr('Try it as a farmer', 'কৃষক হয়ে দেখুন'), who: tr('lists guava from Rajshahi', 'রাজশাহী থেকে পেয়ারা বিক্রি করেন') },
    buyer: { go: tr('Try it as a buyer', 'ক্রেতা হয়ে দেখুন'), who: tr('buys tomatoes for shops in Dhaka', 'ঢাকার দোকানের জন্য টমেটো কেনেন') },
    supplier: { go: tr('Try it as a carrier', 'পরিবহনকারী হয়ে দেখুন'), who: tr('drives a cold truck from Bogura', 'বগুড়া থেকে ঠান্ডা ট্রাক চালান') }
  };
  const enter = (role: Role) => {
    loginDemoRole(role);
    navigate(next || pathOf(role), { replace: true });
  };

  return (
    <section data-theme="dark" aria-labelledby="sample-h" className="flex min-h-0 flex-col bg-canvas text-ink">
      <CountryMap label={tr('Where the three sample accounts are', 'তিনটি নমুনা অ্যাকাউন্ট কোথায়')} className="h-[19rem] sm:h-[24rem] lg:h-auto lg:min-h-[20rem] lg:flex-1" focus={[at('rangpur'), at('rajshahi'), at('sylhet'), at('chattogram')]} pad={{ top: 28, bottom: 20, left: 40, right: 40 }}>
        <Pins on={on} setOn={setOn} enter={enter} names={(r) => personText(sampleOf(r).full_name, language)} />
      </CountryMap>
      <div className="border-t border-line px-4 pb-8 pt-7 sm:px-8 lg:px-12 lg:pb-10">
        <h2 id="sample-h" className="display text-3xl">{heading ?? tr('Or look around first', 'আগে ঘুরে দেখুন')}</h2>
        <p className="mt-2 max-w-lg text-ink-2">{tr('Three sample accounts, no password. Whatever you change stays in this browser.', 'তিনটি নমুনা অ্যাকাউন্ট, পাসওয়ার্ড লাগে না। যা বদলাবেন তা শুধু এই ব্রাউজারে থাকবে।')}</p>
        <ul className="mt-5 border-t border-line">
          {ROLES.map((r) => (
            <li key={r} className="border-b border-line">
              <button type="button" onClick={() => enter(r)} onPointerEnter={() => setOn(r)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(r)} onBlur={() => setOn(null)} className="group grid min-h-16 w-full grid-cols-[1fr_auto] items-center gap-4 py-3 text-left">
                <span className="min-w-0">
                  <span className="block font-semibold transition-colors group-hover:text-mustard">{words[r].go}</span>
                  <span className="mt-0.5 block text-sm text-ink-3">{personText(sampleOf(r).full_name, language)} {words[r].who}</span>
                </span>
                <span className="label text-ink-3 transition-colors group-hover:text-mustard">{tr('Sample account', 'নমুনা অ্যাকাউন্ট')}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Pins({ on, setOn, enter, names }: { on: Role | null; setOn: (r: Role | null) => void; enter: (r: Role) => void; names: (r: Role) => string }) {
  const k = useScale();
  return (
    <g>
      <path d={linePath(ROUTE.pts)} fill="none" stroke="var(--color-mustard)" strokeWidth={2 * k} className="flow" style={{ strokeDasharray: `${3 * k} ${9 * k}` }} />
      {ROLES.map((r) => {
        const [x, y] = SPOT[r], hot = on === r;
        return (
          <g key={r} className="cursor-pointer" onPointerEnter={() => setOn(r)} onPointerLeave={() => setOn(null)} onClick={() => enter(r)}>
            <circle cx={x} cy={y} r={24 * k} fill="transparent" />
            <circle cx={x} cy={y} r={(hot ? 20 : 13) * k} fill="var(--color-mustard)" opacity={hot ? 0.28 : 0.16} style={{ transition: 'r .25s' }} />
            {r === 'supplier' ? <Truck {...TRUCK} live={false} /> : <rect x={x - 5 * k} y={y - 5 * k} width={10 * k} height={10 * k} fill="var(--color-mustard)" stroke="var(--canvas)" strokeWidth={1.5 * k} />}
            <MapLabel x={x} y={y} dx={r === 'farmer' ? -16 : 18} dy={r === 'farmer' ? -14 : r === 'supplier' ? -12 : 18} anchor={r === 'farmer' ? 'start' : 'start'} size={14} tone={hot ? 'var(--color-mustard)' : 'var(--ink)'}>{names(r)}</MapLabel>
          </g>
        );
      })}
    </g>
  );
}
