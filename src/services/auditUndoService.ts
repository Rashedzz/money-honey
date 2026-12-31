/**
 * auditUndoService.ts
 * Persistent Change History & Atomic 1-Tap Undo Engine for Money-Honey.
 * Captures pre-mutation snapshots of affected localStorage keys before adds/edits/deletes,
 * enabling instant undo from the floating Undo bar or full Audit History in Settings.
 */

import { FirebaseCloudSync, FirebaseDataType, markLocalCategoryUpdated } from './firebaseRest';

const KEY_TO_CLOUD_CATEGORY: Record<string, FirebaseDataType> = {
  mh_user_bank_accounts: 'bank_accounts',
  mh_user_expenses: 'expenses',
  mh_user_incomes: 'incomes',
  mh_user_transfers: 'transfers',
  mh_user_assets: 'physical_assets',
  mh_user_loans: 'loans',
  mh_user_paper_assets: 'paper_assets',
};

export interface AuditUndoEntry {
  id: string;
  timestamp: string;
  actionType:
    | 'EXPENSE_ADDED'
    | 'EXPENSE_UPDATED'
    | 'EXPENSE_REVERSED'
    | 'EXPENSE_DELETED'
    | 'INCOME_ADDED'
    | 'INCOME_UPDATED'
    | 'INCOME_REVERSED'
    | 'INCOME_DELETED'
    | 'TRANSFER_ADDED'
    | 'TRANSFER_REVERSED'
    | 'WITHDRAWAL_ADDED'
    | 'ACCOUNT_UPDATED'
    | 'ASSET_DELETED'
    | 'LOAN_DELETED'
    | 'SAVINGS_UPDATED'
    | 'BULK_IMPORT';
  summary: string;
  amount?: number;
  restored?: boolean;
  /** Snapshot of localStorage keys BEFORE the action occurred */
  beforeSnapshot: Record<string, string | null>;
}

const AUDIT_STORAGE_KEY = 'mh_audit_undo_history';
const AUDIT_EVENT = 'mh_audit_undo_updated';
const MAX_AUDIT_ENTRIES = 60;

export const CORE_FINANCIAL_KEYS = [
  'mh_user_bank_accounts',
  'mh_user_bank_accounts_vault_backup',
  'mh_user_expenses',
  'mh_user_incomes',
  'mh_user_transfers',
  'mh_user_assets',
  'mh_user_loans',
  'mh_user_paper_assets',
  'mh_paper_assets',
];

function captureKeys(keys: string[]): Record<string, string | null> {
  const snap: Record<string, string | null> = {};
  if (typeof window === 'undefined' || !window.localStorage) return snap;
  for (const k of keys) {
    snap[k] = window.localStorage.getItem(k);
  }
  return snap;
}

export class AuditUndoService {
  public static getHistory(): AuditUndoEntry[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch (e) {}
    return [];
  }

  private static saveHistory(entries: AuditUndoEntry[]): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          AUDIT_STORAGE_KEY,
          JSON.stringify(entries.slice(0, MAX_AUDIT_ENTRIES))
        );
        window.dispatchEvent(new CustomEvent(AUDIT_EVENT));
      }
    } catch (e) {}
  }

  /**
   * Call BEFORE mutating storage to capture an atomic rollback checkpoint.
   */
  public static captureCheckpoint(
    keys: string[] = CORE_FINANCIAL_KEYS
  ): Record<string, string | null> {
    return captureKeys(keys);
  }

  /**
   * Records a completed action along with its pre-action rollback snapshot.
   */
  public static recordAction(params: {
    actionType: AuditUndoEntry['actionType'];
    summary: string;
    amount?: number;
    beforeSnapshot: Record<string, string | null>;
  }): AuditUndoEntry {
    const entry: AuditUndoEntry = {
      id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: new Date().toISOString(),
      actionType: params.actionType,
      summary: params.summary,
      amount: params.amount,
      restored: false,
      beforeSnapshot: params.beforeSnapshot,
    };

    const current = this.getHistory();
    this.saveHistory([entry, ...current]);
    return entry;
  }

  /**
   * Atomically rolls back a specific audit entry (defaults to the most recent unrestored entry).
   */
  public static undoEntry(entryId?: string): { success: boolean; message: string } {
    const history = this.getHistory();
    const target = entryId
      ? history.find((e) => e.id === entryId && !e.restored)
      : history.find((e) => !e.restored);

    if (!target) {
      return { success: false, message: 'Nothing left to undo.' };
    }

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        for (const [k, v] of Object.entries(target.beforeSnapshot)) {
          if (v === null) {
            window.localStorage.removeItem(k);
          } else {
            window.localStorage.setItem(k, v);
          }
          const cloudCat = KEY_TO_CLOUD_CATEGORY[k];
          if (cloudCat) {
            markLocalCategoryUpdated(cloudCat);
            if (v !== null) {
              try {
                FirebaseCloudSync.pushCategory(cloudCat, JSON.parse(v));
              } catch (e) {}
            }
          }
        }
        const updated = history.map((e) =>
          e.id === target.id ? { ...e, restored: true } : e
        );
        this.saveHistory(updated);

        // Notify all stores & UI screens to reload cleanly
        window.dispatchEvent(new Event('mh_balance_updated'));
        window.dispatchEvent(new Event('mh_paper_assets_updated'));
        window.dispatchEvent(new Event('mh_user_switched'));
      }
      return { success: true, message: `Undid: ${target.summary}` };
    } catch (e: any) {
      return { success: false, message: e?.message || 'Undo failed.' };
    }
  }

  public static subscribe(callback: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const handler = () => callback();
    window.addEventListener(AUDIT_EVENT, handler);
    return () => window.removeEventListener(AUDIT_EVENT, handler);
  }
}
