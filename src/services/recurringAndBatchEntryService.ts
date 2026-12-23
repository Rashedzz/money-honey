import { TransactionManager, CASH_IN_HAND_ID } from './transactionManager';
import { predictSmartCategory } from '../finance/monetaryIntelligenceEngine';

export interface RecurringRuleItem {
  id: string;
  kind: 'expense' | 'income';
  title: string;
  amount: number;
  category: string;
  accountId: string;
  dayOfMonth: number; // 1..28
  active: boolean;
  lastPostedMonth?: string; // YYYY-MM
}

const RECURRING_KEY = 'mh_user_recurring_rules';

export class RecurringEntryService {
  public static getRules(): RecurringRuleItem[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(RECURRING_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch (e) {}
    return [];
  }

  public static saveRules(rules: RecurringRuleItem[]): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(RECURRING_KEY, JSON.stringify(rules));
      }
    } catch (e) {}
  }

  public static addRule(params: {
    kind: 'expense' | 'income';
    title: string;
    amount: number;
    category?: string;
    accountId?: string;
    dayOfMonth?: number;
  }): RecurringRuleItem {
    const cleanTitle = params.title.trim();
    const autoCat =
      params.category || predictSmartCategory(cleanTitle, params.kind).categoryName;
    const rule: RecurringRuleItem = {
      id: `REC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      kind: params.kind,
      title: cleanTitle,
      amount: Math.max(0, Math.round(params.amount)),
      category: autoCat,
      accountId: params.accountId || CASH_IN_HAND_ID,
      dayOfMonth: Math.max(1, Math.min(28, params.dayOfMonth || 1)),
      active: true,
    };
    const existing = this.getRules();
    this.saveRules([rule, ...existing]);
    return rule;
  }

  public static deleteRule(id: string): void {
    const updated = this.getRules().filter((r) => r.id !== id);
    this.saveRules(updated);
  }

  public static getCurrentMonthKey(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  public static getDueThisMonthRules(): RecurringRuleItem[] {
    const curMonth = this.getCurrentMonthKey();
    return this.getRules().filter((r) => r.active && r.lastPostedMonth !== curMonth);
  }

  public static postRuleNow(
    ruleId: string,
    userId?: string
  ): { success: boolean; message: string } {
    const rules = this.getRules();
    const target = rules.find((r) => r.id === ruleId);
    if (!target) return { success: false, message: 'Recurring rule not found.' };

    const todayIso = new Date().toISOString().slice(0, 10);
    const curMonth = this.getCurrentMonthKey();

    if (target.kind === 'income') {
      TransactionManager.recordIncome({
        title: target.title,
        amount: target.amount,
        category: target.category,
        accountId: target.accountId,
        date: todayIso,
        notes: `Auto-Recurring Monthly Entry (Day ${target.dayOfMonth})`,
        userId,
      });
    } else {
      TransactionManager.recordExpense({
        title: target.title,
        amount: target.amount,
        category: target.category,
        accountId: target.accountId,
        date: todayIso,
        notes: `Auto-Recurring Monthly Entry (Day ${target.dayOfMonth})`,
        userId,
      });
    }

    const updated = rules.map((r) =>
      r.id === ruleId ? { ...r, lastPostedMonth: curMonth } : r
    );
    this.saveRules(updated);

    return {
      success: true,
      message: `Posted ${target.kind}: "${target.title}" (${target.kind === 'income' ? '+' : '−'}৳${target.amount.toLocaleString('en-IN')})`,
    };
  }
}
