/* Where an order stands, as a line of five steps. */
import { useLanguage } from '../../context/LanguageContext';
import type { OrderItem } from '../../mockData';

const STEPS: OrderItem['orderStatus'][] = ['placed', 'confirmed', 'processing', 'shipped', 'delivered'];

export function useStageWords() {
  const { tr } = useLanguage();
  return {
    placed: tr('Ordered', 'অর্ডার দেওয়া'),
    confirmed: tr('Confirmed', 'নিশ্চিত'),
    processing: tr('Packed', 'প্যাক করা'),
    shipped: tr('On the road', 'পথে'),
    delivered: tr('Delivered', 'পৌঁছেছে'),
    cancelled: tr('Cancelled', 'বাতিল')
  } satisfies Record<OrderItem['orderStatus'], string>;
}

export default function StageLine({ status, late = false }: { status: OrderItem['orderStatus']; late?: boolean }) {
  const { tr } = useLanguage();
  const words = useStageWords();
  if (status === 'cancelled') return <p className="border-t-2 border-chili pt-2 text-sm font-semibold text-chili">{words.cancelled}</p>;
  const now = STEPS.indexOf(status);
  return (
    <ol aria-label={tr('Order progress', 'অর্ডারের অগ্রগতি')} className="grid grid-cols-5 gap-1">
      {STEPS.map((s, i) => {
        const at = i === now, tone = at && late ? 'bg-chili' : at && s !== 'delivered' ? 'bg-bright' : i <= now ? 'bg-leaf' : 'bg-line';
        return (
          <li key={s} aria-current={at ? 'step' : undefined}>
            <span aria-hidden className="block h-[3px] overflow-hidden bg-line"><span className={`block h-full origin-left transition-transform duration-700 ${tone}`} style={{ transform: `scaleX(${i <= now ? 1 : 0})` }} /></span>
            <span className={`mt-1.5 block text-[12px] leading-tight sm:text-sm ${at ? (late ? 'font-semibold text-chili' : 'font-semibold text-ink') : i < now ? 'text-ink-2' : 'text-ink-3'}`}>{words[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
