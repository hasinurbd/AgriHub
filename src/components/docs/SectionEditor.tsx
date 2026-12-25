import { useMemo, useRef, useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, Bold, Code, Eye, EyeOff, GripVertical, Heading, Italic, Link2, List, ListOrdered, Plus, Table, Trash2 } from 'lucide-react';
import { useDocs } from '../../context/DocsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLiveDocsMetrics } from '../../hooks/useLiveDocsMetrics';
import { wordsOf } from '../../lib/docsStore';
import { parseFlow } from '../../lib/flowchart';
import type { DocLang, DocSection, DocSectionGroup } from '../../types/docs';
import { Chip, Dialog, Field } from '../../ui';
import { formatNumber } from '../../utils/formatters';
import { Confirm } from '../admin/kit';
import DocsDiagram from './DocsDiagrams';
import DocsMarkdown from './DocsMarkdownRenderer';
import Figures from './Figures';
import TeamList from './TeamShowcaseGrid';
import { GROUPS, groupName } from './words';

const FLOW_START = 'flowchart\n  first["First step"] --> second["Second step"]\n  %% first: A note shown when this box is chosen.';

export default function SectionEditor() {
  const { docs, changed, editSection, editText, addSection, removeSection, orderSections } = useDocs();
  const { language, tr } = useLanguage();
  const sections = docs.draft.sections;
  const [openId, setOpenId] = useState(sections[0]?.id ?? '');
  const [lang, setLang] = useState<DocLang>(language);
  const [view, setView] = useState<'write' | 'read'>('write');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const figures = useLiveDocsMetrics();
  const section = sections.find((s) => s.id === openId) ?? sections[0];
  const text = section?.[lang];
  const flow = useMemo(() => parseFlow(text?.diagram ?? ''), [text?.diagram]);

  const open = (id: string) => {
    setOpenId(id);
    if (window.innerWidth < 1024) requestAnimationFrame(() => { editor.current?.scrollIntoView({ block: 'start' }); });
  };

  /** Up and down stay inside the group, the way readers see the list. */
  const move = (s: DocSection, by: -1 | 1) => {
    const mates = sections.filter((x) => x.group === s.group);
    const other = mates[mates.indexOf(s) + by];
    if (!other) return;
    const ids = sections.map((x) => x.id);
    const a = ids.indexOf(s.id), b = ids.indexOf(other.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    orderSections(ids);
  };
  const drop = (e: DragEvent, onto: DocSection) => {
    e.preventDefault();
    const from = sections.findIndex((s) => s.id === drag), to = sections.findIndex((s) => s.id === onto.id);
    setDrag(null);
    setOver(null);
    if (from < 0 || from === to) return;
    if (sections[from].group !== onto.group) editSection(sections[from].id, { group: onto.group });
    const ids = sections.map((s) => s.id);
    const [id] = ids.splice(from, 1);
    ids.splice(to, 0, id);
    orderSections(ids);
  };

  /** Wraps the selection, or puts a sample there and selects it. */
  const wrap = (before: string, after: string, sample: string) => {
    const el = area.current;
    if (!el || !section) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const middle = el.value.slice(a, b) || sample;
    editText(section.id, lang, { body: el.value.slice(0, a) + before + middle + after + el.value.slice(b) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + before.length, a + before.length + middle.length); });
  };
  /** Starts every selected line with a mark. */
  const prefix = (mark: (n: number) => string, sample: string) => {
    const el = area.current;
    if (!el || !section) return;
    const a = el.value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const stop = el.value.indexOf('\n', el.selectionEnd);
    const b = stop < 0 ? el.value.length : stop;
    const next = (el.value.slice(a, b) || sample).split('\n').map((l, i) => mark(i + 1) + l.replace(/^(#{1,4}|[-*]|\d+[.)])\s+/, '')).join('\n');
    editText(section.id, lang, { body: el.value.slice(0, a) + next + el.value.slice(b) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a, a + next.length); });
  };
  /** Puts a block on lines of its own. */
  const block = (what: string) => {
    const el = area.current;
    if (!el || !section) return;
    const at = el.selectionEnd, head = el.value.slice(0, at).replace(/\n*$/, ''), tail = el.value.slice(at).replace(/^\n*/, '');
    const start = head ? `${head}\n\n` : '';
    editText(section.id, lang, { body: `${start}${what}${tail ? `\n\n${tail}` : '\n'}` });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start.length, start.length + what.length); });
  };

  const tools = [
    [Heading, tr('Heading', 'শিরোনাম'), () => prefix(() => '### ', tr('Heading', 'শিরোনাম'))],
    [Bold, tr('Bold', 'মোটা'), () => wrap('**', '**', tr('bold words', 'মোটা লেখা'))],
    [Italic, tr('Italic', 'বাঁকা'), () => wrap('*', '*', tr('italic words', 'বাঁকা লেখা'))],
    [Code, tr('Code', 'কোড'), () => wrap('`', '`', 'code')],
    [Link2, tr('Link', 'লিংক'), () => wrap('[', '](/marketplace)', tr('link words', 'লিংকের লেখা'))],
    [List, tr('List', 'তালিকা'), () => prefix(() => '- ', tr('An item', 'একটি কথা'))],
    [ListOrdered, tr('Numbered steps', 'ধাপের তালিকা'), () => prefix((n) => `${n}. `, tr('A step', 'একটি ধাপ'))],
    [Table, tr('Table', 'টেবিল'), () => block(`| ${tr('Part', 'অংশ')} | ${tr('Note', 'কথা')} |\n| :--- | :--- |\n| ${tr('First', 'প্রথম')} | ... |`)]
  ] as const;
  const small = 'grid size-11 place-items-center text-ink-3 hover:text-ink disabled:opacity-30 lg:size-9';

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <div className="rounded-xl border border-line bg-surface lg:sticky lg:top-24">
        <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 pl-4 pr-1.5">
          <h2 className="label">{tr('Contents', 'সূচি')}</h2>
          <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm" onClick={() => setAdding(true)}><Plus className="size-4" />{tr('New section', 'নতুন অংশ')}</button>
        </div>
        <div className="max-h-[44vh] overflow-y-auto lg:max-h-[calc(100vh-15rem)]">
          {GROUPS.map((g) => {
            const mates = sections.filter((s) => s.group === g);
            if (!mates.length) return null;
            return (
              <div key={g}>
                <p className="label border-b border-line bg-sunken px-4 py-1.5 text-ink-2">{groupName(g, tr)}</p>
                <ul>
                  {mates.map((s, i) => {
                    const name = wordsOf(s, language).title || tr('Untitled', 'শিরোনাম নেই');
                    const on = s.id === section?.id;
                    return (
                      <li
                        key={s.id}
                        draggable
                        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.id); setDrag(s.id); }}
                        onDragEnd={() => { setDrag(null); setOver(null); }}
                        onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(s.id); } }}
                        onDrop={(e) => drop(e, s)}
                        className={`flex items-center border-b border-line ${on ? 'bg-leaf-soft' : ''} ${drag === s.id ? 'opacity-40' : ''} ${over === s.id && drag !== s.id ? 'outline outline-2 -outline-offset-2 outline-leaf' : ''}`}
                      >
                        <GripVertical aria-hidden="true" className="ml-1 hidden size-4 shrink-0 cursor-grab text-ink-3 lg:block" />
                        <button type="button" onClick={() => open(s.id)} aria-current={on || undefined} className={`min-h-11 min-w-0 flex-1 py-2 pl-3 text-left text-sm leading-snug lg:pl-1.5 ${s.visible ? '' : 'text-ink-3'}`}>
                          <span className={on ? 'font-semibold' : ''}>{name}</span>
                          {(changed.ids.has(s.id) || !s.visible) && (
                            <span className="block text-xs text-ink-3">{[changed.ids.has(s.id) && tr('Changed', 'বদলেছে'), !s.visible && tr('Hidden', 'লুকানো')].filter(Boolean).join(', ')}</span>
                          )}
                        </button>
                        {on && (
                          <span className="flex shrink-0">
                            <button type="button" className={small} disabled={i === 0} onClick={() => move(s, -1)} aria-label={tr(`Move up: ${name}`, `ওপরে নিন: ${name}`)}><ArrowUp className="size-4" /></button>
                            <button type="button" className={small} disabled={i === mates.length - 1} onClick={() => move(s, 1)} aria-label={tr(`Move down: ${name}`, `নিচে নিন: ${name}`)}><ArrowDown className="size-4" /></button>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {section && text && (
        <div ref={editor} className="rounded-xl min-w-0 scroll-mt-20 border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2">
            <div className="flex gap-x-5" role="group" aria-label={tr('Language of the text', 'লেখার ভাষা')}>
              {(['en', 'bn'] as const).map((l) => (
                <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)} className={`min-h-11 border-b-2 text-sm font-semibold ${lang === l ? 'border-leaf text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>{l === 'en' ? 'English' : 'বাংলা'}</button>
              ))}
              <span className="my-2.5 w-px bg-line" />
              {(['write', 'read'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-11 border-b-2 text-sm font-semibold ${view === v ? 'border-leaf text-ink' : 'border-transparent text-ink-3 hover:text-ink'}`}>{v === 'write' ? tr('Write', 'লেখা') : tr('Preview', 'দেখা')}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {!section.visible && <Chip>{tr('Hidden from readers', 'পাঠক দেখেন না')}</Chip>}
              <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm" onClick={() => editSection(section.id, { visible: !section.visible })}>
                {section.visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                {section.visible ? tr('Hide', 'লুকান') : tr('Show', 'দেখান')}
              </button>
              <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm text-chili" disabled={sections.length < 2} onClick={() => setRemoving(true)}><Trash2 className="size-4" />{tr('Delete', 'মুছুন')}</button>
            </div>
          </div>

          {view === 'read' ? (
            <div className="p-4 sm:p-7">
              <h3 className="display text-3xl">{wordsOf(section, lang).title || tr('Untitled', 'শিরোনাম নেই')}</h3>
              <p className="mt-3 text-lg text-ink-2">{wordsOf(section, lang).summary}</p>
              <div className="mt-6"><DocsMarkdown markdown={wordsOf(section, lang).body} blocks={{ team: <TeamList team={docs.draft.team} />, figures: <Figures figures={figures} /> }} /></div>
              <DocsDiagram source={wordsOf(section, lang).diagram} title={wordsOf(section, lang).title} />
            </div>
          ) : (
            <div className="space-y-5 p-4 sm:p-6">
              {lang === 'bn' && <p className="border-l-2 border-leaf pl-3 text-sm text-ink-2">{tr('Anything left empty here is shown in English to Bangla readers.', 'এখানে যা খালি থাকবে, বাংলা পাঠক তা ইংরেজিতে দেখবেন।')}</p>}
              <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
                <Field label={tr('Title', 'শিরোনাম')}>{(p) => <input {...p} lang={lang} className="agri-input" value={text.title} placeholder={lang === 'bn' ? section.en.title : ''} onChange={(e) => editText(section.id, lang, { title: e.target.value })} />}</Field>
                <Field label={tr('Part of the docs', 'কোন ভাগে')}>{(p) => (
                  <select {...p} className="agri-input" value={section.group} onChange={(e) => editSection(section.id, { group: e.target.value as DocSectionGroup })}>
                    {GROUPS.map((g) => <option key={g} value={g}>{groupName(g, tr)}</option>)}
                  </select>
                )}</Field>
              </div>
              <Field label={tr('One line under the title', 'শিরোনামের নিচের কথা')}>{(p) => <textarea {...p} lang={lang} rows={2} className="agri-input" value={text.summary} placeholder={lang === 'bn' ? section.en.summary : ''} onChange={(e) => editText(section.id, lang, { summary: e.target.value })} />}</Field>
              <Field label={tr('Text', 'মূল লেখা')}>{(p) => (
                <div className="border border-line">
                  <div role="toolbar" aria-label={tr('Formatting', 'সাজানো')} className="flex flex-wrap border-b border-line bg-sunken">
                    {tools.map(([Icon, name, run]) => <button key={name} type="button" title={name} aria-label={name} onClick={run} className="rounded-xl grid size-11 place-items-center text-ink-2 hover:bg-surface hover:text-ink lg:size-10"><Icon className="size-4" strokeWidth={1.75} /></button>)}
                    <button type="button" onClick={() => block('{{figures}}')} className="min-h-10 px-3 text-xs font-semibold text-ink-2 hover:bg-surface hover:text-ink">{tr('Site figures', 'সাইটের হিসাব')}</button>
                    <button type="button" onClick={() => block('{{team}}')} className="min-h-10 px-3 text-xs font-semibold text-ink-2 hover:bg-surface hover:text-ink">{tr('Team list', 'দলের তালিকা')}</button>
                  </div>
                  <textarea {...p} ref={area} lang={lang} rows={15} spellCheck className="agri-input resize-y border-0 font-mono text-[13px] leading-relaxed" value={text.body} onChange={(e) => editText(section.id, lang, { body: e.target.value })} />
                </div>
              )}</Field>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{tr('Diagram', 'চিত্র')}</p>
                  {text.diagram.trim()
                    ? <button type="button" className="agri-btn agri-btn-ghost agri-btn-sm" onClick={() => editText(section.id, lang, { diagram: '' })}>{tr('Take it out', 'সরিয়ে দিন')}</button>
                    : <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm" onClick={() => editText(section.id, lang, { diagram: (lang === 'bn' && section.en.diagram) || FLOW_START })}>{tr('Add a diagram', 'চিত্র যোগ করুন')}</button>}
                </div>
                {text.diagram.trim() && (
                  <>
                    <textarea aria-label={tr('Diagram text', 'চিত্রের লেখা')} aria-invalid={flow.bad.length ? true : undefined} lang={lang} rows={9} spellCheck={false} wrap="off" className="agri-input mt-2 font-mono text-[13px] leading-relaxed" value={text.diagram} onChange={(e) => editText(section.id, lang, { diagram: e.target.value })} />
                    <p role="status" className={`mt-1.5 text-sm ${flow.bad.length ? 'text-chili' : 'text-ink-3'}`}>
                      {flow.bad.length
                        ? tr(`Line ${flow.bad.join(', ')} cannot be read, so it is left out.`, `${flow.bad.map((b) => formatNumber(b, 'bn')).join(', ')} নম্বর লাইন পড়া যাচ্ছে না, তাই বাদ থাকছে।`)
                        : tr('One link per line, a["First"] --> b["Second"]. A line such as "%% a: words" writes the note for a box.', 'প্রতি লাইনে একটি সংযোগ, a["প্রথম"] --> b["দ্বিতীয়"]। "%% a: কথা" লিখলে সেটি ঘরের টীকা হয়।')}
                    </p>
                    <DocsDiagram source={text.diagram} title={text.title} />
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {adding && <NewSection onClose={() => setAdding(false)} onAdd={(title, group) => { const made = addSection(title, group); setLang('en'); setView('write'); setAdding(false); open(made.id); }} />}
      {section && (
        <Confirm open={removing} title={tr('Delete this section?', 'অংশটি মুছবেন?')} action={tr('Delete', 'মুছুন')} onClose={() => setRemoving(false)} onConfirm={async () => { const i = sections.indexOf(section); removeSection(section.id); setOpenId((sections[i + 1] ?? sections[i - 1])?.id ?? ''); setRemoving(false); }}>
          <p>{tr(`"${section.en.title}" leaves the draft. Readers keep seeing it until you publish, and older versions still have it.`, `"${wordsOf(section, 'bn').title}" খসড়া থেকে বাদ যাবে। প্রকাশ না করা পর্যন্ত পাঠক এটি দেখবেন, আর পুরোনো সংস্করণেও থাকবে।`)}</p>
        </Confirm>
      )}
    </div>
  );
}

function NewSection({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string, group: DocSectionGroup) => void }) {
  const { tr } = useLanguage();
  const [title, setTitle] = useState('');
  const [group, setGroup] = useState<DocSectionGroup>('technical');
  const [error, setError] = useState('');
  return (
    <Dialog open onClose={onClose} title={tr('New section', 'নতুন অংশ')} footer={<div className="flex justify-end gap-2"><button type="button" className="agri-btn agri-btn-secondary" onClick={onClose}>{tr('Cancel', 'বাতিল')}</button><button type="submit" form="new-doc-section" className="agri-btn agri-btn-primary">{tr('Add', 'যোগ করুন')}</button></div>}>
      <form id="new-doc-section" noValidate className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (title.trim()) onAdd(title.trim(), group); else setError(tr('Give it a title.', 'একটি শিরোনাম দিন।')); }}>
        <Field label={tr('Title in English', 'ইংরেজি শিরোনাম')} error={error} hint={tr('Its web address is made from this.', 'এ থেকেই ওয়েব ঠিকানা তৈরি হয়।')}>{(p) => <input {...p} data-autofocus className="agri-input" value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} />}</Field>
        <Field label={tr('Part of the docs', 'কোন ভাগে')}>{(p) => <select {...p} className="agri-input" value={group} onChange={(e) => setGroup(e.target.value as DocSectionGroup)}>{GROUPS.map((g) => <option key={g} value={g}>{groupName(g, tr)}</option>)}</select>}</Field>
      </form>
    </Dialog>
  );
}
