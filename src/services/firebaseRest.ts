/**
 * Firebase Firestore Direct REST Client & Synchronization Engine
 * Lightweight cloud sync using Google Firestore v1 REST API with Firebase Auth JWT Bearer Tokens.
 * Project: money-honey-99f4d
 * Enforces strict per-user isolation: every user reads/writes ONLY under users/<their_user_id>/data/<collection>.
 * Strips plaintext bank passwords before cloud transmission (only encrypted ciphertext allowed).
 */

import { getValidFirebaseIdToken } from './firebaseAuthRest';
import { isEncryptedVaultSecret } from '../utils/cryptoVault';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCv_1bO4D-dcCLT1j9Ml-_iNsd26rVi7Ag',
  authDomain: 'money-honey-99f4d.firebaseapp.com',
  projectId: 'money-honey-99f4d',
  storageBucket: 'money-honey-99f4d.firebasestorage.app',
  messagingSenderId: '154073288283',
  appId: '1:154073288283:web:0c72f2fd2e02044c03797e',
  measurementId: 'G-P5WYHRQQ6C',
};

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;

export type FirebaseDataType =
  | 'bank_accounts'
  | 'loans'
  | 'paper_assets'
  | 'physical_assets'
  | 'stocks'
  | 'incomes'
  | 'expenses'
  | 'transfers'
  | 'projects'
  | 'goals'
  | 'policies'
  | 'birthdays'
  | 'schedules'
  | 'financial_categories'
  | 'watchlist'
  | 'paper_trading'
  | 'stock_predictions'
  | 'sanchaypatra_coupons'
  | 'net_worth_history'
  | 'dse_price_alerts'
  | 'recurring_templates'
  | 'family_members';

const STORAGE_MAP: Record<FirebaseDataType, string> = {
  bank_accounts: 'mh_user_bank_accounts',
  loans: 'mh_user_loans',
  paper_assets: 'mh_user_paper_assets',
  physical_assets: 'mh_user_assets',
  stocks: 'money_honey_user_stocks',
  incomes: 'mh_user_incomes',
  expenses: 'mh_user_expenses',
  transfers: 'mh_user_transfers',
  projects: 'mh_user_projects',
  goals: 'mh_user_goals',
  policies: 'mh_user_policies',
  birthdays: 'mh_user_birthdays',
  schedules: 'mh_user_schedules',
  financial_categories: 'mh_user_financial_categories',
  watchlist: 'money_honey_interested_stocks',
  paper_trading: 'mh_virtual_portfolio',
  stock_predictions: 'mh_stock_ai_prediction_journal',
  sanchaypatra_coupons: 'mh_sanchaypatra_coupons_status',
  net_worth_history: 'mh_net_worth_snapshots',
  dse_price_alerts: 'mh_dse_price_alerts',
  recurring_templates: 'mh_recurring_entry_templates',
  family_members: 'mh_family_vault_members',
};

const LOCAL_TS_PREFIX = 'mh_local_updated_at_';

export function markLocalCategoryUpdated(
  dataType: FirebaseDataType,
  isoTimestamp?: string
): string {
  const ts = isoTimestamp || new Date().toISOString();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(`${LOCAL_TS_PREFIX}${dataType}`, ts);
    }
  } catch (e) {}
  return ts;
}

export function getLocalCategoryUpdatedAt(dataType: FirebaseDataType): number {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(`${LOCAL_TS_PREFIX}${dataType}`);
      if (raw) {
        const ms = Date.parse(raw);
        if (!isNaN(ms)) return ms;
      }
    }
  } catch (e) {}
  return 0;
}

export function clearAllLocalCategoryTimestamps(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const dt of Object.keys(STORAGE_MAP)) {
        window.localStorage.removeItem(`${LOCAL_TS_PREFIX}${dt}`);
      }
    }
  } catch (e) {}
}

function normalizeCloudUserId(rawId: string): string {
  const clean = rawId.trim().toLowerCase();
  if (clean === 'rashed01') return 'rashed';
  return clean;
}

function resolveActiveUserId(explicitUserId?: string | null): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const isAuthed = window.localStorage.getItem('mh_session_authenticated') === 'true';
      const rawSession = window.localStorage.getItem('money_honey_user_session');
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed && parsed.id) {
          const sessionId = normalizeCloudUserId(String(parsed.id));
          if (explicitUserId && normalizeCloudUserId(explicitUserId) !== sessionId) {
            return null;
          }
          if (isAuthed || window.localStorage.getItem('money_honey_registered_users')) {
            return sessionId;
          }
        }
      }
    }
  } catch (e) {}
  return null;
}

