import { createElement, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { Language } from '../context/LanguageContext';
import type { OrderItem } from '../mockData';
import { InvoiceSheet, OrdersReportSheet, type InvoiceMode } from '../components/market/InvoiceSheet';
import type { InvoiceData } from './invoiceGenerator';

/* A4 at 96 dpi. */
const W = 794, H = 1123;

/** Splits rows over pages. The last page also carries the totals, so it holds fewer. */
export function paginate<T>(rows: T[], first: number, next: number, totalsTake: number): T[][] {
  const pages: T[][] = [];
  let rest = rows, room = first;
  while (rest.length > room) {
    pages.push(rest.slice(0, room));
    rest = rest.slice(room);
    room = next;
  }
  if (rest.length > room - totalsTake && rest.length > 1) {
    pages.push(rest.slice(0, room - totalsTake));
    rest = rest.slice(room - totalsTake);
  }
  pages.push(rest);
  return pages;
}

/** `build(less)` makes the pages with `less` fewer rows each: long names wrap, so rows differ in height. */
async function save(build: (less: number) => ReactElement[], filename: string, title: string): Promise<void> {
  const [{ jsPDF }, { getFontEmbedCSS, toCanvas }] = await Promise.all([import('jspdf'), import('html-to-image')]);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    const draw = (less: number) =>
      flushSync(() =>
        root.render(
          build(less).map((sheet, i) => createElement('div', { key: `${less}-${i}`, 'data-theme': 'light', className: 'bg-white', style: { width: W, height: H, padding: '52px 56px 40px', overflow: 'hidden' } }, sheet))
        )
      );
    draw(0);
    await document.fonts?.ready;
    for (let less = 1; less < 9 && [...host.children].some(({ firstElementChild: e }) => e && e.scrollHeight > e.clientHeight + 1); less++) draw(less);
    await Promise.all([document.fonts?.ready, ...[...host.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined))]);
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({ title, creator: 'AgriHub' });
    const pages = [...host.children] as HTMLElement[];
    const fontEmbedCSS = await getFontEmbedCSS(pages[0]);
    for (const [i, page] of pages.entries()) {
      const canvas = await toCanvas(page, { width: W, height: H, pixelRatio: 2.5, fontEmbedCSS });
      if (i) pdf.addPage();
      pdf.addImage(canvas, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    }
    pdf.save(filename);
  } finally {
    root.unmount();
    host.remove();
  }
}

const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '-');

async function saveInvoice(invoice: InvoiceData, language: Language, mode: InvoiceMode): Promise<void> {
  const sheets = (less: number) => {
    const pages = paginate(invoice.items, Math.max(1, 9 - less), 14 - less, 4);
    let start = 0;
    return pages.map((items, i) => {
      const sheet = createElement(InvoiceSheet, { invoice, language, mode, items, start, last: i === pages.length - 1, of: { page: i + 1, pages: pages.length } });
      start += items.length;
      return sheet;
    });
  };
  const number = mode === 'invoice' ? invoice.invoiceNumber : invoice.orderNumber;
  await save(sheets, `AgriHub-${mode === 'invoice' ? 'Invoice' : 'Order-Summary'}-${safe(number)}.pdf`, `AgriHub ${number}`);
}

export const downloadInvoicePdf = (invoice: InvoiceData, language: Language) => saveInvoice(invoice, language, 'invoice');
export const downloadOrderSummaryPdf = (invoice: InvoiceData, language: Language) => saveInvoice(invoice, language, 'summary');

export async function downloadAdminOrdersReportPdf(orders: OrderItem[], language: Language): Promise<void> {
  const day = new Date().toLocaleDateString('en-CA');
  await save(
    (less) => paginate(orders, 20 - less, 20 - less, 2).map((slice, i, pages) => createElement(OrdersReportSheet, { orders: slice, all: orders, language, of: { page: i + 1, pages: pages.length } })),
    `AgriHub-Orders-${day}.pdf`,
    `AgriHub orders, ${day}`
  );
}
