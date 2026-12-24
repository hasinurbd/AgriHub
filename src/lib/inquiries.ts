/* Messages sent from the contact page. Kept in this browser, and sent to the
   backend as well when one is configured. The admin console reads the same list. */
import { getApiBaseUrl, hasConfiguredBackend } from '../api';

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
  store(listInquiries().map((r) => (r.id === id ? { ...r, status } : r)));
}

export function deleteInquiry(id: string) {
  store(listInquiries().filter((r) => r.id !== id));
}
