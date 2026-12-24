import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_DOCS_CONTENT, defaultDocsState } from '../data/defaultDocsData';
import { accessNow, loadDocsState, MAX_VERSIONS, persistDocsState, readDocsFile, readSavedDocs, slugFrom } from '../lib/docsStore';
import { recordActivity } from '../lib/offlineDb';
import type { DocLang, DocsAccess, DocsAccessNow, DocsContent, DocsDocumentState, DocSection, DocSectionGroup, DocText, DocsVersion, TeamConfig } from '../types/docs';
import { useAuth } from './AuthContext';

export type SaveState = 'saved' | 'saving' | 'failed';

interface DocsValue {
  docs: DocsDocumentState;
  loading: boolean;
  access: DocsAccessNow;
  save: SaveState;
  /** Sections and parts that differ from what readers see. */
  changed: { ids: Set<string>; team: boolean; order: boolean; any: boolean };
  setAccess: (patch: Partial<DocsAccess>, log?: string) => void;
  editSection: (id: string, patch: Partial<Pick<DocSection, 'group' | 'visible'>>) => void;
  editText: (id: string, lang: DocLang, patch: Partial<DocText>) => void;
  addSection: (title: string, group: DocSectionGroup) => DocSection;
  removeSection: (id: string) => void;
  orderSections: (ids: string[]) => void;
  editTeam: (patch: Partial<TeamConfig>) => void;
  publish: (label: string) => DocsVersion;
  restore: (version: DocsVersion) => void;
  discardDraft: () => void;
  startOver: () => void;
  importFile: (raw: unknown) => boolean;
}

const DocsContext = createContext<DocsValue | null>(null);
const CHANNEL = 'agrihub-docs';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const bare = ({ updatedAt: _, ...s }: DocSection) => s;

