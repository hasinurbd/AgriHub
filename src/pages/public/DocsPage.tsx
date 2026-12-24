import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { motion, useScroll } from 'motion/react';
import { Check, Link2, List, Search, X } from 'lucide-react';
import DocsDiagram from '../../components/docs/DocsDiagrams';
import DocsMarkdown, { Marked } from '../../components/docs/DocsMarkdownRenderer';
import Figures from '../../components/docs/Figures';
import TeamList from '../../components/docs/TeamShowcaseGrid';
import { accessText, figureRows, GROUPS, groupName, when } from '../../components/docs/words';
import { useAuth } from '../../context/AuthContext';
import { DocsProvider, useDocs } from '../../context/DocsContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLiveDocsMetrics } from '../../hooks/useLiveDocsMetrics';
import { docsMarkdown, plainText, wordsOf } from '../../lib/docsStore';
import type { DocSection, DocsContent } from '../../types/docs';
import { Dialog, EmptyState } from '../../ui';
import { usePageTitle } from '../../ui/hooks';
import { downloadFile } from '../../utils/download';
import { formatNumber } from '../../utils/formatters';

const WRAP = 'mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8';
type Sight = 'published' | 'draft' | 'closed';

export default function DocsPage() {
  return <DocsProvider><Docs /></DocsProvider>;
}

function Docs() {
  const { docs, loading, access, changed } = useDocs();
  const { currentUser } = useAuth();
  const { tr } = useLanguage();
  const admin = currentUser?.role === 'admin';
  const [sight, setSight] = useState<Sight>('published');
  usePageTitle(tr('Docs', 'ডকুমেন্টেশন'));

  if (loading) return <div className={`${WRAP} min-h-[70vh] py-16`} role="status"><span className="sr-only">{tr('Loading the docs', 'ডকুমেন্টেশন আসছে')}</span><div className="h-14 w-2/3 animate-pulse bg-sunken" /><div className="mt-6 h-24 max-w-xl animate-pulse bg-sunken" /></div>;
  const closed = admin ? sight === 'closed' : !access.open;
  return (
    <>
      {admin && <AdminBar sight={sight} setSight={setSight} />}
      {closed ? <Closed /> : <Reader content={admin && sight === 'draft' && changed.any ? docs.draft : docs.published} />}
    </>
  );
}

function AdminBar({ sight, setSight }: { sight: Sight; setSight: (s: Sight) => void }) {
  const { access, changed, setAccess } = useDocs();
  const { language, tr } = useLanguage();
  const views: [Sight, string][] = [
    ['published', tr('Published', 'প্রকাশিত')],
    ...(changed.any ? [['draft', tr('Draft', 'খসড়া')] as [Sight, string]] : []),
    ['closed', tr('Closed page', 'বন্ধ পাতা')]
  ];
  return (
    <div className="border-b border-line bg-sunken">
      <div className={`${WRAP} flex flex-wrap items-center gap-x-6 gap-y-1 py-1.5 text-sm`}>
        <p className="mr-auto py-1.5 font-semibold">{accessText(access, tr, language)}</p>
        <div role="group" aria-label={tr('What to look at', 'কোনটি দেখবেন')} className="flex gap-x-4">
          {views.map(([s, name]) => <button key={s} type="button" aria-pressed={sight === s} onClick={() => setSight(s)} className={`min-h-11 underline-offset-8 ${sight === s ? 'font-semibold underline decoration-grain decoration-2' : 'text-ink-2 hover:text-ink'}`}>{name}</button>)}
        </div>
        <div className="flex gap-2 py-1">
          <button type="button" className="agri-btn agri-btn-secondary agri-btn-sm max-sm:min-h-11" onClick={() => setAccess({ mode: access.open ? 'closed' : 'open' }, access.open ? tr('Closed', 'বন্ধ') : tr('Open', 'খোলা'))}>{access.open ? tr('Close to visitors', 'দর্শকদের জন্য বন্ধ করুন') : tr('Open to visitors', 'দর্শকদের জন্য খুলুন')}</button>
          <Link to="/admin/docs" className="agri-btn agri-btn-primary agri-btn-sm max-sm:min-h-11">{tr('Edit', 'সম্পাদনা')}</Link>
        </div>
      </div>
    </div>
  );
}

