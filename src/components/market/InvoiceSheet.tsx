/* The invoice as a sheet of paper: always light, sized by its container, so the preview, the print
   and the PDF are one design. Rendered outside the app for PDFs, so it takes the language as a prop. */
import type { ReactNode } from 'react';
import type { Language } from '../../context/LanguageContext';
import type { OrderItem } from '../../mockData';
import { formatCurrency, formatDate, formatNumber, formatQuantity, toBanglaDigits } from '../../utils/formatters';
import { formatOrderStatusLabel, formatPaymentMethodLabel, formatPaymentStatusLabel, type InvoiceData } from '../../utils/invoiceGenerator';
import { roundCurrency } from '../../utils/pricing';
import { lotTitle } from './names';

export type InvoiceMode = 'invoice' | 'summary';
type Tr = (en: string, bn: string) => string;
export interface PageOf { page: number; pages: number }

const trFor = (language: Language): Tr => (en, bn) => (language === 'bn' ? bn : en);
const digits = (s: string, language: Language) => (language === 'bn' ? toBanglaDigits(s) : s);
const origin = () => (typeof window === 'undefined' ? '' : window.location.origin);

const TH = 'border-b border-ink py-2 text-[12px] font-semibold text-ink-2';
const TD = 'border-b border-line py-2.5 align-top text-[13px]';

