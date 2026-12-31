/**
 * Money-Honey Transaction & Double-Entry Balance Manager
 * Handles:
 * 1. Regular Expenses linked to Bank Account or Cash in Hand (automatic deduction)
 * 2. Cash Withdrawal (ATM / Bank -> Cash in Hand)
 * 3. Bank-to-Bank / MFS Transfers (double-entry debit & credit)
 * 4. Income & Salary crediting to Bank Account or Cash in Hand
 * 5. Physical Cash in Hand as a first-class permanent account
 * 6. Real-time balance event bus for instant UI reactivity across all screens
 */

import { FirebaseSyncService } from './firebaseSync';
import { markLocalCategoryUpdated } from './firebaseRest';
import { AuditUndoService } from './auditUndoService';

export interface BankAccountItem {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  routingNumber?: string;
  accountType: 'Savings' | 'Current' | 'Salary' | 'MFS Wallet' | 'Physical Cash';
  currentBalance: number;
  branch?: string;
  address?: string;
  bankAppId?: string;
  bankAppPassword?: string;
  color: string;
}

export interface ExpenseItem {
  id: string;
  category: 'Asset Expense' | 'Household & Living' | 'Debt Service EMI' | 'Personal / Discretionary' | string;
  linkedAssetId?: string;
  projectId?: string;
  title: string;
  amount: number;
  date: string;
  paymentMethod: string;
  accountId?: string;
  notes?: string;
  receiptImageUri?: string;
  splitGroupId?: string;
}

export interface IncomeItem {
  id: string;
  title: string;
  amount: number;
  category: string;
  date: string;
  accountId?: string;
  destinationAccount?: string;
  projectId?: string;
  notes?: string;
  receiptImageUri?: string;
}

export interface TransferRecord {
  id: string;
  type: 'transfer' | 'withdrawal';
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  amount: number;
  fee?: number;
  date: string;
  notes?: string;
}

export interface AccountTransactionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: string;
  type: 'credit' | 'debit';
  amount: number;
  sourceOrDest?: string;
  notes?: string;
}

export interface CashFlowDataPoint {
  label: string;
  credit: number;
  debit: number;
  net: number;
}

export interface AccountPeriodicStats {
  periodLabel: string;
  totalCredits: number;
  totalDebits: number;
  netFlow: number;
  creditCount: number;
  debitCount: number;
  chartData: CashFlowDataPoint[];
  transactions: AccountTransactionRecord[];
}

export const BANK_STORAGE_KEY = 'mh_user_bank_accounts';
export const EXPENSES_STORAGE_KEY = 'mh_user_expenses';
export const INCOMES_STORAGE_KEY = 'mh_user_incomes';
export const TRANSFERS_STORAGE_KEY = 'mh_user_transfers';
export const CASH_IN_HAND_ID = 'ACC-CASH-IN-HAND';

export const defaultCashInHandAccount: BankAccountItem = {
  id: CASH_IN_HAND_ID,
  bankName: 'Cash in Hand',
  accountName: 'Physical Cash Wallet',
  accountNumber: 'CASH-VAULT',
  accountType: 'Physical Cash',
  currentBalance: 45000,
  branch: 'Physical Wallet',
  color: '#10B981',
};

export const defaultSonaliBankAccount: BankAccountItem = {
  id: 'ACC-SONALI-01',
  bankName: 'Sonali Bank PLC',
  accountName: 'Sonali Bank Savings Account',
  accountNumber: 'SONALI-0102030405',
  routingNumber: '200270154',
  accountType: 'Savings',
  currentBalance: 250000,
  branch: 'Principal Branch, Motijheel, Dhaka',
  address: 'Motijheel C/A, Dhaka-1000',
  color: '#0284C7',
};

// Event bus for real-time reactivity across all screens
const BALANCE_UPDATE_EVENT = 'mh_balance_updated';
const subscribers = new Set<() => void>();

export const notifyBalanceChanged = () => {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(BALANCE_UPDATE_EVENT));
    } catch (e) {}
  }
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch (e) {}
  });
};

export const subscribeToBalanceUpdates = (callback: () => void): (() => void) => {
  subscribers.add(callback);
  if (typeof window !== 'undefined') {
    const handler = () => callback();
    window.addEventListener(BALANCE_UPDATE_EVENT, handler);
    return () => {
      subscribers.delete(callback);
      window.removeEventListener(BALANCE_UPDATE_EVENT, handler);
    };
  }
  return () => {
    subscribers.delete(callback);
  };
};

