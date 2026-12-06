import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { StockLearningEngine } from '../../finance/stockLearningEngine';
import { LiveStockSummary } from '../../services/liveStockFeedService';
import { showToast } from '../shared/GlobalDialogHost';

interface PredictionTrackerHubProps {
  liveFeedStocks: LiveStockSummary[];
  isRefreshing: boolean;
  onRefreshLiveDse: () => Promise<void>;
}

const HORIZON_OPTIONS = [
  { label: '1 Day', days: 1 },
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
];

export const PredictionTrackerHub: React.FC<PredictionTrackerHubProps> = ({
  liveFeedStocks,
  isRefreshing,
  onRefreshLiveDse,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;

  const dseStocks = useMemo(
    () => liveFeedStocks.filter((s) => s.exchange === 'DSE' || s.exchange === 'CSE'),
    [liveFeedStocks]
  );

  const [selectedSymbol, setSelectedSymbol] = useState<string>('SQURPHARMA');
  const [selectedHorizon, setSelectedHorizon] = useState<number>(30);
  const [viewFilter, setViewFilter] = useState<'ALL' | 'LIVE_LOCKED' | 'VERIFIED'>('ALL');
  const [localTick, setLocalTick] = useState(0);

  const scoreboard = useMemo(() => {
    const _ = localTick;
    return StockLearningEngine.getGlobalPredictionScoreboard(
      liveFeedStocks.map((s) => ({ symbol: s.symbol, ltp: s.ltp }))
    );
  }, [liveFeedStocks, localTick]);

  const learnedWeights = useMemo(() => {
    const _ = localTick;
    return StockLearningEngine.getLearnedWeights();
  }, [localTick]);

  const filteredRows = useMemo(() => {
    if (viewFilter === 'LIVE_LOCKED') {
      return scoreboard.liveComparisons.filter((r) => !r.isHistoricalAudit);
    }
    if (viewFilter === 'VERIFIED') {
      return scoreboard.liveComparisons.filter((r) => r.statusLabel !== 'TRACKING LIVE');
    }
    return scoreboard.liveComparisons;
  }, [scoreboard.liveComparisons, viewFilter]);

  const handleLockSinglePrediction = () => {
    const target = dseStocks.find((s) => s.symbol === selectedSymbol) || dseStocks[0];
    if (!target) return;
    const pred = StockLearningEngine.lockLivePrediction(target.symbol, target.ltp, selectedHorizon, {
      peRatio: target.peRatio,
      eps: target.eps,
      nav: target.nav,
      dcfIntrinsicValue: target.dcfIntrinsicValue,
      marginOfSafetyPercent: target.marginOfSafetyPercent,
      changePercent: target.changePercent,
      sector: target.sector,
    });
    setLocalTick((k) => k + 1);
    showToast(
      `Locked ${target.symbol} ${selectedHorizon}D AI Target: ৳${pred.ensembleTargetPrice} (Entry ৳${target.ltp})`
    );
  };

  const handleBatchPredictTopDse = () => {
    const top10 = dseStocks.slice(0, 10);
    for (const s of top10) {
      StockLearningEngine.lockLivePrediction(s.symbol, s.ltp, selectedHorizon, {
        peRatio: s.peRatio,
        eps: s.eps,
        nav: s.nav,
        dcfIntrinsicValue: s.dcfIntrinsicValue,
        marginOfSafetyPercent: s.marginOfSafetyPercent,
        changePercent: s.changePercent,
        sector: s.sector,
      });
    }
    setLocalTick((k) => k + 1);
    showToast(`Locked ${top10.length} live DSE predictions (${selectedHorizon}D horizon)`);
  };

  const handleVerifyLiveNow = async () => {
    await onRefreshLiveDse();
    StockLearningEngine.evaluatePredictionsAndLearn(
      liveFeedStocks.map((s) => ({ symbol: s.symbol, ltp: s.ltp }))
    );
    setLocalTick((k) => k + 1);
    showToast('Verified all predictions against latest Bangladesh DSE market prices');
  };

  const weightList = [
    { label: 'Fundamental DCF Valuation', val: Math.round(learnedWeights.fundamentalValuation * 100), color: '#0F172A' },
    { label: 'Trend Following (EMA / MACD)', val: Math.round(learnedWeights.trendFollowing * 100), color: '#16A34A' },
    { label: 'Mean Reversion (RSI / P/E)', val: Math.round(learnedWeights.meanReversion * 100), color: '#0284C7' },
    { label: 'Volume & Institutional Flow', val: Math.round(learnedWeights.volumeMomentum * 100), color: '#7C3AED' },
    { label: 'Bangladesh Macro & Regime', val: Math.round(learnedWeights.macroRegime * 100), color: '#D97706' },
  ];

  return (
    <View style={{ gap: Spacing.md }}>
      {/* 1. Prediction Correct % & Real-Time Accuracy Scoreboard */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <View style={styles.topHeader}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.eyebrow}>BANGLADESH DSE / CSE SELF-LEARNING AI ENGINE</Text>
            <Text style={styles.title}>Prediction vs Real-Time Value & Accuracy %</Text>
            <Text style={styles.subtitle}>
              Every prediction is timestamped with entry price and AI target, then verified against actual later DSE market prices to prove exact Prediction Correct %.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.verifyBtn, isRefreshing && { opacity: 0.7 }]}
            onPress={handleVerifyLiveNow}
            disabled={isRefreshing}
            activeOpacity={0.85}
          >
            <Ionicons name={isRefreshing ? 'sync' : 'checkmark-done-circle'} size={18} color="#FFFFFF" />
            <Text style={styles.verifyBtnText}>
              {isRefreshing ? 'Syncing DSE...' : 'Verify Against Live DSE Now'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4 Scoreboard KPI Cards */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
            <Text style={[styles.kpiLabel, { color: '#166534' }]}>PREDICTION CORRECT %</Text>
            <Text style={[styles.kpiVal, { color: '#15803D' }]}>
              {scoreboard.overallCorrectPercent}%
            </Text>
            <Text style={styles.kpiSub}>
              {scoreboard.correctCount} of {scoreboard.totalVerifiedCount} verified calls right
            </Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>PRICE PRECISION %</Text>
            <Text style={[styles.kpiVal, { color: '#0F172A' }]}>
              {scoreboard.pricePrecisionPercent}%
            </Text>
            <Text style={styles.kpiSub}>
              Avg error (MAPE): ±{scoreboard.meanAbsoluteErrorPercent}%
            </Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>FULL TARGET HIT RATE</Text>
            <Text style={[styles.kpiVal, { color: '#0284C7' }]}>
              {scoreboard.targetHitRatePercent}%
            </Text>
            <Text style={styles.kpiSub}>Exact price targets achieved</Text>
          </View>

          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>LIVE TRACKED CALLS</Text>
            <Text style={styles.kpiVal}>
              {scoreboard.totalVerifiedCount + scoreboard.pendingLiveCount}
            </Text>
            <Text style={styles.kpiSub}>{scoreboard.pendingLiveCount} active tracking live</Text>
          </View>
        </View>
      </GlassCard>

      {/* 2. Lock New Live Prediction Console */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <Text style={styles.sectionHeading}>🔒 LOCK NEW BANGLADESH DSE AI PREDICTION</Text>
        <Text style={styles.sectionSub}>
          Select any DSE/CSE stock and forecast timeframe to record a timestamped AI prediction now, then compare it against actual market prices later.
        </Text>

        {/* Stock Quick Picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 4 }}>
            {dseStocks.slice(0, 18).map((s) => {
              const active = selectedSymbol === s.symbol;
              return (
                <TouchableOpacity
                  key={s.symbol}
                  style={[styles.stockChip, active && styles.stockChipActive]}
                  onPress={() => setSelectedSymbol(s.symbol)}
                >
                  <Text style={[styles.stockChipSym, active && { color: '#FFFFFF' }]}>
                    {s.symbol}
                  </Text>
                  <Text style={[styles.stockChipLtp, active && { color: '#CBD5E1' }]}>
                    ৳{s.ltp}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Horizon Pills + Action Buttons (Mobile Wrapped!) */}
        <View style={styles.controlsWrap}>
          <View style={styles.horizonGroup}>
            {HORIZON_OPTIONS.map((h) => {
              const active = selectedHorizon === h.days;
              return (
                <TouchableOpacity
                  key={h.days}
                  style={[styles.horizonBtn, active && styles.horizonBtnActive]}
                  onPress={() => setSelectedHorizon(h.days)}
                >
                  <Text style={[styles.horizonText, active && styles.horizonTextActive]}>
                    {h.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.actionBtnsWrap}>
            <TouchableOpacity style={styles.primaryActionBtn} onPress={handleLockSinglePrediction}>
              <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
              <Text style={styles.primaryActionText}>Lock {selectedSymbol} Prediction</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryActionBtn} onPress={handleBatchPredictTopDse}>
              <Ionicons name="flash-outline" size={16} color="#0F172A" />
              <Text style={styles.secondaryActionText}>Predict Top 10 DSE Stocks</Text>
            </TouchableOpacity>
          </View>
        </View>
      </GlassCard>

      {/* 3. Prediction vs Later Real-Time DSE Value Comparison List */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
        <View style={styles.listHeaderRow}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Text style={styles.sectionHeading}>
              📊 PREDICTION VS LATER REAL-TIME DSE VALUE ({filteredRows.length})
            </Text>
            <Text style={styles.sectionSub}>
              Side-by-side comparison of Entry Price, AI Forecasted Target, Later Real-Time Market Price, and Accuracy %
            </Text>
          </View>

          <View style={styles.filterPillsRow}>
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'LIVE_LOCKED', label: 'My Locked Calls' },
                { id: 'VERIFIED', label: 'Verified Only' },
              ] as const
            ).map((f) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.filterPill, viewFilter === f.id && styles.filterPillActive]}
                onPress={() => setViewFilter(f.id)}
              >
                <Text style={[styles.filterPillText, viewFilter === f.id && styles.filterPillTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ gap: 10, marginTop: 12 }}>
          {filteredRows.length === 0 ? (
            <View style={{ paddingVertical: 28, alignItems: 'center' }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: '#475569' }}>
                No custom predictions locked yet. Tap "Lock {selectedSymbol} Prediction" above!
              </Text>
            </View>
          ) : (
            filteredRows.slice(0, 25).map((r) => {
              const badgeBg =
                r.statusLabel === 'TARGET HIT' || r.statusLabel === 'DIRECTION CORRECT'
                  ? '#DCFCE7'
                  : r.statusLabel === 'TRACKING LIVE'
                  ? '#E0F2FE'
                  : '#FEE2E2';
              const badgeColor =
                r.statusLabel === 'TARGET HIT' || r.statusLabel === 'DIRECTION CORRECT'
                  ? '#15803D'
                  : r.statusLabel === 'TRACKING LIVE'
                  ? '#0369A1'
                  : '#B91C1C';

              return (
                <View key={r.id} style={styles.predCard}>
                  <View style={styles.predCardTop}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <Text style={styles.predSym}>{r.symbol}</Text>
                      <View style={styles.recPill}>
                        <Text style={styles.recPillText}>{r.recommendation}</Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.statusBadgeText, { color: badgeColor }]}>
                          {r.statusLabel === 'TARGET HIT'
                            ? '🎯 TARGET HIT'
                            : r.statusLabel === 'DIRECTION CORRECT'
                            ? '✅ CORRECT'
                            : r.statusLabel === 'TRACKING LIVE'
                            ? '⏳ LIVE TRACKING'
                            : '❌ MISSED'}
                        </Text>
                      </View>
                      {!r.isHistoricalAudit && (
                        <View style={styles.liveTag}>
                          <Text style={styles.liveTagText}>LIVE LOG</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.predDates}>
                      {r.predictionDate} → {r.targetDate} ({r.horizonDays}D)
                    </Text>
                  </View>

                  <View style={styles.predMetricsGrid}>
                    <View style={styles.predMetricBox}>
                      <Text style={styles.predMetricLabel}>ENTRY PRICE</Text>
                      <Text style={styles.predMetricVal}>৳{r.entryPrice}</Text>
                    </View>
                    <View style={styles.predMetricBox}>
                      <Text style={styles.predMetricLabel}>AI PREDICTED</Text>
                      <Text style={[styles.predMetricVal, { color: '#0284C7' }]}>
                        ৳{r.predictedTargetPrice} ({r.expectedReturnPercent >= 0 ? '+' : ''}{r.expectedReturnPercent}%)
                      </Text>
                    </View>
                    <View style={styles.predMetricBox}>
                      <Text style={styles.predMetricLabel}>REAL-TIME ACTUAL</Text>
                      <Text
                        style={[
                          styles.predMetricVal,
                          { color: r.actualReturnPercent >= 0 ? '#16A34A' : '#DC2626' },
                        ]}
                      >
                        ৳{r.realTimeActualPrice} ({r.actualReturnPercent >= 0 ? '+' : ''}{r.actualReturnPercent}%)
                      </Text>
                    </View>
                    <View style={styles.predMetricBox}>
                      <Text style={styles.predMetricLabel}>ACCURACY / ERROR</Text>
                      <Text style={[styles.predMetricVal, { color: r.pricePrecisionPercent >= 90 ? '#16A34A' : '#0F172A' }]}>
                        {r.pricePrecisionPercent}% (±{r.priceErrorPercent}%)
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </GlassCard>

      {/* 4. Self-Learning 5-Model AI Weights Monitor */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <Text style={styles.sectionHeading}>🧠 SELF-LEARNING 5-MODEL ENSEMBLE WEIGHTS</Text>
        <Text style={styles.sectionSub}>
          Online error backpropagation automatically rewards accurate models and lowers weight on noisy indicators as new DSE prices arrive.
        </Text>

        <View style={{ gap: 10, marginTop: 12 }}>
          {weightList.map((w) => (
            <View key={w.label}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E293B' }}>{w.label}</Text>
                <Text style={{ fontSize: 13, fontWeight: '900', color: w.color }}>{w.val}%</Text>
              </View>
              <View style={styles.weightTrack}>
                <View style={[styles.weightFill, { width: `${w.val}%`, backgroundColor: w.color }]} />
              </View>
            </View>
          ))}
        </View>
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0284C7',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  subtitle: {
    fontSize: 13.5,
    color: '#475569',
    lineHeight: 20,
    marginTop: 4,
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  verifyBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  kpiCard: {
    flex: 1,
    minWidth: 145,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 13,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  kpiVal: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  sectionHeading: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  sectionSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 19,
  },
  stockChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    minWidth: 92,
  },
  stockChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  stockChipSym: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0F172A',
  },
  stockChipLtp: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 1,
  },
  controlsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  horizonGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  horizonBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  horizonBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  horizonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  horizonTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  actionBtnsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10.5,
    borderRadius: Radius.md,
  },
  secondaryActionText: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '800',
  },
  listHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  predCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 13,
    gap: 10,
  },
  predCardTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  predSym: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  recPill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  recPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '900',
  },
  liveTag: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  liveTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  predDates: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  predMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  predMetricBox: {
    flex: 1,
    minWidth: 135,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.sm,
    padding: 9,
  },
  predMetricLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
  },
  predMetricVal: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  weightTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  weightFill: {
    height: '100%',
    borderRadius: 4,
  },
});
