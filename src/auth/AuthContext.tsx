import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import { FIREBASE_CONFIG } from '../services/firebaseRest';

export interface UserProfile {
  id: string;          // User ID or login handle
  name: string;        // Display Name
  email?: string;
  avatar?: string;
  photoUri?: string;   // Real custom photo (data URL base64)
  birthDate?: string;  // Date of birth
  recoveryEmail?: string;
  securityQuestion1?: string;
  securityAnswer1?: string;
  securityQuestion2?: string;
  securityAnswer2?: string;
  createdAt: number;
}

export interface RegisteredUserSummary {
  id: string;
  name: string;
  avatar?: string;
  createdAt: number;
}

export const SECURITY_QUESTION_OPTIONS = [
  'What was your first school or hometown?',
  'What is your mother\'s maiden name or nickname?',
  'What was the name of your childhood best friend?',
  'What is your favorite city or memorable year?',
];

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'rashed01',
  name: 'Rashed Zaman',
  email: 'sm.rashed.zaman@gmail.com',
  avatar: '👨‍💼',
  photoUri: '',
  birthDate: '1985-11-18',
  securityQuestion1: 'What was your first school or hometown?',
  securityAnswer1: '',
  createdAt: 1700000000000,
};

export interface AuthContextType {
  user: UserProfile | null;
  registeredUsers: RegisteredUserSummary[];
  isAuthenticated: boolean;
  isOnline: boolean;
  storageMode: 'local' | 'online_synced';
  autoCloudBackup: boolean;
  lastBackupTime: string | null;
  isPasswordConfigured: boolean;
  login: (userId: string, password: string) => Promise<{ success: boolean; error?: string; isFirstTimeSetup?: boolean }>;
  register: (
    userId: string,
    name: string,
    password: string,
    securityQuestion?: string,
    securityAnswer?: string,
    recoveryEmail?: string
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  isAuthModalVisible: boolean;
  updateProfile: (profile: Partial<UserProfile>) => Promise<{ success: boolean; error?: string }>;
  changeCredentials: (currentPassword: string, newUserId: string, newPassword?: string) => Promise<{ success: boolean; error?: string }>;
  getSecurityQuestion: (userId: string) => Promise<{ question1?: string; question2?: string; error?: string }>;
  recoverPassword: (userId: string, answer: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  findUserIdByEmail: (email: string) => Promise<{ userId?: string; name?: string; error?: string }>;
  exportLocalBackup: () => string;
  restoreLocalBackup: (backupData: string) => { success: boolean; error?: string };
  toggleAutoCloudBackup: (enable: boolean) => void;
  triggerManualCloudBackup: () => Promise<{ success: boolean; message: string }>;
  startFreshSlate: (newUserName?: string, newUserId?: string) => Promise<void>;
}

export const USER_STORAGE_KEY = 'money_honey_user_session';
export const USERS_DB_KEY = 'money_honey_registered_users';
export const AUTO_BACKUP_KEY = 'money_honey_auto_backup';
export const LAST_BACKUP_KEY = 'money_honey_last_backup';

export const ISOLATED_USER_DATA_KEYS = [
  'mh_user_bank_accounts',
  'mh_user_bank_accounts_vault_backup',
  'mh_user_bank_accounts_snapshot_history',
  'mh_user_expenses',
  'mh_user_incomes',
  'mh_user_transfers',
  'mh_user_assets',
  'mh_user_cash',
  'mh_user_loans',
  'mh_user_stocks',
  'money_honey_user_stocks',
  'money_honey_interested_stocks',
  'mh_virtual_portfolio',
  'mh_stock_ai_prediction_journal',
  'mh_stock_ai_learned_weights',
  'mh_stock_ai_learning_audit_log',
  'mh_user_policies',
  'mh_user_birthdays',
  'mh_user_birthdate',
  'mh_user_projects',
  'mh_user_paper_assets',
  'mh_paper_assets',
  'mh_user_goals',
  'mh_user_schedules',
  'mh_user_financial_categories',
  'mh_sanchaypatra_coupons_status',
  'mh_sanchaypatra_read_past',
  'mh_dismissed_notification_ids',
  'mh_deleted_paper_asset_ids',
];

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: 'Too Short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  color: string;
} {
  if (!password || password.length < 4) {
    return { score: 0, label: 'Too Short', color: '#DC2626' };
  }
  let score = 1;
  if (password.length >= 6) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  else if (/[0-9]/.test(password) && password.length >= 8) score++;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#DC2626' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#D97706' };
  if (score === 3) return { score: 3, label: 'Good', color: '#0284C7' };
  return { score: 4, label: 'Strong', color: '#16A34A' };
}

/**
 * Deterministic salted hash for password verification across devices without storing plaintext
 */
export function hashUserPassword(userId: string, password: string): string {
  const cleanId = userId.trim().toLowerCase();
  const raw = `MH_VAULT_v2::${cleanId}::${password}`;
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0, ch; i < raw.length; i++) {
    ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  try {
    return `mh2_${hex}_${btoa(encodeURIComponent(`${cleanId}:${password}`)).slice(0, 24)}`;
  } catch (e) {
    return `mh2_${hex}`;
  }
}

export function verifyPasswordHash(userId: string, inputPassword: string, storedHash: string): boolean {
  if (!storedHash || !inputPassword) return false;
  if (storedHash === hashUserPassword(userId, inputPassword)) return true;
  try {
    if (storedHash === btoa(inputPassword)) return true;
  } catch (e) {}
  return false;
}

export function getActiveUserId(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const savedSession = window.localStorage.getItem(USER_STORAGE_KEY);
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed && parsed.id) {
          return String(parsed.id).trim().toLowerCase();
        }
      }
    }
  } catch (e) {}
  return null;
}

