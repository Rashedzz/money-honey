/**
 * Money-Honey Super-Intelligence Wealth Engine
 * Unified cross-portfolio AI intelligence synthesizing:
 * - Liquid Cash & Bank Reserves
 * - Govt. Sanchaypatra, Bank FDR & Monthly DPS
 * - Bangladesh Stock Market (DSE / CSE) Holdings & Live Signals
 * - Physical Assets (Land, Flats, Gold, Vehicles)
 * - Business & Personal Projects P&L
 * - Monthly Budgets, Incomes, Expenses & Loans
 */

import { TransactionManager } from '../services/transactionManager';
import { PaperAssetsManager, InvestmentDepositScheduleRow } from '../services/paperAssetsManager';
import { CategoryManager } from '../services/categoryManager';
import { liveStockFeedService } from '../services/liveStockFeedService';
import { evaluateAssets, AssetItem } from './assetEvaluation';
import { calculatePortfolioSummary, StockHolding } from './stocks';

export interface IntelligencePillar {
  id: string;
  label: string;
  score: number; // 0..100
  status: 'Optimal' | 'Healthy' | 'Watch' | 'Action Needed';
  metricDisplay: string;
  plainExplanation: string;
  color: string;
}

export interface SmartAiRecommendation {
  id: string;
  priority: 'HIGH' | 'MEDIUM' | 'OPPORTUNITY';
  category: 'Cash Optimization' | 'Passive Yield' | 'Budget Alert' | 'DSE Market' | 'Debt Shield' | 'Tax & Zakat';
  title: string;
  detail: string;
  impactLabel: string;
  actionTab: string;
  actionLabel: string;
}

export interface WealthProjectionPoint {
  year: number;
  label: string;
  projectedNetWorth: number;
  projectedMonthlyPassive: number;
  cumulativeSavings: number;
}

