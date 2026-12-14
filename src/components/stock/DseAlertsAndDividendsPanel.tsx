import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { LiveStockSummary } from '../../services/liveStockFeedService';
import { StockHolding } from '../../finance/stocks';
import { FirebaseCloudSync } from '../../services/firebaseRest';
import { useAuth } from '../../auth/AuthContext';
import { showToast } from '../shared/GlobalDialogHost';

export interface DsePriceAlertItem {
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW';
  targetPrice: number;
  createdAt: string;
  note?: string;
}

const ALERTS_STORAGE_KEY = 'mh_dse_price_alerts';

function loadAlerts(): DsePriceAlertItem[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(ALERTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {}
  return [];
}

interface DseAlertsAndDividendsPanelProps {
  liveFeedStocks: LiveStockSummary[];
  holdings: StockHolding[];
}

export const DseAlertsAndDividendsPanel: React.FC<DseAlertsAndDividendsPanelProps> = ({
  liveFeedStocks,
  holdings,
}) => {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState<DsePriceAlertItem[]>(() => loadAlerts());
  const [symbolInput, setSymbolInput] = useState('SQURPHARMA');
  const [condition, setCondition] = useState<'ABOVE' | 'BELOW'>('BELOW');
  const [targetPriceInput, setTargetPriceInput] = useState('');

  const liveMap = useMemo(
    () => new Map(liveFeedStocks.map((s) => [s.symbol.toUpperCase(), s])),
    [liveFeedStocks]
  );

  const persistAlerts = (next: DsePriceAlertItem[]) => {
    setAlerts(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
      }
      if (user?.id) {
        FirebaseCloudSync.pushCategory('dse_price_alerts', next, user.id);
      }
    } catch (e) {}
  };

  const handleAddAlert = () => {
    const sym = symbolInput.trim().toUpperCase();
    const target = parseFloat(targetPriceInput.replace(/,/g, '')) || 0;
    if (!sym || target <= 0) {
      showToast('Enter a valid DSE symbol and target price.', 'error');
      return;
    }
    const newAlert: DsePriceAlertItem = {
      id: `ALT-${Date.now()}`,
      symbol: sym,
      condition,
      targetPrice: target,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    persistAlerts([newAlert, ...alerts]);
    setTargetPriceInput('');
    showToast(`Price Alert set: ${sym} ${condition} ৳${target}`);
  };

  // Portfolio Dividend Calendar & Portfolio vs DSEX Benchmark
  const dividendRows = useMemo(() => {
    return holdings.map((h) => {
      const live = liveMap.get(h.symbol.toUpperCase());
      const ltp = live?.ltp || h.currentPrice;
      const divYield = live?.dividendYieldPercent || 4.0;
      const estimatedAnnualDividend = Math.round(h.quantity * ltp * (divYield / 100));
      const typicalRecordMonth =
        h.symbol.includes('PHARM') || h.symbol === 'RENATA' || h.symbol === 'MARICO'
          ? 'Oct – Nov (Annual FY June)'
          : 'Mar – May (Annual FY Dec)';
      return {
        symbol: h.symbol,
        shares: h.quantity,
        ltp,
        divYield,
        estimatedAnnualDividend,
        typicalRecordMonth,
      };
    });
  }, [holdings, liveMap]);

  const totalAnnualDividends = dividendRows.reduce((s, r) => s + r.estimatedAnnualDividend, 0);
  const totalCost = holdings.reduce((s, h) => s + h.quantity * h.buyPrice, 0);
  const totalVal = holdings.reduce((s, h) => s + h.quantity * (liveMap.get(h.symbol.toUpperCase())?.ltp || h.currentPrice), 0);
  const portfolioReturnPct = totalCost > 0 ? Math.round(((totalVal - totalCost) / totalCost) * 1000) / 10 : 0;

  return (
    <View style={{ gap: Spacing.md }}>
      {/* 1. DSE Target Price Alerts */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.title}>🔔 DSE Target Price Alerts</Text>
        <Text style={styles.sub}>
          Set buy-dip or profit-booking price targets. Alerts automatically check against live synced DSE quotes.
        </Text>

        <View style={styles.formRow}>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 130 }]}
            placeholder="Symbol (e.g. GP)"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            value={symbolInput}
            onChangeText={setSymbolInput}
          />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(['BELOW', 'ABOVE'] as const).map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.condChip, condition === c && styles.condChipActive]}
                onPress={() => setCondition(c)}
              >
                <Text style={[styles.condChipText, condition === c && styles.condChipTextActive]}>
                  {c === 'BELOW' ? '≤ Buy Dip' : '≥ Target'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 120 }]}
            placeholder="Target ৳"
            placeholderTextColor="#94A3B8"
            keyboardType="numeric"
            value={targetPriceInput}
            onChangeText={setTargetPriceInput}
          />
          <TouchableOpacity style={styles.addBtn} onPress={handleAddAlert}>
            <Ionicons name="notifications-outline" size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Set Alert</Text>
          </TouchableOpacity>
        </View>

        {alerts.length === 0 ? (
          <Text style={styles.emptyText}>No active DSE price alerts yet.</Text>
        ) : (
          <View style={{ gap: 8, marginTop: 12 }}>
            {alerts.map((al) => {
              const liveLtp = liveMap.get(al.symbol)?.ltp || 0;
              const triggered =
                liveLtp > 0 &&
                ((al.condition === 'ABOVE' && liveLtp >= al.targetPrice) ||
                  (al.condition === 'BELOW' && liveLtp <= al.targetPrice));
              return (
                <View
                  key={al.id}
                  style={[
                    styles.alertRow,
                    triggered && { backgroundColor: '#F0FDF4', borderColor: '#16A34A' },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {al.symbol} {al.condition === 'ABOVE' ? '≥' : '≤'} ৳{al.targetPrice}
                    </Text>
                    <Text style={styles.rowSub}>
                      Current LTP: {liveLtp > 0 ? `৳${liveLtp}` : 'Sync DSE'} • Set {al.createdAt}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, triggered ? styles.badgeTriggered : styles.badgeWatch]}>
                    <Text style={[styles.statusText, { color: triggered ? '#15803D' : '#475569' }]}>
                      {triggered ? '🔔 TRIGGERED' : 'WATCHING'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => persistAlerts(alerts.filter((x) => x.id !== al.id))}
                    style={{ padding: 6 }}
                  >
                    <Ionicons name="trash-outline" size={16} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </GlassCard>

      {/* 2. Dividend & Record-Date Calendar + DSEX Comparison */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.title}>📅 Dividend & Record-Date Calendar + Portfolio Summary</Text>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLbl}>PORTFOLIO TOTAL RETURN</Text>
            <Text style={[styles.kpiVal, { color: portfolioReturnPct >= 0 ? '#16A34A' : '#DC2626' }]}>
              {portfolioReturnPct >= 0 ? '+' : ''}{portfolioReturnPct}%
            </Text>
            <Text style={styles.rowSub}>Val: ৳{Math.round(totalVal).toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.kpiBox}>
            <Text style={styles.kpiLbl}>EST. ANNUAL CASH DIVIDENDS</Text>
            <Text style={[styles.kpiVal, { color: '#16A34A' }]}>
              +৳{totalAnnualDividends.toLocaleString('en-IN')}/yr
            </Text>
            <Text style={styles.rowSub}>Across {dividendRows.length} held DSE stocks</Text>
          </View>
        </View>

        {dividendRows.length === 0 ? (
          <Text style={styles.emptyText}>
            Add your DSE stock holdings to see projected annual cash dividends and typical AGM / record-date windows.
          </Text>
        ) : (
          <View style={{ gap: 8, marginTop: 12 }}>
            {dividendRows.map((d) => (
              <View key={d.symbol} style={styles.alertRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {d.symbol} ({d.shares} shares @ ৳{d.ltp})
                  </Text>
                  <Text style={styles.rowSub}>
                    Est. Yield: {d.divYield}% • Typical Record Window: {d.typicalRecordMonth}
                  </Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '900', color: '#16A34A' }}>
                  +৳{d.estimatedAnnualDividend.toLocaleString('en-IN')}/yr
                </Text>
              </View>
            ))}
          </View>
        )}
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  sub: { fontSize: 13.5, color: '#64748B', marginTop: 3, lineHeight: 19 },
  formRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 16,
    color: '#0F172A',
  },
  condChip: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  condChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  condChipText: { fontSize: 13, fontWeight: '800', color: '#334155' },
  condChipTextActive: { color: '#FFFFFF' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  addBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  emptyText: { fontSize: 13.5, color: '#64748B', marginTop: 12, fontStyle: 'italic' },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  rowTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  rowSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full },
  badgeTriggered: { backgroundColor: '#DCFCE7' },
  badgeWatch: { backgroundColor: '#E2E8F0' },
  statusText: { fontSize: 12, fontWeight: '800' },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  kpiBox: {
    flex: 1,
    minWidth: 160,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLbl: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  kpiVal: { fontSize: 20, fontWeight: '900', marginTop: 4 },
});
