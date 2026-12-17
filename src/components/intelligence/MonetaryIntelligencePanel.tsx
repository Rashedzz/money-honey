import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  computeMonetaryTrendIntelligence,
  buildPassiveAndBusinessMasterplan,
} from '../../finance/monetaryIntelligenceEngine';
import { subscribeToBalanceUpdates } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { CategoryManager } from '../../services/categoryManager';

interface MonetaryIntelligencePanelProps {
  mode?: 'full' | 'trends_only' | 'masterplan_only';
  onNavigateProjects?: () => void;
  onNavigateInvestments?: () => void;
}

const GOAL_PRESETS = [
  { label: '৳50K / mo', val: 50000 },
  { label: '৳1 Lakh / mo', val: 100000 },
  { label: '৳2 Lakh / mo', val: 200000 },
  { label: '৳3.5 Lakh / mo', val: 350000 },
  { label: '৳5 Lakh / mo', val: 500000 },
];

export const MonetaryIntelligencePanel: React.FC<MonetaryIntelligencePanelProps> = ({
  mode = 'full',
  onNavigateProjects,
  onNavigateInvestments,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;

  const [targetMonthlyGoal, setTargetMonthlyGoal] = useState<number>(100000);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const bump = () => setRefreshTick((k) => k + 1);
    const u1 = subscribeToBalanceUpdates(bump);
    const u2 = PaperAssetsManager.subscribe(bump);
    const u3 = CategoryManager.subscribeToCategoryUpdates(bump);
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const trends = useMemo(() => {
    const _ = refreshTick;
    return computeMonetaryTrendIntelligence();
  }, [refreshTick]);

  const masterplan = useMemo(() => {
    const _ = refreshTick;
    return buildPassiveAndBusinessMasterplan(targetMonthlyGoal);
  }, [targetMonthlyGoal, refreshTick]);

  const showTrends = mode === 'full' || mode === 'trends_only';
  const showMasterplan = mode === 'full' || mode === 'masterplan_only';

  return (
    <View style={{ width: '100%', gap: 14 }}>
      {/* ==================== PART A: EXPENSE & INCOME CATEGORY TREND INTELLIGENCE ==================== */}
      {showTrends && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <View style={styles.hdrRow}>
            <View style={{ flex: 1, minWidth: 220 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={styles.navyBadge}>
                  <Ionicons name="trending-up-outline" size={16} color="#FFFFFF" />
                </View>
                <Text style={styles.eyebrow}>
                  SMART EXPENSE & INCOME TREND INTELLIGENCE ({trends.currentMonthKey})
                </Text>
              </View>
              <Text style={styles.title}>
                Category Velocity, Month-over-Month Trends & Monetary Diagnostics
              </Text>
            </View>
          </View>

          {/* 4 KPI Summary Tiles */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>THIS MONTH EXPENSE</Text>
              <Text style={styles.kpiVal}>
                ৳ {trends.thisMonthExpense.toLocaleString('en-IN')}
              </Text>
              <Text
                style={[
                  styles.kpiSub,
                  { color: trends.expenseMomPct > 10 ? '#B91C1C' : '#15803D' },
                ]}
              >
                {trends.lastMonthExpense > 0
                  ? `${trends.expenseMomPct >= 0 ? '+' : ''}${trends.expenseMomPct}% vs Last Month`
                  : `3M Avg: ৳${trends.threeMonthAvgExpense.toLocaleString('en-IN')}`}
              </Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>DAILY BURN & EOM PACE</Text>
              <Text style={styles.kpiVal}>
                ৳ {trends.dailyBurnRate.toLocaleString('en-IN')}/day
              </Text>
              <Text style={styles.kpiSub}>
                Projected Month-End: ৳{trends.projectedMonthEndExpense.toLocaleString('en-IN')}
              </Text>
            </View>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>INCOME & SAVINGS RATE</Text>
              <Text style={[styles.kpiVal, { color: '#15803D' }]}>
                {trends.savingsRatePct}% Saved
              </Text>
              <Text style={styles.kpiSub}>
                This Mo Income: ৳{trends.thisMonthIncome.toLocaleString('en-IN')}
              </Text>
            </View>

            <View style={[styles.kpiCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
              <Text style={[styles.kpiLabel, { color: '#166534' }]}>PASSIVE BILL COVERAGE</Text>
              <Text style={[styles.kpiVal, { color: '#15803D' }]}>
                {trends.passiveFreedomCoveragePct}%
              </Text>
              <Text style={[styles.kpiSub, { color: '#14532D' }]}>
                Passive Run-Rate: +৳{trends.passiveIncomeMonthlyRunRate.toLocaleString('en-IN')}/mo
              </Text>
            </View>
          </View>

          {/* Data-Driven Executive Insights */}
          {trends.executiveInsights.length > 0 && (
            <View style={{ gap: 8, marginBottom: 14 }}>
              {trends.executiveInsights.map((ins) => (
                <View
                  key={ins.id}
                  style={[
                    styles.insightBox,
                    ins.tone === 'warning'
                      ? { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' }
                      : ins.tone === 'positive'
                      ? { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }
                      : { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
                  ]}
                >
                  <Ionicons
                    name={
                      ins.tone === 'warning'
                        ? 'warning-outline'
                        : ins.tone === 'positive'
                        ? 'shield-checkmark-outline'
                        : 'sparkles-outline'
                    }
                    size={18}
                    color={
                      ins.tone === 'warning'
                        ? '#B45309'
                        : ins.tone === 'positive'
                        ? '#15803D'
                        : '#1D4ED8'
                    }
                    style={{ marginTop: 1 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.insightTitle}>{ins.title}</Text>
                    <Text style={styles.insightDetail}>{ins.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Smart Category Trend List */}
          {trends.categoryTrends.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.subHeading}>
                EXPENSE CATEGORY TREND BREAKDOWN (THIS MONTH VS LAST MONTH & BUDGET)
              </Text>
              {trends.categoryTrends.slice(0, 8).map((c) => {
                const barPct = Math.min(100, Math.max(4, c.budgetUsedPct || c.shareOfTotalPct));
                const isSpike = c.trendStatus === 'spike';
                return (
                  <View key={c.categoryName} style={styles.trendRowCard}>
                    <View style={styles.trendTopLine}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 180 }}>
                        <Text style={{ fontSize: 18 }}>{c.icon}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.trendCatName}>{c.categoryName}</Text>
                          <Text style={styles.trendMeta}>
                            Last Mo: ৳{c.lastMonthAmount.toLocaleString('en-IN')} • 3M Avg: ৳{c.threeMonthAvg.toLocaleString('en-IN')}
                            {c.monthlyBudget > 0
                              ? ` • Limit: ৳${c.monthlyBudget.toLocaleString('en-IN')}`
                              : ''}
                          </Text>
                        </View>
                      </View>

                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.trendAmt}>
                          ৳ {c.thisMonthAmount.toLocaleString('en-IN')}
                        </Text>
                        <View
                          style={[
                            styles.trendBadge,
                            isSpike
                              ? { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }
                              : c.trendStatus === 'improving'
                              ? { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }
                              : { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.trendBadgeText,
                              isSpike
                                ? { color: '#B91C1C' }
                                : c.trendStatus === 'improving'
                                ? { color: '#15803D' }
                                : { color: '#334155' },
                            ]}
                          >
                            {c.lastMonthAmount > 0
                              ? `${c.momChangePct >= 0 ? '▲ +' : '▼ '}${c.momChangePct}% MoM`
                              : `${c.shareOfTotalPct}% Share`}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${barPct}%`,
                            backgroundColor: isSpike ? '#DC2626' : '#0F172A',
                          },
                        ]}
                      />
                    </View>

                    <Text style={styles.suggestionText}>💡 {c.smartSuggestion}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={styles.emptyNote}>
              Record a few expenses or incomes above — smart category trends, MoM deltas, and savings diagnostics populate automatically!
            </Text>
          )}

          {/* Income Streams Summary */}
          {trends.incomeTrends.length > 0 && (
            <View style={{ marginTop: 14, gap: 6 }}>
              <Text style={styles.subHeading}>ACTIVE VS PASSIVE INCOME STREAMS</Text>
              <View style={styles.incomeGrid}>
                {trends.incomeTrends.map((inc) => (
                  <View key={inc.categoryName} style={styles.incChipCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 16 }}>{inc.icon}</Text>
                      <Text style={styles.incTitle} numberOfLines={1}>
                        {inc.categoryName}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <Text style={styles.incVal}>
                        +৳ {(inc.thisMonthAmount || inc.threeMonthAvg).toLocaleString('en-IN')}
                      </Text>
                      <View
                        style={[
                          styles.incTag,
                          { backgroundColor: inc.isPassive ? '#F0FDF4' : '#EFF6FF' },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '800',
                            color: inc.isPassive ? '#15803D' : '#1D4ED8',
                          }}
                        >
                          {inc.isPassive ? 'PASSIVE' : 'ACTIVE'}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </GlassCard>
      )}

      {/* ==================== PART B: PASSIVE INCOME & BUSINESSMAN ACCOMPLISHMENT MASTERPLAN ==================== */}
      {showMasterplan && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <View style={styles.hdrRow}>
            <View style={{ flex: 1, minWidth: 220 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[styles.navyBadge, { backgroundColor: '#15803D' }]}>
                  <Ionicons name="briefcase-outline" size={16} color="#FFFFFF" />
                </View>
                <Text style={styles.eyebrow}>
                  WEALTH ACCOMPLISHMENT AI • PASSIVE INCOME & BUSINESSMAN PLAYBOOK
                </Text>
              </View>
              <Text style={styles.title}>
                How to Earn Guaranteed Passive Income & Transition into a Profitable Businessman
              </Text>
              <Text style={styles.subtitleText}>
                Calculated directly from your live capital, passive yield (+৳{masterplan.currentMonthlyPassiveIncome.toLocaleString('en-IN')}/mo), and deployable reserves.
              </Text>
            </View>
          </View>

          {/* Interactive Target Monthly Passive / Business Income Selector */}
          <View style={styles.goalSelectorBox}>
            <Text style={styles.subHeading}>
              SELECT YOUR TARGET MONTHLY PASSIVE / BUSINESS INCOME GOAL
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {GOAL_PRESETS.map((g) => {
                const active = targetMonthlyGoal === g.val;
                return (
                  <TouchableOpacity
                    key={g.val}
                    style={[styles.goalPill, active && styles.goalPillActive]}
                    onPress={() => setTargetMonthlyGoal(g.val)}
                  >
                    <Text style={[styles.goalPillText, active && { color: '#FFFFFF' }]}>
                      {g.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>CURRENT PASSIVE YIELD</Text>
                <Text style={[styles.kpiVal, { color: '#15803D' }]}>
                  +৳ {masterplan.currentMonthlyPassiveIncome.toLocaleString('en-IN')}/mo
                </Text>
                <Text style={styles.kpiSub}>
                  {masterplan.freedomProgressPct}% of Goal Reached
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>MONTHLY GAP TO GOAL</Text>
                <Text style={styles.kpiVal}>
                  {masterplan.monthlyGapToGoal === 0
                    ? 'Goal Achieved! 🎉'
                    : `+৳ ${masterplan.monthlyGapToGoal.toLocaleString('en-IN')}/mo`}
                </Text>
                <Text style={styles.kpiSub}>
                  Total Capital Target: ৳{(masterplan.requiredTotalCapitalForPassiveGoal / 100000).toFixed(1)} Lakhs
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>EST. TIME TO ACCOMPLISH</Text>
                <Text style={styles.kpiVal}>
                  {masterplan.estimatedMonthsToPassiveGoal === 0
                    ? 'Already Reached'
                    : `${masterplan.estimatedMonthsToPassiveGoal} Months`}
                </Text>
                <Text style={styles.kpiSub}>
                  Via Live Cash + Reinvested Surplus
                </Text>
              </View>
            </View>
          </View>

          {/* Entrepreneur 50 / 30 / 12 / 8 Safe Capital Architecture */}
          <View style={styles.archBox}>
            <Text style={styles.subHeading}>
              GOLDEN RULE FOR BECOMING A BUSINESSMAN WITHOUT RISKING FAMILY WEALTH (50/30/12/8 RULE)
            </Text>
            <Text style={styles.archDesc}>
              Never put 100% of your cash into a new business. Lock 50% in Monthly FDR/Sanchaypatra so its guaranteed profit (+৳{masterplan.entrepreneurSafeSplit.monthlyPassiveSubsidyBdt.toLocaleString('en-IN')}/mo) pays your family & shop bills while your business scales!
            </Text>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, { backgroundColor: '#FFFFFF' }]}>
                <Text style={styles.kpiLabel}>50% PASSIVE SAFETY ANCHOR</Text>
                <Text style={styles.kpiVal}>
                  ৳ {masterplan.entrepreneurSafeSplit.passiveSafetyAnchorBdt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Keep in FDR / Sanchaypatra</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#FFFFFF' }]}>
                <Text style={styles.kpiLabel}>30% CORE BUSINESS SETUP</Text>
                <Text style={styles.kpiVal}>
                  ৳ {masterplan.entrepreneurSafeSplit.businessCoreLaunchBdt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Inventory, equipment & launch</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#FFFFFF' }]}>
                <Text style={styles.kpiLabel}>12% 6-MONTH RUNWAY</Text>
                <Text style={styles.kpiVal}>
                  ৳ {masterplan.entrepreneurSafeSplit.operatingRunwayBdt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Staff & rent buffer</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: '#FFFFFF' }]}>
                <Text style={styles.kpiLabel}>8% CONTINGENCY</Text>
                <Text style={styles.kpiVal}>
                  ৳ {masterplan.entrepreneurSafeSplit.contingencyBufferBdt.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Callable 3M bank reserve</Text>
              </View>
            </View>
          </View>

          {/* 4-Stage Milestone Roadmap */}
          <View style={{ gap: 8, marginTop: 14 }}>
            <Text style={styles.subHeading}>YOUR 4-STAGE STEP-BY-STEP ACCOMPLISHMENT ROADMAP</Text>
            {masterplan.stagesToBusinessman.map((st) => (
              <View key={st.stageNumber} style={styles.stageCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <Text style={styles.stageTitle}>{st.stageTitle}</Text>
                  <View
                    style={[
                      styles.stageStatusBadge,
                      st.status === 'Completed'
                        ? { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' }
                        : st.status === 'Active Next Step'
                        ? { backgroundColor: '#0F172A', borderColor: '#0F172A' }
                        : { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: '800',
                        color:
                          st.status === 'Completed'
                            ? '#15803D'
                            : st.status === 'Active Next Step'
                            ? '#FFFFFF'
                            : '#475569',
                      }}
                    >
                      {st.status}
                    </Text>
                  </View>
                </View>
                <Text style={styles.stageMilestone}>Target: {st.capitalMilestone}</Text>
                <Text style={styles.stageDesc}>{st.actionPlan}</Text>
              </View>
            ))}
          </View>

          {/* Concrete Bangladesh Business Models Matched to Capital */}
          <View style={{ gap: 10, marginTop: 14 }}>
            <Text style={styles.subHeading}>
              PRACTICAL BANGLADESH BUSINESS MODELS MATCHED TO YOUR CAPITAL TIER
            </Text>
            {masterplan.businessBlueprints.map((biz) => (
              <View
                key={biz.id}
                style={[
                  styles.bizCard,
                  biz.fitForUser && { borderColor: '#15803D', borderWidth: 1.5 },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={styles.bizSector}>{biz.sector}</Text>
                      {biz.fitForUser && (
                        <View style={styles.fitTag}>
                          <Text style={styles.fitTagText}>✓ MATCHES YOUR CAPITAL</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.bizTitle}>{biz.title}</Text>
                  </View>

                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={styles.bizProfit}>
                      Est. +৳ {biz.expectedMonthlyNetProfit.toLocaleString('en-IN')}/mo net
                    </Text>
                    <Text style={styles.bizMeta}>
                      ROI ~{biz.expectedAnnualRoiPct}%/yr • Break-even ~{biz.breakEvenMonths}M • {biz.riskLevel} Risk
                    </Text>
                  </View>
                </View>

                <View style={styles.bizCapStrip}>
                  <Text style={styles.bizCapItem}>
                    Min Launch: <Text style={{ fontWeight: '800' }}>৳{biz.minCapitalRequired.toLocaleString('en-IN')}</Text>
                  </Text>
                  <Text style={styles.bizCapItem}>
                    Suggested Setup: <Text style={{ fontWeight: '800' }}>৳{biz.recommendedSetupAllocation.toLocaleString('en-IN')}</Text>
                  </Text>
                  <Text style={styles.bizCapItem}>
                    Working Buffer: <Text style={{ fontWeight: '800' }}>৳{biz.workingReserveAllocation.toLocaleString('en-IN')}</Text>
                  </Text>
                </View>

                <View style={{ gap: 4, marginTop: 8 }}>
                  {biz.howToStartSteps.map((step, i) => (
                    <Text key={i} style={styles.bizStep}>
                      {i + 1}. {step}
                    </Text>
                  ))}
                </View>
              </View>
            ))}
          </View>

          {(onNavigateProjects || onNavigateInvestments) && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
              {onNavigateInvestments && (
                <TouchableOpacity style={styles.primaryCta} onPress={onNavigateInvestments}>
                  <Ionicons name="layers-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryCtaText}>Open Investment Proposal & Vault</Text>
                </TouchableOpacity>
              )}
              {onNavigateProjects && (
                <TouchableOpacity style={styles.secondaryCta} onPress={onNavigateProjects}>
                  <Ionicons name="briefcase-outline" size={17} color="#0F172A" />
                  <Text style={styles.secondaryCtaText}>Track Venture in Projects Ledger →</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </GlassCard>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  hdrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  navyBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
    flex: 1,
  },
  title: {
    fontSize: 18.5,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 6,
  },
  subtitleText: {
    fontSize: 13.5,
    color: '#334155',
    marginTop: 3,
    lineHeight: 19,
  },
  subHeading: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E293B',
    letterSpacing: 0.4,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    marginBottom: 12,
  },
  kpiCard: {
    flex: 1,
    minWidth: 148,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  kpiVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 3,
    fontWeight: '600',
  },
  insightBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  insightTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  insightDetail: {
    fontSize: 13,
    color: '#1E293B',
    marginTop: 2,
    lineHeight: 18,
  },
  trendRowCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  trendTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 8,
  },
  trendCatName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  trendMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  trendAmt: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  trendBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
    marginTop: 3,
  },
  trendBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  progressTrack: {
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
    marginVertical: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  suggestionText: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
    fontWeight: '600',
  },
  emptyNote: {
    fontSize: 13.5,
    color: '#475569',
    padding: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
  },
  incomeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  incChipCard: {
    flex: 1,
    minWidth: 210,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 10,
  },
  incTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  incVal: {
    fontSize: 15,
    fontWeight: '900',
    color: '#15803D',
  },
  incTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  goalSelectorBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 12,
  },
  goalPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  goalPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  goalPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  archBox: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: 12,
  },
  archDesc: {
    fontSize: 13,
    color: '#14532D',
    marginTop: 4,
    lineHeight: 19,
    fontWeight: '600',
  },
  stageCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  stageTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  stageStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  stageMilestone: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#15803D',
    marginTop: 4,
  },
  stageDesc: {
    fontSize: 13,
    color: '#334155',
    marginTop: 4,
    lineHeight: 18.5,
  },
  bizCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 14,
  },
  bizSector: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
  },
  fitTag: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  fitTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  bizTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  bizProfit: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#15803D',
  },
  bizMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
    fontWeight: '600',
  },
  bizCapStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    marginTop: 8,
  },
  bizCapItem: {
    fontSize: 12.5,
    color: '#1E293B',
  },
  bizStep: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  primaryCtaText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  secondaryCtaText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
});
