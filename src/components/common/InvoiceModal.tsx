import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer } from 'lucide-react';
import type { OrderItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { Dialog } from '../../ui';
import { buildInvoiceFromOrder } from '../../utils/invoiceGenerator';
import { InvoiceSheet, type InvoiceMode } from '../market/InvoiceSheet';

/* The printed copy sits at the end of <body>. Everything else is taken out of the page, not just
   hidden, so a long page behind the dialog does not print as blank sheets. */
const PRINT_CSS = `@media print {
  body > *:not(#agrihub-printable-invoice) { display: none !important; }
  #agrihub-printable-invoice { display: block !important; position: static !important; }
}`;

export default function InvoiceModal({ order, onClose }: { order: OrderItem | any | null; onClose: () => void }) {
  const { language, tr } = useLanguage();
  const [mode, setMode] = useState<InvoiceMode>('invoice');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const invoice = useMemo(() => (order ? buildInvoiceFromOrder(order) : null), [order]);
  if (!invoice) return null;

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const pdf = await import('../../utils/pdfExport');
      await (mode === 'invoice' ? pdf.downloadInvoicePdf : pdf.downloadOrderSummaryPdf)(invoice, language);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog
        open
        wide
        onClose={onClose}
        title={invoice.orderNumber}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label={tr('Document', 'কাগজ')} className="rounded-xl flex border border-line max-sm:w-full">
              {(['invoice', 'summary'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-lg min-h-11 flex-1 whitespace-nowrap px-4 text-sm font-semibold ${mode === m ? 'bg-leaf text-on-leaf' : 'text-ink-2 hover:bg-sunken'}`}>
                  {m === 'invoice' ? tr('Invoice', 'ইনভয়েস') : tr('Order summary', 'সারাংশ')}
                </button>
              ))}
            </div>
            <div className="flex gap-2 max-sm:w-full">
              <button type="button" onClick={() => window.print()} className="agri-btn agri-btn-secondary max-sm:flex-1"><Printer className="size-4" strokeWidth={1.75} />{tr('Print', 'প্রিন্ট')}</button>
              <button type="button" onClick={download} disabled={busy} className="agri-btn agri-btn-primary max-sm:flex-1"><FileDown className="size-4" strokeWidth={1.75} />{busy ? tr('Making the PDF…', 'পিডিএফ তৈরি হচ্ছে…') : tr('Download PDF', 'পিডিএফ নামান')}</button>
            </div>
            {failed && <p role="alert" className="w-full text-sm text-chili">{tr('The PDF could not be made. Use Print and choose “Save as PDF”.', 'পিডিএফ তৈরি করা যায়নি। প্রিন্ট চেপে “Save as PDF” বেছে নিন।')}</p>}
          </div>
        }
      >
        <div className="-mx-5 -my-5 bg-sunken p-3 sm:p-6">
          <div className="bg-white p-5 shadow-sm sm:p-9"><InvoiceSheet invoice={invoice} language={language} mode={mode} /></div>
        </div>
      </Dialog>
      {createPortal(
        <div id="agrihub-printable-invoice" data-theme="light" aria-hidden="true" className="hidden">
          <style>{PRINT_CSS}</style>
          <InvoiceSheet invoice={invoice} language={language} mode={mode} />
        </div>,
        document.body
      )}
    </>
  );
}