export interface SuperIntelligenceSnapshot {
  overallScore: number;
  grade: string;
  verdictSummary: string;
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  liquidCashAndBanks: number;
  sanchaypatraTotal: number;
  fdrTotal: number;
  dpsTotal: number;
  stocksValue: number;
  physicalAssetsValue: number;
  projectsNetValue: number;
  projectsCount: number;
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyNetSurplus: number;
  monthlyPassiveIncome: number;
  financialFreedomPct: number;
  emergencyRunwayMonths: number;
  blendedYieldPct: number;
  zakatEstimate: number;
  pillars: IntelligencePillar[];
  recommendations: SmartAiRecommendation[];
  upcomingPayouts: InvestmentDepositScheduleRow[];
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

export function computeSuperIntelligenceSnapshot(): SuperIntelligenceSnapshot {
  const accounts = TransactionManager.getAccountsWithCash();
  const expenses = TransactionManager.getStoredExpenses();
  const incomes = TransactionManager.getStoredIncomes();
  const paperSummary = PaperAssetsManager.getSummary();
  const schedule = PaperAssetsManager.getProfitDepositAndMaturitySchedule();
  const stocks = readLocalArray<StockHolding>('money_honey_user_stocks');
  const stockSummary = calculatePortfolioSummary(stocks);
  const physicalAssets = readLocalArray<AssetItem>('mh_user_assets');
  const assetSummary = evaluateAssets(physicalAssets);
  const loans = readLocalArray<any>('mh_user_loans');
  const projects = readLocalArray<any>('mh_user_projects');
  const budgetVariances = CategoryManager.getCategoryBudgetVsActual('expense');

  const liquidCashAndBanks = accounts.reduce((sum, a) => sum + (a.currentBalance || 0), 0);
  const totalLoans = loans.reduce(
    (sum, l) => sum + (l.outstandingPrincipal !== undefined ? l.outstandingPrincipal : l.amount || 0),
    0
  );

  // Projects net value
  let projectsNetValue = 0;
  for (const p of projects) {
    const pInc = incomes.filter((i) => i.projectId === p.id).reduce((s, i) => s + (i.amount || 0), 0);
    const pExp = expenses.filter((e) => e.projectId === p.id).reduce((s, e) => s + (e.amount || 0), 0);
    projectsNetValue += pInc - pExp;
  }

  // Strict Current-Month Cash Flow (never silently falls back to all-time totals or inflates via Math.max)
  const nowMonth = new Date().toISOString().slice(0, 7);
  const thisMonthIncomes = incomes.filter((i) => i.date && i.date.startsWith(nowMonth));
  const thisMonthExpenses = expenses.filter((e) => e.date && e.date.startsWith(nowMonth));

  const monthlyIncomeRecorded = thisMonthIncomes.reduce((s, i) => s + (i.amount || 0), 0);
  const monthlyExpenseRecorded = thisMonthExpenses.reduce((s, e) => s + (e.amount || 0), 0);

  const monthlyPassiveIncome = Math.round(
    paperSummary.monthlyNetYield + assetSummary.totalMonthlyAssetIncome
  );
  // True monthly cash flow: recorded income this month (if recorded) + estimated passive accrual only when not already recorded
  const monthlyIncome = monthlyIncomeRecorded > 0 ? monthlyIncomeRecorded : monthlyPassiveIncome;
  const monthlyExpense = monthlyExpenseRecorded;
  const monthlyNetSurplus = monthlyIncome - monthlyExpense;

  const totalAssets =
    liquidCashAndBanks +
    paperSummary.totalCapital +
    stockSummary.currentValue +
    assetSummary.totalAssetValuation;
  const netWorth = totalAssets - totalLoans;

  const baselineMonthlyBurn = Math.max(25000, monthlyExpense || 40000);
  const emergencyRunwayMonths =
    Math.round((liquidCashAndBanks / baselineMonthlyBurn) * 10) / 10;

  const financialFreedomPct =
    baselineMonthlyBurn > 0
      ? Math.min(200, Math.round((monthlyPassiveIncome / baselineMonthlyBurn) * 100))
      : 0;

  // Blended annualized expected yield
  const weightedAnnualReturn =
    paperSummary.sanchaypatraTotal * 0.106 +
    paperSummary.fdrTotal * 0.088 +
    paperSummary.dpsTotal * 0.085 +
    stockSummary.currentValue * 0.14 +
    assetSummary.totalAssetValuation * 0.08 +
    liquidCashAndBanks * 0.03;

  const blendedYieldPct =
    totalAssets > 0 ? Math.round((weightedAnnualReturn / totalAssets) * 1000) / 10 : 0;

  // Pillar 1: Liquidity & Emergency Runway
  const liquidityScore = Math.min(100, Math.round((emergencyRunwayMonths / 6) * 100));

  // Pillar 2: Diversification Index (5 asset buckets)
  const buckets = [
    liquidCashAndBanks,
    paperSummary.sanchaypatraTotal + paperSummary.fdrTotal + paperSummary.dpsTotal,
    stockSummary.currentValue,
    assetSummary.totalAssetValuation,
  ].filter((v) => v > 0);
  let divScore = 20;
  if (totalAssets > 0 && buckets.length > 0) {
    const hhi = buckets.reduce((acc, v) => acc + Math.pow(v / totalAssets, 2), 0);
    // HHI ranges from 1.0 (single bucket) to 0.25 (4 equal buckets)
    divScore = Math.max(25, Math.min(100, Math.round(((1.1 - hhi) / 0.85) * 100)));
  }

  // Pillar 3: Passive Income Coverage
  const passiveScore = Math.min(100, Math.max(10, Math.round(financialFreedomPct)));

  // Pillar 4: Debt Safety
  const debtRatio = totalAssets > 0 ? totalLoans / totalAssets : totalLoans > 0 ? 1 : 0;
  const debtScore =
    totalLoans === 0
      ? 100
      : Math.max(15, Math.min(100, Math.round((1 - debtRatio) * 100)));

  // Pillar 5: Budget Discipline
  const overBudgetCats = budgetVariances.filter((v) => v.percentUsed > 100);
  const totalBudgetLimit = CategoryManager.getTotalExpenseBudget();
  const budgetUsedPct =
    totalBudgetLimit > 0 ? Math.round((monthlyExpense / totalBudgetLimit) * 100) : 0;
  const budgetScore =
    totalBudgetLimit === 0
      ? 75
      : overBudgetCats.length === 0 && budgetUsedPct <= 90
      ? 95
      : Math.max(30, 100 - overBudgetCats.length * 15 - Math.max(0, budgetUsedPct - 90));

  // Pillar 6: Portfolio Return Velocity
  const returnScore = Math.min(100, Math.max(20, Math.round((blendedYieldPct / 11) * 100)));

  const statusFromScore = (s: number): IntelligencePillar['status'] =>
    s >= 82 ? 'Optimal' : s >= 62 ? 'Healthy' : s >= 42 ? 'Watch' : 'Action Needed';

  const colorFromScore = (s: number): string =>
    s >= 82 ? '#16A34A' : s >= 62 ? '#0284C7' : s >= 42 ? '#D97706' : '#DC2626';

  const pillars: IntelligencePillar[] = [
    {
      id: 'liquidity',
      label: 'Emergency Cash Runway',
      score: liquidityScore,
      status: statusFromScore(liquidityScore),
      metricDisplay: `${emergencyRunwayMonths} Months`,
      plainExplanation: 'How many months your Cash & Bank accounts can pay expenses without new income.',
      color: colorFromScore(liquidityScore),
    },
    {
      id: 'diversification',
      label: 'Asset Diversification',
      score: divScore,
      status: statusFromScore(divScore),
      metricDisplay: `${buckets.length} / 4 Pillars`,
      plainExplanation: 'Balance across Cash, Fixed Income (Sanchaypatra/FDR/DPS), DSE Stocks, and Real Assets.',
      color: colorFromScore(divScore),
    },
    {
      id: 'passive',
      label: 'Passive Income Freedom',
      score: passiveScore,
      status: statusFromScore(passiveScore),
      metricDisplay: `${financialFreedomPct}% Covered`,
      plainExplanation: `Monthly passive profit (৳${monthlyPassiveIncome.toLocaleString('en-IN')}) vs monthly living expenses.`,
      color: colorFromScore(passiveScore),
    },
    {
      id: 'debt',
      label: 'Debt Safety & Solvency',
      score: debtScore,
      status: statusFromScore(debtScore),
      metricDisplay: totalLoans === 0 ? 'Debt-Free' : `${Math.round(debtRatio * 100)}% Ratio`,
      plainExplanation: totalLoans === 0 ? 'Zero outstanding loans — maximum financial protection.' : 'Total loans relative to your total assets.',
      color: colorFromScore(debtScore),
    },
    {
      id: 'budget',
      label: 'Monthly Budget Control',
      score: budgetScore,
      status: statusFromScore(budgetScore),
      metricDisplay: `${budgetUsedPct}% Used`,
      plainExplanation: overBudgetCats.length === 0 ? 'All spending categories are within monthly limits.' : `${overBudgetCats.length} category limit(s) exceeded this month.`,
      color: colorFromScore(budgetScore),
    },
    {
      id: 'return',
      label: 'Portfolio Return Velocity',
      score: returnScore,
      status: statusFromScore(returnScore),
      metricDisplay: `${blendedYieldPct}% / yr`,
      plainExplanation: 'Estimated weighted annual return across all cash, fixed income, stocks, and property.',
      color: colorFromScore(returnScore),
    },
  ];

  const overallScore = Math.round(
    liquidityScore * 0.2 +
      divScore * 0.16 +
      passiveScore * 0.2 +
      debtScore * 0.18 +
      budgetScore * 0.12 +
      returnScore * 0.14
  );

  const grade =
    overallScore >= 88
      ? 'A+ Elite Wealth'
      : overallScore >= 76
      ? 'A Strong Position'
      : overallScore >= 64
      ? 'B+ Growing Steady'
      : overallScore >= 50
      ? 'B Developing'
      : 'C Action Needed';

  const verdictSummary =
    totalAssets === 0
      ? 'Your private database is brand new and empty. Start by adding your Bank Accounts, Sanchaypatra/FDR/DPS, or Daily Expenses so Super Intelligence can optimize your wealth.'
      : overallScore >= 80
      ? `Excellent financial architecture! Your net worth of ৳${(netWorth / 100000).toFixed(2)} Lakhs is generating +৳${monthlyPassiveIncome.toLocaleString('en-IN')}/month in passive income with ${emergencyRunwayMonths} months of liquid safety.`
      : `Solid base with clear upside. Rebalancing idle cash into high-yield Bangladesh Sanchaypatra/FDR and tracking monthly budgets can lift your passive income significantly.`;

  // Generate Live Actionable Recommendations
  const recommendations: SmartAiRecommendation[] = [];

  // 1. Idle Cash Optimization
  const targetReserve = baselineMonthlyBurn * 6;
  const excessCash = Math.max(0, liquidCashAndBanks - targetReserve);
  if (excessCash >= 100000) {
    const extraAnnualNet = Math.round(excessCash * 0.1059); // ~11.77% minus 10% tax
    recommendations.push({
      id: 'rec_idle_cash',
      priority: 'HIGH',
      category: 'Cash Optimization',
      title: `Deploy ৳${(excessCash / 100000).toFixed(2)} Lakhs Idle Cash for Extra Profit`,
      detail: `You hold ৳${liquidCashAndBanks.toLocaleString('en-IN')} in cash/savings — well above a 6-month safety cushion (৳${targetReserve.toLocaleString('en-IN')}). Moving excess capital into 3-Month Sanchaypatra or 10%+ Bank FDR adds ~৳${Math.round(extraAnnualNet / 12).toLocaleString('en-IN')}/month net profit.`,
      impactLabel: `+৳${extraAnnualNet.toLocaleString('en-IN')} / yr extra`,
      actionTab: 'paper_assets',
      actionLabel: 'Open Savings Vault',
    });
  }

  // 2. Upcoming Profit Deposit
  if (schedule.length > 0) {
    const nextRow = schedule[0];
    recommendations.push({
      id: 'rec_next_payout',
      priority: nextRow.daysUntilNextDate <= 7 ? 'HIGH' : 'MEDIUM',
      category: 'Passive Yield',
      title: `Next Profit Deposit: ${nextRow.assetType} #${nextRow.referenceNumber} on ${nextRow.nextProfitOrDepositDate}`,
      detail: `Scheduled on the ${nextRow.depositDayOrdinal} of the month (${nextRow.depositScheduleLabel}). Net credit of ৳${nextRow.netProfitPerPayout.toLocaleString('en-IN')} arrives into ${nextRow.bankName}.`,
      impactLabel: `+৳${nextRow.netProfitPerPayout.toLocaleString('en-IN')} Net`,
      actionTab: 'investments_hub',
      actionLabel: 'View Investment Hub',
    });
  }

  // 3. Budget Warning
  if (overBudgetCats.length > 0) {
    const worst = overBudgetCats[0];
    recommendations.push({
      id: 'rec_budget_over',
      priority: 'HIGH',
      category: 'Budget Alert',
      title: `${worst.category.name} Exceeded Monthly Limit (${worst.percentUsed}%)`,
      detail: `Spent ৳${worst.actual.toLocaleString('en-IN')} vs monthly budget of ৳${worst.category.monthlyBudget.toLocaleString('en-IN')}. Controlling discretionary spend keeps your monthly savings rate healthy.`,
      impactLabel: `Over by ৳${Math.abs(worst.variance).toLocaleString('en-IN')}`,
      actionTab: 'categories',
      actionLabel: 'Adjust Budgets',
    });
  }

  // 4. DSE Top Undervalued Blue-Chip Pick
  const topDse = liveStockFeedService
    .getStocks('DSE')
    .filter((s) => s.marginOfSafetyPercent >= 15)
    .sort((a, b) => b.totalAiScore - a.totalAiScore)[0];
  if (topDse) {
    recommendations.push({
      id: 'rec_dse_pick',
      priority: 'OPPORTUNITY',
      category: 'DSE Market',
      title: `Top DSE Value Signal: ${topDse.symbol} (AI Score ${topDse.totalAiScore}/100)`,
      detail: `${topDse.companyName} trades at ৳${topDse.ltp} (P/E ${topDse.peRatio}x, Div Yield ${topDse.dividendYieldPercent}%) vs DCF Fair Value ৳${topDse.dcfIntrinsicValue} (+${topDse.marginOfSafetyPercent}% Margin of Safety).`,
      impactLabel: `${topDse.recommendation}`,
      actionTab: 'stocks',
      actionLabel: 'Analyze DSE Market',
    });
  }

  // 5. Debt Shield
  if (totalLoans > 0) {
    const estAnnualInterest = Math.round(totalLoans * 0.11);
    recommendations.push({
      id: 'rec_debt_shield',
      priority: 'MEDIUM',
      category: 'Debt Shield',
      title: `Accelerate Loan Prepayment to Save ~৳${estAnnualInterest.toLocaleString('en-IN')}/yr`,
      detail: `Outstanding loans total ৳${totalLoans.toLocaleString('en-IN')}. Prepaying highest-interest debt first delivers a guaranteed tax-free return equal to your loan rate.`,
      impactLabel: `Debt: ৳${(totalLoans / 100000).toFixed(1)}L`,
      actionTab: 'loans',
      actionLabel: 'Optimize Loans',
    });
  }

  // 6. Zakat & Tax Summary
  const zakatableWealth = Math.max(
    0,
    liquidCashAndBanks + paperSummary.totalCapital + stockSummary.currentValue - totalLoans
  );
  const zakatEstimate = zakatableWealth >= 150000 ? Math.round(zakatableWealth * 0.025) : 0;
  if (zakatEstimate > 0) {
    recommendations.push({
      id: 'rec_zakat',
      priority: 'OPPORTUNITY',
      category: 'Tax & Zakat',
      title: `Estimated Annual Zakat: ৳${zakatEstimate.toLocaleString('en-IN')} (2.5% Eligible)`,
      detail: `Computed across liquid cash, banks, Sanchaypatra, FDR, DPS & listed shares minus loans. You also have ৳${paperSummary.annualTaxWithheld.toLocaleString('en-IN')}/yr in NBR Source Tax (AIT) claimable on your return.`,
      impactLabel: `AIT: ৳${paperSummary.annualTaxWithheld.toLocaleString('en-IN')}/yr`,
      actionTab: 'planner',
      actionLabel: 'Open Zakat & Tax',
    });
  }

  return {
    overallScore,
    grade,
    verdictSummary,
    netWorth,
    totalAssets,
    totalLiabilities: totalLoans,
    liquidCashAndBanks,
    sanchaypatraTotal: paperSummary.sanchaypatraTotal,
    fdrTotal: paperSummary.fdrTotal,
    dpsTotal: paperSummary.dpsTotal,
    stocksValue: stockSummary.currentValue,
    physicalAssetsValue: assetSummary.totalAssetValuation,
    projectsNetValue,
    projectsCount: projects.length,
    monthlyIncome,
    monthlyExpense,
    monthlyNetSurplus,
    monthlyPassiveIncome,
    financialFreedomPct,
    emergencyRunwayMonths,
    blendedYieldPct,
    zakatEstimate,
    pillars,
    recommendations,
    upcomingPayouts: schedule.slice(0, 6),
  };
}

/**
 * 5-Year & 10-Year Compound Wealth & Passive Income Trajectory Simulator
 */
export function simulateWealthTrajectory(
  currentNetWorth: number,
  monthlyAdditionalSavings: number,
  annualReturnPct: number,
  years: number = 5
): WealthProjectionPoint[] {
  const points: WealthProjectionPoint[] = [];
  const r = Math.max(0, annualReturnPct) / 100;
  const currentYear = new Date().getFullYear();

  let runningWealth = Math.max(0, currentNetWorth);
  let cumulativeSavings = 0;

  points.push({
    year: currentYear,
    label: 'Now',
    projectedNetWorth: Math.round(runningWealth),
    projectedMonthlyPassive: Math.round((runningWealth * r) / 12),
    cumulativeSavings: 0,
  });

  for (let y = 1; y <= years; y++) {
    const annualContribution = Math.max(0, monthlyAdditionalSavings) * 12;
    runningWealth = runningWealth * (1 + r) + annualContribution * (1 + r / 2);
    cumulativeSavings += annualContribution;
    points.push({
      year: currentYear + y,
      label: `Yr ${y} (${currentYear + y})`,
      projectedNetWorth: Math.round(runningWealth),
      projectedMonthlyPassive: Math.round((runningWealth * r) / 12),
      cumulativeSavings: Math.round(cumulativeSavings),
    });
  }

  return points;
}

/**
 * Natural-Language AI Financial Copilot powered by the user's real live database
 */
export function answerFinancialQuery(
  query: string,
  snap: SuperIntelligenceSnapshot
): string {
  const q = query.trim().toLowerCase();
  if (!q) {
    return 'Ask me anything about your Net Worth, Sanchaypatra/FDR profit dates, DSE stocks, Budgets, Zakat, or how to invest surplus money!';
  }

  if (q.includes('passive') || q.includes('profit') || q.includes('sanchaypatra') || q.includes('fdr') || q.includes('dps') || q.includes('date')) {
    const next = snap.upcomingPayouts[0];
    const nextLine = next
      ? `\n• Next Deposit Date: ${next.nextProfitOrDepositDate} (${next.depositDayOrdinal} of month) — ${next.assetType} #${next.referenceNumber} (+৳${next.netProfitPerPayout.toLocaleString('en-IN')} net into ${next.bankName}).`
      : '\n• No upcoming Sanchaypatra/FDR schedules recorded yet — tap "+ Add FDR / DPS" to add yours.';
    return `📊 Your Passive Yield & Investment Summary:\n• Monthly Passive Income: +৳${snap.monthlyPassiveIncome.toLocaleString('en-IN')}/month (covers ${snap.financialFreedomPct}% of baseline expenses).\n• Govt. Sanchaypatra: ৳${snap.sanchaypatraTotal.toLocaleString('en-IN')}\n• Bank FDR: ৳${snap.fdrTotal.toLocaleString('en-IN')}\n• Monthly DPS: ৳${snap.dpsTotal.toLocaleString('en-IN')}${nextLine}`;
  }

  if (q.includes('stock') || q.includes('dse') || q.includes('share') || q.includes('cse') || q.includes('buy')) {
    const topPicks = liveStockFeedService
      .getStocks('DSE')
      .sort((a, b) => b.totalAiScore - a.totalAiScore)
      .slice(0, 3);
    const pickLines = topPicks
      .map(
        (s, i) =>
          `${i + 1}. ${s.symbol} (${s.companyName}) — LTP ৳${s.ltp}, P/E ${s.peRatio}x, Div Yield ${s.dividendYieldPercent}%, AI Score ${s.totalAiScore}/100 (${s.recommendation})`
      )
      .join('\n');
    return `📈 Bangladesh DSE Live AI Insights:\n• Your Current Stock Portfolio: ৳${snap.stocksValue.toLocaleString('en-IN')}\n• Top 3 AI-Ranked DSE Blue Chips Right Now:\n${pickLines}\n\nOpen "DSE Stocks" → "AI Predictions & Accuracy %" to log live predictions and track real-time hit rates!`;
  }

  if (q.includes('zakat') || q.includes('tax') || q.includes('nbr')) {
    return `🕌 Bangladesh Zakat & Tax Summary:\n• Estimated Annual Zakat (2.5%): ৳${snap.zakatEstimate.toLocaleString('en-IN')}\n• Eligible Net Zakatable Assets: Cash & Banks (৳${snap.liquidCashAndBanks.toLocaleString('en-IN')}) + Savings Vault (৳${(snap.sanchaypatraTotal + snap.fdrTotal + snap.dpsTotal).toLocaleString('en-IN')}) + Stocks (৳${snap.stocksValue.toLocaleString('en-IN')}) − Loans (৳${snap.totalLiabilities.toLocaleString('en-IN')}).\n• Tip: Check "Goals, Zakat & Calc" for full Gold/Silver Nisab breakdown & NBR source tax rebate calculation.`;
  }

  if (q.includes('budget') || q.includes('spend') || q.includes('expense')) {
    return `💳 Spending & Budget Intelligence:\n• Recorded Monthly Incomes: ৳${snap.monthlyIncome.toLocaleString('en-IN')}\n• Recorded Monthly Expenses: ৳${snap.monthlyExpense.toLocaleString('en-IN')}\n• Net Monthly Surplus: ${snap.monthlyNetSurplus >= 0 ? '+' : ''}৳${snap.monthlyNetSurplus.toLocaleString('en-IN')}\n• Emergency Cash Runway: ${snap.emergencyRunwayMonths} months of coverage.`;
  }

  if (q.includes('invest') || q.includes('lakh') || q.includes('crore') || q.includes('grow') || q.includes('plan')) {
    const matchLakh = q.match(/(\d+(?:\.\d+)?)\s*lakh/);
    const amount = matchLakh ? parseFloat(matchLakh[1]) * 100000 : Math.max(500000, Math.round(snap.liquidCashAndBanks * 0.5));
    const spAlloc = Math.round(amount * 0.45);
    const fdrAlloc = Math.round(amount * 0.30);
    const dseAlloc = Math.round(amount * 0.25);
    const estMonthly = Math.round((spAlloc * 0.106 + fdrAlloc * 0.088 + dseAlloc * 0.13) / 12);
    return `🧠 AI Smart Allocation Blueprint for ৳${amount.toLocaleString('en-IN')} (৳${(amount / 100000).toFixed(1)} Lakhs):\n• 45% Govt. Sanchaypatra (৳${spAlloc.toLocaleString('en-IN')}) → Highest sovereign safety & quarterly net profit.\n• 30% Bank FDR Ladder (৳${fdrAlloc.toLocaleString('en-IN')}) → Flexible 6M/1Y liquidity + 9.5–10.5% bank yield.\n• 25% Top DSE Dividend Blue Chips (৳${dseAlloc.toLocaleString('en-IN')}) → Long-term inflation protection + cash dividends.\n• Estimated Blended Monthly Yield: +৳${estMonthly.toLocaleString('en-IN')}/month!`;
  }

  return `🧠 Super-Intelligence Snapshot (Score: ${snap.overallScore}/100 — ${snap.grade}):\n• Consolidated Net Worth: ৳${snap.netWorth.toLocaleString('en-IN')} (৳${(snap.netWorth / 100000).toFixed(2)} Lakhs)\n• Liquid Cash & Banks: ৳${snap.liquidCashAndBanks.toLocaleString('en-IN')} (${snap.emergencyRunwayMonths} mo runway)\n• All Investments (Sanchaypatra + FDR + DPS + Stocks + Real Assets): ৳${(snap.sanchaypatraTotal + snap.fdrTotal + snap.dpsTotal + snap.stocksValue + snap.physicalAssetsValue).toLocaleString('en-IN')}\n• Active Projects: ${snap.projectsCount} (Net P&L: ৳${snap.projectsNetValue.toLocaleString('en-IN')})\n• Loans: ৳${snap.totalLiabilities.toLocaleString('en-IN')}\n\nTry asking: "How should I invest 10 lakh?", "When is my next profit date?", "Best DSE stocks right now?", or "How much Zakat do I owe?"`;
}
