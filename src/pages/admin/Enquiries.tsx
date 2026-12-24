/* Messages from the contact page: read, answer by e-mail or phone, close. */
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Choices, Confirm, Facts, SearchBox, SheetTitle } from '../../components/admin/kit';
import { latinDigits } from '../../components/portal/validate';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { deleteInquiry, setInquiryStatus, type Inquiry } from '../../lib/inquiries';
import { Chip, Dialog, EmptyState } from '../../ui';
import { formatNumber } from '../../utils/formatters';
import { Head } from './Head';
import { enquiryWords, roleWords } from './labels';
import { useDesk, useOpen, useParam } from './state';
import { ago, full } from './when';

export default function Enquiries() {
  const { language, tr } = useLanguage();
  const { inquiries, refresh, refreshing, say } = useDesk();
  const { saveMode } = useOfflineSync();
  const [status, setStatus] = useParam('status', 'all');
  const [q, setQ] = useParam('q');
  const [openId, setOpen] = useOpen();
  const [leaving, setLeaving] = useState<Inquiry | null>(null);
  const words = latinDigits(q).toLowerCase().split(/\s+/).filter(Boolean);
  const matching = inquiries.filter((i) => words.every((w) => [i.name, i.organization, i.email, i.phone, i.reference, i.message].join(' ').toLowerCase().includes(w)));
  const rows = matching.filter((i) => status === 'all' || i.status === status);
  const opened = inquiries.find((i) => i.id === openId);
  const fresh = inquiries.filter((i) => i.status === 'new').length;
  const from = (i: Inquiry) => (i.role === 'other' ? tr('Other', 'অন্যান্য') : roleWords.text(i.role, language));

  return (
    <>
      <Head title={tr('Enquiries', 'জিজ্ঞাসা')} lead={fresh ? tr(`${fresh} new ${fresh === 1 ? 'message' : 'messages'} from the contact page.`, `যোগাযোগ পাতা থেকে নতুন ${formatNumber(fresh, 'bn')}টি বার্তা।`) : tr('Messages sent from the contact page.', 'যোগাযোগ পাতা থেকে পাঠানো বার্তা।')}>
        {saveMode === 'server' && <button type="button" className="agri-btn agri-btn-secondary" disabled={refreshing} onClick={() => refresh().then(() => say(tr('Up to date.', 'হালনাগাদ হয়েছে।')))}><RefreshCw className="size-4" strokeWidth={1.75} />{tr('Check for new', 'নতুন দেখুন')}</button>}
      </Head>
      {inquiries.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <SearchBox value={q} onChange={setQ} label={tr('Name, phone or words', 'নাম, ফোন বা শব্দ')} />
          <Choices label={tr('Filter enquiries', 'জিজ্ঞাসা বাছুন')} value={status} onChange={setStatus} items={[{ key: 'all', label: tr('All', 'সব'), count: matching.length }, ...enquiryWords.keys.map((k) => ({ key: k as string, label: enquiryWords.text(k, language), count: matching.filter((i) => i.status === k).length }))]} />
        </div>
      )}
      {rows.length ? (
        <ul className="divide-y divide-line border border-line bg-surface">
          {rows.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => setOpen(i.id)} className="grid w-full gap-x-6 gap-y-1 px-4 py-4 text-left transition-colors hover:bg-sunken/60 md:grid-cols-[14rem_minmax(0,1fr)_auto] md:items-start">
                <span className="min-w-0"><span className={`block ${i.status === 'new' ? 'font-semibold' : ''}`}>{i.name}</span><span className="block text-sm text-ink-3">{[from(i), i.organization].filter(Boolean).join(', ')}</span></span>
                <span className="line-clamp-2 min-w-0 break-words text-ink-2">{i.message}</span>
                <span className="flex items-center gap-3 md:flex-col md:items-end md:gap-1.5"><Chip tone={enquiryWords.tone(i.status)}>{enquiryWords.text(i.status, language)}</Chip><time dateTime={i.createdAt} className="text-xs text-ink-3">{ago(i.createdAt, language)}</time></span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={inquiries.length ? tr('No message matches', 'কোনো বার্তা মেলেনি') : tr('No messages yet', 'এখনও কোনো বার্তা নেই')}>
          {inquiries.length ? tr('Try another word or show all.', 'অন্য শব্দ দিন বা সব দেখুন।') : tr('When someone writes from the contact page, it arrives here and on the bell.', 'যোগাযোগ পাতা থেকে কেউ লিখলে এখানে ও ঘণ্টায় দেখা যাবে।')}
        </EmptyState>
      )}

      {opened && !leaving && (
        <Dialog open side onClose={() => setOpen(null)} title={opened.name} footer={
          <div className="grid grid-cols-2 gap-2">
            <a href={`mailto:${encodeURIComponent(opened.email)}?subject=${encodeURIComponent(`AgriHub ${opened.reference}`)}`} onClick={() => opened.status === 'new' && setInquiryStatus(opened.id, 'in_progress')} className="agri-btn agri-btn-primary">{tr('Answer by e-mail', 'ইমেইলে উত্তর')}</a>
            {opened.phone ? <a href={`tel:${opened.phone.replace(/[^\d+]/g, '')}`} className="agri-btn agri-btn-secondary">{tr('Call', 'ফোন করুন')}</a> : <span />}
            {opened.status === 'closed'
              ? <button type="button" className="agri-btn agri-btn-ghost" onClick={() => { setInquiryStatus(opened.id, 'in_progress'); say(tr('Open again.', 'আবার খোলা হয়েছে।')); }}>{tr('Open again', 'আবার খুলুন')}</button>
              : <button type="button" className="agri-btn agri-btn-ghost" onClick={() => { setInquiryStatus(opened.id, 'closed'); say(tr(`${opened.reference} closed.`, `${opened.reference} বন্ধ হয়েছে।`)); }}>{tr('Answered, close it', 'উত্তর দেওয়া হয়েছে, বন্ধ করুন')}</button>}
            {opened.status === 'new' && <button type="button" className="agri-btn agri-btn-ghost" onClick={() => { setInquiryStatus(opened.id, 'in_progress'); say(tr('Marked as being answered.', 'উত্তর দেওয়া হচ্ছে বলে রাখা হলো।')); }}>{tr('I am on it', 'আমি দেখছি')}</button>}
            {opened.status !== 'new' && saveMode === 'device' && <button type="button" className="agri-btn agri-btn-ghost text-chili" onClick={() => setLeaving(opened)}>{tr('Delete', 'মুছুন')}</button>}
          </div>
        }>
          <div className="flex items-center justify-between gap-3"><p className="font-mono text-sm text-ink-3">{opened.reference}</p><Chip tone={enquiryWords.tone(opened.status)}>{enquiryWords.text(opened.status, language)}</Chip></div>
          <p className="mt-5 whitespace-pre-wrap break-words border-l-2 border-line pl-4 text-lg leading-relaxed">{opened.message}</p>
          <SheetTitle>{tr('Who wrote', 'কে লিখেছেন')}</SheetTitle>
          <Facts rows={[
            [tr('Writes as', 'পরিচয়'), from(opened)],
            [tr('Business', 'প্রতিষ্ঠান'), opened.organization],
            [tr('E-mail', 'ইমেইল'), <span className="break-all">{opened.email}</span>],
            [tr('Phone', 'ফোন'), opened.phone],
            [tr('Received', 'পাওয়া গেছে'), full(opened.createdAt, language)]
          ]} />
        </Dialog>
      )}
      {leaving && (
        <Confirm open onClose={() => setLeaving(null)} title={tr('Delete this message?', 'বার্তাটি মুছবেন?')} action={tr('Delete message', 'বার্তা মুছুন')} onConfirm={async () => { deleteInquiry(leaving.id); say(tr('Message deleted.', 'বার্তা মুছে ফেলা হয়েছে।')); setLeaving(null); setOpen(null); }}>
          <p>{tr(`The message from ${leaving.name} and their contact details are deleted for good.`, `${leaving.name}-এর বার্তা ও যোগাযোগের তথ্য স্থায়ীভাবে মুছে যাবে।`)}</p>
        </Confirm>
      )}
    </>
  );
}