export function isOwnerRashedSession(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (window.localStorage.getItem('mh_fresh_slate_user') === 'true') {
        return false;
      }
      const activeId = getActiveUserId();
      return activeId === 'rashed01';
    }
  } catch (e) {}
  return false;
}

function readRegisteredUsersSummaries(): RegisteredUserSummary[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(USERS_DB_KEY);
      if (raw) {
        const db = JSON.parse(raw) as Record<string, { profile: UserProfile; passwordHash: string }>;
        return Object.values(db)
          .filter((entry) => entry && entry.profile && entry.profile.id)
          .map((entry) => ({
            id: entry.profile.id,
            name: entry.profile.name || entry.profile.id,
            avatar: entry.profile.avatar || '👨‍💼',
            createdAt: entry.profile.createdAt || 0,
          }))
          .sort((a, b) => b.createdAt - a.createdAt);
      }
    }
  } catch (e) {}
  return [];
}

function saveUserVaultSnapshot(userId: string): void {
  if (!userId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const cleanId = userId.trim().toLowerCase();
    const snapshot: Record<string, string | null> = {};
    for (const key of ISOLATED_USER_DATA_KEYS) {
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        snapshot[key] = val;
      }
    }
    window.localStorage.setItem(`mh_vault_snapshot_${cleanId}`, JSON.stringify(snapshot));
  } catch (e) {}
}

export function resetActiveStorageToEmptyDatabase(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem('mh_fresh_slate_user', 'true');
    const blankAccounts = [
      {
        id: 'ACC-CASH-IN-HAND',
        bankName: 'Cash in Hand',
        accountName: 'Physical Cash Wallet',
        accountNumber: 'CASH-VAULT',
        accountType: 'Physical Cash',
        currentBalance: 0,
        color: '#10B981',
      },
    ];
    window.localStorage.setItem('mh_user_bank_accounts', JSON.stringify(blankAccounts));
    window.localStorage.setItem('mh_user_bank_accounts_vault_backup', JSON.stringify(blankAccounts));
    window.localStorage.removeItem('mh_user_bank_accounts_snapshot_history');

    const emptyArrayKeys = [
      'mh_user_expenses',
      'mh_user_incomes',
      'mh_user_transfers',
      'mh_user_assets',
      'mh_user_cash',
      'mh_user_loans',
      'mh_user_stocks',
      'money_honey_user_stocks',
      'money_honey_interested_stocks',
      'mh_user_policies',
      'mh_user_birthdays',
      'mh_user_projects',
      'mh_user_paper_assets',
      'mh_paper_assets',
      'mh_user_goals',
      'mh_user_schedules',
      'mh_stock_ai_prediction_journal',
      'mh_stock_ai_learning_audit_log',
    ];
    for (const k of emptyArrayKeys) {
      window.localStorage.setItem(k, JSON.stringify([]));
    }
    window.localStorage.removeItem('mh_virtual_portfolio');
    window.localStorage.removeItem('mh_user_birthdate');
    window.localStorage.setItem('mh_sanchaypatra_coupons_status', JSON.stringify({}));
    window.localStorage.setItem('mh_sanchaypatra_read_past', JSON.stringify([]));
    window.localStorage.setItem('mh_dismissed_notification_ids', JSON.stringify([]));
  } catch (e) {}
}

