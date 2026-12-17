import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polyline, Circle, Line, Text as SvgText, G, Polygon } from 'react-native-svg';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  computeSuperIntelligenceSnapshot,
  simulateWealthTrajectory,
} from '../../finance/wealthSuperIntelligence';
import {
  askMoneyHoneyAiCopilot,
  commitDraftTransactionAction,
  parseBangladeshSmsOrStatement,
  bulkImportDraftTransactions,
  generateWeeklyFinancialDigest,
  getAiAssistantConfig,
  saveAiAssistantConfig,
  AiAssistantConfig,
  DraftTransactionAction,
} from '../../services/aiAssistantService';
import { subscribeToBalanceUpdates } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { SidebarTabType } from '../navigation/AppSidebar';
import { showToast } from '../shared/GlobalDialogHost';
import { MonetaryIntelligencePanel } from '../intelligence/MonetaryIntelligencePanel';
import { InvestmentProposalCard } from '../investments/InvestmentProposalCard';

interface SuperIntelligenceScreenProps {
  onNavigateTab: (tab: SidebarTabType) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  time: string;
  providerLabel?: string;
  citations?: string[];
  draftAction?: DraftTransactionAction;
}

const QUICK_PROMPTS = [
  'How can I become a businessman & earn passive income from my cash?',
  'Give me a Financial Investment Proposal from my Cash in Hand & Banks',
  'Analyze my expense & income trends and how to save more',
  'Paid 3,500 electricity bill from bKash yesterday',
  'আজকে ২৫০০ টাকা বাজার খরচ নগদ থেকে',
  'What is my passive income & next profit date?',
];

const SAMPLE_BD_SMS = `Payment Tk 3,450.00 to DESCO Prepaid is successful via bKash. Balance Tk 18,200.00.
Your A/C ***4521 has been debited by BDT 6,850.00 at Shwapno Super Shop on 2026-12-12.
Your A/C ***4521 credited with BDT 100,000.00 (Monthly Salary) on 2026-12-07.`;