/** What a visitor meets when the docs are not open. */
function Closed() {
  const { docs, access } = useDocs();
  const { currentUser } = useAuth();
  const { language, tr } = useLanguage();
  const a = docs.access, bn = language === 'bn';
  const title = (bn ? a.titleBn : a.title).trim(), message = (bn ? a.messageBn : a.message).trim();
  return (
    <section className="furrows">
      <div className={`${WRAP} flex min-h-[72vh] flex-col justify-center py-20`}>
        <h1 className="display max-w-4xl text-balance text-[clamp(2.8rem,8vw,6.5rem)]">
          {title || <>{tr('The docs are', 'ডকুমেন্টেশন')} <em className="text-leaf">{tr('closed', 'আপাতত বন্ধ')}</em>{tr(' for now', '')}</>}
        </h1>
        <p className="mt-6 max-w-xl whitespace-pre-line text-lg leading-relaxed text-ink-2">
          {message || tr('The team opens this page from time to time. Everything else on AgriHub is open.', 'দল মাঝে মাঝে এই পাতা খুলে দেয়। AgriHub-এর বাকি সব খোলা আছে।')}
        </p>
        {access.why === 'before' && <p className="mt-4 text-lg font-semibold">{tr(`It opens ${when(access.opens!, language)}, Bangladesh time.`, `খুলবে ${when(access.opens!, language)}, বাংলাদেশ সময়।`)}</p>}
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to="/how-it-works" className="agri-btn agri-btn-primary">{tr('See how AgriHub works', 'AgriHub কীভাবে চলে দেখুন')}</Link>
          <Link to="/contact" className="agri-btn agri-btn-secondary">{tr('Ask the team', 'দলকে লিখুন')}</Link>
        </div>
        {currentUser?.role !== 'admin' && (
          <p className="mt-8 text-ink-2">{tr('Do you run AgriHub?', 'আপনি কি AgriHub চালান?')} <Link to="/admin/login?redirect=/docs" className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4">{tr('Sign in to read them', 'পড়তে সাইন ইন করুন')}</Link></p>
        )}
      </div>
    </section>
  );
}

