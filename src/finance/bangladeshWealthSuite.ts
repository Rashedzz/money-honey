/**
 * bangladeshWealthSuite.ts
 * Complete Bangladesh Personal Wealth & Tax Engineering Suite:
 * 1. NBR Income Tax Calculator (Slabs, Investment Tax Rebate, AIT Credit) & Auto-Filled IT-10B
 * 2. Sanchaypatra Purchase Limit Tracker (Individual 50L / Joint 1Cr / 3M 30L / Family 45L)
 * 3. FDR Ladder Planner (Staggered Maturities for Yield + Liquidity)
 * 4. Loan Prepayment Optimizer (Interest & Months Saved)
 * 5. Gold-Linked Zakat Calculator (7.5 Bhori Gold / 52.5 Bhori Silver Nisab)
 * 6. Multi-Currency Remittance Converter (with 2.5% BD Govt Incentive)
 * 7. Net Worth Monthly Snapshot History Engine
 */

import { PaperAssetsManager } from '../services/paperAssetsManager';
import { TransactionManager } from '../services/transactionManager';
import { FirebaseCloudSync } from '../services/firebaseRest';

// ==================== 1. BANGLADESH NBR INCOME TAX & IT-10B ====================

export type TaxpayerCategory = 'general' | 'female_senior' | 'disabled' | 'freedom_fighter';

export interface NbrTaxInput {
  category: TaxpayerCategory;
  annualTaxableIncome: number;
  sanchaypatraInvestment: number; // Max eligible 5,00,000
  dpsAnnualDeposit: number;       // Max eligible 1,20,000
  dseShareInvestment: number;
  lifeInsurancePremium: number;
  aitAlreadyDeducted: number;     // Source tax already cut by bank/sanchaypatra/salary
  cityZone: 'dhaka_ctg' | 'other_city' | 'outside_city';
}

export interface NbrTaxSlabRow {
  slabLabel: string;
  ratePct: number;
  taxableSlice: number;
  taxAmount: number;
}

export interface NbrTaxResult {
  taxFreeThreshold: number;
  grossTax: number;
  slabs: NbrTaxSlabRow[];
  eligibleInvestmentTotal: number;
  investmentTaxRebate: number;
  minimumTaxFloor: number;
  taxAfterRebate: number;
  aitCreditApplied: number;
  netTaxPayable: number;
  estimatedRefund: number;
  effectiveTaxRatePct: number;
}

