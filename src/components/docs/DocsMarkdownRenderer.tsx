import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { toBanglaDigits } from '../../utils/formatters';

const TOKENS = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;
const LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;
const DIVIDER = /^\|?(\s*:?-{2,}:?\s*\|)+\s*(:?-{2,}:?\s*)?$/;

/** Addresses a docs link may use. Anything else is shown as plain text. */
function target(href: string): 'page' | 'jump' | 'out' | null {
  if (/^\/(?!\/)/.test(href)) return 'page';
  if (href.startsWith('#')) return 'jump';
  return /^(https?:\/\/|mailto:|tel:)/i.test(href) ? 'out' : null;
}

export function Marked({ text, find }: { text: string; find?: string }): ReactNode {
  const q = find?.trim().toLowerCase();
  if (!q || q.length < 2) return text;
  const out: ReactNode[] = [];
  const low = text.toLowerCase();
  if (low.length !== text.length) return text; // a letter that changes length would shift the marks
  let from = 0;
  for (let at = low.indexOf(q); at >= 0; at = low.indexOf(q, from)) {
    out.push(text.slice(from, at), <mark key={at} className="bg-bright text-night">{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
  }
  out.push(text.slice(from));
  return out;
}

function Inline({ text, find }: { text: string; find?: string }) {
  return text.split(TOKENS).map((part, i) => {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={i} className="break-words bg-sunken px-1 py-0.5 font-mono text-[0.86em] text-ink"><Marked text={part.slice(1, -1)} find={find} /></code>;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-semibold text-ink"><Marked text={part.slice(2, -2)} find={find} /></strong>;
    const link = LINK.exec(part);
    if (link) {
      const kind = target(link[2]);
      const label = <Marked text={link[1]} find={find} />;
      const look = 'font-medium text-leaf underline decoration-1 underline-offset-4 hover:decoration-2';
      if (kind === 'page') return <Link key={i} to={link[2]} className={look}>{label}</Link>;
      if (kind) return <a key={i} href={link[2]} className={look} {...(/^http/i.test(link[2]) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>;
      return <Fragment key={i}>{label}</Fragment>;
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={i}><Marked text={part.slice(1, -1)} find={find} /></em>;
    return <Fragment key={i}><Marked text={part} find={find} /></Fragment>;
  });
}

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/** Headings, lists, tables, code, quotes and links. `blocks` fills lines such as {{team}}. */
export default function DocsMarkdown({ markdown, find, blocks = {} }: { markdown: string; find?: string; blocks?: Record<string, ReactNode> }) {
  const { language, tr } = useLanguage();
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const at = (i: number) => (lines[i] ?? '').trim();
  const out: ReactNode[] = [];
  const isTable = (i: number) => at(i).includes('|') && DIVIDER.test(at(i + 1));
  const starts = (i: number) => /^(#{1,4}\s|```|>\s?|[-*]\s|\d+[.)]\s|-{3,}$|\{\{\w+\}\}$)/.test(at(i)) || isTable(i);
  const take = (i: number, test: (line: string) => boolean) => {
    const got: string[] = [];
    while (i + got.length < lines.length && test(at(i + got.length))) got.push(at(i + got.length));
    return got;
  };

  for (let i = 0; i < lines.length; ) {
    const line = at(i);
    const key = i;
    if (!line) { i++; continue; }

    const token = /^\{\{(\w+)\}\}$/.exec(line);
    if (token) {
      out.push(<Fragment key={key}>{blocks[token[1]] ?? null}</Fragment>);
      i++;
    } else if (line.startsWith('```')) {
      const code: string[] = [];
      for (i++; i < lines.length && !at(i).startsWith('```'); i++) code.push(lines[i]);
      i++;
      out.push(<pre key={key} tabIndex={0} className="my-5 relative overflow-x-auto bg-night p-4 font-mono text-[13px] leading-relaxed text-paper"><code>{code.join('\n')}</code></pre>);
    } else if (isTable(i)) {
      const head = cells(line);
      const rows = take(i + 2, (l) => l.includes('|')).map(cells);
      i += 2 + rows.length;
      out.push(
        <div key={key} role="region" tabIndex={0} aria-label={tr('Table, scrolls sideways', 'টেবিল, পাশে সরানো যায়')} className="my-6 relative overflow-x-auto border-y border-line">
          <table className="w-full border-collapse text-left text-[0.9375rem]">
            <thead>
              <tr className="border-b border-line">{head.map((h, c) => <th key={c} scope="col" className="label whitespace-nowrap py-2.5 pr-6 font-normal text-ink-3 last:pr-0"><Inline text={h} find={find} /></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row, r) => <tr key={r}>{head.map((_, c) => <td key={c} className={`min-w-32 py-3 pr-6 align-top leading-relaxed last:pr-0 ${c ? 'text-ink-2' : 'text-ink'}`}><Inline text={row[c] ?? ''} find={find} /></td>)}</tr>)}
            </tbody>
          </table>
        </div>
      );
    } else if (/^#{1,4}\s/.test(line)) {
      out.push(<h3 key={key} className="display mb-2 mt-9 text-[1.6rem] first:mt-0"><Inline text={line.replace(/^#+\s+/, '')} find={find} /></h3>);
      i++;
    } else if (/^>\s?/.test(line)) {
      const quote = take(i, (l) => /^>/.test(l));
      i += quote.length;
      out.push(<blockquote key={key} className="display my-6 border-l border-leaf pl-5 text-lg leading-snug text-ink"><Inline text={quote.map((q) => q.replace(/^>\s?/, '')).join(' ')} find={find} /></blockquote>);
    } else if (/^[-*]\s/.test(line)) {
      const items = take(i, (l) => /^[-*]\s/.test(l));
      i += items.length;
      out.push(
        <ul key={key} className="my-5 divide-y divide-line border-y border-line">
          {items.map((t, n) => <li key={n} className="py-2.5 leading-relaxed text-ink-2"><Inline text={t.replace(/^[-*]\s+/, '')} find={find} /></li>)}
        </ul>
      );
    } else if (/^\d+[.)]\s/.test(line)) {
      const items = take(i, (l) => /^\d+[.)]\s/.test(l));
      i += items.length;
      out.push(
        <ol key={key} className="my-5 divide-y divide-line border-y border-line">
          {items.map((t, n) => (
            <li key={n} className="flex gap-4 py-3 leading-relaxed text-ink-2">
              <span className="display w-6 shrink-0 text-lg leading-7 text-leaf">{language === 'bn' ? toBanglaDigits(n + 1) : n + 1}</span>
              <span className="min-w-0"><Inline text={t.replace(/^\d+[.)]\s+/, '')} find={find} /></span>
            </li>
          ))}
        </ol>
      );
    } else if (/^-{3,}$/.test(line)) {
      out.push(<hr key={key} className="my-8 border-line" />);
      i++;
    } else {
      const para = [line];
      for (i++; i < lines.length && at(i) && !starts(i); i++) para.push(at(i));
      out.push(<p key={key} className="my-4 leading-[1.7] text-ink-2 first:mt-0"><Inline text={para.join(' ')} find={find} /></p>);
    }
  }
  return <div className="text-[1.02rem]">{out}</div>;
}
