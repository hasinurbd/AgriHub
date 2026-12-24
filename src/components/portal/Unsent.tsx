/* Changes the server has not taken: the ones still waiting, and the ones it refused with its reason.
   Without a server there are none, because saving here is all there is. */
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { onServer, type SyncQueueItem } from '../../lib/offlineDb';
import type { SaveOutcome } from '../../lib/syncService';
import { lotTitle } from '../market/names';
import type { Run } from './kit';
import type { Tr } from './validate';

const refusal = (reason: string, code: string | undefined, tr: Tr) =>
  code === 'ordered'
    ? tr(reason, 'ক্রেতারা এই লট থেকে অর্ডার করেছেন, তাই এর নাম, একক বা ব্যাচ নম্বর আর বদলানো যাবে না। নতুন লট দিন।')
    : code === 'stock_moved'
    ? tr(reason, 'এর মধ্যে নতুন অর্ডার এসেছে, তাই মজুত আপনার জানা পরিমাণের চেয়ে কম। পরিমাণ আবার ঠিক করুন।')
    : code === 'unverified'
    ? tr('We are still checking your papers. Try this again once your account is verified.', 'আপনার কাগজপত্র এখনও দেখা হচ্ছে। অ্যাকাউন্ট যাচাই হলে আবার চেষ্টা করুন।')
    : tr(reason, `সার্ভার জানিয়েছে: ${reason}`);

export function unsentText(o: Exclude<SaveOutcome, { state: 'sent' }>, tr: Tr): string {
  if (o.state === 'refused') return `${tr('Refused', 'ফেরত এসেছে')}: ${refusal(o.reason, o.code, tr)}`;
  if (o.state === 'clash') return tr('Somebody else changed this too. Choose which version stays, in Settings.', 'অন্য কেউও এটি বদলেছেন। কোনটি থাকবে সেটিংসে বেছে নিন।');
  return tr('Saved here, waiting to send. Nobody else sees it yet.', 'এখানে রাখা আছে, পাঠানোর অপেক্ষায়। অন্য কেউ এখনও দেখছেন না।');
}

/** What to say about one record in a list, or null when the server has it. */
export function useUnsent(type: SyncQueueItem['entityType']): (id: number) => { text: string; refused: boolean } | null {
  const { tr } = useLanguage();
  const { queueItems } = useOfflineSync();
  return (id) => {
    const open = onServer ? queueItems.filter((q) => q.entityType === type && q.entityId === id && q.status !== 'completed') : [];
    if (!open.length) return null;
    const bad = open.find((q) => q.status === 'failed');
    return bad ? { text: `${tr('Refused', 'ফেরত এসেছে')}: ${refusal(bad.lastError ?? '', bad.errorCode, tr)}`, refused: true } : { text: tr('Waiting to send', 'পাঠানোর অপেক্ষায়'), refused: false };
  };
}

export default function Unsent({ run, busy }: { run: Run; busy: string | null }) {
  const { language, tr } = useLanguage();
  const { queueItems, triggerSync, discardChange } = useOfflineSync();
  const open = onServer ? queueItems.filter((q) => q.status !== 'completed').reverse() : [];
  if (!open.length) return null;
  const refused = open.filter((q) => q.status === 'failed').length;
  const names = (q: SyncQueueItem) => (q.entityType === 'product' ? lotTitle(q.entityLabel, language) : q.entityLabel);
  return (
    <section aria-label={tr('Not on the server yet', 'এখনও সার্ভারে যায়নি')} className={`mt-6 border-l-2 pl-4 ${refused ? 'border-chili' : 'border-grain'}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="font-semibold">{refused ? tr('Some changes were refused. They are only in this browser.', 'কিছু পরিবর্তন ফেরত এসেছে। এগুলো শুধু এই ব্রাউজারে আছে।') : tr('Waiting to send. Buyers and carriers do not see these yet.', 'পাঠানোর অপেক্ষায়। ক্রেতা বা পরিবহনকারী এখনও দেখছেন না।')}</h2>
        <button type="button" disabled={busy !== null} onClick={() => void run('send', () => triggerSync(true).then((r) => { if (!r.synced) throw new Error(r.failed ? tr('The server refused it again.', 'সার্ভার আবার ফেরত দিয়েছে।') : r.message); }), tr('Sent.', 'পাঠানো হয়েছে।'))} className="agri-btn agri-btn-secondary agri-btn-sm min-h-11!">{tr('Send again', 'আবার পাঠান')}</button>
      </div>
      <ul className="mt-2 max-w-3xl">
        {open.map((q) => (
          <li key={q.id} className="flex items-start justify-between gap-4 border-t border-line py-2">
            <span className="min-w-0"><span className="break-words font-semibold">{names(q)}</span><span className={`block text-sm ${q.status === 'failed' ? 'text-chili' : 'text-ink-2'}`}>{q.status === 'failed' ? refusal(q.lastError ?? '', q.errorCode, tr) : tr('Waiting', 'অপেক্ষায়')}</span></span>
            {q.status !== 'syncing' && <button type="button" disabled={busy !== null} onClick={() => void run('drop', () => discardChange(q.id!), tr('Undone.', 'বাদ দেওয়া হয়েছে।'))} className="agri-btn agri-btn-ghost agri-btn-sm min-h-11! shrink-0">{tr('Undo it', 'বাদ দিন')}</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
