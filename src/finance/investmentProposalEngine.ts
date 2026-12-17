import { TransactionManager, CASH_IN_HAND_ID } from '../services/transactionManager';
import {
  PaperAssetsManager,
  FDRAsset,
  DPSAsset,
  SanchaypatraAsset,
} from '../services/paperAssetsManager';

export type ProposalStrategyMode =
  | 'conservative_passive'
  | 'balanced_wealth'
  | 'business_hybrid';

export interface ProposalAllocationRow {
  si: number;
  id: string;
  instrumentType: 'Sanchaypatra' | 'FDR' | 'DPS' | 'DSE Stock' | 'Business / SME' | 'Liquid Buffer';
  title: string;
  institutionOrVehicle: string;
  fundingSource: string;
  allocatedAmount: number;
  allocationPct: number;
  expectedGrossRatePct: number;
  sourceTaxPct: number;
  payoutSchedule: 'Monthly' | '3 Months' | 'Quarterly Dividend' | 'Monthly Cashflow' | 'At Maturity';
  estimatedNetMonthlyIncome: number;
  tenorMonths: number;
  rationale: string;
  quickEntryType?: 'fdr' | 'dps' | 'sanchaypatra' | 'stock';
}

export interface FinancialInvestmentProposal {
  strategyMode: ProposalStrategyMode;
  strategyTitle: string;
  strategyTagline: string;
  // Live Financial Snapshot Inputs
  cashInHand: number;
  bankLiquidTotal: number;
  topLiquidBankName: string;
  totalLiquidCash: number;
  existingSanchaypatra: number;
  remainingNsdSingleQuota: number;
  existingFdr: number;
  existingDps: number;
  existingStocks: number;
  existingPhysicalAssets: number;
  idlePhysicalAssetsValue: number;
  totalExistingAssets: number;
  monthlyExpenseAvg: number;
  monthlyIncomeAvg: number;
  monthlySurplus: number;
  // Capital Sizing
  emergencyMonths: number;
  emergencyReserveHeld: number;
  liveDeployableCapital: number;
  activeProposalBudget: number;
  isUsingCustomBudget: boolean;
  // Output Metrics
  allocations: ProposalAllocationRow[];
  totalAllocated: number;
  blendedNetAnnualYieldPct: number;
  projectedNewMonthlyIncome: number;
  projectedNewAnnualIncome: number;
  existingMonthlyPassiveIncome: number;
  combinedPostProposalMonthlyPassive: number;
  expenseCoverageBeforePct: number;
  expenseCoverageAfterPct: number;
  assetRebalanceAdvisories: string[];
}

function readLocalArray<T>(key: string): T[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {}
  return [];
}

function roundToThousand(val: number): number {
  if (val <= 0) return 0;
  if (val < 10000) return Math.round(val / 500) * 500;
  return Math.round(val / 1000) * 1000;
}