export function calculateBangladeshNbrTax(input: NbrTaxInput): NbrTaxResult {
  const thresholdMap: Record<TaxpayerCategory, number> = {
    general: 350000,
    female_senior: 400000,
    disabled: 475000,
    freedom_fighter: 500000,
  };
  const taxFreeThreshold = thresholdMap[input.category] || 350000;
  const income = Math.max(0, input.annualTaxableIncome || 0);

  // Standard NBR progressive bands above tax-free threshold
  const bandDefs = [
    { label: `First ৳${(taxFreeThreshold / 100000).toFixed(2)}L (Tax-Free)`, cap: taxFreeThreshold, rate: 0 },
    { label: 'Next ৳1,00,000 @ 5%', cap: 100000, rate: 5 },
    { label: 'Next ৳4,00,000 @ 10%', cap: 400000, rate: 10 },
    { label: 'Next ৳5,00,000 @ 15%', cap: 500000, rate: 15 },
    { label: 'Next ৳5,00,000 @ 20%', cap: 500000, rate: 20 },
    { label: 'Remaining Balance @ 25%', cap: Number.MAX_SAFE_INTEGER, rate: 25 },
  ];

  let remaining = income;
  const slabs: NbrTaxSlabRow[] = [];
  let grossTax = 0;

  for (const b of bandDefs) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, b.cap);
    const tax = Math.round(slice * (b.rate / 100));
    slabs.push({
      slabLabel: b.label,
      ratePct: b.rate,
      taxableSlice: Math.round(slice),
      taxAmount: tax,
    });
    grossTax += tax;
    remaining -= slice;
  }

  // NBR Allowable Investment Rebate Formula:
  // min(3% of taxable income, 15% of actual allowable investment, ৳10,00,000)
  const eligibleSanchay = Math.min(500000, Math.max(0, input.sanchaypatraInvestment || 0));
  const eligibleDps = Math.min(120000, Math.max(0, input.dpsAnnualDeposit || 0));
  const eligibleInvestmentTotal =
    eligibleSanchay +
    eligibleDps +
    Math.max(0, input.dseShareInvestment || 0) +
    Math.max(0, input.lifeInsurancePremium || 0);

  const rebateCap3Pct = Math.round(income * 0.03);
  const rebate15Pct = Math.round(eligibleInvestmentTotal * 0.15);
  const investmentTaxRebate =
    grossTax > 0 ? Math.min(grossTax, rebateCap3Pct, rebate15Pct, 1000000) : 0;

  const minimumTaxFloor =
    income > taxFreeThreshold
      ? input.cityZone === 'dhaka_ctg'
        ? 5000
        : input.cityZone === 'other_city'
        ? 4000
        : 3000
      : 0;

  const taxAfterRebate =
    income > taxFreeThreshold ? Math.max(minimumTaxFloor, grossTax - investmentTaxRebate) : 0;

  const ait = Math.max(0, input.aitAlreadyDeducted || 0);
  const netTaxPayable = Math.max(0, taxAfterRebate - ait);
  const estimatedRefund = Math.max(0, ait - taxAfterRebate);
  const effectiveTaxRatePct =
    income > 0 ? Math.round((taxAfterRebate / income) * 1000) / 10 : 0;

  return {
    taxFreeThreshold,
    grossTax,
    slabs,
    eligibleInvestmentTotal,
    investmentTaxRebate,
    minimumTaxFloor,
    taxAfterRebate,
    aitCreditApplied: ait,
    netTaxPayable,
    estimatedRefund,
    effectiveTaxRatePct,
  };
}

export interface It10bStatement {
  assessmentYear: string;
  cashAndBankBalances: number;
  sanchaypatraCapital: number;
  fdrAndDpsCapital: number;
  listedDseShares: number;
  realEstateAndPhysicalAssets: number;
  grossAssets: number;
  totalLiabilities: number;
  netWealthIt10b: number;
  surchargeTriggered: boolean; // Wealth > 4 Crore triggers NBR wealth surcharge threshold check
}

export function buildAutoIt10bStatement(params: {
  stocksValue: number;
  physicalAssetsValue: number;
  loansTotal: number;
}): It10bStatement {
  const accounts = TransactionManager.getAccountsWithCash();
  const cashAndBankBalances = accounts.reduce((s, a) => s + (a.currentBalance || 0), 0);
  const paper = PaperAssetsManager.getSummary();
  const grossAssets =
    cashAndBankBalances +
    paper.sanchaypatraTotal +
    paper.fdrTotal +
    paper.dpsTotal +
    params.stocksValue +
    params.physicalAssetsValue;
  const netWealthIt10b = grossAssets - params.loansTotal;
  const y = new Date().getFullYear();

  return {
    assessmentYear: `${y}-${y + 1}`,
    cashAndBankBalances,
    sanchaypatraCapital: paper.sanchaypatraTotal,
    fdrAndDpsCapital: paper.fdrTotal + paper.dpsTotal,
    listedDseShares: params.stocksValue,
    realEstateAndPhysicalAssets: params.physicalAssetsValue,
    grossAssets,
    totalLiabilities: params.loansTotal,
    netWealthIt10b,
    surchargeTriggered: netWealthIt10b >= 40000000,
  };
}

// ==================== 2. SANCHAYPATRA PURCHASE LIMIT TRACKER ====================

