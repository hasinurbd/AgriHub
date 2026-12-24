/* Where the docs are kept, who may read them now, and how they leave as files.

   Edits live in the browser they were made in. To give every visitor the same text, an
   administrator downloads docs.json and puts it in public/; a browser with no edits reads that. */
import { DEFAULT_DOCS_ACCESS, defaultDocsState } from '../data/defaultDocsData';
import type { DocLang, DocsAccess, DocsAccessNow, DocsContent, DocsDocumentState, DocSection, DocText, DocsVersion, TeamMember } from '../types/docs';
import { offlineDb } from './offlineDb';

const RECORD = 'primary_v3';
const FALLBACK = 'agrihub_docs_state_v3';
export const MAX_VERSIONS = 15;

/* ---------- Visiting hours ---------- */

/** "2026-12-24T09:00" as typed by an administrator, read as Bangladesh time. */
export function dhakaTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const d = new Date(`${value.slice(0, 16)}:00+06:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toDhakaInput(d: Date): string {
  return new Date(d.getTime() + 6 * 3600_000).toISOString().slice(0, 16);
}

export function accessNow(access: DocsAccess, now = new Date()): DocsAccessNow {
  if (access.mode === 'open') return { open: true, why: 'open' };
  if (access.mode === 'closed') return { open: false, why: 'closed' };
  const opens = access.mode === 'hours' ? new Date(access.startedAt) : dhakaTime(access.start);
  if (!opens || Number.isNaN(opens.getTime())) return { open: false, why: 'invalid' };
  const closes = access.mode === 'hours' ? new Date(opens.getTime() + Math.max(1, access.hours) * 3600_000) : dhakaTime(access.end);
  if (!closes || closes <= opens) return { open: false, why: 'invalid' };
  const why = now < opens ? 'before' : now >= closes ? 'after' : 'during';
  return { open: why === 'during', why, opens, closes };
}

/* ---------- Keeping ---------- */

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const words = (v: any): DocText => ({ title: text(v?.title), summary: text(v?.summary), body: text(v?.body), diagram: text(v?.diagram) });

export function slugFrom(title: string, taken: string[]): string {
  const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'section';
  let slug = base;
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function readContent(raw: any): DocsContent | null {
  if (!Array.isArray(raw?.sections) || !raw.sections.length) return null;
  const ids: string[] = [], slugs: string[] = [];
  const sections: DocSection[] = raw.sections.map((s: any) => {
    const en = words(s?.en);
    const slug = slugFrom(text(s?.slug) || en.title, slugs);
    const id = text(s?.id) && !ids.includes(s.id) ? s.id : `${slug}-${ids.length}`;
    ids.push(id);
    slugs.push(slug);
    return { id, slug, group: ['pitch', 'technical', 'operations'].includes(s?.group) ? s.group : 'technical', visible: s?.visible !== false, en, bn: words(s?.bn), updatedAt: text(s?.updatedAt) };
  });
  const photo = (v: unknown) => (/^(data:image\/(jpeg|png|webp);base64,|\/(?!\/)|https:\/\/)/.test(text(v)) ? text(v) : '');
  const members: TeamMember[] = (Array.isArray(raw.team?.members) ? raw.team.members : []).map((m: any, i: number) => ({
    id: text(m?.id) || `tm-${i}`, fullName: text(m?.fullName), role: text(m?.role), roleBn: text(m?.roleBn), email: text(m?.email), avatarUrl: photo(m?.avatarUrl), bio: text(m?.bio), bioBn: text(m?.bioBn)
  }));
  return { sections, team: { name: text(raw.team?.name), line: text(raw.team?.line), lineBn: text(raw.team?.lineBn), members } };
}

/** Turns a saved or uploaded file back into docs, or null when it is something else. */
export function readDocsFile(raw: any): { content: DocsContent; access: DocsAccess; number: number; label: string; publishedAt: string } | null {
  const content = readContent(raw);
  if (!content) return null;
  const a = raw.access ?? {};
  const access = { ...DEFAULT_DOCS_ACCESS };
  for (const k of ['start', 'end', 'startedAt', 'title', 'titleBn', 'message', 'messageBn', 'updatedAt', 'updatedBy'] as const) if (typeof a[k] === 'string') access[k] = a[k];
  if (['open', 'closed', 'between', 'hours'].includes(a.mode)) access.mode = a.mode;
  if (Number(a.hours) >= 1) access.hours = Math.min(720, Math.round(Number(a.hours)));
  return { content, access, number: Math.max(1, Math.round(Number(raw.number)) || 1), label: text(raw.label), publishedAt: text(raw.publishedAt) || new Date().toISOString() };
}

export function docsFile(state: DocsDocumentState): string {
  const { sections, team, number, label, author, publishedAt } = state.published;
  return JSON.stringify({ number, label, author, publishedAt, access: state.access, sections, team }, null, 2);
}

/** Docs published with the site, if the site has any. */
async function fromSite(): Promise<DocsDocumentState | null> {
  try {
    const res = await fetch('/docs.json', { cache: 'no-cache' });
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null;
    const file = readDocsFile(await res.json());
    if (!file) return null;
    const published: DocsVersion = { ...file.content, number: file.number, label: file.label, author: '', publishedAt: file.publishedAt };
    return { id: RECORD, access: file.access, draft: structuredClone(file.content), published, versions: [published], savedAt: file.publishedAt };
  } catch {
    return null;
  }
}

const usable = (s: any): s is DocsDocumentState => Array.isArray(s?.draft?.sections) && Array.isArray(s?.published?.sections) && Array.isArray(s?.versions) && Boolean(s?.access);

/** What this browser saved. */
export async function readSavedDocs(): Promise<DocsDocumentState | null> {
  try {
    const saved = await offlineDb.docsState.get(RECORD);
    if (usable(saved)) return saved;
  } catch {
    // IndexedDB is blocked; the copy below may still be there.
  }
  try {
    const copy = JSON.parse(localStorage.getItem(FALLBACK) || 'null');
    if (usable(copy)) return copy;
  } catch {
    // Not readable: start from the site's own docs.
  }
  return null;
}

export async function loadDocsState(): Promise<DocsDocumentState> {
  return (await readSavedDocs()) ?? (await fromSite()) ?? defaultDocsState();
}

/** Throws when the browser will not keep it, so the workspace can say so. */
export async function persistDocsState(state: DocsDocumentState): Promise<void> {
  try {
    await offlineDb.docsState.put({ ...state, id: RECORD });
    localStorage.removeItem(FALLBACK);
  } catch {
    localStorage.setItem(FALLBACK, JSON.stringify({ ...state, id: RECORD, versions: state.versions.slice(0, 2) }));
  }
}

/* ---------- Reading ---------- */

/** The words of a section in one language, with English filling the gaps. */
export function wordsOf(section: DocSection, lang: DocLang): DocText {
  if (lang === 'en') return section.en;
  const { en, bn } = section;
  return { title: bn.title.trim() ? bn.title : en.title, summary: bn.summary.trim() ? bn.summary : en.summary, body: bn.body.trim() ? bn.body : en.body, diagram: bn.diagram.trim() ? bn.diagram : en.diagram };
}

export const plainText = (md: string) =>
  md.replace(/\{\{\w+\}\}/g, '').replace(/^```.*$/gm, '').replace(/^\s*\|?[\s:|-]+\|\s*$/gm, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`#>|]/g, ' ').replace(/\s+/g, ' ').trim();

export function docsMarkdown(content: DocsContent, lang: DocLang, heading: string, figures: [string, string][]): string {
  const out = [`# ${heading}`, ''];
  for (const s of content.sections.filter((x) => x.visible)) {
    const w = wordsOf(s, lang);
    const team = content.team.members.map((m) => `- **${m.fullName}**, ${(lang === 'bn' && m.roleBn) || m.role}. ${(lang === 'bn' && m.bioBn) || m.bio}${m.email ? ` <${m.email}>` : ''}`).join('\n');
    const body = w.body.replace(/^\{\{figures\}\}$/gm, figures.map(([k, v]) => `- ${k}: ${v}`).join('\n')).replace(/^\{\{team\}\}$/gm, team);
    out.push(`## ${w.title}`, '', w.summary, '', body, '');
    if (w.diagram.trim()) out.push('```mermaid', w.diagram.trim(), '```', '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Crops a photo to a square and makes it small enough to keep with the docs. */
export async function squarePhoto(file: File, size = 480): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not an image');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
