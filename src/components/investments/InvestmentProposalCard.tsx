import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  generateFinancialInvestmentProposal,
  printOrSaveProposalPdf,
  ProposalStrategyMode,
} from '../../finance/investmentProposalEngine';
import { subscribeToBalanceUpdates } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { EntryType } from '../modals/UniversalEntryModal';
import { useAuth } from '../../auth/AuthContext';

interface InvestmentProposalCardProps {
  onOpenEntry?: (type: EntryType) => void;
}

export const InvestmentProposalCard: React.FC<InvestmentProposalCardProps> = ({
  onOpenEntry,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const { user } = useAuth();
  const propScrollRef = useRef<ScrollView>(null);
  const [propScrollX, setPropScrollX] = useState(0);

  const [strategyMode, setStrategyMode] = useState<ProposalStrategyMode>('balanced_wealth');
  const [emergencyMonths, setEmergencyMonths] = useState<number>(6);
  const [customAmountText, setCustomAmountText] = useState<string>('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const bump = () => setRefreshTick((k) => k + 1);
    const u1 = subscribeToBalanceUpdates(bump);
    const u2 = PaperAssetsManager.subscribe(bump);
    return () => {
      u1();
      u2();
    };
  }, []);

  const parsedCustom = useMemo(() => {
    const v = parseFloat(customAmountText.replace(/,/g, ''));
    return !isNaN(v) && v > 0 ? v : null;
  }, [customAmountText]);

  const proposal = useMemo(() => {
    const _ = refreshTick;
    return generateFinancialInvestmentProposal({
      strategyMode,
      emergencyMonths,
      customBudgetOverride: parsedCustom,
    });
  }, [strategyMode, emergencyMonths, parsedCustom, refreshTick]);

  return (
    <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 20}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.badgeIcon}>
              <Ionicons name="bulb-outline" size={17} color="#FFFFFF" />
            </View>
            <Text style={styles.eyebrow}>
              AI FINANCIAL INVESTMENT PROPOSAL • GROUNDED IN YOUR LIVE CASH & ASSETS
            </Text>
          </View>
          <Text style={styles.title}>{proposal.strategyTitle}</Text>
          <Text style={styles.subtitle}>{proposal.strategyTagline}</Text>
        </View>

        <TouchableOpacity
          style={styles.pdfBtn}
          onPress={() => printOrSaveProposalPdf(proposal, user?.name || user?.id || 'Account Holder')}
          activeOpacity={0.85}
        >
          <Ionicons name="document-text-outline" size={16} color="#FFFFFF" />
          <Text style={styles.pdfBtnText}>Proposal PDF</Text>
        </TouchableOpacity>
      </View>

      {/* Live Cash & Asset Snapshot Strip */}
      <View style={styles.snapshotGrid}>
        <View style={styles.snapBox}>
          <Text style={styles.snapLabel}>CASH IN HAND + BANKS</Text>
          <Text style={styles.snapVal}>৳ {proposal.totalLiquidCash.toLocaleString('en-IN')}</Text>
          <Text style={styles.snapSub}>
            Wallet ৳{proposal.cashInHand.toLocaleString('en-IN')} • Banks ৳{proposal.bankLiquidTotal.toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={styles.snapBox}>
          <Text style={styles.snapLabel}>SAFETY BUFFER ({emergencyMonths}M)</Text>
          <Text style={styles.snapVal}>
            ৳ {proposal.emergencyReserveHeld.toLocaleString('en-IN')}
          </Text>
          <Text style={styles.snapSub}>
            Based on ৳{proposal.monthlyExpenseAvg.toLocaleString('en-IN')}/mo burn
          </Text>
        </View>

        <View style={[styles.snapBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
          <Text style={[styles.snapLabel, { color: '#1E40AF' }]}>PROPOSED INVESTMENT</Text>
          <Text style={[styles.snapVal, { color: '#0F172A' }]}>
            ৳ {proposal.totalAllocated.toLocaleString('en-IN')}
          </Text>
          <Text style={[styles.snapSub, { color: '#1E3A8A' }]}>
            {proposal.isUsingCustomBudget
              ? 'Custom Scenario Amount'
              : `Live Deployable: ৳${proposal.liveDeployableCapital.toLocaleString('en-IN')}`}
          </Text>
        </View>

        <View style={[styles.snapBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
          <Text style={[styles.snapLabel, { color: '#166534' }]}>NEW NET MONTHLY PROFIT</Text>
          <Text style={[styles.snapVal, { color: '#15803D' }]}>
            +৳ {proposal.projectedNewMonthlyIncome.toLocaleString('en-IN')}/mo
          </Text>
          <Text style={[styles.snapSub, { color: '#14532D' }]}>
            Bill Coverage: {proposal.expenseCoverageBeforePct}% → {proposal.expenseCoverageAfterPct}%
          </Text>
        </View>
      </View>

      {/* Strategy Switcher + Custom Capital Controls */}
      <View style={styles.controlsBox}>
        <Text style={styles.controlHeading}>1. SELECT PROPOSAL STRATEGY</Text>
        <View style={styles.pillRow}>
          {(
            [
              {
                id: 'conservative_passive',
                label: '🛡️ 100% Safe Passive (FDR + Sanchaypatra)',
              },
              {
                id: 'balanced_wealth',
                label: '⚖️ Balanced Wealth & Dividend',
              },
              {
                id: 'business_hybrid',
                label: '🚀 Business / SME + Passive Hybrid',
              },
            ] as const
          ).map((st) => {
            const active = strategyMode === st.id;
            return (
              <TouchableOpacity
                key={st.id}
                style={[styles.pill, active && styles.pillActive]}
                onPress={() => setStrategyMode(st.id)}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {st.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.customRow, isMobile && { flexDirection: 'column' }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.controlHeading}>2. EMERGENCY CASH RESERVE KEPT IN BANK</Text>
            <View style={styles.pillRow}>
              {[
                { m: 0, label: '0M (Deploy All)' },
                { m: 3, label: '3 Months Reserve' },
                { m: 6, label: '6 Months Reserve' },
              ].map((opt) => {
                const active = emergencyMonths === opt.m;
                return (
                  <TouchableOpacity
                    key={opt.m}
                    style={[styles.smallPill, active && styles.pillActive]}
                    onPress={() => setEmergencyMonths(opt.m)}
                  >
                    <Text style={[styles.smallPillText, active && styles.pillTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.controlHeading}>
              3. TEST CUSTOM AMOUNT (LEAVE BLANK FOR LIVE CASH)
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                style={styles.customInput}
                placeholder={`Live: ৳${proposal.activeProposalBudget.toLocaleString('en-IN')}`}
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                value={customAmountText}
                onChangeText={setCustomAmountText}
              />
              {!!customAmountText && (
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => setCustomAmountText('')}
                >
                  <Text style={styles.resetBtnText}>Use Live</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Itemized Proposal Allocation Table */}
      <View style={styles.tableScroll}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            backgroundColor: '#F1F5F9',
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderBottomWidth: 1,
            borderBottomColor: '#CBD5E1',
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '800', color: '#334155', flex: 1, minWidth: 170 }}>
            ↔ Swipe left / right to view Allocation, Profit %, Net Monthly Gain & Rationale
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#94A3B8',
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
              }}
              onPress={() => {
                const nx = Math.max(0, propScrollX - 240);
                propScrollRef.current?.scrollTo({ x: nx, animated: true });
                setPropScrollX(nx);
              }}
            >
              <Ionicons name="chevron-back" size={14} color="#0F172A" />
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>Left</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#94A3B8',
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
              }}
              onPress={() => {
                const nx = propScrollX + 240;
                propScrollRef.current?.scrollTo({ x: nx, animated: true });
                setPropScrollX(nx);
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>Right</Text>
              <Ionicons name="chevron-forward" size={14} color="#0F172A" />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView
          ref={propScrollRef}
          horizontal
          showsHorizontalScrollIndicator={true}
          nestedScrollEnabled={true}
          scrollEventThrottle={16}
          onScroll={(e) => setPropScrollX(e.nativeEvent.contentOffset.x)}
          contentContainerStyle={{ minWidth: 880 }}
        >
        <View style={{ width: '100%', minWidth: 880 }}>
          <View style={styles.thead}>
            <Text style={[styles.th, { width: 38 }]}>Si</Text>
            <Text style={[styles.th, { width: 210 }]}>Proposed Investment</Text>
            <Text style={[styles.th, { width: 170 }]}>Bank / Vehicle</Text>
            <Text style={[styles.th, { width: 130, textAlign: 'right' }]}>Proposed Amount</Text>
            <Text style={[styles.th, { width: 92 }]}>Profit / ROI</Text>
            <Text style={[styles.th, { width: 140 }]}>Net Monthly Gain</Text>
            <Text style={[styles.th, { width: 220, flex: 1 }]}>Why Recommended for You</Text>
            {onOpenEntry && <Text style={[styles.th, { width: 92, textAlign: 'center' }]}>Action</Text>}
          </View>

          {proposal.allocations.map((row, idx) => (
            <View key={row.id} style={[styles.tr, idx % 2 === 1 && styles.trAlt]}>
              <Text style={[styles.tdBold, { width: 38, paddingHorizontal: 6 }]}>{row.si}</Text>

              <View style={[styles.cell, { width: 210 }]}>
                <View style={styles.typeTag}>
                  <Text style={styles.typeTagText}>
                    {row.instrumentType} • {row.allocationPct}%
                  </Text>
                </View>
                <Text style={styles.tdBold}>{row.title}</Text>
                <Text style={styles.tdSub}>Source: {row.fundingSource}</Text>
              </View>

              <View style={[styles.cell, { width: 170 }]}>
                <Text style={styles.tdText}>{row.institutionOrVehicle}</Text>
                <Text style={styles.tdSub}>Payout: {row.payoutSchedule}</Text>
              </View>

              <View style={[styles.cell, { width: 130, alignItems: 'flex-end' }]}>
                <Text style={styles.tdAmt}>৳ {row.allocatedAmount.toLocaleString('en-IN')}</Text>
                <Text style={styles.tdSub}>{row.tenorMonths} Months</Text>
              </View>

              <View style={[styles.cell, { width: 92 }]}>
                <Text style={styles.tdBold}>{row.expectedGrossRatePct}% p.a.</Text>
                {row.sourceTaxPct > 0 && (
                  <Text style={styles.tdSub}>AIT {row.sourceTaxPct}%</Text>
                )}
              </View>

              <View style={[styles.cell, { width: 140 }]}>
                <Text style={styles.tdGain}>
                  +৳ {row.estimatedNetMonthlyIncome.toLocaleString('en-IN')}/mo
                </Text>
                <Text style={styles.tdSub}>
                  +৳ {(row.estimatedNetMonthlyIncome * 12).toLocaleString('en-IN')}/yr
                </Text>
              </View>

              <View style={[styles.cell, { width: 220, flex: 1 }]}>
                <Text style={styles.tdRationale}>{row.rationale}</Text>
              </View>

              {onOpenEntry && (
                <View style={[styles.cell, { width: 92, alignItems: 'center' }]}>
                  {row.quickEntryType ? (
                    <TouchableOpacity
                      style={styles.executeBtn}
                      onPress={() => onOpenEntry(row.quickEntryType!)}
                    >
                      <Text style={styles.executeBtnText}>+ Open</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.tdSub}>Project</Text>
                  )}
                </View>
              )}
            </View>
          ))}

          <View style={styles.tfoot}>
            <Text style={[styles.tfBold, { width: 418 }]}>
              TOTAL PROPOSAL ({proposal.allocations.length} Allocations • Net {proposal.blendedNetAnnualYieldPct}% p.a.)
            </Text>
            <Text style={[styles.tfBold, { width: 130, textAlign: 'right' }]}>
              ৳ {proposal.totalAllocated.toLocaleString('en-IN')}
            </Text>
            <View style={{ width: 92 }} />
            <Text style={[styles.tfGain, { width: 140 }]}>
              +৳ {proposal.projectedNewMonthlyIncome.toLocaleString('en-IN')}/mo
            </Text>
            <Text style={[styles.tfGain, { width: 220, flex: 1 }]}>
              Total Passive After Proposal: +৳ {proposal.combinedPostProposalMonthlyPassive.toLocaleString('en-IN')}/mo
            </Text>
            {onOpenEntry && <View style={{ width: 92 }} />}
          </View>
        </View>
        </ScrollView>
      </View>

      {/* Personalized Asset & Cash Advisories */}
      {proposal.assetRebalanceAdvisories.length > 0 && (
        <View style={styles.advisoryList}>
          {proposal.assetRebalanceAdvisories.map((adv, idx) => (
            <View key={idx} style={styles.advisoryItem}>
              <Ionicons name="checkmark-circle" size={17} color="#15803D" style={{ marginTop: 1 }} />
              <Text style={styles.advisoryText}>{adv}</Text>
            </View>
          ))}
        </View>
      )}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 14,
  },
  badgeIcon: {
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
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 6,
  },
  subtitle: {
    fontSize: 13.5,
    color: '#334155',
    marginTop: 3,
    lineHeight: 19,
  },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 42,
    borderRadius: Radius.md,
  },
  pdfBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  snapBox: {
    flex: 1,
    minWidth: 155,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  snapLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  snapVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  snapSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 3,
  },
  controlsBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  controlHeading: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1E293B',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  pillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  pillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  smallPill: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  smallPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  customRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  customInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 42,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  resetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: '#E2E8F0',
  },
  resetBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  tableScroll: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
  },
  thead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  th: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
    paddingHorizontal: 6,
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  trAlt: {
    backgroundColor: '#F8FAFC',
  },
  cell: {
    paddingHorizontal: 6,
  },
  typeTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 3,
  },
  typeTagText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  tdBold: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  tdText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  tdAmt: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  tdGain: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#15803D',
    fontVariant: ['tabular-nums'],
  },
  tdSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  tdRationale: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 17,
  },
  executeBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  executeBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tfoot: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderTopWidth: 2,
    borderTopColor: '#16A34A',
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  tfBold: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F172A',
    paddingHorizontal: 4,
  },
  tfGain: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#15803D',
    paddingHorizontal: 6,
  },
  advisoryList: {
    marginTop: 12,
    gap: 8,
  },
  advisoryItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 10,
  },
  advisoryText: {
    flex: 1,
    fontSize: 13,
    color: '#1E293B',
    lineHeight: 18,
    fontWeight: '600',
  },
});
