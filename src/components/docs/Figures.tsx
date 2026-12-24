import { useLanguage } from '../../context/LanguageContext';
import type { DocsFigures } from '../../types/docs';
import { figureRows } from './words';

/** Counts from the records, in a ruled strip. */
export default function Figures({ figures }: { figures: DocsFigures | null }) {
  const { language, tr } = useLanguage();
  if (!figures) return <p className="border-y border-line py-4 text-ink-3">{tr('Counting the records.', 'রেকর্ড গোনা হচ্ছে।')}</p>;
  return (
    <dl className="my-6 grid grid-cols-2 gap-x-6 border-y border-line sm:grid-cols-5">
      {figureRows(figures, tr, language).map(([k, v]) => (
        <div key={k} className="flex flex-col-reverse justify-end py-4">
          <dt className="mt-1 text-sm leading-snug text-ink-3">{k}</dt>
          <dd className="display text-4xl tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
