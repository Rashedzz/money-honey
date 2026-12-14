import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polyline, Circle, Line, Text as SvgText, G, Polygon } from 'react-native-svg';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { DSAmountInput } from '../ui/DesignSystem';
import {
  calculateBangladeshNbrTax,
  buildAutoIt10bStatement,
  computeSanchaypatraLimits,
  buildFdrLadderPlan,
  simulateLoanPrepayment,
  calculateGoldLinkedZakat,
  convertRemittanceToBdt,
  BD_FX_RATES,
  NetWorthHistoryService,
  TaxpayerCategory,
} from '../../finance/bangladeshWealthSuite';
import { TransactionManager } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { useAuth } from '../../auth/AuthContext';
import { showToast } from '../shared/GlobalDialogHost';

export type BangladeshSuiteSubTab =
  | 'nbr_tax'
  | 'sanchay_fdr'
  | 'loan_prepay'
  | 'gold_zakat'
  | 'remittance'
  | 'nw_history';

interface BangladeshWealthPowerPanelProps {
  activeModule: BangladeshSuiteSubTab;
  stocksValue: number;
  physicalAssetsValue: number;
  loansTotal: number;
}

export const BangladeshWealthPowerPanel: React.FC<BangladeshWealthPowerPanelProps> = ({
  activeModule,
  stocksValue,
  physicalAssetsValue,
  loansTotal,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;
  const { user } = useAuth();

  // Live balances
  const accounts = TransactionManager.getAccountsWithCash();
  const liquidCash = accounts.reduce((s, a) => s + (a.currentBalance || 0), 0);
  const paperSummary = PaperAssetsManager.getSummary();
  const currentNetWorth =
    liquidCash + paperSummary.totalCapital + stocksValue + physicalAssetsValue - loansTotal;

  // 1. NBR Tax & IT-10B State
  const [taxCategory, setTaxCategory] = useState<TaxpayerCategory>('general');
  const [cityZone, setCityZone] = useState<'dhaka_ctg' | 'other_city' | 'outside_city'>('dhaka_ctg');
  const [annualIncome, setAnnualIncome] = useState('1800000');
  const [taxSanchay, setTaxSanchay] = useState(() => String(Math.min(500000, paperSummary.sanchaypatraTotal || 0)));
  const [taxDps, setTaxDps] = useState('120000');
  const [taxStocks, setTaxStocks] = useState(() => String(Math.round(stocksValue || 0)));
  const [taxInsurance, setTaxInsurance] = useState('0');
  const [taxAit, setTaxAit] = useState(() =>
    String(Math.round((paperSummary.monthlyNetYield * 12) * 0.11))
  );

  const taxResult = useMemo(
    () =>
      calculateBangladeshNbrTax({
        category: taxCategory,
        annualTaxableIncome: parseFloat(annualIncome.replace(/,/g, '')) || 0,
        sanchaypatraInvestment: parseFloat(taxSanchay.replace(/,/g, '')) || 0,
        dpsAnnualDeposit: parseFloat(taxDps.replace(/,/g, '')) || 0,
        dseShareInvestment: parseFloat(taxStocks.replace(/,/g, '')) || 0,
        lifeInsurancePremium: parseFloat(taxInsurance.replace(/,/g, '')) || 0,
        aitAlreadyDeducted: parseFloat(taxAit.replace(/,/g, '')) || 0,
        cityZone,
      }),
    [taxCategory, cityZone, annualIncome, taxSanchay, taxDps, taxStocks, taxInsurance, taxAit]
  );

  const it10b = useMemo(
    () => buildAutoIt10bStatement({ stocksValue, physicalAssetsValue, loansTotal }),
    [stocksValue, physicalAssetsValue, loansTotal, liquidCash, paperSummary.totalCapital]
  );

  // 2. Sanchaypatra Limits & FDR Ladder State
  const sanchayLimits = useMemo(() => computeSanchaypatraLimits(), [paperSummary.totalCapital]);
  const [ladderCapital, setLadderCapital] = useState('2000000');
  const [ladderRate, setLadderRate] = useState('9.5');
  const [ladderAit, setLadderAit] = useState('10');
  const fdrLadder = useMemo(
    () =>
      buildFdrLadderPlan(
        parseFloat(ladderCapital.replace(/,/g, '')) || 0,
        parseFloat(ladderRate) || 9.5,
        parseFloat(ladderAit) || 10
      ),
    [ladderCapital, ladderRate, ladderAit]
  );

  // 3. Loan Prepayment Optimizer State
  const [lpPrincipal, setLpPrincipal] = useState(() => String(loansTotal > 0 ? loansTotal : 2500000));
  const [lpRate, setLpRate] = useState('11.5');
  const [lpMonths, setLpMonths] = useState('60');
  const [lpExtraMonthly, setLpExtraMonthly] = useState('10000');
  const [lpLumpSum, setLpLumpSum] = useState('200000');
  const lpResult = useMemo(
    () =>
      simulateLoanPrepayment({
        principal: parseFloat(lpPrincipal.replace(/,/g, '')) || 0,
        annualRatePct: parseFloat(lpRate) || 0,
        remainingMonths: parseInt(lpMonths, 10) || 12,
        extraMonthlyPayment: parseFloat(lpExtraMonthly.replace(/,/g, '')) || 0,
        lumpSumPrepayment: parseFloat(lpLumpSum.replace(/,/g, '')) || 0,
      }),
    [lpPrincipal, lpRate, lpMonths, lpExtraMonthly, lpLumpSum]
  );

  // 4. Gold-Linked Zakat State
  const [goldRateBhori, setGoldRateBhori] = useState('142000');
  const [silverRateBhori, setSilverRateBhori] = useState('2200');
  const [goldJewelryVal, setGoldJewelryVal] = useState('0');
  const zakatRes = useMemo(
    () =>
      calculateGoldLinkedZakat({
        goldRatePerBhori: parseFloat(goldRateBhori.replace(/,/g, '')) || 142000,
        silverRatePerBhori: parseFloat(silverRateBhori.replace(/,/g, '')) || 2200,
        cashAndBanks: liquidCash,
        sanchaypatraFdrDps: paperSummary.totalCapital,
        stocksValue,
        goldJewelryValue: parseFloat(goldJewelryVal.replace(/,/g, '')) || 0,
        shortTermDebt: loansTotal,
      }),
    [goldRateBhori, silverRateBhori, goldJewelryVal, liquidCash, paperSummary.totalCapital, stocksValue, loansTotal]
  );

  // 5. Remittance / Multi-Currency State
  const [fxCurrency, setFxCurrency] = useState('USD');
  const [fxAmount, setFxAmount] = useState('1000');
  const [fxCustomRate, setFxCustomRate] = useState('');
  const [fxIncentive, setFxIncentive] = useState(true);
  const fxRes = useMemo(
    () =>
      convertRemittanceToBdt(
        parseFloat(fxAmount.replace(/,/g, '')) || 0,
        fxCurrency,
        fxIncentive,
        parseFloat(fxCustomRate) || undefined
      ),
    [fxAmount, fxCurrency, fxIncentive, fxCustomRate]
  );

  // 6. Net Worth History Snapshots
  const [snapshots, setSnapshots] = useState(() => NetWorthHistoryService.getSnapshots());
  useEffect(() => {
    // Auto-record current month's snapshot once when user opens wealth history
    if (activeModule === 'nw_history' && user?.id) {
      const updated = NetWorthHistoryService.recordCurrentSnapshot(
        {
          netWorth: currentNetWorth,
          cashAndBanks: liquidCash,
          paperSavings: paperSummary.totalCapital,
          stocksValue,
          physicalAssets: physicalAssetsValue,
          loansTotal,
        },
        user.id
      );
      setSnapshots(updated);
    }
  }, [activeModule, currentNetWorth, user?.id]);

  const handleLogRemittanceIncome = () => {
    if (fxRes.totalReceivedBdt <= 0) return;
    const bankAcc = accounts.find((a) => a.accountType !== 'Physical Cash') || accounts[0];
    TransactionManager.recordIncome({
      title: `Remittance (${fxAmount} ${fxCurrency}${fxIncentive ? ' + 2.5% BD Incentive' : ''})`,
      amount: fxRes.totalReceivedBdt,
      category: 'Bonus & Remittance',
      accountId: bankAcc?.id,
      date: new Date().toISOString().slice(0, 10),
      notes: `FX Rate ৳${fxRes.rateUsed}/${fxCurrency} • Base ৳${fxRes.baseBdt.toLocaleString('en-IN')} + Incentive ৳${fxRes.govtIncentive25Pct.toLocaleString('en-IN')}`,
    });
    showToast(`Recorded Remittance +৳${fxRes.totalReceivedBdt.toLocaleString('en-IN')} to ${bankAcc?.bankName || 'Account'}!`);
  };

  const handlePrintIt10b = () => {
    if (typeof window === 'undefined' || !window.open) return;
    const w = window.open('', '_blank', 'width=850,height=900');
    if (!w) return;
    w.document.write(`
      <html><head><title>IT-10B Wealth Statement (${it10b.assessmentYear})</title>
      <style>body{font-family:system-ui,sans-serif;padding:32px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}th{background:#f1f5f9}.num{text-align:right;font-weight:700}</style>
      </head><body>
      <h2>Bangladesh NBR — IT-10B Statement of Assets & Liabilities (Draft Helper)</h2>
      <p><strong>Taxpayer:</strong> ${user?.name || 'Money-Honey User'} | <strong>Assessment Year:</strong> ${it10b.assessmentYear}</p>
      <table>
        <tr><th>Asset / Liability Category</th><th class="num">Amount (BDT ৳)</th></tr>
        <tr><td>Cash in Hand & Bank Accounts</td><td class="num">৳ ${it10b.cashAndBankBalances.toLocaleString('en-IN')}</td></tr>
        <tr><td>National Savings Certificates (Sanchaypatra)</td><td class="num">৳ ${it10b.sanchaypatraCapital.toLocaleString('en-IN')}</td></tr>
        <tr><td>Bank Fixed Deposits (FDR) & DPS Schemes</td><td class="num">৳ ${it10b.fdrAndDpsCapital.toLocaleString('en-IN')}</td></tr>
        <tr><td>Listed Securities / Shares (DSE / CSE)</td><td class="num">৳ ${it10b.listedDseShares.toLocaleString('en-IN')}</td></tr>
        <tr><td>Real Estate, Land, Flats, Gold & Physical Assets</td><td class="num">৳ ${it10b.realEstateAndPhysicalAssets.toLocaleString('en-IN')}</td></tr>
        <tr><th>Total Gross Assets</th><th class="num">৳ ${it10b.grossAssets.toLocaleString('en-IN')}</th></tr>
        <tr><td>Less: Bank Loans & Outstanding Liabilities</td><td class="num">−৳ ${it10b.totalLiabilities.toLocaleString('en-IN')}</td></tr>
        <tr><th>Net Wealth (IT-10B Closing)</th><th class="num">৳ ${it10b.netWealthIt10b.toLocaleString('en-IN')}</th></tr>
      </table>
      <p style="margin-top:24px;font-size:12px;color:#475569">Estimated NBR Tax Payable (After Rebate & AIT): <strong>৳ ${taxResult.netTaxPayable.toLocaleString('en-IN')}</strong> | Verify final return against latest NBR Finance Act before filing.</p>
      <script>window.print();</script></body></html>
    `);
    w.document.close();
  };

  return (
    <View style={{ gap: Spacing.md }}>
      {/* ==================== 1. NBR INCOME TAX & AUTO IT-10B ==================== */}
      {activeModule === 'nbr_tax' && (
        <>
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.title}>🇧🇩 Bangladesh NBR Income Tax & Investment Rebate Calculator</Text>
            <Text style={styles.sub}>
              Calculates progressive NBR tax slabs, allowable investment tax rebate (Sanchaypatra up to ৳5L, DPS up to ৳1.2L, DSE shares, Life Insurance), minimum tax floor, and AIT credits.
            </Text>

            <Text style={styles.lbl}>TAXPAYER CATEGORY</Text>
            <View style={styles.chipRow}>
              {(
                [
                  { id: 'general', label: 'General (৳3.5L Free)' },
                  { id: 'female_senior', label: 'Female / 65+ (৳4.0L Free)' },
                  { id: 'disabled', label: 'Disabled (৳4.75L Free)' },
                  { id: 'freedom_fighter', label: 'Freedom Fighter (৳5.0L Free)' },
                ] as const
              ).map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.chip, taxCategory === c.id && styles.chipActive]}
                  onPress={() => setTaxCategory(c.id)}
                >
                  <Text style={[styles.chipText, taxCategory === c.id && styles.chipTextActive]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.row2}>
              <View style={styles.col}>
                <DSAmountInput
                  label="ANNUAL TAXABLE INCOME (৳)"
                  value={annualIncome}
                  onChangeValue={setAnnualIncome}
                />
              </View>
              <View style={styles.col}>
                <DSAmountInput
                  label="AIT / SOURCE TAX ALREADY PAID (৳)"
                  value={taxAit}
                  onChangeValue={setTaxAit}
                />
              </View>
            </View>

            <View style={styles.row2}>
              <View style={styles.col}>
                <DSAmountInput
                  label="SANCHAYPATRA PURCHASE (MAX ৳5L ELIGIBLE)"
                  value={taxSanchay}
                  onChangeValue={setTaxSanchay}
                />
              </View>
              <View style={styles.col}>
                <DSAmountInput
                  label="ANNUAL DPS DEPOSIT (MAX ৳1.2L ELIGIBLE)"
                  value={taxDps}
                  onChangeValue={setTaxDps}
                />
              </View>
            </View>

            <View style={styles.row2}>
              <View style={styles.col}>
                <DSAmountInput
                  label="DSE LISTED SHARES INVESTMENT (৳)"
                  value={taxStocks}
                  onChangeValue={setTaxStocks}
                />
              </View>
              <View style={styles.col}>
                <DSAmountInput
                  label="LIFE INSURANCE PREMIUM PAID (৳)"
                  value={taxInsurance}
                  onChangeValue={setTaxInsurance}
                />
              </View>
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLbl}>GROSS NBR TAX</Text>
                <Text style={styles.kpiVal}>৳ {taxResult.grossTax.toLocaleString('en-IN')}</Text>
                <Text style={styles.kpiSub}>Effective: {taxResult.effectiveTaxRatePct}%</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLbl}>INVESTMENT REBATE SAVED</Text>
                <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                  −৳ {taxResult.investmentTaxRebate.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Eligible Inv: ৳{taxResult.eligibleInvestmentTotal.toLocaleString('en-IN')}</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLbl}>NET TAX PAYABLE (AFTER AIT)</Text>
                <Text style={[styles.kpiVal, { color: taxResult.netTaxPayable > 0 ? '#DC2626' : '#16A34A' }]}>
                  ৳ {taxResult.netTaxPayable.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>
                  {taxResult.estimatedRefund > 0
                    ? `Est. Excess AIT Credit: ৳${taxResult.estimatedRefund.toLocaleString('en-IN')}`
                    : `AIT Applied: ৳${taxResult.aitCreditApplied.toLocaleString('en-IN')}`}
                </Text>
              </View>
            </View>

            {/* Slab Breakdown */}
            <View style={styles.tableBox}>
              {taxResult.slabs.map((s) => (
                <View key={s.slabLabel} style={styles.tableLine}>
                  <Text style={styles.tableLeft}>{s.slabLabel}</Text>
                  <Text style={styles.tableMid}>৳{s.taxableSlice.toLocaleString('en-IN')}</Text>
                  <Text style={styles.tableRight}>৳{s.taxAmount.toLocaleString('en-IN')}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          {/* Auto-Filled IT-10B Wealth Statement */}
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>📄 Auto-Filled IT-10B Wealth Statement ({it10b.assessmentYear})</Text>
                <Text style={styles.sub}>
                  Compiled automatically from your real Money-Honey accounts, Sanchaypatra, FDR, DPS, DSE shares, physical assets & loans.
                </Text>
              </View>
              <TouchableOpacity style={styles.darkBtn} onPress={handlePrintIt10b}>
                <Ionicons name="print-outline" size={16} color="#FFFFFF" />
                <Text style={styles.darkBtnText}>Print / PDF IT-10B</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.tableBox}>
              {[
                { label: 'Cash & Bank Accounts', val: it10b.cashAndBankBalances },
                { label: 'Govt. Sanchaypatra', val: it10b.sanchaypatraCapital },
                { label: 'Bank FDR & Monthly DPS', val: it10b.fdrAndDpsCapital },
                { label: 'Listed DSE / CSE Shares', val: it10b.listedDseShares },
                { label: 'Land, Flats, Gold & Physical Assets', val: it10b.realEstateAndPhysicalAssets },
                { label: 'Less: Outstanding Loans & Liabilities', val: -it10b.totalLiabilities },
              ].map((row) => (
                <View key={row.label} style={styles.tableLine}>
                  <Text style={styles.tableLeft}>{row.label}</Text>
                  <Text style={[styles.tableRight, row.val < 0 && { color: '#DC2626' }]}>
                    {row.val < 0 ? '−' : ''}৳ {Math.abs(row.val).toLocaleString('en-IN')}
                  </Text>
                </View>
              ))}
              <View style={[styles.tableLine, { backgroundColor: '#0F172A', borderRadius: 8, paddingHorizontal: 10 }]}>
                <Text style={[styles.tableLeft, { color: '#FFFFFF', fontWeight: '900' }]}>NET WEALTH (IT-10B)</Text>
                <Text style={[styles.tableRight, { color: '#38BDF8', fontSize: 16 }]}>
                  ৳ {it10b.netWealthIt10b.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
            {it10b.surchargeTriggered && (
              <Text style={styles.warnNote}>
                ⚠️ Net wealth exceeds ৳4 Crore — check NBR Wealth Surcharge applicability with your tax advisor.
              </Text>
            )}
          </GlassCard>
        </>
      )}

      {/* ==================== 2. SANCHAYPATRA LIMITS & FDR LADDER ==================== */}
      {activeModule === 'sanchay_fdr' && (
        <>
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.title}>🛡️ Sanchaypatra Purchase Limit Tracker (NSD Bangladesh)</Text>
            <Text style={styles.sub}>{sanchayLimits.statusNote}</Text>

            <View style={{ gap: 12, marginTop: 12 }}>
              <View>
                <View style={styles.barHeader}>
                  <Text style={styles.barLabel}>Individual Combined Ceiling (৳50 Lakh)</Text>
                  <Text style={styles.barVal}>
                    ৳{(sanchayLimits.totalPrincipal / 100000).toFixed(2)}L / ৳50L ({sanchayLimits.individualUsedPct}%)
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${sanchayLimits.individualUsedPct}%`,
                        backgroundColor: sanchayLimits.individualUsedPct >= 90 ? '#DC2626' : '#0F172A',
                      },
                    ]}
                  />
                </View>
              </View>

              <View>
                <View style={styles.barHeader}>
                  <Text style={styles.barLabel}>Joint Name Combined Ceiling (৳1 Crore)</Text>
                  <Text style={styles.barVal}>
                    ৳{(sanchayLimits.totalPrincipal / 100000).toFixed(2)}L / ৳100L ({sanchayLimits.jointUsedPct}%)
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${sanchayLimits.jointUsedPct}%`, backgroundColor: '#16A34A' },
                    ]}
                  />
                </View>
              </View>
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLbl}>INDIVIDUAL ROOM LEFT</Text>
                <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                  ৳ {sanchayLimits.individualRemaining.toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLbl}>APPLICABLE SOURCE TAX (AIT)</Text>
                <Text style={styles.kpiVal}>{sanchayLimits.applicableAitPct}% on Profit</Text>
                <Text style={styles.kpiSub}>5% up to ৳5L • 10% above ৳5L</Text>
              </View>
            </View>
          </GlassCard>

          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.title}>🪜 Smart FDR Ladder Planner (Yield + Liquidity)</Text>
            <Text style={styles.sub}>
              Split a lump sum across 3M, 6M, 12M & 24M FDR rungs so cash matures regularly without breaking long-term interest.
            </Text>
            <View style={styles.row2}>
              <View style={styles.col}>
                <DSAmountInput
                  label="TOTAL CAPITAL TO LADDER (৳)"
                  value={ladderCapital}
                  onChangeValue={setLadderCapital}
                  presets={[
                    { label: '৳10 Lakh', value: '1000000' },
                    { label: '৳20 Lakh', value: '2000000' },
                    { label: '৳50 Lakh', value: '5000000' },
                  ]}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.lbl}>BASE 12M FDR RATE (%) & AIT (%)</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    keyboardType="numeric"
                    value={ladderRate}
                    onChangeText={setLadderRate}
                    placeholder="9.5"
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    keyboardType="numeric"
                    value={ladderAit}
                    onChangeText={setLadderAit}
                    placeholder="10"
                  />
                </View>
              </View>
            </View>

            <View style={{ gap: 8, marginTop: 12 }}>
              {fdrLadder.rungs.map((r) => (
                <View key={r.rung} style={styles.ladderRow}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={styles.tableLeft}>
                      Rung #{r.rung}: {r.label}
                    </Text>
                    <Text style={styles.kpiSub}>
                      Rate {r.ratePct}% • Matures {r.maturityDate}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.tableRight}>৳{r.principal.toLocaleString('en-IN')}</Text>
                    <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#16A34A' }}>
                      +৳{r.netProfitAtMaturity.toLocaleString('en-IN')} net profit
                    </Text>
                  </View>
                </View>
              ))}
            </View>
            <View style={[styles.kpiCard, { marginTop: 12, backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <Text style={styles.kpiLbl}>BLENDED MONTHLY PASSIVE CASH FLOW (POST-TAX)</Text>
              <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                +৳ {fdrLadder.avgMonthlyCashFlow.toLocaleString('en-IN')} / month
              </Text>
            </View>
          </GlassCard>
        </>
      )}

      {/* ==================== 3. LOAN PREPAYMENT OPTIMIZER ==================== */}
      {activeModule === 'loan_prepay' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <Text style={styles.title}>💳 Loan Prepayment & Interest Savings Optimizer</Text>
          <Text style={styles.sub}>
            See exactly how many months and how many Lakhs of interest you save by making a lump-sum payment or increasing monthly EMI.
          </Text>

          <View style={styles.row2}>
            <View style={styles.col}>
              <DSAmountInput label="REMAINING LOAN PRINCIPAL (৳)" value={lpPrincipal} onChangeValue={setLpPrincipal} />
            </View>
            <View style={styles.col}>
              <Text style={styles.lbl}>INTEREST RATE (%) & REMAINING MONTHS</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" value={lpRate} onChangeText={setLpRate} placeholder="11.5" />
                <TextInput style={[styles.input, { flex: 1 }]} keyboardType="numeric" value={lpMonths} onChangeText={setLpMonths} placeholder="60" />
              </View>
            </View>
          </View>

          <View style={styles.row2}>
            <View style={styles.col}>
              <DSAmountInput label="ONE-TIME LUMP SUM PREPAYMENT (৳)" value={lpLumpSum} onChangeValue={setLpLumpSum} />
            </View>
            <View style={styles.col}>
              <DSAmountInput label="EXTRA MONTHLY EMI TOP-UP (৳)" value={lpExtraMonthly} onChangeValue={setLpExtraMonthly} />
            </View>
          </View>

          <View style={styles.kpiGrid}>
            <View style={[styles.kpiCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <Text style={styles.kpiLbl}>TOTAL INTEREST SAVED</Text>
              <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                ৳ {lpResult.interestSaved.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>New Interest: ৳{lpResult.newTotalInterest.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>TIME SAVED</Text>
              <Text style={styles.kpiVal}>{lpResult.monthsSaved} Months Faster</Text>
              <Text style={styles.kpiSub}>Debt-free in {lpResult.newPayoffMonths} months</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>STANDARD MONTHLY EMI</Text>
              <Text style={styles.kpiVal}>৳ {lpResult.standardMonthlyEmi.toLocaleString('en-IN')}/mo</Text>
              <Text style={styles.kpiSub}>Std Interest: ৳{lpResult.standardTotalInterest.toLocaleString('en-IN')}</Text>
            </View>
          </View>
        </GlassCard>
      )}

      {/* ==================== 4. LIVE GOLD-LINKED ZAKAT CALCULATOR ==================== */}
      {activeModule === 'gold_zakat' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <Text style={styles.title}>🕌 Live Gold-Linked Zakat Calculator (BAJUS Bhori Nisab)</Text>
          <Text style={styles.sub}>
            Automatically pulls your Cash, Banks, Sanchaypatra/FDR/DPS, DSE Shares, minus Debt and evaluates against 7.5 Bhori Gold & 52.5 Bhori Silver Nisab.
          </Text>

          <View style={styles.row2}>
            <View style={styles.col}>
              <DSAmountInput label="22K GOLD RATE PER BHORI (৳ BAJUS)" value={goldRateBhori} onChangeValue={setGoldRateBhori} />
            </View>
            <View style={styles.col}>
              <DSAmountInput label="GOLD / JEWELRY MARKET VALUE HELD (৳)" value={goldJewelryVal} onChangeValue={setGoldJewelryVal} />
            </View>
          </View>

          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>GOLD NISAB (7.5 BHORI)</Text>
              <Text style={styles.kpiVal}>৳ {zakatRes.goldNisabThreshold.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiSub}>Silver Nisab (52.5 Bhori): ৳{zakatRes.silverNisabThreshold.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>ELIGIBLE ZAKATABLE WEALTH</Text>
              <Text style={styles.kpiVal}>৳ {zakatRes.zakatableWealth.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiSub}>
                {zakatRes.isZakatObligatoryGold ? 'Exceeds Gold & Silver Nisab' : zakatRes.isZakatObligatorySilver ? 'Exceeds Silver Nisab' : 'Below Nisab'}
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <Text style={styles.kpiLbl}>ANNUAL ZAKAT DUE (2.5%)</Text>
              <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                ৳ {zakatRes.zakatDueBdt.toLocaleString('en-IN')}
              </Text>
              <Text style={styles.kpiSub}>≈ ৳{Math.round(zakatRes.zakatDueBdt / 12).toLocaleString('en-IN')}/mo</Text>
            </View>
          </View>
        </GlassCard>
      )}

      {/* ==================== 5. MULTI-CURRENCY & REMITTANCE (2.5% BD INCENTIVE) ==================== */}
      {activeModule === 'remittance' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <Text style={styles.title}>🌍 Multi-Currency & Remittance Calculator (2.5% BD Incentive)</Text>
          <Text style={styles.sub}>
            Convert USD, SAR, AED, GBP, EUR, MYR, SGD, or QAR to BDT with the 2.5% Bangladesh Govt remittance bonus and log directly to your bank.
          </Text>

          <View style={styles.chipRow}>
            {Object.entries(BD_FX_RATES).map(([code, info]) => (
              <TouchableOpacity
                key={code}
                style={[styles.chip, fxCurrency === code && styles.chipActive]}
                onPress={() => {
                  setFxCurrency(code);
                  setFxCustomRate('');
                }}
              >
                <Text style={[styles.chipText, fxCurrency === code && styles.chipTextActive]}>
                  {code} (৳{info.bdtRate})
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.row2}>
            <View style={styles.col}>
              <Text style={styles.lbl}>FOREIGN AMOUNT ({fxCurrency})</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={fxAmount}
                onChangeText={setFxAmount}
                placeholder="1000"
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.lbl}>CUSTOM EXCHANGE RATE (OPTIONAL)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={fxCustomRate}
                onChangeText={setFxCustomRate}
                placeholder={`Default: ${BD_FX_RATES[fxCurrency]?.bdtRate}`}
              />
            </View>
          </View>

          <TouchableOpacity
            style={[styles.chip, fxIncentive && styles.chipActive, { alignSelf: 'flex-start', marginTop: 10 }]}
            onPress={() => setFxIncentive(!fxIncentive)}
          >
            <Text style={[styles.chipText, fxIncentive && styles.chipTextActive]}>
              {fxIncentive ? '✓ Include 2.5% Bangladesh Govt Remittance Incentive' : 'Include 2.5% BD Govt Incentive'}
            </Text>
          </TouchableOpacity>

          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>BASE BDT VALUE</Text>
              <Text style={styles.kpiVal}>৳ {fxRes.baseBdt.toLocaleString('en-IN')}</Text>
              <Text style={styles.kpiSub}>@ ৳{fxRes.rateUsed} / {fxCurrency}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>2.5% GOVT INCENTIVE</Text>
              <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                +৳ {fxRes.govtIncentive25Pct.toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <Text style={styles.kpiLbl}>TOTAL RECEIVED IN BANK</Text>
              <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                ৳ {fxRes.totalReceivedBdt.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.darkBtn, { marginTop: 12, alignSelf: 'flex-start' }]} onPress={handleLogRemittanceIncome}>
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.darkBtnText}>Log Remittance as Bank Income</Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {/* ==================== 6. NET WORTH HISTORICAL GROWTH CHART ==================== */}
      {activeModule === 'nw_history' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>📈 Historical Net Worth Monthly Tracker</Text>
              <Text style={styles.sub}>
                Automatically saves real monthly snapshots of your Net Worth so you can audit wealth growth over time.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.darkBtn}
              onPress={() => {
                const updated = NetWorthHistoryService.recordCurrentSnapshot(
                  {
                    netWorth: currentNetWorth,
                    cashAndBanks: liquidCash,
                    paperSavings: paperSummary.totalCapital,
                    stocksValue,
                    physicalAssets: physicalAssetsValue,
                    loansTotal,
                  },
                  user?.id
                );
                setSnapshots(updated);
                showToast('Saved current month Net Worth snapshot!');
              }}
            >
              <Ionicons name="camera-outline" size={16} color="#FFFFFF" />
              <Text style={styles.darkBtnText}>Save Month Snapshot</Text>
            </TouchableOpacity>
          </View>

          {snapshots.length >= 2 && (() => {
            const w = 540;
            const h = 180;
            const pL = 12;
            const pR = 68;
            const pT = 16;
            const pB = 26;
            const pw = w - pL - pR;
            const ph = h - pT - pB;
            const maxV = Math.max(1, ...snapshots.map((s) => s.netWorth));
            const minV = Math.min(0, ...snapshots.map((s) => s.netWorth));
            const rng = maxV - minV || 1;
            const gx = (i: number) => pL + (i / (snapshots.length - 1)) * pw;
            const gy = (v: number) => pT + ph - ((v - minV) / rng) * ph;
            const pts = snapshots.map((s, i) => `${gx(i)},${gy(s.netWorth)}`).join(' ');
            const area = `${pL},${pT + ph} ${pts} ${gx(snapshots.length - 1)},${pT + ph}`;
            return (
              <View style={{ marginVertical: 12, alignItems: 'center' }}>
                <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
                  <Polygon points={area} fill="rgba(15, 23, 42, 0.08)" />
                  <Polyline points={pts} fill="none" stroke="#0F172A" strokeWidth="3" />
                  {snapshots.map((s, i) => (
                    <G key={s.monthKey}>
                      <Circle cx={gx(i)} cy={gy(s.netWorth)} r={4} fill="#16A34A" />
                      <SvgText x={gx(i)} y={h - 6} fontSize="10" fill="#475569" textAnchor="middle">
                        {s.monthKey}
                      </SvgText>
                    </G>
                  ))}
                  <SvgText x={w - pR + 6} y={pT + 10} fontSize="10" fill="#64748B">
                    ৳{(maxV / 100000).toFixed(1)}L
                  </SvgText>
                </Svg>
              </View>
            );
          })()}

          <View style={styles.tableBox}>
            {[...snapshots].reverse().map((s) => (
              <View key={s.monthKey} style={styles.tableLine}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tableLeft}>{s.monthKey}</Text>
                  <Text style={styles.kpiSub}>
                    Cash ৳{(s.cashAndBanks / 100000).toFixed(1)}L • Savings ৳{(s.paperSavings / 100000).toFixed(1)}L • Debt ৳{(s.loansTotal / 100000).toFixed(1)}L
                  </Text>
                </View>
                <Text style={styles.tableRight}>৳ {s.netWorth.toLocaleString('en-IN')}</Text>
              </View>
            ))}
          </View>
        </GlassCard>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 },
  title: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  sub: { fontSize: 13.5, color: '#64748B', marginTop: 3, lineHeight: 19 },
  lbl: { fontSize: 12, fontWeight: '800', color: '#475569', marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    color: '#0F172A',
  },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  col: { flex: 1, minWidth: 220 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  kpiCard: {
    flex: 1,
    minWidth: 160,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLbl: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  kpiVal: { fontSize: 19, fontWeight: '900', color: '#0F172A', marginTop: 4, fontVariant: ['tabular-nums'] },
  kpiSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  tableBox: { marginTop: 14, gap: 6 },
  tableLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  tableLeft: { flex: 1, fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  tableMid: { fontSize: 13, color: '#64748B', fontVariant: ['tabular-nums'] },
  tableRight: { fontSize: 14.5, fontWeight: '900', color: '#0F172A', fontVariant: ['tabular-nums'] },
  darkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: Radius.full,
  },
  darkBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  warnNote: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FFFBEB',
    padding: 10,
    borderRadius: Radius.md,
  },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 5 },
  barLabel: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  barVal: { fontSize: 13, fontWeight: '700', color: '#475569' },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  ladderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
});
