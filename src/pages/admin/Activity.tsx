/* Who did what, newest first, in days. */
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Choices, SearchBox, TONE_FILL } from '../../components/admin/kit';
import { matches, plain, wordsIn } from '../../components/admin/find';
import { lotTitle } from '../../components/market/names';
import { personText } from '../../components/portal/roles';
import { translateRole, useLanguage } from '../../context/LanguageContext';
import { EmptyState } from '../../ui';
import { formatDate, formatNumber, toBanglaDigits } from '../../utils/formatters';
import { Head } from './Head';
import { activityText, activityTone, detailText } from './labels';
import { useDesk, useParam, type ActivityLine } from './state';
import { localIso, moment } from './when';

const GROUPS: [key: string, en: string, bn: string, match: RegExp][] = [
  ['orders', 'Orders', 'অর্ডার', /^ORDER|PAYMENT/],
  ['trucks', 'Trucks', 'ট্রাক', /TRUCK|SHIPMENT|REEFER|STOP|TEMP/],
  ['stock', 'Stock', 'মজুত', /LOT|STOCK|BATCH|PRODUCT|CATEGORY|WAREHOUSE/],
  ['members', 'Members', 'সদস্য', /MEMBER|USER|LOGIN|PASSWORD|PROFILE/]
];
const FIRST = 40;

export default function Activity() {
  const { language, tr } = useLanguage();
  const { activity } = useDesk();
  const [show, setShow] = useParam('show', 'all');
  const [q, setQ] = useParam('q');
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(FIRST);
  const words = wordsIn(q);
  const matching = activity.filter((a) => matches(words, plain([a.actor, personText(a.actor, 'bn'), a.target, lotTitle(a.target, 'bn'), activityText(a.action, 'en'), activityText(a.action, 'bn'), ...Object.values(a.details ?? {})].join(' '))));
  const inGroup = (a: ActivityLine, key: string) => key === 'all' || GROUPS.find((g) => g[0] === key)?.[3].test(a.action);
  const rows = matching.filter((a) => inGroup(a, show));

  const days = new Map<string, ActivityLine[]>();
  for (const a of rows.slice(0, limit)) {
    const d = moment(a.at);
    const key = Number.isNaN(d.getTime()) ? '' : localIso(d).slice(0, 10);
    days.set(key, [...(days.get(key) ?? []), a]);
  }
  const today = localIso(new Date()).slice(0, 10);
  const yesterday = localIso(new Date(Date.now() - 86_400_000)).slice(0, 10);
  const dayName = (key: string) => (key === today ? tr('Today', 'আজ') : key === yesterday ? tr('Yesterday', 'গতকাল') : key ? formatDate(key, language) : tr('No date', 'তারিখ নেই'));
  const time = (at: string) => { const t = localIso(moment(at)).slice(11); return language === 'bn' ? toBanglaDigits(t) : t; };

  return (
    <>
      <Head title={tr('Activity', 'কার্যক্রম')} lead={tr('Every change made in the console and the portals, with who made it.', 'কনসোল ও পোর্টালে করা প্রতিটি পরিবর্তন, কে করেছেন তাসহ।')} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} label={tr('Person, order, lot or code', 'ব্যক্তি, অর্ডার, লট বা কোড')} />
        <Choices label={tr('Filter activity', 'কার্যক্রম বাছুন')} value={show} onChange={(k) => { setShow(k); setLimit(FIRST); }} items={[{ key: 'all', label: tr('All', 'সব'), count: matching.length }, ...GROUPS.map(([key, en, bn]) => ({ key, label: tr(en, bn), count: matching.filter((a) => inGroup(a, key)).length }))]} />
      </div>
      {rows.length ? (
        <div className="space-y-3">
          {[...days].map(([key, lines]) => (
            <section key={key} className="rounded-xl border border-line bg-surface">
              <h2 className="label border-b border-line px-4 py-3">{dayName(key)}</h2>
              <ol className="divide-y divide-line">
                {lines.map((a) => {
                  const details = Object.entries(a.details ?? {}).filter(([, v]) => v !== null && v !== '' && typeof v !== 'object');
                  const on = open === a.key;
                  const line = (
                    <>
                      <time dateTime={a.at} className="pt-0.5 font-mono text-xs text-ink-3">{time(a.at)}</time>
                      <span aria-hidden className={`mt-1.5 size-2 ${TONE_FILL[activityTone(a.action)]}`} />
                      <span className="min-w-0"><span className="font-semibold">{activityText(a.action, language)}</span> <span className="break-words text-ink-2">{a.target}</span><span className="block text-sm text-ink-3">{a.actor}{a.role && a.role !== 'system' ? `, ${translateRole(a.role, language)}` : ''}</span></span>
                    </>
                  );
                  const grid = 'grid w-full grid-cols-[3rem_0.5rem_minmax(0,1fr)_1rem] items-start gap-3 px-4 py-3 text-left';
                  return (
                    <li key={a.key}>
                      {details.length ? <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : a.key)} className={`rounded-lg ${grid} hover:bg-sunken/50`}>{line}<ChevronDown aria-hidden className={`mt-1 size-4 text-ink-3 transition-transform ${on ? 'rotate-180' : ''}`} strokeWidth={1.6} /></button> : <div className={grid}>{line}</div>}
                      {on && (
                        <dl className="mb-4 ml-[5.75rem] mr-4 grid gap-x-8 gap-y-1 border-l-2 border-line pl-4 text-sm sm:grid-cols-2">
                          {details.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-ink-3">{detailText(k, language)}</dt><dd className="min-w-0 break-words font-medium">{language === 'bn' ? toBanglaDigits(String(v)) : String(v)}</dd></div>)}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {rows.length > limit && <button type="button" onClick={() => setLimit(limit + FIRST)} className="agri-btn agri-btn-secondary w-full">{tr(`Show ${Math.min(FIRST, rows.length - limit)} more`, `আরও ${formatNumber(Math.min(FIRST, rows.length - limit), 'bn')}টি দেখুন`)}</button>}
        </div>
      ) : <EmptyState title={tr('Nothing here', 'এখানে কিছু নেই')}>{q ? tr(`Nothing matches “${q}”.`, `“${q}” মেলেনি।`) : tr('Changes appear here as they are made.', 'পরিবর্তন হলে এখানে দেখা যাবে।')}</EmptyState>}
    </>
  );
}
