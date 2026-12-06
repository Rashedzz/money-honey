import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { AssetItem, evaluateAssets } from '../../finance/assetEvaluation';
import { showAppAlert } from '../shared/GlobalDialogHost';

interface PhysicalAssetsScreenProps {
  assets: AssetItem[];
  onAddAsset: (asset: AssetItem) => void;
  onOpenAddAsset?: () => void;
  onDeleteAsset?: (id: string) => void;
}

export const PhysicalAssetsScreen: React.FC<PhysicalAssetsScreenProps> = ({
  assets,
  onOpenAddAsset,
  onDeleteAsset,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 680;
  const [filter, setFilter] = useState<'ALL' | 'INCOME' | 'IDLE'>('ALL');
  const summary = evaluateAssets(assets);

  const filteredAssets = assets.filter((a) => {
    if (filter === 'INCOME') return a.monthlyIncome > 0;
    if (filter === 'IDLE') return a.monthlyIncome === 0;
    return true;
  });

  const handleDelete = (asset: AssetItem) => {
    if (!onDeleteAsset) return;
    showAppAlert(
      'Delete Physical Asset',
      `Remove "${asset.name}" (৳${asset.currentValuation.toLocaleString('en-IN')}) from your portfolio?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDeleteAsset(asset.id) },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, isMobile && { padding: Spacing.md }]}>
      {/* Header Summary */}
      <GlassCard style={styles.summaryCard} padding={isMobile ? 16 : 20} glowColor={Colors.primary}>
        <View style={styles.summaryTop}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <Text style={styles.summaryLabel}>PHYSICAL & TANGIBLE ASSET PORTFOLIO</Text>
            <Text style={styles.summaryAmount}>
              ৳ {(summary.totalAssetValuation / 10000000).toFixed(2)} Crore
            </Text>
            <Text style={styles.summarySub}>
              ৳ {summary.totalAssetValuation.toLocaleString('en-IN')} Total Market Valuation
            </Text>
          </View>

          <View style={[styles.yieldBox, isMobile && { alignItems: 'flex-start' }]}>
            <Text style={styles.yieldLabel}>MONTHLY ASSET RENT/YIELD</Text>
            <Text style={styles.yieldVal}>+৳ {summary.totalMonthlyAssetIncome.toLocaleString('en-IN')}/mo</Text>
            <Text style={styles.yieldSub}>{summary.overallAnnualYieldPct}% Annual Net Yield</Text>
          </View>
        </View>

        {/* 3-Pillar Stat Strip */}
        <View style={styles.strip}>
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>ACTIVE INCOME ASSETS</Text>
            <Text style={[styles.stripVal, { color: Colors.primary }]}>
              {summary.incomeGeneratingCount} Generating Rent
            </Text>
          </View>
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>IDLE CAPITAL LOCKED</Text>
            <Text style={[styles.stripVal, { color: '#D97706' }]}>
              ৳ {(summary.totalIdleAssetValuation / 10000000).toFixed(2)} Cr ({summary.idleCapitalPct}%)
            </Text>
          </View>
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>IDLE ASSET COUNT</Text>
            <Text style={[styles.stripVal, { color: '#475569' }]}>
              {summary.idleCount} Non-Income Assets
            </Text>
          </View>
        </View>
      </GlassCard>

      {/* Filter Tabs & Direct Add Button */}
      <View style={styles.filterRow}>
        <View style={styles.filterPills}>
          {[
            { id: 'ALL', label: `All (${assets.length})` },
            { id: 'INCOME', label: `Cash Yielding (${summary.incomeGeneratingCount})` },
            { id: 'IDLE', label: `Idle Capital (${summary.idleCount})` },
          ].map((f) => (
            <TouchableOpacity
              key={f.id}
              style={[styles.filterBtn, filter === f.id && styles.filterBtnActive]}
              onPress={() => setFilter(f.id as any)}
            >
              <Text style={[styles.filterBtnText, filter === f.id && styles.filterBtnTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {onOpenAddAsset && (
          <TouchableOpacity style={styles.addAssetBtn} onPress={onOpenAddAsset} activeOpacity={0.85}>
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.addAssetBtnText}>+ Add Land / Gold / Flat</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Asset List Cards */}
      {filteredAssets.length === 0 ? (
        <GlassCard style={{ alignItems: 'center', padding: 28 }} padding={28}>
          <Ionicons name="business-outline" size={44} color="#475569" />
          <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 10 }}>
            No Physical Assets Recorded Yet
          </Text>
          <Text style={{ fontSize: 14, color: '#64748B', textAlign: 'center', marginTop: 6, maxWidth: 400, lineHeight: 20 }}>
            Track Land, Gold, Apartments, Commercial Spaces, and Vehicles with current valuation and monthly rental yield.
          </Text>
          {onOpenAddAsset && (
            <TouchableOpacity style={[styles.addAssetBtn, { marginTop: 14 }]} onPress={onOpenAddAsset}>
              <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.addAssetBtnText}>+ Add First Physical Asset</Text>
            </TouchableOpacity>
          )}
        </GlassCard>
      ) : (
        <View style={styles.assetList}>
          {filteredAssets.map((asset) => {
            const isIdle = asset.monthlyIncome === 0;

            return (
              <GlassCard key={asset.id} style={styles.assetCard} padding={16}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <View style={styles.idBadge}>
                      <Text style={styles.idText}>{asset.id.slice(0, 8)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.assetName}>{asset.name}</Text>
                      <Text style={styles.assetCategory}>{asset.category}</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: isIdle ? '#FEF3C7' : '#DCFCE7' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: isIdle ? '#B45309' : '#15803D' },
                        ]}
                      >
                        {isIdle ? 'IDLE ASSET' : 'RENTAL ACTIVE'}
                      </Text>
                    </View>

                    {onDeleteAsset && (
                      <TouchableOpacity
                        style={styles.deleteIconBtn}
                        onPress={() => handleDelete(asset)}
                        activeOpacity={0.75}
                      >
                        <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

              {/* Metric Breakdown Table */}
              <View style={styles.metricGrid}>
                <View style={styles.gridItem}>
                  <Text style={styles.gridLabel}>CURRENT MARKET VALUE</Text>
                  <Text style={styles.gridVal}>৳ {asset.currentValuation.toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.gridItem}>
                  <Text style={styles.gridLabel}>MONTHLY CASH FLOW</Text>
                  <Text
                    style={[
                      styles.gridVal,
                      { color: isIdle ? Colors.textMuted : Colors.primary },
                    ]}
                  >
                    {isIdle ? '৳ 0 (Idle)' : `+৳ ${asset.monthlyIncome.toLocaleString('en-IN')}/mo`}
                  </Text>
                </View>

                {asset.quantity && asset.uom && (
                  <View style={styles.gridItem}>
                    <Text style={styles.gridLabel}>UoM & UNIT RATE</Text>
                    <Text style={styles.gridVal}>
                      {asset.quantity} {asset.uom} {asset.currentRatePerUoM ? `(@ ৳${asset.currentRatePerUoM.toLocaleString('en-IN')})` : ''}
                    </Text>
                  </View>
                )}

                <View style={styles.gridItem}>
                  <Text style={styles.gridLabel}>ANNUAL CAPITAL APPRECIATION</Text>
                  <Text
                    style={[
                      styles.gridVal,
                      { color: asset.appreciationRateAnnualPct >= 0 ? Colors.secondary : Colors.danger },
                    ]}
                  >
                    {asset.appreciationRateAnnualPct >= 0 ? `+${asset.appreciationRateAnnualPct}% YoY` : `${asset.appreciationRateAnnualPct}% YoY`}
                  </Text>
                </View>
              </View>
            </GlassCard>
          );
        })}
      </View>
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
    paddingBottom: 100,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
  },
  summaryCard: {
    marginBottom: Spacing.lg,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: Spacing.md,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  summarySub: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 2,
  },
  yieldBox: {
    alignItems: 'flex-end',
  },
  yieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  yieldVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  yieldSub: {
    fontSize: 12.5,
    color: '#16A34A',
    fontWeight: '700',
    marginTop: 2,
  },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  stripCol: {
    flex: 1,
    minWidth: 135,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stripLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  stripVal: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 3,
  },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: Spacing.md,
  },
  filterPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  addAssetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.full,
  },
  addAssetBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  deleteIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#475569',
  },
  filterBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  assetList: {
    gap: Spacing.md,
  },
  assetCard: {
    width: '100%',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 180,
  },
  idBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  idText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#475569',
  },
  assetName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  assetCategory: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridItem: {
    flex: 1,
    minWidth: 140,
  },
  gridLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  gridVal: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
});