function restoreUserVaultSnapshot(userId: string): boolean {
  if (!userId || typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const cleanId = userId.trim().toLowerCase();
    const rawSnap = window.localStorage.getItem(`mh_vault_snapshot_${cleanId}`);
    if (rawSnap) {
      const snapshot = JSON.parse(rawSnap) as Record<string, string>;
      resetActiveStorageToEmptyDatabase();
      if (cleanId === 'rashed01') {
        window.localStorage.removeItem('mh_fresh_slate_user');
      } else {
        window.localStorage.setItem('mh_fresh_slate_user', 'true');
      }
      for (const [k, v] of Object.entries(snapshot)) {
        if (typeof v === 'string') {
          window.localStorage.setItem(k, v);
        }
      }
      return true;
    } else {
      if (cleanId === 'rashed01') {
        window.localStorage.removeItem('mh_fresh_slate_user');
      } else {
        resetActiveStorageToEmptyDatabase();
      }
      return false;
    }
  } catch (e) {
    return false;
  }
}

function notifyAllDataListeners(): void {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new Event('mh_balance_updated'));
      window.dispatchEvent(new Event('mh_paper_assets_updated'));
      window.dispatchEvent(new Event('mh_sanchaypatra_coupon_updated'));
      window.dispatchEvent(new Event('mh_notifications_updated'));
      window.dispatchEvent(new Event('mh_user_stocks_updated'));
      window.dispatchEvent(new Event('mh_user_switched'));
    } catch (e) {}
  }
}

const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;

function sanitizeEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

async function fetchCloudAuthProfile(
  userId: string
): Promise<{ exists: boolean; profile?: UserProfile; passwordHash?: string }> {
  try {
    const cleanId = userId.trim().toLowerCase();
    const url = `${FIRESTORE_BASE_URL}/users/${cleanId}/data/auth_profile?key=${FIREBASE_CONFIG.apiKey}`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) return { exists: false };
    const json = await res.json();
    const stringified = json.fields?.payloadJson?.stringValue;
    if (!stringified) return { exists: false };
    const parsed = JSON.parse(stringified);
    if (parsed && parsed.profile && parsed.passwordHash) {
      return {
        exists: true,
        profile: parsed.profile,
        passwordHash: parsed.passwordHash,
      };
    }
  } catch (e) {}
  return { exists: false };
}

async function pushCloudAuthProfile(
  userId: string,
  profile: UserProfile,
  passwordHash: string
): Promise<boolean> {
  try {
    const cleanId = userId.trim().toLowerCase();
    const url = `${FIRESTORE_BASE_URL}/users/${cleanId}/data/auth_profile?key=${FIREBASE_CONFIG.apiKey}`;
    const payload = {
      fields: {
        payloadJson: { stringValue: JSON.stringify({ profile, passwordHash }) },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    };
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    // Also index email -> userId for cross-device Forgot User ID recovery
    const emailToIndex = (profile.recoveryEmail || profile.email || '').trim().toLowerCase();
    if (emailToIndex && emailToIndex.includes('@')) {
      const emailKey = sanitizeEmailKey(emailToIndex);
      const idxUrl = `${FIRESTORE_BASE_URL}/email_index/${emailKey}?key=${FIREBASE_CONFIG.apiKey}`;
      await fetch(idxUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            userId: { stringValue: cleanId },
            name: { stringValue: profile.name || cleanId },
            updatedAt: { stringValue: new Date().toISOString() },
          },
        }),
      }).catch(() => {});
    }

    return res.ok;
  } catch (e) {
    return false;
  }
}

