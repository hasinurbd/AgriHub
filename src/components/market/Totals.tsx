import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import type { OrderPricingBreakdown } from '../../utils/pricing';

/** Produce, discount, delivery, VAT, total. The same lines in the cart, on a lot page and after ordering. */
export default function Totals({ b, compact = false }: { b: Pick<OrderPricingBreakdown, 'subtotal' | 'discount' | 'shipping' | 'tax' | 'taxRate' | 'grandTotal' | 'couponCode' | 'couponApplied'>; compact?: boolean }) {
  const { language, tr } = useLanguage();
  const row = 'flex items-baseline justify-between gap-4 py-1.5';
  const money = (n: number) => <span className="tabular-nums text-ink">{formatCurrency(n, language)}</span>;
  return (
    <dl className={compact ? 'text-sm' : 'text-[15px]'}>
      <div className={row}><dt className="text-ink-2">{tr('Produce', 'পণ্য')}</dt><dd>{money(b.subtotal)}</dd></div>
      {b.discount > 0 && (
        <div className={row}><dt className="text-ink-2">{tr('Discount', 'ছাড়')} <span className="font-mono text-sm">{b.couponCode}</span></dt><dd className="tabular-nums text-leaf">−{formatCurrency(b.discount, language)}</dd></div>
      )}
      <div className={row}>
        <dt className="text-ink-2">{tr('Delivery', 'ডেলিভারি')} {b.couponApplied && b.couponCode === 'FREESHIP' && <span className="font-mono text-sm">FREESHIP</span>}</dt>
        <dd>{b.shipping > 0 ? money(b.shipping) : <span className="font-semibold text-leaf">{tr('Free', 'ফ্রি')}</span>}</dd>
      </div>
      <div className={row}>
        <dt className="text-ink-2">{tr(`VAT, ${formatNumber(b.taxRate * 100, 'en')}%`, `ভ্যাট, ${formatNumber(b.taxRate * 100, 'bn')}%`)}</dt>
        <dd>{money(b.tax)}</dd>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="font-semibold">{tr('Total', 'মোট')}</dt>
        <dd className="display text-[1.75rem] tabular-nums leading-none" data-testid="grand-total">{formatCurrency(b.grandTotal, language)}</dd>
      </div>
    </dl>
  );
}
