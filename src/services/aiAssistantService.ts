/**
 * aiAssistantService.ts
 * Unbeatable Bangla + English AI Financial Assistant, Natural-Language Action Drafter,
 * Live Portfolio Grounding Engine, Privacy-Controlled LLM Bridge, and
 * Bangladesh Bank / bKash / Nagad / Rocket SMS & CSV Statement Smart Importer.
 */

import { TransactionManager, CASH_IN_HAND_ID } from './transactionManager';
import { PaperAssetsManager } from './paperAssetsManager';
import { CategoryManager } from './categoryManager';
import { AuditUndoService } from './auditUndoService';
import {
  computeSuperIntelligenceSnapshot,
  answerFinancialQuery,
} from '../finance/wealthSuperIntelligence';
import {
  computeMonetaryTrendIntelligence,
  buildPassiveAndBusinessMasterplan,
} from '../finance/monetaryIntelligenceEngine';
import { generateFinancialInvestmentProposal } from '../finance/investmentProposalEngine';

export type AiProviderMode = 'local_brain' | 'cloudflare_worker' | 'gemini_direct' | 'openai_direct';
export type AiPrivacyMode = 'summaries_only' | 'full_context';

export interface AiAssistantConfig {
  provider: AiProviderMode;
  privacyMode: AiPrivacyMode;
  workerUrl: string;
  apiKey: string;
  modelName: string;
  enabledCloudAi: boolean;
}

export interface DraftTransactionAction {
  id: string;
  kind: 'expense' | 'income';
  title: string;
  amount: number;
  category: string;
  accountId: string;
  accountLabel: string;
  date: string;
  notes?: string;
  confidence: 'High' | 'Medium';
  sourceLine?: string;
  saved?: boolean;
}

export interface AiCopilotReply {
  text: string;
  providerLabel: string;
  draftAction?: DraftTransactionAction;
  citations: string[];
}

export interface WeeklyFinancialDigest {
  periodLabel: string;
  weekExpenses: number;
  weekIncomes: number;
  netWeeklyCashFlow: number;
  topExpenseCategory: string;
  topExpenseAmount: number;
  upcomingProfitsNext30d: number;
  upcomingProfitsCount: number;
  budgetPacePct: number;
  nudges: Array<{ title: string; detail: string; tone: 'positive' | 'warning' | 'info' }>;
}

const AI_CONFIG_KEY = 'mh_ai_assistant_config_v1';

export const DEFAULT_AI_CONFIG: AiAssistantConfig = {
  provider: 'local_brain',
  privacyMode: 'summaries_only',
  workerUrl: '',
  apiKey: '',
  modelName: 'gemini-2.5-flash',
  enabledCloudAi: false,
};

export function getAiAssistantConfig(): AiAssistantConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(AI_CONFIG_KEY);
      if (raw) {
        return { ...DEFAULT_AI_CONFIG, ...JSON.parse(raw) };
      }
    }
  } catch (e) {}
  return { ...DEFAULT_AI_CONFIG };
}

export function saveAiAssistantConfig(cfg: Partial<AiAssistantConfig>): AiAssistantConfig {
  const next = { ...getAiAssistantConfig(), ...cfg };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
      if (next.workerUrl) {
        window.localStorage.setItem('mh_custom_worker_url', next.workerUrl.trim());
      }
    }
  } catch (e) {}
  return next;
}

/**
 * Converts Bengali digits (০-৯) to standard ASCII digits (0-9) for seamless Bangla parsing.
 */
export function normalizeBengaliDigits(input: string): string {
  const map: Record<string, string> = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  };
  return input.replace(/[০-৯]/g, (d) => map[d] || d);
}

function guessCategoryFromText(text: string, kind: 'expense' | 'income'): string {
  const q = text.toLowerCase();
  if (kind === 'income') {
    if (/salary|বেতন|payroll/.test(q)) return 'Salary';
    if (/rent|ভাড়া|ভাড়া/.test(q)) return 'Rental Income';
    if (/dividend|ডিভিডেন্ড|profit|মুনাফা|sanchay|সঞ্চয়|interest|সুদ/.test(q)) return 'Investment Profit & Dividend';
    if (/remit|রেমিট্যান্স|freelance|bonus|বোনাস/.test(q)) return 'Bonus & Remittance';
    return 'Business & Consulting';
  }
  if (/bazar|bazaar|grocer|shwapno|agora|meena|chaldal|বাজার|মুদি|চাল|মাছ|মাংস/.test(q)) {
    return 'Groceries & Kitchen Supplies';
  }
  if (/electric|desco|dpdc|nesco|gas|titas|wasa|internet|wifi|bill|বিদ্যুৎ|গ্যাস|পানি|বিল|নেট/.test(q)) {
    return 'Electricity, Gas & Utility Bills';
  }
  if (/rent|বাসা ভাড়া|বাসা ভাড়া|ভাড়া|ভাড়া|service charge/.test(q)) {
    return 'House Living Rent & Maintenance';
  }
  if (/fuel|octane|petrol|cng|uber|pathao|rickshaw|transport|তেল|অকটেন|গাড়ি|ভাড়া/.test(q)) {
    return 'Vehicle Fuel, Octane & Service';
  }
  if (/doctor|medicine|pharma|hospital|lazz|arogga|ওষুধ|ডাক্তার|হাসপাতাল|চিকিৎসা/.test(q)) {
    return 'Healthcare, Doctors & Medicine';
  }
  if (/school|tuition|college|book|exam|স্কুল|কলেজ|বেতন|পড়াশোনা/.test(q)) {
    return 'Children Education & School Fees';
  }
  if (/food|dining|restaurant|cafe|coffee|foodpanda|kacchi|biryani|খাবার|রেস্টুরেন্ট/.test(q)) {
    return 'Dining Out, Cafes & Social Gatherings';
  }
  if (/shop|aarong|daraz|cloth|shoe|dress|কেনাকাটা|শপিং/.test(q)) {
    return 'Shopping, Apparel & Footwear';
  }
  if (/emi|loan|installment|কিস্তি|লোন/.test(q)) {
    return 'Debt Service EMI & Bank Loans';
  }
  return 'Personal & Contingency Expenses';
}

