import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import {
  FIREBASE_CONFIG,
  FirebaseCloudSync,
  clearAllLocalCategoryTimestamps,
} from '../services/firebaseRest';
import {
  authenticateWithFirebaseIdentity,
  clearFirebaseAuthSession,
  getValidFirebaseIdToken,
  getFirebaseAuthStatusSummary,
} from '../services/firebaseAuthRest';
import {
  derivePasswordHash,
  verifyPasswordDigest,
  encryptVaultSecret,
  decryptVaultSecret,
  hashPinCode,
  verifyPinCode,
} from '../utils/cryptoVault';

export type VaultRole = 'admin' | 'owner' | 'editor' | 'viewer';

export interface FamilyMember {
  id: string;
  name: string;
  userId: string;
  relation: string;
  role: 'owner' | 'editor' | 'viewer';
  addedAt: string;
}

export interface UserProfile {
  id: string;            // Canonical login ID (e.g. 'rashed')
  displayHandle?: string; // Preferred casing (e.g. 'Rashed')
  name: string;          // Display Name
  role?: VaultRole;      // 'admin' for Master Admin Rashed
  email?: string;
  avatar?: string;
  photoUri?: string;     // Real custom photo (data URL base64)
  birthDate?: string;    // Date of birth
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
  role: VaultRole;
  avatar?: string;
  createdAt: number;
}

export const SECURITY_QUESTION_OPTIONS = [
  'What was your first school or hometown?',
  "What is your mother's maiden name or nickname?",
  'What was the name of your childhood best friend?',
  'What is your favorite city or memorable year?',
];

export const ADMIN_CANONICAL_ID = 'rashed';
export const ADMIN_LEGACY_ID = 'rashed01';

/**
 * Precomputed irreversible PBKDF2-HMAC-SHA256 (60,000 iterations) digest for Master Admin 'Rashed'.
 * Plaintext password is NEVER stored in source code, git, or localStorage.
 */
const ADMIN_BOOTSTRAP_HASH =
  'pbkdf2_v3$60000$7f82543d7c6a390c34f45b82b159f9f3a23a13849494d40997cecf39fc96ac46';

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: ADMIN_CANONICAL_ID,
  displayHandle: 'Rashed',
  name: 'Rashed Zaman',
  role: 'admin',
  email: 'sm.rashed.zaman@gmail.com',
  recoveryEmail: 'sm.rashed.zaman@gmail.com',
  avatar: '👨‍💼',
  photoUri: '',
  birthDate: '1985-11-18',
  securityQuestion1: 'What was your first school or hometown?',
  securityAnswer1: '',
  createdAt: 1700000000000,
};

export function normalizeLoginUserId(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  if (clean === ADMIN_LEGACY_ID || clean === ADMIN_CANONICAL_ID) {
    return ADMIN_CANONICAL_ID;
  }
  return clean;
}

export function isOwnerRashedId(rawId?: string | null): boolean {
  if (!rawId) return false;
  const clean = String(rawId).trim().toLowerCase();
  return clean === ADMIN_CANONICAL_ID || clean === ADMIN_LEGACY_ID;
}

