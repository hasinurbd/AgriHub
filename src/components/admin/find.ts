/* What a record can be found by. Both languages count, whichever one the console is shown in. */
import { translateCategoryName, translateRole } from '../../context/LanguageContext';
import type { OfflineCategory, OfflineOrder, OfflineProduct, OfflineShipment, OfflineUser, OfflineWarehouse } from '../../lib/offlineDb';
import type { Inquiry } from '../../lib/inquiries';
import { stockStatus } from '../../lib/orderFlow';
import { enquiryWords, lotWords, orderWords, paymentWords, roleWords, shipmentWords, storeWords } from '../../pages/admin/labels';
import { farmOf, lotTitle, placeText } from '../market/names';
import { districtName, districtOf } from '../market/places';
import { personText } from '../portal/roles';
import { latinDigits } from '../portal/validate';

type Text = string | null | undefined;

/** One spelling for the ways a word is typed: Bangla or Latin digits, composed letters, long or short vowels. */
export const plain = (s: string) => latinDigits(s).normalize('NFC').toLowerCase().replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/জুদ/g, 'জুত');
export const wordsIn = (q: string) => plain(q).split(/\s+/).filter(Boolean);
export const matches = (words: string[], hay: string) => words.every((w) => hay.includes(w));

const hay = (...parts: Text[]) => plain(parts.filter(Boolean).join(' '));
const phone = (p: Text) => (p ? `${p} ${p.replace(/\D/g, '')} ${p.replace(/\D/g, '').replace(/^880/, '0')}` : '');
const place = (p: Text) => {
  if (!p) return '';
  const d = districtOf(p);
  return `${p} ${placeText(p, 'bn')} ${d ? `${d} ${districtName(d, 'bn')}` : ''}`;
};
const lot = (t: Text) => {
  const name = (t ?? '').replace(/\s*\([^()]*\d[^()]*\)\s*$/, '');
  return `${t ?? ''} ${lotTitle(name, 'en')} ${lotTitle(name, 'bn')}`;
};
const person = (p: Text) => (p ? `${p} ${personText(p, 'bn')}` : '');
const both = <K extends string>(words: { text: (k: K, l: 'en' | 'bn') => string }, key: K) => `${words.text(key, 'en')} ${words.text(key, 'bn')}`;
const grower = (name: Text) => {
  const bn = farmOf(name ?? '', 'bn');
  return `${name ?? ''} ${bn.person} ${bn.farm}`;
};

export const orderHay = (o: OfflineOrder) =>
  hay(o.orderNumber, o.invoiceNumber, person(o.buyerName), phone(o.buyerPhone), o.buyerEmail, lot(o.productTitle), o.batchNumber, ...(o.items ?? []).map((i) => lot(i.title)), both(orderWords, o.orderStatus), both(paymentWords, o.paymentStatus));
export const shipmentHay = (s: OfflineShipment) =>
  hay(s.trackingCode, s.orderNumber, lot(s.product), person(s.driverName), phone(s.driverPhone), s.vehicleNumber, person(s.supplierName), place(s.originHub), place(s.destinationHub), both(shipmentWords, s.status));
export const lotHay = (p: OfflineProduct, lowStock: number) =>
  hay(lot(p.title), p.batchNumber, grower(p.farmerName), place(p.farmLocation), p.category, translateCategoryName(p.category, 'bn'), both(lotWords, stockStatus(p.quantityAvailable, p.status, lowStock)), p.isOrganic ? 'organic অর্গানিক' : '');
export const memberHay = (u: OfflineUser) =>
  hay(person(u.full_name), person(u.business_name), u.email, phone(u.phone), u.tax_or_nid_no, place(u.address), both(roleWords, u.role), translateRole(u.role, 'bn'));
export const warehouseHay = (w: OfflineWarehouse) => hay(w.name, placeText(w.name, 'bn'), w.code, place(w.region), place(w.address), person(w.managerName), both(storeWords, w.status));
export const categoryHay = (c: OfflineCategory) => hay(c.name, translateCategoryName(c.name, 'bn'), c.slug, c.description);
export const enquiryHay = (i: Inquiry) => hay(i.name, i.organization, i.email, phone(i.phone), i.reference, i.message, both(enquiryWords, i.status), i.role === 'other' ? 'other অন্যান্য' : both(roleWords, i.role));
