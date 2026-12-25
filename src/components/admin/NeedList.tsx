/* What needs a person, as rows with one button each. */
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useDesk } from '../../pages/admin/state';
import type { Need } from '../../pages/admin/needs';
import { TONE_FILL } from './kit';

/** Does the need's next action. */
export function useAct(): (need: Need) => Promise<void> {
  const navigate = useNavigate();
  const { tr } = useLanguage();
  const { start, run } = useDesk();
  const { saveOrderStatusOfflineFirst } = useOfflineSync();
  return async ({ act }) => {
    if ('task' in act) start(act.task);
    else if ('to' in act) navigate(act.to);
    else await run(() => saveOrderStatusOfflineFirst(act.confirm, 'confirmed'), tr(`${act.confirm.orderNumber} confirmed. Book a truck next.`, `${act.confirm.orderNumber} নিশ্চিত হয়েছে। এবার ট্রাক ঠিক করুন।`));
  };
}

export function NeedList({ needs }: { needs: Need[] }) {
  const act = useAct();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <ol>
      <AnimatePresence initial={false}>
        {needs.map((n) => (
          <motion.li key={n.key} layout="position" exit={{ opacity: 0, x: 16 }} transition={{ duration: 0.3 }} className="grid grid-cols-[0.625rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line px-4 last:border-b-0">
            <span aria-hidden className={`size-2.5 ${TONE_FILL[n.tone]}`} />
            <button type="button" onClick={() => navigate(n.to)} className="min-w-0 py-3 text-left hover:underline hover:decoration-line hover:underline-offset-4">
              <span className="block text-[15px] font-semibold leading-snug">
                {n.ask}
                {n.code && <span className="ml-2 hidden whitespace-nowrap font-mono text-xs font-normal text-ink-3 lg:inline">{n.code}</span>}
              </span>
              <span className="mt-0.5 line-clamp-2 text-sm text-ink-3 md:line-clamp-1">{n.reason}</span>
            </button>
            <button
              type="button"
              disabled={busy === n.key}
              onClick={async () => {
                setBusy(n.key);
                await act(n);
                setBusy(null);
              }}
              aria-label={`${n.cta}: ${n.ask}`}
              className="agri-btn agri-btn-secondary agri-btn-sm min-w-24 max-sm:min-h-11 max-sm:min-w-0"
            >
              {n.cta}
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}
