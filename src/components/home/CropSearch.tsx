/* The search box on the home page: suggests lots as you type, and opens the market with the words. */
import { useId, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { ProductItem } from '../../mockData';
import CropArt from '../../ui/CropArt';
import { formatCurrency, formatUnit } from '../../utils/formatters';
import { matching, NO_FILTERS, readFilters, writeFilters } from '../market/filters';
import { lotPath } from '../market/LotCard';
import { lotTitle } from '../market/names';
import { districtName, districtOf } from '../market/places';

const market = (q: string) => `/marketplace?${writeFilters(new URLSearchParams(), { ...NO_FILTERS, q })}`;

export default function CropSearch({ lots }: { lots: ProductItem[] }) {
  const { tr, language } = useLanguage();
  const navigate = useNavigate();
  const id = useId();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);

  const hits = useMemo(
    () => (q.trim() ? matching(lots, { ...readFilters(new URLSearchParams()), q: q.trim() }).filter((l) => l.quantityAvailable > 0).slice(0, 5) : []),
    [lots, q]
  );
  const shown = open && q.trim() !== '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(shown && hits[at] ? lotPath(hits[at]) : market(q.trim()));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return setOpen(false);
    if (!hits.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    setOpen(true);
    setAt((n) => (e.key === 'ArrowDown' ? (n + 1) % hits.length : n <= 0 ? hits.length - 1 : n - 1));
  };

  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <form role="search" onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-2 shadow-[var(--lift)] focus-within:border-bright">
        <Search aria-hidden className="ml-2 size-5 shrink-0 text-leaf" strokeWidth={2} />
        <input
          type="text"
          role="combobox"
          aria-label={tr('Search for a crop', 'ফসল খুঁজুন')}
          aria-expanded={shown && hits.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={shown && at >= 0 ? `${id}-${at}` : undefined}
          autoComplete="off"
          value={q}
          placeholder={tr('Tomato, rice, milk…', 'টমেটো, চাল, দুধ…')}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(-1); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className="min-h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-ink-3"
        />
        <button type="submit" className="agri-btn agri-btn-primary">{tr('Search', 'খুঁজুন')}</button>
      </form>
      {shown && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          <ul id={`${id}-list`} role="listbox" aria-label={tr('Lots', 'লট')}>
            {hits.map((l, i) => {
              const district = districtOf(l.farmLocation);
              return (
                <li
                  key={l.id}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === at}
                  onPointerDown={(e) => e.preventDefault()}
                  onPointerMove={() => setAt(i)}
                  onClick={() => navigate(lotPath(l))}
                  className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${i === at ? 'bg-sunken' : ''}`}
                >
                  <span className="size-11 shrink-0 overflow-hidden rounded-lg"><CropArt title={l.title} category={l.category} imageUrl={l.imageUrl} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{lotTitle(l.title, language)}</span>
                    {district && <span className="block text-sm text-ink-3">{districtName(district, language)}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(l.unitPrice, language)}<span className="text-sm font-normal text-ink-3">/{formatUnit(l.unitType, language)}</span></span>
                </li>
              );
            })}
          </ul>
          {!hits.length && <p role="status" className="px-4 py-3 text-sm text-ink-2">{tr('Nothing by that name is on sale right now.', 'এই নামে এখন কিছু বিক্রিতে নেই।')}</p>}
        </div>
      )}
    </div>
  );
}
