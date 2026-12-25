/* The market as a dense table, for people who buy by the numbers. */
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import type { ProductItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, formatDate, formatNumber, formatQuantity, formatTemp, formatUnit } from '../../utils/formatters';
import { CropArt } from '../../ui/CropArt';
import type { Sort } from './filters';
import { ageOf } from './filters';
import { lotPath } from './LotCard';
import { farmOf, lotTitle } from './names';
import { districtName, districtOf } from './places';
import { firstQty } from './QtyStepper';

function Ledger({ lots, hot, cart, sort, onSort, onHot, onAdd }: { lots: ProductItem[]; hot: (lot: ProductItem) => boolean; cart: Map<number, number>; sort: Sort; onSort: (s: Sort) => void; onHot: (id: number | null) => void; onAdd: (lot: ProductItem, quantity: number) => void }) {
  const { language, tr } = useLanguage();
  const most = Math.max(1, ...lots.map((l) => l.quantityAvailable));
  const head = (label: string, down: Sort | null, up: Sort | null, className = '') => {
    const at = sort === down ? 'descending' : sort === up ? 'ascending' : undefined;
    const next = (sort === down ? up : down) ?? down ?? up;
    return (
      <th scope="col" aria-sort={next ? at ?? 'none' : undefined} className={`border-b border-line p-0 text-sm font-semibold ${className}`}>
        {next ? (
          <button type="button" onClick={() => onSort(next)} className={`inline-flex min-h-11 w-full items-center gap-1 px-3 hover:text-leaf ${/text-right/.test(className) ? 'justify-end' : ''}`}>
            {label}
            {at === 'ascending' ? <ArrowUp className="size-3.5" aria-hidden /> : at === 'descending' ? <ArrowDown className="size-3.5" aria-hidden /> : <span aria-hidden className="size-3.5" />}
          </button>
        ) : <span className="block px-3 py-2.5">{label}</span>}
      </th>
    );
  };
  const td = 'border-b border-line px-3 py-2';
  return (
    <div className="relative -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" tabIndex={0} role="region" aria-label={tr('Lots, as a table', 'লটের তালিকা')}>
      <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
        <thead>
          <tr>
            {head(tr('Lot', 'লট'), null, null)}
            {head(tr('Harvested', 'তোলা'), null, 'fresh', 'text-right')}
            {head(tr('Best before', 'মেয়াদ'), null, 'expiry', 'text-right')}
            {head(tr('Keep at', 'তাপমাত্রা'), null, null, 'text-right')}
            {head(tr('In stock', 'মজুত'), 'stock', null, 'text-right')}
            {head(tr('Price', 'দাম'), 'price_desc', 'price_asc', 'text-right')}
            <th scope="col" className="border-b border-line"><span className="sr-only">{tr('Add', 'যোগ')}</span></th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => {
            const name = lotTitle(lot.title, language), farm = farmOf(lot.farmerName, language), d = districtOf(lot.farmLocation), age = ageOf(lot);
            const left = lot.quantityAvailable, q = firstQty(lot.unitType, left), had = cart.get(lot.id) ?? 0;
            return (
              <tr key={lot.id} onPointerEnter={() => onHot(lot.id)} onPointerLeave={() => onHot(null)} className={`transition-colors ${hot(lot) ? 'bg-sunken' : ''} ${left <= 0 ? 'text-ink-3' : ''}`}>
                <td className={`${td} pl-0`}>
                  <div className="flex items-center gap-3">
                    <span className="size-11 shrink-0 overflow-hidden rounded-lg"><CropArt title={lot.title} category={lot.category} imageUrl={lot.imageUrl} /></span>
                    <span className="min-w-0">
                      <Link to={lotPath(lot)} className="text-[15px] font-semibold hover:underline">{name}</Link>
                      {lot.isOrganic && <span className="ml-2 text-leaf">{tr('organic', 'অর্গানিক')}</span>}
                      <span className="block text-ink-3">{farm.farm || farm.person}{d && `, ${districtName(d, language)}`}</span>
                    </span>
                  </div>
                </td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{age === null ? '–' : age === 0 ? tr('today', 'আজ') : tr(`${age} d ago`, `${formatNumber(age, 'bn')} দিন আগে`)}</td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{lot.expiryDate ? formatDate(lot.expiryDate, language, { year: false }) : '–'}</td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{Number.isFinite(lot.storageTempCelsius) ? formatTemp(lot.storageTempCelsius, language) : '–'}</td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>
                  {left > 0 ? formatQuantity(left, lot.unitType, language) : tr('Sold out', 'শেষ')}
                  <span aria-hidden className="mt-1 block h-[3px] bg-line"><span className="block h-full origin-left bg-leaf" style={{ transform: `scaleX(${left / most})` }} /></span>
                </td>
                <td className={`${td} whitespace-nowrap text-right`}><span className="text-[15px] font-semibold tabular-nums">{formatCurrency(lot.unitPrice, language)}</span> <span className="text-ink-3">/ {formatUnit(lot.unitType, language)}</span></td>
                <td className={`${td} pr-0 text-right`}>
                  {left > 0 && (
                    <button type="button" onClick={() => onAdd(lot, q)} aria-label={tr(`Add ${formatQuantity(q, lot.unitType, 'en')} of ${name}${had ? `, ${formatQuantity(had, lot.unitType, 'en')} in your cart` : ''}`, `${name}, ${formatQuantity(q, lot.unitType, 'bn')} যোগ করুন`)} className={`rounded-xl inline-flex min-h-11 items-center gap-1 whitespace-nowrap border px-3 font-semibold tabular-nums hover:border-leaf hover:bg-leaf hover:text-on-leaf ${had ? 'border-leaf text-leaf' : 'border-ink/30'}`}>
                      <Plus className="size-4" strokeWidth={1.75} />{formatQuantity(q, lot.unitType, language)}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export default memo(Ledger);
