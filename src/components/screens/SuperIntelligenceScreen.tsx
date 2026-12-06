import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polyline, Circle, Line, Text as SvgText, G, Polygon } from 'react-native-svg';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  computeSuperIntelligenceSnapshot,
  simulateWealthTrajectory,
  answerFinancialQuery,
} from '../../finance/wealthSuperIntelligence';
import { subscribeToBalanceUpdates } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { SidebarTabType } from '../navigation/AppSidebar';

interface SuperIntelligenceScreenProps {
  onNavigateTab: (tab: SidebarTabType) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  time: string;
}

const QUICK_PROMPTS = [
  'What is my passive income & next profit date?',
  'How should I invest 10 lakh in Bangladesh?',
  'What are the best DSE stocks right now?',
  'How much Zakat do I owe this year?',
  'Analyze my spending & monthly budget',
];

export const SuperIntelligenceScreen: React.FC<SuperIntelligenceScreenProps> = ({
  onNavigateTab,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;

  const [refreshTick, setRefreshTick] = useState(0);
  const [simMonthlySave, setSimMonthlySave] = useState('50000');
  const [simReturnPct, setSimReturnPct] = useState('11');
  const [simYears, setSimYears] = useState<5 | 10>(5);

  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  useEffect(() => {
    const bump = () => setRefreshTick((k) => k + 1);
    const u1 = subscribeToBalanceUpdates(bump);
    const u2 = PaperAssetsManager.subscribe(bump);
    if (typeof window !== 'undefined') {
      window.addEventListener('mh_user_switched', bump);
    }
    return () => {
      u1();
      u2();
      if (typeof window !== 'undefined') {
        window.removeEventListener('mh_user_switched', bump);
      }
    };
  }, []);

  const snap = useMemo(() => {
    const _ = refreshTick;
    return computeSuperIntelligenceSnapshot();
  }, [refreshTick]);

  // Seed initial welcome insight when empty
  useEffect(() => {
    if (chatHistory.length === 0) {
      setChatHistory([
        {
          id: 'ai-welcome',
          sender: 'ai',
          text: answerFinancialQuery('overview', snap),
          time: 'Live Now',
        },
      ]);
    }
  }, [snap.overallScore]);

  const projection = useMemo(() => {
    const saveNum = parseFloat(simMonthlySave.replace(/,/g, '')) || 0;
    const retNum = parseFloat(simReturnPct) || 10;
    return simulateWealthTrajectory(snap.netWorth, saveNum, retNum, simYears);
  }, [snap.netWorth, simMonthlySave, simReturnPct, simYears]);

  const handleSendChat = (promptOverride?: string) => {
    const text = (promptOverride !== undefined ? promptOverride : chatInput).trim();
    if (!text) return;
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const reply = answerFinancialQuery(text, snap);
    setChatHistory((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text, time: nowTime },
      { id: `a-${Date.now() + 1}`, sender: 'ai', text: reply, time: nowTime },
    ]);
    if (promptOverride === undefined) setChatInput('');
  };

  // SVG chart coords
  const chartW = 560;
  const chartH = 190;
  const padL = 16;
  const padR = 72;
  const padT = 18;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxVal = Math.max(100000, ...projection.map((p) => p.projectedNetWorth)) * 1.08;
  const minVal = Math.min(0, ...projection.map((p) => p.projectedNetWorth));
  const rangeVal = Math.max(1, maxVal - minVal);
  const getX = (idx: number) =>
    padL + (idx / Math.max(1, projection.length - 1)) * plotW;
  const getY = (v: number) =>
    padT + plotH - ((v - minVal) / rangeVal) * plotH;

  const linePts = projection.map((p, i) => `${getX(i)},${getY(p.projectedNetWorth)}`).join(' ');
  const areaPts = `${padL},${padT + plotH} ${linePts} ${getX(projection.length - 1)},${padT + plotH}`;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isMobile && { padding: 12, paddingBottom: 110 }]}
    >
      {/* 1. Flagship Super-Intelligence Score Hero Card */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 22}>
        <View style={styles.heroHeader}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <View style={styles.aiTagRow}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
              <Text style={styles.aiTagText}>MONEY-HONEY SUPER INTELLIGENCE AI</Text>
            </View>
            <Text style={[styles.heroTitle, isMobile && { fontSize: 21 }]}>
              Executive Wealth Health & Financial Brain
            </Text>
            <Text style={styles.heroSub}>{snap.verdictSummary}</Text>
          </View>

          <View style={styles.scoreBadgeBox}>
            <Text style={styles.scoreBigNum}>{snap.overallScore}</Text>
            <Text style={styles.scoreOutOf}>/ 100</Text>
            <View style={styles.gradePill}>
              <Text style={styles.gradePillText}>{snap.grade}</Text>
            </View>
          </View>
        </View>

        {/* 4 Executive Super-KPIs */}
        <View style={styles.kpiGrid}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>CONSOLIDATED NET WORTH</Text>
            <Text style={styles.kpiValue}>৳ {(snap.netWorth / 100000).toFixed(2)} L</Text>
            <Text style={styles.kpiSub}>৳ {snap.netWorth.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>MONTHLY PASSIVE INCOME</Text>
            <Text style={[styles.kpiValue, { color: '#16A34A' }]}>
              +৳ {snap.monthlyPassiveIncome.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.kpiSub}>{snap.financialFreedomPct}% expense coverage</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>EMERGENCY RUNWAY</Text>
            <Text style={styles.kpiValue}>{snap.emergencyRunwayMonths} Mo.</Text>
            <Text style={styles.kpiSub}>Cash & Banks liquid safety</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLabel}>BLENDED PORTFOLIO YIELD</Text>
            <Text style={[styles.kpiValue, { color: '#0284C7' }]}>{snap.blendedYieldPct}% / yr</Text>
            <Text style={styles.kpiSub}>Weighted expected return</Text>
          </View>
        </View>
      </GlassCard>

      {/* 2. 6-Pillar Diagnostic Scorecard */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <Text style={styles.sectionTitle}>🎯 6-PILLAR SUPER-INTELLIGENCE DIAGNOSTICS</Text>
        <Text style={styles.sectionSub}>
          Real-time scoring across every dimension of your personal financial system
        </Text>

        <View style={styles.pillarsGrid}>
          {snap.pillars.map((p) => (
            <View key={p.id} style={styles.pillarCard}>
              <View style={styles.pillarTop}>
                <Text style={styles.pillarLabel}>{p.label}</Text>
                <View style={[styles.statusChip, { backgroundColor: `${p.color}18` }]}>
                  <Text style={[styles.statusChipText, { color: p.color }]}>{p.status}</Text>
                </View>
              </View>

              <View style={styles.pillarMetricRow}>
                <Text style={styles.pillarMetric}>{p.metricDisplay}</Text>
                <Text style={[styles.pillarScoreNum, { color: p.color }]}>{p.score}/100</Text>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.max(4, p.score)}%`, backgroundColor: p.color },
                  ]}
                />
              </View>

              <Text style={styles.pillarDesc}>{p.plainExplanation}</Text>
            </View>
          ))}
        </View>
      </GlassCard>

      {/* 3. Smart AI Actionable Recommendations */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <Text style={styles.sectionTitle}>⚡ AI STRATEGIC RECOMMENDATIONS (ACTIONABLE)</Text>
        <Text style={styles.sectionSub}>
          Personalized opportunities calculated from your live balances, budgets, and Bangladesh market rates
        </Text>

        <View style={{ gap: 10, marginTop: 12 }}>
          {snap.recommendations.map((rec) => {
            const badgeColor =
              rec.priority === 'HIGH'
                ? '#DC2626'
                : rec.priority === 'MEDIUM'
                ? '#D97706'
                : '#16A34A';
            return (
              <View key={rec.id} style={styles.recCard}>
                <View style={styles.recTopRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1 }}>
                    <View style={[styles.priorityBadge, { backgroundColor: `${badgeColor}18` }]}>
                      <Text style={[styles.priorityText, { color: badgeColor }]}>{rec.priority}</Text>
                    </View>
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{rec.category}</Text>
                    </View>
                    <Text style={styles.recImpact}>{rec.impactLabel}</Text>
                  </View>
                </View>

                <Text style={styles.recTitle}>{rec.title}</Text>
                <Text style={styles.recDetail}>{rec.detail}</Text>

                <TouchableOpacity
                  style={styles.recActionBtn}
                  onPress={() => onNavigateTab(rec.actionTab as SidebarTabType)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.recActionBtnText}>{rec.actionLabel}</Text>
                  <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </GlassCard>

      {/* 4. Interactive AI Financial Copilot Chat */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Ionicons name="chatbubbles-outline" size={20} color="#0F172A" />
          <Text style={styles.sectionTitle}>🤖 ASK YOUR AI WEALTH COPILOT</Text>
        </View>
        <Text style={styles.sectionSub}>
          Ask anything — your Copilot analyzes your live banks, Sanchaypatra, FDR, DPS, DSE stocks, budgets & Zakat instantly
        </Text>

        {/* Quick Prompt Chips */}
        <View style={styles.promptChipsWrap}>
          {QUICK_PROMPTS.map((q) => (
            <TouchableOpacity
              key={q}
              style={styles.promptChip}
              onPress={() => handleSendChat(q)}
              activeOpacity={0.8}
            >
              <Text style={styles.promptChipText}>{q}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Chat Messages */}
        <View style={styles.chatContainer}>
          {chatHistory.slice(-6).map((msg) => (
            <View
              key={msg.id}
              style={[
                styles.chatBubble,
                msg.sender === 'user' ? styles.chatBubbleUser : styles.chatBubbleAi,
              ]}
            >
              <Text
                style={[
                  styles.chatBubbleSender,
                  msg.sender === 'user' && { color: '#CBD5E1' },
                ]}
              >
                {msg.sender === 'user' ? 'You' : '🧠 Super-Intelligence AI'} • {msg.time}
              </Text>
              <Text
                style={[
                  styles.chatBubbleText,
                  msg.sender === 'user' && { color: '#FFFFFF' },
                ]}
              >
                {msg.text}
              </Text>
            </View>
          ))}
        </View>

        {/* Input Bar */}
        <View style={styles.chatInputRow}>
          <TextInput
            style={styles.chatInput}
            placeholder="Ask e.g. How should I invest 15 lakh? or When is my next profit?"
            placeholderTextColor="#94A3B8"
            value={chatInput}
            onChangeText={setChatInput}
            onSubmitEditing={() => handleSendChat()}
          />
          <TouchableOpacity
            style={styles.chatSendBtn}
            onPress={() => handleSendChat()}
            activeOpacity={0.85}
          >
            <Ionicons name="send" size={18} color="#FFFFFF" />
            <Text style={styles.chatSendText}>Ask AI</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>

      {/* 5. 5-Year & 10-Year Compound Wealth Forecast Simulator */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 20}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Text style={styles.sectionTitle}>🚀 AI COMPOUND WEALTH FORECAST SIMULATOR</Text>
            <Text style={styles.sectionSub}>
              Simulate how your Net Worth & Passive Monthly Income grow over 5 or 10 years
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([5, 10] as const).map((y) => (
              <TouchableOpacity
                key={y}
                style={[styles.yearBtn, simYears === y && styles.yearBtnActive]}
                onPress={() => setSimYears(y)}
              >
                <Text style={[styles.yearBtnText, simYears === y && styles.yearBtnTextActive]}>
                  {y} Years
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={[styles.simInputsRow, isMobile && { flexDirection: 'column' }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>MONTHLY NEW SAVINGS (৳ BDT)</Text>
            <TextInput
              style={styles.simInput}
              keyboardType="numeric"
              value={simMonthlySave}
              onChangeText={setSimMonthlySave}
              placeholder="e.g. 50000"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.inputLabel}>EXPECTED ANNUAL RETURN (%)</Text>
            <TextInput
              style={styles.simInput}
              keyboardType="numeric"
              value={simReturnPct}
              onChangeText={setSimReturnPct}
              placeholder="e.g. 11"
              placeholderTextColor="#94A3B8"
            />
          </View>
        </View>

        {/* Visual Projection Chart */}
        <View style={{ marginTop: 14, width: '100%', overflow: 'hidden' }}>
          <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
            <Polygon points={areaPts} fill="rgba(15, 23, 42, 0.08)" />
            {[0.25, 0.5, 0.75].map((ratio) => {
              const y = padT + plotH * ratio;
              const val = maxVal - ratio * rangeVal;
              return (
                <G key={ratio}>
                  <Line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <SvgText x={chartW - padR + 6} y={y + 4} fontSize="10" fill="#64748B">
                    ৳{(val / 100000).toFixed(0)}L
                  </SvgText>
                </G>
              );
            })}
            <Polyline points={linePts} fill="none" stroke="#0F172A" strokeWidth="3" />
            {projection.map((pt, idx) => (
              <G key={pt.year}>
                <Circle cx={getX(idx)} cy={getY(pt.projectedNetWorth)} r={4.5} fill="#16A34A" />
                {(idx === 0 || idx === projection.length - 1 || idx % 2 === 0) && (
                  <SvgText
                    x={getX(idx)}
                    y={chartH - 6}
                    fontSize="10"
                    fill="#475569"
                    textAnchor="middle"
                  >
                    {pt.year}
                  </SvgText>
                )}
              </G>
            ))}
          </Svg>
        </View>

        {/* Final Projected Outcome Banner */}
        {projection.length > 0 && (() => {
          const finalPt = projection[projection.length - 1];
          return (
            <View style={styles.simResultBanner}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.simResultLabel}>PROJECTED NET WORTH IN {finalPt.year}</Text>
                <Text style={styles.simResultVal}>
                  ৳ {(finalPt.projectedNetWorth / 100000).toFixed(2)} Lakhs
                </Text>
                <Text style={styles.simResultSub}>
                  (৳ {(finalPt.projectedNetWorth / 10000000).toFixed(2)} Crore)
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.simResultLabel}>EST. MONTHLY PASSIVE INCOME</Text>
                <Text style={[styles.simResultVal, { color: '#16A34A' }]}>
                  +৳ {finalPt.projectedMonthlyPassive.toLocaleString('en-IN')}/mo
                </Text>
                <Text style={styles.simResultSub}>From compounded portfolio yield</Text>
              </View>
            </View>
          );
        })()}
      </GlassCard>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: 110,
    maxWidth: 1240,
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.md,
  },
  heroHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  aiTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    marginBottom: 8,
  },
  aiTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 20,
    marginTop: 6,
  },
  scoreBadgeBox: {
    backgroundColor: '#0F172A',
    borderRadius: Radius.lg,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    minWidth: 136,
  },
  scoreBigNum: {
    fontSize: 38,
    fontWeight: '900',
    color: '#FFFFFF',
    lineHeight: 42,
  },
  scoreOutOf: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  gradePill: {
    marginTop: 6,
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  gradePillText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  kpiBox: {
    flex: 1,
    minWidth: 150,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  sectionSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 19,
  },
  pillarsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
  },
  pillarCard: {
    flex: 1,
    minWidth: 240,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 14,
  },
  pillarTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pillarLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  pillarMetricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 8,
    marginBottom: 6,
  },
  pillarMetric: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  pillarScoreNum: {
    fontSize: 13,
    fontWeight: '800',
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#E2E8F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  pillarDesc: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 8,
    lineHeight: 17,
  },
  recCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 14,
    gap: 6,
  },
  recTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  priorityText: {
    fontSize: 11,
    fontWeight: '900',
  },
  catBadge: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  catBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  recImpact: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#16A34A',
  },
  recTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  recDetail: {
    fontSize: 13.5,
    color: '#475569',
    lineHeight: 20,
  },
  recActionBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
    marginTop: 4,
  },
  recActionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  promptChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  promptChip: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  promptChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  chatContainer: {
    gap: 10,
    marginBottom: 12,
  },
  chatBubble: {
    borderRadius: Radius.md,
    padding: 13,
    maxWidth: '94%',
  },
  chatBubbleAi: {
    alignSelf: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chatBubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: '#0F172A',
  },
  chatBubbleSender: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 4,
  },
  chatBubbleText: {
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 21,
  },
  chatInputRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  chatInput: {
    flex: 1,
    minWidth: 200,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15.5,
    color: '#0F172A',
    minHeight: 48,
  },
  chatSendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: Radius.md,
    minHeight: 48,
  },
  chatSendText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  yearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  yearBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  yearBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  yearBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  simInputsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
  },
  simInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    minHeight: 48,
  },
  simResultBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: 14,
    marginTop: 12,
  },
  simResultLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  simResultVal: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 3,
  },
  simResultSub: {
    fontSize: 12.5,
    color: '#334155',
    marginTop: 2,
  },
});
