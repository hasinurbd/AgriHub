/* Messages sent from the contact page. Kept in this browser, and sent to the
   backend as well when one is configured. The admin console reads the same list. */
import { AgriHubApi, getApiBaseUrl, hasConfiguredBackend } from '../api';

export type InquiryStatus = 'new' | 'in_progress' | 'closed';

export interface Inquiry {
  id: string;
  reference: string;
  name: string;
  organization: string;
  email: string;
  phone: string;
  role: 'farmer' | 'buyer' | 'supplier' | 'other';
  message: string;
  status: InquiryStatus;
  delivered: boolean;
  createdAt: string;
  /** The status was changed here and the server has not heard yet. */
  statusUnsent?: boolean;
}

const KEY = 'agrihub_inquiries_v1';
export const INQUIRIES_CHANGED = 'agrihub:inquiries';

export function listInquiries(): Inquiry[] {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function store(rows: Inquiry[]) {
  localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 200)));
  window.dispatchEvent(new Event(INQUIRIES_CHANGED));
}

export async function submitInquiry(input: Omit<Inquiry, 'id' | 'reference' | 'status' | 'delivered' | 'createdAt'>): Promise<Inquiry> {
  const now = new Date();
  const row: Inquiry = {
    ...input,
    id: crypto.randomUUID(),
    reference: `INQ-${now.getFullYear()}-${String(now.getTime()).slice(-6)}`,
    status: 'new',
    delivered: false,
    createdAt: now.toISOString()
  };
  if (hasConfiguredBackend()) {
    try {
      const res = await fetch(`${getApiBaseUrl()}/inquiries/create.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row)
      });
      row.delivered = res.ok;
    } catch {
      // Offline: the copy below is what the admin console shows.
    }
  }
  store([row, ...listInquiries()]);
  return row;
}

export function setInquiryStatus(id: string, status: InquiryStatus) {
  const shared = hasConfiguredBackend();
  store(listInquiries().map((r) => (r.id === id ? { ...r, status, statusUnsent: shared } : r)));
  if (shared) void sendStatus(id, status).catch(() => undefined); // sent again at the next refresh
}

async function sendStatus(id: string, status: InquiryStatus) {
  await AgriHubApi.updateInquiry(id, status);
  store(listInquiries().map((r) => (r.id === id && r.status === status ? { ...r, statusUnsent: false } : r)));
}

/** Brings in what others have sent to the server. Does nothing without one. */
export async function refreshInquiries(): Promise<void> {
  if (!hasConfiguredBackend()) return;
  for (const row of listInquiries()) if (row.statusUnsent) await sendStatus(row.id, row.status).catch(() => undefined);
  const { data } = await AgriHubApi.getInquiries();
  if (!Array.isArray(data)) return;
  const local = new Map(listInquiries().map((r) => [String(r.id), r]));
  for (const raw of data) {
    const known = local.get(String(raw.id));
    local.set(String(raw.id), { ...(raw as Inquiry), id: String(raw.id), delivered: true, ...(known?.statusUnsent ? { status: known.status, statusUnsent: true } : {}) });
  }
  store([...local.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

/** Messages the server has are not left behind when its administrator signs out. */
export function forgetServerInquiries() {
  store(listInquiries().filter((r) => !r.delivered || r.statusUnsent));
}

export function deleteInquiry(id: string) {
  store(listInquiries().filter((r) => r.id !== id));
}