export const SuperIntelligenceScreen: React.FC<SuperIntelligenceScreenProps> = ({
  onNavigateTab,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;

  const [subTab, setSubTab] = useState<
    'masterplan' | 'proposal' | 'copilot' | 'importer' | 'digest' | 'simulator'
  >('masterplan');
  const [refreshTick, setRefreshTick] = useState(0);

  // Simulator State
  const [simMonthlySave, setSimMonthlySave] = useState('50000');
  const [simReturnPct, setSimReturnPct] = useState('11');
  const [simYears, setSimYears] = useState<5 | 10>(5);

  // AI Copilot State
  const [aiConfig, setAiConfig] = useState<AiAssistantConfig>(() => getAiAssistantConfig());
  const [showAiConfigPanel, setShowAiConfigPanel] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);

  // SMS & Statement Importer State
  const [rawSmsText, setRawSmsText] = useState('');
  const [parsedDrafts, setParsedDrafts] = useState<DraftTransactionAction[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<Record<string, boolean>>({});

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

  const snapshot = useMemo(() => {
    const _ = refreshTick;
    return computeSuperIntelligenceSnapshot();
  }, [refreshTick]);

  const weeklyDigest = useMemo(() => {
    const _ = refreshTick;
    return generateWeeklyFinancialDigest();
  }, [refreshTick]);

  const trajectory = useMemo(() => {
    const monthly = parseFloat(simMonthlySave.replace(/,/g, '')) || 0;
    const rate = Math.max(0, Math.min(30, parseFloat(simReturnPct) || 10));
    return simulateWealthTrajectory(
      Math.max(0, snapshot.netWorth),
      monthly,
      rate,
      simYears
    );
  }, [snapshot.netWorth, simMonthlySave, simReturnPct, simYears]);

  const handleSendChat = async (promptText?: string) => {
    const q = (promptText !== undefined ? promptText : chatInput).trim();
    if (!q || isThinking) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: q,
      time: nowTime,
    };
    setChatHistory((prev) => [...prev, userMsg]);
    if (promptText === undefined) setChatInput('');

    setIsThinking(true);
    try {
      const reply = await askMoneyHoneyAiCopilot(q);
      const aiMsg: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'ai',
        text: reply.text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        providerLabel: reply.providerLabel,
        citations: reply.citations,
        draftAction: reply.draftAction,
      };
      setChatHistory((prev) => [...prev, aiMsg]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleConfirmChatDraft = (msgId: string, draft: DraftTransactionAction) => {
    const res = commitDraftTransactionAction(draft);
    if (res.success) {
      showToast(res.message);
      setChatHistory((prev) =>
        prev.map((m) =>
          m.id === msgId && m.draftAction
            ? { ...m, draftAction: { ...m.draftAction, saved: true } }
            : m
        )
      );
      setRefreshTick((k) => k + 1);
    }
  };

  const handleParseSms = () => {
    const parsed = parseBangladeshSmsOrStatement(rawSmsText);
    setParsedDrafts(parsed);
    const sel: Record<string, boolean> = {};
    parsed.forEach((p) => {
      sel[p.id] = true;
    });
    setSelectedDraftIds(sel);
    if (parsed.length === 0) {
      showToast('No recognizable Taka amounts found. Paste bank SMS or CSV rows.', 'info');
    } else {
      showToast(`Parsed ${parsed.length} transaction(s) ready for review!`);
    }
  };

  const handleBulkImport = () => {
    const chosen = parsedDrafts.filter((d) => selectedDraftIds[d.id]);
    if (chosen.length === 0) {
      showToast('Select at least one row to import.', 'error');
      return;
    }
    const res = bulkImportDraftTransactions(chosen);
    showToast(`Imported ${res.importedCount} entries (৳${res.totalAmount.toLocaleString('en-IN')}) — Undo available!`);
    setParsedDrafts([]);
    setRawSmsText('');
    setRefreshTick((k) => k + 1);
  };

  const handleSaveAiSettings = () => {
    const saved = saveAiAssistantConfig(aiConfig);
    setAiConfig(saved);
    setShowAiConfigPanel(false);
    showToast('AI Assistant & Privacy settings saved!');
  };

  // Trajectory SVG math
  const chartW = 560;
  const chartH = 190;
  const padL = 12;
  const padR = 72;
  const padT = 18;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxVal = Math.max(1, ...trajectory.map((t) => t.projectedNetWorth));
  const minVal = Math.min(0, ...trajectory.map((t) => t.projectedNetWorth));
  const rangeVal = maxVal - minVal || 1;
  const getX = (idx: number) =>
    padL + (idx / Math.max(1, trajectory.length - 1)) * plotW;
  const getY = (val: number) =>
    padT + plotH - ((val - minVal) / rangeVal) * plotH;
  const linePts = trajectory.map((t, i) => `${getX(i)},${getY(t.projectedNetWorth)}`).join(' ');
  const areaPts = `${padL},${padT + plotH} ${linePts} ${getX(trajectory.length - 1)},${padT + plotH}`;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isMobile && { padding: 12, paddingBottom: 100 }]}
    >
      {/* 0. Executive Hero Header */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1, minWidth: 210 }}>
            <View style={styles.aiTag}>
              <Ionicons name="sparkles" size={14} color="#38BDF8" />
              <Text style={styles.aiTagText}>MONEY-HONEY SUPER-INTELLIGENCE AI</Text>
            </View>
            <Text style={styles.heroTitle}>Executive Wealth Brain & Bangla/English Copilot</Text>
            <Text style={styles.heroSub}>
              Live grounded in your accounts, Sanchaypatra, FDR, DPS, DSE stocks & monthly budgets.
              {aiConfig.enabledCloudAi
                ? ` • Cloud AI Active (${aiConfig.provider})`
                : ' • 100% Private Local Brain'}
            </Text>
          </View>

          <View style={styles.scoreBadgeBox}>
            <Text style={styles.scoreBig}>{snapshot.overallScore}</Text>
            <Text style={styles.scoreOutOf}>/ 100</Text>
            <Text style={styles.scoreGrade}>{snapshot.grade}</Text>
          </View>
        </View>

        {/* Sub-Navigation Pills */}
        <View style={styles.subTabBar}>
          {[
            { id: 'masterplan', label: '💼 Passive & Businessman AI' },
            { id: 'proposal', label: '💡 Investment Proposal' },
            { id: 'copilot', label: '🤖 AI Copilot (BN/EN)' },
            { id: 'importer', label: '📩 SMS & CSV Importer' },
            { id: 'digest', label: '🧠 Score & Weekly Digest' },
            { id: 'simulator', label: '📈 5Y/10Y Simulator' },
          ].map((t) => {
            const active = subTab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[styles.subTabBtn, active && styles.subTabBtnActive]}
                onPress={() => setSubTab(t.id as any)}
                activeOpacity={0.85}
              >
                <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* ==================== TAB 0A: MONETARY INTELLIGENCE, TRENDS & BUSINESSMAN MASTERPLAN ==================== */}
      {subTab === 'masterplan' && (
        <MonetaryIntelligencePanel
          mode="full"
          onNavigateInvestments={() => setSubTab('proposal')}
          onNavigateProjects={() => onNavigateTab('projects')}
        />
      )}

      {/* ==================== TAB 0B: LIVE FINANCIAL INVESTMENT PROPOSAL ==================== */}
      {subTab === 'proposal' && <InvestmentProposalCard />}

      {/* ==================== TAB 1: BANGLA + ENGLISH AI COPILOT ==================== */}
      {subTab === 'copilot' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={styles.sectionTitle}>Ask Anything or Draft Transactions (Bangla / English)</Text>
              <Text style={styles.sectionSub}>
                Say e.g. "Paid 3500 electricity from bKash yesterday" or "আজকে ২৫০০ টাকা বাজার খরচ নগদ থেকে" — AI drafts it for your 1-tap confirmation.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.configToggleBtn}
              onPress={() => setShowAiConfigPanel(!showAiConfigPanel)}
              activeOpacity={0.85}
            >
              <Ionicons name="options-outline" size={16} color="#0F172A" />
              <Text style={styles.configToggleBtnText}>
                {showAiConfigPanel ? 'Hide AI Settings' : 'Cloud AI & Privacy'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Collapsible Cloud AI & Privacy Settings Panel */}
          {showAiConfigPanel && (
            <View style={styles.configPanel}>
              <Text style={styles.configPanelTitle}>AI ENGINE & PRIVACY CONTROLS</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { id: 'local_brain', label: '🔒 Local Private Brain (Free)' },
                    { id: 'cloudflare_worker', label: '☁️ Private Cloudflare Worker (Recommended)' },
                    { id: 'gemini_direct', label: '✨ Google Gemini API' },
                    { id: 'openai_direct', label: '⚡ OpenAI API' },
                  ] as const
                ).map((opt) => {
                  const active = aiConfig.provider === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.cfgChip, active && styles.cfgChipActive]}
                      onPress={() =>
                        setAiConfig((prev) => ({
                          ...prev,
                          provider: opt.id,
                          enabledCloudAi: opt.id !== 'local_brain',
                        }))
                      }
                    >
                      <Text style={[styles.cfgChipText, active && styles.cfgChipTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {aiConfig.provider === 'cloudflare_worker' && (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.inputLbl}>YOUR CLOUDFLARE WORKER URL (ALSO POWERS CLEAN LIVE DSE FEED)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="https://money-honey-proxy.yourname.workers.dev"
                    placeholderTextColor="#94A3B8"
                    value={aiConfig.workerUrl}
                    onChangeText={(v) => setAiConfig((p) => ({ ...p, workerUrl: v }))}
                  />
                  <Text style={styles.helperHint}>
                    Deploy the included cloudflare-worker/worker.js file free on Cloudflare so your Gemini API key never touches the browser.
                  </Text>
                </View>
              )}

              {(aiConfig.provider === 'gemini_direct' || aiConfig.provider === 'openai_direct') && (
                <View style={{ marginTop: 10, gap: 8 }}>
                  <View>
                    <Text style={styles.inputLbl}>
                      {aiConfig.provider === 'gemini_direct' ? 'GOOGLE GEMINI API KEY' : 'OPENAI API KEY'}
                    </Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Stored locally on this device only..."
                      placeholderTextColor="#94A3B8"
                      secureTextEntry
                      value={aiConfig.apiKey}
                      onChangeText={(v) => setAiConfig((p) => ({ ...p, apiKey: v }))}
                    />
                  </View>
                  <View>
                    <Text style={styles.inputLbl}>MODEL NAME</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder={aiConfig.provider === 'gemini_direct' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
                      placeholderTextColor="#94A3B8"
                      value={aiConfig.modelName}
                      onChangeText={(v) => setAiConfig((p) => ({ ...p, modelName: v }))}
                    />
                  </View>
                </View>
              )}

              <Text style={[styles.inputLbl, { marginTop: 12 }]}>PRIVACY LEVEL WHEN CALLING CLOUD AI</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[styles.cfgChip, aiConfig.privacyMode === 'summaries_only' && styles.cfgChipActive]}
                  onPress={() => setAiConfig((p) => ({ ...p, privacyMode: 'summaries_only' }))}
                >
                  <Text
                    style={[
                      styles.cfgChipText,
                      aiConfig.privacyMode === 'summaries_only' && styles.cfgChipTextActive,
                    ]}
                  >
                    🛡️ Summaries Only (No Individual Transactions)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.cfgChip, aiConfig.privacyMode === 'full_context' && styles.cfgChipActive]}
                  onPress={() => setAiConfig((p) => ({ ...p, privacyMode: 'full_context' }))}
                >
                  <Text
                    style={[
                      styles.cfgChipText,
                      aiConfig.privacyMode === 'full_context' && styles.cfgChipTextActive,
                    ]}
                  >
                    📊 Include Recent Transactions (No Passwords)
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.saveCfgBtn} onPress={handleSaveAiSettings}>
                <Text style={styles.saveCfgBtnText}>Save AI & Privacy Settings</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Quick Prompt Chips */}
          <View style={[styles.chipWrap, { marginVertical: 10 }]}>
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
          {chatHistory.length === 0 ? (
            <View style={styles.emptyChatBox}>
              <Ionicons name="chatbubbles-outline" size={32} color="#64748B" />
              <Text style={styles.emptyChatTitle}>Ready to analyze your real Money-Honey portfolio</Text>
              <Text style={styles.emptyChatSub}>
                Ask about passive income, Zakat, Sanchaypatra limits, DSE stocks — or type a transaction in English or Bangla to draft it instantly.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10, marginVertical: 8 }}>
              {chatHistory.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.chatBubble,
                    m.sender === 'user' ? styles.chatBubbleUser : styles.chatBubbleAi,
                  ]}
                >
                  {m.providerLabel && (
                    <Text style={styles.providerTag}>{m.providerLabel}</Text>
                  )}
                  <Text
                    style={[
                      styles.chatText,
                      m.sender === 'user' && { color: '#FFFFFF' },
                    ]}
                  >
                    {m.text}
                  </Text>

                  {/* Interactive Draft-and-Confirm Transaction Card */}
                  {m.draftAction && (
                    <View style={styles.draftCard}>
                      <View style={styles.draftRow}>
                        <Text style={styles.draftTitle}>
                          {m.draftAction.kind === 'income' ? '💰 Income Draft' : '🧾 Expense Draft'}: {m.draftAction.title}
                        </Text>
                        <Text
                          style={[
                            styles.draftAmount,
                            { color: m.draftAction.kind === 'income' ? '#16A34A' : '#DC2626' },
                          ]}
                        >
                          {m.draftAction.kind === 'income' ? '+' : '−'}৳
                          {m.draftAction.amount.toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <Text style={styles.draftMeta}>
                        {m.draftAction.category} • {m.draftAction.accountLabel} • {m.draftAction.date}
                      </Text>

                      {m.draftAction.saved ? (
                        <View style={styles.draftSavedBadge}>
                          <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                          <Text style={styles.draftSavedText}>Confirmed & Saved to Daily Cash Book</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.confirmDraftBtn}
                          onPress={() => handleConfirmChatDraft(m.id, m.draftAction!)}
                          activeOpacity={0.85}
                        >
                          <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                          <Text style={styles.confirmDraftBtnText}>Confirm & Save Entry</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {m.citations && m.citations.length > 0 && (
                    <View style={styles.citationRow}>
                      {m.citations.slice(0, 3).map((c) => (
                        <Text key={c} style={styles.citationPill}>
                          {c}
                        </Text>
                      ))}
                    </View>
                  )}
                  <Text style={[styles.chatTime, m.sender === 'user' && { color: '#CBD5E1' }]}>
                    {m.time}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Chat Composer */}
          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatTextInput}
              placeholder="Ask in English or Bangla, or type an expense to draft..."
              placeholderTextColor="#94A3B8"
              value={chatInput}
              onChangeText={setChatInput}
              onSubmitEditing={() => handleSendChat()}
            />
            <TouchableOpacity
              style={[styles.chatSendBtn, isThinking && { opacity: 0.6 }]}
              onPress={() => handleSendChat()}
              disabled={isThinking}
              activeOpacity={0.85}
            >
              {isThinking ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="send" size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </GlassCard>
      )}

      {/* ==================== TAB 2: SMS & BANK STATEMENT IMPORTER ==================== */}
      {subTab === 'importer' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={styles.sectionTitle}>📩 Bangladesh Bank / bKash / Nagad SMS & CSV Importer</Text>
              <Text style={styles.sectionSub}>
                Paste bank SMS alerts (Sonali, BRAC, City, EBL, DBBL, bKash, Nagad, Rocket) or CSV bank statement lines. Review every row before saving.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.configToggleBtn}
              onPress={() => setRawSmsText(SAMPLE_BD_SMS)}
            >
              <Text style={styles.configToggleBtnText}>Load Sample BD SMS</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.smsTextArea}
            multiline
            numberOfLines={5}
            placeholder={`Paste SMS alerts or CSV lines here...\nExample:\nPayment Tk 3,450 to DESCO via bKash\n2026-12-10, Shwapno Groceries, 4500, Debit`}
            placeholderTextColor="#94A3B8"
            value={rawSmsText}
            onChangeText={setRawSmsText}
          />

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
            <TouchableOpacity style={styles.primaryActionBtn} onPress={handleParseSms} activeOpacity={0.85}>
              <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryActionBtnText}>Analyze & Extract Transactions</Text>
            </TouchableOpacity>
            {parsedDrafts.length > 0 && (
              <TouchableOpacity
                style={[styles.primaryActionBtn, { backgroundColor: '#16A34A' }]}
                onPress={handleBulkImport}
                activeOpacity={0.85}
              >
                <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
                <Text style={styles.primaryActionBtnText}>
                  Import {parsedDrafts.filter((d) => selectedDraftIds[d.id]).length} Selected Rows
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {parsedDrafts.length > 0 && (
            <View style={{ gap: 8, marginTop: 14 }}>
              <Text style={styles.inputLbl}>REVIEW EXTRACTED ENTRIES (TAP TO TOGGLE)</Text>
              {parsedDrafts.map((d) => {
                const checked = !!selectedDraftIds[d.id];
                return (
                  <TouchableOpacity
                    key={d.id}
                    style={[styles.importRowCard, checked && styles.importRowCardSelected]}
                    onPress={() =>
                      setSelectedDraftIds((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                    }
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? '#0F172A' : '#94A3B8'}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.importRowTitle}>{d.title}</Text>
                      <Text style={styles.importRowMeta}>
                        {d.date} • {d.category} • {d.accountLabel}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.importRowAmt,
                        { color: d.kind === 'income' ? '#16A34A' : '#DC2626' },
                      ]}
                    >
                      {d.kind === 'income' ? '+' : '−'}৳{d.amount.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </GlassCard>
      )}

      {/* ==================== TAB 3: WEALTH SCORE & WEEKLY DIGEST ==================== */}
      {subTab === 'digest' && (
        <View style={{ gap: Spacing.md }}>
          {/* Weekly Financial Digest Card */}
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.sectionTitle}>🗓️ Proactive Weekly Financial Digest ({weeklyDigest.periodLabel})</Text>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiTile}>
                <Text style={styles.kpiLabel}>7-DAY SPENDING</Text>
                <Text style={[styles.kpiVal, { color: '#DC2626' }]}>
                  ৳{weeklyDigest.weekExpenses.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Top: {weeklyDigest.topExpenseCategory}</Text>
              </View>
              <View style={styles.kpiTile}>
                <Text style={styles.kpiLabel}>7-DAY INCOME</Text>
                <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                  +৳{weeklyDigest.weekIncomes.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>Budget Pace: {weeklyDigest.budgetPacePct}%</Text>
              </View>
              <View style={styles.kpiTile}>
                <Text style={styles.kpiLabel}>NEXT 30D PROFITS</Text>
                <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                  +৳{weeklyDigest.upcomingProfitsNext30d.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.kpiSub}>{weeklyDigest.upcomingProfitsCount} scheduled credits</Text>
              </View>
            </View>

            <View style={{ gap: 8, marginTop: 12 }}>
              {weeklyDigest.nudges.map((n, i) => (
                <View
                  key={i}
                  style={[
                    styles.nudgeBox,
                    n.tone === 'warning'
                      ? { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }
                      : n.tone === 'positive'
                      ? { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }
                      : { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
                  ]}
                >
                  <Text style={styles.nudgeTitle}>{n.title}</Text>
                  <Text style={styles.nudgeDetail}>{n.detail}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          {/* 6-Pillar Diagnostic Scorecard */}
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.sectionTitle}>6-Pillar Wealth Diagnostic Scorecard</Text>
            <View style={styles.pillarGrid}>
              {snapshot.pillars.map((p) => (
                <View key={p.id} style={styles.pillarCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={styles.pillarName}>{p.label}</Text>
                    <Text style={[styles.pillarScore, { color: p.color }]}>{p.score}/100</Text>
                  </View>
                  <View style={styles.pillarTrack}>
                    <View style={[styles.pillarFill, { width: `${p.score}%`, backgroundColor: p.color }]} />
                  </View>
                  <Text style={styles.pillarMetric}>{p.metricDisplay}</Text>
                  <Text style={styles.pillarSummary}>{p.plainExplanation}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          {/* Actionable Recommendations */}
          <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
            <Text style={styles.sectionTitle}>Actionable Next-Best Financial Moves</Text>
            <View style={{ gap: 10, marginTop: 8 }}>
              {snapshot.recommendations.map((rec) => (
                <View key={rec.id} style={styles.recCard}>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={styles.recTitle}>{rec.title}</Text>
                    <Text style={styles.recDetail}>{rec.detail}</Text>
                    <Text style={styles.recImpact}>{rec.impactLabel}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.recActionBtn}
                    onPress={() => onNavigateTab(rec.actionTab as SidebarTabType)}
                  >
                    <Text style={styles.recActionBtnText}>{rec.actionLabel}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </GlassCard>
        </View>
      )}

      {/* ==================== TAB 4: 5Y / 10Y TRAJECTORY SIMULATOR ==================== */}
      {subTab === 'simulator' && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
          <Text style={styles.sectionTitle}>📈 Compound Wealth Trajectory Simulator (5Y / 10Y)</Text>
          <View style={styles.simControls}>
            <View style={styles.simCol}>
              <Text style={styles.inputLbl}>MONTHLY SAVINGS (৳)</Text>
              <TextInput
                style={styles.textInput}
                keyboardType="numeric"
                value={simMonthlySave}
                onChangeText={setSimMonthlySave}
              />
            </View>
            <View style={styles.simCol}>
              <Text style={styles.inputLbl}>ANNUAL RETURN (%)</Text>
              <TextInput
                style={styles.textInput}
                keyboardType="numeric"
                value={simReturnPct}
                onChangeText={setSimReturnPct}
              />
            </View>
            <View style={styles.simCol}>
              <Text style={styles.inputLbl}>HORIZON</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {([5, 10] as const).map((yr) => (
                  <TouchableOpacity
                    key={yr}
                    style={[styles.cfgChip, simYears === yr && styles.cfgChipActive]}
                    onPress={() => setSimYears(yr)}
                  >
                    <Text style={[styles.cfgChipText, simYears === yr && styles.cfgChipTextActive]}>
                      {yr} Years
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          <View style={{ marginTop: 14, alignItems: 'center' }}>
            <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
              <Polygon points={areaPts} fill="rgba(22, 163, 74, 0.12)" />
              {[0.25, 0.5, 0.75].map((r) => {
                const y = padT + plotH * r;
                const val = maxVal - r * rangeVal;
                return (
                  <G key={r}>
                    <Line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                    <SvgText x={chartW - padR + 6} y={y + 4} fontSize="10" fill="#64748B">
                      ৳{(val / 100000).toFixed(0)}L
                    </SvgText>
                  </G>
                );
              })}
              <Polyline points={linePts} fill="none" stroke="#16A34A" strokeWidth="3" />
              {trajectory.map((pt, i) => (
                <G key={pt.year}>
                  <Circle cx={getX(i)} cy={getY(pt.projectedNetWorth)} r={4} fill="#0F172A" />
                  <SvgText x={getX(i)} y={chartH - 6} fontSize="10" fill="#475569" textAnchor="middle">
                    {pt.year}
                  </SvgText>
                </G>
              ))}
            </Svg>
          </View>

          {trajectory.length > 0 && (
            <View style={styles.kpiGrid}>
              <View style={styles.kpiTile}>
                <Text style={styles.kpiLabel}>PROJECTED NET WORTH ({trajectory[trajectory.length - 1].year})</Text>
                <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
                  ৳{(trajectory[trajectory.length - 1].projectedNetWorth / 10000000).toFixed(2)} Cr
                </Text>
                <Text style={styles.kpiSub}>
                  ৳{trajectory[trajectory.length - 1].projectedNetWorth.toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.kpiTile}>
                <Text style={styles.kpiLabel}>PROJECTED PASSIVE INCOME</Text>
                <Text style={styles.kpiVal}>
                  +৳{trajectory[trajectory.length - 1].projectedMonthlyPassive.toLocaleString('en-IN')}/mo
                </Text>
                <Text style={styles.kpiSub}>At {simReturnPct}% blended yield</Text>
              </View>
            </View>
          )}
        </GlassCard>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: {
    padding: Spacing.lg,
    paddingBottom: 110,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.md,
  },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: Radius.xl,
    padding: 20,
    gap: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
  },
  aiTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    marginBottom: 8,
  },
  aiTagText: { fontSize: 12, fontWeight: '800', color: '#38BDF8', letterSpacing: 0.4 },
  heroTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
  heroSub: { fontSize: 13.5, color: '#CBD5E1', marginTop: 4, lineHeight: 20 },
  scoreBadgeBox: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: Radius.lg,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    minWidth: 120,
  },
  scoreBig: { fontSize: 32, fontWeight: '900', color: '#38BDF8', fontVariant: ['tabular-nums'] },
  scoreOutOf: { fontSize: 12, fontWeight: '700', color: '#94A3B8' },
  scoreGrade: { fontSize: 12, fontWeight: '800', color: '#22C55E', marginTop: 3 },
  subTabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  subTabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  subTabBtnActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  subTabText: { fontSize: 13.5, fontWeight: '700', color: '#CBD5E1' },
  subTabTextActive: { color: '#0F172A', fontWeight: '900' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  sectionSub: { fontSize: 13.5, color: '#64748B', marginTop: 3, lineHeight: 19 },
  configToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  configToggleBtnText: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  configPanel: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 14,
    marginVertical: 10,
  },
  configPanelTitle: { fontSize: 12.5, fontWeight: '900', color: '#0F172A', marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cfgChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cfgChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  cfgChipText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  cfgChipTextActive: { color: '#FFFFFF' },
  inputLbl: { fontSize: 12, fontWeight: '800', color: '#475569', marginBottom: 5 },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    color: '#0F172A',
  },
  helperHint: { fontSize: 12, color: '#64748B', marginTop: 4 },
  saveCfgBtn: {
    marginTop: 14,
    backgroundColor: '#0F172A',
    paddingVertical: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  saveCfgBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  promptChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  promptChipText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  emptyChatBox: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginVertical: 8,
  },
  emptyChatTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 8, textAlign: 'center' },
  emptyChatSub: { fontSize: 13.5, color: '#64748B', marginTop: 4, textAlign: 'center', maxWidth: 460 },
  chatBubble: {
    borderRadius: Radius.lg,
    padding: 14,
    maxWidth: '94%',
  },
  chatBubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: '#0F172A',
  },
  chatBubbleAi: {
    alignSelf: 'flex-start',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  providerTag: { fontSize: 12, fontWeight: '800', color: '#2563EB', marginBottom: 4 },
  chatText: { fontSize: 14.5, color: '#0F172A', lineHeight: 21 },
  chatTime: { fontSize: 12, color: '#64748B', marginTop: 6, alignSelf: 'flex-end' },
  draftCard: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0F172A',
    borderRadius: Radius.md,
    padding: 12,
    gap: 6,
  },
  draftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  draftTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A', flex: 1 },
  draftAmount: { fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
  draftMeta: { fontSize: 13, color: '#64748B' },
  confirmDraftBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  confirmDraftBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  draftSavedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDF4',
    padding: 8,
    borderRadius: Radius.sm,
  },
  draftSavedText: { fontSize: 13, fontWeight: '800', color: '#15803D' },
  citationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  citationPill: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  chatInputRow: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' },
  chatTextInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.full,
    paddingHorizontal: 16,
    minHeight: 48,
    fontSize: 16,
    color: '#0F172A',
  },
  chatSendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smsTextArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 14,
    minHeight: 130,
    fontSize: 15,
    color: '#0F172A',
    textAlignVertical: 'top',
    marginTop: 10,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  primaryActionBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  importRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  importRowCardSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#0F172A',
  },
  importRowTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  importRowMeta: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  importRowAmt: { fontSize: 15.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  kpiTile: {
    flex: 1,
    minWidth: 160,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLabel: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  kpiVal: { fontSize: 20, fontWeight: '900', color: '#0F172A', marginTop: 4, fontVariant: ['tabular-nums'] },
  kpiSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  nudgeBox: { borderWidth: 1, borderRadius: Radius.md, padding: 12 },
  nudgeTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  nudgeDetail: { fontSize: 13.5, color: '#334155', marginTop: 3, lineHeight: 19 },
  pillarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  pillarCard: {
    flex: 1,
    minWidth: 230,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  pillarName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  pillarScore: { fontSize: 15, fontWeight: '900' },
  pillarTrack: { height: 7, backgroundColor: '#E2E8F0', borderRadius: 4, marginVertical: 8, overflow: 'hidden' },
  pillarFill: { height: '100%', borderRadius: 4 },
  pillarMetric: { fontSize: 13, fontWeight: '700', color: '#334155' },
  pillarSummary: { fontSize: 12.5, color: '#64748B', marginTop: 3 },
  recCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 14,
  },
  recTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  recDetail: { fontSize: 13.5, color: '#475569', marginTop: 3, lineHeight: 19 },
  recImpact: { fontSize: 13, fontWeight: '800', color: '#16A34A', marginTop: 4 },
  recActionBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  recActionBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  simControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  simCol: { flex: 1, minWidth: 170 },
});