function Reader({ content }: { content: DocsContent }) {
  const { docs } = useDocs();
  const { language, tr } = useLanguage();
  const { hash } = useLocation();
  const figures = useLiveDocsMetrics();
  const [find, setFind] = useState('');
  const [here, setHere] = useState('');
  const [copied, setCopied] = useState('');
  const [printing, setPrinting] = useState(false);
  const [contents, setContents] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const { scrollYProgress } = useScroll();
  const n = (v: number) => formatNumber(v, language);

  const all = useMemo(() => GROUPS.flatMap((g) => content.sections.filter((s) => s.visible && s.group === g)), [content]);
  const q = find.trim().toLowerCase();
  const shown = useMemo(() => {
    if (q.length < 2) return all;
    const team = JSON.stringify(content.team.members.map((m) => [m.fullName, m.role, m.roleBn, m.bio, m.bioBn, m.email])).toLowerCase();
    return all.filter((s) => {
      const w = wordsOf(s, language);
      return `${w.title}\n${w.summary}\n${plainText(w.body)}`.toLowerCase().includes(q) || (w.body.includes('{{team}}') && team.includes(q));
    });
  }, [all, q, language, content.team]);

  // The page waits for the docs, so the address's #section is opened here, once they are on screen.
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const t = window.setTimeout(() => { document.getElementById(id)?.scrollIntoView(); }, 160);
    return () => window.clearTimeout(t);
  }, [hash]);

  useEffect(() => {
    const on = () => {
      const heads = [...document.querySelectorAll<HTMLElement>('[data-doc]')];
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setHere((end ? heads.at(-1) : [...heads].reverse().find((h) => h.getBoundingClientRect().top < 180) ?? heads[0])?.id ?? '');
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [shown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      box.current?.focus();
    };
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    document.addEventListener('keydown', onKey);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const copy = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/docs#${slug}`);
      setCopied(slug);
      window.setTimeout(() => setCopied(''), 2000);
    } catch {
      location.hash = slug; // no clipboard: the address bar holds the link instead
    }
  };
  const jump = (slug: string) => {
    setContents(false);
    history.replaceState(history.state, '', `#${slug}`);
    window.setTimeout(() => {
      const el = document.getElementById(slug);
      if (!el) return;
      el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      el.focus({ preventScroll: true });
    }, contents ? 60 : 0);
  };
  const heading = tr('AgriHub docs', 'AgriHub ডকুমেন্টেশন');
  const blocks = { figures: <Figures figures={figures} />, team: <TeamList team={content.team} /> };

  const list = (
    <nav aria-label={tr('Sections', 'অংশসমূহ')}>
      {GROUPS.map((g) => {
        const mates = shown.filter((s) => s.group === g);
        return mates.length > 0 && (
          <div key={g} className="mb-5">
            <p className="label mb-1 text-ink-3">{groupName(g, tr)}</p>
            <ul className="border-l border-line">
              {mates.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.slug}`} onClick={(e) => { e.preventDefault(); jump(s.slug); }} aria-current={here === s.slug ? 'location' : undefined} className={`-ml-px flex min-h-11 items-center border-l-2 py-1.5 pl-4 text-[15px] leading-snug transition-colors lg:min-h-9 ${here === s.slug ? 'border-grain font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'}`}>{wordsOf(s, language).title}</a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <>
      <motion.div aria-hidden="true" style={{ scaleX: scrollYProgress }} className="fixed inset-x-0 top-16 z-40 h-[2px] origin-left bg-grain" />
      <header className="furrows border-b border-line">
        <div className={`${WRAP} pb-10 pt-12 sm:pt-16`}>
          <h1 className="display max-w-4xl text-balance text-[clamp(2.6rem,7vw,5.6rem)]">{tr('What AgriHub is,', 'AgriHub কী,')} <em className="text-leaf">{tr('and how it is built', 'আর কীভাবে তৈরি')}</em></h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-2">{tr('For partners, investors and developers: the reason it exists, the way it works, and how to run it.', 'সহযোগী, বিনিয়োগকারী ও ডেভেলপারদের জন্য: কেন তৈরি, কীভাবে কাজ করে, আর কীভাবে চালাতে হয়।')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button type="button" className="agri-btn agri-btn-primary" onClick={() => window.print()}>{tr('Print or save as PDF', 'প্রিন্ট বা পিডিএফ')}</button>
            <button type="button" className="agri-btn agri-btn-secondary" onClick={() => downloadFile('agrihub-docs.md', docsMarkdown({ ...content, sections: all }, language, heading, figures ? figureRows(figures, tr, language) : []), 'text/markdown;charset=utf-8')}>{tr('Download as text', 'লেখা নামান')}</button>
            <p className="text-sm text-ink-3">{content === docs.draft ? tr('Draft, not published yet', 'খসড়া, এখনো প্রকাশ হয়নি') : tr(`Version ${docs.published.number}, ${when(new Date(docs.published.publishedAt), language).split(',')[0]}`, `সংস্করণ ${n(docs.published.number)}, ${when(new Date(docs.published.publishedAt), language).split(',')[0]}`)}</p>
          </div>
        </div>
      </header>

      <div className={`${WRAP} grid gap-x-14 lg:grid-cols-[16rem_minmax(0,1fr)]`}>
        <div className="sticky top-16 z-20 -mx-4 flex gap-2 border-b border-line bg-canvas px-4 py-2 sm:-mx-6 sm:px-6 lg:top-[4.125rem] lg:mx-0 lg:block lg:max-h-[calc(100vh-4.125rem)] lg:self-start lg:overflow-y-auto lg:border-0 lg:px-0 lg:py-8">
          <button type="button" className="agri-btn agri-btn-secondary shrink-0 lg:hidden" onClick={() => setContents(true)}><List className="size-4" />{tr('Contents', 'সূচি')}</button>
          <div className="relative min-w-0 flex-1 lg:mb-6">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" strokeWidth={1.75} />
            <input ref={box} type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setFind('')} aria-label={tr('Search the docs', 'ডকুমেন্টেশনে খুঁজুন')} aria-keyshortcuts="/" placeholder={tr('Search', 'খুঁজুন')} className="agri-input pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden" />
            {find && <button type="button" aria-label={tr('Clear search', 'খোঁজা মুছুন')} onClick={() => { setFind(''); box.current?.focus(); }} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-3 hover:text-ink"><X className="size-4" /></button>}
          </div>
          <div className="hidden lg:block">{list}</div>
        </div>

        <div className="min-w-0 max-w-[52rem] pb-24">
          <p role="status" className={q.length < 2 ? 'sr-only' : 'pt-8 text-ink-2'}>{q.length < 2 ? '' : tr(`${shown.length} of ${all.length} sections mention "${find.trim()}".`, `${n(all.length)}টির মধ্যে ${n(shown.length)}টি অংশে "${find.trim()}" আছে।`)}</p>
          {shown.length === 0 && <div className="pt-8"><EmptyState title={tr('Nothing found', 'কিছু পাওয়া যায়নি')} action={find && <button type="button" className="agri-btn agri-btn-secondary" onClick={() => setFind('')}>{tr('Show all sections', 'সব অংশ দেখান')}</button>}>{find ? tr('Try another word.', 'অন্য শব্দ দিয়ে খুঁজুন।') : tr('No section is shown to readers yet.', 'এখনো কোনো অংশ পাঠকদের জন্য খোলা নেই।')}</EmptyState></div>}
          {shown.map((s, i) => {
            const w = wordsOf(s, language);
            const first = shown[i - 1]?.group !== s.group;
            return (
              <div key={s.id}>
                {first && <p className="label border-b border-line pb-2 pt-12 text-ink-3">{groupName(s.group, tr)}</p>}
                <section id={s.slug} data-doc tabIndex={-1} aria-labelledby={`${s.slug}-h`} className={`scroll-mt-32 outline-none lg:scroll-mt-20 ${first ? 'pt-9' : 'border-t border-line pt-12'} pb-12`}>
                  <div className="flex items-start justify-between gap-4">
                    <h2 id={`${s.slug}-h`} className="display text-balance text-[clamp(2rem,4.4vw,3.1rem)]"><Marked text={w.title} find={find} /></h2>
                    <button type="button" onClick={() => void copy(s.slug)} title={tr('Copy a link to this section', 'এই অংশের লিংক কপি করুন')} aria-label={copied === s.slug ? tr('Link copied', 'লিংক কপি হয়েছে') : tr(`Copy a link to: ${w.title}`, `লিংক কপি করুন: ${w.title}`)} className="grid size-11 shrink-0 place-items-center text-ink-3 hover:text-ink">{copied === s.slug ? <Check className="size-[18px] text-leaf" /> : <Link2 className="size-[18px]" strokeWidth={1.75} />}</button>
                  </div>
                  {w.summary && <p className="mt-3 max-w-2xl text-pretty text-xl leading-relaxed text-ink"><Marked text={w.summary} find={find} /></p>}
                  <div className="mt-6"><DocsMarkdown markdown={w.body} find={find} blocks={blocks} /></div>
                  {w.diagram && <DocsDiagram source={w.diagram} title={w.title} />}
                </section>
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={contents} onClose={() => setContents(false)} side title={tr('Contents', 'সূচি')}>{list}</Dialog>
      <span role="status" className="sr-only">{copied && tr('Link copied', 'লিংক কপি হয়েছে')}</span>
      {printing && createPortal(<Paper sections={all} heading={heading} blocks={blocks} />, document.body)}
    </>
  );
}

/** The whole document on white paper, for the printer. The rest of the page is left out. */
function Paper({ sections, heading, blocks }: { sections: DocSection[]; heading: string; blocks: Record<string, React.ReactNode> }) {
  const { language } = useLanguage();
  return (
    <div id="docs-paper" data-theme="light" className="text-ink">
      <style>{`#docs-paper{position:absolute;left:-10000px;width:700px}
@media print{html{background:#fff!important;color-scheme:light!important}body>*:not(#docs-paper){display:none!important}#docs-paper,#docs-paper *{visibility:visible!important}#docs-paper{position:static;width:auto;padding-top:4mm}#docs-paper h2,#docs-paper h3{break-after:avoid}#docs-paper li,#docs-paper tr,#docs-paper figure{break-inside:avoid}}`}</style>
      <h1 className="display text-5xl">{heading}</h1>
      {sections.map((s) => {
        const w = wordsOf(s, language);
        return (
          <section key={s.id} className="mt-10 border-t border-line pt-6">
            <h2 className="display text-3xl">{w.title}</h2>
            <p className="mt-2 text-lg">{w.summary}</p>
            <div className="mt-4"><DocsMarkdown markdown={w.body} blocks={blocks} /></div>
            {w.diagram && <DocsDiagram source={w.diagram} title={w.title} still />}
          </section>
        );
      })}
    </div>
  );
}