export function generateFinancialInvestmentProposal(options?: {
  strategyMode?: ProposalStrategyMode;
  emergencyMonths?: number;
  customBudgetOverride?: number | null;
}): FinancialInvestmentProposal {
  const strategyMode = options?.strategyMode || 'balanced_wealth';
  const emergencyMonths = options?.emergencyMonths ?? 6;

  // 1. Live Liquid Accounts
  const accounts = TransactionManager.getAccountsWithCash();
  const cashAcc = accounts.find(
    (a) => a.id === CASH_IN_HAND_ID || a.accountType === 'Physical Cash'
  );
  const bankAccs = accounts.filter(
    (a) => a.id !== CASH_IN_HAND_ID && a.accountType !== 'Physical Cash'
  );

  const cashInHand = Math.max(0, cashAcc?.currentBalance || 0);
  const bankLiquidTotal = bankAccs.reduce((s, a) => s + Math.max(0, a.currentBalance || 0), 0);
  const totalLiquidCash = cashInHand + bankLiquidTotal;

  const sortedBanks = [...bankAccs].sort((a, b) => (b.currentBalance || 0) - (a.currentBalance || 0));
  const topLiquidBankName = sortedBanks[0]?.bankName || 'Primary Commercial Bank';

  // 2. Existing Financial & Physical Assets
  const paperAssets = PaperAssetsManager.getStoredPaperAssets();
  const sps = paperAssets.filter((p) => p.type === 'Sanchaypatra') as SanchaypatraAsset[];
  const fdrs = paperAssets.filter((p) => p.type === 'FDR') as FDRAsset[];
  const dpsList = paperAssets.filter((p) => p.type === 'DPS') as DPSAsset[];

  const existingSanchaypatra = sps.reduce((s, a) => s + (a.amount || 0), 0);
  const existingFdr = fdrs.reduce((s, a) => s + (a.amount || 0), 0);
  const existingDps = dpsList.reduce((s, a) => s + (a.totalDepositedSoFar || 0), 0);
  const remainingNsdSingleQuota = Math.max(0, 5000000 - existingSanchaypatra);

  const stocks = readLocalArray<any>('mh_user_stocks');
  const existingStocks = stocks.reduce(
    (s, st) => s + (Number(st.quantity) || 0) * (Number(st.currentPrice || st.buyPrice) || 0),
    0
  );

  const physicalAssets = readLocalArray<any>('mh_user_assets');
  const existingPhysicalAssets = physicalAssets.reduce(
    (s, a) => s + (Number(a.currentValuation) || 0),
    0
  );
  const idlePhysicalAssetsValue = physicalAssets
    .filter((a) => !a.monthlyIncome || Number(a.monthlyIncome) <= 0)
    .reduce((s, a) => s + (Number(a.currentValuation) || 0), 0);
  const physicalMonthlyRent = physicalAssets.reduce(
    (s, a) => s + (Number(a.monthlyIncome) || 0),
    0
  );

  const existingPaperMonthlyPassive =
    sps.reduce((s, a) => s + (a.monthlyProfit || 0), 0) +
    fdrs.reduce((s, a) => s + (a.monthlyReturn || 0), 0);
  const existingStockMonthlyDividendEst = Math.round((existingStocks * 0.045) / 12);
  const existingMonthlyPassiveIncome =
    existingPaperMonthlyPassive + physicalMonthlyRent + existingStockMonthlyDividendEst;

  // 3. Monthly Income & Expense Burn Analysis (Last 90 Days / Active Month)
  const expenses = TransactionManager.getStoredExpenses();
  const incomes = TransactionManager.getStoredIncomes();
  const now = new Date();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);

  const recentExp = expenses.filter((e) => (e.date || '') >= ninetyDaysAgo);
  const recentInc = incomes.filter((i) => (i.date || '') >= ninetyDaysAgo);

  const distinctExpMonths = new Set(recentExp.map((e) => (e.date || '').slice(0, 7))).size;
  const distinctIncMonths = new Set(recentInc.map((i) => (i.date || '').slice(0, 7))).size;

  const monthlyExpenseAvg =
    recentExp.length > 0
      ? Math.round(
          recentExp.reduce((s, e) => s + (Number(e.amount) || 0), 0) /
            Math.max(1, distinctExpMonths)
        )
      : expenses.length > 0
      ? Math.round(expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0) / Math.max(1, new Set(expenses.map((e) => (e.date || '').slice(0, 7))).size))
      : 40000;

  const monthlyIncomeAvg =
    recentInc.length > 0
      ? Math.round(
          recentInc.reduce((s, i) => s + (Number(i.amount) || 0), 0) /
            Math.max(1, distinctIncMonths)
        )
      : existingMonthlyPassiveIncome > 0
      ? existingMonthlyPassiveIncome
      : 85000;

  const monthlySurplus = Math.max(0, monthlyIncomeAvg - monthlyExpenseAvg);

  // 4. Deployable Capital Computation
  const emergencyReserveHeld = Math.min(
    totalLiquidCash,
    Math.round(monthlyExpenseAvg * emergencyMonths)
  );
  const liveDeployableCapital = Math.max(0, totalLiquidCash - emergencyReserveHeld);

  const isUsingCustomBudget =
    typeof options?.customBudgetOverride === 'number' && options.customBudgetOverride > 0;
  const fallbackStarterBudget =
    liveDeployableCapital >= 25000
      ? liveDeployableCapital
      : totalLiquidCash >= 50000
      ? Math.round(totalLiquidCash * 0.65)
      : Math.max(100000, monthlySurplus * 12);

  const activeProposalBudget = isUsingCustomBudget
    ? Math.round(options!.customBudgetOverride!)
    : roundToThousand(fallbackStarterBudget);

  const primaryFundingLabel =
    cashInHand > bankLiquidTotal && cashInHand > 50000
      ? `Cash in Hand (৳${cashInHand.toLocaleString('en-IN')})`
      : bankLiquidTotal > 0
      ? `${topLiquidBankName} + Cash Reserves`
      : 'Deployable Liquid & Monthly Surplus';

  // 5. Strategy Metadata & Allocation Builder
  let strategyTitle = 'Balanced Passive & Growth Wealth Proposal';
  let strategyTagline =
    'Optimizes sovereign Sanchaypatra quota, staggered Bank FDR cash flow, and blue-chip dividend equities.';

  const rows: Omit<ProposalAllocationRow, 'si'>[] = [];

  if (strategyMode === 'conservative_passive') {
    strategyTitle = 'Conservative Guaranteed Passive Income Proposal';
    strategyTagline =
      '100% capital-protected Bangladesh sovereign & top-tier bank instruments paying steady monthly & quarterly profit.';

    const spRoom = Math.min(remainingNsdSingleQuota, Math.round(activeProposalBudget * 0.45));
    const spAlloc = spRoom >= 100000 ? Math.floor(spRoom / 100000) * 100000 : 0;
    const remainder = Math.max(0, activeProposalBudget - spAlloc);
    const fdrMonthlyAlloc = roundToThousand(remainder * 0.6);
    const fdrShortAlloc = Math.max(0, remainder - fdrMonthlyAlloc);

    if (spAlloc > 0) {
      const netMo = Math.round((spAlloc * 0.1177 * 0.9) / 12);
      rows.push({
        id: 'prop_sp',
        instrumentType: 'Sanchaypatra',
        title: '3-Month Profit Based Sanchaypatra',
        institutionOrVehicle: 'Sonali Bank PLC / NSD Bureau',
        fundingSource: primaryFundingLabel,
        allocatedAmount: spAlloc,
        allocationPct: Math.round((spAlloc / activeProposalBudget) * 100),
        expectedGrossRatePct: 11.77,
        sourceTaxPct: 10,
        payoutSchedule: '3 Months',
        estimatedNetMonthlyIncome: netMo,
        tenorMonths: 36,
        rationale: `Uses your remaining NSD single-TIN quota (৳${remainingNsdSingleQuota.toLocaleString('en-IN')} available) for risk-free quarterly payouts.`,
        quickEntryType: 'sanchaypatra',
      });
    }

    if (fdrMonthlyAlloc > 0) {
      const netMo = Math.round((fdrMonthlyAlloc * 0.1025 * 0.9) / 12);
      rows.push({
        id: 'prop_fdr_12m',
        instrumentType: 'FDR',
        title: '12-Month Monthly-Profit Bank FDR',
        institutionOrVehicle: 'BRAC Bank / City Bank / EBL (AAA Tier)',
        fundingSource: primaryFundingLabel,
        allocatedAmount: fdrMonthlyAlloc,
        allocationPct: Math.round((fdrMonthlyAlloc / activeProposalBudget) * 100),
        expectedGrossRatePct: 10.25,
        sourceTaxPct: 10,
        payoutSchedule: 'Monthly',
        estimatedNetMonthlyIncome: netMo,
        tenorMonths: 12,
        rationale: 'Generates direct monthly bank credit to cover recurring household utility and living bills.',
        quickEntryType: 'fdr',
      });
    }

    if (fdrShortAlloc > 0) {
      const netMo = Math.round((fdrShortAlloc * 0.0975 * 0.9) / 12);
      rows.push({
        id: 'prop_fdr_3m',
        instrumentType: 'FDR',
        title: '3-Month Auto-Rollover Liquidity FDR',
        institutionOrVehicle: `${topLiquidBankName} / IDLC Finance`,
        fundingSource: cashInHand > 25000 ? 'Idle Cash in Hand Wallet' : primaryFundingLabel,
        allocatedAmount: fdrShortAlloc,
        allocationPct: Math.max(1, 100 - rows.reduce((s, r) => s + r.allocationPct, 0)),
        expectedGrossRatePct: 9.75,
        sourceTaxPct: 10,
        payoutSchedule: '3 Months',
        estimatedNetMonthlyIncome: netMo,
        tenorMonths: 3,
        rationale: 'Converts zero-yield idle Cash in Hand into short-cycle 90-day liquidity with zero long lock-in.',
        quickEntryType: 'fdr',
      });
    }
  } else if (strategyMode === 'balanced_wealth') {
    strategyTitle = 'Balanced Wealth & Dividend Cash-Flow Proposal';
    strategyTagline =
      'Blends sovereign/bank fixed income (70%) with high-dividend DSE blue-chip equities (20%) & disciplined DPS (10%).';

    const spCandidate = Math.min(remainingNsdSingleQuota, Math.round(activeProposalBudget * 0.35));
    const spAlloc = spCandidate >= 100000 ? Math.floor(spCandidate / 100000) * 100000 : 0;
    const fdrPool = roundToThousand((activeProposalBudget - spAlloc) * (spAlloc > 0 ? 0.55 : 0.65));
    const stockAlloc = roundToThousand((activeProposalBudget - spAlloc - fdrPool) * 0.65);
    const dpsSeedAlloc = Math.max(0, activeProposalBudget - spAlloc - fdrPool - stockAlloc);

    if (spAlloc > 0) {
      rows.push({
        id: 'bal_sp',
        instrumentType: 'Sanchaypatra',
        title: 'Govt. 3-Month / 5-Year Sanchaypatra',
        institutionOrVehicle: 'Sonali Bank / Bangladesh Bank NSD',
        fundingSource: primaryFundingLabel,
        allocatedAmount: spAlloc,
        allocationPct: Math.round((spAlloc / activeProposalBudget) * 100),
        expectedGrossRatePct: 11.77,
        sourceTaxPct: 10,
        payoutSchedule: '3 Months',
        estimatedNetMonthlyIncome: Math.round((spAlloc * 0.1177 * 0.9) / 12),
        tenorMonths: 36,
        rationale: 'Anchors portfolio with highest sovereign risk-free yield in Bangladesh.',
        quickEntryType: 'sanchaypatra',
      });
    }

    if (fdrPool > 0) {
      rows.push({
        id: 'bal_fdr',
        instrumentType: 'FDR',
        title: '6M / 12M Staggered Bank FDR Ladder',
        institutionOrVehicle: 'Eastern Bank (EBL) / BRAC Bank PLC',
        fundingSource: primaryFundingLabel,
        allocatedAmount: fdrPool,
        allocationPct: Math.round((fdrPool / activeProposalBudget) * 100),
        expectedGrossRatePct: 10.25,
        sourceTaxPct: 10,
        payoutSchedule: 'Monthly',
        estimatedNetMonthlyIncome: Math.round((fdrPool * 0.1025 * 0.9) / 12),
        tenorMonths: 12,
        rationale: existingFdr === 0
          ? 'You currently hold ৳0 in Bank FDR — adds diversified private-bank monthly passive income.'
          : 'Expands your Bank FDR ladder so one deposit matures every 6 months.',
        quickEntryType: 'fdr',
      });
    }

    if (stockAlloc > 0) {
      rows.push({
        id: 'bal_dse',
        instrumentType: 'DSE Stock',
        title: 'DSE Dividend Aristocrat Basket (SQURPHARMA, GP, MARICO, BRACBANK)',
        institutionOrVehicle: 'Dhaka Stock Exchange (BO Account)',
        fundingSource: primaryFundingLabel,
        allocatedAmount: stockAlloc,
        allocationPct: Math.round((stockAlloc / activeProposalBudget) * 100),
        expectedGrossRatePct: 13.5,
        sourceTaxPct: 10,
        payoutSchedule: 'Quarterly Dividend',
        estimatedNetMonthlyIncome: Math.round((stockAlloc * 0.065) / 12), // ~6.5% cash dividend + capital upside
        tenorMonths: 24,
        rationale: 'Provides 6%–7% cash dividend yield plus 7%+ long-term inflation-beating capital growth.',
        quickEntryType: 'stock',
      });
    }

    if (dpsSeedAlloc > 0) {
      rows.push({
        id: 'bal_dps',
        instrumentType: 'DPS',
        title: 'High-Yield Compounding DPS Reserve Pool',
        institutionOrVehicle: 'City Bank / Dutch-Bangla Bank (Auto-Debit)',
        fundingSource: cashInHand > 20000 ? 'Cash in Hand Deposit' : 'Monthly Bank Auto-Debit',
        allocatedAmount: dpsSeedAlloc,
        allocationPct: Math.max(1, 100 - rows.reduce((s, r) => s + r.allocationPct, 0)),
        expectedGrossRatePct: 9.5,
        sourceTaxPct: 5,
        payoutSchedule: 'At Maturity',
        estimatedNetMonthlyIncome: Math.round((dpsSeedAlloc * 0.095 * 0.95) / 12),
        tenorMonths: 36,
        rationale: `Funds ${Math.max(1, Math.round(dpsSeedAlloc / 12)) === 0 ? 'monthly' : `৳${Math.round(dpsSeedAlloc / 12).toLocaleString('en-IN')}/mo`} disciplined compounding for medium-term wealth milestones.`,
        quickEntryType: 'dps',
      });
    }
  } else {
    strategyTitle = 'Entrepreneur Business + Passive Cash-Flow Proposal';
    strategyTagline =
      'Protects 50% in guaranteed Monthly FDR/Sanchaypatra while deploying 35% into high-ROI Business/SME assets & 15% working reserve.';

    const passiveAnchor = roundToThousand(activeProposalBudget * 0.5);
    const smeCapital = roundToThousand(activeProposalBudget * 0.35);
    const bizReserve = Math.max(0, activeProposalBudget - passiveAnchor - smeCapital);

    rows.push({
      id: 'biz_fdr_anchor',
      instrumentType: 'FDR',
      title: 'Monthly-Payout Family Safety FDR / Sanchaypatra Anchor',
      institutionOrVehicle: remainingNsdSingleQuota >= passiveAnchor ? 'Sonali Bank Sanchaypatra' : 'BRAC Bank / EBL Monthly FDR',
      fundingSource: primaryFundingLabel,
      allocatedAmount: passiveAnchor,
      allocationPct: 50,
      expectedGrossRatePct: remainingNsdSingleQuota >= passiveAnchor ? 11.77 : 10.25,
      sourceTaxPct: 10,
      payoutSchedule: 'Monthly',
      estimatedNetMonthlyIncome: Math.round(
        (passiveAnchor * ((remainingNsdSingleQuota >= passiveAnchor ? 11.77 : 10.25) / 100) * 0.9) / 12
      ),
      tenorMonths: 12,
      rationale: 'Never risk 100% of cash in business: locks 50% principal so monthly passive profit covers household bills.',
      quickEntryType: remainingNsdSingleQuota >= passiveAnchor ? 'sanchaypatra' : 'fdr',
    });

    rows.push({
      id: 'biz_sme_core',
      instrumentType: 'Business / SME',
      title:
        smeCapital >= 1000000
          ? 'Scalable SME Distribution / Franchise / Commercial Outlet'
          : smeCapital >= 300000
          ? 'Fast-Turnover FMCG / Pharmacy / Agro-Supply / E-Commerce Inventory'
          : 'Low-Overhead Service / Digital Commerce / Trading Micro-Venture',
      institutionOrVehicle: 'Dedicated Business Current A/C & Project Ledger',
      fundingSource: primaryFundingLabel,
      allocatedAmount: smeCapital,
      allocationPct: 35,
      expectedGrossRatePct: 24.0,
      sourceTaxPct: 0,
      payoutSchedule: 'Monthly Cashflow',
      estimatedNetMonthlyIncome: Math.round((smeCapital * 0.22) / 12),
      tenorMonths: 12,
      rationale: 'Targets 1.8%–2.2% monthly net margin on inventory/service turnover tracked inside Money-Honey Projects.',
    });

    rows.push({
      id: 'biz_contingency',
      instrumentType: 'Liquid Buffer',
      title: '3-Month Callable Business Working Capital FDR',
      institutionOrVehicle: topLiquidBankName,
      fundingSource: cashInHand > 20000 ? 'Cash in Hand + Bank' : primaryFundingLabel,
      allocatedAmount: bizReserve,
      allocationPct: 15,
      expectedGrossRatePct: 8.5,
      sourceTaxPct: 10,
      payoutSchedule: '3 Months',
      estimatedNetMonthlyIncome: Math.round((bizReserve * 0.085 * 0.9) / 12),
      tenorMonths: 3,
      rationale: 'Protects your venture against slow sales months or supplier discounts without borrowing high-interest loans.',
      quickEntryType: 'fdr',
    });
  }

  const allocations: ProposalAllocationRow[] = rows.map((r, i) => ({
    ...r,
    si: i + 1,
  }));

  const totalAllocated = allocations.reduce((s, r) => s + r.allocatedAmount, 0);
  const projectedNewMonthlyIncome = allocations.reduce(
    (s, r) => s + r.estimatedNetMonthlyIncome,
    0
  );
  const projectedNewAnnualIncome = projectedNewMonthlyIncome * 12;
  const blendedNetAnnualYieldPct =
    totalAllocated > 0
      ? Math.round(((projectedNewAnnualIncome / totalAllocated) * 100) * 100) / 100
      : 0;

  const combinedPostProposalMonthlyPassive =
    existingMonthlyPassiveIncome + projectedNewMonthlyIncome;
  const safeMonthlyExp = Math.max(1, monthlyExpenseAvg);
  const expenseCoverageBeforePct = Math.min(
    999,
    Math.round((existingMonthlyPassiveIncome / safeMonthlyExp) * 100)
  );
  const expenseCoverageAfterPct = Math.min(
    999,
    Math.round((combinedPostProposalMonthlyPassive / safeMonthlyExp) * 100)
  );

  // Asset-Grounded Strategic Advisories
  const advisories: string[] = [];
  if (cashInHand > 50000) {
    const lostMonthly = Math.round(((cashInHand - 25000) * 0.1 * 0.9) / 12);
    advisories.push(
      `Idle Cash in Hand Alert: You hold ৳${cashInHand.toLocaleString('en-IN')} in physical cash earning 0%. Moving ৳${(cashInHand - 25000).toLocaleString('en-IN')} into a 3M/12M FDR unlocks +৳${lostMonthly.toLocaleString('en-IN')}/month net profit.`
    );
  }
  if (remainingNsdSingleQuota > 0 && existingSanchaypatra > 0) {
    advisories.push(
      `Sanchaypatra Ceiling Check: You hold ৳${existingSanchaypatra.toLocaleString('en-IN')} in Sanchaypatra, leaving ৳${remainingNsdSingleQuota.toLocaleString('en-IN')} room under the ৳50 Lakh single-TIN NSD limit.`
    );
  } else if (existingSanchaypatra >= 5000000) {
    advisories.push(
      `NSD ৳50L Single-TIN Ceiling Reached: Direct new fixed-income cash into Bank FDRs, Bangladesh Govt Treasury Bonds (BGTB 11.5%+), or Joint/Spouse TIN Sanchaypatra.`
    );
  }
  if (idlePhysicalAssetsValue > 0) {
    advisories.push(
      `Idle Physical Assets Detected (৳${idlePhysicalAssetsValue.toLocaleString('en-IN')} generating ৳0/mo): Leasing, commercial conversion, or partial reallocation at 10% yield could add +৳${Math.round((idlePhysicalAssetsValue * 0.09) / 12).toLocaleString('en-IN')}/month.`
    );
  }
  if (monthlySurplus > 10000) {
    advisories.push(
      `Monthly Cash-Flow Surplus (+৳${monthlySurplus.toLocaleString('en-IN')}/mo): Automating 50% (৳${Math.round(monthlySurplus * 0.5).toLocaleString('en-IN')}/mo) into a recurring DPS on salary day builds ৳${Math.round(monthlySurplus * 0.5 * 43).toLocaleString('en-IN')} in 3 years.`
    );
  }

  return {
    strategyMode,
    strategyTitle,
    strategyTagline,
    cashInHand,
    bankLiquidTotal,
    topLiquidBankName,
    totalLiquidCash,
    existingSanchaypatra,
    remainingNsdSingleQuota,
    existingFdr,
    existingDps,
    existingStocks,
    existingPhysicalAssets,
    idlePhysicalAssetsValue,
    totalExistingAssets:
      totalLiquidCash +
      existingSanchaypatra +
      existingFdr +
      existingDps +
      existingStocks +
      existingPhysicalAssets,
    monthlyExpenseAvg,
    monthlyIncomeAvg,
    monthlySurplus,
    emergencyMonths,
    emergencyReserveHeld,
    liveDeployableCapital,
    activeProposalBudget,
    isUsingCustomBudget,
    allocations,
    totalAllocated,
    blendedNetAnnualYieldPct,
    projectedNewMonthlyIncome,
    projectedNewAnnualIncome,
    existingMonthlyPassiveIncome,
    combinedPostProposalMonthlyPassive,
    expenseCoverageBeforePct,
    expenseCoverageAfterPct,
    assetRebalanceAdvisories: advisories,
  };
}

