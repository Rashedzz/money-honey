import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  Image,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  TransactionManager,
  BankAccountItem,
  ExpenseItem,
  IncomeItem,
  TransferRecord,
  subscribeToBalanceUpdates,
  CASH_IN_HAND_ID,
} from '../../services/transactionManager';
import { CategoryManager, FinancialCategory } from '../../services/categoryManager';
import { showAppAlert, showToast } from '../shared/GlobalDialogHost';
import { useAuth } from '../../auth/AuthContext';

export interface UnifiedLedgerItem {
  uid: string;
  rawId: string;
  kind: 'income' | 'expense' | 'transfer';
  title: string;
  amount: number;
  category: string;
  date: string;
  accountId: string;
  accountLabel: string;
  notes?: string;
  receiptImageUri?: string;
  rawExpense?: ExpenseItem;
  rawIncome?: IncomeItem;
  rawTransfer?: TransferRecord;
}

interface LiveTransactionsLedgerCardProps {
  title?: string;
  compactDefaultLimit?: number; // e.g. 6 on Dashboard, undefined for full list
  filterStartDate?: string;
  filterEndDate?: string;
  initialFilterKind?: 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER';
}

export const LiveTransactionsLedgerCard: React.FC<LiveTransactionsLedgerCardProps> = ({
  title = 'Recent Incomes & Expenses (Edit or Reverse Anytime)',
  compactDefaultLimit,
  filterStartDate,
  filterEndDate,
  initialFilterKind = 'ALL',
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const { user } = useAuth();

  const [refreshTick, setRefreshTick] = useState(0);
  const [filterKind, setFilterKind] = useState<'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFER'>(
    initialFilterKind
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllCompact, setShowAllCompact] = useState(false);

  // Inline Edit State (renders right inside the clicked transaction row!)
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Receipt Preview Modal
  const [previewReceiptUri, setPreviewReceiptUri] = useState<string | null>(null);

  useEffect(() => {
    const bump = () => setRefreshTick((k) => k + 1);
    const u1 = subscribeToBalanceUpdates(bump);
    const u2 = CategoryManager.subscribeToCategoryUpdates(bump);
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

  const accounts: BankAccountItem[] = useMemo(() => {
    const _ = refreshTick;
    return TransactionManager.getAccountsWithCash();
  }, [refreshTick]);

  const expenseCategories: FinancialCategory[] = useMemo(() => {
    const _ = refreshTick;
    return CategoryManager.getExpenseCategories();
  }, [refreshTick]);

  const incomeCategories: FinancialCategory[] = useMemo(() => {
    const _ = refreshTick;
    return CategoryManager.getIncomeCategories();
  }, [refreshTick]);

  const unifiedList: UnifiedLedgerItem[] = useMemo(() => {
    const _ = refreshTick;
    const accMap = new Map<string, string>();
    accounts.forEach((a) => accMap.set(a.id, a.bankName));

    const expenses = TransactionManager.getStoredExpenses();
    const incomes = TransactionManager.getStoredIncomes();
    const transfers = TransactionManager.getStoredTransfers();

    const list: UnifiedLedgerItem[] = [];

    incomes.forEach((inc, idx) => {
      const accLabel =
        (inc.accountId && accMap.get(inc.accountId)) ||
        inc.destinationAccount ||
        'Cash in Hand';
      list.push({
        uid: `inc_${inc.id}_${idx}`,
        rawId: inc.id,
        kind: 'income',
        title: inc.title || 'Income Received',
        amount: Number(inc.amount) || 0,
        category: inc.category || 'Income',
        date: inc.date || new Date().toISOString().slice(0, 10),
        accountId: inc.accountId || CASH_IN_HAND_ID,
        accountLabel: accLabel,
        notes: inc.notes,
        receiptImageUri: inc.receiptImageUri,
        rawIncome: inc,
      });
    });

    expenses.forEach((exp, idx) => {
      const accLabel =
        (exp.accountId && accMap.get(exp.accountId)) ||
        exp.paymentMethod ||
        'Cash in Hand';
      list.push({
        uid: `exp_${exp.id}_${idx}`,
        rawId: exp.id,
        kind: 'expense',
        title: exp.title || 'Expense Paid',
        amount: Number(exp.amount) || 0,
        category: exp.category || 'General Expense',
        date: exp.date || new Date().toISOString().slice(0, 10),
        accountId: exp.accountId || CASH_IN_HAND_ID,
        accountLabel: accLabel,
        notes: exp.notes,
        receiptImageUri: exp.receiptImageUri,
        rawExpense: exp,
      });
    });

    transfers.forEach((tr, idx) => {
      list.push({
        uid: `trf_${tr.id}_${idx}`,
        rawId: tr.id,
        kind: 'transfer',
        title:
          tr.type === 'withdrawal'
            ? `Cash Withdrawal (${tr.fromAccountName} → Cash)`
            : `Transfer (${tr.fromAccountName} → ${tr.toAccountName})`,
        amount: Number(tr.amount) || 0,
        category: tr.type === 'withdrawal' ? 'ATM Withdrawal' : 'Account Transfer',
        date: tr.date || new Date().toISOString().slice(0, 10),
        accountId: tr.fromAccountId,
        accountLabel: `${tr.fromAccountName} → ${tr.toAccountName}`,
        notes: tr.notes,
        rawTransfer: tr,
      });
    });

    // Sort newest date first; tie-break by timestamp inside ID if present
    list.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.rawId.localeCompare(a.rawId);
    });

    return list;
  }, [refreshTick, accounts]);

  const dateFilteredList = useMemo(() => {
    return unifiedList.filter((item) => {
      if (filterStartDate && item.date < filterStartDate) return false;
      if (filterEndDate && item.date > filterEndDate) return false;
      return true;
    });
  }, [unifiedList, filterStartDate, filterEndDate]);

  const counts = useMemo(() => {
    let incTotal = 0;
    let expTotal = 0;
    let incCount = 0;
    let expCount = 0;
    let trfCount = 0;
    dateFilteredList.forEach((i) => {
      if (i.kind === 'income') {
        incCount++;
        incTotal += i.amount;
      } else if (i.kind === 'expense') {
        expCount++;
        expTotal += i.amount;
      } else {
        trfCount++;
      }
    });
    return {
      all: dateFilteredList.length,
      incCount,
      expCount,
      trfCount,
      incTotal,
      expTotal,
    };
  }, [dateFilteredList]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = dateFilteredList.filter((item) => {
      if (filterKind === 'INCOME' && item.kind !== 'income') return false;
      if (filterKind === 'EXPENSE' && item.kind !== 'expense') return false;
      if (filterKind === 'TRANSFER' && item.kind !== 'transfer') return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.accountLabel.toLowerCase().includes(q) ||
        item.date.includes(q) ||
        String(item.amount).includes(q) ||
        (item.notes || '').toLowerCase().includes(q)
      );
    });

    if (compactDefaultLimit && !showAllCompact && !q) {
      return matched.slice(0, compactDefaultLimit);
    }
    return matched;
  }, [dateFilteredList, filterKind, searchQuery, compactDefaultLimit, showAllCompact]);

  const handleStartEdit = (item: UnifiedLedgerItem) => {
    if (item.kind === 'transfer') return;
    if (editingUid === item.uid) {
      setEditingUid(null);
      return;
    }
    setEditingUid(item.uid);
    setEditTitle(item.title);
    setEditAmount(String(item.amount));
    setEditCategory(item.category);
    setEditAccountId(item.accountId || accounts[0]?.id || CASH_IN_HAND_ID);
    setEditDate(item.date);
    setEditNotes(item.notes || '');
  };

  const handleSaveInlineEdit = (item: UnifiedLedgerItem) => {
    const parsedAmt = parseFloat(editAmount.replace(/,/g, '')) || 0;
    if (parsedAmt <= 0) {
      showToast('Amount must be greater than 0', 'error');
      return;
    }
    if (!editTitle.trim()) {
      showToast('Please enter a title / description', 'error');
      return;
    }

    if (item.kind === 'expense') {
      const res = TransactionManager.updateExpense(
        item.rawId,
        {
          title: editTitle.trim(),
          amount: parsedAmt,
          category: editCategory.trim() || item.category,
          accountId: editAccountId,
          date: editDate || item.date,
          notes: editNotes.trim() || undefined,
        },
        user?.id || undefined
      );
      if (res.success) {
        showToast(res.message);
        setEditingUid(null);
        setRefreshTick((k) => k + 1);
      }
    } else if (item.kind === 'income') {
      const res = TransactionManager.updateIncome(
        item.rawId,
        {
          title: editTitle.trim(),
          amount: parsedAmt,
          category: editCategory.trim() || item.category,
          accountId: editAccountId,
          date: editDate || item.date,
          notes: editNotes.trim() || undefined,
        },
        user?.id || undefined
      );
      if (res.success) {
        showToast(res.message);
        setEditingUid(null);
        setRefreshTick((k) => k + 1);
      }
    }
  };

  const handleReverseItem = (item: UnifiedLedgerItem) => {
    if (item.kind === 'expense') {
      showAppAlert(
        'Reverse Expense & Return Money?',
        `Reverse "${item.title}" (৳${item.amount.toLocaleString('en-IN')})?\n\n• "Reverse & Return Money" refunds +৳${item.amount.toLocaleString('en-IN')} straight back into ${item.accountLabel} and removes this mistaken entry.\n• "Delete Only" removes the log without changing your ${item.accountLabel} balance.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Only',
            onPress: () => {
              TransactionManager.deleteExpense(item.rawId, false, user?.id || undefined);
              showToast(`Removed "${item.title}" (balance unchanged)`);
              setRefreshTick((k) => k + 1);
            },
          },
          {
            text: '↺ Reverse & Return Money',
            style: 'destructive',
            onPress: () => {
              const res = TransactionManager.reverseExpense(item.rawId, user?.id || undefined);
              if (res.success) {
                showToast(res.message);
                setRefreshTick((k) => k + 1);
              }
            },
          },
        ]
      );
    } else if (item.kind === 'income') {
      showAppAlert(
        'Reverse Income Entry?',
        `Reverse "${item.title}" (+৳${item.amount.toLocaleString('en-IN')})?\n\n• "Reverse Income" deducts ৳${item.amount.toLocaleString('en-IN')} from ${item.accountLabel} and cancels this mistaken income.\n• "Delete Only" removes the log without changing your ${item.accountLabel} balance.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Only',
            onPress: () => {
              TransactionManager.deleteIncome(item.rawId, false, user?.id || undefined);
              showToast(`Removed "${item.title}" (balance unchanged)`);
              setRefreshTick((k) => k + 1);
            },
          },
          {
            text: '↺ Reverse Income',
            style: 'destructive',
            onPress: () => {
              const res = TransactionManager.reverseIncome(item.rawId, user?.id || undefined);
              if (res.success) {
                showToast(res.message);
                setRefreshTick((k) => k + 1);
              }
            },
          },
        ]
      );
    } else {
      showAppAlert(
        'Reverse Transfer / Withdrawal?',
        `Reverse "${item.title}" (৳${item.amount.toLocaleString('en-IN')}) and restore both account balances?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: '↺ Reverse Transfer',
            style: 'destructive',
            onPress: () => {
              const res = TransactionManager.reverseTransfer(item.rawId, user?.id || undefined);
              if (res.success) {
                showToast(res.message);
                setRefreshTick((k) => k + 1);
              }
            },
          },
        ]
      );
    }
  };

  return (
    <GlassCard style={{ width: '100%', marginBottom: 14 }} padding={isMobile ? 14 : 18}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.iconBadge}>
              <Ionicons name="list-outline" size={16} color="#FFFFFF" />
            </View>
            <Text style={styles.eyebrow}>LIVE INCOMES & EXPENSES REGISTER</Text>
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>
            Incomes: <Text style={{ color: '#15803D', fontWeight: '800' }}>+৳{counts.incTotal.toLocaleString('en-IN')}</Text> ({counts.incCount}) • Expenses:{' '}
            <Text style={{ color: '#DC2626', fontWeight: '800' }}>−৳{counts.expTotal.toLocaleString('en-IN')}</Text> ({counts.expCount})
          </Text>
        </View>
      </View>

      {/* Filter Pills + Search */}
      <View style={styles.toolbar}>
        <View style={styles.pillsRow}>
          {(
            [
              { id: 'ALL', label: `All (${counts.all})` },
              { id: 'INCOME', label: `+ Incomes (${counts.incCount})` },
              { id: 'EXPENSE', label: `− Expenses (${counts.expCount})` },
              { id: 'TRANSFER', label: `⇄ Transfers (${counts.trfCount})` },
            ] as const
          ).map((tab) => {
            const active = filterKind === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilterKind(tab.id)}
              >
                <Text style={[styles.filterPillText, active && { color: '#FFFFFF' }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.searchBox, isMobile && { width: '100%' }]}>
          <Ionicons name="search-outline" size={16} color="#475569" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search income or expense..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {!!searchQuery && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Transaction Rows */}
      {visibleItems.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="receipt-outline" size={26} color="#64748B" />
          <Text style={styles.emptyTitle}>No recorded entries in this view yet</Text>
          <Text style={styles.emptySub}>
            As soon as you save an Income or Expense above (or scan an SMS/Receipt), it appears right here with 1-tap Edit and Reverse buttons.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {visibleItems.map((item) => {
            const isEditing = editingUid === item.uid;
            const isIncome = item.kind === 'income';
            const isExpense = item.kind === 'expense';
            const catList = isIncome ? incomeCategories : expenseCategories;

            return (
              <View
                key={item.uid}
                style={[
                  styles.rowCard,
                  isEditing && { borderColor: '#0F172A', borderWidth: 1.5 },
                ]}
              >
                <View style={styles.rowMain}>
                  {/* Left Info */}
                  <View style={{ flex: 1, minWidth: 185 }}>
                    <View style={styles.badgeLine}>
                      <View
                        style={[
                          styles.kindBadge,
                          isIncome
                            ? { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }
                            : isExpense
                            ? { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }
                            : { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
                        ]}
                      >
                        <Text
                          style={[
                            styles.kindBadgeText,
                            {
                              color: isIncome
                                ? '#15803D'
                                : isExpense
                                ? '#B91C1C'
                                : '#1D4ED8',
                            },
                          ]}
                        >
                          {isIncome ? '+ INCOME' : isExpense ? '− EXPENSE' : '⇄ TRANSFER'}
                        </Text>
                      </View>
                      <Text style={styles.dateText}>{item.date}</Text>
                      <View style={styles.accBadge}>
                        <Text style={styles.accBadgeText}>{item.accountLabel}</Text>
                      </View>
                    </View>

                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemMeta}>
                      Category: {item.category}
                      {item.notes ? ` • ${item.notes}` : ''}
                    </Text>

                    {!!item.receiptImageUri && (
                      <TouchableOpacity
                        style={styles.receiptTag}
                        onPress={() => setPreviewReceiptUri(item.receiptImageUri!)}
                      >
                        <Ionicons name="image-outline" size={14} color="#1D4ED8" />
                        <Text style={styles.receiptTagText}>View Attached Snapshot / Slip</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Right Amount + Edit & Reverse Buttons */}
                  <View
                    style={[
                      styles.rightCol,
                      isMobile && {
                        width: '100%',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: 6,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.amountText,
                        {
                          color: isIncome
                            ? '#15803D'
                            : isExpense
                            ? '#DC2626'
                            : '#0F172A',
                        },
                      ]}
                    >
                      {isIncome ? '+' : isExpense ? '−' : '⇄'}৳{' '}
                      {item.amount.toLocaleString('en-IN')}
                    </Text>

                    <View style={styles.actionBtnsRow}>
                      {item.kind !== 'transfer' && (
                        <TouchableOpacity
                          style={[
                            styles.editBtn,
                            isEditing && { backgroundColor: '#0F172A', borderColor: '#0F172A' },
                          ]}
                          onPress={() => handleStartEdit(item)}
                          activeOpacity={0.8}
                        >
                          <Ionicons
                            name={isEditing ? 'close' : 'create-outline'}
                            size={14}
                            color={isEditing ? '#FFFFFF' : '#0F172A'}
                          />
                          <Text
                            style={[
                              styles.editBtnText,
                              isEditing && { color: '#FFFFFF' },
                            ]}
                          >
                            {isEditing ? 'Close' : 'Edit'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        style={styles.reverseBtn}
                        onPress={() => handleReverseItem(item)}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="arrow-undo-outline" size={14} color="#B91C1C" />
                        <Text style={styles.reverseBtnText}>Reverse</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>

                {/* INLINE IN-PLACE EDIT PANEL (No scrolling to top!) */}
                {isEditing && (
                  <View style={styles.inlineEditBox}>
                    <Text style={styles.inlineEditHeading}>
                      Editing {isIncome ? 'Income' : 'Expense'} — Balance Adjusts Automatically
                    </Text>

                    <View style={[styles.editGrid, isMobile && { flexDirection: 'column' }]}>
                      <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.4, minWidth: 0 }}>
                        <Text style={styles.editLabel}>DESCRIPTION / TITLE</Text>
                        <TextInput
                          style={styles.editInput}
                          value={editTitle}
                          onChangeText={setEditTitle}
                          placeholder="Description"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>

                      <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
                        <Text style={styles.editLabel}>AMOUNT (৳)</Text>
                        <TextInput
                          style={styles.editInput}
                          value={editAmount}
                          onChangeText={(v) => setEditAmount(v.replace(/[^0-9.]/g, ''))}
                          keyboardType="numeric"
                          placeholder="Amount"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>

                      <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
                        <Text style={styles.editLabel}>DATE (YYYY-MM-DD)</Text>
                        <TextInput
                          style={styles.editInput}
                          value={editDate}
                          onChangeText={setEditDate}
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>

                    <Text style={styles.editLabel}>ACCOUNT ({isIncome ? 'DEPOSITED TO' : 'PAID FROM'})</Text>
                    <View style={styles.pillsRow}>
                      {accounts.map((acc) => {
                        const sel = editAccountId === acc.id;
                        return (
                          <TouchableOpacity
                            key={acc.id}
                            style={[styles.smallChoiceChip, sel && styles.smallChoiceChipActive]}
                            onPress={() => setEditAccountId(acc.id)}
                          >
                            <Text style={[styles.smallChoiceText, sel && { color: '#FFFFFF' }]}>
                              {acc.bankName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.editLabel}>CATEGORY</Text>
                    <View style={styles.pillsRow}>
                      {catList.slice(0, 10).map((cat) => {
                        const sel = editCategory === cat.name;
                        return (
                          <TouchableOpacity
                            key={cat.id}
                            style={[styles.smallChoiceChip, sel && styles.smallChoiceChipActive]}
                            onPress={() => setEditCategory(cat.name)}
                          >
                            <Text style={[styles.smallChoiceText, sel && { color: '#FFFFFF' }]}>
                              {cat.icon} {cat.name.split('&')[0].trim()}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.editLabel}>NOTES (OPTIONAL)</Text>
                    <TextInput
                      style={styles.editInput}
                      value={editNotes}
                      onChangeText={setEditNotes}
                      placeholder="Optional memo or reference"
                      placeholderTextColor="#94A3B8"
                    />

                    <View style={styles.inlineFooter}>
                      <TouchableOpacity
                        style={styles.cancelEditBtn}
                        onPress={() => setEditingUid(null)}
                      >
                        <Text style={styles.cancelEditBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.saveEditBtn}
                        onPress={() => handleSaveInlineEdit(item)}
                      >
                        <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />
                        <Text style={styles.saveEditBtnText}>Save & Update Balance</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Show All / Collapse Toggle for Dashboard Compact Mode */}
      {compactDefaultLimit && dateFilteredList.length > compactDefaultLimit && !searchQuery && (
        <TouchableOpacity
          style={styles.showMoreBtn}
          onPress={() => setShowAllCompact(!showAllCompact)}
        >
          <Text style={styles.showMoreBtnText}>
            {showAllCompact
              ? 'Show Fewer Recent Entries ↑'
              : `View All ${dateFilteredList.length} Recorded Incomes & Expenses ↓`}
          </Text>
        </TouchableOpacity>
      )}

      {/* Snapshot / Receipt Full-Screen Preview Modal */}
      <Modal
        visible={!!previewReceiptUri}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewReceiptUri(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={styles.previewModal}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0F172A' }}>
                Attached Receipt / Snapshot
              </Text>
              <TouchableOpacity
                onPress={() => setPreviewReceiptUri(null)}
                style={{ padding: 6, backgroundColor: '#F1F5F9', borderRadius: 999 }}
              >
                <Ionicons name="close" size={20} color="#0F172A" />
              </TouchableOpacity>
            </View>
            {!!previewReceiptUri && (
              <Image
                source={{ uri: previewReceiptUri }}
                style={{ width: '100%', height: 380, borderRadius: Radius.md }}
                resizeMode="contain"
              />
            )}
          </View>
        </View>
      </Modal>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  iconBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 17.5,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#334155',
    marginTop: 2,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7.5,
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
    fontWeight: '800',
    color: '#334155',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    minHeight: 40,
    minWidth: 210,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    paddingVertical: 6,
  },
  emptyBox: {
    alignItems: 'center',
    padding: 22,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 6,
  },
  emptySub: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 18,
    maxWidth: 440,
  },
  rowCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  rowMain: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
  },
  badgeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  kindBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  kindBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  dateText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },
  accBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  accBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  itemMeta: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 2,
  },
  receiptTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  receiptTagText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  amountText: {
    fontSize: 16.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  actionBtnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  editBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  reverseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  reverseBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  inlineEditBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    gap: 6,
  },
  inlineEditHeading: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 2,
  },
  editGrid: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  editLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 6,
    marginBottom: 4,
  },
  editInput: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  smallChoiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  smallChoiceChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  smallChoiceText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  inlineFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  cancelEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelEditBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  saveEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: '#0F172A',
  },
  saveEditBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  showMoreBtn: {
    marginTop: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  showMoreBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewOverlay: {
    flex: 1,
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  previewModal: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
});
