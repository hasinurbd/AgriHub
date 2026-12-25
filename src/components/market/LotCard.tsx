import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus, Thermometer } from 'lucide-react';
import type { ProductItem } from '../../mockData';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, formatDate, formatNumber, formatQuantity, formatTemp, formatUnit } from '../../utils/formatters';
import { CropArt } from '../../ui/CropArt';
import { Chip } from '../../ui';
import { useTilt } from '../../ui/useTilt';
import { ageOf } from './filters';
import { farmOf, lotTitle } from './names';
import { districtName, districtOf } from './places';
import QtyStepper, { firstQty } from './QtyStepper';

export const lotPath = (lot: Pick<ProductItem, 'batchNumber' | 'id'>) => `/marketplace/${encodeURIComponent(lot.batchNumber || lot.id)}`;

/** Milk is milked and ghee is made; everything else is harvested. */
const VERBS = {
  milk: ['Milked', 'দোয়ানো', 'Milking day', 'দোয়ানোর দিন'],
  made: ['Made', 'তৈরি', 'Day it was made', 'তৈরির দিন'],
  crop: ['Harvested', 'তোলা', 'Harvest day', 'তোলার দিন']
} as const;
const verbOf = (lot: ProductItem) => VERBS[/milk|দুধ/i.test(lot.title) ? 'milk' : /dairy|দুগ্ধ/i.test(lot.category) || /\boil\b|তেল/i.test(lot.title) ? 'made' : 'crop'];

/** "Harvested yesterday", and the name of that day. */
export function useAge() {
  const { tr, language } = useLanguage();
  const age = (lot: ProductItem) => {
    const d = ageOf(lot), [en, bn] = verbOf(lot);
    return d === null ? tr('No date given', 'তারিখ দেওয়া নেই') : d === 0 ? tr(`${en} today`, `আজ ${bn}`) : d === 1 ? tr(`${en} yesterday`, `গতকাল ${bn}`) : tr(`${en} ${d} days ago`, `${formatNumber(d, language)} দিন আগে ${bn}`);
  };
  age.day = (lot: ProductItem) => tr(verbOf(lot)[2], verbOf(lot)[3]);
  return age;
}

interface CardProps {
  lot: ProductItem;
  wide?: boolean;
  hot: boolean;
  inCart: number;
  lowStock: number;
  onHot: (id: number | null) => void;
  onAdd: (lot: ProductItem, quantity: number) => void;
}

