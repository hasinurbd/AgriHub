import type { Language } from '../../context/LanguageContext';
import type { DocsAccessNow, DocsFigures, DocSectionGroup } from '../../types/docs';
import { toDhakaInput } from '../../lib/docsStore';
import { formatDate, formatNumber } from '../../utils/formatters';

type Tr = (en: string, bn: string) => string;

export const GROUPS: DocSectionGroup[] = ['pitch', 'technical', 'operations'];
export const groupName = (g: DocSectionGroup, tr: Tr) =>
  ({ pitch: tr('What it is for', 'কেন ও কী'), technical: tr('How it is built', 'যেভাবে তৈরি'), operations: tr('Running it', 'চালানো ও দেখাশোনা') })[g];

/** Bangladesh date and time. */
export const when = (d: Date, language: Language) => formatDate(toDhakaInput(d), language, { time: true });

export function accessText(a: DocsAccessNow, tr: Tr, language: Language): string {
  const from = a.opens ? when(a.opens, language) : '', to = a.closes ? when(a.closes, language) : '';
  switch (a.why) {
    case 'open': return tr('Open to everyone.', 'সবার জন্য খোলা।');
    case 'closed': return tr('Closed to visitors.', 'দর্শকদের জন্য বন্ধ।');
    case 'before': return tr(`Closed now. Opens ${from}.`, `এখন বন্ধ। খুলবে ${from}।`);
    case 'during': return tr(`Open until ${to}.`, `${to} পর্যন্ত খোলা।`);
    case 'after': return tr(`Closed since ${to}.`, `${to} থেকে বন্ধ।`);
    default: return tr('Closed: the dates do not make sense yet.', 'বন্ধ: তারিখ ঠিকমতো দেওয়া হয়নি।');
  }
}

export function figureRows(f: DocsFigures, tr: Tr, language: Language): [string, string][] {
  const n = (v: number) => formatNumber(v, language);
  return [
    [tr('Lots on sale', 'বিক্রির লট'), n(f.lots)],
    [tr('Checked farmers', 'যাচাই করা কৃষক'), n(f.farmers)],
    [tr('Orders', 'অর্ডার'), n(f.orders)],
    [tr('Trucks on the road', 'পথে থাকা ট্রাক'), n(f.moving)],
    [tr('Cold stores', 'হিমাগার'), n(f.warehouses)]
  ];
}
