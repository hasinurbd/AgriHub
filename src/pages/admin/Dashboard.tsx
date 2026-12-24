/* Today: what needs a person first, then where everything is. */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bars, Steps } from '../../components/admin/charts';
import { Kpi, Panel, TONE_FILL } from '../../components/admin/kit';
import { NeedList } from '../../components/admin/NeedList';
import { RunsMap } from '../../components/admin/RunsMap';
import { lotTitle } from '../../components/market/names';
import { useAuth } from '../../context/AuthContext';
import { translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { stockStatus } from '../../lib/orderFlow';
import { Chip } from '../../ui';
import { formatCurrency, formatNumber, formatQuantity } from '../../utils/formatters';
import { ago, compact } from './when';
import { activityText, activityTone, orderWords } from './labels';
import { needsOf, recordPath, shipmentTrouble } from './needs';
import { useDesk } from './state';

const FIRST = 6;
export default function Dashboard() {
  const { language, tr } = useLanguage();
  const { currentUser } = useAuth();
  const desk = useDesk();
  const { orders, shipments, products, categories, users, warehouses, activity, settings, inquiries } = desk;
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const needs = useMemo(() => needsOf(desk, language), [orders, shipments, products, users, inquiries, settings, language]);

  const open = orders.filter((o) => !['delivered', 'cancelled'].includes(o.orderStatus));
  const road = shipments.filter((s) => s.status !== 'delivered' && s.status !== 'assigned');
  const trouble = shipments.filter((s) => shipmentTrouble(s, settings.warmMargin)).length;
  const lots = products.filter((p) => p.status !== 'archived' && p.quantityAvailable > 0);
  const short = products.filter((p) => ['low_stock', 'out_of_stock'].includes(stockStatus(p.quantityAvailable, p.status, settings.lowStock))).length;
  const unchecked = users.filter((u) => !u.is_verified && u.role !== 'admin').length;
  const worth = (rows: typeof lots) => rows.reduce((sum, p) => sum + p.quantityAvailable * p.unitPrice, 0);
  const total = (rows: typeof orders) => rows.reduce((sum, o) => sum + o.totalAmount, 0);

  const stock = categories
    .map((c) => ({ c, lots: lots.filter((p) => p.category_id === c.id) }))
    .map(({ c, lots: mine }) => ({ c, mine, value: worth(mine) }))
    .sort((a, b) => b.value - a.value);

  const steps = (['placed', 'confirmed', 'processing', 'shipped'] as const).map((k) => {
    const mine = orders.filter((o) => o.orderStatus === k);
    return { key: k, label: orderWords.text(k, language), count: mine.length, text: formatNumber(mine.length, language), note: mine.length ? compact(total(mine), language) : tr('none', 'নেই'), onClick: () => navigate(`/admin/orders?status=${k}`) };
  });

  const hour = new Date().getHours();
  const hello = hour < 12 ? tr('Good morning', 'সুপ্রভাত') : hour < 17 ? tr('Good afternoon', 'শুভ অপরাহ্ন') : tr('Good evening', 'শুভ সন্ধ্যা');
  const n = formatNumber(needs.length, language);

  return (
    <div className="space-y-3">
      <h1 className="sr-only">{tr('Today', 'আজ')}</h1>
      <section aria-labelledby="needs" className="border border-line bg-surface">
        <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-4 py-4">
          <h2 id="needs" className="display text-[1.9rem] sm:text-[2.3rem]">
            {needs.length
              ? language === 'bn' ? <>{n}টি কাজ <em className="text-grain">এখন</em> আপনার অপেক্ষায়</> : <>{n} {needs.length === 1 ? 'thing needs' : 'things need'} you <em className="text-grain">now</em></>
              : tr('Nothing is waiting for you', 'আপনার জন্য কিছু অপেক্ষায় নেই')}
          </h2>
          <p className="text-sm text-ink-3">{hello}{currentUser?.is_demo ? '' : `, ${currentUser?.full_name}`}</p>
        </header>
        {needs.length ? <NeedList needs={all ? needs : needs.slice(0, FIRST)} /> : <p className="px-4 py-8 text-ink-2">{tr('Orders are confirmed, trucks are on time and cold, and every member is checked.', 'সব অর্ডার নিশ্চিত, ট্রাক সময়মতো ও ঠান্ডা আছে, সব সদস্য যাচাই করা।')}</p>}
        {needs.length > FIRST && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="min-h-11 w-full border-t border-line text-sm font-semibold text-ink-2 hover:bg-sunken hover:text-ink">
            {all ? tr('Show the first six', 'প্রথম ছয়টি দেখুন') : tr(`Show ${needs.length - FIRST} more`, `আরও ${formatNumber(needs.length - FIRST, 'bn')}টি দেখুন`)}
          </button>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label={tr('Open orders', 'চলমান অর্ডার')} value={open.length} sub={tr(`worth ${compact(total(open), 'en')}`, `মূল্য ${compact(total(open), 'bn')}`)} onClick={() => navigate('/admin/orders')} />
        <Kpi label={tr('On the road', 'পথে')} value={road.length} tone={trouble ? 'chili' : 'plain'} sub={trouble ? tr(`${trouble} late or warm`, `${formatNumber(trouble, 'bn')}টি দেরি বা গরম`) : tr('all on time and cold', 'সব সময়মতো ও ঠান্ডা')} onClick={() => navigate('/admin/logistics')} />
        <Kpi label={tr('Lots for sale', 'বিক্রির লট')} value={lots.length} tone={short ? 'grain' : 'plain'} sub={short ? tr(`${short} low or sold out`, `${formatNumber(short, 'bn')}টি কম বা শেষ`) : tr(`worth ${compact(worth(lots), 'en')}`, `মূল্য ${compact(worth(lots), 'bn')}`)} onClick={() => navigate('/admin/products')} />
        <Kpi label={tr('Members', 'সদস্য')} value={users.length} tone={unchecked ? 'river' : 'plain'} sub={unchecked ? tr(`${unchecked} to check`, `${formatNumber(unchecked, 'bn')} জন যাচাই বাকি`) : tr('all checked', 'সবাই যাচাই করা')} onClick={() => navigate('/admin/users')} />
      </div>

      <div className="grid gap-3 xl:grid-cols-12">
        <Panel flush className="xl:col-span-7" title={tr('Trucks', 'ট্রাক')} note={tr('Placed by their last stop', 'শেষ থামার জায়গা অনুযায়ী')}>
          <RunsMap shipments={shipments} warehouses={warehouses} margin={settings.warmMargin} onOpen={(s) => navigate(recordPath('logistics', s.trackingCode))} />
        </Panel>
        <Panel className="xl:col-span-5" title={tr('Orders by step', 'ধাপ অনুযায়ী অর্ডার')} note={tr(`${orders.filter((o) => o.orderStatus === 'delivered').length} delivered so far`, `এ পর্যন্ত পৌঁছেছে ${formatNumber(orders.filter((o) => o.orderStatus === 'delivered').length, 'bn')}টি`)}>
          <Steps data={steps} label={tr('Orders by step', 'ধাপ অনুযায়ী অর্ডার')} />
          <h3 className="label mb-1 mt-6 text-ink-3">{tr('Latest', 'সর্বশেষ')}</h3>
          <ul className="divide-y divide-line border-t border-line">
            {orders.slice(0, 3).map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => navigate(recordPath('orders', o.orderNumber))} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-sm hover:bg-sunken/50">
                  <span className="min-w-0"><span className="block truncate font-semibold">{o.buyerName}</span><span className="block truncate text-xs text-ink-3">{lotTitle(o.productTitle, language)}, {formatQuantity(o.quantity, o.unitType, language)}</span></span>
                  <Chip tone={orderWords.tone(o.orderStatus)}>{orderWords.text(o.orderStatus, language)}</Chip>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="xl:col-span-6" title={tr('Stock by category', 'ক্যাটাগরি অনুযায়ী মজুত')} note={tr('Value at today’s prices', 'আজকের দামে মূল্য')}>
          <Bars
            label={tr('Value of stock by category', 'ক্যাটাগরি অনুযায়ী মজুতের মূল্য')}
            data={stock.map(({ c, mine, value }) => ({ key: String(c.id), label: translateCategoryName(c.name, language), value, text: compact(value, language), more: [formatCurrency(Math.round(value), language), tr(`${mine.length} lots for sale`, `বিক্রির লট ${formatNumber(mine.length, 'bn')}টি`)], onClick: () => navigate(`/admin/products?category=${c.id}`) }))}
          />
        </Panel>
        <Panel flush className="xl:col-span-6" title={tr('Activity', 'কার্যক্রম')} action={<button type="button" onClick={() => navigate('/admin/activity')} className="min-h-9 text-xs font-semibold text-ink-2 underline max-md:min-h-11 decoration-line underline-offset-4 hover:text-ink">{tr('See all', 'সব দেখুন')}</button>}>
          <ol className="divide-y divide-line">
            {activity.slice(0, 6).map((a) => (
              <li key={a.key} className="grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-3 px-4 py-2.5 text-sm">
                <span aria-hidden className={`size-2 ${TONE_FILL[activityTone(a.action)]}`} />
                <span className="min-w-0"><span className="font-semibold">{activityText(a.action, language)}</span> <span className="break-words text-ink-2">{a.target}</span><span className="block text-xs text-ink-3">{a.actor}</span></span>
                <time dateTime={a.at} className="whitespace-nowrap text-xs text-ink-3">{ago(a.at, language)}</time>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