export interface SanchaypatraLimitReport {
  totalPrincipal: number;
  individualLimit: number;
  jointLimit: number;
  individualUsedPct: number;
  individualRemaining: number;
  jointUsedPct: number;
  jointRemaining: number;
  threeMonthTotal: number;
  threeMonthLimit: number;
  familyTotal: number;
  familyLimit: number;
  applicableAitPct: 5 | 10;
  statusNote: string;
}

export function computeSanchaypatraLimits(): SanchaypatraLimitReport {
  const allPaper = PaperAssetsManager.getStoredPaperAssets();
  const sps = allPaper.filter((p) => p.type === 'Sanchaypatra');
  const totalPrincipal = sps.reduce((s, p) => s + (p.amount || 0), 0);
  const threeMonthTotal = sps
    .filter((p: any) => (p.name || '').toLowerCase().includes('3-month') || p.payoutInterval === '3 Months')
    .reduce((s, p) => s + (p.amount || 0), 0);
  const familyTotal = sps
    .filter((p: any) => (p.name || '').toLowerCase().includes('family') || (p.name || '').toLowerCase().includes('poribar'))
    .reduce((s, p) => s + (p.amount || 0), 0);

  const individualLimit = 5000000; // 50 Lakh
  const jointLimit = 10000000;     // 1 Crore
  const threeMonthLimit = 3000000; // 30 Lakh single
  const familyLimit = 4500000;     // 45 Lakh Poribar

  const individualUsedPct = Math.min(100, Math.round((totalPrincipal / individualLimit) * 1000) / 10);
  const jointUsedPct = Math.min(100, Math.round((totalPrincipal / jointLimit) * 1000) / 10);
  const applicableAitPct: 5 | 10 = totalPrincipal <= 500000 ? 5 : 10;

  let statusNote = `You have ৳${Math.max(0, individualLimit - totalPrincipal).toLocaleString('en-IN')} remaining under the ৳50L single-name NSD ceiling.`;
  if (totalPrincipal > individualLimit) {
    statusNote = `Exceeds ৳50L individual ceiling — ensure certificates above ৳50L are held under Joint Name (limit ৳1 Crore).`;
  }

  return {
    totalPrincipal,
    individualLimit,
    jointLimit,
    individualUsedPct,
    individualRemaining: Math.max(0, individualLimit - totalPrincipal),
    jointUsedPct,
    jointRemaining: Math.max(0, jointLimit - totalPrincipal),
    threeMonthTotal,
    threeMonthLimit,
    familyTotal,
    familyLimit,
    applicableAitPct,
    statusNote,
  };
}

// ==================== 3. FDR LADDER PLANNER ====================

export interface FdrLadderRung {
  rung: number;
  tenorMonths: number;
  label: string;
  principal: number;
  ratePct: number;
  netProfitAtMaturity: number;
  maturityValue: number;
  maturityDate: string;
}

export function buildFdrLadderPlan(
  totalCapital: number,
  baseAnnualRatePct: number = 9.5,
  aitPct: number = 10
): { rungs: FdrLadderRung[]; totalNetProfit: number; avgMonthlyCashFlow: number } {
  const cap = Math.max(0, totalCapital || 0);
  const defs = [
    { months: 3, label: '3 Months (Quick Liquidity)', rateAdj: -0.75, weight: 0.2 },
    { months: 6, label: '6 Months (Mid Liquidity)', rateAdj: -0.25, weight: 0.25 },
    { months: 12, label: '12 Months (Core Yield)', rateAdj: 0, weight: 0.3 },
    { months: 24, label: '24 Months (High Yield)', rateAdj: 0.5, weight: 0.25 },
  ];

  const today = new Date();
  const rungs: FdrLadderRung[] = defs.map((d, idx) => {
    const principal = Math.round(cap * d.weight);
    const ratePct = Math.max(1, Math.round((baseAnnualRatePct + d.rateAdj) * 100) / 100);
    const gross = principal * (ratePct / 100) * (d.months / 12);
    const netProfit = Math.round(gross * (1 - aitPct / 100));
    const matDt = new Date(today.getFullYear(), today.getMonth() + d.months, today.getDate());
    return {
      rung: idx + 1,
      tenorMonths: d.months,
      label: d.label,
      principal,
      ratePct,
      netProfitAtMaturity: netProfit,
      maturityValue: principal + netProfit,
      maturityDate: matDt.toISOString().slice(0, 10),
    };
  });

  const totalNetProfit = rungs.reduce((s, r) => s + r.netProfitAtMaturity, 0);
  const weightedAnnualNet = rungs.reduce(
    (s, r) => s + r.principal * (r.ratePct / 100) * (1 - aitPct / 100),
    0
  );
  return {
    rungs,
    totalNetProfit,
    avgMonthlyCashFlow: Math.round(weightedAnnualNet / 12),
  };
}

