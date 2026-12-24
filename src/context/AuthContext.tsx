import React, { createContext, useCallback, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import {
  AgriHubApi,
  ApiError,
  getApiBaseUrl,
  hasConfiguredBackend,
  isDemoModeEnabled,
  setApiBaseUrl
} from '../api';
import { INITIAL_USERS } from '../mockData';
import { ensureOfflineDbSeeded, offlineDb } from '../lib/offlineDb';
import {
  ACTIVE_SESSION_KEY,
  applySavedProfileToUser,
  clearAfterEndedTabSession,
  hashOldPasswords,
  hashPassword,
  moveAccountSnapshot,
  readLocalAccounts,
  readPersistedSession,
  saveAccountSnapshot,
  saveLocalAccount,
  verifyPassword,
  writePersistedSession,
  type LocalAccount
} from '../utils/accountVault';

export const MIN_PASSWORD = 8;

/** A sign-in problem the pages can explain in either language. */
export type AuthProblem =
  | 'email_taken'
  | 'removed'
  | 'wrong_password'
  | 'no_match'
  | 'weak_password'
  | 'unavailable';

export class AuthError extends Error {
  constructor(public code: AuthProblem, message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

const HQ: LocalAccount = {
  id: 1,
  role: 'admin',
  full_name: 'System Administrator',
  email: 'admin@agrihub.com',
  phone: '+880 1700-000001',
  business_name: 'AgriHub Central HQ',
  address: 'Dhaka Central Operations Centre',
  is_verified: true,
  secret: { salt: 'jmUMYWsFgwtsorVhGA2exg==', hash: 'QG1wgWZ1Gaa4m57nsO7hJEIJHKkKBfTlGswbYsGb0Xk=', iterations: 150000 },
  passwords: ['Password123!']
};

/** Sample accounts. Their password is public on purpose. */
const SAMPLE_ACCOUNTS: LocalAccount[] = [
  HQ,
  { ...HQ, email: 'admin@agrihub.local' },
  ...INITIAL_USERS.filter((u) => u.role !== 'admin').map((u) => ({
    id: u.id,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    business_name: u.business_name,
    address: u.address,
    tax_or_nid_no: u.tax_or_nid_no,
    is_verified: u.is_verified,
    passwords: ['Password123!']
  }))
];

const sameEmail = (a: unknown, b: unknown) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

function findAccount(email: string): LocalAccount | undefined {
  return readLocalAccounts().find((a) => sameEmail(a.email, email)) || SAMPLE_ACCOUNTS.find((a) => sameEmail(a.email, email));
}

async function passwordMatches(account: LocalAccount, password: string): Promise<boolean> {
  if (account.passwords?.includes(password)) return true;
  return account.secret ? verifyPassword(password, account.secret) : false;
}

const plainRef = (value: unknown) => String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();

function toSessionUser(account: LocalAccount) {
  const { secret: _s, passwords: _p, listed: _l, ...user } = account;
  return { ...user, is_demo: true };
}

/** The member list the admin console edits. A row changed there is newer than anything saved with the account. */
async function directoryRow(email: string) {
  try {
    await ensureOfflineDbSeeded();
    return await offlineDb.users.filter((u) => sameEmail(u.email, email)).first();
  } catch {
    return undefined;
  }
}

async function withDirectory<T extends Record<string, any>>(user: T): Promise<T> {
  const merged = applySavedProfileToUser(user) as T;
  const row = await directoryRow(user.email);
  if (!row || row.syncStatus === 'synced') return merged;
  return {
    ...merged,
    role: row.role,
    full_name: row.full_name,
    phone: row.phone,
    business_name: row.business_name,
    address: row.address,
    tax_or_nid_no: row.tax_or_nid_no,
    is_verified: row.is_verified
  };
}

/* Lots carry the grower's name, trips the carrier's, orders the buyer's e-mail. When a member
   changes one of those, their records follow, so they still find them in their workspace. */
async function carryRecords(before: any, after: any): Promise<void> {
  try {
    if (after.role === 'farmer') {
      const farmerName = after.business_name ? `${after.full_name} (${after.business_name})` : after.full_name;
      await offlineDb.products.where('farmer_id').equals(Number(after.id)).modify({ farmerName });
    }
    if (after.role === 'supplier') {
      await offlineDb.shipments.toCollection().modify((s) => {
        if (before.business_name && s.supplierName === before.business_name) s.supplierName = after.business_name;
        if (s.driverName === before.full_name) s.driverName = after.full_name;
      });
    }
    if (!sameEmail(before.email, after.email)) {
      await offlineDb.orders.toCollection().modify((o: any) => {
        if (sameEmail(o.buyerAccountEmail, before.email) || (!o.buyerAccountEmail && sameEmail(o.buyerEmail, before.email))) o.buyerAccountEmail = after.email;
      });
    }
  } catch {
    // The records cannot be opened; the profile itself is still saved.
  }
}

interface AuthContextType {
  currentUser: any | null;
  setCurrentUser: (user: any | null) => void;
  loadingUser: boolean;
  backendConnected: boolean | null;
  isDemoMode: boolean;
  backendMessage: string;
  apiUrl: string;
  setApiUrl: (url: string) => void;
  checkConnection: () => Promise<void>;
  /** The signed-in user, or null for a wrong e-mail or password. `remember: false` ends the session with the tab. */
  login: (email: string, password: string, options?: { remember?: boolean }) => Promise<any | null>;
  loginDemoRole: (role: 'admin' | 'farmer' | 'supplier' | 'buyer') => any;
  register: (data: any) => Promise<boolean>;
  resetPassword: (payload: {
    email?: string;
    verification_ref?: string;
    current_password?: string;
    new_password: string;
  }) => Promise<{ success: boolean; message: string; code?: AuthProblem }>;
  updateCurrentUserProfile: (updates: {
    full_name: string;
    phone?: string;
    business_name?: string;
    address?: string;
    email?: string;
    tax_or_nid_no?: string;
  }) => Promise<any>;
  logout: () => Promise<void>;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<any | null>(() => {
    clearAfterEndedTabSession();
    return readPersistedSession();
  });
  const [loadingUser, setLoadingUser] = useState<boolean>(() => hasConfiguredBackend());
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => !hasConfiguredBackend() && isDemoModeEnabled());
  const [backendMessage, setBackendMessage] = useState<string>('Checking session...');
  const [apiUrl, setApiUrlState] = useState<string>(getApiBaseUrl());

  const sessionVersionRef = useRef<number>(0);

  const checkConnection = useCallback(async () => {
    const startVersion = sessionVersionRef.current;
    const isInitialLoad = currentUser === null && backendConnected === null;
    if (isInitialLoad && hasConfiguredBackend()) {
      setLoadingUser(true);
    }
    for (const old of ['agrihub_user', 'agrihub_demo_session']) localStorage.removeItem(old);

    if (!hasConfiguredBackend()) {
      setBackendConnected(false);
      const savedSession = readPersistedSession();
      if (isDemoModeEnabled()) {
        setIsDemoMode(true);
        setBackendMessage('Local mode active');
        if (sessionVersionRef.current === startVersion) {
          const restored = savedSession ? await withDirectory(savedSession) : null;
          if (sessionVersionRef.current !== startVersion) return;
          setCurrentUser(restored);
          if (restored) writePersistedSession(restored);
        }
      } else {
        setIsDemoMode(false);
        setBackendMessage('Backend API URL is not configured.');
        if (sessionVersionRef.current === startVersion) {
          setCurrentUser(savedSession);
        }
      }
      setLoadingUser(false);
      return;
    }

    try {
      const meRes = await AgriHubApi.getMe();
      if (sessionVersionRef.current !== startVersion) return;
      setBackendConnected(true);
      setIsDemoMode(false);
      setBackendMessage('Service online');
      if (meRes.success && meRes.data) {
        const merged = applySavedProfileToUser(meRes.data);
        writePersistedSession(merged);
        setCurrentUser(merged);
      } else {
        writePersistedSession(null);
        setCurrentUser(null);
      }
    } catch (err: any) {
      if (sessionVersionRef.current !== startVersion) return;
      if (err instanceof ApiError && err.isHttpError && err.status !== 503) {
        setBackendConnected(true);
        const activeLocalSession = isDemoModeEnabled() ? readPersistedSession() : null;
        // The server says nobody is signed in: only a session made on this device may stay.
        if (activeLocalSession?.is_demo) {
          setIsDemoMode(true);
          setBackendMessage('Service online (sign in required to sync)');
          const restored = applySavedProfileToUser(activeLocalSession);
          setCurrentUser(restored);
        } else {
          setIsDemoMode(false);
          setBackendMessage('Service online');
          writePersistedSession(null);
          setCurrentUser(null);
        }
      } else {
        setBackendConnected(false);
        const fallbackSession = readPersistedSession();
        if (isDemoModeEnabled()) {
          setIsDemoMode(true);
          setBackendMessage(err?.message || 'Local mode active');
          setCurrentUser(applySavedProfileToUser(fallbackSession));
        } else {
          setIsDemoMode(false);
          setBackendMessage(err?.message || 'Service unavailable');
          setCurrentUser(fallbackSession);
        }
      }
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  useEffect(() => {
    void hashOldPasswords().catch(() => undefined);
  }, []);

  // Signing in or out in another tab applies here too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== ACTIVE_SESSION_KEY && e.key !== null) return;
      sessionVersionRef.current += 1;
      setCurrentUser(readPersistedSession());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const startSession = useCallback((user: any, remember?: boolean) => {
    sessionVersionRef.current += 1;
    try {
      sessionStorage.removeItem('agrihub_admin_signed_out');
    } catch {
      // Ignore storage errors
    }
    writePersistedSession(user, remember);
    setCurrentUser(user);
    setLoadingUser(false);
    return user;
  }, []);

  const authenticateLocal = useCallback(async (email: string, password: string, remember: boolean): Promise<any | null> => {
    const account = findAccount(email);
    if (!account || !(await passwordMatches(account, password))) return null;
    const row = await directoryRow(account.email);
    if (account.listed && !row) throw new AuthError('removed', 'This account has been removed by an administrator.');
    if (readLocalAccounts().some((a) => a.passwords && sameEmail(a.email, account.email))) {
      const { passwords: _old, ...rest } = account;
      saveLocalAccount({ ...rest, secret: await hashPassword(password) });
    }
    setIsDemoMode(true);
    return startSession(await withDirectory(toSessionUser(account)), remember);
  }, [startSession]);

  const loginDemoRole = useCallback((role: 'admin' | 'farmer' | 'supplier' | 'buyer') => {
    const match = SAMPLE_ACCOUNTS.find((acc) => acc.role === role) || SAMPLE_ACCOUNTS[0];
    setIsDemoMode(true);
    return startSession(applySavedProfileToUser(toSessionUser(match)), true);
  }, [startSession]);

  const login = useCallback(async (email: string, password: string, { remember = true }: { remember?: boolean } = {}): Promise<any | null> => {
    // A failed attempt leaves whoever is signed in as they were.
    if (!hasConfiguredBackend()) {
      if (!isDemoModeEnabled()) throw new AuthError('unavailable', 'Sign-in is not available right now.');
      const user = await authenticateLocal(email, password, remember);
      if (user) {
        setBackendConnected(false);
        setBackendMessage('Local mode active');
      }
      return user;
    }
    try {
      const res = await AgriHubApi.login(email, password);
      setBackendConnected(true);
      setBackendMessage('Service online');
      if (!res.success || !res.data) return null;
      setIsDemoMode(false);
      return startSession(applySavedProfileToUser(res.data), remember);
    } catch (err: any) {
      const rejected = err instanceof ApiError && err.isHttpError && [401, 403, 422, 429].includes(err.status ?? 0);
      if (rejected) {
        setBackendConnected(true);
        setBackendMessage('Service online');
        // The server may only know admin@agrihub.local; the sample admin still opens the console on this device.
        if (err.status !== 429 && isDemoModeEnabled() && sameEmail(email, 'admin@agrihub.com')) {
          const localAdmin = await authenticateLocal(email, password, remember);
          if (localAdmin) return localAdmin;
        }
        if (err.status === 401) return null;
        throw err;
      }
      // The server cannot be reached: accounts on this device still work.
      setBackendConnected(false);
      if (!isDemoModeEnabled()) {
        setBackendMessage(err?.message || 'Service unavailable');
        throw new AuthError('unavailable', err?.message || 'Service unavailable');
      }
      setBackendMessage('Local mode active');
      return authenticateLocal(email, password, remember);
    }
  }, [authenticateLocal, startSession]);

  const register = useCallback(async (data: any): Promise<boolean> => {
    const email = String(data.email || '').trim().toLowerCase();
    if (String(data.password || '').length < MIN_PASSWORD) {
      throw new AuthError('weak_password', `Use at least ${MIN_PASSWORD} characters.`);
    }
    if (hasConfiguredBackend()) {
      try {
        const res = await AgriHubApi.register({ ...data, email });
        if (!res.success) return false;
        const signedIn = await AgriHubApi.login(email, data.password);
        if (!signedIn.success || !signedIn.data) return false;
        setBackendConnected(true);
        setIsDemoMode(false);
        setBackendMessage('Service online');
        startSession(signedIn.data, true);
        return true;
      } catch (err: any) {
        if (err instanceof ApiError && err.status === 409) throw new AuthError('email_taken', err.message);
        if (err instanceof ApiError && err.isHttpError && err.status !== 503) throw err;
        if (!isDemoModeEnabled()) throw new AuthError('unavailable', err?.message || 'Service unavailable');
        // Offline: the account is made on this device.
      }
    }
    if (!isDemoModeEnabled()) return false;

    if (findAccount(email) || (await directoryRow(email))) {
      throw new AuthError('email_taken', 'An account with this email already exists.');
    }
    const account: LocalAccount = {
      id: Date.now(),
      role: ['farmer', 'supplier'].includes(data.role) ? data.role : 'buyer',
      full_name: String(data.full_name || '').trim(),
      email,
      phone: String(data.phone || '').trim(),
      business_name: String(data.business_name || '').trim(),
      address: String(data.address || '').trim(),
      tax_or_nid_no: String(data.tax_or_nid_no || '').trim(),
      is_verified: false, // checked in the admin console
      secret: await hashPassword(data.password),
      listed: true
    };
    await ensureOfflineDbSeeded();
    const now = new Date().toISOString();
    await offlineDb.users.put({
      id: account.id,
      role: account.role,
      full_name: account.full_name,
      email: account.email,
      phone: account.phone,
      business_name: account.business_name,
      tax_or_nid_no: account.tax_or_nid_no || '',
      address: account.address,
      is_verified: account.is_verified,
      created_at: now.replace('T', ' ').slice(0, 19),
      syncStatus: 'pending',
      localUpdatedAt: now
    });
    saveLocalAccount(account);
    setIsDemoMode(true);
    startSession(toSessionUser(account), true);
    return true;
  }, [startSession]);

  const resetPassword = useCallback<AuthContextType['resetPassword']>(
    async (payload) => {
      if (payload.new_password.length < MIN_PASSWORD) {
        return { success: false, code: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters.` };
      }
      // A session made on this device has its password here, whatever the server knows.
      const localSession = Boolean(currentUser?.is_demo);
      if (hasConfiguredBackend() && !localSession) {
        try {
          const res = await AgriHubApi.resetPassword(payload);
          return { success: res.success, message: res.message || '' };
        } catch (err: any) {
          if (err instanceof ApiError && err.isHttpError && err.status !== 503 && err.status !== 404) throw err;
          if (!isDemoModeEnabled()) throw err;
        }
      }
      if (!isDemoModeEnabled()) {
        return { success: false, code: 'unavailable', message: 'Password reset is not available right now.' };
      }

      const done = { success: true, message: 'Password changed.' };
      if (currentUser && payload.current_password !== undefined) {
        const account = findAccount(currentUser.email);
        if (!account || !(await passwordMatches(account, payload.current_password))) {
          return { success: false, code: 'wrong_password', message: 'Current password is incorrect.' };
        }
        const { passwords: _old, ...rest } = account;
        saveLocalAccount({ ...rest, secret: await hashPassword(payload.new_password) });
        return done;
      }

      // One answer for every failure, so the form does not reveal who has an account.
      const noMatch = { success: false, code: 'no_match' as const, message: 'Those details do not match an account.' };
      const ref = plainRef(payload.verification_ref);
      const row = await directoryRow(payload.email || '');
      const account = findAccount(payload.email || '');
      const known = [row?.tax_or_nid_no, account?.tax_or_nid_no].map(plainRef).filter((r) => r.length >= 4 && r !== 'pendingreview');
      if ((!account && !row) || (account?.listed && !row) || !known.includes(ref)) return noMatch;
      const base: LocalAccount = account || {
        id: Number(row!.id),
        role: row!.role,
        full_name: row!.full_name,
        email: row!.email.trim().toLowerCase(),
        phone: row!.phone,
        business_name: row!.business_name,
        address: row!.address,
        tax_or_nid_no: row!.tax_or_nid_no,
        is_verified: row!.is_verified,
        listed: true
      };
      if (base.role === 'admin') return noMatch;
      const { passwords: _old, ...rest } = base;
      saveLocalAccount({ ...rest, secret: await hashPassword(payload.new_password) });
      return done;
    },
    [currentUser]
  );

  const updateCurrentUserProfile = useCallback<AuthContextType['updateCurrentUserProfile']>(
    async (updates) => {
      if (!currentUser) throw new Error('Sign in first.');
      const nextUser = {
        ...currentUser,
        full_name: updates.full_name.trim(),
        phone: updates.phone?.trim() ?? currentUser.phone ?? '',
        business_name: updates.business_name?.trim() ?? currentUser.business_name ?? '',
        address: updates.address?.trim() ?? currentUser.address ?? '',
        email: updates.email?.trim().toLowerCase() || currentUser.email,
        tax_or_nid_no: updates.tax_or_nid_no?.trim() ?? currentUser.tax_or_nid_no
      };
      const emailChanged = !sameEmail(nextUser.email, currentUser.email);
      const local = currentUser.is_demo || !hasConfiguredBackend();

      if (emailChanged && local) {
        if (findAccount(nextUser.email) || (await directoryRow(nextUser.email))) {
          throw new AuthError('email_taken', 'An account with this email already exists.');
        }
        const account = findAccount(currentUser.email);
        if (account) saveLocalAccount({ ...account, email: nextUser.email }, currentUser.email);
        moveAccountSnapshot(currentUser.email, nextUser.email);
      }

      const row = await directoryRow(currentUser.email);
      if (row) {
        await offlineDb.users.update(row.id, {
          full_name: nextUser.full_name,
          phone: nextUser.phone,
          business_name: nextUser.business_name,
          address: nextUser.address,
          email: nextUser.email,
          ...(nextUser.tax_or_nid_no ? { tax_or_nid_no: nextUser.tax_or_nid_no } : {}),
          syncStatus: 'pending',
          localUpdatedAt: new Date().toISOString()
        });
      }

      await carryRecords(currentUser, nextUser);
      setCurrentUser(nextUser);
      writePersistedSession(nextUser);
      saveAccountSnapshot(nextUser, {
        profile: {
          full_name: nextUser.full_name,
          phone: nextUser.phone,
          business_name: nextUser.business_name,
          address: nextUser.address,
          email: nextUser.email
        }
      });

      if (!local && backendConnected && nextUser.id) {
        try {
          await AgriHubApi.updateUser({
            id: Number(nextUser.id),
            full_name: nextUser.full_name,
            role: nextUser.role,
            phone: nextUser.phone,
            business_name: nextUser.business_name,
            address: nextUser.address,
            is_verified: Boolean(nextUser.is_verified)
          });
        } catch {
          // Saved here; the server copy follows when it can.
        }
      }
      return nextUser;
    },
    [backendConnected, currentUser]
  );

  const logout = useCallback(async () => {
    try {
      if (hasConfiguredBackend() && backendConnected) {
        await AgriHubApi.logout();
      }
    } catch {
      // Clear local auth state even if backend call fails
    } finally {
      sessionVersionRef.current += 1;
      setCurrentUser(null);
      writePersistedSession(null);
      try {
        localStorage.removeItem('agrihub_user');
        localStorage.removeItem('agrihub_cart_v1');
        localStorage.removeItem('agrihub_orders_v1');
      } catch {
        // Ignore storage errors
      }
    }
  }, [backendConnected]);

  const setApiUrl = useCallback(
    (url: string) => {
      setApiBaseUrl(url);
      setApiUrlState(getApiBaseUrl());
      checkConnection();
    },
    [checkConnection]
  );

  const isAdmin = currentUser?.role === 'admin';

  const authValue = useMemo<AuthContextType>(
    () => ({
      currentUser,
      setCurrentUser,
      loadingUser,
      backendConnected,
      isDemoMode,
      backendMessage,
      apiUrl,
      setApiUrl,
      checkConnection,
      login,
      loginDemoRole,
      register,
      resetPassword,
      updateCurrentUserProfile,
      logout,
      isAdmin
    }),
    [
      currentUser,
      loadingUser,
      backendConnected,
      isDemoMode,
      backendMessage,
      apiUrl,
      setApiUrl,
      checkConnection,
      login,
      loginDemoRole,
      register,
      resetPassword,
      updateCurrentUserProfile,
      logout,
      isAdmin
    ]
  );

  return (
    <AuthContext.Provider value={authValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
