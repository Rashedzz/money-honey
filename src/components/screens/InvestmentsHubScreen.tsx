import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  PaperAssetsManager,
  SanchaypatraAsset,
  FDRAsset,
  DPSAsset,
  InvestmentDepositScheduleRow,
} from '../../services/paperAssetsManager';
import { TransactionManager, subscribeToBalanceUpdates } from '../../services/transactionManager';
import { StockHolding, calculatePortfolioSummary } from '../../finance/stocks';
import { AssetItem, evaluateAssets } from '../../finance/assetEvaluation';
import { EntryType } from '../modals/UniversalEntryModal';
import { SidebarTabType } from '../navigation/AppSidebar';
import { showAppAlert, showToast } from '../shared/GlobalDialogHost';
import { InvestmentTypeReportTable } from '../investments/InvestmentTypeReportTable';
import { InvestmentProposalCard } from '../investments/InvestmentProposalCard';

type ClusterFilter = 'ALL' | 'SANCHAYPATRA' | 'BANK_DEPOSITS' | 'STOCKS' | 'PHYSICAL' | 'PROJECTS';

interface InvestmentsHubScreenProps {
  stocks: StockHolding[];
  assets: AssetItem[];
  onOpenEntry: (type: EntryType) => void;
  onNavigateTab: (tab: SidebarTabType) => void;
}