// ==================== 4. LOAN PREPAYMENT OPTIMIZER ====================

export interface LoanPrepaymentResult {
  standardMonthlyEmi: number;
  standardTotalInterest: number;
  newPayoffMonths: number;
  monthsSaved: number;
  newTotalInterest: number;
  interestSaved: number;
}

export function simulateLoanPrepayment(params: {
  principal: number;
  annualRatePct: number;
  remainingMonths: number;
  extraMonthlyPayment: number;
  lumpSumPrepayment: number;
}): LoanPrepaymentResult {
  const P = Math.max(0, params.principal || 0);
  const r = Math.max(0, (params.annualRatePct || 0) / 100 / 12);
  const n = Math.max(1, Math.round(params.remainingMonths || 12));

  const emi =
    r > 0
      ? (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)
      : P / n;
  const standardTotalInterest = Math.max(0, Math.round(emi * n - P));

  // Simulate month-by-month with lump-sum prepayment + extra monthly payment
  let bal = Math.max(0, P - Math.max(0, params.lumpSumPrepayment || 0));
  let newTotalInterest = 0;
  let months = 0;
  const monthlyPay = emi + Math.max(0, params.extraMonthlyPayment || 0);

  while (bal > 1 && months < n * 2) {
    const interestThisMonth = bal * r;
    const principalPaid = Math.min(bal, Math.max(1, monthlyPay - interestThisMonth));
    newTotalInterest += interestThisMonth;
    bal -= principalPaid;
    months++;
  }

  return {
    standardMonthlyEmi: Math.round(emi),
    standardTotalInterest,
    newPayoffMonths: months,
    monthsSaved: Math.max(0, n - months),
    newTotalInterest: Math.round(newTotalInterest),
    interestSaved: Math.max(0, standardTotalInterest - Math.round(newTotalInterest)),
  };
}

// ==================== 5. GOLD-LINKED ZAKAT CALCULATOR ====================

export interface GoldZakatResult {
  goldNisabThreshold: number;   // 7.5 Bhori Gold
  silverNisabThreshold: number; // 52.5 Bhori Silver
  zakatableWealth: number;
  isZakatObligatoryGold: boolean;
  isZakatObligatorySilver: boolean;
  zakatDueBdt: number;
}

export function calculateGoldLinkedZakat(params: {
  goldRatePerBhori: number;
  silverRatePerBhori: number;
  cashAndBanks: number;
  sanchaypatraFdrDps: number;
  stocksValue: number;
  goldJewelryValue: number;
  shortTermDebt: number;
}): GoldZakatResult {
  const goldNisabThreshold = Math.round(7.5 * (params.goldRatePerBhori || 142000));
  const silverNisabThreshold = Math.round(52.5 * (params.silverRatePerBhori || 2200));
  const zakatableWealth = Math.max(
    0,
    (params.cashAndBanks || 0) +
      (params.sanchaypatraFdrDps || 0) +
      (params.stocksValue || 0) +
      (params.goldJewelryValue || 0) -
      (params.shortTermDebt || 0)
  );
  const isZakatObligatoryGold = zakatableWealth >= goldNisabThreshold;
  const isZakatObligatorySilver = zakatableWealth >= silverNisabThreshold;
  const zakatDueBdt = isZakatObligatorySilver ? Math.round(zakatableWealth * 0.025) : 0;

  return {
    goldNisabThreshold,
    silverNisabThreshold,
    zakatableWealth,
    isZakatObligatoryGold,
    isZakatObligatorySilver,
    zakatDueBdt,
  };
}

