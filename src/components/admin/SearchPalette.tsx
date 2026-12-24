/* Ctrl or Cmd + K: finds any record or page by a few letters, a code or a phone number. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import { translateCategoryDescription, translateCategoryName, useLanguage } from '../../context/LanguageContext';
import { useDesk } from '../../pages/admin/state';
import { recordPath } from '../../pages/admin/needs';
import { enquiryWords, loadName, lotWords, orderWords, roleWords, shipmentWords } from '../../pages/admin/labels';
import { stockStatus } from '../../lib/orderFlow';
import { Dialog } from '../../ui';
import { formatCurrency, formatNumber, formatQuantity, formatTemp } from '../../utils/formatters';
import { lotTitle, placeText } from '../market/names';
import { categoryHay, enquiryHay, lotHay, matches, memberHay, orderHay, plain, shipmentHay, warehouseHay, wordsIn } from './find';

interface Hit { id: string; group: string; title: string; sub: string; code?: string; hay: string; to: string }

const PER_GROUP = 6;

export function SearchPalette({ open, onClose, pages }: { open: boolean; onClose: () => void; pages: { path: string; label: string; names: string }[] }) {
  const { language, tr } = useLanguage();
  const desk = useDesk();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (open) { setQ(''); setAt(0); }
  }, [open]);

  const all = useMemo<Hit[]>(() => {
    if (!open) return [];
    const hits: Hit[] = [];
    const add = (group: string, id: string, title: string, sub: string, to: string, code: string | undefined, hay: string) => hits.push({ id, group, title, sub, code, to, hay });
    for (const o of desk.orders) add(tr('Orders', 'অর্ডার'), `o${o.id}`, o.buyerName, `${orderWords.text(o.orderStatus, language)} · ${lotTitle(o.productTitle, language)}, ${formatQuantity(o.quantity, o.unitType, language)} · ${formatCurrency(o.totalAmount, language)}`, recordPath('orders', o.orderNumber), o.orderNumber, orderHay(o));
    for (const s of desk.shipments) add(tr('Shipments', 'চালান'), `s${s.id}`, lotTitle(loadName(s), language), `${shipmentWords.text(s.status, language)} · ${formatTemp(s.currentTempCelsius, language)} · ${s.driverName}`, recordPath('logistics', s.trackingCode), s.trackingCode, shipmentHay(s));
    for (const p of desk.products) add(tr('Lots', 'লট'), `p${p.id}`, lotTitle(p.title, language), `${lotWords.text(stockStatus(p.quantityAvailable, p.status, desk.settings.lowStock), language)} · ${formatQuantity(p.quantityAvailable, p.unitType, language)} · ${p.farmerName}`, recordPath('products', p.batchNumber), p.batchNumber, lotHay(p, desk.settings.lowStock));
    for (const u of desk.users) add(tr('Members', 'সদস্য'), `u${u.id}`, u.full_name, `${roleWords.text(u.role, language)} · ${u.business_name}`, recordPath('users', u.id), undefined, memberHay(u));
    for (const w of desk.warehouses) add(tr('Warehouses', 'গুদাম'), `w${w.id}`, placeText(w.name, language), w.address, recordPath('warehouses', w.code), w.code, warehouseHay(w));
    for (const c of desk.categories) add(tr('Categories', 'ক্যাটাগরি'), `c${c.id}`, translateCategoryName(c.name, language), translateCategoryDescription(c.name, c.description, language), recordPath('categories', c.id), undefined, categoryHay(c));
    for (const i of desk.inquiries) add(tr('Enquiries', 'জিজ্ঞাসা'), `i${i.id}`, i.name, `${enquiryWords.text(i.status, language)} · ${i.message.slice(0, 80)}`, recordPath('enquiries', i.id), i.reference, enquiryHay(i));
    for (const p of pages) add(tr('Pages', 'পাতা'), p.path, p.label, '', p.path, undefined, plain(p.names));
    return hits;
  }, [open, desk.orders, desk.shipments, desk.products, desk.users, desk.warehouses, desk.categories, desk.inquiries, desk.settings.lowStock, pages, language, tr]);

  const found = useMemo(() => {
    const words = wordsIn(q);
    const pageGroup = tr('Pages', 'পাতা');
    if (!words.length) return all.filter((h) => h.group === pageGroup);
    const phrase = words.join(' ');
    const matched = all.filter((h) => matches(words, h.hay));
    const rank = (h: Hit) => (plain(h.code ?? '').endsWith(phrase) ? 0 : plain(h.title).startsWith(phrase) ? 1 : plain(h.title).includes(phrase) ? 2 : 3);
    const groups = new Map<string, Hit[]>();
    for (const h of matched) groups.set(h.group, [...(groups.get(h.group) ?? []), h]);
    return [...groups.values()]
      .map((g) => g.sort((a, b) => rank(a) - rank(b)))
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .flatMap((g) => g.slice(0, PER_GROUP));
  }, [q, all, tr]);

  useEffect(() => setAt(0), [q]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const go = (h?: Hit) => {
    if (!h) return;
    onClose();
    navigate(h.to);
  };

  return (
    <Dialog open={open} onClose={onClose} wide title={tr('Search', 'খুঁজুন')}>
      <div className="relative -mt-1">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ink-3" strokeWidth={1.6} />
        <input
          data-autofocus
          role="combobox"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={found[at] ? `hit-${at}` : undefined}
          aria-label={tr('Search orders, lots, members and shipments', 'অর্ডার, লট, সদস্য ও চালান খুঁজুন')}
          placeholder={tr('Order, lot, member, truck or phone number', 'অর্ডার, লট, সদস্য, ট্রাক বা ফোন নম্বর')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => (found.length ? (n + 1) % found.length : 0)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => (found.length ? (n - 1 + found.length) % found.length : 0)); }
            else if (e.key === 'Enter') { e.preventDefault(); go(found[at]); }
          }}
          className="agri-input h-12 pl-11"
        />
      </div>
      <p className="sr-only" aria-live="polite">{q && tr(`${found.length} ${found.length === 1 ? 'result' : 'results'}`, `${formatNumber(found.length, 'bn')}টি ফল`)}</p>
      <ul ref={list} id="palette-list" role="listbox" aria-label={tr('Results', 'ফলাফল')} className="mt-3 h-[min(24rem,50dvh)] overflow-y-auto">
        {found.map((h, i) => (
          <li key={h.id} role="presentation">
            {h.group !== found[i - 1]?.group && <p className="label px-3 pb-1 pt-4 text-ink-3 first:pt-1">{h.group}</p>}
            <div id={`hit-${i}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => go(h)} className={`flex min-h-11 cursor-pointer items-center gap-3 border-l-2 px-3 py-2 ${i === at ? 'border-grain bg-sunken' : 'border-transparent'}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{h.title}</span>
                {h.sub && <span className="block truncate text-sm text-ink-3">{h.sub}</span>}
              </span>
              {h.code && <span className="hidden shrink-0 font-mono text-xs text-ink-3 sm:block">{h.code}</span>}
              <CornerDownLeft aria-hidden className={`size-4 shrink-0 text-ink-3 ${i === at ? '' : 'invisible'}`} strokeWidth={1.6} />
            </div>
          </li>
        ))}
        {q && !found.length && <li className="px-3 py-12 text-center text-ink-2">{tr(`Nothing matches “${q}”. Try part of a name, or the last digits of a code.`, `“${q}” মেলেনি। নামের অংশ বা কোডের শেষ কয়েকটি সংখ্যা লিখে দেখুন।`)}</li>}
      </ul>
    </Dialog>
  );
}