export class TransactionManager {
  /**
   * Reads raw bank accounts from local storage
   */
  public static getRawAccounts(): BankAccountItem[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(BANK_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {}
    return [];
  }

  /**
   * Saves accounts list to storage, vault backup, timestamps local edit, and triggers cloud sync
   */
  public static saveAccounts(accounts: BankAccountItem[], userId?: string): void {
    try {
      // Deduplicate by account id (keeping first occurrence) and normalize numeric balances
      const seen = new Set<string>();
      const normalized: BankAccountItem[] = [];
      for (const acc of accounts) {
        if (!acc || !acc.id || seen.has(acc.id)) continue;
        seen.add(acc.id);
        const numBal = Number(acc.currentBalance);
        normalized.push({
          ...acc,
          currentBalance: isNaN(numBal) ? 0 : Math.max(0, numBal),
        });
      }

      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(normalized));
        window.localStorage.setItem('mh_user_bank_accounts_vault_backup', JSON.stringify(normalized));
        if (normalized.length > 0) {
          window.localStorage.setItem('mh_owner_accounts_seeded', 'true');
        }
      }
      markLocalCategoryUpdated('bank_accounts');
      FirebaseSyncService.pushCategory(userId, 'bank_accounts', normalized);
      notifyBalanceChanged();
    } catch (e) {}
  }

  private static isOwnerAccountSession(): boolean {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (window.localStorage.getItem('mh_fresh_slate_user') === 'true') {
          return false;
        }
        const rawSession = window.localStorage.getItem('money_honey_user_session');
        if (rawSession) {
          const parsed = JSON.parse(rawSession);
          const id = parsed ? String(parsed.id).trim().toLowerCase() : '';
          return id === 'rashed' || id === 'rashed01';
        }
      }
    } catch (e) {}
    return false;
  }

  /**
   * Returns accounts for the current user.
   * For new/other users, only a ৳0 Cash in Hand wallet is provided until they add their own banks.
   * For owner 'rashed', preserves user-edited balances faithfully (including ৳0 balances after transfers or manual edits!)
   * and ONLY seeds default accounts on first-ever empty vault initialization.
   */
  public static getAccountsWithCash(): BankAccountItem[] {
    let rawList = this.getRawAccounts();
    // Deduplicate by id if any duplicate entries ever existed
    const seen = new Set<string>();
    let list: BankAccountItem[] = [];
    for (const a of rawList) {
      if (!a || !a.id || seen.has(a.id)) continue;
      seen.add(a.id);
      list.push(a);
    }

    const isOwner = this.isOwnerAccountSession();

    if (!isOwner) {
      const hasCash = list.some(
        (a) => a.id === CASH_IN_HAND_ID || a.accountType === 'Physical Cash'
      );
      if (!hasCash) {
        const emptyCash: BankAccountItem = {
          id: CASH_IN_HAND_ID,
          bankName: 'Cash in Hand',
          accountName: 'Physical Cash Wallet',
          accountNumber: 'CASH-VAULT',
          accountType: 'Physical Cash',
          currentBalance: 0,
          branch: 'Physical Wallet',
          color: '#10B981',
        };
        list = [emptyCash, ...list];
      }
      return list;
    }

    // Owner ('rashed') session: ONLY recover from vault backup if storage is genuinely EMPTY (length === 0).
    // NEVER overwrite accounts when list.length > 0 just because a balance was legitimately reduced to ৳0!
    if (list.length === 0) {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const rawVault = window.localStorage.getItem('mh_user_bank_accounts_vault_backup');
          if (rawVault) {
            const parsedVault = JSON.parse(rawVault);
            if (Array.isArray(parsedVault) && parsedVault.length > 0) {
              list = parsedVault;
              window.localStorage.setItem(BANK_STORAGE_KEY, JSON.stringify(list));
            }
          }
        }
      } catch (e) {}
    }

    let changed = false;
    const alreadySeeded =
      typeof window !== 'undefined' &&
      window.localStorage &&
      window.localStorage.getItem('mh_owner_accounts_seeded') === 'true';

    // First-ever empty owner vault initialization ONLY
    if (list.length === 0 && !alreadySeeded) {
      list = [{ ...defaultCashInHandAccount }, { ...defaultSonaliBankAccount }];
      changed = true;
    } else {
      // Ensure Cash in Hand wallet exists (with ৳0 if adding to an already-populated vault, NEVER inventing ৳45,000!)
      const hasCash = list.some(
        (a) => a.id === CASH_IN_HAND_ID || a.accountType === 'Physical Cash'
      );
      if (!hasCash) {
        const emptyCash: BankAccountItem = {
          ...defaultCashInHandAccount,
          currentBalance: 0,
        };
        list = [emptyCash, ...list];
        changed = true;
      }
    }

    if (changed) {
      this.saveAccounts(list);
    }
    return list;
  }

  /**
   * Get Cash in Hand account specifically
   */
  public static getCashInHandAccount(): BankAccountItem {
    const accounts = this.getAccountsWithCash();
    return (
      accounts.find((a) => a.id === CASH_IN_HAND_ID || a.accountType === 'Physical Cash') ||
      defaultCashInHandAccount
    );
  }

  /**
   * Reads stored expenses
   */
  public static getStoredExpenses(): ExpenseItem[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(EXPENSES_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            // Filter out any legacy hardcoded demo expenses
            const clean = parsed.filter(
              (e: any) =>
                !e.id?.startsWith('EXP-0') &&
                e.title !== 'City Bank Home Loan EMI' &&
                e.title !== 'Monthly Groceries & Kitchen Supplies' &&
                e.title !== 'Eastern Bank Vehicle Auto Loan EMI' &&
                e.title !== 'Gulshan Flat Building Service Charge & Maintenance' &&
                e.title !== 'Electricity, Gas & High-Speed Internet Bills' &&
                e.title !== 'Toyota Harrier Oil Change, Fuel & Octane' &&
                e.title !== 'Purbachal Land Boundary Guarding & Municipality Tax' &&
                e.title !== 'Family Weekend Dining & Outing'
            );
            if (clean.length !== parsed.length) {
              window.localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(clean));
            }
            return clean;
          }
        }
      }
    } catch (e) {}
    return [];
  }

  /**
   * Saves expenses list to storage and cloud
   */
  public static saveExpenses(expenses: ExpenseItem[], userId?: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(expenses));
      }
      markLocalCategoryUpdated('expenses');
      FirebaseSyncService.pushCategory(userId, 'expenses', expenses);
      notifyBalanceChanged();
    } catch (e) {}
  }

  /**
   * Reads stored incomes
   */
  public static getStoredIncomes(): IncomeItem[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(INCOMES_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {}
    return [];
  }

  /**
   * Saves incomes list to storage and cloud
   */
  public static saveIncomes(incomes: IncomeItem[], userId?: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(INCOMES_STORAGE_KEY, JSON.stringify(incomes));
      }
      markLocalCategoryUpdated('incomes');
      FirebaseSyncService.pushCategory(userId, 'incomes', incomes);
      notifyBalanceChanged();
    } catch (e) {}
  }

  /**
   * Reads stored transfers & withdrawals history
   */
  public static getStoredTransfers(): TransferRecord[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(TRANSFERS_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {}
    return [];
  }

  public static saveTransfers(transfers: TransferRecord[], userId?: string): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(TRANSFERS_STORAGE_KEY, JSON.stringify(transfers));
      }
      markLocalCategoryUpdated('transfers');
      FirebaseSyncService.pushCategory(userId, 'transfers', transfers);
      notifyBalanceChanged();
    } catch (e) {}
  }

  /**
   * 1. RECORD EXPENSE
   * Automatically deducts from the selected bank account or Cash in Hand balance!
   */
  public static recordExpense(params: {
    title: string;
    amount: number;
    category?: string;
    accountId?: string;
    date?: string;
    linkedAssetId?: string;
    projectId?: string;
    notes?: string;
    receiptImageUri?: string;
    splitGroupId?: string;
    userId?: string;
    skipAudit?: boolean;
  }): { expense: ExpenseItem; updatedAccounts: BankAccountItem[] } {
    const beforeSnapshot = params.skipAudit ? null : AuditUndoService.captureCheckpoint();
    const {
      title,
      amount,
      category = 'Household & Living',
      accountId,
      date = new Date().toISOString().split('T')[0],
      linkedAssetId,
      projectId,
      notes,
      receiptImageUri,
      splitGroupId,
      userId,
    } = params;

    const accounts = this.getAccountsWithCash();
    let paymentMethod = 'Physical Cash';
    let targetAccountId = accountId;

    // Find account to deduct from
    let updatedAccounts = accounts;
    if (targetAccountId) {
      const acc = accounts.find((a) => a.id === targetAccountId);
      if (acc) {
        paymentMethod = acc.bankName;
        updatedAccounts = accounts.map((a) =>
          a.id === targetAccountId
            ? { ...a, currentBalance: Math.max(0, (a.currentBalance || 0) - amount) }
            : a
        );
      }
    } else {
      // Default to Cash in Hand if no account specified
      const cashAcc = this.getCashInHandAccount();
      targetAccountId = cashAcc.id;
      paymentMethod = 'Cash in Hand';
      updatedAccounts = accounts.map((a) =>
        a.id === cashAcc.id
          ? { ...a, currentBalance: Math.max(0, (a.currentBalance || 0) - amount) }
          : a
      );
    }

    const newExpense: ExpenseItem = {
      id: `EXP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: title.trim(),
      amount,
      category,
      date,
      paymentMethod,
      accountId: targetAccountId,
      linkedAssetId,
      projectId,
      notes,
      receiptImageUri,
      splitGroupId,
    };

    const existingExpenses = this.getStoredExpenses();
    const updatedExpenses = [newExpense, ...existingExpenses];

    // Save changes
    this.saveAccounts(updatedAccounts, userId);
    this.saveExpenses(updatedExpenses, userId);

    if (beforeSnapshot) {
      AuditUndoService.recordAction({
        actionType: 'EXPENSE_ADDED',
        summary: `Added expense "${newExpense.title}" (৳${amount.toLocaleString('en-IN')})`,
        amount,
        beforeSnapshot,
      });
    }

    return { expense: newExpense, updatedAccounts };
  }

  /**
   * 2. RECORD INCOME / SALARY
   * Credits the selected bank account or Cash in Hand balance!
   */
  public static recordIncome(params: {
    title: string;
    amount: number;
    category?: string;
    accountId?: string;
    date?: string;
    projectId?: string;
    notes?: string;
    receiptImageUri?: string;
    userId?: string;
    skipAudit?: boolean;
  }): { income: IncomeItem; updatedAccounts: BankAccountItem[] } {
    const beforeSnapshot = params.skipAudit ? null : AuditUndoService.captureCheckpoint();
    const {
      title,
      amount,
      category = 'Salary',
      accountId,
      date = new Date().toISOString().split('T')[0],
      projectId,
      notes,
      receiptImageUri,
      userId,
    } = params;

    const accounts = this.getAccountsWithCash();
    let destinationAccount = 'Cash in Hand';
    let targetAccountId = accountId;

    let updatedAccounts = accounts;
    if (targetAccountId) {
      const acc = accounts.find((a) => a.id === targetAccountId);
      if (acc) {
        destinationAccount = acc.bankName;
        updatedAccounts = accounts.map((a) =>
          a.id === targetAccountId
            ? { ...a, currentBalance: (a.currentBalance || 0) + amount }
            : a
        );
      }
    } else {
      const cashAcc = this.getCashInHandAccount();
      targetAccountId = cashAcc.id;
      destinationAccount = 'Cash in Hand';
      updatedAccounts = accounts.map((a) =>
        a.id === cashAcc.id
          ? { ...a, currentBalance: (a.currentBalance || 0) + amount }
          : a
      );
    }

    const newIncome: IncomeItem = {
      id: `INC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: title.trim(),
      amount,
      category,
      date,
      accountId: targetAccountId,
      destinationAccount,
      projectId,
      notes,
      receiptImageUri,
    };

    const existingIncomes = this.getStoredIncomes();
    const updatedIncomes = [newIncome, ...existingIncomes];

    this.saveAccounts(updatedAccounts, userId);
    this.saveIncomes(updatedIncomes, userId);

    if (beforeSnapshot) {
      AuditUndoService.recordAction({
        actionType: 'INCOME_ADDED',
        summary: `Added income "${newIncome.title}" (+৳${amount.toLocaleString('en-IN')})`,
        amount,
        beforeSnapshot,
      });
    }

    return { income: newIncome, updatedAccounts };
  }

  /**
   * 3. RECORD CASH WITHDRAWAL (Bank -> Cash in Hand)
   * Deducts from Bank Account and adds to Cash in Hand!
   */
  public static recordCashWithdrawal(params: {
    fromBankId: string;
    amount: number;
    date?: string;
    notes?: string;
    userId?: string;
  }): { success: boolean; message: string; record?: TransferRecord } {
    const {
      fromBankId,
      amount,
      date = new Date().toISOString().split('T')[0],
      notes = 'ATM / Branch Cash Withdrawal',
      userId,
    } = params;

    if (amount <= 0) {
      return { success: false, message: 'Withdrawal amount must be greater than 0.' };
    }

    const accounts = this.getAccountsWithCash();
    const sourceBank = accounts.find((a) => a.id === fromBankId);
    if (!sourceBank) {
      return { success: false, message: 'Source bank account not found.' };
    }

    const cashAcc = this.getCashInHandAccount();
    if (sourceBank.id === cashAcc.id) {
      return { success: false, message: 'Source account cannot be Cash in Hand.' };
    }

    const sourceBal = Number(sourceBank.currentBalance) || 0;
    if (sourceBal < amount) {
      return {
        success: false,
        message: `Insufficient balance in ${sourceBank.bankName} (Available: ৳${sourceBal.toLocaleString('en-IN')}). Lower the withdrawal amount or update ${sourceBank.bankName}'s balance first so total money stays accurate.`,
      };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();

    // Strict double-entry conservation: deduct exact amount from source bank, add exact amount to Cash in Hand
    const updatedAccounts = accounts.map((a) => {
      if (a.id === sourceBank.id) {
        return { ...a, currentBalance: sourceBal - amount };
      }
      if (a.id === cashAcc.id) {
        return { ...a, currentBalance: (Number(a.currentBalance) || 0) + amount };
      }
      return a;
    });

    const transferRecord: TransferRecord = {
      id: `WTH-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      type: 'withdrawal',
      fromAccountId: sourceBank.id,
      fromAccountName: sourceBank.bankName,
      toAccountId: cashAcc.id,
      toAccountName: 'Cash in Hand',
      amount,
      date,
      notes,
    };

    const transfers = this.getStoredTransfers();
    this.saveTransfers([transferRecord, ...transfers], userId);
    this.saveAccounts(updatedAccounts, userId);

    AuditUndoService.recordAction({
      actionType: 'WITHDRAWAL_ADDED',
      summary: `Withdrew ৳${amount.toLocaleString('en-IN')} from ${sourceBank.bankName} to Cash in Hand`,
      amount,
      beforeSnapshot,
    });

    return {
      success: true,
      message: `৳ ${amount.toLocaleString('en-IN')} withdrawn from ${sourceBank.bankName} into Cash in Hand.`,
      record: transferRecord,
    };
  }

  /**
   * 4. RECORD BANK-TO-BANK / CASH-TO-BANK / MFS TRANSFER
   * Strictly enforces double-entry conservation: Total Liquid Money stays IDENTICAL (minus any explicit fee).
   */
  public static recordTransfer(params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    fee?: number;
    date?: string;
    notes?: string;
    userId?: string;
  }): { success: boolean; message: string; record?: TransferRecord } {
    const {
      fromAccountId,
      toAccountId,
      amount,
      fee = 0,
      date = new Date().toISOString().split('T')[0],
      notes = 'Inter-Bank / MFS Transfer',
      userId,
    } = params;

    if (fromAccountId === toAccountId) {
      return { success: false, message: 'Source and destination accounts must be different.' };
    }

    if (amount <= 0) {
      return { success: false, message: 'Transfer amount must be greater than 0.' };
    }

    if (fee < 0) {
      return { success: false, message: 'Transfer fee cannot be negative.' };
    }

    const accounts = this.getAccountsWithCash();
    const source = accounts.find((a) => a.id === fromAccountId);
    const dest = accounts.find((a) => a.id === toAccountId);

    if (!source || !dest) {
      return { success: false, message: 'Source or destination account not found.' };
    }

    const sourceBal = Number(source.currentBalance) || 0;
    const totalDeduction = amount + fee;

    // Prevent silent overdraft that would clamp source at 0 while crediting full amount to destination (inflating total money!)
    if (sourceBal < totalDeduction) {
      return {
        success: false,
        message: `Insufficient balance in ${source.bankName} (Available: ৳${sourceBal.toLocaleString('en-IN')}, Needed: ৳${totalDeduction.toLocaleString('en-IN')}). Update ${source.bankName}'s balance or lower the transfer amount so total money stays accurate.`,
      };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();

    // Strict double-entry conservation: exact debit from source, exact credit to dest
    const updatedAccounts = accounts.map((a) => {
      if (a.id === fromAccountId) {
        return { ...a, currentBalance: sourceBal - totalDeduction };
      }
      if (a.id === toAccountId) {
        return { ...a, currentBalance: (Number(a.currentBalance) || 0) + amount };
      }
      return a;
    });

    const transferRecord: TransferRecord = {
      id: `TRF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      type: 'transfer',
      fromAccountId: source.id,
      fromAccountName: source.bankName,
      toAccountId: dest.id,
      toAccountName: dest.bankName,
      amount,
      fee,
      date,
      notes,
    };

    const transfers = this.getStoredTransfers();
    this.saveTransfers([transferRecord, ...transfers], userId);

    // If fee exists, also record an expense for bank charge
    if (fee > 0) {
      const feeExpense: ExpenseItem = {
        id: `EXP-FEE-${Date.now()}`,
        title: `Transfer Fee (${source.bankName} to ${dest.bankName})`,
        amount: fee,
        category: 'Personal / Discretionary',
        date,
        paymentMethod: source.bankName,
        accountId: source.id,
        notes: `Bank fee for transfer of ৳${amount.toLocaleString('en-IN')}`,
      };
      const existingExpenses = this.getStoredExpenses();
      this.saveExpenses([feeExpense, ...existingExpenses], userId);
    }

    this.saveAccounts(updatedAccounts, userId);

    AuditUndoService.recordAction({
      actionType: 'TRANSFER_ADDED',
      summary: `Transferred ৳${amount.toLocaleString('en-IN')} from ${source.bankName} → ${dest.bankName}`,
      amount,
      beforeSnapshot,
    });

    return {
      success: true,
      message: `৳ ${amount.toLocaleString('en-IN')} transferred from ${source.bankName} to ${dest.bankName} (Total Liquid Money unchanged${fee > 0 ? ` minus ৳${fee.toLocaleString('en-IN')} fee` : ''}).`,
      record: transferRecord,
    };
  }

  /**
   * DELETE EXPENSE
   * Allows deleting an expense and optionally restoring the balance to the source account
   */
  public static deleteExpense(
    expenseId: string,
    restoreBalance: boolean = true,
    userId?: string
  ): void {
    const expenses = this.getStoredExpenses();
    const target = expenses.find((e) => e.id === expenseId);
    if (!target) return;

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const updatedExpenses = expenses.filter((e) => e.id !== expenseId);
    this.saveExpenses(updatedExpenses, userId);

    if (restoreBalance && target.accountId) {
      const accounts = this.getAccountsWithCash();
      const updatedAccounts = accounts.map((a) =>
        a.id === target.accountId
          ? { ...a, currentBalance: (a.currentBalance || 0) + target.amount }
          : a
      );
      this.saveAccounts(updatedAccounts, userId);
    }

    AuditUndoService.recordAction({
      actionType: 'EXPENSE_DELETED',
      summary: `Deleted expense "${target.title}" (৳${target.amount.toLocaleString('en-IN')})`,
      amount: target.amount,
      beforeSnapshot,
    });
  }

  /**
   * DELETE INCOME
   * Allows deleting an income and optionally deducting the balance from the account
   */
  public static deleteIncome(
    incomeId: string,
    deductBalance: boolean = true,
    userId?: string
  ): void {
    const incomes = this.getStoredIncomes();
    const target = incomes.find((i) => i.id === incomeId);
    if (!target) return;

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const updatedIncomes = incomes.filter((i) => i.id !== incomeId);
    this.saveIncomes(updatedIncomes, userId);

    if (deductBalance && target.accountId) {
      const accounts = this.getAccountsWithCash();
      const updatedAccounts = accounts.map((a) =>
        a.id === target.accountId
          ? { ...a, currentBalance: Math.max(0, (a.currentBalance || 0) - target.amount) }
          : a
      );
      this.saveAccounts(updatedAccounts, userId);
    }

    AuditUndoService.recordAction({
      actionType: 'INCOME_DELETED',
      summary: `Deleted income "${target.title}" (৳${target.amount.toLocaleString('en-IN')})`,
      amount: target.amount,
      beforeSnapshot,
    });
  }

  /**
   * UPDATE EXPENSE (Atomic Double-Entry Balance Adjustment)
   * Refunds old amount to old account and deducts updated amount from new/selected account.
   */
  public static updateExpense(
    expenseId: string,
    updates: {
      title?: string;
      amount?: number;
      category?: string;
      accountId?: string;
      date?: string;
      notes?: string;
      receiptImageUri?: string;
    },
    userId?: string
  ): { success: boolean; message: string; expense?: ExpenseItem } {
    const expenses = this.getStoredExpenses();
    const oldExp = expenses.find((e) => e.id === expenseId);
    if (!oldExp) {
      return { success: false, message: 'Expense entry not found.' };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const accounts = this.getAccountsWithCash();

    // Resolve old account (by accountId or paymentMethod name fallback)
    const oldAcc =
      accounts.find((a) => a.id === oldExp.accountId) ||
      accounts.find(
        (a) =>
          oldExp.paymentMethod &&
          a.bankName.toLowerCase() === oldExp.paymentMethod.toLowerCase()
      ) ||
      this.getCashInHandAccount();

    const newAmount =
      updates.amount !== undefined && updates.amount > 0
        ? updates.amount
        : oldExp.amount;
    const newAccountId = updates.accountId || oldAcc.id;
    const newAcc =
      accounts.find((a) => a.id === newAccountId) || this.getCashInHandAccount();

    // Step 1: Refund old amount to oldAcc, Step 2: Deduct newAmount from newAcc
    const updatedAccounts = accounts.map((a) => {
      let bal = a.currentBalance || 0;
      if (a.id === oldAcc.id) {
        bal += Number(oldExp.amount) || 0;
      }
      if (a.id === newAcc.id) {
        bal = Math.max(0, bal - newAmount);
      }
      return bal !== a.currentBalance ? { ...a, currentBalance: bal } : a;
    });

    const updatedExp: ExpenseItem = {
      ...oldExp,
      title: updates.title !== undefined ? updates.title.trim() || oldExp.title : oldExp.title,
      amount: newAmount,
      category: updates.category !== undefined ? updates.category : oldExp.category,
      accountId: newAcc.id,
      paymentMethod: newAcc.bankName,
      date: updates.date !== undefined ? updates.date : oldExp.date,
      notes: updates.notes !== undefined ? updates.notes : oldExp.notes,
      receiptImageUri:
        updates.receiptImageUri !== undefined
          ? updates.receiptImageUri
          : oldExp.receiptImageUri,
    };

    const updatedExpenses = expenses.map((e) => (e.id === expenseId ? updatedExp : e));
    this.saveAccounts(updatedAccounts, userId);
    this.saveExpenses(updatedExpenses, userId);

    AuditUndoService.recordAction({
      actionType: 'EXPENSE_UPDATED',
      summary: `Edited expense "${updatedExp.title}" (৳${newAmount.toLocaleString('en-IN')})`,
      amount: newAmount,
      beforeSnapshot,
    });

    return {
      success: true,
      message: `Expense updated: "${updatedExp.title}" (৳${newAmount.toLocaleString('en-IN')} via ${newAcc.bankName})`,
      expense: updatedExp,
    };
  }

  /**
   * REVERSE EXPENSE (1-Tap Mistake Reversal & Full Balance Refund)
   * Immediately returns the spent Taka back into the source Bank or Cash in Hand account.
   */
  public static reverseExpense(
    expenseId: string,
    userId?: string
  ): { success: boolean; message: string; refundedAmount: number; accountName: string } {
    const expenses = this.getStoredExpenses();
    const target = expenses.find((e) => e.id === expenseId);
    if (!target) {
      return {
        success: false,
        message: 'Expense entry not found.',
        refundedAmount: 0,
        accountName: '',
      };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const accounts = this.getAccountsWithCash();
    const matchedAcc =
      accounts.find((a) => a.id === target.accountId) ||
      accounts.find(
        (a) =>
          target.paymentMethod &&
          a.bankName.toLowerCase() === target.paymentMethod.toLowerCase()
      ) ||
      this.getCashInHandAccount();

    const amt = Number(target.amount) || 0;
    const updatedAccounts = accounts.map((a) =>
      a.id === matchedAcc.id
        ? { ...a, currentBalance: (a.currentBalance || 0) + amt }
        : a
    );
    const updatedExpenses = expenses.filter((e) => e.id !== expenseId);

    this.saveAccounts(updatedAccounts, userId);
    this.saveExpenses(updatedExpenses, userId);

    AuditUndoService.recordAction({
      actionType: 'EXPENSE_REVERSED',
      summary: `Reversed expense "${target.title}" (+৳${amt.toLocaleString('en-IN')} returned to ${matchedAcc.bankName})`,
      amount: amt,
      beforeSnapshot,
    });

    return {
      success: true,
      refundedAmount: amt,
      accountName: matchedAcc.bankName,
      message: `Reversed "${target.title}" — +৳${amt.toLocaleString('en-IN')} returned to ${matchedAcc.bankName}`,
    };
  }

  /**
   * UPDATE INCOME (Atomic Double-Entry Balance Adjustment)
   * Deducts old credited amount from old account and credits updated amount to new/selected account.
   */
  public static updateIncome(
    incomeId: string,
    updates: {
      title?: string;
      amount?: number;
      category?: string;
      accountId?: string;
      date?: string;
      notes?: string;
      receiptImageUri?: string;
    },
    userId?: string
  ): { success: boolean; message: string; income?: IncomeItem } {
    const incomes = this.getStoredIncomes();
    const oldInc = incomes.find((i) => i.id === incomeId);
    if (!oldInc) {
      return { success: false, message: 'Income entry not found.' };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const accounts = this.getAccountsWithCash();
    const oldAcc =
      accounts.find((a) => a.id === oldInc.accountId) ||
      accounts.find(
        (a) =>
          oldInc.destinationAccount &&
          a.bankName.toLowerCase() === oldInc.destinationAccount.toLowerCase()
      ) ||
      this.getCashInHandAccount();

    const newAmount =
      updates.amount !== undefined && updates.amount > 0
        ? updates.amount
        : oldInc.amount;
    const newAccountId = updates.accountId || oldAcc.id;
    const newAcc =
      accounts.find((a) => a.id === newAccountId) || this.getCashInHandAccount();

    const updatedAccounts = accounts.map((a) => {
      let bal = a.currentBalance || 0;
      if (a.id === oldAcc.id) {
        bal = Math.max(0, bal - (Number(oldInc.amount) || 0));
      }
      if (a.id === newAcc.id) {
        bal += newAmount;
      }
      return bal !== a.currentBalance ? { ...a, currentBalance: bal } : a;
    });

    const updatedInc: IncomeItem = {
      ...oldInc,
      title: updates.title !== undefined ? updates.title.trim() || oldInc.title : oldInc.title,
      amount: newAmount,
      category: updates.category !== undefined ? updates.category : oldInc.category,
      accountId: newAcc.id,
      destinationAccount: newAcc.bankName,
      date: updates.date !== undefined ? updates.date : oldInc.date,
      notes: updates.notes !== undefined ? updates.notes : oldInc.notes,
      receiptImageUri:
        updates.receiptImageUri !== undefined
          ? updates.receiptImageUri
          : oldInc.receiptImageUri,
    };

    const updatedIncomes = incomes.map((i) => (i.id === incomeId ? updatedInc : i));
    this.saveAccounts(updatedAccounts, userId);
    this.saveIncomes(updatedIncomes, userId);

    AuditUndoService.recordAction({
      actionType: 'INCOME_UPDATED',
      summary: `Edited income "${updatedInc.title}" (+৳${newAmount.toLocaleString('en-IN')})`,
      amount: newAmount,
      beforeSnapshot,
    });

    return {
      success: true,
      message: `Income updated: "${updatedInc.title}" (+৳${newAmount.toLocaleString('en-IN')} in ${newAcc.bankName})`,
      income: updatedInc,
    };
  }

  /**
   * REVERSE INCOME (1-Tap Mistake Reversal & Balance Deduction)
   * Deducts mistaken income credit from the destination Bank or Cash in Hand account.
   */
  public static reverseIncome(
    incomeId: string,
    userId?: string
  ): { success: boolean; message: string; reversedAmount: number; accountName: string } {
    const incomes = this.getStoredIncomes();
    const target = incomes.find((i) => i.id === incomeId);
    if (!target) {
      return {
        success: false,
        message: 'Income entry not found.',
        reversedAmount: 0,
        accountName: '',
      };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const accounts = this.getAccountsWithCash();
    const matchedAcc =
      accounts.find((a) => a.id === target.accountId) ||
      accounts.find(
        (a) =>
          target.destinationAccount &&
          a.bankName.toLowerCase() === target.destinationAccount.toLowerCase()
      ) ||
      this.getCashInHandAccount();

    const amt = Number(target.amount) || 0;
    const updatedAccounts = accounts.map((a) =>
      a.id === matchedAcc.id
        ? { ...a, currentBalance: Math.max(0, (a.currentBalance || 0) - amt) }
        : a
    );
    const updatedIncomes = incomes.filter((i) => i.id !== incomeId);

    this.saveAccounts(updatedAccounts, userId);
    this.saveIncomes(updatedIncomes, userId);

    AuditUndoService.recordAction({
      actionType: 'INCOME_REVERSED',
      summary: `Reversed income "${target.title}" (−৳${amt.toLocaleString('en-IN')} removed from ${matchedAcc.bankName})`,
      amount: amt,
      beforeSnapshot,
    });

    return {
      success: true,
      reversedAmount: amt,
      accountName: matchedAcc.bankName,
      message: `Reversed "${target.title}" — ৳${amt.toLocaleString('en-IN')} deducted from ${matchedAcc.bankName}`,
    };
  }

  /**
   * REVERSE TRANSFER / CASH WITHDRAWAL
   */
  public static reverseTransfer(
    transferId: string,
    userId?: string
  ): { success: boolean; message: string } {
    const transfers = this.getStoredTransfers();
    const target = transfers.find((t) => t.id === transferId);
    if (!target) {
      return { success: false, message: 'Transfer record not found.' };
    }

    const beforeSnapshot = AuditUndoService.captureCheckpoint();
    const accounts = this.getAccountsWithCash();
    const amt = Number(target.amount) || 0;
    const fee = Number(target.fee) || 0;

    const updatedAccounts = accounts.map((a) => {
      let bal = a.currentBalance || 0;
      if (a.id === target.fromAccountId) bal += amt + fee;
      if (a.id === target.toAccountId) bal = Math.max(0, bal - amt);
      return bal !== a.currentBalance ? { ...a, currentBalance: bal } : a;
    });

    const updatedTransfers = transfers.filter((t) => t.id !== transferId);
    this.saveTransfers(updatedTransfers, userId);
    this.saveAccounts(updatedAccounts, userId);
    notifyBalanceChanged();

    AuditUndoService.recordAction({
      actionType: 'TRANSFER_REVERSED',
      summary: `Reversed ${target.type} (৳${amt.toLocaleString('en-IN')} returned to ${target.fromAccountName})`,
      amount: amt,
      beforeSnapshot,
    });

    return {
      success: true,
      message: `Reversed ${target.type}: ৳${amt.toLocaleString('en-IN')} returned to ${target.fromAccountName}`,
    };
  }

  /**
   * Retrieves all chronological debit and credit transactions for a specific account (Bank or Cash in Hand)
   */
  public static getAccountTransactions(accountId: string): AccountTransactionRecord[] {
    const expenses = this.getStoredExpenses();
    const incomes = this.getStoredIncomes();
    const transfers = this.getStoredTransfers();

    const records: AccountTransactionRecord[] = [];

    // 1. Incomes credited to this account
    incomes.forEach((inc) => {
      if (inc.accountId === accountId) {
        records.push({
          id: inc.id,
          date: inc.date || new Date().toISOString().split('T')[0],
          title: inc.title,
          category: inc.category || 'Salary / Income',
          type: 'credit',
          amount: inc.amount,
          sourceOrDest: inc.destinationAccount || 'Income Deposit',
          notes: inc.notes,
        });
      }
    });

    // 2. Expenses debited from this account
    expenses.forEach((exp) => {
      if (exp.accountId === accountId) {
        records.push({
          id: exp.id,
          date: exp.date || new Date().toISOString().split('T')[0],
          title: exp.title,
          category: exp.category || 'Expense',
          type: 'debit',
          amount: exp.amount,
          sourceOrDest: exp.paymentMethod || 'Expense Outflow',
          notes: exp.notes,
        });
      }
    });

    // 3. Transfers / Withdrawals
    transfers.forEach((trf) => {
      if (trf.toAccountId === accountId) {
        // Inward transfer or Cash withdrawal credited into Cash in Hand
        records.push({
          id: `${trf.id}-in`,
          date: trf.date || new Date().toISOString().split('T')[0],
          title: trf.type === 'withdrawal' ? 'Cash Withdrawal Deposit' : `Transfer from ${trf.fromAccountName}`,
          category: trf.type === 'withdrawal' ? 'ATM / Cash Deposit' : 'Inter-Bank Transfer',
          type: 'credit',
          amount: trf.amount,
          sourceOrDest: trf.fromAccountName,
          notes: trf.notes,
        });
      }
      if (trf.fromAccountId === accountId) {
        // Outward transfer or Cash withdrawal debited from this Bank
        records.push({
          id: `${trf.id}-out`,
          date: trf.date || new Date().toISOString().split('T')[0],
          title: trf.type === 'withdrawal' ? 'Cash Withdrawal to Wallet' : `Transfer to ${trf.toAccountName}`,
          category: trf.type === 'withdrawal' ? 'ATM Withdrawal' : 'Inter-Bank Transfer',
          type: 'debit',
          amount: trf.amount + (trf.fee || 0),
          sourceOrDest: trf.toAccountName,
          notes: trf.fee ? `${trf.notes || ''} (Includes fee ৳${trf.fee})` : trf.notes,
        });
      }
    });

    // Sort descending by date, then id
    return records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  /**
   * Aggregates monthly statistics & graph points for a specific account
   */
  public static getAccountMonthlyStats(
    accountId: string,
    year: number,
    month: number // 1-12
  ): AccountPeriodicStats {
    const all = this.getAccountTransactions(accountId);
    const monthStr = month < 10 ? `0${month}` : `${month}`;
    const prefix = `${year}-${monthStr}`;

    const monthTx = all.filter((t) => t.date && t.date.startsWith(prefix));

    let totalCredits = 0;
    let totalDebits = 0;
    let creditCount = 0;
    let debitCount = 0;

    const daysInMonth = new Date(year, month, 0).getDate();
    const dayMap: Record<number, { credit: number; debit: number }> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      dayMap[d] = { credit: 0, debit: 0 };
    }

    monthTx.forEach((tx) => {
      if (tx.type === 'credit') {
        totalCredits += tx.amount;
        creditCount++;
      } else {
        totalDebits += tx.amount;
        debitCount++;
      }

      const day = parseInt(tx.date.split('-')[2] || '1', 10);
      if (dayMap[day]) {
        if (tx.type === 'credit') dayMap[day].credit += tx.amount;
        else dayMap[day].debit += tx.amount;
      }
    });

    // Group days into 5 intervals for crisp, readable graph
    const chartData: CashFlowDataPoint[] = [];
    const step = Math.ceil(daysInMonth / 5);
    for (let d = 1; d <= daysInMonth; d += step) {
      const endDay = Math.min(d + step - 1, daysInMonth);
      let cSum = 0;
      let dSum = 0;
      for (let i = d; i <= endDay; i++) {
        cSum += dayMap[i]?.credit || 0;
        dSum += dayMap[i]?.debit || 0;
      }
      chartData.push({
        label: `${d}-${endDay}`,
        credit: cSum,
        debit: dSum,
        net: cSum - dSum,
      });
    }

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    return {
      periodLabel: `${monthNames[month - 1]} ${year}`,
      totalCredits,
      totalDebits,
      netFlow: totalCredits - totalDebits,
      creditCount,
      debitCount,
      chartData,
      transactions: monthTx,
    };
  }

  /**
   * Aggregates yearly statistics & 12-month graph points for a specific account
   */
  public static getAccountYearlyStats(
    accountId: string,
    year: number
  ): AccountPeriodicStats {
    const all = this.getAccountTransactions(accountId);
    const prefix = `${year}-`;

    const yearTx = all.filter((t) => t.date && t.date.startsWith(prefix));

    let totalCredits = 0;
    let totalDebits = 0;
    let creditCount = 0;
    let debitCount = 0;

    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyMap: { credit: number; debit: number }[] = shortMonths.map(() => ({ credit: 0, debit: 0 }));

    yearTx.forEach((tx) => {
      if (tx.type === 'credit') {
        totalCredits += tx.amount;
        creditCount++;
      } else {
        totalDebits += tx.amount;
        debitCount++;
      }

      const m = parseInt(tx.date.split('-')[1] || '1', 10) - 1;
      if (monthlyMap[m]) {
        if (tx.type === 'credit') monthlyMap[m].credit += tx.amount;
        else monthlyMap[m].debit += tx.amount;
      }
    });

    const chartData: CashFlowDataPoint[] = shortMonths.map((mName, idx) => ({
      label: mName,
      credit: monthlyMap[idx].credit,
      debit: monthlyMap[idx].debit,
      net: monthlyMap[idx].credit - monthlyMap[idx].debit,
    }));

    return {
      periodLabel: `Year ${year}`,
      totalCredits,
      totalDebits,
      netFlow: totalCredits - totalDebits,
      creditCount,
      debitCount,
      chartData,
      transactions: yearTx,
    };
  }

  /**
   * Aggregates all-time statistics for a specific account
   */
  public static getAccountAllTimeStats(accountId: string): AccountPeriodicStats {
    const all = this.getAccountTransactions(accountId);

    let totalCredits = 0;
    let totalDebits = 0;
    let creditCount = 0;
    let debitCount = 0;

    all.forEach((tx) => {
      if (tx.type === 'credit') {
        totalCredits += tx.amount;
        creditCount++;
      } else {
        totalDebits += tx.amount;
        debitCount++;
      }
    });

    const yearMap: Record<string, { credit: number; debit: number }> = {};
    all.forEach((tx) => {
      const y = tx.date ? tx.date.split('-')[0] : '2026';
      if (!yearMap[y]) yearMap[y] = { credit: 0, debit: 0 };
      if (tx.type === 'credit') yearMap[y].credit += tx.amount;
      else yearMap[y].debit += tx.amount;
    });

    const years = Object.keys(yearMap).sort();
    const chartData: CashFlowDataPoint[] = (years.length > 0 ? years : ['2026']).map((y) => ({
      label: y,
      credit: yearMap[y]?.credit || 0,
      debit: yearMap[y]?.debit || 0,
      net: (yearMap[y]?.credit || 0) - (yearMap[y]?.debit || 0),
    }));

    return {
      periodLabel: 'All-Time Total Activity',
      totalCredits,
      totalDebits,
      netFlow: totalCredits - totalDebits,
      creditCount,
      debitCount,
      chartData,
      transactions: all,
    };
  }
}