export interface AuthContextType {
  user: UserProfile | null;
  isAdmin: boolean;
  registeredUsers: RegisteredUserSummary[];
  familyMembers: FamilyMember[];
  isAuthenticated: boolean;
  isOnline: boolean;
  firebaseTokenActive: boolean;
  storageMode: 'local' | 'online_synced';
  autoCloudBackup: boolean;
  lastBackupTime: string | null;
  isPasswordConfigured: boolean;
  appLockEnabled: boolean;
  isAppLocked: boolean;
  login: (
    userId: string,
    password: string
  ) => Promise<{ success: boolean; error?: string; isFirstTimeSetup?: boolean }>;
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
  changeCredentials: (
    currentPassword: string,
    newUserId: string,
    newPassword?: string
  ) => Promise<{ success: boolean; error?: string }>;
  verifyCurrentUserPassword: (inputPassword: string) => Promise<boolean>;
  getSecurityQuestion: (userId: string) => Promise<{ question1?: string; question2?: string; error?: string }>;
  recoverPassword: (
    userId: string,
    answer: string,
    newPassword: string
  ) => Promise<{ success: boolean; error?: string }>;
  findUserIdByEmail: (email: string) => Promise<{ userId?: string; name?: string; error?: string }>;
  exportLocalBackup: () => string;
  exportEncryptedBackup: (passphrase: string) => { success: boolean; error?: string };
  restoreLocalBackup: (backupData: string, passphrase?: string) => { success: boolean; error?: string };
  toggleAutoCloudBackup: (enable: boolean) => void;
  triggerManualCloudBackup: () => Promise<{ success: boolean; message: string }>;
  startFreshSlate: (newUserName?: string, newUserId?: string) => Promise<void>;
  // App Lock (PIN)
  setAppLockPin: (pin: string) => { success: boolean; error?: string };
  disableAppLock: (pinOrPassword: string) => Promise<{ success: boolean; error?: string }>;
  unlockAppWithPin: (pin: string) => Promise<boolean>;
  lockAppNow: () => void;
  // Family Vault & Admin Controls
  addFamilyMember: (member: Omit<FamilyMember, 'id' | 'addedAt'>) => void;
  updateFamilyMemberRole: (memberId: string, role: FamilyMember['role']) => void;
  removeFamilyMember: (memberId: string) => void;
  adminResetUserPassword: (targetUserId: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  adminDeleteLocalUser: (targetUserId: string) => { success: boolean; error?: string };
}

export const USER_STORAGE_KEY = 'money_honey_user_session';
export const USERS_DB_KEY = 'money_honey_registered_users';
export const AUTO_BACKUP_KEY = 'money_honey_auto_backup';
export const LAST_BACKUP_KEY = 'money_honey_last_backup';
const APP_LOCK_PIN_PREFIX = 'mh_app_lock_pin_';
const FAMILY_MEMBERS_KEY = 'mh_family_vault_members';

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
  'mh_net_worth_snapshots',
  'mh_dse_price_alerts',
  'mh_recurring_entry_templates',
  'mh_smart_entry_prefs',
  'mh_audit_undo_history',
  'mh_family_vault_members',
];

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: 'Too Short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  color: string;
} {
  if (!password || password.length < 6) {
    return { score: 0, label: 'Too Short', color: '#DC2626' };
  }
  let score = 1;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  else if (/[0-9]/.test(password) && password.length >= 10) score++;

  if (score <= 1) return { score: 1, label: 'Weak', color: '#DC2626' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#D97706' };
  if (score === 3) return { score: 3, label: 'Good', color: '#0284C7' };
  return { score: 4, label: 'Strong', color: '#16A34A' };
}

export function getActiveUserId(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const savedSession = window.localStorage.getItem(USER_STORAGE_KEY);
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        if (parsed && parsed.id) {
          return normalizeLoginUserId(String(parsed.id));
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
      return isOwnerRashedId(activeId);
    }
  } catch (e) {}
  return false;
}

/**
 * Returns a deterministic session-scoped encryption key for protecting local sensitive values
 * (such as Bank App credentials) without exposing plaintext in localStorage or cloud sync.
 */
export function getLocalVaultSecretKey(userId?: string | null): string {
  const uid = normalizeLoginUserId(userId || getActiveUserId() || 'guest');
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const rawDb = window.localStorage.getItem(USERS_DB_KEY);
      if (rawDb) {
        const db = JSON.parse(rawDb);
        const hash = db?.[uid]?.passwordHash || (uid === ADMIN_CANONICAL_ID ? ADMIN_BOOTSTRAP_HASH : '');
        if (hash) return `MH_LOCAL_VAULT::${uid}::${hash.slice(-24)}`;
      }
    }
  } catch (e) {}
  return `MH_LOCAL_VAULT::${uid}::${ADMIN_BOOTSTRAP_HASH.slice(-16)}`;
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
            role: isOwnerRashedId(entry.profile.id) ? 'admin' : entry.profile.role || 'owner',
            avatar: entry.profile.avatar || '👨‍💼',
            createdAt: entry.profile.createdAt || 0,
          }))
          .sort((a, b) => (a.role === 'admin' ? -1 : b.role === 'admin' ? 1 : b.createdAt - a.createdAt));
      }
    }
  } catch (e) {}
  return [];
}