export const InvestmentsHubScreen: React.FC<InvestmentsHubScreenProps> = ({
  stocks,
  assets,
  onOpenEntry,
  onNavigateTab,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;

  const [activeCluster, setActiveCluster] = useState<ClusterFilter>('ALL');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const bump = () => setRefreshTick((k) => k + 1);
    const u1 = PaperAssetsManager.subscribe(bump);
    const u2 = subscribeToBalanceUpdates(bump);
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

  const paperAssets = useMemo(() => {
    const _ = refreshTick;
    return PaperAssetsManager.getStoredPaperAssets();
  }, [refreshTick]);

  const scheduleRows = useMemo(() => {
    const _ = refreshTick;
    return PaperAssetsManager.getProfitDepositAndMaturitySchedule();
  }, [refreshTick]);

  const projectsData = useMemo(() => {
    const _ = refreshTick;
    let list: any[] = [];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('mh_user_projects');
        if (raw) list = JSON.parse(raw);
      }
    } catch (e) {}
    const incomes = TransactionManager.getStoredIncomes();
    const expenses = TransactionManager.getStoredExpenses();

    return (Array.isArray(list) ? list : []).map((p) => {
      const rev = incomes.filter((i) => i.projectId === p.id).reduce((s, i) => s + (i.amount || 0), 0);
      const cost = expenses.filter((e) => e.projectId === p.id).reduce((s, e) => s + (e.amount || 0), 0);
      const net = rev - cost;
      const roiPct = cost > 0 ? Math.round((net / cost) * 1000) / 10 : 0;
      return { ...p, rev, cost, net, roiPct };
    });
  }, [refreshTick]);

  const sanchaypatras = paperAssets.filter((a): a is SanchaypatraAsset => a.type === 'Sanchaypatra');
  const fdrs = paperAssets.filter((a): a is FDRAsset => a.type === 'FDR');
  const dpsList = paperAssets.filter((a): a is DPSAsset => a.type === 'DPS');

  const spTotal = sanchaypatras.reduce((s, a) => s + (a.amount || 0), 0);
  const fdrTotal = fdrs.reduce((s, a) => s + (a.amount || 0), 0);
  const dpsTotal = dpsList.reduce((s, a) => s + (a.totalDepositedSoFar || 0), 0);
  const bankDepositClusterTotal = fdrTotal + dpsTotal;

  const stockSummary = calculatePortfolioSummary(stocks);
  const assetSummary = evaluateAssets(assets);
  const projectsCapitalTotal = projectsData.reduce((s, p) => s + Math.max(p.cost || 0, p.budget || 0), 0);
  const projectsNetPL = projectsData.reduce((s, p) => s + (p.net || 0), 0);

  const totalInvestedWealth =
    spTotal + bankDepositClusterTotal + stockSummary.currentValue + assetSummary.totalAssetValuation + projectsCapitalTotal;

  const monthlyPassiveYield = Math.round(
    sanchaypatras.reduce((s, a) => s + (a.monthlyProfit || 0), 0) +
      fdrs.reduce((s, a) => s + (a.monthlyReturn || 0), 0) +
      assetSummary.totalMonthlyAssetIncome
  );

  const pctOfTotal = (val: number) =>
    totalInvestedWealth > 0 ? Math.round((val / totalInvestedWealth) * 1000) / 10 : 0;

  const clusters = [
    {
      id: 'SANCHAYPATRA' as const,
      label: 'Govt. Sanchaypatra',
      shortLabel: 'Sanchaypatra',
      value: spTotal,
      count: sanchaypatras.length,
      color: '#0F172A',
      icon: 'shield-checkmark-outline' as const,
      yieldLabel: `+৳${Math.round(sanchaypatras.reduce((s, a) => s + (a.monthlyProfit || 0), 0)).toLocaleString('en-IN')}/mo net`,
    },
    {
      id: 'BANK_DEPOSITS' as const,
      label: 'Bank FDR & Monthly DPS',
      shortLabel: 'FDR & DPS',
      value: bankDepositClusterTotal,
      count: fdrs.length + dpsList.length,
      color: '#0284C7',
      icon: 'business-outline' as const,
      yieldLabel: `${fdrs.length} FDR • ${dpsList.length} DPS`,
    },
    {
      id: 'STOCKS' as const,
      label: 'DSE / CSE Stock Equities',
      shortLabel: 'DSE Stocks',
      value: stockSummary.currentValue,
      count: stocks.length,
      color: '#16A34A',
      icon: 'trending-up-outline' as const,
      yieldLabel: `${stockSummary.isProfitable ? '+' : ''}${stockSummary.totalGainLossPercent.toFixed(1)}% P/L`,
    },
    {
      id: 'PHYSICAL' as const,
      label: 'Land, Flats, Gold & Assets',
      shortLabel: 'Real Assets',
      value: assetSummary.totalAssetValuation,
      count: assets.length,
      color: '#D97706',
      icon: 'home-outline' as const,
      yieldLabel: `+৳${assetSummary.totalMonthlyAssetIncome.toLocaleString('en-IN')}/mo rent`,
    },
    {
      id: 'PROJECTS' as const,
      label: 'Business & Active Projects',
      shortLabel: 'Projects',
      value: projectsCapitalTotal,
      count: projectsData.length,
      color: '#7C3AED',
      icon: 'briefcase-outline' as const,
      yieldLabel: `Net P&L: ${projectsNetPL >= 0 ? '+' : ''}৳${projectsNetPL.toLocaleString('en-IN')}`,
    },
  ];

  const handleDepositRow = (row: InvestmentDepositScheduleRow) => {
    showAppAlert(
      `Deposit ${row.assetType} Profit`,
      `Credit +৳${row.netProfitPerPayout.toLocaleString('en-IN')} net profit from #${row.referenceNumber} (${row.bankName}) into your bank account now?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deposit to Bank',
          onPress: () => {
            const res = PaperAssetsManager.recordProfitDepositToBank(row);
            if (res.success) {
              setRefreshTick((k) => k + 1);
              showToast(res.message);
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isMobile && { padding: 12, paddingBottom: 110 }]}
    >
      {/* 1. Unified Consolidated Investment Command Card */}
      <GlassCard style={{ width: '100%' }} padding={isMobile ? 16 : 22}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.eyebrow}>ALL FINANCIAL INVESTMENTS IN ONE PLACE</Text>
            <Text style={[styles.heroAmount, isMobile && { fontSize: 28 }]}>
              ৳ {totalInvestedWealth.toLocaleString('en-IN')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              <View style={styles.lakhBadge}>
                <Text style={styles.lakhBadgeText}>
                  ৳ {(totalInvestedWealth / 100000).toFixed(2)} Lakhs
                </Text>
              </View>
              <View style={[styles.lakhBadge, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                <Text style={[styles.lakhBadgeText, { color: '#15803D' }]}>
                  Passive Yield: +৳ {monthlyPassiveYield.toLocaleString('en-IN')}/mo
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick 1-Tap Add Across Every Investment Class (Mobile Wrapped!) */}
        <View style={styles.quickAddWrap}>
          <TouchableOpacity style={styles.primaryAddPill} onPress={() => onOpenEntry('fdr')}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.primaryAddPillText}>Add FDR</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.primaryAddPill} onPress={() => onOpenEntry('dps')}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.primaryAddPillText}>Add DPS</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineAddPill} onPress={() => onOpenEntry('sanchaypatra')}>
            <Ionicons name="add" size={16} color="#0F172A" />
            <Text style={styles.outlineAddPillText}>Sanchaypatra</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineAddPill} onPress={() => onOpenEntry('stock')}>
            <Ionicons name="add" size={16} color="#0F172A" />
            <Text style={styles.outlineAddPillText}>DSE Stock</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineAddPill} onPress={() => onOpenEntry('asset')}>
            <Ionicons name="add" size={16} color="#0F172A" />
            <Text style={styles.outlineAddPillText}>Land / Gold / Flat</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineAddPill} onPress={() => onNavigateTab('projects')}>
            <Ionicons name="briefcase-outline" size={15} color="#0F172A" />
            <Text style={styles.outlineAddPillText}>Projects</Text>
          </TouchableOpacity>
        </View>

        {/* Visual Multi-Cluster Stacked Allocation Bar */}
        {totalInvestedWealth > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={styles.allocLabel}>INVESTMENT-WISE CLUSTER DISTRIBUTION</Text>
            <View style={styles.stackedBar}>
              {clusters.map((c) => {
                const pct = pctOfTotal(c.value);
                if (pct <= 0) return null;
                return (
                  <View
                    key={c.id}
                    style={{
                      width: `${Math.max(2, pct)}%`,
                      height: '100%',
                      backgroundColor: c.color,
                    }}
                  />
                );
              })}
            </View>
          </View>
        )}

        {/* 5 Investment-Wise Cluster KPI Cards */}
        <View style={styles.clusterCardsGrid}>
          {clusters.map((c) => {
            const isSelected = activeCluster === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[styles.clusterCard, isSelected && styles.clusterCardSelected]}
                onPress={() => setActiveCluster(isSelected ? 'ALL' : c.id)}
                activeOpacity={0.85}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={[styles.dotColor, { backgroundColor: c.color }]} />
                  <Text style={[styles.clusterSharePct, isSelected && { color: '#CBD5E1' }]}>
                    {pctOfTotal(c.value)}%
                  </Text>
                </View>
                <Text style={[styles.clusterName, isSelected && { color: '#FFFFFF' }]}>
                  {c.shortLabel} ({c.count})
                </Text>
                <Text style={[styles.clusterVal, isSelected && { color: '#FFFFFF' }]}>
                  ৳ {c.value.toLocaleString('en-IN')}
                </Text>
                <Text style={[styles.clusterYield, isSelected && { color: '#94A3B8' }]}>
                  {c.yieldLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </GlassCard>

      {/* Financial Investment Proposal Based on Live Cash in Hand & Financial Assets */}
      <InvestmentProposalCard onOpenEntry={onOpenEntry} />

      {/* Official Type-Wise Investment Report Table + PDF Download */}
      <InvestmentTypeReportTable
        assets={paperAssets}
        initialType="FDR"
        onQuickAddType={(t) =>
          onOpenEntry(t === 'FDR' ? 'fdr' : t === 'DPS' ? 'dps' : 'sanchaypatra')
        }
      />

      {/* Filter Pills */}
      <View style={styles.filterPillsWrap}>
        {(
          [
            { id: 'ALL', label: 'All Investment Clusters' },
            { id: 'SANCHAYPATRA', label: `Sanchaypatra (${sanchaypatras.length})` },
            { id: 'BANK_DEPOSITS', label: `FDR & DPS (${fdrs.length + dpsList.length})` },
            { id: 'STOCKS', label: `DSE Stocks (${stocks.length})` },
            { id: 'PHYSICAL', label: `Land & Gold (${assets.length})` },
            { id: 'PROJECTS', label: `Projects (${projectsData.length})` },
          ] as const
        ).map((tab) => {
          const active = activeCluster === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setActiveCluster(tab.id)}
            >
              <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* CLUSTER 1: GOVT SANCHAYPATRA */}
      {(activeCluster === 'ALL' || activeCluster === 'SANCHAYPATRA') && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <View style={styles.clusterHeaderRow}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.clusterSectionTitle}>🏛️ CLUSTER 1: GOVT. SANCHAYPATRA</Text>
              <Text style={styles.clusterSectionSub}>
                Capital: ৳{spTotal.toLocaleString('en-IN')} • {sanchaypatras.length} Certificates
              </Text>
            </View>
            <TouchableOpacity style={styles.manageBtn} onPress={() => onNavigateTab('paper_assets')}>
              <Text style={styles.manageBtnText}>Full Vault & 108 Schedule →</Text>
            </TouchableOpacity>
          </View>

          {sanchaypatras.length === 0 ? (
            <Text style={styles.emptyClusterText}>No Sanchaypatra recorded yet. Tap "+ Sanchaypatra" above to add yours.</Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {sanchaypatras.map((sp) => (
                <View key={sp.id} style={styles.itemRow}>
                  <View style={{ flex: 1, minWidth: 190 }}>
                    <Text style={styles.itemTitle}>#{sp.certificateNumber} • {sp.bankName}</Text>
                    <Text style={styles.itemSub}>
                      {sp.payoutInterval} Profit • Rate {sp.profitRateYearly}% • Matures {sp.maturityDate}
                    </Text>
                  </View>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={styles.itemAmount}>৳ {sp.amount.toLocaleString('en-IN')}</Text>
                    <Text style={styles.itemProfit}>+৳ {Math.round(sp.netProfitPerInterval || sp.monthlyProfit * 3).toLocaleString('en-IN')} net/payout</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </GlassCard>
      )}

      {/* CLUSTER 2: BANK FDR & MONTHLY DPS */}
      {(activeCluster === 'ALL' || activeCluster === 'BANK_DEPOSITS') && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <View style={styles.clusterHeaderRow}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.clusterSectionTitle}>🏦 CLUSTER 2: BANK FIXED DEPOSITS (FDR) & DPS</Text>
              <Text style={styles.clusterSectionSub}>
                Total: ৳{bankDepositClusterTotal.toLocaleString('en-IN')} ({fdrs.length} FDR, {dpsList.length} DPS)
              </Text>
            </View>
            <TouchableOpacity style={styles.manageBtn} onPress={() => onNavigateTab('paper_assets')}>
              <Text style={styles.manageBtnText}>Manage FDR / DPS →</Text>
            </TouchableOpacity>
          </View>

          {fdrs.length === 0 && dpsList.length === 0 ? (
            <Text style={styles.emptyClusterText}>No Bank FDR or DPS added yet. Tap "+ Add FDR" or "+ Add DPS" above.</Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {fdrs.map((f) => (
                <View key={f.id} style={styles.itemRow}>
                  <View style={{ flex: 1, minWidth: 190 }}>
                    <Text style={styles.itemTitle}>FDR • {f.bankName} (#{f.fdrNumber})</Text>
                    <Text style={styles.itemSub}>
                      {f.profitRateYearly}%/yr • {f.payoutInterval} • Matures {f.maturityDate}
                    </Text>
                  </View>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={styles.itemAmount}>৳ {f.amount.toLocaleString('en-IN')}</Text>
                    <Text style={styles.itemProfit}>+৳ {Math.round(f.monthlyReturn).toLocaleString('en-IN')}/mo net</Text>
                  </View>
                </View>
              ))}
              {dpsList.map((d) => (
                <View key={d.id} style={styles.itemRow}>
                  <View style={{ flex: 1, minWidth: 190 }}>
                    <Text style={styles.itemTitle}>DPS • {d.bankName} (#{d.dpsNumber})</Text>
                    <Text style={styles.itemSub}>
                      ৳{d.monthlyEmi.toLocaleString('en-IN')}/mo on Day {d.depositDayOfMonth} • Matures {d.maturityDate}
                    </Text>
                  </View>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={styles.itemAmount}>৳ {d.totalDepositedSoFar.toLocaleString('en-IN')} saved</Text>
                    <Text style={styles.itemProfit}>Est. Maturity: ৳ {Math.round(d.projectedMaturityAmount).toLocaleString('en-IN')}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </GlassCard>
      )}

      {/* CLUSTER 3: BANGLADESH DSE / CSE STOCK PORTFOLIO */}
      {(activeCluster === 'ALL' || activeCluster === 'STOCKS') && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <View style={styles.clusterHeaderRow}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.clusterSectionTitle}>📈 CLUSTER 3: STOCK MARKET EQUITIES (DSE / CSE)</Text>
              <Text style={styles.clusterSectionSub}>
                Market Value: ৳{stockSummary.currentValue.toLocaleString('en-IN')} • Invested: ৳{stockSummary.totalInvested.toLocaleString('en-IN')}
              </Text>
            </View>
            <TouchableOpacity style={styles.manageBtn} onPress={() => onNavigateTab('stocks')}>
              <Text style={styles.manageBtnText}>Open DSE AI Terminal →</Text>
            </TouchableOpacity>
          </View>

          {stocks.length === 0 ? (
            <Text style={styles.emptyClusterText}>No stock holdings added yet. Tap "+ DSE Stock" above or open DSE AI Terminal.</Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {stocks.map((s) => {
                const val = s.quantity * s.currentPrice;
                const gain = val - s.quantity * s.buyPrice;
                const isUp = gain >= 0;
                return (
                  <View key={s.id} style={styles.itemRow}>
                    <View style={{ flex: 1, minWidth: 190 }}>
                      <Text style={styles.itemTitle}>{s.symbol} • {s.companyName || 'DSE Listed Equity'}</Text>
                      <Text style={styles.itemSub}>
                        {s.quantity} shares • Buy ৳{s.buyPrice} • Live ৳{s.currentPrice}
                      </Text>
                    </View>
                    <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                      <Text style={styles.itemAmount}>৳ {Math.round(val).toLocaleString('en-IN')}</Text>
                      <Text style={[styles.itemProfit, { color: isUp ? '#16A34A' : '#DC2626' }]}>
                        {isUp ? '+' : '−'}৳ {Math.round(Math.abs(gain)).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </GlassCard>
      )}

      {/* CLUSTER 4: REAL ESTATE, LAND, GOLD & TANGIBLE ASSETS */}
      {(activeCluster === 'ALL' || activeCluster === 'PHYSICAL') && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <View style={styles.clusterHeaderRow}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.clusterSectionTitle}>🏠 CLUSTER 4: REAL ESTATE, LAND, GOLD & ASSETS</Text>
              <Text style={styles.clusterSectionSub}>
                Valuation: ৳{assetSummary.totalAssetValuation.toLocaleString('en-IN')} • Monthly Rent: +৳{assetSummary.totalMonthlyAssetIncome.toLocaleString('en-IN')}
              </Text>
            </View>
            <TouchableOpacity style={styles.manageBtn} onPress={() => onNavigateTab('physical_assets')}>
              <Text style={styles.manageBtnText}>Manage Physical Assets →</Text>
            </TouchableOpacity>
          </View>

          {assets.length === 0 ? (
            <Text style={styles.emptyClusterText}>No physical property or gold recorded yet. Tap "+ Land / Gold / Flat" above.</Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {assets.map((a) => (
                <View key={a.id} style={styles.itemRow}>
                  <View style={{ flex: 1, minWidth: 190 }}>
                    <Text style={styles.itemTitle}>{a.name} ({a.category})</Text>
                    <Text style={styles.itemSub}>
                      Appreciation: {a.appreciationRateAnnualPct >= 0 ? '+' : ''}{a.appreciationRateAnnualPct}%/yr
                    </Text>
                  </View>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={styles.itemAmount}>৳ {a.currentValuation.toLocaleString('en-IN')}</Text>
                    <Text style={styles.itemProfit}>
                      {a.monthlyIncome > 0 ? `+৳ ${a.monthlyIncome.toLocaleString('en-IN')}/mo rent` : 'Capital Appreciation Asset'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </GlassCard>
      )}

      {/* CLUSTER 5: BUSINESS & ACTIVE PROJECTS */}
      {(activeCluster === 'ALL' || activeCluster === 'PROJECTS') && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <View style={styles.clusterHeaderRow}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={styles.clusterSectionTitle}>💼 CLUSTER 5: BUSINESS & ACTIVE PROJECTS</Text>
              <Text style={styles.clusterSectionSub}>
                {projectsData.length} Projects • Cumulative Net P&L: {projectsNetPL >= 0 ? '+' : ''}৳{projectsNetPL.toLocaleString('en-IN')}
              </Text>
            </View>
            <TouchableOpacity style={styles.manageBtn} onPress={() => onNavigateTab('projects')}>
              <Text style={styles.manageBtnText}>Open Projects Ledger →</Text>
            </TouchableOpacity>
          </View>

          {projectsData.length === 0 ? (
            <Text style={styles.emptyClusterText}>No active projects yet. Open Projects Ledger to track venture/building budgets & P&L.</Text>
          ) : (
            <View style={{ gap: 8, marginTop: 10 }}>
              {projectsData.map((p) => (
                <View key={p.id} style={styles.itemRow}>
                  <View style={{ flex: 1, minWidth: 190 }}>
                    <Text style={styles.itemTitle}>{p.name} ({p.status})</Text>
                    <Text style={styles.itemSub}>
                      {p.category} • Budget ৳{(p.budget || 0).toLocaleString('en-IN')} • Spent ৳{p.cost.toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={[styles.itemAmount, { color: p.net >= 0 ? '#16A34A' : '#DC2626' }]}>
                      {p.net >= 0 ? '+' : '−'}৳ {Math.abs(p.net).toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.itemSub}>ROI: {p.roiPct}%</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </GlassCard>
      )}

      {/* UNIFIED PROFIT DEPOSIT DAY-OF-MONTH & MATURITY CALENDAR */}
      {scheduleRows.length > 0 && (
        <GlassCard style={{ width: '100%' }} padding={isMobile ? 15 : 18}>
          <Text style={styles.clusterSectionTitle}>🗓️ UPCOMING PROFIT DEPOSIT DATES & MATURITIES</Text>
          <Text style={styles.clusterSectionSub}>
            Day-of-month schedule across all Sanchaypatra, Fixed Deposits (FDR) & Monthly DPS
          </Text>

          <View style={{ gap: 8, marginTop: 12 }}>
            {scheduleRows.map((row) => (
              <View key={`hub-sch-${row.id}`} style={styles.itemRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 200 }}>
                  <View style={styles.dayBadge}>
                    <Text style={styles.dayBadgeSmall}>DAY</Text>
                    <Text style={styles.dayBadgeNum}>{row.depositDayOrdinal}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {row.assetType} #{row.referenceNumber} • {row.bankName}
                    </Text>
                    <Text style={styles.itemSub}>
                      {row.depositScheduleLabel} • Matures {row.maturityDate}
                    </Text>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <View style={{ alignItems: isMobile ? 'flex-start' : 'flex-end' }}>
                    <Text style={[styles.itemAmount, { color: row.isProfitPayout ? '#16A34A' : '#0F172A' }]}>
                      {row.isProfitPayout ? '+' : ''}৳ {row.netProfitPerPayout.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.itemSub}>Next: {row.nextProfitOrDepositDate}</Text>
                  </View>

                  {row.isProfitPayout && (
                    <TouchableOpacity style={styles.depositBtn} onPress={() => handleDepositRow(row)}>
                      <Text style={styles.depositBtnText}>Deposit Profit</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>
        </GlassCard>
      )}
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
  heroTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    letterSpacing: -0.6,
  },
  lakhBadge: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  lakhBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  quickAddWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  primaryAddPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  primaryAddPillText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  outlineAddPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 9.5,
    borderRadius: Radius.full,
  },
  outlineAddPillText: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '800',
  },
  allocLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  stackedBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    gap: 2,
  },
  clusterCardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  clusterCard: {
    flex: 1,
    minWidth: 155,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  clusterCardSelected: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  dotColor: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  clusterSharePct: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
  },
  clusterName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
    marginTop: 6,
  },
  clusterVal: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  clusterYield: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16A34A',
    marginTop: 3,
  },
  filterPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  clusterHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  clusterSectionTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  clusterSectionSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  manageBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  manageBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyClusterText: {
    fontSize: 13.5,
    color: '#64748B',
    fontStyle: 'italic',
    marginTop: 10,
  },
  itemRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  itemSub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  itemAmount: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0F172A',
  },
  itemProfit: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#16A34A',
    marginTop: 2,
  },
  dayBadge: {
    backgroundColor: '#0F172A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 52,
    alignItems: 'center',
  },
  dayBadgeSmall: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#94A3B8',
  },
  dayBadgeNum: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  depositBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.md,
  },
  depositBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
