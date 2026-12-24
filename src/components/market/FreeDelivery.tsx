import { motion } from 'motion/react';
import { useLanguage } from '../../context/LanguageContext';
import { formatCurrency } from '../../utils/formatters';
import { FREE_SHIPPING_THRESHOLD } from '../../utils/pricing';

/** How far this order is from free delivery. */
export default function FreeDelivery({ subtotal }: { subtotal: number }) {
  const { tr } = useLanguage();
  const left = FREE_SHIPPING_THRESHOLD - subtotal, p = Math.min(1, subtotal / FREE_SHIPPING_THRESHOLD);
  return (
    <div>
      <div className="h-[3px] overflow-hidden bg-line">
        <motion.div className="h-full origin-left bg-leaf" initial={false} animate={{ scaleX: p }} transition={{ type: 'spring', stiffness: 140, damping: 24 }} />
      </div>
      <p className="mt-1.5 text-sm text-ink-2">
        {left > 0
          ? tr(`Add ${formatCurrency(left, 'en')} more produce for free delivery.`, `আর ${formatCurrency(left, 'bn')} মূল্যের পণ্য নিলে ডেলিভারি ফ্রি।`)
          : tr('Delivery is free on this order.', 'এই অর্ডারে ডেলিভারি ফ্রি।')}
      </p>
    </div>
  );
}