const LotCard = memo(function LotCard({ lot, wide = false, hot, inCart, lowStock, onHot, onAdd }: CardProps) {
  const { language, tr } = useLanguage();
  const age = useAge();
  const tilt = useTilt(5);
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(() => firstQty(lot.unitType, lot.quantityAvailable));
  const name = lotTitle(lot.title, language), farm = farmOf(lot.farmerName, language), district = districtOf(lot.farmLocation);
  const left = lot.quantityAvailable, soldOut = left <= 0;
  const facts: [string, string][] = [
    [tr('Best before', 'মেয়াদ'), lot.expiryDate ? formatDate(lot.expiryDate, language) : ''],
    [tr('Grower', 'চাষি'), farm.person],
    [tr('Batch', 'ব্যাচ'), lot.batchNumber]
  ];
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ layout: { duration: 0.42, ease: [0.3, 0.7, 0.1, 1] }, opacity: { duration: 0.25 } }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHot(lot.id)}
      style={tilt.style}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={() => { onHot(null); tilt.level(); }}
      onFocus={() => onHot(lot.id)}
      onBlur={() => onHot(null)}
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-200 hover:shadow-[var(--lift)] ${hot ? 'border-bright' : 'border-line'} ${wide ? 'sm:col-span-2' : ''}`}
    >
      <div className={`rounded-xl relative overflow-hidden ${wide ? 'aspect-[4/3] sm:aspect-[8/3.6]' : 'aspect-[4/3]'}`}>
        <div className={`size-full transition-transform duration-700 ease-out group-hover:scale-[1.045] ${soldOut ? 'opacity-45 grayscale' : ''}`}><CropArt title={lot.title} category={lot.category} imageUrl={lot.imageUrl} /></div>
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {lot.isOrganic && <Chip tone="leaf" className="py-1!">{tr('Organic', 'অর্গানিক')}</Chip>}
          {soldOut ? <Chip tone="chili" className="py-1!">{tr('Sold out', 'শেষ')}</Chip> : left <= lowStock && <Chip tone="grain" className="py-1!">{tr('Running low', 'কমে আসছে')}</Chip>}
        </div>
        <dl data-theme="dark" className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-canvas/94 px-4 py-3 text-sm text-ink transition-transform duration-300 ease-out group-focus-within:translate-y-0 group-hover:translate-y-0 max-sm:hidden">
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-0.5"><dt className="text-ink-3">{k}</dt><dd className="truncate text-right">{v}</dd></div>)}
        </dl>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className={`display text-balance ${wide ? 'text-[1.7rem] sm:text-[2.1rem]' : 'text-[1.5rem]'} leading-[1.12]!`}>
          <Link to={lotPath(lot)} className="outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-leaf">{name}</Link>
        </h3>
        <p className="mt-1 text-sm text-ink-2">{farm.farm || farm.person}{district && <span className="text-ink-3">, {districtName(district, language)}</span>}</p>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          <span>{age(lot)}</span>
          {Number.isFinite(lot.storageTempCelsius) && <span className="inline-flex items-center gap-1"><Thermometer className="size-4 text-river" strokeWidth={1.75} aria-hidden />{formatTemp(lot.storageTempCelsius, language)}</span>}
        </p>

        <div className="mt-auto pt-4">
          <div className="flex items-end justify-between gap-3 border-t border-line pt-3">
            <div className="min-w-0">
              <p className="text-lg font-semibold tabular-nums">{formatCurrency(lot.unitPrice, language)}<span className="ml-1 text-sm font-normal text-ink-3">/ {formatUnit(lot.unitType, language)}</span></p>
              <p className={`text-sm ${inCart ? 'font-semibold text-leaf' : 'text-ink-3'}`}>{inCart ? tr(`${formatQuantity(inCart, lot.unitType, 'en')} in your cart`, `কার্টে ${formatQuantity(inCart, lot.unitType, 'bn')}`) : soldOut ? tr('None left', 'আর নেই') : tr(`${formatQuantity(left, lot.unitType, 'en')} left`, `আছে ${formatQuantity(left, lot.unitType, 'bn')}`)}</p>
            </div>
            {!soldOut && (
              <button type="button" aria-expanded={open} aria-label={open ? tr(`Close quantity for ${name}`, `${name}: পরিমাণ বন্ধ করুন`) : tr(`Add ${name} to the cart`, `${name} কার্টে যোগ করুন`)} onClick={() => setOpen(!open)} className={`rounded-xl relative z-10 grid size-11 shrink-0 place-items-center border transition-colors ${open ? 'border-leaf bg-leaf text-on-leaf' : 'border-line hover:border-leaf hover:bg-leaf hover:text-on-leaf'}`}>
                <Plus className={`size-5 transition-transform duration-300 ${open ? 'rotate-45' : ''}`} strokeWidth={1.75} />
              </button>
            )}
          </div>
          {open && !soldOut && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="relative z-10 mt-3 flex flex-wrap items-start gap-2">
              <QtyStepper value={Math.min(qty, left)} max={left} unit={lot.unitType} name={name} onChange={setQty} className="min-w-44 flex-1" />
              <button type="button" onClick={() => { onAdd(lot, Math.min(qty, left)); setOpen(false); }} className="agri-btn agri-btn-primary h-12 flex-1 tabular-nums">{tr('Add', 'যোগ')} {formatCurrency(Math.min(qty, left) * lot.unitPrice, language)}</button>
            </motion.div>
          )}
        </div>
      </div>
    </motion.li>
  );
});
export default LotCard;
