import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { lotTitle, placeText } from '../../components/market/names';
import { districtName, districtOf, placeXY } from '../../components/market/places';
import CountryMap, { MapLabel, Truck, useScale } from '../../components/network/CountryMap';
import { along, at, dist, linePath, stopFor, type Pt } from '../../components/network/geo';
import { etaText, progressOf, routeOf, RUN_STATUS, goodsName, type Run } from '../../components/network/run';
import { useRecords } from '../../components/portal/records';
import { useLanguage } from '../../context/LanguageContext';
import { offlineDb } from '../../lib/offlineDb';
import { isWarm } from '../../lib/orderFlow';
import { INITIAL_LOGISTICS, INITIAL_PRODUCTS, INITIAL_WAREHOUSES, type ProductItem, type WarehouseItem } from '../../mockData';
import { usePageTitle } from '../../ui/hooks';
import { formatCurrency, formatNumber, formatUnit, toBanglaDigits } from '../../utils/formatters';

type Hub = WarehouseItem & { xy: Pt; lots: ProductItem[]; districts: { name: string; xy: Pt; lots: number }[]; runs: Run[] };

const REGION_BN: Record<string, string> = { Dhaka: 'ঢাকা', Rajshahi: 'রাজশাহী', Bogura: 'বগুড়া', Chattogram: 'চট্টগ্রাম', Sylhet: 'সিলেট' };

/** Each growing district belongs to the hub nearest to it. */
function build(warehouses: WarehouseItem[], lots: ProductItem[], runs: Run[]): Hub[] {
  const hubs: Hub[] = warehouses.flatMap((w) => {
    const stop = stopFor(w.region) ?? stopFor(w.address);
    return stop ? [{ ...w, xy: at(stop), lots: [], districts: [], runs: runs.filter((r) => (r.originHub === w.name || r.destinationHub === w.name) && r.status !== 'delivered') }] : [];
  });
  if (!hubs.length) return hubs;
  for (const lot of lots) {
    const xy = placeXY(lot.farmLocation), name = districtOf(lot.farmLocation);
    if (!xy || !name) continue;
    const hub = hubs.reduce((a, b) => (dist(a.xy, xy) <= dist(b.xy, xy) ? a : b));
    hub.lots.push(lot);
    const d = hub.districts.find((q) => q.name === name);
    if (d) d.lots += 1;
    else hub.districts.push({ name, xy, lots: 1 });
  }
  return hubs;
}

