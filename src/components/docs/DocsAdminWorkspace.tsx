import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Upload } from 'lucide-react';
import { useDocs } from '../../context/DocsContext';
import { useLanguage } from '../../context/LanguageContext';
import { accessNow, dhakaTime, docsFile, MAX_VERSIONS, toDhakaInput } from '../../lib/docsStore';
import type { DocsAccessMode, DocsVersion } from '../../types/docs';
import { Dialog, EmptyState, Field } from '../../ui';
import { downloadFile } from '../../utils/download';
import { formatNumber } from '../../utils/formatters';
import { Head } from '../../pages/admin/Head';
import { Confirm, Panel } from '../admin/kit';
import SectionEditor from './SectionEditor';
import TeamEditor from './TeamEditor';
import { accessText, when } from './words';

const TABS = ['sections', 'team', 'access', 'versions'] as const;
type Tab = (typeof TABS)[number];

export default function DocsAdminWorkspace() {
  const { docs, loading, access, save, changed, publish, discardDraft } = useDocs();
  const { language, tr } = useLanguage();
  const [tab, setTab] = useState<Tab>('sections');
  const [asking, setAsking] = useState<'publish' | 'discard' | null>(null);
  const [label, setLabel] = useState('');
  const [said, setSaid] = useState('');
  const row = useRef<HTMLDivElement>(null);
  const n = (v: number) => formatNumber(v, language);

  if (loading) return <div role="status" className="rounded-xl h-64 animate-pulse border border-line bg-surface"><span className="sr-only">{tr('Loading the docs', 'ডকুমেন্টেশন আসছে')}</span></div>;

  const names: Record<Tab, string> = { sections: tr('Sections', 'অংশ'), team: tr('Team', 'দল'), access: tr('Who can read', 'কে পড়তে পারে'), versions: tr('Versions', 'সংস্করণ') };
  const left = docs.published.sections.filter((s) => !docs.draft.sections.some((d) => d.id === s.id)).length;
  const what = [
    changed.ids.size > 0 && tr(`${changed.ids.size} ${changed.ids.size === 1 ? 'section' : 'sections'} new or changed`, `${n(changed.ids.size)}টি অংশ নতুন বা বদলানো`),
    left > 0 && tr(`${left} taken out`, `${n(left)}টি বাদ`),
    changed.order && !left && !changed.ids.size && tr('sections in a new order', 'ক্রম বদলেছে'),
    changed.team && tr('team changed', 'দলের তথ্য বদলেছে')
  ].filter(Boolean).join(', ');

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.indexOf(tab);
    const to = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(TABS[to]);
    row.current?.querySelectorAll('button')[to]?.focus();
  };

  return (
    <div>
      <Head title={tr('Docs', 'ডকুমেন্টেশন')} lead={<>{accessText(access, tr, language)} {tr(`Readers get version ${docs.published.number}.`, `পাঠক দেখেন ${n(docs.published.number)} নম্বর সংস্করণ।`)}</>}>
        <Link to="/docs" className="agri-btn agri-btn-secondary">{tr('See the page', 'পাতাটি দেখুন')}</Link>
        {changed.any && <button type="button" className="agri-btn agri-btn-secondary" onClick={() => setAsking('discard')}>{tr('Undo all changes', 'সব বদল ফেরান')}</button>}
        <button type="button" className="agri-btn agri-btn-primary" disabled={!changed.any} onClick={() => { setLabel(''); setAsking('publish'); }}>{tr('Publish', 'প্রকাশ করুন')}</button>
      </Head>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 border-b border-line">
        <div ref={row} role="tablist" aria-label={tr('Docs', 'ডকুমেন্টেশন')} onKeyDown={onKey} className="flex flex-wrap gap-x-6">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" id={`docs-tab-${t}`} aria-selected={tab === t} aria-controls="docs-panel" tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)} className={`-mb-px min-h-11 border-b-2 text-[15px] font-semibold ${tab === t ? 'border-leaf text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>{names[t]}</button>
          ))}
        </div>
        <p role="status" className={`py-2.5 text-sm ${save === 'failed' ? 'font-semibold text-chili' : 'text-ink-3'}`}>
          {save === 'failed' ? tr('This browser would not save the last change. Download a copy under Versions.', 'ব্রাউজার শেষ বদলটি রাখতে পারেনি। সংস্করণ থেকে কপি নামিয়ে নিন।')
            : said || (save === 'saving' ? tr('Saving', 'সংরক্ষণ হচ্ছে') : changed.any ? tr(`Draft saved: ${what}.`, `খসড়া রাখা হয়েছে: ${what}।`) : tr('No changes since the last version.', 'শেষ সংস্করণের পর কোনো বদল নেই।'))}
        </p>
      </div>

      <div id="docs-panel" role="tabpanel" aria-labelledby={`docs-tab-${tab}`}>
        {tab === 'sections' && <SectionEditor />}
        {tab === 'team' && <TeamEditor />}
        {tab === 'access' && <Access />}
        {tab === 'versions' && <Versions />}
      </div>

      <Dialog
        open={asking === 'publish'}
        onClose={() => setAsking(null)}
        title={tr('Publish these changes', 'বদলগুলো প্রকাশ করুন')}
        footer={<div className="flex justify-end gap-2"><button type="button" className="agri-btn agri-btn-secondary" onClick={() => setAsking(null)}>{tr('Cancel', 'বাতিল')}</button><button type="submit" form="docs-publish" className="agri-btn agri-btn-primary">{tr('Publish', 'প্রকাশ করুন')}</button></div>}
      >
        <form id="docs-publish" className="space-y-4" onSubmit={(e) => {
          e.preventDefault();
          const v = publish(label);
          setAsking(null);
          setSaid(tr(`Version ${v.number} published.`, `${n(v.number)} নম্বর সংস্করণ প্রকাশ হয়েছে।`));
          window.setTimeout(() => setSaid(''), 5000);
        }}>
          <p className="text-ink-2">{what.charAt(0).toUpperCase() + what.slice(1)}{tr('.', '।')} {access.open ? tr('Readers see it at once.', 'পাঠক সঙ্গে সঙ্গে দেখবেন।') : tr('The page is closed to visitors, so only administrators see it for now.', 'পাতাটি দর্শকদের জন্য বন্ধ, তাই আপাতত শুধু অ্যাডমিন দেখবেন।')}</p>
          <Field label={tr('What changed', 'কী বদলেছে')} hint={tr('Helps you find this version later. You can leave it empty.', 'পরে সংস্করণটি খুঁজতে সুবিধা হবে। খালিও রাখতে পারেন।')}>{(p) => <input {...p} data-autofocus className="agri-input" maxLength={90} value={label} onChange={(e) => setLabel(e.target.value)} />}</Field>
        </form>
      </Dialog>
      <Confirm open={asking === 'discard'} title={tr('Undo all changes?', 'সব বদল ফেরাবেন?')} action={tr('Undo them', 'ফিরিয়ে নিন')} onClose={() => setAsking(null)} onConfirm={async () => { discardDraft(); setAsking(null); }}>
        <p>{tr(`The draft goes back to version ${docs.published.number}. This cannot be undone.`, `খসড়া ${n(docs.published.number)} নম্বর সংস্করণে ফিরে যাবে। এটি আর ফেরানো যাবে না।`)}</p>
      </Confirm>
    </div>
  );
}