export function DocsProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useAuth();
  const [docs, setDocs] = useState<DocsDocumentState>(defaultDocsState);
  const [loading, setLoading] = useState(true);
  const [save, setSave] = useState<SaveState>('saved');
  const [now, setNow] = useState(() => new Date());
  const latest = useRef(docs);
  const timer = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);

  const show = (next: DocsDocumentState) => {
    latest.current = next;
    setDocs(next);
  };

  const write = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    const sending = latest.current;
    try {
      await persistDocsState(sending);
      channel.current?.postMessage('changed');
      if (latest.current === sending) setSave('saved');
    } catch {
      setSave('failed');
    }
  }, []);

  useEffect(() => {
    let gone = false;
    loadDocsState()
      .then((loaded) => !gone && show(loaded))
      .finally(() => !gone && setLoading(false));

    // Another tab saved: show its version, unless this tab has something waiting to be saved.
    const ch = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
    channel.current = ch;
    if (ch) ch.onmessage = () => {
      if (!timer.current) void readSavedDocs().then((other) => other && !gone && !timer.current && show(other));
    };
    const flush = () => timer.current && void write();
    window.addEventListener('pagehide', flush);
    return () => {
      gone = true;
      flush();
      window.removeEventListener('pagehide', flush);
      ch?.close();
      channel.current = null;
    };
  }, [write]);

  // Wake at the moment the page opens or closes, and at least every half minute for the countdown.
  const access = useMemo(() => accessNow(docs.access, now), [docs.access, now]);
  useEffect(() => {
    const next = [access.opens, access.closes].map((d) => (d ? d.getTime() - Date.now() : 0)).filter((ms) => ms > 0);
    const id = window.setTimeout(() => setNow(new Date()), Math.min(30_000, ...next.map((ms) => ms + 50)));
    return () => window.clearTimeout(id);
  }, [access]);

  const change = useCallback((fn: (d: DocsDocumentState) => DocsDocumentState, atOnce = false) => {
    show({ ...fn(latest.current), savedAt: new Date().toISOString() });
    setSave('saving');
    window.clearTimeout(timer.current);
    if (atOnce) void write();
    else timer.current = window.setTimeout(write, 500);
  }, [write]);

  const who = currentUser?.full_name || currentUser?.email || 'Administrator';
  const log = useCallback((action: string, target: string, details: Record<string, unknown> = {}) => void recordActivity({ action, actor: who, role: 'admin', target, details }), [who]);

  const actions = useMemo(() => {
    const draft = (fn: (c: DocsContent) => Partial<DocsContent>, atOnce = false) => change((d) => ({ ...d, draft: { ...d.draft, ...fn(d.draft) } }), atOnce);
    const editOne = (id: string, fn: (s: DocSection) => DocSection) =>
      draft((c) => ({ sections: c.sections.map((s) => (s.id === id ? { ...fn(s), updatedAt: new Date().toISOString() } : s)) }));
    return {
      setAccess(patch: Partial<DocsAccess>, note?: string) {
        change((d) => ({ ...d, access: { ...d.access, ...patch, updatedAt: new Date().toISOString(), updatedBy: who } }), Boolean(note));
        if (note) log('DOCS_ACCESS_CHANGED', note, { mode: latest.current.access.mode });
      },
      editSection: (id: string, patch: Partial<Pick<DocSection, 'group' | 'visible'>>) => editOne(id, (s) => ({ ...s, ...patch })),
      editText: (id: string, lang: DocLang, patch: Partial<DocText>) => editOne(id, (s) => ({ ...s, [lang]: { ...s[lang], ...patch } })),
      addSection(title: string, group: DocSectionGroup): DocSection {
        const blank: DocText = { title: '', summary: '', body: '', diagram: '' };
        const used = [...latest.current.draft.sections, ...latest.current.published.sections].map((s) => s.slug);
        const slug = slugFrom(title, used);
        const made: DocSection = { id: `${slug}-${Date.now()}`, slug, group, visible: true, en: { ...blank, title }, bn: { ...blank }, updatedAt: new Date().toISOString() };
        // After the last section of its group, so the contents stay grouped.
        draft((c) => {
          const last = c.sections.map((s) => s.group).lastIndexOf(group);
          const at = last < 0 ? c.sections.length : last + 1;
          return { sections: [...c.sections.slice(0, at), made, ...c.sections.slice(at)] };
        }, true);
        return made;
      },
      removeSection: (id: string) => draft((c) => ({ sections: c.sections.filter((s) => s.id !== id) }), true),
      orderSections: (ids: string[]) => draft((c) => ({ sections: ids.map((id) => c.sections.find((s) => s.id === id)!).filter(Boolean) }), true),
      editTeam: (patch: Partial<TeamConfig>) => draft((c) => ({ team: { ...c.team, ...patch } })),
      publish(label: string): DocsVersion {
        const d = latest.current;
        const version: DocsVersion = {
          ...structuredClone(d.draft),
          number: Math.max(d.published.number, ...d.versions.map((v) => v.number)) + 1,
          label: label.trim(),
          author: who,
          publishedAt: new Date().toISOString()
        };
        change((x) => ({ ...x, published: version, versions: [version, ...x.versions].slice(0, MAX_VERSIONS) }), true);
        log('DOCS_PUBLISHED', `Docs, version ${version.number}`, { label: version.label });
        return version;
      },
      restore(v: DocsVersion) {
        change((d) => ({ ...d, draft: structuredClone({ sections: v.sections, team: v.team }) }), true);
        log('DOCS_VERSION_BROUGHT_BACK', `Docs, version ${v.number}`);
      },
      discardDraft: () => change((d) => ({ ...d, draft: structuredClone({ sections: d.published.sections, team: d.published.team }) }), true),
      startOver() {
        change((d) => ({ ...d, draft: structuredClone(DEFAULT_DOCS_CONTENT) }), true);
        log('DOCS_ORIGINAL_BROUGHT_BACK', 'Docs');
      },
      importFile(raw: unknown): boolean {
        const file = readDocsFile(raw);
        if (!file) return false;
        change((d) => ({ ...d, draft: file.content }), true);
        log('DOCS_FILE_LOADED', 'Docs', { sections: file.content.sections.length });
        return true;
      }
    };
  }, [change, log, who]);

  const changed = useMemo(() => {
    const seen = new Map(docs.published.sections.map((s) => [s.id, JSON.stringify(bare(s))]));
    const ids = new Set(docs.draft.sections.filter((s) => seen.get(s.id) !== JSON.stringify(bare(s))).map((s) => s.id));
    const team = !same(docs.draft.team, docs.published.team);
    const order = !same(docs.draft.sections.map((s) => s.id), docs.published.sections.map((s) => s.id));
    return { ids, team, order, any: ids.size > 0 || team || order };
  }, [docs.draft, docs.published]);

  const value = useMemo<DocsValue>(() => ({ docs, loading, access, save, changed, ...actions }), [docs, loading, access, save, changed, actions]);
  return <DocsContext.Provider value={value}>{children}</DocsContext.Provider>;
}

export function useDocs(): DocsValue {
  const value = useContext(DocsContext);
  if (!value) throw new Error('useDocs needs a DocsProvider above it');
  return value;
}