function sanitizeBeforeCloudPush(dataType: FirebaseDataType, data: any): any {
  if (dataType === 'bank_accounts' && Array.isArray(data)) {
    return data.map((acc) => {
      if (!acc || typeof acc !== 'object') return acc;
      const copy = { ...acc };
      // NEVER upload plaintext bank app passwords to cloud Firestore
      if (copy.bankAppPassword && !isEncryptedVaultSecret(copy.bankAppPassword)) {
        copy.bankAppPassword = '';
      }
      return copy;
    });
  }
  return data;
}

async function buildAuthHeaders(userId: string): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = await getValidFirebaseIdToken(userId);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export class FirebaseCloudSync {
  /**
   * Pushes local records to Firebase Cloud Firestore under users/<userId>/data/<dataType>
   */
  public static async pushCategory(
    dataType: FirebaseDataType,
    data: any,
    userId?: string | null
  ): Promise<{ success: boolean; error?: string }> {
    // Stamp local modification timestamp immediately (even if offline or before network resolves)
    // so an in-flight or subsequent cloud pull can NEVER overwrite newer local edits with stale cloud data.
    const updatedAtIso = markLocalCategoryUpdated(dataType);

    const validUserId = resolveActiveUserId(userId);
    if (!validUserId) {
      return { success: false, error: 'Unauthenticated session — cloud sync skipped.' };
    }

    try {
      const safeData = sanitizeBeforeCloudPush(dataType, data);
      const url = `${BASE_URL}/users/${validUserId}/data/${dataType}?key=${FIREBASE_CONFIG.apiKey}`;
      const headers = await buildAuthHeaders(validUserId);
      const payload = {
        fields: {
          payloadJson: { stringValue: JSON.stringify(safeData) },
          updatedAt: { stringValue: updatedAtIso },
          ownerId: { stringValue: validUserId },
          device: { stringValue: typeof window !== 'undefined' ? 'web_pwa' : 'mobile' },
        },
      };

      const res = await fetch(url, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: errText };
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || String(err) };
    }
  }

  /**
   * Pulls remote records from Firebase Cloud Firestore to local storage for the authenticated user only
   */
  public static async pullCategory(
    dataType: FirebaseDataType,
    userId?: string | null
  ): Promise<{ success: boolean; data?: any; error?: string }> {
    const validUserId = resolveActiveUserId(userId);
    if (!validUserId) {
      return { success: false, error: 'Unauthenticated session — cloud pull blocked.' };
    }

    try {
      const headers = await buildAuthHeaders(validUserId);
      let url = `${BASE_URL}/users/${validUserId}/data/${dataType}?key=${FIREBASE_CONFIG.apiKey}`;
      let res = await fetch(url, { method: 'GET', headers });

      // Seamless legacy migration for Admin Rashed: fall back to 'rashed01' if 'rashed' doc not created yet
      if ((!res.ok || res.status === 404) && validUserId === 'rashed') {
        const legacyUrl = `${BASE_URL}/users/rashed01/data/${dataType}?key=${FIREBASE_CONFIG.apiKey}`;
        const legacyRes = await fetch(legacyUrl, { method: 'GET', headers });
        if (legacyRes.ok) {
          res = legacyRes;
        }
      }

      if (!res.ok) {
        const errText = await res.text();
        return { success: false, error: errText };
      }

      const json = await res.json();
      const stringified = json.fields?.payloadJson?.stringValue;
      const remoteUpdatedIso: string | undefined = json.fields?.updatedAt?.stringValue;
      const remoteMs = remoteUpdatedIso ? Date.parse(remoteUpdatedIso) : 0;

      if (stringified) {
        const parsed = JSON.parse(stringified);
        const localKey = STORAGE_MAP[dataType];
        if (typeof window !== 'undefined' && window.localStorage) {
          const localMs = getLocalCategoryUpdatedAt(dataType);
          const rawLocalBefore = window.localStorage.getItem(localKey);

          // Timestamp conflict guard: if local data was edited MORE RECENTLY than the cloud document
          // (e.g. user lowered Cash in Hand, ran a transfer, or edited offline), keep local data
          // and push it up instead of letting stale cloud values overwrite newer local edits!
          if (localMs > 0 && rawLocalBefore && (!remoteMs || localMs > remoteMs)) {
            try {
              const localParsed = JSON.parse(rawLocalBefore);
              this.pushCategory(dataType, localParsed, validUserId);
              return { success: true, data: localParsed };
            } catch (e) {}
          }

          if (dataType === 'bank_accounts') {
            let localAccounts = rawLocalBefore ? JSON.parse(rawLocalBefore) : [];
            if (!Array.isArray(localAccounts)) localAccounts = [];
            const remoteAccounts = Array.isArray(parsed) ? parsed : [];

            // Never let a completely empty remote list wipe out existing local accounts when remote has no timestamp
            if (remoteAccounts.length === 0 && localAccounts.length > 0 && !remoteMs) {
              this.pushCategory('bank_accounts', localAccounts, validUserId);
              return { success: true, data: localAccounts };
            }

            // Build lookup of local accounts so we preserve locally-encrypted bank passwords
            const localById = new Map<string, any>();
            localAccounts.forEach((a: any) => {
              if (a && a.id) localById.set(a.id, a);
            });

            // Remote is newer (or fresh device): trust remote balances INCLUDING legitimate ৳0 balances!
            const seenIds = new Set<string>();
            const merged: any[] = [];
            remoteAccounts.forEach((r: any) => {
              if (!r || !r.id || seenIds.has(r.id)) return;
              seenIds.add(r.id);
              const loc = localById.get(r.id);
              const resolvedBalance =
                typeof r.currentBalance === 'number' && !isNaN(r.currentBalance)
                  ? r.currentBalance
                  : typeof loc?.currentBalance === 'number' && !isNaN(loc.currentBalance)
                    ? loc.currentBalance
                    : 0;
              merged.push({
                ...(loc || {}),
                ...r,
                bankAppPassword: loc?.bankAppPassword || r.bankAppPassword || '',
                currentBalance: resolvedBalance,
              });
            });

            window.localStorage.setItem(localKey, JSON.stringify(merged));
            window.localStorage.setItem('mh_user_bank_accounts_vault_backup', JSON.stringify(merged));
            if (remoteUpdatedIso) {
              markLocalCategoryUpdated('bank_accounts', remoteUpdatedIso);
            }

            try {
              window.dispatchEvent(new CustomEvent('mh_balance_updated'));
            } catch (e) {}

            return { success: true, data: merged };
          } else {
            window.localStorage.setItem(localKey, JSON.stringify(parsed));
            if (remoteUpdatedIso) {
              markLocalCategoryUpdated(dataType, remoteUpdatedIso);
            }
            if (dataType === 'paper_assets') {
              window.localStorage.setItem('mh_paper_assets', JSON.stringify(parsed));
              try {
                window.dispatchEvent(new Event('mh_paper_assets_updated'));
              } catch (e) {}
            } else if (dataType === 'stocks') {
              try {
                window.dispatchEvent(new Event('mh_user_stocks_updated'));
              } catch (e) {}
            } else if (dataType === 'stock_predictions') {
              try {
                window.dispatchEvent(new Event('mh_stock_ai_weights_updated'));
              } catch (e) {}
            }
          }
        }
        return { success: true, data: parsed };
      }

      return { success: true, data: null };
    } catch (err: any) {
      return { success: false, error: err.message || String(err) };
    }
  }

  /**
   * Full Backup to Cloud: Syncs all local storage to Firebase Cloud for the authenticated user
   */
  public static async syncAllLocalToCloud(
    userId?: string | null
  ): Promise<{ success: boolean; syncedCount: number; errors: string[] }> {
    const validUserId = resolveActiveUserId(userId);
    if (!validUserId) {
      return { success: false, syncedCount: 0, errors: ['Not signed in'] };
    }

    let syncedCount = 0;
    const errors: string[] = [];

    for (const [dataType, key] of Object.entries(STORAGE_MAP)) {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            const res = await this.pushCategory(dataType as FirebaseDataType, parsed, validUserId);
            if (res.success) syncedCount++;
            else if (res.error) errors.push(`${dataType}: ${res.error}`);
          } catch (e: any) {
            errors.push(`${dataType}: ${e.message}`);
          }
        }
      }
    }

    return { success: errors.length === 0, syncedCount, errors };
  }

  /**
   * Full Restore from Cloud: Restores all records from Firebase Firestore for the authenticated user
   */
  public static async restoreAllFromCloud(
    userId?: string | null
  ): Promise<{ success: boolean; restoredCount: number; errors: string[] }> {
    const validUserId = resolveActiveUserId(userId);
    if (!validUserId) {
      return { success: false, restoredCount: 0, errors: ['Not signed in'] };
    }

    let restoredCount = 0;
    const errors: string[] = [];

    for (const dataType of Object.keys(STORAGE_MAP)) {
      const res = await this.pullCategory(dataType as FirebaseDataType, validUserId);
      if (res.success && res.data) {
        restoredCount++;
      } else if (res.error) {
        errors.push(`${dataType}: ${res.error}`);
      }
    }

    return { success: errors.length === 0, restoredCount, errors };
  }
}
