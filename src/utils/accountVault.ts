import type { OrderItem } from '../mockData';
import type { CheckoutCartItem } from './pricing';

const ACTIVE_SESSION_KEY = 'agrihub_active_session_v1';
const ACCOUNT_VAULT_KEY = 'agrihub_account_vault_v1';

export interface SavedUserProfile {
  full_name: string;
  phone?: string;
  business_name?: string;
  address?: string;
  email?: string;
}

export interface SavedCheckoutInfo {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
}

export interface AccountSnapshot {
  profile?: SavedUserProfile;
  cartItems?: CheckoutCartItem[];
  orders?: OrderItem[];
  checkoutInfo?: SavedCheckoutInfo;
  updatedAt: string;
}

export function getAccountVaultKey(user: { email?: string; id?: number | string } | null | undefined): string | null {
  if (!user) return null;
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (email) return email;
  if (user.id !== undefined && user.id !== null) return `id:${String(user.id)}`;
  return null;
}

/* Every account has a cart of its own, and so has a visitor. Tabs of the same person share it. */
export const VISITOR_CART = 'agrihub_cart_v1';
export const cartKey = (account: string | null) => (account ? `${VISITOR_CART}:${account}` : VISITOR_CART);

/* "Keep me signed in" on: the session lives in localStorage and survives closing the browser.
   Off: it lives in sessionStorage, so it ends with the tab. */

function readFrom(storage: Storage): any | null {
  try {
    const raw = storage.getItem(ACTIVE_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function readPersistedSession(): any | null {
  try {
    return readFrom(sessionStorage) || readFrom(localStorage);
  } catch {
    return null;
  }
}

/** Removes saved values; a browser that blocks storage has none to remove. */
export function forget(...keys: string[]): void {
  try {
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Nothing is kept here
  }
}

/** Without `remember` the session stays in whichever place it already is. */
export function writePersistedSession(user: any | null, remember?: boolean): void {
  try {
    if (!user) {
      sessionStorage.removeItem(ACTIVE_SESSION_KEY);
      localStorage.removeItem(ACTIVE_SESSION_KEY);
      return;
    }
    const keep = remember ?? sessionStorage.getItem(ACTIVE_SESSION_KEY) === null;
    if (keep) {
      sessionStorage.removeItem(ACTIVE_SESSION_KEY);
    } else {
      localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
    (keep ? localStorage : sessionStorage).setItem(ACTIVE_SESSION_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage issues
  }
}

/** Ends the session of this tab and leaves the other tabs as they are. */
export function endTabSession(): void {
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Ignore storage issues
  }
}

export { ACTIVE_SESSION_KEY };

/** Salted PBKDF2 hash of a password. Plain passwords are never stored. */
export interface PasswordSecret {
  salt: string;
  hash: string;
  iterations: number;
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Passwords need a secure (https) page.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return toBase64(new Uint8Array(bits));
}

export async function hashPassword(password: string): Promise<PasswordSecret> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = 150000;
  return { salt: toBase64(salt), hash: await derive(password, salt, iterations), iterations };
}

export async function verifyPassword(password: string, secret: PasswordSecret): Promise<boolean> {
  const got = await derive(password, fromBase64(secret.salt), secret.iterations);
  let diff = got.length ^ secret.hash.length;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ secret.hash.charCodeAt(i);
  return diff === 0;
}

function readAllVaults(): Record<string, AccountSnapshot> {
  try {
    const raw = localStorage.getItem(ACCOUNT_VAULT_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadAccountSnapshot(user: { email?: string; id?: number | string } | null | undefined): AccountSnapshot | null {
  const key = getAccountVaultKey(user);
  if (!key) return null;
  const vaults = readAllVaults();
  return vaults[key] || null;
}

export function saveAccountSnapshot(
  user: { email?: string; id?: number | string } | null | undefined,
  partial: Partial<Omit<AccountSnapshot, 'updatedAt'>>
): void {
  const key = getAccountVaultKey(user);
  if (!key) return;
  try {
    const vaults = readAllVaults();
    const existing = vaults[key] || { updatedAt: new Date().toISOString() };
    vaults[key] = {
      ...existing,
      ...partial,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(ACCOUNT_VAULT_KEY, JSON.stringify(vaults));
  } catch {
    // Ignore storage quota issues
  }
}

/** Keeps a person's saved cart, orders and details when their e-mail address changes. */
export function moveAccountSnapshot(fromEmail: string, toEmail: string): void {
  const from = fromEmail.trim().toLowerCase();
  const to = toEmail.trim().toLowerCase();
  if (!from || !to || from === to) return;
  try {
    const vaults = readAllVaults();
    if (!vaults[from]) return;
    vaults[to] = vaults[from];
    delete vaults[from];
    localStorage.removeItem(cartKey(from));
    localStorage.setItem(ACCOUNT_VAULT_KEY, JSON.stringify(vaults));
  } catch {
    // Ignore storage issues
  }
}

export function applySavedProfileToUser<T extends Record<string, any>>(user: T | null): T | null {
  if (!user) return null;
  const snapshot = loadAccountSnapshot(user);
  if (!snapshot?.profile) return user;
  return {
    ...user,
    full_name: snapshot.profile.full_name || user.full_name,
    phone: snapshot.profile.phone ?? user.phone,
    business_name: snapshot.profile.business_name ?? user.business_name,
    address: snapshot.profile.address ?? user.address
  };
}

/* ---------------- Sign-in records kept on this device ---------------- */

const ACCOUNTS_KEY = 'agrihub_demo_users';

export interface LocalAccount {
  id: number;
  role: 'admin' | 'farmer' | 'supplier' | 'buyer';
  full_name: string;
  email: string;
  phone: string;
  business_name: string;
  address: string;
  tax_or_nid_no?: string;
  is_verified: boolean;
  secret?: PasswordSecret;
  /** Written by earlier versions; replaced with `secret` the first time it is seen. */
  passwords?: string[];
  /** The member also exists in the admin console's list, so removing them there ends their sign-in. */
  listed?: boolean;
}

export function readLocalAccounts(): LocalAccount[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((a) => a && typeof a.email === 'string') : [];
  } catch {
    return [];
  }
}

/** Adds or replaces the sign-in record. `previousEmail` is for a changed address. Throws when it cannot be stored. */
export function saveLocalAccount(account: LocalAccount, previousEmail = account.email): void {
  const drop = new Set([account.email.toLowerCase(), previousEmail.toLowerCase()]);
  const rest = readLocalAccounts().filter((a) => !drop.has(a.email.toLowerCase()));
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...rest, account]));
}

/** Gives a member added in the admin console a working sign-in on this device. */
export async function createLocalLogin(
  user: Omit<LocalAccount, 'secret' | 'passwords' | 'listed'>,
  password: string
): Promise<void> {
  saveLocalAccount({ ...user, email: user.email.trim().toLowerCase(), listed: true, secret: await hashPassword(password) });
}

/** Replaces any plain passwords left by earlier versions with salted hashes. */
export async function hashOldPasswords(): Promise<void> {
  for (const account of readLocalAccounts()) {
    if (!account.passwords) continue;
    const { passwords, ...rest } = account;
    if (!rest.secret && passwords[0]) rest.secret = await hashPassword(passwords[0]);
    saveLocalAccount(rest);
  }
}