export function printOrSaveProposalPdf(
  proposal: FinancialInvestmentProposal,
  ownerName = 'Account Holder'
): void {
  if (typeof window === 'undefined') return;
  const dateStr = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Financial Investment Proposal - ${ownerName}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0F172A; padding: 20px; background: #FFF; }
    .hdr { display: flex; justify-content: space-between; border-bottom: 3px solid #0F172A; padding-bottom: 12px; margin-bottom: 14px; }
    .h1 { font-size: 20px; font-weight: 900; }
    .sub { font-size: 12px; color: #475569; margin-top: 3px; }
    .grid { display: flex; gap: 10px; margin-bottom: 14px; }
    .box { flex: 1; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; }
    .lbl { font-size: 10px; font-weight: 800; color: #475569; text-transform: uppercase; }
    .val { font-size: 16px; font-weight: 900; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 14px; }
    th { background: #0F172A; color: #FFF; padding: 8px; text-align: left; border: 1px solid #0F172A; }
    td { padding: 8px; border: 1px solid #CBD5E1; vertical-align: top; }
    tr:nth-child(even) td { background: #F8FAFC; }
    tfoot td { background: #F0FDF4 !important; font-weight: 900; border-top: 2px solid #16A34A; }
    .adv { background: #F8FAFC; border-left: 4px solid #0F172A; padding: 10px 12px; font-size: 11.5px; margin-top: 8px; }
    .btn { background: #0F172A; color: #FFF; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 800; cursor: pointer; margin-bottom: 12px; }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">🖨️ Print / Save Proposal as PDF</button></div>
  <div class="hdr">
    <div>
      <div class="h1">${proposal.strategyTitle}</div>
      <div class="sub">${proposal.strategyTagline}</div>
    </div>
    <div style="text-align:right;font-size:11.5px;color:#475569;">
      <div><strong>Client:</strong> ${ownerName}</div>
      <div><strong>Date:</strong> ${dateStr}</div>
    </div>
  </div>
  <div class="grid">
    <div class="box"><div class="lbl">Cash in Hand + Banks</div><div class="val">৳ ${proposal.totalLiquidCash.toLocaleString('en-IN')}</div></div>
    <div class="box"><div class="lbl">${proposal.emergencyMonths}M Emergency Buffer</div><div class="val">৳ ${proposal.emergencyReserveHeld.toLocaleString('en-IN')}</div></div>
    <div class="box"><div class="lbl">Proposed Allocation</div><div class="val">৳ ${proposal.totalAllocated.toLocaleString('en-IN')}</div></div>
    <div class="box"><div class="lbl">New Net Monthly Income</div><div class="val" style="color:#15803D;">+৳ ${proposal.projectedNewMonthlyIncome.toLocaleString('en-IN')}/mo</div></div>
    <div class="box"><div class="lbl">Expense Coverage</div><div class="val">${proposal.expenseCoverageBeforePct}% → ${proposal.expenseCoverageAfterPct}%</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Si</th>
        <th>Type</th>
        <th>Proposed Instrument</th>
        <th>Recommended Bank / Vehicle</th>
        <th style="text-align:right;">Allocation (৳)</th>
        <th>Share</th>
        <th>Rate %</th>
        <th>Payout</th>
        <th style="text-align:right;">Est. Net / Mo</th>
        <th>Rationale</th>
      </tr>
    </thead>
    <tbody>
      ${proposal.allocations
        .map(
          (r) => `<tr>
        <td>${r.si}</td>
        <td><strong>${r.instrumentType}</strong></td>
        <td><strong>${r.title}</strong></td>
        <td>${r.institutionOrVehicle}</td>
        <td style="text-align:right;"><strong>৳ ${r.allocatedAmount.toLocaleString('en-IN')}</strong></td>
        <td>${r.allocationPct}%</td>
        <td>${r.expectedGrossRatePct}%</td>
        <td>${r.payoutSchedule}</td>
        <td style="text-align:right;color:#15803D;font-weight:800;">+৳ ${r.estimatedNetMonthlyIncome.toLocaleString('en-IN')}</td>
        <td>${r.rationale}</td>
      </tr>`
        )
        .join('')}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">TOTAL PROPOSED CAPITAL DEPLOYMENT</td>
        <td style="text-align:right;">৳ ${proposal.totalAllocated.toLocaleString('en-IN')}</td>
        <td>100%</td>
        <td>Net ${proposal.blendedNetAnnualYieldPct}%</td>
        <td>Monthly Eq.</td>
        <td style="text-align:right;color:#15803D;">+৳ ${proposal.projectedNewMonthlyIncome.toLocaleString('en-IN')}/mo</td>
        <td>Annual Net Gain: +৳ ${proposal.projectedNewAnnualIncome.toLocaleString('en-IN')}/yr</td>
      </tr>
    </tfoot>
  </table>
  ${proposal.assetRebalanceAdvisories.map((a) => `<div class="adv">• ${a}</div>`).join('')}
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1120,height=780');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 450);
  } else {
    window.print();
  }
}