export default function NetworkPage() {
  const { language, tr } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [over, setOver] = useState<string | null>(null);
  const [show, setShow] = useState({ growers: true, trucks: true });
  const navigate = useNavigate();
  usePageTitle(tr('Hubs and routes', 'হাব ও রুট'));

  const saved = useRecords(async () => {
    const [warehouses, lots, runs] = await Promise.all([offlineDb.warehouses.toArray(), offlineDb.products.toArray(), offlineDb.shipments.toArray()]);
    return { warehouses, lots, runs: runs as Run[] };
  });
  const data = saved && !(saved instanceof Error) ? saved : { warehouses: INITIAL_WAREHOUSES, lots: INITIAL_PRODUCTS, runs: INITIAL_LOGISTICS as Run[] };
  const hubs = useMemo(() => build(data.warehouses, data.lots.filter((l) => l.status !== 'archived' && l.quantityAvailable > 0), data.runs), [data.warehouses, data.lots, data.runs]);
  const moving = data.runs.filter((r) => r.status !== 'delivered');
  const hub = hubs.find((h) => h.code === params.get('hub'));
  const pick = (code: string | null) => {
    const next = new URLSearchParams(params);
    if (code) next.set('hub', code);
    else next.delete('hub');
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const n = (v: number) => formatNumber(Math.round(v), language);
  const districts = hubs.reduce((a, h) => a + h.districts.length, 0);
  const capacity = hubs.reduce((a, h) => a + h.capacityTons, 0), used = hubs.reduce((a, h) => a + h.occupiedTons, 0);
  const region = (h: Hub) => (language === 'bn' ? REGION_BN[h.region] ?? h.region : h.region);
  const focus = hub ? [hub.xy, ...hub.districts.map((d) => d.xy)] : undefined;

  return (
    <div data-theme="dark" className="bg-canvas text-ink lg:grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="relative h-[29rem] border-b border-line sm:h-[36rem] lg:sticky lg:top-16 lg:order-2 lg:h-[calc(100dvh-4rem)] lg:border-b-0 lg:border-l">
        <CountryMap className="size-full" focus={focus} pad={{ top: hub ? 70 : 28, bottom: 74, left: 30, right: hub ? 96 : 30 }} label={tr('Map of hubs, growing districts and trucks', 'হাব, ফসলের জেলা ও ট্রাকের মানচিত্র')} onBackground={() => pick(null)}>
          {hubs.map((h) => <Growers key={h.code} hub={h} on={h === hub} dim={(!!hub && h !== hub) || !show.growers} />)}
          {show.trucks && moving.map((r) => <Moving key={r.trackingCode} run={r} dim={!!hub && !hub.runs.includes(r)} onOpen={() => navigate(`/track/${r.trackingCode}`)} />)}
          {hubs.map((h) => <HubMark key={h.code} hub={h} name={region(h)} on={h === hub || over === h.code} dim={!!hub && h !== hub} onOver={setOver} onPick={() => pick(h === hub ? null : h.code)} used={tr(`${h.occupiedTons} of ${h.capacityTons} tonnes`, `${n(h.capacityTons)} টনের ${n(h.occupiedTons)}`)} />)}
        </CountryMap>
        <div className="absolute bottom-4 left-4 flex flex-wrap gap-px bg-line p-px sm:left-6">
          {([['growers', tr('Growing districts', 'ফসলের জেলা'), 'bg-leaf'], ['trucks', tr('Trucks', 'ট্রাক'), 'bg-mustard']] as const).map(([key, label, dot]) => (
            <button key={key} type="button" aria-pressed={show[key]} onClick={() => setShow({ ...show, [key]: !show[key] })} className={`flex min-h-11 items-center gap-2 bg-canvas px-3 text-sm font-semibold transition-colors hover:bg-sunken ${show[key] ? '' : 'text-ink-3 line-through'}`}>
              <span aria-hidden className={`size-2 rounded-full ${show[key] ? dot : 'bg-line'}`} />{label}
            </button>
          ))}
        </div>
        {hub && <button type="button" onClick={() => pick(null)} className="agri-btn agri-btn-secondary agri-btn-sm absolute right-4 top-4 min-h-11! bg-canvas!">{tr('Whole country', 'পুরো দেশ')}</button>}
      </div>

      <div className="px-4 py-10 sm:px-8 lg:order-1 lg:px-12 lg:py-14">
        {hub ? (
          <HubDetail hub={hub} name={placeText(hub.name, language)} back={() => pick(null)} />
        ) : (
          <>
            <h1 className="display text-balance text-[clamp(2.6rem,5vw,4.4rem)]">{tr('Between the field', 'মাঠ আর দোকানের মাঝে')} <em className="text-mustard">{tr('and the shop', 'হিমাগার')}</em></h1>
            <p className="mt-5 max-w-lg text-[1.05rem] leading-relaxed text-ink-2">
              {tr(`${hubs.length} cold hubs serve growers in ${districts} districts. Press one, here or on the map, to see how full it is and what is grown nearby.`, `${n(hubs.length)}টি হিমাগার ${n(districts)} জেলার চাষিদের সেবা দেয়। এখানে বা মানচিত্রে একটিতে চাপ দিলে দেখবেন কতটা ভরা আর কাছে কী ফলে।`)}
            </p>
            <ul className="mt-8 border-t border-line">
              {hubs.map((h) => {
                const full = h.occupiedTons / h.capacityTons;
                return (
                  <li key={h.code} className="border-b border-line">
                    <button type="button" onClick={() => { pick(h.code); window.scrollTo({ top: 0 }); }} onPointerEnter={() => setOver(h.code)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(h.code)} onBlur={() => setOver(null)} className={`block w-full py-4 text-left transition-colors ${over === h.code ? 'bg-surface' : ''}`}>
                      <span className="flex items-baseline justify-between gap-4">
                        <span className={`display text-2xl transition-colors sm:text-3xl ${over === h.code ? 'text-mustard' : ''}`}>{region(h)}</span>
                        <span className="font-mono text-sm text-ink-2">{h.status === 'maintenance' ? tr('Under repair', 'মেরামত চলছে') : `${n(full * 100)}% ${tr('full', 'ভরা')}`}</span>
                      </span>
                      <Bar full={full} />
                      <span className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-ink-3">
                        <span>{placeText(h.name, language)}</span>
                        <span>{language === 'bn' ? toBanglaDigits(h.tempRangeCelsius) : h.tempRangeCelsius.replace(' - ', ' to ')}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 text-sm text-ink-3">{tr(`${n(used)} of ${n(capacity)} tonnes in use across all hubs, ${moving.length} trucks booked or on the road.`, `সব হাব মিলিয়ে ${n(capacity)} টনের ${n(used)} টন ব্যবহার হচ্ছে, ${n(moving.length)}টি ট্রাক ঠিক করা বা পথে।`)}</p>
          </>
        )}
      </div>
    </div>
  );
}

function Bar({ full }: { full: number }) {
  return (
    <span aria-hidden className="mt-2.5 block h-1.5 overflow-hidden bg-sunken">
      <span className={`block h-full origin-left transition-transform duration-700 ${full > 0.8 ? 'bg-chili' : 'bg-leaf'}`} style={{ transform: `scaleX(${Math.min(1, full)})` }} />
    </span>
  );
}

function HubDetail({ hub, name, back }: { hub: Hub; name: string; back: () => void }) {
  const { language, tr } = useLanguage();
  const [all, setAll] = useState(false);
  const n = (v: number) => formatNumber(Math.round(v), language);
  const full = hub.occupiedTons / hub.capacityTons, free = hub.capacityTons - hub.occupiedTons;
  const lots = [...hub.lots].sort((a, b) => b.quantityAvailable - a.quantityAvailable);
  const unit = (u: string) => formatUnit(u, language);
  return (
    <div key={hub.code}>
      <button type="button" onClick={back} className="-ml-1 mb-6 inline-flex min-h-11 items-center gap-2 font-semibold text-ink-2 hover:text-mustard"><ArrowLeft className="size-4" strokeWidth={1.75} />{tr('All hubs', 'সব হাব')}</button>
      <h1 className="display text-balance text-[clamp(2.2rem,4vw,3.4rem)]">{name}</h1>
      <p className="mt-3 text-ink-2">{hub.address}</p>

      <div className="mt-8 border-y border-line py-5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="display text-5xl">{n(hub.occupiedTons)} <span className="text-2xl text-ink-2">{tr(`of ${n(hub.capacityTons)} tonnes`, `টন, মোট ${n(hub.capacityTons)}`)}</span></span>
          <span className={full > 0.8 ? 'font-semibold text-chili' : 'text-ink-2'}>{hub.status === 'maintenance' ? tr('Under repair', 'মেরামত চলছে') : full > 0.8 ? tr('Nearly full', 'প্রায় ভরা') : tr(`Room for ${n(free)} tonnes`, `আরও ${n(free)} টনের জায়গা`)}</span>
        </p>
        <Bar full={full} />
        <p className="mt-4 flex justify-between gap-4"><span className="text-ink-3">{tr('Kept at', 'তাপমাত্রা')}</span><span className="font-mono">{language === 'bn' ? toBanglaDigits(hub.tempRangeCelsius) : hub.tempRangeCelsius.replace(' - ', ' to ')}</span></p>
      </div>

      {hub.runs.length > 0 && (
        <section className="mt-9">
          <h2 className="display text-2xl">{tr('Trucks in and out', 'আসা-যাওয়ার ট্রাক')}</h2>
          <ul className="mt-3 border-t border-line">
            {hub.runs.map((r) => (
              <li key={r.trackingCode} className="border-b border-line">
                <Link to={`/track/${r.trackingCode}`} className="group flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-3">
                  <span>
                    <span className="block font-semibold group-hover:text-mustard">{goodsName(r.product, language)}</span>
                    <span className="text-sm text-ink-3">{r.originHub === hub.name ? tr('To', 'যাচ্ছে') : tr('From', 'আসছে')} {placeText(r.originHub === hub.name ? r.destinationHub : r.originHub, language)}</span>
                  </span>
                  <span className={`text-sm ${isWarm(r) || r.status === 'delayed' ? 'text-chili' : 'text-ink-2'}`}>{tr(...RUN_STATUS[r.status])}, {etaText(r, language)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-9">
        <h2 className="display text-2xl">{tr('Grown nearby', 'কাছাকাছি ফলানো')}</h2>
        <p className="mt-1 text-ink-2">
          {lots.length
            ? tr(`${lots.length} lots on sale from ${hub.districts.map((d) => d.name).join(', ')}, the districts nearest this hub.`, `${hub.districts.map((d) => districtName(d.name, 'bn')).join(', ')}: এই হাবের কাছের জেলা থেকে ${n(lots.length)}টি লট বিক্রি হচ্ছে।`)
            : tr('No lots on sale from the districts nearest this hub right now.', 'এই হাবের কাছের জেলা থেকে এখন কোনো লট বিক্রিতে নেই।')}
        </p>
        {lots.length > 0 && (
          <ul className="mt-3 border-t border-line">
            {(all ? lots : lots.slice(0, 5)).map((l) => (
              <li key={l.id} className="border-b border-line">
                <Link to={`/marketplace/${l.batchNumber}`} className="group flex min-h-14 items-center justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <span className="block font-semibold group-hover:text-mustard">{lotTitle(l.title, language)}</span>
                    <span className="text-sm text-ink-3">{districtName(districtOf(l.farmLocation)!, language)}, {n(l.quantityAvailable)} {unit(l.unitType)}</span>
                  </span>
                  <span className="shrink-0 font-mono text-sm">{formatCurrency(l.unitPrice, language)}<span className="text-ink-3">/{unit(l.unitType)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {lots.length > 5 && !all && <button type="button" onClick={() => setAll(true)} className="agri-btn agri-btn-secondary">{tr(`Show all ${lots.length}`, `সব ${n(lots.length)}টি দেখুন`)}</button>}
          <Link to="/marketplace" className="agri-btn agri-btn-accent">{tr('Open the market', 'বাজার খুলুন')}</Link>
        </div>
      </section>
    </div>
  );
}

function Growers({ hub, on, dim }: { hub: Hub; on: boolean; dim: boolean }) {
  const k = useScale();
  const { language } = useLanguage();
  return (
    <g opacity={dim ? 0.12 : 1} style={{ transition: 'opacity .4s' }} pointerEvents="none">
      {hub.districts.map((d) => (
        <g key={d.name}>
          <line x1={hub.xy[0]} y1={hub.xy[1]} x2={d.xy[0]} y2={d.xy[1]} stroke="var(--leaf)" strokeWidth={(on ? 1.6 : 1) * k} opacity={on ? 0.8 : 0.4} />
          <circle cx={d.xy[0]} cy={d.xy[1]} r={(2.5 + Math.sqrt(d.lots)) * k} fill="var(--leaf)" />
          {on && dist(d.xy, hub.xy) > 14 * k && <MapLabel x={d.xy[0]} y={d.xy[1]} dx={10} dy={4} size={13} tone="var(--ink-2)" weight={500}>{districtName(d.name, language)}</MapLabel>}
        </g>
      ))}
    </g>
  );
}

function Moving({ run, dim, onOpen }: { run: Run; dim: boolean; onOpen: () => void }) {
  const k = useScale();
  const route = useMemo(() => routeOf(run), [run.originHub, run.destinationHub]);
  const p = along(route, progressOf(run, route)), tone = isWarm(run) ? 'var(--chili)' : 'var(--color-mustard)';
  if (route.pts.length < 2) return null;
  return (
    <g opacity={dim ? 0.15 : 1} style={{ transition: 'opacity .4s' }} onClick={onOpen} className="cursor-pointer">
      <path d={linePath(route.pts)} fill="none" stroke={tone} strokeWidth={2.2 * k} className="flow" style={{ strokeDasharray: `${3 * k} ${9 * k}` }} />
      <circle cx={p.x} cy={p.y} r={20 * k} fill="transparent" />
      {run.status !== 'assigned' && <Truck {...p} tone={tone} />}
    </g>
  );
}

/** A hub is a circle the size of its capacity, filled up to what it holds. */
function HubMark({ hub, name, used, on, dim, onOver, onPick }: { hub: Hub; name: string; used: string; on: boolean; dim: boolean; onOver: (c: string | null) => void; onPick: () => void }) {
  const k = useScale();
  const small = k > 1.35; // a phone, showing the whole country
  const [x, y] = hub.xy, r = (small ? 7 + Math.sqrt(hub.capacityTons) * 0.24 : 9 + Math.sqrt(hub.capacityTons) * 0.42) * k, full = Math.min(1, hub.occupiedTons / hub.capacityTons);
  const level = r - 2 * r * full, half = Math.sqrt(Math.max(0, r * r - level * level));
  const left = x > 560;
  // On a phone the names of the northern hubs sit above and Rajshahi's below, so none of them touch.
  const place = small && hub.region !== 'Dhaka' && hub.region !== 'Chattogram' ? (hub.region === 'Rajshahi' ? { x: 0, y: r, dx: 0, dy: 16, anchor: 'middle' as const } : { x: 0, y: -r, dx: 0, dy: -7, anchor: 'middle' as const }) : { x: left ? -r : r, y: 0, dx: left ? -9 : 9, dy: small ? 5 : -1, anchor: left ? ('end' as const) : ('start' as const) };
  return (
    <g transform={`translate(${x} ${y})`} opacity={dim ? 0.35 : 1} style={{ transition: 'opacity .4s' }} role="button" tabIndex={0} aria-label={`${name} ${used}`} aria-pressed={on} className="cursor-pointer outline-none [&:focus-visible>circle:first-of-type]:stroke-mustard" onPointerEnter={() => onOver(hub.code)} onPointerLeave={() => onOver(null)} onFocus={() => onOver(hub.code)} onBlur={() => onOver(null)} onClick={onPick} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick())}>
      <circle r={r + 9 * k} fill={on ? 'var(--color-mustard)' : 'transparent'} fillOpacity="0.16" stroke="transparent" strokeWidth={2 * k} />
      <circle r={r} fill="var(--canvas)" stroke={on ? 'var(--color-mustard)' : 'var(--ink)'} strokeWidth={1.8 * k} />
      <path d={`M${-half},${level}A${r},${r} 0 ${full > 0.5 ? 1 : 0} 0 ${half},${level}Z`} fill={full > 0.8 ? 'var(--chili)' : 'var(--color-mustard)'} opacity={on ? 1 : 0.85} />
      <circle r={Math.max(r, 22 * k)} fill="transparent" />
      <MapLabel hit {...place} size={small ? 14 : 16} tone={on ? 'var(--color-mustard)' : 'var(--ink)'}>{name}</MapLabel>
      {/* the space keeps the two labels apart when they are read as one */}
      {' '}
      {!small && <MapLabel hit {...place} dy={15} size={12} weight={400} tone="var(--ink-2)">{used}</MapLabel>}
    </g>
  );
}
