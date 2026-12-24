export type DocSectionGroup = 'pitch' | 'technical' | 'operations';
export type DocLang = 'en' | 'bn';

export interface DocText {
  title: string;
  summary: string;
  /** Markdown. A line holding only {{figures}} or {{team}} becomes that block. */
  body: string;
  /** Flowchart source; empty means no diagram. */
  diagram: string;
}

export interface DocSection {
  id: string;
  slug: string;
  group: DocSectionGroup;
  visible: boolean;
  en: DocText;
  /** Anything left empty here falls back to English. */
  bn: DocText;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  fullName: string;
  role: string;
  roleBn: string;
  email: string;
  avatarUrl: string;
  bio: string;
  bioBn: string;
}

export interface TeamConfig {
  name: string;
  line: string;
  lineBn: string;
  members: TeamMember[];
}

export interface DocsContent {
  sections: DocSection[];
  team: TeamConfig;
}

export interface DocsVersion extends DocsContent {
  number: number;
  label: string;
  author: string;
  publishedAt: string;
}

export type DocsAccessMode = 'open' | 'closed' | 'between' | 'hours';

export interface DocsAccess {
  mode: DocsAccessMode;
  /** "2026-12-24T09:00", Bangladesh time. */
  start: string;
  end: string;
  hours: number;
  startedAt: string;
  /** What visitors read while the page is closed. Empty means the built-in wording. */
  title: string;
  titleBn: string;
  message: string;
  messageBn: string;
  updatedAt: string;
  updatedBy: string;
}

export interface DocsAccessNow {
  open: boolean;
  why: 'open' | 'closed' | 'before' | 'during' | 'after' | 'invalid';
  opens?: Date;
  closes?: Date;
}

export interface DocsDocumentState {
  id: string;
  access: DocsAccess;
  draft: DocsContent;
  /** What readers see. Always the version published or restored last. */
  published: DocsVersion;
  versions: DocsVersion[];
  savedAt: string;
}

export interface DocsFigures {
  lots: number;
  categories: number;
  farmers: number;
  orders: number;
  shipments: number;
  moving: number;
  warehouses: number;
}
