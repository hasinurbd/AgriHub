/* Changes on their way to the server: what waits, what was refused, and where both sides changed. */
import { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import type { SyncConflictRecord, SyncEntityType, SyncOperationType } from '../../lib/offlineDb';
import { comparable } from '../../lib/syncService';
import { lotWords } from '../../pages/admin/labels';
import { useDesk } from '../../pages/admin/state';
import { ago } from '../../pages/admin/when';
import { Chip, type Tone } from '../../ui';
import { formatNumber } from '../../utils/formatters';
import { lotTitle } from '../market/names';
import { Confirm } from './kit';

const TYPES: Record<SyncEntityType, [string, string]> = { product: ['Lot', 'লট'], category: ['Category', 'ক্যাটাগরি'], user: ['Member', 'সদস্য'], order: ['Order', 'অর্ডার'], shipment: ['Shipment', 'চালান'], warehouse: ['Warehouse', 'গুদাম'] };
const DOING: Record<SyncOperationType, [string, string]> = { create: ['new', 'নতুন'], update: ['changed', 'বদলেছে'], delete: ['deleted', 'মোছা হয়েছে'] };
const FIELD: Record<string, [string, string]> = { title: ['Name', 'নাম'], unitPrice: ['Price (BDT)', 'দাম (টাকা)'], quantityAvailable: ['In stock', 'মজুত'], status: ['Status', 'অবস্থা'], name: ['Name', 'নাম'], slug: ['Web address', 'ওয়েব ঠিকানা'], description: ['Description', 'বিবরণ'], full_name: ['Name', 'নাম'], phone: ['Phone', 'ফোন'], business_name: ['Business', 'প্রতিষ্ঠান'], address: ['Address', 'ঠিকানা'], is_verified: ['Verified', 'যাচাই'], orderStatus: ['Status', 'অবস্থা'] };

/** The log is written in English. These say the same in Bangla; what a server answered stays in its own words. */
const LOG: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Sample records loaded/, () => 'নমুনা তথ্য এই ডিভাইসে আনা হয়েছে।'],
  [/^(\d+) lots and (\d+) categories saved/, (m) => `${formatNumber(Number(m[1]), 'bn')}টি লট ও ${formatNumber(Number(m[2]), 'bn')}টি ক্যাটাগরি রাখা হয়েছে, সংযোগ ছাড়াও দেখা যাবে।`],
  [/^Ready to send changes/, () => 'সার্ভার যোগ হলে পরিবর্তন পাঠানোর জন্য তৈরি।'],
  [/^Dropped the waiting change to "(.*)"/, (m) => `“${m[1]}”-এর অপেক্ষমাণ পরিবর্তন বাদ দেওয়া হয়েছে।`],
  [/^"(.*)" was changed here and on the server/, (m) => `“${m[1]}” এখানে ও সার্ভারে দুই জায়গায় বদলেছে। কোনটি থাকবে বেছে নিন।`],
  [/^Sent "(.*)" to the server/, (m) => `“${m[1]}” সার্ভারে পাঠানো হয়েছে।`],
  [/^"(.*)" is waiting: (.*)$/, (m) => `“${m[1]}” অপেক্ষায়: ${answerText(m[2])}`],
  [/^The server refused "(.*?)": (.*)$/, (m) => `সার্ভার “${m[1]}” ফেরত দিয়েছে: ${m[2]}`],
  [/^Kept the server version of "(.*)"/, (m) => `“${m[1]}”-এর সার্ভারের তথ্য রাখা হয়েছে।`],
  [/^Kept this device’s version of "(.*)"/, (m) => `“${m[1]}”-এর এই ডিভাইসের তথ্য রাখা হয়েছে।`],
  [/^Kept a mix of both of "(.*)"/, (m) => `“${m[1]}”-এর দুই দিকের তথ্য মিলিয়ে রাখা হয়েছে।`]
];
const answerText = (text: string) => (/^Sign in/i.test(text) ? 'সার্ভারে সাইন ইন করতে হবে।' : /cannot be reached/.test(text) ? 'সার্ভারে পৌঁছানো যাচ্ছে না।' : text);
function logText(message: string, language: 'en' | 'bn'): string {
  if (language === 'en') return message;
  for (const [re, say] of LOG) {
    const m = re.exec(message);
    if (m) return say(m);
  }
  return message;
}