function Paper({ language, title, number, of, children }: { language: Language; title: string; number?: string; of?: PageOf; children: ReactNode }) {
  const tr = trFor(language);
  return (
    <div data-theme="light" lang={language} className="@container flex h-full w-full flex-col bg-white text-ink">
      <header className="flex flex-col gap-4 border-b-2 border-ink pb-5 @lg:flex-row @lg:items-end @lg:justify-between">
        <div>
          <img src="/agrihub-lockup.png" alt="AgriHub" width={149} height={40} className="h-10 w-auto" />
          <p className="mt-2 text-[12px] text-ink-3">{tr('Tejgaon, Dhaka 1215, Bangladesh', 'তেজগাঁও, ঢাকা ১২১৫, বাংলাদেশ')}</p>
        </div>
        <div className="@lg:text-right">
          <p className="display text-[34px]">{title}</p>
          {number && <p className="font-mono text-[14px] font-semibold tabular-nums">{number}</p>}
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="mt-8 flex justify-between gap-6 border-t border-line pt-3 text-[11.5px] text-ink-3">
        <span>{tr('Questions about this document:', 'এই কাগজ নিয়ে প্রশ্ন:')} {origin().replace(/^https?:\/\//, '')}/contact</span>
        {of && <span className="shrink-0">{tr(`Page ${of.page} of ${of.pages}`, `পৃষ্ঠা ${formatNumber(of.page, 'bn')} / ${formatNumber(of.pages, 'bn')}`)}</span>}
      </footer>
    </div>
  );
}

const Fact = ({ k, children }: { k: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-line py-1.5 text-[13px]"><dt className="text-ink-3">{k}</dt><dd className="text-right font-semibold">{children}</dd></div>
);

export function InvoiceSheet({ invoice, language, mode = 'invoice', items = invoice.items, start = 0, last = true, of }: { invoice: InvoiceData; language: Language; mode?: InvoiceMode; items?: InvoiceData['items']; start?: number; last?: boolean; of?: PageOf }) {
  const tr = trFor(language);
  const money = (n: number) => formatCurrency(n, language);
  const { customer: c } = invoice;
  const rate = invoice.tax > 0 && invoice.subtotal > invoice.discount ? roundCurrency((invoice.tax / (invoice.subtotal - invoice.discount)) * 100) : 0;
  const due = invoice.paymentStatus === 'pending' && invoice.orderStatus !== 'cancelled';
  const pay =
    invoice.paymentMethod === 'cod'
      ? tr(`Pay the driver ${money(invoice.grandTotal)} in cash on delivery.`, `ডেলিভারির সময় চালককে ${money(invoice.grandTotal)} নগদ দিন।`)
      : invoice.paymentMethod === 'bkash_nagad'
      ? tr(`Send ${money(invoice.grandTotal)} by bKash or Nagad and quote ${invoice.invoiceNumber}.`, `বিকাশ বা নগদে ${money(invoice.grandTotal)} পাঠান এবং ${invoice.invoiceNumber} উল্লেখ করুন।`)
      : tr(`Transfer ${money(invoice.grandTotal)} and quote ${invoice.invoiceNumber}. The money is held until delivery.`, `${money(invoice.grandTotal)} ট্রান্সফার করুন এবং ${invoice.invoiceNumber} উল্লেখ করুন। ডেলিভারি পর্যন্ত টাকা জমা থাকে।`);

  return (
    <Paper language={language} of={of} title={mode === 'invoice' ? tr('Invoice', 'ইনভয়েস') : tr('Order summary', 'অর্ডারের সারাংশ')} number={mode === 'invoice' ? invoice.invoiceNumber : invoice.orderNumber}>
      {start === 0 && (
        <div className="mt-6 grid gap-x-10 gap-y-6 @lg:grid-cols-2">
          <div className="text-[13px] leading-relaxed">
            <p className="text-ink-3">{tr('Billed and delivered to', 'যাঁর নামে ও ঠিকানায়')}</p>
            <p className="mt-1 text-[16px] font-semibold">{c.name || tr('Buyer', 'ক্রেতা')}</p>
            {c.address && <p>{c.address}</p>}
            {c.phone && <p className="mt-1.5 tabular-nums">{digits(c.phone, language)}</p>}
            {c.email && <p className="break-all">{c.email}</p>}
          </div>
          <dl className="border-t border-line">
            <Fact k={mode === 'invoice' ? tr('Order', 'অর্ডার') : tr('Invoice', 'ইনভয়েস')}><span className="font-mono">{mode === 'invoice' ? invoice.orderNumber : invoice.invoiceNumber}</span></Fact>
            <Fact k={tr('Date', 'তারিখ')}>{formatDate(invoice.issueDate, language, { time: true })}</Fact>
            <Fact k={tr('Payment', 'পেমেন্ট')}>{formatPaymentMethodLabel(invoice.paymentMethod, language)}</Fact>
            <Fact k={tr('Payment status', 'পেমেন্টের অবস্থা')}>{formatPaymentStatusLabel(invoice.paymentStatus, language)}</Fact>
            <Fact k={tr('Order status', 'অর্ডারের অবস্থা')}>{formatOrderStatusLabel(invoice.orderStatus, language)}</Fact>
          </dl>
        </div>
      )}

      <table className="mt-7 w-full border-collapse text-left">
        <thead>
          <tr>
            <th scope="col" className={TH}>{tr('Lot', 'লট')}</th>
            <th scope="col" className={`${TH} hidden text-right @lg:table-cell`}>{tr('Quantity', 'পরিমাণ')}</th>
            <th scope="col" className={`${TH} hidden text-right @lg:table-cell`}>{tr('Price', 'দর')}</th>
            <th scope="col" className={`${TH} text-right`}>{tr('Amount', 'মূল্য')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i, n) => (
            <tr key={`${i.batchNumber}-${start + n}`} className="break-inside-avoid">
              <td className={`${TD} pr-4`}>
                <span className="font-semibold">{lotTitle(i.title, language)}</span>
                <span className="block font-mono text-[11.5px] text-ink-3">{i.batchNumber}</span>
                <span className="block text-ink-2 @lg:hidden">{formatQuantity(i.quantity, i.unitType, language)} × {money(i.unitPrice)}</span>
              </td>
              <td className={`${TD} hidden whitespace-nowrap text-right tabular-nums @lg:table-cell`}>{formatQuantity(i.quantity, i.unitType, language)}</td>
              <td className={`${TD} hidden whitespace-nowrap pl-6 text-right tabular-nums @lg:table-cell`}>{money(i.unitPrice)}</td>
              <td className={`${TD} whitespace-nowrap pl-6 text-right font-semibold tabular-nums`}>{money(i.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {last ? (
        <div className="mt-5 grid break-inside-avoid gap-x-10 gap-y-6 @lg:grid-cols-2">
          <div className="space-y-4 text-[13px] leading-relaxed @max-lg:order-2">
            {due && <div><p className="font-semibold">{tr('How to pay', 'যেভাবে টাকা দেবেন')}</p><p>{pay}</p></div>}
            {invoice.notes && <div><p className="font-semibold">{tr('Note', 'নোট')}</p><p>{invoice.notes}</p></div>}
          </div>
          <dl className="text-[13px] tabular-nums">
            <div className="flex justify-between py-1"><dt className="text-ink-2">{tr('Produce', 'পণ্য')}</dt><dd>{money(invoice.subtotal)}</dd></div>
            {invoice.discount > 0 && <div className="flex justify-between py-1"><dt className="text-ink-2">{tr('Discount', 'ছাড়')} {invoice.couponCode && <span className="font-mono">{invoice.couponCode}</span>}</dt><dd>−{money(invoice.discount)}</dd></div>}
            <div className="flex justify-between py-1"><dt className="text-ink-2">{tr('Delivery', 'ডেলিভারি')} {invoice.couponCode === 'FREESHIP' && <span className="font-mono">FREESHIP</span>}</dt><dd>{invoice.shipping ? money(invoice.shipping) : tr('Free', 'ফ্রি')}</dd></div>
            <div className="flex justify-between py-1"><dt className="text-ink-2">{tr('VAT', 'ভ্যাট')}{rate ? `, ${formatNumber(Math.round(rate * 10) / 10, language)}%` : ''}</dt><dd>{money(invoice.tax)}</dd></div>
            <div className="mt-2 flex items-baseline justify-between border-t-2 border-ink pt-2.5"><dt className="font-semibold">{tr('Total', 'মোট')}</dt><dd className="display text-[26px]" data-testid="invoice-total">{money(invoice.grandTotal)}</dd></div>
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-right text-[12px] text-ink-3">{tr('Continues on the next page', 'পরের পৃষ্ঠায় চলবে')}</p>
      )}
    </Paper>
  );
}

/** The admin console's list of orders, on paper. */
export function OrdersReportSheet({ orders, all, language, of }: { orders: OrderItem[]; all: OrderItem[]; language: Language; of: PageOf }) {
  const tr = trFor(language);
  // A cancelled order brings in nothing, so it is listed but not added up.
  const live = all.filter((o) => o.orderStatus !== 'cancelled');
  const total = roundCurrency(live.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
  return (
    <Paper language={language} of={of} title={tr('Orders', 'অর্ডার')} number={formatDate(new Date().toLocaleDateString('en-CA'), language)}>
      <table className="mt-6 w-full border-collapse text-left">
        <thead>
          <tr>
            {[tr('Order', 'অর্ডার'), tr('Buyer', 'ক্রেতা'), tr('Produce', 'পণ্য'), tr('Status', 'অবস্থা'), tr('Payment', 'পেমেন্ট')].map((h) => <th key={h} scope="col" className={`${TH} pr-3`}>{h}</th>)}
            <th scope="col" className={`${TH} text-right`}>{tr('Total', 'মোট')}</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} className="align-top text-[11.5px] leading-snug">
              <td className="border-b border-line py-2 pr-3"><span className="whitespace-nowrap font-mono">{o.orderNumber}</span><span className="block text-ink-3">{formatDate(o.createdAt, language)}</span></td>
              <td className="border-b border-line py-2 pr-3">{o.buyerName}</td>
              <td className="border-b border-line py-2 pr-3">{o.items && o.items.length > 1 ? tr(`${lotTitle(o.items[0].title, 'en')} and ${o.items.length - 1} more`, `${lotTitle(o.items[0].title, 'bn')} ও আরও ${formatNumber(o.items.length - 1, 'bn')}টি`) : lotTitle(o.productTitle, language)}<span className="block text-ink-3">{formatQuantity(o.quantity, o.unitType, language)}</span></td>
              <td className="border-b border-line py-2 pr-3">{formatOrderStatusLabel(o.orderStatus, language)}</td>
              <td className="border-b border-line py-2 pr-3">{formatPaymentStatusLabel(o.paymentStatus, language)}</td>
              <td className="whitespace-nowrap border-b border-line py-2 text-right font-semibold tabular-nums">{formatCurrency(o.totalAmount, language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {orders.length === 0 && <p className="py-10 text-center text-[13px] text-ink-3">{tr('No orders yet.', 'এখনো কোনো অর্ডার নেই।')}</p>}
      {of.page === of.pages && (
        <div className="ml-auto mt-5 flex w-80 items-baseline justify-between border-t-2 border-ink pt-2.5">
          <span className="text-[13px]">{tr(`${live.length} orders, cancelled ones left out`, `${formatNumber(live.length, 'bn')}টি অর্ডার, বাতিলগুলো বাদে`)}</span>
          <span className="display text-[22px]">{formatCurrency(total, language)}</span>
        </div>
      )}
    </Paper>
  );
}