// ==================== 6. MULTI-CURRENCY & REMITTANCE (2.5% BD INCENTIVE) ====================

export const BD_FX_RATES: Record<string, { name: string; symbol: string; bdtRate: number }> = {
  USD: { name: 'US Dollar', symbol: '$', bdtRate: 119.5 },
  SAR: { name: 'Saudi Riyal', symbol: '﷼', bdtRate: 31.85 },
  AED: { name: 'UAE Dirham', symbol: 'د.إ', bdtRate: 32.54 },
  GBP: { name: 'British Pound', symbol: '£', bdtRate: 151.4 },
  EUR: { name: 'Euro', symbol: '€', bdtRate: 126.2 },
  MYR: { name: 'Malaysian Ringgit', symbol: 'RM', bdtRate: 26.8 },
  SGD: { name: 'Singapore Dollar', symbol: 'S$', bdtRate: 88.9 },
  QAR: { name: 'Qatari Riyal', symbol: 'QR', bdtRate: 32.8 },
};

export function convertRemittanceToBdt(
  foreignAmount: number,
  currencyCode: string,
  includeGovtIncentive: boolean = true,
  customRate?: number
): {
  rateUsed: number;
  baseBdt: number;
  govtIncentive25Pct: number;
  totalReceivedBdt: number;
} {
  const rateUsed = customRate && customRate > 0 ? customRate : BD_FX_RATES[currencyCode]?.bdtRate || 119.5;
  const baseBdt = Math.round(Math.max(0, foreignAmount || 0) * rateUsed);
  const govtIncentive25Pct = includeGovtIncentive ? Math.round(baseBdt * 0.025) : 0;
  return {
    rateUsed,
    baseBdt,
    govtIncentive25Pct,
    totalReceivedBdt: baseBdt + govtIncentive25Pct,
  };
}

// ==================== 7. NET WORTH MONTHLY SNAPSHOT HISTORY ====================

export interface NetWorthSnapshot {
  monthKey: string; // YYYY-MM
  recordedAt: string;
  netWorth: number;
  cashAndBanks: number;
  paperSavings: number;
  stocksValue: number;
  physicalAssets: number;
  loansTotal: number;
}

const NW_HISTORY_KEY = 'mh_net_worth_snapshots';

export class NetWorthHistoryService {
  public static getSnapshots(): NetWorthSnapshot[] {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(NW_HISTORY_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.sort((a, b) => a.monthKey.localeCompare(b.monthKey));
          }
        }
      }
    } catch (e) {}
    return [];
  }

  public static recordCurrentSnapshot(
    data: Omit<NetWorthSnapshot, 'monthKey' | 'recordedAt'>,
    userId?: string | null
  ): NetWorthSnapshot[] {
    const now = new Date();
    const monthKey = now.toISOString().slice(0, 7);
    const snap: NetWorthSnapshot = {
      ...data,
      monthKey,
      recordedAt: now.toISOString(),
    };
    const existing = this.getSnapshots().filter((s) => s.monthKey !== monthKey);
    const next = [...existing, snap].sort((a, b) => a.monthKey.localeCompare(b.monthKey)).slice(-36);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(NW_HISTORY_KEY, JSON.stringify(next));
      }
      if (userId) {
        FirebaseCloudSync.pushCategory('net_worth_history', next, userId);
      }
    } catch (e) {}
    return next;
  }
}
