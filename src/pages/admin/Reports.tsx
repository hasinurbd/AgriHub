import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Bars, Columns, type Day } from '../../components/admin/charts';
import { Kpi, Panel } from '../../components/admin/kit';
import { lotTitle } from '../../components/market/names';
import { useLanguage } from '../../context/LanguageContext';
import { downloadCsvReport, type CsvReport } from '../../utils/csvExport';
import { formatCurrency, formatDate, formatNumber, formatQuantity } from '../../utils/formatters';
import { Head } from './Head';
import { useDesk } from './state';
import { compact, localIso, moment } from './when';

const DAY = 86_400_000;

export default function Reports() {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const { orders, products, shipments, users, warehouses, categories, say } = desk;
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const kept = orders.filter((o) => o.orderStatus !== 'cancelled');
  const sales = kept.reduce((s, o) => s + o.totalAmount, 0);

  const days: Day[] = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * DAY);
    const key = localIso(d).slice(0, 10);
    const mine = kept.filter((o) => localIso(moment(o.createdAt)).slice(0, 10) === key);
    const value = mine.reduce((s, o) => s + o.totalAmount, 0);
    return { key, label: formatDate(key, language, { year: false }), short: formatNumber(d.getDate(), language), value, text: formatCurrency(value, language), note: tr(`${mine.length} ${mine.length === 1 ? 'order' : 'orders'}`, `${formatNumber(mine.length, 'bn')}টি অর্ডার`) };
  });

  const byLot = new Map<string, { title: string; value: number; quantity: number; unit: string }>();
  for (const o of kept) {
    const lines = o.items?.length ? o.items : [{ title: o.productTitle, batchNumber: o.batchNumber, quantity: o.quantity, unitType: o.unitType, lineTotal: o.subtotal ?? o.totalAmount }];
    for (const l of lines) {
      const now = byLot.get(l.batchNumber) ?? { title: l.title, value: 0, quantity: 0, unit: l.unitType };
      byLot.set(l.batchNumber, { ...now, value: now.value + l.lineTotal, quantity: now.quantity + l.quantity });
    }
  }
  const top = [...byLot.entries()].sort((a, b) => b[1].value - a[1].value).slice(0, 6);
  const waiting = kept.filter((o) => o.paymentStatus !== 'paid').reduce((s, o) => s + o.totalAmount, 0);

  const files: [CsvReport, string, string, number][] = [
    ['orders', tr('Orders', 'অর্ডার'), tr('Buyer, produce, money and status of every order', 'প্রতিটি অর্ডারের ক্রেতা, পণ্য, টাকা ও অবস্থা'), orders.length],
    ['stock', tr('Stock', 'মজুত'), tr('Every lot with its price, quantity and dates', 'প্রতিটি লটের দাম, পরিমাণ ও তারিখ'), products.length],
    ['shipments', tr('Shipments', 'চালান'), tr('Trucks, drivers, readings and arrival times', 'ট্রাক, চালক, তাপমাত্রা ও পৌঁছানোর সময়'), shipments.length],
    ['members', tr('Members', 'সদস্য'), tr('Contact details, licence and verification', 'যোগাযোগ, লাইসেন্স ও যাচাই'), users.length],
    ['warehouses', tr('Warehouses', 'গুদাম'), tr('Space used, temperature and manager', 'ব্যবহৃত জায়গা, তাপমাত্রা ও ব্যবস্থাপক'), warehouses.length],
    ['categories', tr('Categories', 'ক্যাটাগরি'), tr('Names, descriptions and number of lots', 'নাম, বিবরণ ও লটের সংখ্যা'), categories.length]
  ];
  const get = async (key: string, work: () => Promise<string>) => {
    setBusy(key);
    try {
      say(await work());
    } catch {
      say(tr('The file could not be made. Try again.', 'ফাইলটি তৈরি করা যায়নি। আবার চেষ্টা করুন।'), false);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Head title={tr('Reports', 'প্রতিবেদন')} lead={tr('How trade is going, and files to take with you.', 'ব্যবসার অবস্থা, আর সঙ্গে নেওয়ার ফাইল।')} />
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi label={tr('Ordered', 'মোট অর্ডার')} value={sales} format={(n) => compact(n, language)} sub={tr(`${kept.length} orders, cancelled ones left out`, `${formatNumber(kept.length, 'bn')}টি অর্ডার, বাতিল বাদে`)} />
          <Kpi label={tr('Average order', 'গড় অর্ডার')} value={kept.length ? Math.round(sales / kept.length) : 0} format={(n) => compact(n, language)} sub={tr('delivery and VAT included', 'ডেলিভারি ও ভ্যাটসহ')} />
          <Kpi label={tr('Not settled yet', 'এখনও বাকি')} value={waiting} format={(n) => compact(n, language)} sub={tr('due or held until delivery', 'বাকি বা ডেলিভারি পর্যন্ত জমা')} />
          <Kpi label={tr('Buyers this fortnight', 'দুই সপ্তাহের ক্রেতা')} value={new Set(kept.filter((o) => Date.now() - moment(o.createdAt).getTime() < 14 * DAY).map((o) => o.buyerName)).size} sub={tr('placed at least one order', 'অন্তত একটি অর্ডার দিয়েছেন')} />
        </div>
        <div className="grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-7" title={tr('Orders by day', 'দিন অনুযায়ী অর্ডার')} note={tr('Last 14 days', 'শেষ ১৪ দিন')}>
            <Columns data={days} label={tr('Value of orders placed each day', 'প্রতিদিনের অর্ডারের মূল্য')} axis={(v) => (v === 0 ? formatNumber(0, language) : language === 'bn' ? (v >= 1e5 ? `${formatNumber(v / 1e5, 'bn', { maximumFractionDigits: 1 })} লাখ` : `${formatNumber(v / 1e3, 'bn', { maximumFractionDigits: 1 })} হা.`) : `${formatNumber(v / 1e3, 'en', { maximumFractionDigits: 1 })}k`)} />
          </Panel>
          <Panel className="xl:col-span-5" title={tr('Best-selling lots', 'বেশি বিক্রির লট')} note={tr('By value', 'মূল্য অনুযায়ী')}>
            {top.length ? <Bars label={tr('Best-selling lots by value', 'মূল্য অনুযায়ী বেশি বিক্রির লট')} data={top.map(([batch, l]) => ({ key: batch, label: lotTitle(l.title, language), value: l.value, text: compact(l.value, language), more: [formatCurrency(Math.round(l.value), language), formatQuantity(l.quantity, l.unit, language)], onClick: () => navigate(`/admin/products?open=${encodeURIComponent(batch)}`) }))} /> : <p className="text-ink-3">{tr('No sales yet.', 'এখনও বিক্রি নেই।')}</p>}
          </Panel>
        </div>
        <Panel flush title={tr('Files', 'ফাইল')} note={tr('Open in Excel or Google Sheets', 'এক্সেল বা গুগল শিটসে খোলে')}>
          <ul className="divide-y divide-line">
            {files.map(([kind, name, about, count]) => (
              <li key={kind} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0"><span className="block font-semibold">{name} <span className="ml-1 font-mono text-xs font-normal text-ink-3">{formatNumber(count, language)}</span></span><span className="block text-sm text-ink-3">{about}</span></span>
                <button type="button" disabled={busy !== null || !count} aria-label={tr(`Download ${name} as CSV`, `${name} CSV নামান`)} className="agri-btn agri-btn-secondary agri-btn-sm max-md:min-h-11" onClick={() => get(kind, async () => { const r = await downloadCsvReport(kind); return tr(`${r.filename} saved with ${r.rows} rows.`, `${r.filename} নামানো হয়েছে, ${formatNumber(r.rows, 'bn')}টি সারি।`); })}><Download className="size-4" strokeWidth={1.75} />{busy === kind ? tr('Making', 'তৈরি হচ্ছে') : 'CSV'}</button>
              </li>
            ))}
            <li className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0"><span className="block font-semibold">{tr('Orders report for printing', 'ছাপার জন্য অর্ডারের প্রতিবেদন')}</span><span className="block text-sm text-ink-3">{tr('All orders on A4 pages, in the language you are using', 'সব অর্ডার A4 পাতায়, আপনার ভাষায়')}</span></span>
              <button type="button" disabled={busy !== null || !orders.length} aria-label={tr('Download the orders report as PDF', 'অর্ডারের প্রতিবেদনের পিডিএফ নামান')} className="agri-btn agri-btn-secondary agri-btn-sm max-md:min-h-11" onClick={() => get('pdf', async () => { const { downloadAdminOrdersReportPdf } = await import('../../utils/pdfExport'); await downloadAdminOrdersReportPdf(orders, language); return tr('PDF saved.', 'পিডিএফ নামানো হয়েছে।'); })}><Download className="size-4" strokeWidth={1.75} />{busy === 'pdf' ? tr('Making', 'তৈরি হচ্ছে') : 'PDF'}</button>
            </li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
