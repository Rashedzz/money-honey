import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../theme';
import { TransactionManager } from '../../services/transactionManager';
import { PaperAssetsManager } from '../../services/paperAssetsManager';
import { SidebarTabType } from '../navigation/AppSidebar';

interface SearchResultItem {
  id: string;
  section: string;
  title: string;
  subtitle: string;
  amountText: string;
  amountColor: string;
  targetTab: SidebarTabType;
}

interface GlobalVaultSearchModalProps {
  visible: boolean;
  onClose: () => void;
  onNavigateTab: (tab: SidebarTabType) => void;
}

function readArr<T>(key: string): T[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch (e) {}
  return [];
}

export const GlobalVaultSearchModal: React.FC<GlobalVaultSearchModalProps> = ({
  visible,
  onClose,
  onNavigateTab,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const [query, setQuery] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (visible) {
      setRefreshTick((k) => k + 1);
    }
  }, [visible]);

  const allEntries: SearchResultItem[] = useMemo(() => {
    const _ = refreshTick;
    const items: SearchResultItem[] = [];

    // 1. Bank Accounts & Cash in Hand
    TransactionManager.getAccountsWithCash().forEach((a) => {
      items.push({
        id: `acc_${a.id}`,
        section: 'Bank & Cash',
        title: a.bankName,
        subtitle: `${a.accountType} • A/C: ${a.accountNumber || '—'}${a.branch ? ` • ${a.branch}` : ''}`,
        amountText: `৳ ${(a.currentBalance || 0).toLocaleString('en-IN')}`,
        amountColor: '#0F172A',
        targetTab: 'accounts',
      });
    });

    // 2. Sanchaypatra, FDR & DPS
    PaperAssetsManager.getStoredPaperAssets().forEach((p) => {
      const num =
        p.type === 'FDR'
          ? p.fdrNumber
          : p.type === 'DPS'
          ? p.dpsNumber
          : p.certificateNumber;
      const amt = p.type === 'DPS' ? p.totalDepositedSoFar : p.amount;
      items.push({
        id: `pap_${p.id}`,
        section: p.type,
        title: `${p.type} #${num} • ${p.bankName}`,
        subtitle: `Matures: ${p.maturityDate} • Rate ${p.profitRateYearly}%${p.remarks ? ` • ${p.remarks}` : ''}`,
        amountText: `৳ ${(amt || 0).toLocaleString('en-IN')}`,
        amountColor: '#15803D',
        targetTab: 'paper_assets',
      });
    });

    // 3. Expenses
    TransactionManager.getStoredExpenses().forEach((e) => {
      items.push({
        id: `exp_${e.id}`,
        section: 'Expense',
        title: e.title,
        subtitle: `${e.date} • ${e.category} • ${e.paymentMethod || 'Account'}`,
        amountText: `−৳ ${(e.amount || 0).toLocaleString('en-IN')}`,
        amountColor: '#DC2626',
        targetTab: 'expenses',
      });
    });

    // 4. Incomes
    TransactionManager.getStoredIncomes().forEach((inc) => {
      items.push({
        id: `inc_${inc.id}`,
        section: 'Income',
        title: inc.title,
        subtitle: `${inc.date} • ${inc.category} • ${inc.destinationAccount || 'Account'}`,
        amountText: `+৳ ${(inc.amount || 0).toLocaleString('en-IN')}`,
        amountColor: '#15803D',
        targetTab: 'register',
      });
    });

    // 5. DSE Stocks
    readArr<any>('mh_user_stocks').forEach((s) => {
      const val = (Number(s.quantity) || 0) * (Number(s.currentPrice || s.buyPrice) || 0);
      items.push({
        id: `stk_${s.id || s.symbol}`,
        section: 'DSE Stock',
        title: `${s.symbol}${s.companyName ? ` — ${s.companyName}` : ''}`,
        subtitle: `${s.quantity} shares • Live ৳${s.currentPrice || s.buyPrice}`,
        amountText: `৳ ${Math.round(val).toLocaleString('en-IN')}`,
        amountColor: '#0F172A',
        targetTab: 'stocks',
      });
    });

    // 6. Physical Assets
    readArr<any>('mh_user_assets').forEach((a) => {
      items.push({
        id: `ast_${a.id}`,
        section: 'Physical Asset',
        title: a.name,
        subtitle: `${a.category} • Rent: ৳${(a.monthlyIncome || 0).toLocaleString('en-IN')}/mo`,
        amountText: `৳ ${(a.currentValuation || 0).toLocaleString('en-IN')}`,
        amountColor: '#0F172A',
        targetTab: 'physical_assets',
      });
    });

    // 7. Loans
    readArr<any>('mh_user_loans').forEach((l) => {
      items.push({
        id: `ln_${l.id}`,
        section: 'Loan / EMI',
        title: l.title || l.name || 'Loan',
        subtitle: `${l.lenderName || l.category || ''} • EMI ৳${(l.monthlyEMI || 0).toLocaleString('en-IN')}/mo`,
        amountText: `৳ ${(l.outstandingPrincipal || l.amount || 0).toLocaleString('en-IN')}`,
        amountColor: '#DC2626',
        targetTab: 'loans',
      });
    });

    return items;
  }, [refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries.slice(0, 14);
    return allEntries
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.section.toLowerCase().includes(q) ||
          item.amountText.toLowerCase().includes(q)
      )
      .slice(0, 35);
  }, [allEntries, query]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isMobile ? 'slide' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, isMobile && styles.overlayMobile]}>
        <View style={[styles.modalCard, isMobile && styles.modalCardMobile]}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Ionicons name="search" size={20} color="#0F172A" />
              <Text style={styles.title}>Global Vault Search</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={18} color="#475569" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Banks, FDR/Cert No, Expenses, Incomes, Stocks, Land, Loans..."
              placeholderTextColor="#94A3B8"
              value={query}
              onChangeText={setQuery}
              autoFocus
            />
            {!!query && (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={18} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.countText}>
            {query.trim()
              ? `Found ${filtered.length} matching records across your vault`
              : `Showing recent records across ${allEntries.length} total vault items`}
          </Text>

          <ScrollView style={{ flex: 1, width: '100%' }} contentContainerStyle={{ paddingBottom: 16 }}>
            {filtered.length === 0 ? (
              <View style={{ padding: 28, alignItems: 'center' }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#0F172A' }}>
                  No matching records found
                </Text>
                <Text style={{ fontSize: 13, color: '#64748B', marginTop: 4 }}>
                  Try searching a bank name, amount, certificate number, or expense title.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                {filtered.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.resultRow}
                    onPress={() => {
                      onNavigateTab(item.targetTab);
                      onClose();
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <View style={styles.sectionBadge}>
                        <Text style={styles.sectionBadgeText}>{item.section}</Text>
                      </View>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {item.subtitle}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={[styles.rowAmt, { color: item.amountColor }]}>
                        {item.amountText}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563EB' }}>
                        Open →
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
    overflow: 'hidden',
  },
  overlayMobile: {
    justifyContent: 'flex-end',
    alignItems: 'stretch',
    padding: 0,
  },
  modalCard: {
    width: '100%',
    maxWidth: 640,
    minWidth: 0,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 18,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  modalCardMobile: {
    maxWidth: '100%',
    maxHeight: '92%',
    padding: 14,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 7,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#0F172A',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#0F172A',
    paddingVertical: 10,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginVertical: 10,
  },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 11,
  },
  sectionBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 3,
  },
  sectionBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  rowTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  rowSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 1,
  },
  rowAmt: {
    fontSize: 14.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