function matchAccountFromText(text: string): { id: string; label: string } {
  const accounts = TransactionManager.getAccountsWithCash();
  const q = text.toLowerCase();

  if (/cash|নগদ|হাতে|pocket/.test(q)) {
    const cash = accounts.find((a) => a.id === CASH_IN_HAND_ID || a.accountType === 'Physical Cash');
    if (cash) return { id: cash.id, label: cash.bankName };
  }

  for (const acc of accounts) {
    const bankLower = acc.bankName.toLowerCase();
    const firstWord = bankLower.split(' ')[0];
    if (
      q.includes(bankLower) ||
      (firstWord.length >= 3 && q.includes(firstWord)) ||
      (acc.accountNumber && acc.accountNumber.length >= 4 && q.includes(acc.accountNumber.slice(-4)))
    ) {
      return { id: acc.id, label: acc.bankName };
    }
  }

  // Bangla bank / MFS hints
  const mfsMap: Array<{ re: RegExp; key: string }> = [
    { re: /bkash|বিকাশ/, key: 'bkash' },
    { re: /nagad|নগদ/, key: 'nagad' },
    { re: /rocket|রকেট/, key: 'rocket' },
    { re: /sonali|সোনালী/, key: 'sonali' },
    { re: /brac|ব্র্যাক/, key: 'brac' },
    { re: /city|সিটি/, key: 'city' },
    { re: /ebl|eastern|ইস্টার্ন/, key: 'ebl' },
    { re: /dbbl|dutch|ডাচ/, key: 'dutch' },
    { re: /islami|ইসলামী/, key: 'islami' },
  ];
  for (const m of mfsMap) {
    if (m.re.test(q)) {
      const found = accounts.find((a) => a.bankName.toLowerCase().includes(m.key));
      if (found) return { id: found.id, label: found.bankName };
    }
  }

  const fallback = accounts[0];
  return fallback
    ? { id: fallback.id, label: fallback.bankName }
    : { id: CASH_IN_HAND_ID, label: 'Cash in Hand' };
}

