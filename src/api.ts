/* Client for the optional PHP server. Without an address, the app keeps everything in this browser. */

const STORAGE_KEY_API_BASE = 'agrihub_api_base';
const LEGACY_STORAGE_KEY_API_URL = 'agrihub_api_url';

function normalizeApiBase(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('/')) {
    return cleaned;
  }
  return '';
}

const rawEnvApiBase =
  (import.meta.env.NEXT_PUBLIC_API_URL as string | undefined) ||
  (import.meta.env.VITE_API_BASE_URL as string | undefined);

const envApiBase = normalizeApiBase(rawEnvApiBase);

const isLocalBrowserHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

function isBlockedLoopbackOnRemoteHost(url: string): boolean {
  if (!url || typeof window === 'undefined') return false;
  return (
    !isLocalBrowserHost &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url)
  );
}

/** The server named at build time, or none: then every record stays on the device. */
const DEFAULT_API_BASE = isBlockedLoopbackOnRemoteHost(envApiBase) ? '' : envApiBase;

export function getDefaultApiBaseUrl(): string {
  return DEFAULT_API_BASE;
}

export function getApiBaseUrl(): string {
  try {
    const current = normalizeApiBase(localStorage.getItem(STORAGE_KEY_API_BASE));
    if (current) {
      if (isBlockedLoopbackOnRemoteHost(current)) {
        localStorage.removeItem(STORAGE_KEY_API_BASE);
      } else {
        return current;
      }
    }
    // Cleanly migrate any legacy override saved under `agrihub_api_url`
    const legacy = normalizeApiBase(localStorage.getItem(LEGACY_STORAGE_KEY_API_URL));
    if (legacy) {
      localStorage.removeItem(LEGACY_STORAGE_KEY_API_URL);
      if (!isBlockedLoopbackOnRemoteHost(legacy) && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(legacy)) {
        localStorage.setItem(STORAGE_KEY_API_BASE, legacy);
        return legacy;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  return DEFAULT_API_BASE;
}

export function setApiBaseUrl(url: string): void {
  const cleaned = normalizeApiBase(url);
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY_API_URL);
    if (!cleaned || isBlockedLoopbackOnRemoteHost(cleaned)) {
      localStorage.removeItem(STORAGE_KEY_API_BASE);
      return;
    }
    localStorage.setItem(STORAGE_KEY_API_BASE, cleaned);
  } catch {
    // Ignore storage write issues
  }
}

export function hasConfiguredBackend(): boolean {
  return Boolean(getApiBaseUrl());
}

/** Whether an AgriHub server answers at this address. */
export async function probeServer(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${normalizeApiBase(url)}/auth/me.php`, { credentials: 'include', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    return typeof (await res.json())?.success === 'boolean' && res.status !== 503;
  } catch {
    return false;
  }
}

/** The sample accounts and the sample console. Off as soon as there is a server: its records need a real sign-in. */
export function isDemoModeEnabled(): boolean {
  if (hasConfiguredBackend()) return false;
  const flag = (import.meta.env.VITE_ENABLE_DEMO_MODE as string | undefined)?.trim().toLowerCase();
  if (flag === 'false' || flag === '0') {
    return false;
  }
  return true;
}

export function resolveChatApiUrl(): string {
  const configured = (import.meta.env.VITE_CHAT_API_URL as string | undefined)?.trim();
  return configured ? configured.replace(/\/+$/, '') : '/api/chat';
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
}

export interface AdminCategoryStat {
  id: number;
  name: string;
  product_count: number;
  total_stock_units: number;
}

export interface AuditLogRecord {
  id: number;
  action: string;
  ip_address: string;
  user: {
    id: number;
    name: string;
    email: string;
    role: string;
  } | null;
  details: Record<string, any> | null;
  created_at: string;
}

export interface AdminStatsData {
  users: {
    total: number;
    verified_total?: number;
    by_role: Record<string, number>;
    verified_farmers: number;
    farmer_kyc_pct: number;
  };
  products: {
    total_active: number;
    total_stock_units: number;
    total_inventory_value?: number;
    low_stock_count?: number;
  };
  orders: {
    total_count: number;
    pending_orders?: number;
    total_gmv: number;
    total_revenue?: number;
    paid_revenue?: number;
    escrow_revenue?: number;
  };
  logistics: {
    active_shipments: number;
    delivered_shipments?: number;
    delayed_shipments?: number;
    total_shipments?: number;
  };
  categories?: AdminCategoryStat[];
  recent_activity?: AuditLogRecord[];
}

export interface AdminCategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  created_at: string;
  product_count: number;
  total_stock_units: number;
}

export interface AdminCategoryPayload {
  id?: number;
  name: string;
  slug?: string;
  description?: string;
}

export interface AdminProductPayload {
  id?: number;
  title: string;
  category_id: number;
  farmer_id?: number;
  batch_number?: string;
  harvest_date?: string | null;
  expiry_date?: string | null;
  unit_price: number;
  unit_type: 'kg' | 'ton' | 'bag' | 'crate' | 'liter' | 'box' | string;
  quantity_available: number;
  storage_temp_celsius?: number | null;
  is_organic?: boolean;
  status?: 'active' | 'low_stock' | 'out_of_stock' | 'archived' | string;
  image_url?: string;
}

export interface CreatedOrder {
  order_id: number;
  order_number: string;
  invoice_number?: string;
  subtotal?: number;
  shipping_fee?: number;
  discount_amount?: number;
  coupon_code?: string | null;
  tax_amount?: number;
  total_amount: number;
  payment_method?: string;
  payment_status?: string;
  order_status?: string;
  items?: any[];
}

export class ApiError extends Error {
  status?: number;
  isNetworkError: boolean;
  isHttpError: boolean;
  data?: any;
  /** Seconds to wait before trying again, when the server says so (HTTP 429). */
  retryAfter?: number;

  constructor(
    message: string,
    options: { status?: number; isNetworkError?: boolean; isHttpError?: boolean; data?: any; retryAfter?: number } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isHttpError = Boolean(options.isHttpError);
    this.data = options.data;
    this.retryAfter = options.retryAfter;
  }
}

let pageMember: string | null = null;
/** Who this page belongs to. The server refuses its requests once another tab has signed in as somebody else. */
export function setPageMember(id: number | string | null): void {
  pageMember = id === null ? null : String(id);
}
/** Signing in and out, and asking who is signed in, are not done as anybody. */
const AS_NOBODY = /^\/auth\/(me|login|logout|register)\.php/;

/**
 * Universal fetch wrapper for AgriHub PHP endpoints
 * Sends credentials for cross-origin PHP sessions and optional idempotency keys for offline sync
 */
async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const base = getApiBaseUrl();
  if (!base) {
    throw new ApiError(
      'No server is set up. Everything is saved on this device.',
      { isNetworkError: true, isHttpError: false }
    );
  }

  const url = `${base}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((options.headers as Record<string, string>) || {})
  };

  if (/\.ngrok(-free)?\.(app|dev|io)\b/i.test(base) && !headers['ngrok-skip-browser-warning']) {
    headers['ngrok-skip-browser-warning'] = 'true';
  }

  if (pageMember && !AS_NOBODY.test(endpoint)) headers['X-Agrihub-Member'] = pageMember;

  if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
      credentials: 'include'
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new ApiError(`The server did not answer in time (${base}).`, {
        isNetworkError: true,
        isHttpError: false
      });
    }

    const isHttpsToLocalHttp =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base);

    const networkMessage = isHttpsToLocalHttp
      ? `This page is served over HTTPS, so the browser blocks ${base}. Use an HTTPS address for the server.`
      : `The server at ${base} cannot be reached.`;

    throw new ApiError(networkMessage, { isNetworkError: true, isHttpError: false });
  } finally {
    clearTimeout(timeoutId);
  }

  const text = await response.text();
  let json: ApiResponse<T>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError(`The server sent an answer this app cannot read (HTTP ${response.status}).`, {
      status: response.status,
      isHttpError: true,
      isNetworkError: false
    });
  }

  if (response.status === 503 || (json as any)?.code === 'BACKEND_OFFLINE') {
    throw new ApiError(json.message || 'Backend API or database is temporarily unavailable.', {
      status: response.status,
      isHttpError: true,
      isNetworkError: false,
      data: json
    });
  }

  if (!response.ok) {
    const wait = Number(response.headers.get('Retry-After'));
    const tooMany = response.status === 429 ? 'Too many attempts. Wait a little and try again.' : '';
    throw new ApiError(json.message || tooMany || `The server could not do that (HTTP ${response.status}).`, {
      status: response.status,
      retryAfter: Number.isFinite(wait) && wait > 0 ? wait : undefined,
      isHttpError: true,
      isNetworkError: false,
      data: json
    });
  }

  return json;
}