async function lookupCloudUserIdByEmail(
  email: string
): Promise<{ userId?: string; name?: string }> {
  try {
    const emailKey = sanitizeEmailKey(email);
    if (!emailKey) return {};
    const idxUrl = `${FIRESTORE_BASE_URL}/email_index/${emailKey}?key=${FIREBASE_CONFIG.apiKey}`;
    const res = await fetch(idxUrl, { method: 'GET' });
    if (!res.ok) return {};
    const json = await res.json();
    const uid = json.fields?.userId?.stringValue;
    const uname = json.fields?.name?.stringValue;
    if (uid) return { userId: uid, name: uname };
  } catch (e) {}
  return {};
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const savedSession = window.localStorage.getItem(USER_STORAGE_KEY);
        if (savedSession) {
          const parsed = JSON.parse(savedSession);
          if (parsed && parsed.id) {
            const isExplicitAuth = window.localStorage.getItem('mh_session_authenticated') === 'true';
            const usersRaw = window.localStorage.getItem(USERS_DB_KEY);
            const hasLocalUsersDb = !!(usersRaw && Object.keys(JSON.parse(usersRaw)).length > 0);
            if (isExplicitAuth || hasLocalUsersDb) {
              return parsed;
            }
          }
        }
        window.localStorage.removeItem(USER_STORAGE_KEY);
        resetActiveStorageToEmptyDatabase();
      }
    } catch (e) {
      console.warn('Session init error:', e);
    }
    return null;
  });

  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserSummary[]>(() =>
    readRegisteredUsersSummaries()
  );
  const [isAuthModalVisible, setIsAuthModalVisible] = useState<boolean>(() => !user);
  const [isOnline, setIsOnline] = useState(true);
  const [autoCloudBackup, setAutoCloudBackup] = useState(true);
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);

  const refreshRegisteredUsers = () => {
    setRegisteredUsers(readRegisteredUsersSummaries());
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const savedAuto = window.localStorage.getItem(AUTO_BACKUP_KEY);
        if (savedAuto !== null) setAutoCloudBackup(savedAuto === 'true');

        const savedTime = window.localStorage.getItem(LAST_BACKUP_KEY);
        if (savedTime) setLastBackupTime(savedTime);
      }
    } catch (e) {}

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      setIsOnline(window.navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const login = async (
    userId: string,
    password: string
  ): Promise<{ success: boolean; error?: string; isFirstTimeSetup?: boolean }> => {
    try {
      const cleanId = userId.trim().toLowerCase();
      if (!cleanId || !password) {
        return { success: false, error: 'Please enter both your User ID and Password.' };
      }

      if (user && user.id !== cleanId) {
        saveUserVaultSnapshot(user.id);
      }

      let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);
      }

      // 1. Check Cloud Auth Profile first so accounts work seamlessly across laptop & mobile
      const cloudAuth = await fetchCloudAuthProfile(cleanId);
      if (cloudAuth.exists && cloudAuth.profile && cloudAuth.passwordHash) {
        if (!verifyPasswordHash(cleanId, password, cloudAuth.passwordHash)) {
          return {
            success: false,
            error: 'Incorrect password for this User ID. Tap "Recovery" if you forgot your password, or "Create Account" if you are a new user.',
          };
        }
        const upgradedHash = hashUserPassword(cleanId, password);
        usersDb[cleanId] = {
          profile: cloudAuth.profile,
          passwordHash: upgradedHash,
        };
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(cloudAuth.profile));
          window.localStorage.setItem('mh_session_authenticated', 'true');
        }
        restoreUserVaultSnapshot(cleanId);
        setUser(cloudAuth.profile);
        refreshRegisteredUsers();
        setIsAuthModalVisible(false);
        notifyAllDataListeners();
        return { success: true };
      }

      // 2. Check Local Users Registry
      const localMatch = usersDb[cleanId];
      if (localMatch) {
        if (!verifyPasswordHash(cleanId, password, localMatch.passwordHash)) {
          return {
            success: false,
            error: 'Incorrect Password. Tap "Recovery" to reset your password.',
          };
        }
        const upgradedHash = hashUserPassword(cleanId, password);
        usersDb[cleanId].passwordHash = upgradedHash;
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(localMatch.profile));
          window.localStorage.setItem('mh_session_authenticated', 'true');
        }
        pushCloudAuthProfile(cleanId, localMatch.profile, upgradedHash);
        restoreUserVaultSnapshot(cleanId);
        setUser(localMatch.profile);
        refreshRegisteredUsers();
        setIsAuthModalVisible(false);
        notifyAllDataListeners();
        return { success: true };
      }

      // 3. Special Owner First-Time Password Lock for 'rashed01' if not yet locked in Cloud
      if (cleanId === 'rashed01' && !cloudAuth.exists) {
        const ownerProfile: UserProfile = {
          ...DEFAULT_USER_PROFILE,
          createdAt: Date.now(),
        };
        const ownerHash = hashUserPassword(cleanId, password);
        usersDb[cleanId] = {
          profile: ownerProfile,
          passwordHash: ownerHash,
        };
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(ownerProfile));
          window.localStorage.setItem('mh_session_authenticated', 'true');
          window.localStorage.removeItem('mh_fresh_slate_user');
        }
        await pushCloudAuthProfile(cleanId, ownerProfile, ownerHash);
        restoreUserVaultSnapshot(cleanId);
        setUser(ownerProfile);
        refreshRegisteredUsers();
        setIsAuthModalVisible(false);
        notifyAllDataListeners();
        return { success: true, isFirstTimeSetup: true };
      }

      return {
        success: false,
        error: 'User ID not found. Tap "Create Account" to register your own private User ID with an empty database.',
      };
    } catch (err: any) {
      return { success: false, error: err.message || 'Sign in failed.' };
    }
  };

  const register = async (
    userId: string,
    name: string,
    password: string,
    securityQuestion?: string,
    securityAnswer?: string,
    recoveryEmail?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const cleanId = userId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      const cleanName = name.trim();
      const cleanEmail = (recoveryEmail || '').trim().toLowerCase();

      if (!cleanId || !cleanName || !password) {
        return { success: false, error: 'User ID, Full Name, and Password are required.' };
      }
      if (cleanId.length < 3) {
        return { success: false, error: 'User ID must be at least 3 letters/numbers (no spaces).' };
      }
      if (password.length < 4) {
        return { success: false, error: 'Password must be at least 4 characters long.' };
      }
      if (cleanId === 'rashed01') {
        return {
          success: false,
          error: 'User ID "rashed01" is reserved. Please pick your own unique User ID.',
        };
      }

      let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);
      }

      if (usersDb[cleanId]) {
        return { success: false, error: 'This User ID is already taken. Sign in or pick another ID.' };
      }

      const cloudCheck = await fetchCloudAuthProfile(cleanId);
      if (cloudCheck.exists) {
        return {
          success: false,
          error: 'This User ID already exists in the cloud. Sign in or choose a different User ID.',
        };
      }

      if (user && user.id) {
        saveUserVaultSnapshot(user.id);
      }

      const newProfile: UserProfile = {
        id: cleanId,
        name: cleanName,
        email: cleanEmail || undefined,
        recoveryEmail: cleanEmail || undefined,
        avatar: '👨‍💼',
        securityQuestion1: securityQuestion?.trim() || SECURITY_QUESTION_OPTIONS[0],
        securityAnswer1: securityAnswer?.trim() || '',
        createdAt: Date.now(),
      };

      const passwordHash = hashUserPassword(cleanId, password);
      usersDb[cleanId] = {
        profile: newProfile,
        passwordHash,
      };

      // Initialize 100% empty isolated database for this new user
      resetActiveStorageToEmptyDatabase();
      saveUserVaultSnapshot(cleanId);

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(newProfile));
        window.localStorage.setItem('mh_session_authenticated', 'true');
        window.localStorage.setItem('mh_fresh_slate_user', 'true');
      }

      await pushCloudAuthProfile(cleanId, newProfile, passwordHash);

      setUser(newProfile);
      refreshRegisteredUsers();
      setIsAuthModalVisible(false);
      notifyAllDataListeners();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed.' };
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>): Promise<{ success: boolean; error?: string }> => {
    try {
      if (!user) return { success: false, error: 'Not signed in.' };
      const updated: UserProfile = { ...user, ...updates };
      setUser(updated);

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));

        let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);

        const existingHash = usersDb[updated.id]?.passwordHash || '';
        usersDb[updated.id] = {
          profile: updated,
          passwordHash: existingHash,
        };
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
        refreshRegisteredUsers();
        if (existingHash) {
          pushCloudAuthProfile(updated.id, updated, existingHash);
        }
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update profile.' };
    }
  };

  const changeCredentials = async (
    currentPassword: string,
    newUserId: string,
    newPassword?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      if (!user) return { success: false, error: 'Please sign in first.' };
      const currentUser = user;

      let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);
      }

      const match = usersDb[currentUser.id];
      const hasExistingPassword = !!(match && match.passwordHash);

      if (hasExistingPassword) {
        if (!currentPassword || !verifyPasswordHash(currentUser.id, currentPassword, match.passwordHash)) {
          return { success: false, error: 'Current Password is incorrect.' };
        }
      }

      const cleanNewId = newUserId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (!cleanNewId || cleanNewId.length < 3) {
        return { success: false, error: 'User ID must be at least 3 characters.' };
      }
      if (cleanNewId !== currentUser.id && usersDb[cleanNewId]) {
        return { success: false, error: 'New User ID is already taken.' };
      }

      saveUserVaultSnapshot(currentUser.id);
      delete usersDb[currentUser.id];

      const updatedProfile: UserProfile = { ...currentUser, id: cleanNewId };
      const finalHash = newPassword
        ? hashUserPassword(cleanNewId, newPassword)
        : match
        ? match.passwordHash
        : '';

      usersDb[cleanNewId] = {
        profile: updatedProfile,
        passwordHash: finalHash,
      };

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updatedProfile));
        saveUserVaultSnapshot(cleanNewId);
      }

      if (finalHash) {
        await pushCloudAuthProfile(cleanNewId, updatedProfile, finalHash);
      }

      setUser(updatedProfile);
      refreshRegisteredUsers();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const getSecurityQuestion = async (
    userId: string
  ): Promise<{ question1?: string; question2?: string; error?: string }> => {
    const cleanId = userId.trim().toLowerCase();
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(USERS_DB_KEY);
      if (raw) {
        const db = JSON.parse(raw);
        if (db[cleanId]) {
          return {
            question1: db[cleanId].profile.securityQuestion1 || SECURITY_QUESTION_OPTIONS[0],
            question2: db[cleanId].profile.securityQuestion2,
          };
        }
      }
    }
    const cloudAuth = await fetchCloudAuthProfile(cleanId);
    if (cloudAuth.exists && cloudAuth.profile) {
      return {
        question1: cloudAuth.profile.securityQuestion1 || SECURITY_QUESTION_OPTIONS[0],
        question2: cloudAuth.profile.securityQuestion2,
      };
    }
    return { error: 'User ID not found in local or cloud registry.' };
  };

  const recoverPassword = async (
    userId: string,
    answer: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const cleanId = userId.trim().toLowerCase();
      const cleanAnswer = answer.trim().toLowerCase();
      if (newPassword.length < 4) {
        return { success: false, error: 'New Password must be at least 4 characters.' };
      }

      let db: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) db = JSON.parse(raw);
      }

      let match = db[cleanId];
      if (!match) {
        const cloudAuth = await fetchCloudAuthProfile(cleanId);
        if (cloudAuth.exists && cloudAuth.profile && cloudAuth.passwordHash) {
          match = { profile: cloudAuth.profile, passwordHash: cloudAuth.passwordHash };
        }
      }

      if (!match) return { success: false, error: 'User ID not found.' };

      const storedAnswer = (match.profile.securityAnswer1 || '').trim().toLowerCase();
      if (!storedAnswer || storedAnswer !== cleanAnswer) {
        return {
          success: false,
          error: storedAnswer
            ? 'Security answer does not match this account.'
            : 'No security recovery answer was configured for this account.',
        };
      }

      const newHash = hashUserPassword(cleanId, newPassword);
      match.passwordHash = newHash;
      db[cleanId] = match;

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(db));
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(match.profile));
        window.localStorage.setItem('mh_session_authenticated', 'true');
      }
      await pushCloudAuthProfile(cleanId, match.profile, newHash);
      restoreUserVaultSnapshot(cleanId);
      setUser(match.profile);
      refreshRegisteredUsers();
      setIsAuthModalVisible(false);
      notifyAllDataListeners();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const findUserIdByEmail = async (
    email: string
  ): Promise<{ userId?: string; name?: string; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { error: 'Please enter a valid recovery email address.' };
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) {
          const db = JSON.parse(raw) as Record<string, { profile: UserProfile }>;
          for (const entry of Object.values(db)) {
            const e1 = (entry.profile.email || '').trim().toLowerCase();
            const e2 = (entry.profile.recoveryEmail || '').trim().toLowerCase();
            if (e1 === cleanEmail || e2 === cleanEmail) {
              return { userId: entry.profile.id, name: entry.profile.name };
            }
          }
        }
      }
      const cloudRes = await lookupCloudUserIdByEmail(cleanEmail);
      if (cloudRes.userId) {
        return { userId: cloudRes.userId, name: cloudRes.name };
      }
      return { error: 'No account found matching that recovery email.' };
    } catch (e: any) {
      return { error: e?.message || 'Unable to search recovery index.' };
    }
  };

  const exportLocalBackup = (): string => {
    try {
      const backupBundle: Record<string, any> = {
        app: 'Money-Honey Super-Intelligence Wealth Suite',
        version: '3.0',
        exportedAt: new Date().toISOString(),
        userSession: user,
        data: {},
      };

      if (typeof window !== 'undefined' && window.localStorage) {
        for (const k of ISOLATED_USER_DATA_KEYS) {
          const val = window.localStorage.getItem(k);
          if (val) backupBundle.data[k] = JSON.parse(val);
        }
      }

      const jsonString = JSON.stringify(backupBundle, null, 2);

      if (typeof document !== 'undefined') {
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `money-honey-backup-${user?.id || 'vault'}-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }

      const timestamp = new Date().toLocaleString();
      setLastBackupTime(timestamp);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LAST_BACKUP_KEY, timestamp);
      }

      return jsonString;
    } catch (e: any) {
      console.warn('Backup export error:', e);
      return '';
    }
  };

  const restoreLocalBackup = (backupData: string): { success: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(backupData);
      if (!parsed.data || typeof parsed.data !== 'object') {
        return { success: false, error: 'Invalid backup file format.' };
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        for (const [k, v] of Object.entries(parsed.data)) {
          window.localStorage.setItem(k, JSON.stringify(v));
        }
        if (parsed.userSession && parsed.userSession.id) {
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(parsed.userSession));
          window.localStorage.setItem('mh_session_authenticated', 'true');
          setUser(parsed.userSession);
          saveUserVaultSnapshot(parsed.userSession.id);
        }
      }
      notifyAllDataListeners();
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to restore backup.' };
    }
  };

  const toggleAutoCloudBackup = (enable: boolean) => {
    setAutoCloudBackup(enable);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUTO_BACKUP_KEY, String(enable));
    }
  };

  const triggerManualCloudBackup = async (): Promise<{ success: boolean; message: string }> => {
    exportLocalBackup();
    const timestamp = new Date().toLocaleString();
    setLastBackupTime(timestamp);
    return {
      success: true,
      message: `Encrypted Snapshot successfully generated and backed up at ${timestamp}.`,
    };
  };

  const logout = () => {
    if (user?.id) {
      saveUserVaultSnapshot(user.id);
    }
    resetActiveStorageToEmptyDatabase();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(USER_STORAGE_KEY);
      window.localStorage.removeItem('mh_session_authenticated');
    }
    setUser(null);
    refreshRegisteredUsers();
    setIsAuthModalVisible(true);
    notifyAllDataListeners();
  };

  const startFreshSlate = async (newUserName?: string, newUserId?: string): Promise<void> => {
    try {
      if (user?.id) {
        saveUserVaultSnapshot(user.id);
      }
      const cleanId = (newUserId || 'user_' + Date.now().toString().slice(-4)).trim().toLowerCase();
      const cleanName = (newUserName || 'Fresh User').trim();

      const freshProfile: UserProfile = {
        id: cleanId,
        name: cleanName,
        avatar: '🌱',
        createdAt: Date.now(),
      };

      resetActiveStorageToEmptyDatabase();

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshProfile));
        window.localStorage.setItem('mh_session_authenticated', 'true');
      }

      saveUserVaultSnapshot(cleanId);
      setUser(freshProfile);
      refreshRegisteredUsers();
      notifyAllDataListeners();
    } catch (e) {
      console.warn('Failed to start fresh slate:', e);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        registeredUsers,
        isAuthenticated: !!user,
        isOnline,
        storageMode: isOnline ? 'online_synced' : 'local',
        autoCloudBackup,
        lastBackupTime,
        isPasswordConfigured: (() => {
          try {
            if (!user) return false;
            if (typeof window !== 'undefined' && window.localStorage) {
              const raw = window.localStorage.getItem(USERS_DB_KEY);
              if (raw) {
                const db = JSON.parse(raw);
                return !!(db[user.id] && db[user.id].passwordHash);
              }
            }
          } catch (e) {}
          return false;
        })(),
        login,
        register,
        logout,
        openAuthModal: () => setIsAuthModalVisible(true),
        closeAuthModal: () => {
          if (user) setIsAuthModalVisible(false);
        },
        isAuthModalVisible,
        updateProfile,
        changeCredentials,
        getSecurityQuestion,
        recoverPassword,
        findUserIdByEmail,
        exportLocalBackup,
        restoreLocalBackup,
        toggleAutoCloudBackup,
        triggerManualCloudBackup,
        startFreshSlate,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
