/* Market filters: what the address says, and which lots that leaves. */
import type { ProductItem } from '../../mockData';
import { translateCategoryName } from '../../context/LanguageContext';
import { daysSince } from '../../utils/formatters';
import { latinDigits } from '../portal/validate';
import { farmOf, lotTitle } from './names';
import { districtName, districtOf } from './places';

export const SORTS = ['fresh', 'price_asc', 'price_desc', 'stock', 'expiry'] as const;
export type Sort = (typeof SORTS)[number];

export interface Filters {
  q: string;
  category: string;
  organic: boolean;
  district: string;
  min: number | null;
  max: number | null;
  /** At most this many days since harvest. */
  fresh: number | null;
  sold: boolean;
  sort: Sort;
  view: 'grid' | 'ledger';
}

const num = (v: string | null) => (v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);

export function readFilters(p: URLSearchParams): Filters {
  const sort = p.get('sort') as Sort;
  return {
    q: p.get('q') ?? p.get('search') ?? '',
    category: p.get('category') === 'all' ? '' : p.get('category') ?? '',
    organic: p.get('organic') === 'true' || p.get('organic') === '1',
    district: districtOf(p.get('district') ?? '') ?? '',
    min: num(p.get('min')),
    max: num(p.get('max')),
    fresh: num(p.get('fresh')),
    sold: p.get('sold') === '1',
    sort: SORTS.includes(sort) ? sort : 'fresh',
    view: p.get('view') === 'ledger' ? 'ledger' : 'grid'
  };
}

/** The address with `change` applied. Defaults are left out, so a plain market is a plain address. */
export function writeFilters(prev: URLSearchParams, change: Partial<Filters>): URLSearchParams {
  const next = new URLSearchParams(prev);
  if ('q' in change) next.delete('search');
  for (const [k, v] of Object.entries(change)) {
    if (v === null || v === '' || v === false || (k === 'sort' && v === 'fresh') || (k === 'view' && v === 'grid')) next.delete(k);
    else next.set(k, v === true ? (k === 'organic' ? 'true' : '1') : String(v));
  }
  return next;
}

export const NO_FILTERS: Partial<Filters> = { q: '', category: '', organic: false, district: '', min: null, max: null, fresh: null, sold: false };

/** Days since harvest; lots harvested in the future count as today, and undated ones as null. */
export const ageOf = (lot: ProductItem) => {
  const d = daysSince(lot.harvestDate);
  return d === null ? null : Math.max(0, d);
};

const inCategory = (lot: ProductItem, category: string) => !category || lot.category.toLowerCase().includes(category.toLowerCase());

const words = new WeakMap<ProductItem, string>();
function wordsOf(lot: ProductItem): string {
  let w = words.get(lot);
  if (!w) {
    const farm = farmOf(lot.farmerName, 'bn'), district = districtOf(lot.farmLocation);
    w = [
      lot.title, lotTitle(lot.title, 'bn'), lot.category, translateCategoryName(lot.category, 'bn'), lot.batchNumber, lot.farmerName, farm.person, farm.farm,
      lot.farmLocation, district && districtName(district, 'bn'), lot.isOrganic ? 'organic অর্গানিক' : ''
    ].join(' ').normalize('NFC').toLowerCase();
    words.set(lot, w);
  }
  return w;
}

export type Facet = 'category' | 'district' | 'price' | 'fresh';

/** Lots that pass every filter; `except` leaves one out, for the counts beside its own control. */
export function matching(lots: ProductItem[], f: Filters, except?: Facet): ProductItem[] {
  const terms = latinDigits(f.q).normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
  return lots.filter((lot) => {
    if (!f.sold && lot.quantityAvailable <= 0) return false;
    if (f.organic && !lot.isOrganic) return false;
    if (except !== 'category' && !inCategory(lot, f.category)) return false;
    if (except !== 'district' && f.district && districtOf(lot.farmLocation) !== f.district) return false;
    if (except !== 'price' && ((f.min !== null && lot.unitPrice < f.min) || (f.max !== null && lot.unitPrice > f.max))) return false;
    if (except !== 'fresh' && f.fresh !== null && (ageOf(lot) ?? Infinity) > f.fresh) return false;
    return terms.every((t) => wordsOf(lot).includes(t));
  });
}

export function sorted(lots: ProductItem[], sort: Sort): ProductItem[] {
  const by: Record<Sort, (a: ProductItem, b: ProductItem) => number> = {
    fresh: (a, b) => (ageOf(a) ?? 9999) - (ageOf(b) ?? 9999),
    price_asc: (a, b) => a.unitPrice - b.unitPrice,
    price_desc: (a, b) => b.unitPrice - a.unitPrice,
    stock: (a, b) => b.quantityAvailable - a.quantityAvailable,
    expiry: (a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999')
  };
  // Sold-out lots go last whatever the order.
  return [...lots].sort((a, b) => Number(a.quantityAvailable <= 0) - Number(b.quantityAvailable <= 0) || by[sort](a, b) || a.id - b.id);
}