export function SyncMonitor() {
  const { language, tr } = useLanguage();
  const { queueItems, conflicts, syncLogs, saveMode, syncStatus, triggerSync, clearCompletedQueue, discardChange, simulateConflict } = useOfflineSync();
  const { say, start } = useDesk();
  const [dropping, setDropping] = useState<{ id: number; label: string } | null>(null);
  const [showLog, setShowLog] = useState(false);
  const pick = (t: [string, string]) => (language === 'bn' ? t[1] : t[0]);
  const waiting = queueItems.filter((q) => q.status !== 'completed' && q.status !== 'conflict');
  const sent = queueItems.filter((q) => q.status === 'completed').length;

  const send = async () => {
    const r = await triggerSync(true);
    if (r.awaitingAuth) return start({ kind: 'server' });
    if (r.skippedOffline) return say(saveMode === 'device' ? tr('No server is set up, so nothing needs sending.', 'কোনো সার্ভার নেই, তাই পাঠানোর কিছু নেই।') : r.message, saveMode === 'device');
    if (r.failed || r.conflicts) return say(tr(`${r.synced} sent, ${r.failed} refused, ${r.conflicts} to decide.`, `${formatNumber(r.synced, 'bn')}টি পাঠানো, ${formatNumber(r.failed, 'bn')}টি ফেরত, ${formatNumber(r.conflicts, 'bn')}টির সিদ্ধান্ত বাকি।`), false);
    say(r.synced ? tr(`${r.synced} sent.`, `${formatNumber(r.synced, 'bn')}টি পাঠানো হয়েছে।`) : tr('Nothing was waiting.', 'কিছু অপেক্ষায় ছিল না।'));
  };
  const state: Record<string, [Tone, string]> = {
    pending: ['grain', tr('Waiting', 'অপেক্ষায়')],
    syncing: ['river', tr('Sending', 'পাঠানো হচ্ছে')],
    failed: ['chili', tr('Refused', 'ফেরত')]
  };

  return (
    <div className="space-y-6">
      {conflicts.length > 0 && (
        <section aria-label={tr('Changed on both sides', 'দুই দিকেই বদলেছে')} className="space-y-3">
          {conflicts.map((c) => <Clash key={c.id} clash={c} />)}
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">{saveMode === 'device' ? tr('Changes made here', 'এখানে করা পরিবর্তন') : tr('Waiting to be sent', 'পাঠানোর অপেক্ষায়')} <span className="ml-1 font-mono text-xs font-normal text-ink-3">{formatNumber(waiting.length, language)}</span></h3>
          <div className="flex flex-wrap gap-2">
            {sent > 0 && <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm max-md:min-h-11" onClick={() => clearCompletedQueue().then(() => say(tr('Sent items cleared.', 'পাঠানো তালিকা মুছেছে।')))}>{tr(`Clear ${sent} sent`, `পাঠানো ${formatNumber(sent, 'bn')}টি সরান`)}</button>}
            {saveMode !== 'device' && <button type="button" disabled={syncStatus === 'syncing'} className="agri-btn agri-btn-secondary agri-btn-sm max-md:min-h-11" onClick={send}>{syncStatus === 'syncing' ? tr('Sending', 'পাঠানো হচ্ছে') : waiting.some((q) => q.status === 'failed') ? tr('Try again', 'আবার চেষ্টা করুন') : tr('Send now', 'এখন পাঠান')}</button>}
          </div>
        </div>
        <p className="mt-1 text-sm text-ink-3">
          {saveMode === 'device'
            ? waiting.length ? tr('They are complete and saved in this browser. To move them to a server, use the full copy below.', 'সব সম্পূর্ণ, এই ব্রাউজারে সংরক্ষিত। সার্ভারে নিতে নিচের পুরো কপি ব্যবহার করুন।') : tr('None yet. Whatever you change is saved at once.', 'এখনও নেই। যা বদলাবেন সঙ্গে সঙ্গে সংরক্ষিত হবে।')
            : waiting.length ? waiting.some((q) => q.status === 'failed') ? tr('Whatever was refused is only in this browser until you change it or drop it.', 'যা ফেরত এসেছে তা বদলানো বা বাদ দেওয়া পর্যন্ত শুধু এই ব্রাউজারে আছে।') : tr('Sent by themselves as soon as the server answers.', 'সার্ভার সাড়া দিলেই নিজে থেকে পাঠানো হবে।') : tr('Everything has been sent.', 'সব পাঠানো হয়েছে।')}
        </p>
        {waiting.length > 0 && (
          <ul className="rounded-xl mt-3 max-h-96 divide-y divide-line overflow-y-auto border border-line">
            {waiting.map((q) => (
              <li key={q.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0"><span className="font-semibold">{q.entityType === 'product' ? lotTitle(q.entityLabel, language) : q.entityLabel}</span><span className="block text-xs text-ink-3">{pick(TYPES[q.entityType])}, {pick(DOING[q.operation])} · {ago(q.updatedAt, language)}</span>{q.lastError && <span className="mt-1 block text-chili">{language === 'bn' ? answerText(q.lastError) : q.lastError}</span>}</span>
                <span className="flex shrink-0 items-center gap-2">{saveMode !== 'device' && state[q.status] && <Chip tone={state[q.status][0]}>{state[q.status][1]}</Chip>}{saveMode !== 'device' && q.status !== 'syncing' && <button type="button" className="min-h-9 px-1 text-ink-2 underline decoration-line underline-offset-4 hover:text-chili max-md:min-h-11" onClick={() => setDropping({ id: q.id!, label: q.entityLabel })}>{tr('Drop', 'বাদ দিন')}</button>}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="max-w-xl text-sm text-ink-3">{tr('When two people change the same record, you choose which version stays. Try it with a made-up lot; no real record is touched.', 'দুজন একই তথ্য বদলালে কোনটি থাকবে তা আপনি বেছে নেন। বানানো একটি লট দিয়ে দেখুন; আসল কোনো তথ্য বদলায় না।')}</p>
        <button type="button" disabled={conflicts.length > 0} className="agri-btn agri-btn-secondary agri-btn-sm max-md:min-h-11" onClick={() => simulateConflict().then(() => { say(tr('A sample clash is ready to decide.', 'একটি নমুনা দ্বন্দ্ব তৈরি হয়েছে।')); document.getElementById('sync')?.scrollIntoView({ behavior: 'smooth' }); })}>{tr('Try a sample clash', 'নমুনা দিয়ে দেখুন')}</button>
      </section>

      <section className="border-t border-line pt-2">
        <button type="button" aria-expanded={showLog} onClick={() => setShowLog(!showLog)} className="min-h-11 text-sm font-semibold underline decoration-line underline-offset-4">{showLog ? tr('Hide the log', 'লগ লুকান') : tr('Show the log', 'লগ দেখুন')}</button>
        {showLog && (syncLogs.length ? (
          <ol className="rounded-xl max-h-80 divide-y divide-line overflow-y-auto border border-line text-sm">
            {syncLogs.map((l) => <li key={l.id} className="flex gap-4 px-3 py-2"><time dateTime={l.timestamp} className="w-24 shrink-0 text-xs leading-5 text-ink-3">{ago(l.timestamp, language)}</time><span className={`min-w-0 break-words ${l.level === 'error' ? 'text-chili' : 'text-ink-2'}`}>{logText(l.message, language)}</span></li>)}
          </ol>
        ) : <p className="text-sm text-ink-3">{tr('Empty.', 'খালি।')}</p>)}
      </section>

      {dropping && (
        <Confirm open onClose={() => setDropping(null)} title={tr('Drop this change?', 'পরিবর্তনটি বাদ দেবেন?')} action={tr('Drop change', 'বাদ দিন')} onConfirm={async () => { await discardChange(dropping.id); say(tr('Change dropped.', 'পরিবর্তন বাদ গেছে।')); setDropping(null); }}>
          <p>{tr(`The change to ${dropping.label} is not sent. Later changes to the same record go with it, and the server’s version comes back.`, `${dropping.label}-এর পরিবর্তন পাঠানো হবে না। একই তথ্যের পরের পরিবর্তনও বাদ যাবে, সার্ভারের তথ্য ফিরে আসবে।`)}</p>
        </Confirm>
      )}
    </div>
  );
}

/** One record, two versions: take either, or choose line by line. */
function Clash({ clash }: { clash: SyncConflictRecord }) {
  const { language, tr } = useLanguage();
  const { resolveConflict } = useOfflineSync();
  const { run } = useDesk();
  const mine = comparable(clash.entityType, clash.localData);
  const theirs = comparable(clash.entityType, clash.serverData);
  const keys = Object.keys(FIELD).filter((k) => k in mine && k in theirs && theirs[k] !== undefined && mine[k] !== undefined && String(mine[k]) !== String(theirs[k]));
  const [choice, setChoice] = useState<Record<string, 'mine' | 'theirs'>>({});
  const [busy, setBusy] = useState(false);
  const show = (k: string, v: any) => (typeof v === 'number' ? formatNumber(v, language) : typeof v === 'boolean' ? (v ? tr('yes', 'হ্যাঁ') : tr('no', 'না')) : k === 'status' && clash.entityType === 'product' ? lotWords.text(v, language) : String(v));
  const all = (side: 'mine' | 'theirs') => keys.every((k) => (choice[k] ?? 'mine') === side);
  const decide = async () => {
    setBusy(true);
    const how = all('mine') ? 'local' : all('theirs') ? 'server' : 'merge';
    const mix = { ...clash.serverData, ...theirs, ...Object.fromEntries(keys.map((k) => [k, (choice[k] ?? 'mine') === 'mine' ? mine[k] : theirs[k]])) };
    if (clash.entityType === 'product') Object.assign(mix, { unit_price: mix.unitPrice, quantity_available: mix.quantityAvailable });
    await run(() => resolveConflict(clash.id!, how, mix), how === 'local' ? tr('Kept this device’s version.', 'এই ডিভাইসের তথ্য রাখা হলো।') : how === 'server' ? tr('Kept the server’s version.', 'সার্ভারের তথ্য রাখা হলো।') : tr('Saved the mix you chose.', 'আপনার বাছাই সংরক্ষিত।'));
    setBusy(false);
  };
  return (
    <article className="rounded-xl border border-grain bg-grain-soft/40">
      <header className="border-b border-line px-4 py-3">
        <h3 className="font-semibold">{clash.sample ? tr('Sample lot', 'নমুনা লট') : clash.entityType === 'product' ? lotTitle(clash.entityLabel, language) : clash.entityLabel}</h3>
        <p className="text-sm text-ink-2">{clash.sample ? tr('A made-up example. Whatever you choose, nothing is saved or sent.', 'বানানো উদাহরণ। যা-ই বাছুন, কিছু সংরক্ষণ বা পাঠানো হয় না।') : tr('Changed here and on the server. Choose what stays.', 'এখানে ও সার্ভারে দুই জায়গায় বদলেছে। কোনটি থাকবে বাছুন।')}</p>
      </header>
      {keys.map((k) => (
        <fieldset key={k} className="grid grid-cols-2 gap-2 border-b border-line px-4 py-3 sm:grid-cols-[8rem_1fr_1fr] sm:items-center">
          <legend className="float-left text-sm text-ink-3 max-sm:col-span-2 sm:contents"><span>{tr(...FIELD[k])}</span></legend>
          {(['mine', 'theirs'] as const).map((side) => {
            const on = (choice[k] ?? 'mine') === side;
            return (
              <label key={side} className={`rounded-xl flex min-h-12 cursor-pointer items-center gap-3 border bg-surface px-3 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-leaf ${on ? 'border-ink' : 'border-line'}`}>
                <input type="radio" name={`${clash.id}-${k}`} checked={on} onChange={() => setChoice({ ...choice, [k]: side })} className="size-4 accent-leaf" />
                <span className="min-w-0"><span className="block text-xs text-ink-3">{side === 'mine' ? tr('Here', 'এখানে') : tr('Server', 'সার্ভার')}</span><span className={`block break-words ${on ? 'font-semibold' : ''}`}>{show(k, side === 'mine' ? mine[k] : theirs[k])}</span></span>
              </label>
            );
          })}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2 p-4">
        <button type="button" disabled={busy} className="agri-btn agri-btn-primary" onClick={decide}>{all('mine') ? tr('Keep this device’s version', 'এই ডিভাইসেরটি রাখুন') : all('theirs') ? tr('Keep the server’s version', 'সার্ভারেরটি রাখুন') : tr('Save this mix', 'এই মিশ্রণ রাখুন')}</button>
        {!all('theirs') && <button type="button" className="agri-btn agri-btn-ghost" onClick={() => setChoice(Object.fromEntries(keys.map((k) => [k, 'theirs'])))}>{tr('Choose the server for all', 'সবগুলোয় সার্ভার')}</button>}
      </div>
    </article>
  );
}