function extractDateFromText(text: string): string {
  const norm = normalizeBengaliDigits(text);
  const now = new Date();
  const toIso = (d: Date) => d.toISOString().slice(0, 10);

  if (/yesterday|গতকাল/.test(norm.toLowerCase())) {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return toIso(y);
  }
  const isoMatch = norm.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = norm.match(/\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return toIso(now);
}

/**
 * Parses a natural-language English or Bangla command into a Draft Transaction
 * (NEVER auto-saves — returns a draft for user confirmation!).
 */
export function parseNaturalLanguageAction(rawInput: string): DraftTransactionAction | null {
  const norm = normalizeBengaliDigits(rawInput.trim());
  const q = norm.toLowerCase();

  // Must look like an action command rather than a pure question
  const isExpenseCmd = /\b(paid|spent|bought|pay|expense|bill|cost)\b|খরচ|দিয়েছি|দিয়েছি|দিলাম|কিনেছি|বিল দি/.test(q);
  const isIncomeCmd = /\b(received|earned|got|credited|deposited|income|salary received)\b|পেয়েছি|পেয়েছি|পেলাম|জমা হয়েছে|আয়|বেতন পে/.test(q);

  if (!isExpenseCmd && !isIncomeCmd) return null;

  // Extract amount (supports lakh/k shorthand or comma-formatted numbers)
  let amount = 0;
  const lakhMatch = norm.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|লাখ|লক্ষ)/i);
  const kMatch = norm.match(/(\d+(?:\.\d+)?)\s*(k|হাজার|thousand)\b/i);
  if (lakhMatch) {
    amount = Math.round(parseFloat(lakhMatch[1]) * 100000);
  } else if (kMatch) {
    amount = Math.round(parseFloat(kMatch[1]) * 1000);
  } else {
    const numMatch = norm.match(/(?:tk|bdt|৳|taka|টাকা)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
    if (numMatch) {
      amount = Math.round(parseFloat(numMatch[1].replace(/,/g, '')) || 0);
    }
  }
  if (amount <= 0) return null;

  const kind: 'expense' | 'income' = isIncomeCmd && !isExpenseCmd ? 'income' : 'expense';
  const category = guessCategoryFromText(norm, kind);
  const account = matchAccountFromText(norm);
  const date = extractDateFromText(norm);

  // Build concise human title
  let cleanTitle = norm
    .replace(/\b(paid|spent|bought|received|earned|got|from|via|to|into|in|on|yesterday|today|tk|bdt|taka)\b/gi, ' ')
    .replace(/৳|টাকা|খরচ|পেয়েছি|পেয়েছি|দিয়েছি|দিয়েছি|থেকে|গতকাল|আজকে/g, ' ')
    .replace(/\d[\d,]*(?:\.\d+)?\s*(?:lakh|lac|k|লাখ|লক্ষ|হাজার)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanTitle || cleanTitle.length < 2) {
    cleanTitle = kind === 'income' ? `${category}` : `${category}`;
  } else {
    cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1, 56);
  }

  return {
    id: `DRAFT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    kind,
    title: cleanTitle,
    amount,
    category,
    accountId: account.id,
    accountLabel: account.label,
    date,
    notes: `Drafted by AI Assistant from: "${rawInput.slice(0, 80)}"`,
    confidence: 'High',
  };
}

/**
 * Commits a user-confirmed DraftTransactionAction to TransactionManager (with full Undo support).
 */
export function commitDraftTransactionAction(draft: DraftTransactionAction): { success: boolean; message: string } {
  if (draft.kind === 'income') {
    TransactionManager.recordIncome({
      title: draft.title,
      amount: draft.amount,
      category: draft.category,
      accountId: draft.accountId,
      date: draft.date,
      notes: draft.notes,
    });
    return {
      success: true,
      message: `Saved Income: +৳${draft.amount.toLocaleString('en-IN')} (${draft.title}) to ${draft.accountLabel}`,
    };
  } else {
    TransactionManager.recordExpense({
      title: draft.title,
      amount: draft.amount,
      category: draft.category,
      accountId: draft.accountId,
      date: draft.date,
      notes: draft.notes,
    });
    return {
      success: true,
      message: `Saved Expense: −৳${draft.amount.toLocaleString('en-IN')} (${draft.title}) from ${draft.accountLabel}`,
    };
  }
}

/**
 * Parses Bangladesh Bank / bKash / Nagad / Rocket SMS alerts OR pasted CSV Bank Statements
 * into reviewable DraftTransactionActions ready for 1-tap Bulk Import.
 */
export function parseBangladeshSmsOrStatement(rawText: string): DraftTransactionAction[] {
  const text = normalizeBengaliDigits(rawText || '').trim();
  if (!text) return [];

  const results: DraftTransactionAction[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Skip CSV header rows
    if (/^date[,;\t].*(amount|debit|credit|description)/i.test(line)) continue;

    // 1. Check CSV format: Date, Description, Debit, Credit OR Date, Description, Amount, Type
    const csvParts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
    if (csvParts.length >= 3 && /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(csvParts[0])) {
      const date = extractDateFromText(csvParts[0]);
      const desc = csvParts[1] || 'Bank Statement Entry';
      let amount = 0;
      let kind: 'expense' | 'income' = 'expense';

      if (csvParts.length >= 4) {
        const c2 = parseFloat(csvParts[2].replace(/[^0-9.]/g, '')) || 0;
        const c3 = parseFloat(csvParts[3].replace(/[^0-9.]/g, '')) || 0;
        if (c3 > 0 && c2 === 0) {
          amount = Math.round(c3);
          kind = 'income';
        } else if (c2 > 0) {
          amount = Math.round(c2);
          kind = /credit|cr|income|deposit/i.test(csvParts[3]) ? 'income' : 'expense';
        }
      } else {
        const val = parseFloat(csvParts[2].replace(/[^0-9.-]/g, '')) || 0;
        amount = Math.round(Math.abs(val));
        kind = val < 0 ? 'expense' : /salary|credit|deposit|profit|dividend/i.test(desc) ? 'income' : 'expense';
      }

      if (amount > 0) {
        const acc = matchAccountFromText(line);
        results.push({
          id: `IMP-${Date.now()}-${i}`,
          kind,
          title: desc.slice(0, 60),
          amount,
          category: guessCategoryFromText(desc, kind),
          accountId: acc.id,
          accountLabel: acc.label,
          date,
          notes: 'Imported from Bank CSV Statement',
          confidence: 'High',
          sourceLine: line.slice(0, 90),
        });
        continue;
      }
    }

    // 2. Bangladesh Bank / bKash / Nagad / Rocket SMS Alert Regex
    // Examples:
    // "You have received Tk 25,000.00 from 017xxxx. Fee Tk 0.00. Balance Tk 45,000.00. TrxID ABC123"
    // "Payment Tk 3,450.00 to DESCO is successful. Balance Tk 12,100.00."
    // "Your A/C ***4521 has been debited by BDT 8,500.00 at Shwapno on 12-12-2026."
    // "Your A/C ***4521 credited with BDT 100,000.00 (Salary)."
    const amtMatch = line.match(/(?:tk\.?|bdt|৳)\s*([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s*(?:tk\.?|bdt|taka|টাকা)/i);
    if (!amtMatch) continue;
    const rawNum = (amtMatch[1] || amtMatch[2] || '').replace(/,/g, '');
    const amount = Math.round(parseFloat(rawNum) || 0);
    if (amount <= 0) continue;

    const lower = line.toLowerCase();
    const isCredit =
      /credited|received|cash in|add money|deposit|profit credited|salary|পেয়েছেন|জমা হয়েছে/.test(lower) &&
      !/debited|payment|cash out|send money|withdrawn|purchase|paid/.test(lower);
    const kind: 'expense' | 'income' = isCredit ? 'income' : 'expense';

    // Extract merchant / counterparty after "to ", "at ", "from "
    const merchantMatch = line.match(/(?:\b(?:to|at|from|for)\s+)([A-Za-z0-9 &._-]{2,32})/i);
    const merchant = merchantMatch ? merchantMatch[1].replace(/\b(is|on|via|trxid|balance).*$/i, '').trim() : '';

    const acc = matchAccountFromText(line);
    const category = guessCategoryFromText(`${merchant} ${line}`, kind);
    const date = extractDateFromText(line);
    const title = merchant
      ? `${kind === 'income' ? 'Received from' : 'Paid to'} ${merchant}`
      : kind === 'income'
      ? `${acc.label} Credit Alert`
      : `${acc.label} Debit / Payment`;

    results.push({
      id: `SMS-${Date.now()}-${i}`,
      kind,
      title: title.slice(0, 60),
      amount,
      category,
      accountId: acc.id,
      accountLabel: acc.label,
      date,
      notes: `SMS Import: ${line.slice(0, 90)}`,
      confidence: merchant ? 'High' : 'Medium',
      sourceLine: line.slice(0, 100),
    });
  }

  return results;
}

/**
 * Bulk-commits parsed SMS/CSV entries with a single atomic Undo checkpoint!
 */
export function bulkImportDraftTransactions(drafts: DraftTransactionAction[]): {
  importedCount: number;
  totalAmount: number;
} {
  if (drafts.length === 0) return { importedCount: 0, totalAmount: 0 };
  const beforeSnapshot = AuditUndoService.captureCheckpoint();
  let totalAmount = 0;

  for (const d of drafts) {
    totalAmount += d.amount;
    if (d.kind === 'income') {
      TransactionManager.recordIncome({
        title: d.title,
        amount: d.amount,
        category: d.category,
        accountId: d.accountId,
        date: d.date,
        notes: d.notes,
        skipAudit: true,
      });
    } else {
      TransactionManager.recordExpense({
        title: d.title,
        amount: d.amount,
        category: d.category,
        accountId: d.accountId,
        date: d.date,
        notes: d.notes,
        skipAudit: true,
      });
    }
  }

  AuditUndoService.recordAction({
    actionType: 'BULK_IMPORT',
    summary: `Imported ${drafts.length} SMS/Statement entries (৳${totalAmount.toLocaleString('en-IN')})`,
    amount: totalAmount,
    beforeSnapshot,
  });

  return { importedCount: drafts.length, totalAmount };
}

/**
 * Generates grounded financial context respecting the user's Privacy Mode setting.
 */
function buildGroundedContextPrompt(privacyMode: AiPrivacyMode): {
  contextText: string;
  citations: string[];
} {
  const snap = computeSuperIntelligenceSnapshot();
  const accounts = TransactionManager.getAccountsWithCash();
  const schedule = PaperAssetsManager.getProfitDepositAndMaturitySchedule();
  const totalBudget = CategoryManager.getTotalExpenseBudget();

  const citations = [
    `Net Worth: ৳${snap.netWorth.toLocaleString('en-IN')}`,
    `Liquid Cash: ৳${snap.liquidCashAndBanks.toLocaleString('en-IN')}`,
    `Monthly Passive: ৳${snap.monthlyPassiveIncome.toLocaleString('en-IN')}/mo`,
    `This Month Expense: ৳${snap.monthlyExpense.toLocaleString('en-IN')}`,
  ];

  const trends = computeMonetaryTrendIntelligence();
  const proposal = generateFinancialInvestmentProposal({ strategyMode: 'balanced_wealth', emergencyMonths: 6 });
  const masterplan = buildPassiveAndBusinessMasterplan(100000);

  const paperTotal = snap.sanchaypatraTotal + snap.fdrTotal + snap.dpsTotal;
  const baseSummary = {
    currency: 'BDT (৳)',
    netWorth: snap.netWorth,
    totalAssets: snap.totalAssets,
    totalLoans: snap.totalLiabilities,
    cashInHand: proposal.cashInHand,
    bankLiquidBalances: proposal.bankLiquidTotal,
    liquidCashAndBanks: snap.liquidCashAndBanks,
    deployableCashAfter6MReserve: proposal.liveDeployableCapital,
    remainingSanchaypatraSingleQuota: proposal.remainingNsdSingleQuota,
    sanchaypatraFdrDpsCapital: paperTotal,
    dseStocksValue: snap.stocksValue,
    physicalAssetsValue: snap.physicalAssetsValue,
    thisMonthRecordedIncome: snap.monthlyIncome,
    thisMonthRecordedExpense: snap.monthlyExpense,
    lastMonthExpense: trends.lastMonthExpense,
    expenseMomChangePct: trends.expenseMomPct,
    dailyBurnRate: trends.dailyBurnRate,
    savingsRatePct: trends.savingsRatePct,
    passiveBillCoveragePct: trends.passiveFreedomCoveragePct,
    topExpenseCategories: trends.categoryTrends.slice(0, 4).map((c) => ({
      category: c.categoryName,
      thisMonth: c.thisMonthAmount,
      lastMonth: c.lastMonthAmount,
      momPct: c.momChangePct,
      status: c.trendStatus,
    })),
    entrepreneurSafeSplit: masterplan.entrepreneurSafeSplit,
    monthlyBudgetLimit: totalBudget,
    monthlyPassiveIncome: snap.monthlyPassiveIncome,
    emergencyRunwayMonths: snap.emergencyRunwayMonths,
    estimatedZakatAnnual: snap.zakatEstimate,
    wealthScore: snap.overallScore,
    upcomingProfitScheduleCount: schedule.length,
    nextProfitEvent: schedule[0]
      ? {
          asset: `${schedule[0].assetType} (${schedule[0].bankName})`,
          date: schedule[0].nextProfitOrDepositDate,
          netAmount: schedule[0].netProfitPerPayout,
        }
      : null,
  };

  if (privacyMode === 'summaries_only') {
    return {
      contextText: JSON.stringify(baseSummary),
      citations,
    };
  }

  // Opt-in full context (excludes passwords & account numbers!)
  const recentExpenses = TransactionManager.getStoredExpenses()
    .slice(0, 12)
    .map((e) => ({ date: e.date, title: e.title, category: e.category, amount: e.amount }));
  const accountBalances = accounts.map((a) => ({
    name: a.bankName,
    type: a.accountType,
    balance: a.currentBalance,
  }));

  return {
    contextText: JSON.stringify({ ...baseSummary, accountBalances, recentExpenses }),
    citations,
  };
}

/**
 * Main AI Financial Copilot Entrypoint (Bangla + English, Grounded Live Data + Draft Actions + Optional Cloud LLM)
 */
export async function askMoneyHoneyAiCopilot(userQuery: string): Promise<AiCopilotReply> {
  const draftAction = parseNaturalLanguageAction(userQuery);
  const cfg = getAiAssistantConfig();
  const { contextText, citations } = buildGroundedContextPrompt(cfg.privacyMode);

  // If the user gave a direct expense/income entry command, return instant draft confirmation card!
  if (draftAction) {
    const isBangla = /[\u0980-\u09FF]/.test(userQuery);
    return {
      text: isBangla
        ? `আমি আপনার লেনদেনটি খসড়া (Draft) করেছি:\n• ধরন: ${draftAction.kind === 'income' ? 'আয় (Income)' : 'খরচ (Expense)'}\n• বিবরণ: ${draftAction.title}\n• পরিমাণ: ৳${draftAction.amount.toLocaleString('en-IN')}\n• অ্যাকাউন্ট: ${draftAction.accountLabel}\n• ক্যাটাগরি: ${draftAction.category}\n• তারিখ: ${draftAction.date}\n\nনিচের "Confirm & Save" বাটনে ট্যাপ করলে এটি সেভ হয়ে যাবে।`
        : `I drafted this ${draftAction.kind} entry from your message (nothing saved yet):\n• Title: ${draftAction.title}\n• Amount: ৳${draftAction.amount.toLocaleString('en-IN')}\n• Account: ${draftAction.accountLabel}\n• Category: ${draftAction.category}\n• Date: ${draftAction.date}\n\nTap "Confirm & Save" below to record it and update your balance.`,
      providerLabel: 'AI Action Drafter (Confirm Required)',
      draftAction,
      citations,
    };
  }

  const systemPrompt =
    `You are Money-Honey, an elite private wealth advisor for Bangladesh (currency: BDT ৳, Lakh/Crore, Sanchaypatra, FDR, DPS, DSE stocks, NBR Tax, Zakat). ` +
    `Reply in the SAME language the user asks in (Bangla or English). Be concise, numeric, and strictly grounded in the user's live portfolio JSON below. Never invent numbers.\n\nLIVE PORTFOLIO DATA:\n${contextText}`;

  // Option A: Private Cloudflare Worker Proxy (Recommended)
  if (cfg.enabledCloudAi && cfg.provider === 'cloudflare_worker' && cfg.workerUrl.trim()) {
    try {
      const base = cfg.workerUrl.trim().replace(/\/+$/, '');
      const res = await fetch(`${base}/ai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt,
          userMessage: userQuery,
          model: cfg.modelName || 'gemini-2.5-flash',
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.reply) {
          return {
            text: json.reply,
            providerLabel: `Live Cloud AI (Worker • ${cfg.privacyMode === 'summaries_only' ? 'Summaries Only' : 'Full Context'})`,
            citations,
          };
        }
      }
    } catch (e) {}
  }

  // Option B: Direct Gemini API (user-configured key)
  if (cfg.enabledCloudAi && cfg.provider === 'gemini_direct' && cfg.apiKey.trim()) {
    try {
      const model = cfg.modelName || 'gemini-2.5-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          cfg.apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userQuery }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: 900 },
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (reply) {
          return {
            text: reply,
            providerLabel: `Live Gemini AI (${model})`,
            citations,
          };
        }
      }
    } catch (e) {}
  }

  // Option C: Direct OpenAI-compatible API
  if (cfg.enabledCloudAi && cfg.provider === 'openai_direct' && cfg.apiKey.trim()) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: cfg.modelName || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userQuery },
          ],
          temperature: 0.3,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const reply = json?.choices?.[0]?.message?.content;
        if (reply) {
          return {
            text: reply,
            providerLabel: `Live OpenAI (${cfg.modelName || 'gpt-4o-mini'})`,
            citations,
          };
        }
      }
    } catch (e) {}
  }

  // Built-In Local Super-Intelligence Brain (100% Private, Zero-Latency, Deep Monetary & Businessman Intelligence)
  const snap = computeSuperIntelligenceSnapshot();
  const qLower = userQuery.toLowerCase();

  if (/business|businessman|entrepreneur|sme|venture|startup|ব্যবসা|ব্যবসায়ী/.test(qLower)) {
    const mp = buildPassiveAndBusinessMasterplan(100000);
    const fitBiz = mp.businessBlueprints.filter((b) => b.fitForUser);
    const bizList = (fitBiz.length > 0 ? fitBiz : mp.businessBlueprints.slice(0, 2))
      .map(
        (b, i) =>
          `${i + 1}. ${b.title} — Setup ~৳${b.recommendedSetupAllocation.toLocaleString('en-IN')}, Est. Net +৳${b.expectedMonthlyNetProfit.toLocaleString('en-IN')}/mo (~${b.expectedAnnualRoiPct}% ROI, Break-even ~${b.breakEvenMonths}M)`
      )
      .join('\n');
    return {
      text:
        `🏛️ PERSONALIZED BUSINESSMAN & PASSIVE WEALTH MASTERPLAN (GROUNDED IN YOUR DATA)\n\n` +
        `• Current Passive Cash Flow: +৳${mp.currentMonthlyPassiveIncome.toLocaleString('en-IN')}/month\n` +
        `• Live Deployable Capital (after 6M safety reserve): ৳${mp.deployableLiquidCash.toLocaleString('en-IN')}\n\n` +
        `🛡️ THE 50 / 30 / 12 / 8 ENTREPRENEUR SAFETY SPLIT:\n` +
        `• 50% Passive Anchor (৳${mp.entrepreneurSafeSplit.passiveSafetyAnchorBdt.toLocaleString('en-IN')}) → Keep in Monthly FDR / Sanchaypatra so +৳${mp.entrepreneurSafeSplit.monthlyPassiveSubsidyBdt.toLocaleString('en-IN')}/mo profit protects your family bills.\n` +
        `• 30% Business Launch Capital (৳${mp.entrepreneurSafeSplit.businessCoreLaunchBdt.toLocaleString('en-IN')}) → Inventory / core revenue equipment.\n` +
        `• 12% 6-Month Runway (৳${mp.entrepreneurSafeSplit.operatingRunwayBdt.toLocaleString('en-IN')}) + 8% Callable Buffer (৳${mp.entrepreneurSafeSplit.contingencyBufferBdt.toLocaleString('en-IN')}).\n\n` +
        `🚀 TOP RECOMMENDED VENTURES FOR YOUR CAPITAL TIER:\n${bizList}\n\n` +
        `Tip: Open the "💼 Passive & Businessman AI" tab above to simulate target monthly income goals from ৳50K to ৳5L/month!`,
      providerLabel: 'Local Monetary & Entrepreneur Strategist (Live Grounded)',
      citations,
    };
  }

  if (/proposal|allocate|invest.*cash|cash in hand|where should i invest|প্রস্তাব|বিনিয়োগ/.test(qLower)) {
    const prop = generateFinancialInvestmentProposal({
      strategyMode: 'balanced_wealth',
      emergencyMonths: 6,
    });
    const lines = prop.allocations
      .map(
        (a) =>
          `• ${a.allocationPct}% (৳${a.allocatedAmount.toLocaleString('en-IN')}) → ${a.title} at ${a.institutionOrVehicle} (${a.expectedGrossRatePct}% p.a. • Est. +৳${a.estimatedNetMonthlyIncome.toLocaleString('en-IN')}/mo net)`
      )
      .join('\n');
    return {
      text:
        `💡 LIVE FINANCIAL INVESTMENT PROPOSAL (FROM YOUR CASH & ASSETS)\n\n` +
        `• Cash in Hand: ৳${prop.cashInHand.toLocaleString('en-IN')} | Banks: ৳${prop.bankLiquidTotal.toLocaleString('en-IN')}\n` +
        `• 6-Month Safety Buffer Kept Liquid: ৳${prop.emergencyReserveHeld.toLocaleString('en-IN')}\n` +
        `• Proposed Investment Budget: ৳${prop.totalAllocated.toLocaleString('en-IN')}\n\n` +
        `RECOMMENDED ALLOCATION:\n${lines}\n\n` +
        `📈 Impact: Adds +৳${prop.projectedNewMonthlyIncome.toLocaleString('en-IN')}/month (+৳${prop.projectedNewAnnualIncome.toLocaleString('en-IN')}/year) net passive income, lifting your living-expense passive coverage from ${prop.expenseCoverageBeforePct}% → ${prop.expenseCoverageAfterPct}%.`,
      providerLabel: 'Local Investment Proposal Engine (Live Grounded)',
      citations,
    };
  }

  if (/trend|expense|spending|save more|burn|category|খরচের প্রবণতা/.test(qLower)) {
    const tr = computeMonetaryTrendIntelligence();
    const topCats = tr.categoryTrends
      .slice(0, 4)
      .map(
        (c) =>
          `• ${c.icon} ${c.categoryName}: ৳${c.thisMonthAmount.toLocaleString('en-IN')} (${c.lastMonthAmount > 0 ? `${c.momChangePct >= 0 ? '+' : ''}${c.momChangePct}% MoM` : `${c.shareOfTotalPct}% share`}) — ${c.smartSuggestion}`
      )
      .join('\n');
    return {
      text:
        `📊 EXPENSE & INCOME TREND DIAGNOSTIC (${tr.currentMonthKey})\n\n` +
        `• This Month Expense: ৳${tr.thisMonthExpense.toLocaleString('en-IN')} (${tr.lastMonthExpense > 0 ? `${tr.expenseMomPct >= 0 ? '+' : ''}${tr.expenseMomPct}% vs Last Month` : `3M Avg ৳${tr.threeMonthAvgExpense.toLocaleString('en-IN')}`})\n` +
        `• Daily Burn Velocity: ৳${tr.dailyBurnRate.toLocaleString('en-IN')}/day (Projected Month-End: ৳${tr.projectedMonthEndExpense.toLocaleString('en-IN')})\n` +
        `• Savings Rate: ${tr.savingsRatePct}% | Passive Bill Coverage: ${tr.passiveFreedomCoveragePct}% (+৳${tr.passiveIncomeMonthlyRunRate.toLocaleString('en-IN')}/mo)\n\n` +
        `TOP CATEGORY INSIGHTS:\n${topCats || '• Record daily expenses using Quick Smart Entry to unlock category MoM comparisons.'}`,
      providerLabel: 'Local Monetary Trend Analyzer (Live Grounded)',
      citations,
    };
  }

  const isBangla = /[\u0980-\u09FF]/.test(userQuery);
  if (isBangla) {
    const paperTotal = snap.sanchaypatraTotal + snap.fdrTotal + snap.dpsTotal;
    const banglaReply =
      `আপনার লাইভ পোর্টফোলিও সারসংক্ষেপ:\n` +
      `• মোট নিট সম্পদ (Net Worth): ৳${snap.netWorth.toLocaleString('en-IN')} (${(snap.netWorth / 100000).toFixed(2)} লাখ)\n` +
      `• নগদ ও ব্যাংক ব্যালেন্স: ৳${snap.liquidCashAndBanks.toLocaleString('en-IN')}\n` +
      `• সঞ্চয়পত্র / FDR / DPS: ৳${paperTotal.toLocaleString('en-IN')} (মাসিক নিট মুনাফা ~৳${snap.monthlyPassiveIncome.toLocaleString('en-IN')})\n` +
      `• চলতি মাসের খরচ: ৳${snap.monthlyExpense.toLocaleString('en-IN')} | আয়: ৳${snap.monthlyIncome.toLocaleString('en-IN')}\n` +
      `• আনুমানিক বার্ষিক যাকাত (২.৫%): ৳${snap.zakatEstimate.toLocaleString('en-IN')}\n\n` +
      `টিপস: সরাসরি খরচ বা আয় লিখুন — যেমন: "আজকে ২৫০০ টাকা বাজার খরচ নগদ থেকে" — আমি সাথে সাথে ড্রাফট তৈরি করে দেব!`;
    return {
      text: banglaReply,
      providerLabel: 'Local Private Wealth Brain (Bangla)',
      citations,
    };
  }

  return {
    text: answerFinancialQuery(userQuery, snap),
    providerLabel: 'Local Private Wealth Brain (Live Grounded)',
    citations,
  };
}

/**
 * Computes Proactive Weekly Financial Digest & Smart Nudges
 */
export function generateWeeklyFinancialDigest(): WeeklyFinancialDigest {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400000);
  const weekAgoIso = weekAgo.toISOString().slice(0, 10);
  const todayIso = now.toISOString().slice(0, 10);

  const expenses = TransactionManager.getStoredExpenses();
  const incomes = TransactionManager.getStoredIncomes();
  const snap = computeSuperIntelligenceSnapshot();
  const schedule = PaperAssetsManager.getProfitDepositAndMaturitySchedule();
  const totalBudget = CategoryManager.getTotalExpenseBudget();

  const weekExpList = expenses.filter((e) => e.date >= weekAgoIso && e.date <= todayIso);
  const weekIncList = incomes.filter((i) => i.date >= weekAgoIso && i.date <= todayIso);

  const weekExpenses = weekExpList.reduce((s, e) => s + (e.amount || 0), 0);
  const weekIncomes = weekIncList.reduce((s, i) => s + (i.amount || 0), 0);

  const catTotals = new Map<string, number>();
  for (const e of weekExpList) {
    const c = e.category || 'General';
    catTotals.set(c, (catTotals.get(c) || 0) + (e.amount || 0));
  }
  let topExpenseCategory = 'None recorded';
  let topExpenseAmount = 0;
  catTotals.forEach((amt, cat) => {
    if (amt > topExpenseAmount) {
      topExpenseAmount = amt;
      topExpenseCategory = cat;
    }
  });

  const next30Profits = schedule.filter((s) => s.isProfitPayout && s.daysUntilNextDate >= 0 && s.daysUntilNextDate <= 30);
  const upcomingProfitsNext30d = next30Profits.reduce((s, r) => s + r.netProfitPerPayout, 0);
  const budgetPacePct = totalBudget > 0 ? Math.round((snap.monthlyExpense / totalBudget) * 100) : 0;

  const nudges: WeeklyFinancialDigest['nudges'] = [];
  if (budgetPacePct > 85) {
    nudges.push({
      title: `Budget Alert: ${budgetPacePct}% of Monthly Limit Used`,
      detail: `You spent ৳${snap.monthlyExpense.toLocaleString('en-IN')} out of your ৳${totalBudget.toLocaleString('en-IN')} monthly budget.`,
      tone: 'warning',
    });
  } else {
    nudges.push({
      title: `Healthy Spending Pace (${budgetPacePct}% of Monthly Budget)`,
      detail: `Remaining monthly cushion: ৳${Math.max(0, totalBudget - snap.monthlyExpense).toLocaleString('en-IN')}.`,
      tone: 'positive',
    });
  }

  if (next30Profits.length > 0) {
    nudges.push({
      title: `${next30Profits.length} Profit Deposit(s) Due in Next 30 Days`,
      detail: `Expected net credit: +৳${upcomingProfitsNext30d.toLocaleString('en-IN')} (Next: ${next30Profits[0].bankName} on ${next30Profits[0].nextProfitOrDepositDate}).`,
      tone: 'positive',
    });
  }

  const idleThreshold = Math.max(300000, snap.monthlyExpense * 6);
  if (snap.liquidCashAndBanks > idleThreshold) {
    const deployable = Math.round((snap.liquidCashAndBanks - idleThreshold) / 100000) * 100000;
    if (deployable >= 100000) {
      nudges.push({
        title: `Idle Cash Yield Opportunity: ৳${(deployable / 100000).toFixed(0)} Lakh`,
        detail: `Moving ৳${deployable.toLocaleString('en-IN')} into a 9.5% FDR ladder or Sanchaypatra could add ~৳${Math.round((deployable * 0.088) / 12).toLocaleString('en-IN')}/mo passive income.`,
        tone: 'info',
      });
    }
  }

  return {
    periodLabel: `${weekAgoIso} → ${todayIso}`,
    weekExpenses,
    weekIncomes,
    netWeeklyCashFlow: weekIncomes - weekExpenses,
    topExpenseCategory,
    topExpenseAmount,
    upcomingProfitsNext30d,
    upcomingProfitsCount: next30Profits.length,
    budgetPacePct,
    nudges,
  };
}
