import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileText, Plus, Truck } from 'lucide-react';
import { Choices, DataTable, Facts, SearchBox, SheetTitle, Two, type Column } from '../../components/admin/kit';
import { lotTitle } from '../../components/market/names';
import { latinDigits } from '../../components/portal/validate';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { OfflineOrder } from '../../lib/offlineDb';
import { ORDER_NEXT, type OrderStatus } from '../../lib/orderFlow';
import { Chip, Dialog, EmptyState, HoldButton } from '../../ui';
import { formatCurrency, formatNumber, formatQuantity, formatTemp } from '../../utils/formatters';
import { buildInvoiceFromOrder, formatPaymentMethodLabel } from '../../utils/invoiceGenerator';
import { Head } from './Head';
import { ORDER_STEP, orderWords, paymentWords, shipmentWords } from './labels';
import { recordPath } from './needs';
import { useDesk, useOpen, useParam } from './state';
import { full } from './when';

export default function Orders() {
  const { language, tr } = useLanguage();
  const { orders, start, say, task } = useDesk();
  const [status, setStatus] = useParam('status', 'all');
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [making, setMaking] = useState(false);

  const words = latinDigits(q).toLowerCase().split(/\s+/).filter(Boolean);
  const matching = orders.filter((o) => {
    const hay = [o.orderNumber, o.invoiceNumber, o.buyerName, o.buyerPhone, o.buyerEmail, o.productTitle, o.batchNumber, ...(o.items ?? []).map((i) => i.title)].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const rows = matching.filter((o) => status === 'all' || o.orderStatus === status);
  const opened = orders.find((o) => o.orderNumber === openId);
  const produce = (o: OfflineOrder) => (o.items && o.items.length > 1 ? tr(`${lotTitle(o.items[0].title, 'en')} and ${o.items.length - 1} more`, `${lotTitle(o.items[0].title, 'bn')} ও আরও ${formatNumber(o.items.length - 1, 'bn')}টি`) : lotTitle(o.productTitle, language));

  const columns: Column<OfflineOrder>[] = [
    { key: 'no', head: tr('Order', 'অর্ডার'), cell: (o) => <Two mono a={o.orderNumber} b={full(o.createdAt, language)} />, sort: (o) => o.createdAt },
    { key: 'buyer', head: tr('Buyer', 'ক্রেতা'), cell: (o) => <span className="font-semibold">{o.buyerName}</span>, sort: (o) => o.buyerName },
    { key: 'produce', head: tr('Produce', 'পণ্য'), cell: (o) => <Two a={<span className="font-normal">{produce(o)}</span>} b={formatQuantity(o.quantity, o.unitType, language)} />, sort: (o) => o.productTitle, from: 'lg' },
    { key: 'total', head: tr('Total', 'মোট'), right: true, cell: (o) => <span className="whitespace-nowrap font-mono text-[13px]">{formatCurrency(o.totalAmount, language)}</span>, sort: (o) => o.totalAmount },
    { key: 'pay', head: tr('Payment', 'পেমেন্ট'), cell: (o) => paymentWords.text(o.paymentStatus, language), sort: (o) => o.paymentStatus, from: 'xl' },
    { key: 'status', head: tr('Status', 'অবস্থা'), cell: (o) => <Chip tone={orderWords.tone(o.orderStatus)}>{orderWords.text(o.orderStatus, language)}</Chip>, sort: (o) => orderWords.keys.indexOf(o.orderStatus) },
    { key: 'do', head: tr('Next', 'পরের ধাপ'), right: true, cell: (o) => <NextStep order={o} small /> }
  ];

  return (
    <>
      <Head title={tr('Orders', 'অর্ডার')} lead={tr('Confirm, pack, send. Each order shows only the step it can take next.', 'নিশ্চিত করুন, প্যাক করুন, পাঠান। প্রতিটি অর্ডারে শুধু পরের ধাপটিই দেখা যায়।')}>
        <button
          type="button"
          className="agri-btn agri-btn-secondary"
          disabled={making || !rows.length}
          onClick={async () => {
            setMaking(true);
            try {
              const { downloadAdminOrdersReportPdf } = await import('../../utils/pdfExport');
              await downloadAdminOrdersReportPdf(rows, language);
              say(tr(`PDF saved with ${rows.length} orders.`, `${formatNumber(rows.length, 'bn')}টি অর্ডারসহ পিডিএফ নামানো হয়েছে।`));
            } catch {
              say(tr('The PDF could not be made. Try again.', 'পিডিএফ তৈরি করা যায়নি। আবার চেষ্টা করুন।'), false);
            } finally {
              setMaking(false);
            }
          }}
        >
          <Download className="size-4" strokeWidth={1.75} />{making ? tr('Making the PDF', 'পিডিএফ তৈরি হচ্ছে') : tr('PDF of this list', 'তালিকার পিডিএফ')}
        </button>
        <button type="button" className="agri-btn agri-btn-primary" onClick={() => start({ kind: 'order' })}><Plus className="size-4" strokeWidth={1.75} />{tr('Record an order', 'অর্ডার লিখুন')}</button>
      </Head>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} label={tr('Order, buyer or produce', 'অর্ডার, ক্রেতা বা পণ্য')} />
        <Choices label={tr('Filter by status', 'অবস্থা অনুযায়ী')} value={status} onChange={setStatus} items={[{ key: 'all', label: tr('All', 'সব'), count: matching.length }, ...orderWords.keys.map((k) => ({ key: k as string, label: orderWords.text(k, language), count: matching.filter((o) => o.orderStatus === k).length }))]} />
      </div>
      <DataTable
        caption={tr('Orders', 'অর্ডার')}
        rows={rows}
        columns={columns}
        idOf={(o) => o.id}
        nameOf={(o) => o.orderNumber}
        onOpen={(o) => setOpen(o.orderNumber)}
        resetKey={status + q}
        card={(o) => (
          <>
            <div className="flex items-start justify-between gap-3"><Two a={o.buyerName} b={<span className="font-mono">{o.orderNumber}</span>} /><Chip tone={orderWords.tone(o.orderStatus)}>{orderWords.text(o.orderStatus, language)}</Chip></div>
            <p className="mt-2 text-sm text-ink-2">{produce(o)}, {formatQuantity(o.quantity, o.unitType, language)}</p>
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3"><span className="font-mono text-sm">{formatCurrency(o.totalAmount, language)}</span><NextStep order={o} small /></div>
          </>
        )}
        empty={<EmptyState title={tr('No orders here', 'এখানে কোনো অর্ডার নেই')} action={q || status !== 'all' ? <button type="button" className="agri-btn agri-btn-secondary" onClick={() => { setQ(''); setTimeout(() => setStatus('all')); }}>{tr('Show all orders', 'সব অর্ডার দেখুন')}</button> : undefined}>{q ? tr(`Nothing matches “${q}”.`, `“${q}” মেলেনি।`) : tr('Orders appear here as buyers place them.', 'ক্রেতারা অর্ডার দিলে এখানে দেখা যাবে।')}</EmptyState>}
      />
      {opened && !task && <OrderSheet order={opened} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The one step an order can take now. Before a truck leaves there must be a truck. */
function NextStep({ order, small }: { order: OfflineOrder; small?: boolean }) {
  const { language, tr } = useLanguage();
  const { shipments, run, start } = useDesk();
  const { saveOrderStatusOfflineFirst } = useOfflineSync();
  const [busy, setBusy] = useState(false);
  const next = ORDER_NEXT[order.orderStatus].find((s) => s !== 'cancelled');
  const load = shipments.find((s) => s.orderNumber === order.orderNumber);
  if (!next) return null;
  const cls = `agri-btn ${small ? 'agri-btn-secondary agri-btn-sm max-md:min-h-11' : 'agri-btn-primary'}`;
  if (next === 'shipped' && !load) return <button type="button" className={cls} onClick={() => start({ kind: 'truck', order })}>{tr('Book a truck', 'ট্রাক ঠিক করুন')}</button>;
  const [en, bn] = ORDER_STEP[next]!;
  const move = async () => {
    setBusy(true);
    await run(() => saveOrderStatusOfflineFirst(order, next), tr(`${order.orderNumber}: ${orderWords.text(next, 'en').toLowerCase()}.`, `${order.orderNumber}: ${orderWords.text(next, 'bn')}।`));
    setBusy(false);
  };
  if (next === 'delivered') {
    // In a table the press opens the record, where delivery takes a longer press.
    return small ? null : <HoldButton onConfirm={move} done={tr('Delivered', 'পৌঁছে গেছে')} className="w-full">{tr('Hold to mark as delivered and paid', 'পৌঁছেছে ও পরিশোধিত করতে চেপে ধরুন')}</HoldButton>;
  }
  return <button type="button" disabled={busy} className={cls} onClick={move}>{language === 'bn' ? bn : en}</button>;
}

const PATH: OrderStatus[] = ['placed', 'confirmed', 'processing', 'shipped', 'delivered'];

function OrderSheet({ order: o, onClose }: { order: OfflineOrder; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const { shipments, start, run } = useDesk();
  const { openInvoice } = useCart();
  const navigate = useNavigate();
  const [making, setMaking] = useState<string | null>(null);
  const load = shipments.find((s) => s.orderNumber === o.orderNumber);
  const invoice = useMemo(() => buildInvoiceFromOrder(o), [o]);
  const step = PATH.indexOf(o.orderStatus);
  const cancellable = ORDER_NEXT[o.orderStatus].includes('cancelled');

  const pdf = async (kind: 'invoice' | 'summary') => {
    setMaking(kind);
    await run(async () => {
      const { downloadInvoicePdf, downloadOrderSummaryPdf } = await import('../../utils/pdfExport');
      await (kind === 'invoice' ? downloadInvoicePdf : downloadOrderSummaryPdf)(invoice, language);
    }, tr('PDF saved.', 'পিডিএফ নামানো হয়েছে।'));
    setMaking(null);
  };

  return (
    <Dialog
      open
      side
      // Escape on the invoice closes the invoice, not this sheet under it.
      onClose={() => { if (document.querySelectorAll('[role="dialog"]').length < 2) onClose(); }}
      title={o.buyerName}
      footer={ORDER_NEXT[o.orderStatus].length > 0 && (
        <div className="grid gap-2">
          <NextStep order={o} />
          {cancellable && <button type="button" className="agri-btn agri-btn-ghost text-chili" onClick={() => start({ kind: 'cancel', order: o })}>{tr('Cancel this order', 'অর্ডারটি বাতিল করুন')}</button>}
        </div>
      )}
    >
      <p className="font-mono text-sm text-ink-3">{o.orderNumber} · {full(o.createdAt, language)}</p>
      {o.orderStatus === 'cancelled' ? (
        <p className="mt-4 border-l-2 border-chili bg-chili-soft px-3 py-2 text-sm">{tr('Cancelled. The goods went back into stock.', 'বাতিল। পণ্য মজুতে ফেরত গেছে।')}</p>
      ) : (
        <ol className="mt-5 grid grid-cols-5 gap-1" aria-label={tr('Progress', 'অগ্রগতি')}>
          {PATH.map((k, i) => (
            <li key={k} aria-current={i === step ? 'step' : undefined}>
              <span className={`block h-1.5 ${i <= step ? 'bg-leaf' : 'bg-sunken'}`} />
              <span className={`mt-1.5 block text-xs leading-tight ${i === step ? 'font-semibold text-ink' : 'text-ink-3'}`}>{orderWords.text(k, language)}</span>
            </li>
          ))}
        </ol>
      )}

      <SheetTitle>{tr('What they ordered', 'যা অর্ডার করেছেন')}</SheetTitle>
      <ul className="divide-y divide-line border-y border-line text-sm">
        {invoice.items.map((i) => (
          <li key={i.batchNumber + i.title} className="flex justify-between gap-4 py-2.5">
            <span className="min-w-0">
              {i.batchNumber && i.batchNumber !== '—' ? <button type="button" className="text-left font-semibold underline decoration-line underline-offset-4 hover:decoration-ink" onClick={() => navigate(recordPath('products', i.batchNumber))}>{lotTitle(i.title, language)}</button> : <span className="font-semibold">{lotTitle(i.title, language)}</span>}
              <span className="mt-0.5 block text-xs text-ink-3">{formatQuantity(i.quantity, i.unitType, language)} × {formatCurrency(i.unitPrice, language)}</span>
            </span>
            <span className="whitespace-nowrap font-mono text-[13px]">{formatCurrency(i.lineTotal, language)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-2 text-sm">
        {([[tr('Discount', 'ছাড়'), -invoice.discount], [tr('Delivery', 'ডেলিভারি'), invoice.shipping], [tr('VAT', 'ভ্যাট'), invoice.tax]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between py-1 text-ink-2"><dt>{k}{k === tr('Discount', 'ছাড়') && o.couponCode ? ` (${o.couponCode})` : ''}</dt><dd className="font-mono text-[13px]">{formatCurrency(v, language)}</dd></div>)}
        <div className="flex items-baseline justify-between pt-1.5"><dt className="font-semibold">{tr('Total', 'মোট')}</dt><dd className="display text-2xl">{formatCurrency(o.totalAmount, language)}</dd></div>
      </dl>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm min-h-11 whitespace-normal" onClick={() => openInvoice(o)}><FileText className="size-4 shrink-0" strokeWidth={1.6} />{tr('Invoice', 'চালানপত্র')}</button>
        <button type="button" disabled={making !== null} className="agri-btn agri-btn-secondary agri-btn-sm min-h-11 whitespace-normal" onClick={() => pdf('invoice')}>{making === 'invoice' ? tr('Making', 'তৈরি হচ্ছে') : tr('Invoice PDF', 'চালানের পিডিএফ')}</button>
        <button type="button" disabled={making !== null} className="agri-btn agri-btn-secondary agri-btn-sm min-h-11 whitespace-normal" onClick={() => pdf('summary')}>{making === 'summary' ? tr('Making', 'তৈরি হচ্ছে') : tr('Summary PDF', 'সারাংশ পিডিএফ')}</button>
      </div>

      <SheetTitle>{tr('Truck', 'ট্রাক')}</SheetTitle>
      {load ? (
        <button type="button" onClick={() => navigate(recordPath('logistics', load.trackingCode))} className="flex w-full items-center gap-3 border border-line px-3 py-3 text-left text-sm hover:border-ink-3">
          <Truck className="size-5 shrink-0 text-ink-3" strokeWidth={1.5} />
          <span className="min-w-0 flex-1"><span className="block font-semibold">{load.driverName}, {load.vehicleNumber}</span><span className="block text-xs text-ink-3">{load.trackingCode} · {formatTemp(load.currentTempCelsius, language)}</span></span>
          <Chip tone={shipmentWords.tone(load.status)}>{shipmentWords.text(load.status, language)}</Chip>
        </button>
      ) : <p className="text-sm text-ink-3">{o.orderStatus === 'placed' ? tr('Confirm the order, then book a truck.', 'অর্ডার নিশ্চিত করে ট্রাক ঠিক করুন।') : o.orderStatus === 'confirmed' ? <button type="button" className="min-h-11 font-semibold text-ink underline decoration-grain decoration-2 underline-offset-4" onClick={() => start({ kind: 'truck', order: o })}>{tr('Book a truck now', 'এখনই ট্রাক ঠিক করুন')}</button> : tr('No truck was booked here for this order.', 'এই অর্ডারের জন্য এখানে কোনো ট্রাক ঠিক করা হয়নি।')}</p>}

      <SheetTitle>{tr('Details', 'বিস্তারিত')}</SheetTitle>
      <Facts
        rows={[
          [tr('Payment', 'পেমেন্ট'), <>{paymentWords.text(o.paymentStatus, language)}<span className="block font-normal text-ink-3">{formatPaymentMethodLabel(o.paymentMethod, language)}</span></>],
          [tr('Deliver to', 'ডেলিভারি'), o.deliveryAddress],
          [tr('Phone', 'ফোন'), o.buyerPhone && <a className="underline decoration-line underline-offset-4" href={`tel:${o.buyerPhone.replace(/[^\d+]/g, '')}`}>{o.buyerPhone}</a>],
          [tr('E-mail', 'ইমেইল'), o.buyerEmail && <a className="break-all underline decoration-line underline-offset-4" href={`mailto:${o.buyerEmail}`}>{o.buyerEmail}</a>],
          [tr('Invoice', 'চালান নম্বর'), <span className="font-mono text-[13px]">{invoice.invoiceNumber}</span>],
          [tr('Note', 'মন্তব্য'), o.notes]
        ]}
      />
    </Dialog>
  );
}
