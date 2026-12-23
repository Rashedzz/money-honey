import React, { useMemo, useState, useRef } from 'react';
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
import { Radius, Spacing } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { PaperAssetUnion } from '../../services/paperAssetsManager';
import {
  InvestmentReportFilterType,
  InvestmentReportPdfService,
} from '../../services/investmentReportPdfService';
import { showToast } from '../shared/GlobalDialogHost';
import { useAuth } from '../../auth/AuthContext';

interface InvestmentTypeReportTableProps {
  assets: PaperAssetUnion[];
  initialType?: InvestmentReportFilterType;
  onEditAsset?: (asset: PaperAssetUnion) => void;
  onQuickAddType?: (type: 'FDR' | 'DPS' | 'Sanchaypatra') => void;
}

export const InvestmentTypeReportTable: React.FC<InvestmentTypeReportTableProps> = ({
  assets,
  initialType = 'FDR',
  onEditAsset,
  onQuickAddType,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const { user } = useAuth();
  const hScrollRef = useRef<ScrollView>(null);
  const [hScrollX, setHScrollX] = useState(0);

  // Default gracefully to ALL or initialType; if initialType is FDR and user has 0 FDRs but has Sanchaypatra, still let them switch 1-tap
  const [reportType, setReportType] = useState<InvestmentReportFilterType>(() => {
    if (initialType === 'FDR') {
      const hasFdr = assets.some((a) => a.type === 'FDR');
      if (!hasFdr && assets.length > 0) return 'ALL';
    }
    return initialType;
  });
  const [bankSearch, setBankSearch] = useState('');

  const summary = useMemo(() => {
    const filteredBySearch = !bankSearch.trim()
      ? assets
      : assets.filter((a) => {
          const q = bankSearch.trim().toLowerCase();
          const num =
            a.type === 'FDR'
              ? a.fdrNumber
              : a.type === 'DPS'
              ? a.dpsNumber
              : a.certificateNumber;
          return (
            (a.bankName || '').toLowerCase().includes(q) ||
            (num || '').toLowerCase().includes(q) ||
            (a.remarks || '').toLowerCase().includes(q)
          );
        });
    return InvestmentReportPdfService.buildReport(filteredBySearch, reportType);
  }, [assets, reportType, bankSearch]);

  const counts = useMemo(() => {
    return {
      FDR: assets.filter((a) => a.type === 'FDR').length,
      DPS: assets.filter((a) => a.type === 'DPS').length,
      SANCHAYPATRA: assets.filter((a) => a.type === 'Sanchaypatra').length,
      ALL: assets.length,
    };
  }, [assets]);

  const ownerLabel = user?.name || user?.id || 'Account Holder';

  const handleDownloadPdf = () => {
    InvestmentReportPdfService.downloadDirectPdf(summary, ownerLabel);
    showToast(`PDF Report downloaded (${summary.rows.length} records)`);
  };

  const handlePrintPdf = () => {
    InvestmentReportPdfService.printA4Report(summary, ownerLabel);
  };

  const handleDownloadCsv = () => {
    InvestmentReportPdfService.downloadCsv(summary);
    showToast('CSV Excel sheet downloaded');
  };

  return (
    <GlassCard style={{ width: '100%' }} padding={isMobile ? 14 : 20}>
      {/* Header + Export Toolbar */}
      <View style={styles.topHeader}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.iconBadge}>
              <Ionicons name="document-text-outline" size={18} color="#FFFFFF" />
            </View>
            <Text style={styles.sectionEyebrow}>OFFICIAL TYPE-WISE INVESTMENT REGISTER</Text>
          </View>
          <Text style={styles.title}>{summary.reportTitle}</Text>
          <Text style={styles.subtitle}>
            Columns: Si, {summary.numberColumnHeader}, Bank, Amount, Date of Opening, Date of Closing, Remaining Months, Profit %, Profit Deposit & Remarks
          </Text>
        </View>

        <View style={styles.exportRow}>
          <TouchableOpacity
            style={styles.pdfPrimaryBtn}
            onPress={handleDownloadPdf}
            activeOpacity={0.85}
          >
            <Ionicons name="download-outline" size={17} color="#FFFFFF" />
            <Text style={styles.pdfPrimaryBtnText}>Download PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={handlePrintPdf}
            activeOpacity={0.85}
          >
            <Ionicons name="print-outline" size={16} color="#0F172A" />
            <Text style={styles.outlineBtnText}>Print / A4 PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.outlineBtn}
            onPress={handleDownloadCsv}
            activeOpacity={0.85}
          >
            <Ionicons name="grid-outline" size={16} color="#0F172A" />
            <Text style={styles.outlineBtnText}>CSV</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Type Switcher Pills + Quick Filter */}
      <View style={styles.filterToolbar}>
        <View style={styles.typePillsWrap}>
          {(
            [
              { id: 'FDR', label: `FDR Report (${counts.FDR})` },
              { id: 'DPS', label: `DPS Report (${counts.DPS})` },
              { id: 'SANCHAYPATRA', label: `Sanchaypatra Report (${counts.SANCHAYPATRA})` },
              { id: 'ALL', label: `All Combined (${counts.ALL})` },
            ] as const
          ).map((tab) => {
            const active = reportType === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.typePill, active && styles.typePillActive]}
                onPress={() => setReportType(tab.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.typePillText, active && styles.typePillTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.searchWrap, isMobile && { width: '100%' }]}>
          <Ionicons name="search-outline" size={16} color="#475569" />
          <TextInput
            style={styles.searchInput}
            placeholder="Filter by Bank, FDR/Cert No or Remarks..."
            placeholderTextColor="#94A3B8"
            value={bankSearch}
            onChangeText={setBankSearch}
          />
          {!!bankSearch && (
            <TouchableOpacity onPress={() => setBankSearch('')}>
              <Ionicons name="close-circle" size={17} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* KPI Strip */}
      <View style={styles.kpiStrip}>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>TOTAL PRINCIPAL / SAVED</Text>
          <Text style={styles.kpiVal}>৳ {summary.totalPrincipal.toLocaleString('en-IN')}</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>AVG PROFIT %</Text>
          <Text style={styles.kpiVal}>{summary.weightedAvgRate.toFixed(2)}% p.a.</Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>NET MONTHLY PROFIT</Text>
          <Text style={[styles.kpiVal, { color: '#15803D' }]}>
            +৳ {summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo
          </Text>
        </View>
        <View style={styles.kpiBox}>
          <Text style={styles.kpiLabel}>MATURITY WATCH</Text>
          <Text style={styles.kpiVal}>
            {summary.closingSoonCount} Soon • {summary.maturedCount} Matured
          </Text>
        </View>
      </View>

      {/* Horizontal + Vertical Scrollable Official Table */}
      {summary.rows.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="folder-open-outline" size={28} color="#475569" />
          <Text style={styles.emptyTitle}>
            No {reportType === 'ALL' ? 'Investment' : reportType} records found
          </Text>
          <Text style={styles.emptySub}>
            Add your {reportType === 'DPS' ? 'Monthly DPS' : reportType === 'SANCHAYPATRA' ? 'Sanchaypatra' : 'Bank FDR'} to generate an instant statement and downloadable PDF report.
          </Text>
          {onQuickAddType && (
            <TouchableOpacity
              style={[styles.pdfPrimaryBtn, { marginTop: 10 }]}
              onPress={() =>
                onQuickAddType(
                  reportType === 'DPS'
                    ? 'DPS'
                    : reportType === 'SANCHAYPATRA'
                    ? 'Sanchaypatra'
                    : 'FDR'
                )
              }
            >
              <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
              <Text style={styles.pdfPrimaryBtnText}>
                + Add {reportType === 'DPS' ? 'DPS' : reportType === 'SANCHAYPATRA' ? 'Sanchaypatra' : 'FDR'} Now
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View style={styles.tableHorizScroll}>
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
              ↔ Swipe left / right to view Opening, Closing, Remaining Months, Profit %, Deposit & Remarks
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
                  const nx = Math.max(0, hScrollX - 260);
                  hScrollRef.current?.scrollTo({ x: nx, animated: true });
                  setHScrollX(nx);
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
                  const nx = hScrollX + 260;
                  hScrollRef.current?.scrollTo({ x: nx, animated: true });
                  setHScrollX(nx);
                }}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>Right</Text>
                <Ionicons name="chevron-forward" size={14} color="#0F172A" />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView
            ref={hScrollRef}
            horizontal
            showsHorizontalScrollIndicator={true}
            nestedScrollEnabled={true}
            scrollEventThrottle={16}
            onScroll={(e) => setHScrollX(e.nativeEvent.contentOffset.x)}
            contentContainerStyle={{ minWidth: 1080 }}
          >
          <View style={styles.tableWrap}>
            {/* Table Header */}
            <View style={styles.thead}>
              <Text style={[styles.th, { width: 44 }]}>Si</Text>
              <Text style={[styles.th, { width: 135 }]}>{summary.numberColumnHeader}</Text>
              <Text style={[styles.th, { width: 150 }]}>Bank</Text>
              <Text style={[styles.th, { width: 125, textAlign: 'right' }]}>Amount</Text>
              <Text style={[styles.th, { width: 108 }]}>Date of Opening</Text>
              <Text style={[styles.th, { width: 108 }]}>Date of Closing</Text>
              <Text style={[styles.th, { width: 120 }]}>Remaining Months</Text>
              <Text style={[styles.th, { width: 112 }]}>Profit %</Text>
              <Text style={[styles.th, { width: 160 }]}>Profit Deposit</Text>
              <Text style={[styles.th, { width: 190, flex: 1 }]}>Remarks</Text>
              {onEditAsset && <Text style={[styles.th, { width: 64, textAlign: 'center' }]}>Edit</Text>}
            </View>

            {/* Table Rows */}
            {summary.rows.map((row, idx) => {
              const isSoon = !row.isMatured && row.remainingMonthsNumeric <= 3;
              return (
                <View
                  key={row.id}
                  style={[styles.tr, idx % 2 === 1 && styles.trAlt]}
                >
                  <Text style={[styles.td, styles.tdBold, { width: 44 }]}>{row.si}</Text>

                  <View style={[styles.tdCell, { width: 135 }]}>
                    <Text style={styles.tdBold}>{row.instrumentNo}</Text>
                    {reportType === 'ALL' && (
                      <View style={styles.miniTypeTag}>
                        <Text style={styles.miniTypeTagText}>{row.assetType}</Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.tdCell, { width: 150 }]}>
                    <Text style={styles.tdBold}>{row.bank}</Text>
                    {!!row.branch && (
                      <Text style={styles.tdSub} numberOfLines={1}>
                        {row.branch}
                      </Text>
                    )}
                  </View>

                  <View style={[styles.tdCell, { width: 125, alignItems: 'flex-end' }]}>
                    <Text style={styles.tdAmount}>৳ {row.amount.toLocaleString('en-IN')}</Text>
                    {!!row.amountSubLabel && (
                      <Text style={styles.tdSub}>{row.amountSubLabel}</Text>
                    )}
                  </View>

                  <Text style={[styles.td, { width: 108 }]}>{row.dateOfOpening}</Text>
                  <Text style={[styles.td, { width: 108 }]}>{row.dateOfClosing}</Text>

                  <View style={[styles.tdCell, { width: 120 }]}>
                    <View
                      style={[
                        styles.remBadge,
                        row.isMatured
                          ? styles.remBadgeMatured
                          : isSoon
                          ? styles.remBadgeSoon
                          : styles.remBadgeActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.remBadgeText,
                          row.isMatured
                            ? { color: '#B91C1C' }
                            : isSoon
                            ? { color: '#B45309' }
                            : { color: '#0F172A' },
                        ]}
                      >
                        {row.remainingMonthsText}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.td, styles.tdBold, { width: 112 }]}>
                    {row.profitPercentText}
                  </Text>

                  <View style={[styles.tdCell, { width: 160 }]}>
                    <Text style={styles.tdProfit}>{row.profitDepositSchedule}</Text>
                    <Text style={styles.tdSub}>
                      Net ≈ +৳{row.monthlyNetEquivalent.toLocaleString('en-IN')}/mo
                    </Text>
                  </View>

                  <View style={[styles.tdCell, { width: 190, flex: 1 }]}>
                    <Text style={styles.tdRemarks} numberOfLines={2}>
                      {row.remarks}
                    </Text>
                  </View>

                  {onEditAsset && (
                    <View style={[styles.tdCell, { width: 64, alignItems: 'center', justifyContent: 'center' }]}>
                      <TouchableOpacity
                        style={styles.rowEditBtn}
                        onPress={() => onEditAsset(row.rawAsset)}
                      >
                        <Ionicons name="create-outline" size={16} color="#0F172A" />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}

            {/* Grand Total Row */}
            <View style={styles.tfoot}>
              <Text style={[styles.tfText, { width: 329 }]}>
                GRAND TOTAL ({summary.rows.length} {summary.rows.length === 1 ? 'Record' : 'Records'})
              </Text>
              <Text style={[styles.tfText, { width: 125, textAlign: 'right' }]}>
                ৳ {summary.totalPrincipal.toLocaleString('en-IN')}
              </Text>
              <Text style={[styles.tfSub, { width: 336, paddingLeft: 12 }]}>
                Closing ≤ 3M: {summary.closingSoonCount} • Matured: {summary.maturedCount}
              </Text>
              <Text style={[styles.tfText, { width: 112 }]}>
                Avg {summary.weightedAvgRate.toFixed(2)}%
              </Text>
              <Text style={[styles.tfProfit, { width: 160 }]}>
                +৳ {summary.totalMonthlyNetProfit.toLocaleString('en-IN')}/mo
              </Text>
              <Text style={[styles.tfProfit, { width: 190, flex: 1 }]}>
                +৳ {summary.totalAnnualNetProfit.toLocaleString('en-IN')}/yr net
              </Text>
              {onEditAsset && <View style={{ width: 64 }} />}
            </View>
          </View>
          </ScrollView>
        </View>
      )}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 14,
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionEyebrow: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.6,
  },
  title: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 3,
    lineHeight: 18,
  },
  exportRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  pdfPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 15,
    paddingVertical: 10,
    minHeight: 42,
    borderRadius: Radius.md,
  },
  pdfPrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 13,
    paddingVertical: 9,
    minHeight: 42,
    borderRadius: Radius.md,
  },
  outlineBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  filterToolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  typePillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typePill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  typePillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  typePillText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#334155',
  },
  typePillTextActive: {
    color: '#FFFFFF',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 42,
    minWidth: 240,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14.5,
    color: '#0F172A',
    fontWeight: '600',
    paddingVertical: 6,
  },
  kpiStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  kpiBox: {
    flex: 1,
    minWidth: 145,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },
  kpiVal: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 460,
    lineHeight: 19,
  },
  tableHorizScroll: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
  },
  tableWrap: {
    width: '100%',
    minWidth: 1080,
  },
  thead: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingVertical: 11,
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
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  trAlt: {
    backgroundColor: '#F8FAFC',
  },
  tdCell: {
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  td: {
    fontSize: 13.5,
    color: '#1E293B',
    fontWeight: '600',
    paddingHorizontal: 6,
    fontVariant: ['tabular-nums'],
  },
  tdBold: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  tdAmount: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  tdProfit: {
    fontSize: 13,
    fontWeight: '800',
    color: '#15803D',
    fontVariant: ['tabular-nums'],
  },
  tdSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  tdRemarks: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 17,
  },
  miniTypeTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 3,
  },
  miniTypeTagText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  remBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  remBadgeActive: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  remBadgeSoon: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  remBadgeMatured: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  remBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  rowEditBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tfoot: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderTopWidth: 2,
    borderTopColor: '#16A34A',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  tfText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0F172A',
    paddingHorizontal: 6,
    fontVariant: ['tabular-nums'],
  },
  tfSub: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  tfProfit: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#15803D',
    paddingHorizontal: 6,
    fontVariant: ['tabular-nums'],
  },
});