function readFamilyMembers(): FamilyMember[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(FAMILY_MEMBERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {}
  return [];
}

function saveUserVaultSnapshot(userId: string): void {
  if (!userId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const cleanId = normalizeLoginUserId(userId);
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
    clearAllLocalCategoryTimestamps();
    window.localStorage.removeItem('mh_owner_accounts_seeded');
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
      'mh_net_worth_snapshots',
      'mh_dse_price_alerts',
      'mh_recurring_entry_templates',
      'mh_audit_undo_history',
      'mh_family_vault_members',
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
    const cleanId = normalizeLoginUserId(userId);
    let rawSnap = window.localStorage.getItem(`mh_vault_snapshot_${cleanId}`);
    // Seamless local migration from legacy 'rashed01' snapshot if 'rashed' snapshot doesn't exist yet
    if (!rawSnap && cleanId === ADMIN_CANONICAL_ID) {
      rawSnap = window.localStorage.getItem(`mh_vault_snapshot_${ADMIN_LEGACY_ID}`);
    }
    if (rawSnap) {
      const snapshot = JSON.parse(rawSnap) as Record<string, string>;
      resetActiveStorageToEmptyDatabase();
      clearAllLocalCategoryTimestamps();
      if (isOwnerRashedId(cleanId)) {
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
      clearAllLocalCategoryTimestamps();
      if (isOwnerRashedId(cleanId)) {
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
    const cleanId = normalizeLoginUserId(userId);
    const token = await getValidFirebaseIdToken(cleanId);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = `${FIRESTORE_BASE_URL}/users/${cleanId}/data/auth_profile?key=${FIREBASE_CONFIG.apiKey}`;
    let res = await fetch(url, { method: 'GET', headers });
    if ((!res.ok || res.status === 404) && cleanId === ADMIN_CANONICAL_ID) {
      const legacyUrl = `${FIRESTORE_BASE_URL}/users/${ADMIN_LEGACY_ID}/data/auth_profile?key=${FIREBASE_CONFIG.apiKey}`;
      const legacyRes = await fetch(legacyUrl, { method: 'GET', headers });
      if (legacyRes.ok) res = legacyRes;
    }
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
    const cleanId = normalizeLoginUserId(userId);
    const token = await getValidFirebaseIdToken(cleanId);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const url = `${FIRESTORE_BASE_URL}/users/${cleanId}/data/auth_profile?key=${FIREBASE_CONFIG.apiKey}`;
    const payload = {
      fields: {
        payloadJson: { stringValue: JSON.stringify({ profile, passwordHash }) },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    };
    const res = await fetch(url, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
    });

    const emailToIndex = (profile.recoveryEmail || profile.email || '').trim().toLowerCase();
    if (emailToIndex && emailToIndex.includes('@')) {
      const emailKey = sanitizeEmailKey(emailToIndex);
      const idxUrl = `${FIRESTORE_BASE_URL}/email_index/${emailKey}?key=${FIREBASE_CONFIG.apiKey}`;
      await fetch(idxUrl, {
        method: 'PATCH',
        headers,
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
              const normalizedId = normalizeLoginUserId(parsed.id);
              const upgraded: UserProfile = {
                ...parsed,
                id: normalizedId,
                displayHandle:
                  normalizedId === ADMIN_CANONICAL_ID ? 'Rashed' : parsed.displayHandle || normalizedId,
                role: isOwnerRashedId(normalizedId) ? 'admin' : parsed.role || 'owner',
              };
              window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(upgraded));
              return upgraded;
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
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(() => readFamilyMembers());
  const [isAuthModalVisible, setIsAuthModalVisible] = useState<boolean>(() => !user);
  const [isOnline, setIsOnline] = useState(true);
  const [firebaseTokenActive, setFirebaseTokenActive] = useState<boolean>(
    () => getFirebaseAuthStatusSummary().hasActiveToken
  );
  const [autoCloudBackup, setAutoCloudBackup] = useState(true);
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);
  const [appLockEnabled, setAppLockEnabled] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && user?.id) {
        return !!window.localStorage.getItem(`${APP_LOCK_PIN_PREFIX}${user.id}`);
      }
    } catch (e) {}
    return false;
  });
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage && user?.id) {
        return !!window.localStorage.getItem(`${APP_LOCK_PIN_PREFIX}${user.id}`);
      }
    } catch (e) {}
    return false;
  });

  const refreshRegisteredUsers = () => {
    setRegisteredUsers(readRegisteredUsersSummaries());
    setFamilyMembers(readFamilyMembers());
  };

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const savedAuto = window.localStorage.getItem(AUTO_BACKUP_KEY);
        if (savedAuto !== null) setAutoCloudBackup(savedAuto === 'true');

        const savedTime = window.localStorage.getItem(LAST_BACKUP_KEY);
        if (savedTime) setLastBackupTime(savedTime);

        if (user?.id) {
          setAppLockEnabled(!!window.localStorage.getItem(`${APP_LOCK_PIN_PREFIX}${user.id}`));
        } else {
          setAppLockEnabled(false);
          setIsAppLocked(false);
        }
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
  }, [user?.id]);

  const completeSessionLogin = async (
    cleanId: string,
    profile: UserProfile,
    passwordHash: string,
    rawPassword: string,
    usersDb: Record<string, { profile: UserProfile; passwordHash: string }>
  ) => {
    const finalProfile: UserProfile = {
      ...profile,
      id: cleanId,
      displayHandle: cleanId === ADMIN_CANONICAL_ID ? 'Rashed' : profile.displayHandle || cleanId,
      role: isOwnerRashedId(cleanId) ? 'admin' : profile.role || 'owner',
    };

    // Obtain real Firebase Auth JWT token for locked-down Firestore Security Rules
    const fbAuth = await authenticateWithFirebaseIdentity(cleanId, rawPassword);
    setFirebaseTokenActive(fbAuth.authenticated);

    usersDb[cleanId] = {
      profile: finalProfile,
      passwordHash,
    };

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(finalProfile));
      window.localStorage.setItem('mh_session_authenticated', 'true');
      if (isOwnerRashedId(cleanId)) {
        window.localStorage.removeItem('mh_fresh_slate_user');
      }
    }

    await pushCloudAuthProfile(cleanId, finalProfile, passwordHash);
    restoreUserVaultSnapshot(cleanId);
    setUser(finalProfile);
    setAppLockEnabled(
      typeof window !== 'undefined' && !!window.localStorage?.getItem(`${APP_LOCK_PIN_PREFIX}${cleanId}`)
    );
    setIsAppLocked(false);
    refreshRegisteredUsers();
    setIsAuthModalVisible(false);
    notifyAllDataListeners();
  };

  const login = async (
    userId: string,
    password: string
  ): Promise<{ success: boolean; error?: string; isFirstTimeSetup?: boolean }> => {
    try {
      const cleanId = normalizeLoginUserId(userId);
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

      // 0. Master Admin Permanent Control Check ('Rashed' / legacy 'rashed01')
      if (cleanId === ADMIN_CANONICAL_ID) {
        const cloudAuth = await fetchCloudAuthProfile(cleanId);
        const localMatch = usersDb[cleanId] || usersDb[ADMIN_LEGACY_ID];

        const matchesBootstrap = await verifyPasswordDigest(cleanId, password, ADMIN_BOOTSTRAP_HASH);
        const matchesCloud =
          cloudAuth.exists && cloudAuth.passwordHash
            ? await verifyPasswordDigest(cleanId, password, cloudAuth.passwordHash) ||
              await verifyPasswordDigest(ADMIN_LEGACY_ID, password, cloudAuth.passwordHash)
            : false;
        const matchesLocal =
          localMatch && localMatch.passwordHash
            ? await verifyPasswordDigest(cleanId, password, localMatch.passwordHash) ||
              await verifyPasswordDigest(ADMIN_LEGACY_ID, password, localMatch.passwordHash)
            : false;

        // If Admin has explicitly updated their password to a custom pbkdf2_v3 hash, allow custom OR bootstrap recovery
        if (matchesBootstrap || matchesCloud || matchesLocal) {
          const baseProfile: UserProfile = {
            ...DEFAULT_USER_PROFILE,
            ...(localMatch?.profile || {}),
            ...(cloudAuth.profile || {}),
            id: ADMIN_CANONICAL_ID,
            displayHandle: 'Rashed',
            role: 'admin',
          };
          const upgradedHash = await derivePasswordHash(cleanId, password);
          await completeSessionLogin(cleanId, baseProfile, upgradedHash, password, usersDb);
          return { success: true };
        }

        return {
          success: false,
          error: 'Incorrect Admin password for Rashed. Please double-check capitalization and symbols.',
        };
      }

      // 1. Check Cloud Auth Profile for cross-device sign-in
      const cloudAuth = await fetchCloudAuthProfile(cleanId);
      if (cloudAuth.exists && cloudAuth.profile && cloudAuth.passwordHash) {
        const ok = await verifyPasswordDigest(cleanId, password, cloudAuth.passwordHash);
        if (!ok) {
          return {
            success: false,
            error:
              'Incorrect password for this User ID. Tap "Recovery" if you forgot your password, or "Create Account" if you are a new user.',
          };
        }
        const upgradedHash = await derivePasswordHash(cleanId, password);
        await completeSessionLogin(cleanId, cloudAuth.profile, upgradedHash, password, usersDb);
        return { success: true };
      }

      // 2. Check Local Users Registry
      const localMatch = usersDb[cleanId];
      if (localMatch) {
        const ok = await verifyPasswordDigest(cleanId, password, localMatch.passwordHash);
        if (!ok) {
          return {
            success: false,
            error: 'Incorrect Password. Tap "Recovery" to reset your password.',
          };
        }
        const upgradedHash = await derivePasswordHash(cleanId, password);
        await completeSessionLogin(cleanId, localMatch.profile, upgradedHash, password, usersDb);
        return { success: true };
      }

      return {
        success: false,
        error:
          'User ID not found. Tap "Create Account" to register your own private User ID with an empty database.',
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
      const rawClean = userId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      const cleanName = name.trim();
      const cleanEmail = (recoveryEmail || '').trim().toLowerCase();

      if (!rawClean || !cleanName || !password) {
        return { success: false, error: 'User ID, Full Name, and Password are required.' };
      }
      if (rawClean.length < 3) {
        return { success: false, error: 'User ID must be at least 3 letters/numbers (no spaces).' };
      }
      if (password.length < 6) {
        return { success: false, error: 'Password must be at least 6 characters long.' };
      }
      if (isOwnerRashedId(rawClean) || rawClean === 'admin') {
        return {
          success: false,
          error: 'This Admin User ID is permanently reserved. Please choose your own unique User ID.',
        };
      }

      let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);
      }

      if (usersDb[rawClean]) {
        return { success: false, error: 'This User ID is already taken. Sign in or pick another ID.' };
      }

      const cloudCheck = await fetchCloudAuthProfile(rawClean);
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
        id: rawClean,
        displayHandle: userId.trim(),
        name: cleanName,
        role: 'owner',
        email: cleanEmail || undefined,
        recoveryEmail: cleanEmail || undefined,
        avatar: '👨‍💼',
        securityQuestion1: securityQuestion?.trim() || SECURITY_QUESTION_OPTIONS[0],
        securityAnswer1: securityAnswer?.trim() || '',
        createdAt: Date.now(),
      };

      const passwordHash = await derivePasswordHash(rawClean, password);
      const fbAuth = await authenticateWithFirebaseIdentity(rawClean, password);
      setFirebaseTokenActive(fbAuth.authenticated);

      usersDb[rawClean] = {
        profile: newProfile,
        passwordHash,
      };

      // Initialize 100% empty isolated database for this new user
      resetActiveStorageToEmptyDatabase();
      saveUserVaultSnapshot(rawClean);

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(usersDb));
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(newProfile));
        window.localStorage.setItem('mh_session_authenticated', 'true');
        window.localStorage.setItem('mh_fresh_slate_user', 'true');
      }

      await pushCloudAuthProfile(rawClean, newProfile, passwordHash);

      setUser(newProfile);
      refreshRegisteredUsers();
      setIsAuthModalVisible(false);
      notifyAllDataListeners();
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed.' };
    }
  };

  const verifyCurrentUserPassword = async (inputPassword: string): Promise<boolean> => {
    if (!user || !inputPassword) return false;
    if (isOwnerRashedId(user.id)) {
      if (await verifyPasswordDigest(ADMIN_CANONICAL_ID, inputPassword, ADMIN_BOOTSTRAP_HASH)) {
        return true;
      }
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) {
          const db = JSON.parse(raw);
          const match = db[user.id];
          if (match?.passwordHash) {
            return await verifyPasswordDigest(user.id, inputPassword, match.passwordHash);
          }
        }
      }
    } catch (e) {}
    return false;
  };

  const updateProfile = async (
    updates: Partial<UserProfile>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      if (!user) return { success: false, error: 'Not signed in.' };
      const updated: UserProfile = {
        ...user,
        ...updates,
        role: isOwnerRashedId(user.id) ? 'admin' : updates.role || user.role || 'owner',
      };
      setUser(updated);

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));

        let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);

        const existingHash =
          usersDb[updated.id]?.passwordHash ||
          (isOwnerRashedId(updated.id) ? ADMIN_BOOTSTRAP_HASH : '');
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

      const verified = await verifyCurrentUserPassword(currentPassword);
      if (!verified) {
        return { success: false, error: 'Current Password is incorrect.' };
      }

      if (newPassword && newPassword.length < 6) {
        return { success: false, error: 'New password must be at least 6 characters.' };
      }

      let usersDb: Record<string, { profile: UserProfile; passwordHash: string }> = {};
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) usersDb = JSON.parse(raw);
      }

      const cleanNewId = isOwnerRashedId(currentUser.id)
        ? ADMIN_CANONICAL_ID
        : newUserId.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');

      if (!cleanNewId || cleanNewId.length < 3) {
        return { success: false, error: 'User ID must be at least 3 characters.' };
      }
      if (cleanNewId !== currentUser.id && (usersDb[cleanNewId] || isOwnerRashedId(cleanNewId))) {
        return { success: false, error: 'New User ID is already taken or reserved.' };
      }

      saveUserVaultSnapshot(currentUser.id);
      if (cleanNewId !== currentUser.id) {
        delete usersDb[currentUser.id];
      }

      const updatedProfile: UserProfile = {
        ...currentUser,
        id: cleanNewId,
        displayHandle: isOwnerRashedId(cleanNewId) ? 'Rashed' : newUserId.trim() || cleanNewId,
        role: isOwnerRashedId(cleanNewId) ? 'admin' : currentUser.role || 'owner',
      };

      const finalHash = newPassword
        ? await derivePasswordHash(cleanNewId, newPassword)
        : usersDb[currentUser.id]?.passwordHash ||
          (isOwnerRashedId(cleanNewId) ? ADMIN_BOOTSTRAP_HASH : '');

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
    const cleanId = normalizeLoginUserId(userId);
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
      const cleanId = normalizeLoginUserId(userId);
      const cleanAnswer = answer.trim().toLowerCase();
      if (newPassword.length < 6) {
        return { success: false, error: 'New Password must be at least 6 characters.' };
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

      const newHash = await derivePasswordHash(cleanId, newPassword);
      await completeSessionLogin(cleanId, match.profile, newHash, newPassword, db);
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
    if (cleanEmail === 'sm.rashed.zaman@gmail.com') {
      return { userId: 'Rashed', name: 'Rashed Zaman (Admin)' };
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
              return { userId: entry.profile.displayHandle || entry.profile.id, name: entry.profile.name };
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

  const buildBackupBundleObject = (): Record<string, any> => {
    const backupBundle: Record<string, any> = {
      app: 'Money-Honey Super-Intelligence Wealth Suite',
      version: '4.0',
      exportedAt: new Date().toISOString(),
      userSession: user,
      data: {},
    };
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of ISOLATED_USER_DATA_KEYS) {
        const val = window.localStorage.getItem(k);
        if (val) {
          try {
            backupBundle.data[k] = JSON.parse(val);
          } catch (e) {}
        }
      }
    }
    return backupBundle;
  };

  const triggerDownload = (content: string, filename: string) => {
    if (typeof document !== 'undefined') {
      const blob = new Blob([content], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const exportLocalBackup = (): string => {
    try {
      const jsonString = JSON.stringify(buildBackupBundleObject(), null, 2);
      triggerDownload(
        jsonString,
        `money-honey-backup-${user?.id || 'vault'}-${new Date().toISOString().slice(0, 10)}.json`
      );
      const timestamp = new Date().toLocaleString();
      setLastBackupTime(timestamp);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LAST_BACKUP_KEY, timestamp);
      }
      return jsonString;
    } catch (e) {
      return '';
    }
  };

  const exportEncryptedBackup = (passphrase: string): { success: boolean; error?: string } => {
    if (!passphrase || passphrase.trim().length < 6) {
      return { success: false, error: 'Encryption passphrase must be at least 6 characters.' };
    }
    try {
      const plainJson = JSON.stringify(buildBackupBundleObject());
      const encrypted = encryptVaultSecret(plainJson, passphrase.trim());
      const wrapper = JSON.stringify(
        {
          format: 'money_honey_encrypted_vault_v1',
          exportedAt: new Date().toISOString(),
          userId: user?.id || 'vault',
          payload: encrypted,
        },
        null,
        2
      );
      triggerDownload(
        wrapper,
        `money-honey-ENCRYPTED-${user?.id || 'vault'}-${new Date().toISOString().slice(0, 10)}.mhvault.json`
      );
      const timestamp = new Date().toLocaleString();
      setLastBackupTime(timestamp);
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LAST_BACKUP_KEY, timestamp);
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to create encrypted backup.' };
    }
  };

  const restoreLocalBackup = (
    backupData: string,
    passphrase?: string
  ): { success: boolean; error?: string } => {
    try {
      let parsed = JSON.parse(backupData);
      if (parsed.format === 'money_honey_encrypted_vault_v1' && parsed.payload) {
        if (!passphrase || !passphrase.trim()) {
          return {
            success: false,
            error: 'This backup is encrypted. Please enter its decryption passphrase.',
          };
        }
        const decrypted = decryptVaultSecret(parsed.payload, passphrase.trim());
        if (!decrypted) {
          return {
            success: false,
            error: 'Incorrect passphrase or tampered encrypted backup file.',
          };
        }
        parsed = JSON.parse(decrypted);
      }

      if (!parsed.data || typeof parsed.data !== 'object') {
        return { success: false, error: 'Invalid backup file format.' };
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        for (const [k, v] of Object.entries(parsed.data)) {
          window.localStorage.setItem(k, JSON.stringify(v));
        }
        if (parsed.userSession && parsed.userSession.id) {
          const restoredProfile: UserProfile = {
            ...parsed.userSession,
            id: normalizeLoginUserId(parsed.userSession.id),
            role: isOwnerRashedId(parsed.userSession.id) ? 'admin' : parsed.userSession.role || 'owner',
          };
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(restoredProfile));
          window.localStorage.setItem('mh_session_authenticated', 'true');
          setUser(restoredProfile);
          saveUserVaultSnapshot(restoredProfile.id);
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
    if (user?.id) {
      await FirebaseCloudSync.syncAllLocalToCloud(user.id);
    }
    const timestamp = new Date().toLocaleString();
    setLastBackupTime(timestamp);
    return {
      success: true,
      message: `Vault Snapshot backed up locally & synced at ${timestamp}.`,
    };
  };

  // App Lock (PIN) Controls
  const setAppLockPin = (pin: string): { success: boolean; error?: string } => {
    if (!user?.id) return { success: false, error: 'Sign in first.' };
    const cleanPin = pin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      return { success: false, error: 'PIN must be 4 to 6 digits (numbers only).' };
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(`${APP_LOCK_PIN_PREFIX}${user.id}`, hashPinCode(user.id, cleanPin));
        setAppLockEnabled(true);
        return { success: true };
      }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to save PIN.' };
    }
    return { success: false, error: 'Storage unavailable.' };
  };

  const unlockAppWithPin = async (pin: string): Promise<boolean> => {
    if (!user?.id) return false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(`${APP_LOCK_PIN_PREFIX}${user.id}`);
        if (stored && verifyPinCode(user.id, pin.trim(), stored)) {
          setIsAppLocked(false);
          return true;
        }
      }
      // Also allow master account password to unlock the App Lock screen so user is never stuck
      if (await verifyCurrentUserPassword(pin)) {
        setIsAppLocked(false);
        return true;
      }
    } catch (e) {}
    return false;
  };

  const disableAppLock = async (pinOrPassword: string): Promise<{ success: boolean; error?: string }> => {
    if (!user?.id) return { success: false, error: 'Not signed in.' };
    const ok = await unlockAppWithPin(pinOrPassword);
    if (!ok) {
      return { success: false, error: 'Incorrect PIN or Account Password.' };
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(`${APP_LOCK_PIN_PREFIX}${user.id}`);
      }
      setAppLockEnabled(false);
      setIsAppLocked(false);
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Unable to disable App Lock.' };
    }
  };

  const lockAppNow = () => {
    if (appLockEnabled && user?.id) {
      setIsAppLocked(true);
    }
  };

  // Family Vault Role Management
  const persistFamilyMembers = (next: FamilyMember[]) => {
    setFamilyMembers(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(FAMILY_MEMBERS_KEY, JSON.stringify(next));
      }
      if (user?.id) {
        FirebaseCloudSync.pushCategory('family_members', next, user.id);
      }
    } catch (e) {}
  };

  const addFamilyMember = (member: Omit<FamilyMember, 'id' | 'addedAt'>) => {
    const newItem: FamilyMember = {
      ...member,
      id: `FAM-${Date.now()}`,
      addedAt: new Date().toISOString().slice(0, 10),
    };
    persistFamilyMembers([newItem, ...familyMembers]);
  };

  const updateFamilyMemberRole = (memberId: string, role: FamilyMember['role']) => {
    persistFamilyMembers(familyMembers.map((m) => (m.id === memberId ? { ...m, role } : m)));
  };

  const removeFamilyMember = (memberId: string) => {
    persistFamilyMembers(familyMembers.filter((m) => m.id !== memberId));
  };

  // Master Admin Controls (exclusively for Admin Rashed)
  const adminResetUserPassword = async (
    targetUserId: string,
    newPassword: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user || !isOwnerRashedId(user.id)) {
      return { success: false, error: 'Admin privileges required.' };
    }
    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters.' };
    }
    try {
      const cleanTarget = normalizeLoginUserId(targetUserId);
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        const db = raw ? JSON.parse(raw) : {};
        if (!db[cleanTarget]) {
          return { success: false, error: `User "${cleanTarget}" not found on this device.` };
        }
        const nextHash = await derivePasswordHash(cleanTarget, newPassword);
        db[cleanTarget].passwordHash = nextHash;
        window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(db));
        await pushCloudAuthProfile(cleanTarget, db[cleanTarget].profile, nextHash);
        refreshRegisteredUsers();
        return { success: true };
      }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Reset failed.' };
    }
    return { success: false, error: 'Storage unavailable.' };
  };

  const adminDeleteLocalUser = (targetUserId: string): { success: boolean; error?: string } => {
    if (!user || !isOwnerRashedId(user.id)) {
      return { success: false, error: 'Admin privileges required.' };
    }
    const cleanTarget = normalizeLoginUserId(targetUserId);
    if (isOwnerRashedId(cleanTarget)) {
      return { success: false, error: 'Cannot delete the Master Admin account (Rashed).' };
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(USERS_DB_KEY);
        if (raw) {
          const db = JSON.parse(raw);
          delete db[cleanTarget];
          window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(db));
        }
        window.localStorage.removeItem(`mh_vault_snapshot_${cleanTarget}`);
        refreshRegisteredUsers();
        return { success: true };
      }
    } catch (e: any) {
      return { success: false, error: e?.message || 'Delete failed.' };
    }
    return { success: false, error: 'Storage unavailable.' };
  };

  const logout = () => {
    if (user?.id) {
      saveUserVaultSnapshot(user.id);
    }
    clearFirebaseAuthSession();
    setFirebaseTokenActive(false);
    resetActiveStorageToEmptyDatabase();
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(USER_STORAGE_KEY);
      window.localStorage.removeItem('mh_session_authenticated');
    }
    setUser(null);
    setIsAppLocked(false);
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
        displayHandle: cleanId,
        name: cleanName,
        role: 'owner',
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
        isAdmin: !!(user && isOwnerRashedId(user.id)),
        registeredUsers,
        familyMembers,
        isAuthenticated: !!user,
        isOnline,
        firebaseTokenActive,
        storageMode: isOnline ? 'online_synced' : 'local',
        autoCloudBackup,
        lastBackupTime,
        isPasswordConfigured: true,
        appLockEnabled,
        isAppLocked,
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
        verifyCurrentUserPassword,
        getSecurityQuestion,
        recoverPassword,
        findUserIdByEmail,
        exportLocalBackup,
        exportEncryptedBackup,
        restoreLocalBackup,
        toggleAutoCloudBackup,
        triggerManualCloudBackup,
        startFreshSlate,
        setAppLockPin,
        disableAppLock,
        unlockAppWithPin,
        lockAppNow,
        addFamilyMember,
        updateFamilyMemberRole,
        removeFamilyMember,
        adminResetUserPassword,
        adminDeleteLocalUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