export const AgriHubApi = {
  // Health & Session Reachability Check
  async checkConnection(): Promise<{ connected: boolean; message: string; version?: string }> {
    if (!hasConfiguredBackend()) {
      return { connected: false, message: 'Saved on this device' };
    }
    try {
      await apiFetch<any>('/auth/me.php', { method: 'GET' });
      return { connected: true, message: 'Service online' };
    } catch (e: any) {
      if (e instanceof ApiError && e.isHttpError && e.status !== 503) {
        // HTTP 401 ("Not authenticated") confirms the backend API & DB are reachable
        return { connected: true, message: 'Service online' };
      }
      return { connected: false, message: e.message || 'Service unavailable' };
    }
  },

  // Auth Endpoints
  async getMe() {
    return apiFetch<any>('/auth/me.php', { method: 'GET' });
  },

  async login(email: string, password: string) {
    return apiFetch<any>('/auth/login.php', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },

  async register(data: {
    full_name: string;
    email: string;
    password: string;
    role: string;
    phone?: string;
    business_name?: string;
    tax_or_nid_no?: string;
    address?: string;
  }) {
    return apiFetch<any>('/auth/register.php', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async logout() {
    return apiFetch<any>('/auth/logout.php', { method: 'POST' });
  },

  async resetPassword(data: {
    email?: string;
    verification_ref?: string;
    current_password?: string;
    new_password: string;
  }) {
    return apiFetch<any>('/auth/reset_password.php', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  /** A member's own details. A new e-mail or NID number needs the current password. */
  async updateProfile(data: {
    full_name?: string;
    phone?: string;
    business_name?: string;
    address?: string;
    tax_or_nid_no?: string;
    email?: string;
    current_password?: string;
  }) {
    return apiFetch<any>('/auth/profile.php', { method: 'POST', body: JSON.stringify(data) });
  },

  // Products & Categories
  async getCategories() {
    return apiFetch<any[]>('/products/categories.php', { method: 'GET' });
  },

  async getProducts(params?: { category_id?: number; farmer_id?: number; status?: string; search?: string }) {
    const query = new URLSearchParams();
    if (params?.category_id) query.append('category_id', String(params.category_id));
    if (params?.farmer_id) query.append('farmer_id', String(params.farmer_id));
    if (params?.status) query.append('status', params.status);
    if (params?.search) query.append('search', params.search);

    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiFetch<any[]>(`/products/index.php${qs}`, { method: 'GET' });
  },

  /** A verified farmer lists a lot of their own. */
  async createProduct(data: AdminProductPayload, idempotencyKey?: string) {
    return apiFetch<any>('/products/create.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  /** A farmer changes a lot of their own. A field that is not sent keeps its value. */
  async updateProduct(data: Partial<AdminProductPayload> & { id: number }, idempotencyKey?: string) {
    return apiFetch<any>('/products/update.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  // Orders
  async getOrders() {
    return apiFetch<any[]>('/orders/index.php', { method: 'GET' });
  },

  async createOrder(data: {
    items: { product_id: number; quantity: number }[];
    /** Whose order it is, when an administrator records it. */
    buyer_id?: number;
    delivery_address: string;
    notes?: string;
    coupon_code?: string;
    delivery_zone?: 'dhaka' | 'regional';
    payment_method?: 'bkash_nagad' | 'bank_escrow' | 'cod';
    contact_name?: string;
    contact_phone?: string;
  }, idempotencyKey?: string) {
    return apiFetch<CreatedOrder>('/orders/create.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateOrderStatus(orderId: number, status: string, idempotencyKey?: string) {
    return apiFetch<any>('/orders/update_status.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ order_id: orderId, status })
    });
  },

  // Logistics
  async getShipments() {
    return apiFetch<any[]>('/logistics/index.php', { method: 'GET' });
  },

  async createShipment(data: {
    order_id: number;
    supplier_id?: number;
    origin_hub: string;
    destination_hub: string;
    vehicle_number?: string;
    driver_name?: string;
    driver_phone?: string;
    temperature_celsius?: number;
    target_temp_celsius?: number;
    /** "2026-12-24 18:30" */
    estimated_delivery?: string;
  }, idempotencyKey?: string) {
    return apiFetch<any>('/logistics/create.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateShipment(data: {
    shipment_id: number;
    status?: string;
    temperature_celsius?: number;
    checkpoint_location?: string;
    checkpoint_note?: string;
  }, idempotencyKey?: string) {
    return apiFetch<any>('/logistics/update.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  /** Rewrites or removes the newest stop of a trip. `recorded_at` says which one was meant. */
  async correctLastStop(data: { shipment_id: number; recorded_at: string; remove?: true; location?: string; note?: string; temperature_celsius?: number }, idempotencyKey?: string) {
    return apiFetch<{ shipment_id: number; temperature: number | null }>('/logistics/last_stop.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  /** Verified carriers a farmer or an administrator can book. */
  async getCarriers() {
    return apiFetch<{ id: number; full_name: string; business_name: string | null; phone: string | null }[]>('/logistics/carriers.php', { method: 'GET' });
  },

  async track(trackingCode: string) {
    return apiFetch<any>(`/logistics/track.php?code=${encodeURIComponent(trackingCode)}`, { method: 'GET' });
  },

  // Enquiries sent from the contact page (administrators only)
  async getInquiries(status?: 'new' | 'in_progress' | 'closed') {
    return apiFetch<any[]>(`/inquiries/index.php${status ? `?status=${status}` : ''}`, { method: 'GET' });
  },

  async updateInquiry(id: string | number, status: 'new' | 'in_progress' | 'closed') {
    return apiFetch<any>('/inquiries/update.php', { method: 'POST', body: JSON.stringify({ id, status }) });
  },

  // Admin
  async getAdminStats() {
    return apiFetch<AdminStatsData>('/admin/stats.php', { method: 'GET' });
  },

  async getAuditLogs(limit = 50) {
    return apiFetch<AuditLogRecord[]>(`/admin/audit_logs.php?limit=${limit}`, { method: 'GET' });
  },

  async getUsers(params?: { role?: string; search?: string }) {
    const query = new URLSearchParams();
    if (params?.role) query.append('role', params.role);
    if (params?.search) query.append('search', params.search);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiFetch<any[]>(`/admin/users.php${qs}`, { method: 'GET' });
  },

  async createUser(data: {
    full_name: string;
    email: string;
    password?: string;
    role: string;
    phone?: string;
    business_name?: string;
    tax_or_nid_no?: string;
    address?: string;
    is_verified?: boolean;
  }, idempotencyKey?: string) {
    // Without a password the server makes one and returns it once as `temporary_password`.
    return apiFetch<{ id: number; temporary_password?: string }>('/admin/users.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateUser(data: {
    id: number;
    full_name: string;
    role: string;
    phone?: string;
    business_name?: string;
    tax_or_nid_no?: string;
    address?: string;
    is_verified?: boolean;
    /** Sets a new password for the member. */
    password?: string;
  }, idempotencyKey?: string) {
    return apiFetch<any>('/admin/users.php', {
      method: 'PUT',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateUserVerification(userId: number, isVerified: boolean, idempotencyKey?: string) {
    return apiFetch<any>('/admin/users.php', {
      method: 'PATCH',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify({ user_id: userId, is_verified: isVerified })
    });
  },

  async deleteUser(id: number, idempotencyKey?: string) {
    return apiFetch<{ id: number }>(`/admin/users.php?id=${id}`, {
      method: 'DELETE',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined
    });
  },

  // Admin Categories CRUD
  async getAdminCategories(params?: { search?: string }) {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiFetch<AdminCategoryRecord[]>(`/admin/categories.php${qs}`, { method: 'GET' });
  },

  async createCategory(data: AdminCategoryPayload, idempotencyKey?: string) {
    return apiFetch<AdminCategoryRecord>('/admin/categories.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateCategory(data: AdminCategoryPayload & { id: number }, idempotencyKey?: string) {
    return apiFetch<AdminCategoryRecord>('/admin/categories.php', {
      method: 'PUT',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async deleteCategory(id: number, idempotencyKey?: string) {
    return apiFetch<{ id: number }>(`/admin/categories.php?id=${id}`, {
      method: 'DELETE',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined
    });
  },

  // Admin Products CRUD
  async getAdminProducts(params?: {
    search?: string;
    category_id?: number;
    farmer_id?: number;
    status?: string;
    is_organic?: boolean;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.category_id) query.append('category_id', String(params.category_id));
    if (params?.farmer_id) query.append('farmer_id', String(params.farmer_id));
    if (params?.status) query.append('status', params.status);
    if (params?.is_organic !== undefined) query.append('is_organic', params.is_organic ? '1' : '0');
    const qs = query.toString() ? `?${query.toString()}` : '';
    return apiFetch<any[]>(`/admin/products.php${qs}`, { method: 'GET' });
  },

  async createAdminProduct(data: AdminProductPayload, idempotencyKey?: string) {
    return apiFetch<any>('/admin/products.php', {
      method: 'POST',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async updateAdminProduct(data: AdminProductPayload & { id: number }, idempotencyKey?: string) {
    return apiFetch<any>('/admin/products.php', {
      method: 'PUT',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(data)
    });
  },

  async deleteAdminProduct(id: number, idempotencyKey?: string) {
    return apiFetch<{ id: number }>(`/admin/products.php?id=${id}`, {
      method: 'DELETE',
      headers: idempotencyKey ? { 'X-Idempotency-Key': idempotencyKey } : undefined
    });
  }
};