function Access() {
  const { docs, access, setAccess } = useDocs();
  const { language, tr } = useLanguage();
  const a = docs.access;
  const modes: [DocsAccessMode, string, string][] = [
    ['closed', tr('Closed', 'বন্ধ'), tr('Only administrators can read.', 'শুধু অ্যাডমিন পড়তে পারেন।')],
    ['open', tr('Open', 'খোলা'), tr('Anyone can read.', 'যে কেউ পড়তে পারেন।')],
    ['between', tr('Between two dates', 'দুই তারিখের মধ্যে'), tr('Opens and closes by itself.', 'নিজে থেকেই খোলে ও বন্ধ হয়।')],
    ['hours', tr('For some hours', 'কয়েক ঘণ্টার জন্য'), tr('Opens now, closes when the time is up.', 'এখনই খোলে, সময় শেষে বন্ধ হয়।')]
  ];
  const choose = (mode: DocsAccessMode) => {
    const patch: Parameters<typeof setAccess>[0] = { mode };
    if (mode === 'between' && accessNow({ ...a, mode: 'between' }).why === 'invalid') {
      const day = 86_400_000, start = toDhakaInput(new Date()).slice(0, 10);
      Object.assign(patch, { start: `${start}T09:00`, end: `${toDhakaInput(new Date(Date.now() + 7 * day)).slice(0, 10)}T18:00` });
    }
    if (mode === 'hours') patch.startedAt = new Date().toISOString();
    setAccess(patch, modes.find((m) => m[0] === mode)![1]);
  };
  const start = dhakaTime(a.start), end = dhakaTime(a.end);
  const words = (key: 'title' | 'titleBn' | 'message' | 'messageBn', label: string, placeholder: string, lang: 'en' | 'bn', long = false) => (
    <Field label={label}>{(p) => long
      ? <textarea {...p} lang={lang} rows={3} className="agri-input" placeholder={placeholder} value={a[key]} onChange={(e) => setAccess({ [key]: e.target.value })} />
      : <input {...p} lang={lang} className="agri-input" placeholder={placeholder} value={a[key]} onChange={(e) => setAccess({ [key]: e.target.value })} />}</Field>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <Panel title={tr('Visitors', 'দর্শক')} note={accessText(access, tr, language)}>
        <fieldset>
          <legend className="sr-only">{tr('Who can read', 'কে পড়তে পারে')}</legend>
          <div className="divide-y divide-line border-y border-line">
            {modes.map(([mode, name, about]) => (
              <label key={mode} className={`rounded-lg flex min-h-14 cursor-pointer items-center gap-4 px-3 py-2.5 ${a.mode === mode ? 'bg-leaf-soft' : 'hover:bg-sunken'}`}>
                <input type="radio" name="docs-access" className="size-4 accent-leaf" checked={a.mode === mode} onChange={() => choose(mode)} />
                <span><span className="font-semibold">{name}</span><span className="block text-sm text-ink-2">{about}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        {a.mode === 'between' && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label={tr('Opens', 'খুলবে')} hint={tr('Bangladesh time', 'বাংলাদেশ সময়')} error={start ? null : tr('Choose a date and time.', 'তারিখ ও সময় দিন।')}>{(p) => <input {...p} type="datetime-local" className="agri-input" value={a.start} onChange={(e) => setAccess({ start: e.target.value })} />}</Field>
            <Field label={tr('Closes', 'বন্ধ হবে')} hint={tr('Bangladesh time', 'বাংলাদেশ সময়')} error={!end ? tr('Choose a date and time.', 'তারিখ ও সময় দিন।') : start && end <= start ? tr('This must be after the opening time.', 'খোলার সময়ের পরে হতে হবে।') : null}>{(p) => <input {...p} type="datetime-local" className="agri-input" value={a.end} onChange={(e) => setAccess({ end: e.target.value })} />}</Field>
          </div>
        )}
        {a.mode === 'hours' && (
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <Field label={tr('Hours', 'ঘণ্টা')} className="w-28">{(p) => <input {...p} type="number" min={1} max={720} className="agri-input" key={a.hours} defaultValue={a.hours} onBlur={(e) => { const h = Math.round(Number(e.target.value)); if (h >= 1) setAccess({ hours: Math.min(720, h) }); else e.target.value = String(a.hours); }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />}</Field>
            <button type="button" className="agri-btn agri-btn-secondary" onClick={() => setAccess({ startedAt: new Date().toISOString() }, modes[3][1])}>{tr('Start again from now', 'এখন থেকে আবার শুরু')}</button>
          </div>
        )}
        {a.updatedBy && <p className="mt-5 text-sm text-ink-3">{tr(`Last changed by ${a.updatedBy}, ${when(new Date(a.updatedAt), language)}.`, `শেষ বদল: ${a.updatedBy}, ${when(new Date(a.updatedAt), language)}।`)}</p>}
        <div className="mt-5 border-l-2 border-leaf pl-3 text-sm leading-relaxed text-ink-2">
          <p>{tr('This choice is kept in this browser. To apply it for every visitor, download the site file and put it in the public folder of the website, then publish the site again.', 'এই পছন্দ শুধু এই ব্রাউজারে থাকে। সব দর্শকের জন্য চালু করতে সাইটের ফাইলটি নামিয়ে ওয়েবসাইটের public ফোল্ডারে রাখুন, তারপর সাইটটি আবার প্রকাশ করুন।')}</p>
          <SiteFile />
          <p className="mt-2">{tr('Closing the page hides it, but the text is still inside the website’s files. Do not write secrets here.', 'বন্ধ করলে পাতাটি দেখা যায় না, তবে লেখা ওয়েবসাইটের ফাইলে থেকে যায়। গোপন কিছু এখানে লিখবেন না।')}</p>
        </div>
      </Panel>

      <Panel title={tr('What visitors read while it is closed', 'বন্ধ থাকলে দর্শক যা পড়েন')}>
        <div className="space-y-4">
          <p className="text-sm text-ink-2">{tr('Leave a box empty to use the words shown in grey.', 'খালি রাখলে ধূসর লেখাটিই দেখানো হবে।')}</p>
          {words('title', tr('Heading', 'শিরোনাম'), 'The docs are closed for now', 'en')}
          {words('titleBn', tr('Heading in Bangla', 'বাংলা শিরোনাম'), 'ডকুমেন্টেশন আপাতত বন্ধ', 'bn')}
          {words('message', tr('Message', 'বার্তা'), 'The team opens this page from time to time. Everything else on AgriHub is open.', 'en', true)}
          {words('messageBn', tr('Message in Bangla', 'বাংলা বার্তা'), 'দল মাঝে মাঝে এই পাতা খুলে দেয়। AgriHub-এর বাকি সব খোলা আছে।', 'bn', true)}
        </div>
      </Panel>
    </div>
  );
}

function SiteFile() {
  const { docs } = useDocs();
  const { tr } = useLanguage();
  return <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm mt-2 max-sm:min-h-11" onClick={() => downloadFile('docs.json', docsFile(docs), 'application/json')}><Download className="size-4" />{tr('Download docs.json', 'docs.json নামান')}</button>;
}

function Versions() {
  const { docs, changed, restore, startOver, importFile } = useDocs();
  const { language, tr } = useLanguage();
  const [back, setBack] = useState<DocsVersion | 'original' | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const n = (v: number) => formatNumber(v, language);
  const load = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    let ok = false;
    try { ok = importFile(JSON.parse(await file.text())); } catch { /* not JSON: said below */ }
    setNote({ ok, text: ok ? tr('The file is now your draft. Look it over, then publish.', 'ফাইলটি এখন আপনার খসড়া। দেখে নিয়ে প্রকাশ করুন।') : tr('That is not a docs file. Choose the docs.json you downloaded here.', 'এটি ডকুমেন্টেশনের ফাইল নয়। এখান থেকে নামানো docs.json বেছে নিন।') });
  };
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel title={tr('Published versions', 'প্রকাশিত সংস্করণ')} note={tr(`The last ${MAX_VERSIONS} are kept.`, `শেষ ${n(MAX_VERSIONS)}টি রাখা হয়।`)} flush>
        {docs.versions.length ? (
          <ul className="divide-y divide-line">
            {docs.versions.map((v) => (
              <li key={v.number} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
                <span className="display w-10 text-2xl tabular-nums">{n(v.number)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{v.label === 'As delivered' ? tr('As delivered', 'শুরুর সংস্করণ') : v.label || tr('No note', 'টীকা নেই')}</span>
                  <span className="block text-sm text-ink-3">{[when(new Date(v.publishedAt), language), v.author, tr(`${v.sections.length} sections`, `${n(v.sections.length)}টি অংশ`)].filter(Boolean).join(', ')}</span>
                </span>
                {v.number === docs.published.number ? <span className="text-sm font-semibold text-leaf">{tr('Readers see this', 'পাঠক এটি দেখেন')}</span> : <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm max-sm:min-h-11" onClick={() => setBack(v)}>{tr('Bring back', 'ফিরিয়ে আনুন')}</button>}
              </li>
            ))}
          </ul>
        ) : <EmptyState title={tr('Nothing published yet', 'এখনও কিছু প্রকাশ হয়নি')} />}
      </Panel>
      <div className="space-y-6">
        <Panel title={tr('Copy and move', 'কপি ও স্থানান্তর')}>
          <p className="text-sm leading-relaxed text-ink-2">{tr('Edits stay in this browser. Download the file to keep a copy, to work on another computer, or to put it on the site for every visitor.', 'সম্পাদনা এই ব্রাউজারেই থাকে। কপি রাখতে, অন্য কম্পিউটারে কাজ করতে বা সব দর্শকের জন্য সাইটে দিতে ফাইলটি নামিয়ে নিন।')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <SiteFile />
            <label className="agri-btn agri-btn-secondary agri-btn-sm mt-2 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf max-sm:min-h-11">
              <Upload className="size-4" />{tr('Load a file', 'ফাইল খুলুন')}
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void load(e.currentTarget)} />
            </label>
          </div>
          {note && <p role="status" className={`mt-3 text-sm ${note.ok ? 'text-leaf' : 'text-chili'}`}>{note.text}</p>}
        </Panel>
        <Panel title={tr('The original text', 'শুরুর লেখা')}>
          <p className="text-sm leading-relaxed text-ink-2">{tr('Puts the text the site came with into your draft.', 'সাইটের শুরুর লেখাটি আপনার খসড়ায় ফিরিয়ে আনে।')}</p>
          <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm mt-3 max-sm:min-h-11" onClick={() => setBack('original')}>{tr('Bring back the original', 'শুরুর লেখা ফেরান')}</button>
        </Panel>
      </div>
      <Confirm
        open={Boolean(back)}
        danger={changed.any}
        title={back === 'original' ? tr('Bring back the original?', 'শুরুর লেখা ফেরাবেন?') : tr(`Bring back version ${back?.number}?`, `${n(back?.number ?? 0)} নম্বর সংস্করণ ফেরাবেন?`)}
        action={tr('Bring back', 'ফিরিয়ে আনুন')}
        onClose={() => setBack(null)}
        onConfirm={async () => { if (back === 'original') startOver(); else if (back) restore(back); setBack(null); }}
      >
        <p>{tr('It becomes your draft. Readers see it once you publish.', 'এটি আপনার খসড়া হবে। প্রকাশ করলে পাঠক দেখবেন।')}</p>
        {changed.any && <p className="font-semibold text-chili">{tr('The changes you have not published will be lost.', 'যে বদলগুলো প্রকাশ করেননি, সেগুলো হারিয়ে যাবে।')}</p>}
      </Confirm>
    </div>
  );
}
