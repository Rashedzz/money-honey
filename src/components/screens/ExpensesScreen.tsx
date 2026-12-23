import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  TransactionManager,
  ExpenseItem,
  subscribeToBalanceUpdates,
  CASH_IN_HAND_ID,
} from '../../services/transactionManager';
import { UniversalEntryModal, EntryType } from '../modals/UniversalEntryModal';
import { CategoryManager, FinancialCategory } from '../../services/categoryManager';
import { QuickSmartEntryCard } from '../expenses/QuickSmartEntryCard';
import { LiveTransactionsLedgerCard } from '../expenses/LiveTransactionsLedgerCard';
import { MonetaryIntelligencePanel } from '../intelligence/MonetaryIntelligencePanel';

interface ExpensesScreenProps {
  onOpenCategorySetup?: () => void;
}

export const ExpensesScreen: React.FC<ExpensesScreenProps> = ({ onOpenCategorySetup }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expenses, setExpenses] = useState<ExpenseItem[]>(() =>
    TransactionManager.getStoredExpenses()
  );

  // Modal State for Quick Entry
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<EntryType>('expense');

  // Load and subscribe to real-time updates
  useEffect(() => {
    const refresh = () => {
      setExpenses(TransactionManager.getStoredExpenses());
      setExpenseCategories(CategoryManager.getExpenseCategories());
    };

    refresh();
    const unsubscribe1 = subscribeToBalanceUpdates(refresh);
    const unsubscribe2 = CategoryManager.subscribeToCategoryUpdates(refresh);
    return () => {
      unsubscribe1();
      unsubscribe2();
    };
  }, []);

  const totalExpense = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  const assetExpensesTotal = expenses
    .filter((e) => e.category === 'Asset Expense')
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const householdTotal = expenses
    .filter((e) => e.category === 'Household & Living' || e.category === 'Household')
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const emiTotal = expenses
    .filter((e) => e.category === 'Debt Service EMI' || e.category === 'EMI')
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const personalTotal = expenses
    .filter((e) => e.category === 'Personal / Discretionary' || e.category === 'Personal')
    .reduce((sum, e) => sum + (e.amount || 0), 0);

  const openEntry = (type: EntryType) => {
    setModalType(type);
    setModalVisible(true);
  };

  const handleDeleteExpense = (expense: ExpenseItem) => {
    Alert.alert(
      'Delete Expense',
      `Are you sure you want to delete "${expense.title}" (-৳ ${expense.amount.toLocaleString('en-IN')})?\n\nWould you like to restore this amount back to ${expense.paymentMethod || 'your account'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Only',
          style: 'default',
          onPress: () => {
            TransactionManager.deleteExpense(expense.id, false);
            setExpenses(TransactionManager.getStoredExpenses());
          },
        },
        {
          text: 'Restore & Delete',
          style: 'destructive',
          onPress: () => {
            TransactionManager.deleteExpense(expense.id, true);
            setExpenses(TransactionManager.getStoredExpenses());
          },
        },
      ]
    );
  };

  const handleClearAllExpenses = () => {
    Alert.alert(
      'Reset / Clear Expenses',
      'Are you sure you want to clear all recorded expenses? This will leave your expense log completely clean.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => {
            TransactionManager.saveExpenses([]);
            setExpenses([]);
          },
        },
      ]
    );
  };

  const filtered = expenses.filter((e) => {
    const matchesSearch =
      !searchQuery.trim() ||
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (e.notes && e.notes.toLowerCase().includes(searchQuery.toLowerCase())) ||
      e.paymentMethod.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (e.linkedAssetId && e.linkedAssetId.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (selectedCategory === 'ALL') return true;

    const cLower = (e.category || '').toLowerCase();
    const selLower = selectedCategory.toLowerCase();

    return (
      cLower === selLower ||
      cLower.includes(selLower) ||
      selLower.includes(cLower)
    );
  });

  const selectedCategoryObj = expenseCategories.find(
    (c) => c.name.toLowerCase() === selectedCategory.toLowerCase()
  );
  const selectedCatBudget = selectedCategoryObj?.monthlyBudget || 0;
  const selectedCatSpent = filtered.reduce((s, e) => s + (e.amount || 0), 0);
  const selectedCatVariance = selectedCatBudget - selectedCatSpent;
  const selectedCatPercent = selectedCatBudget > 0 ? Math.round((selectedCatSpent / selectedCatBudget) * 100) : 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* 1. Quick Action Executive Toolbar */}
      <View style={styles.actionRibbon}>
        <TouchableOpacity
          style={styles.primaryActionBtn}
          onPress={() => openEntry('expense')}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.primaryActionBtnText}>Record Expense</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryActionBtn}
          onPress={() => openEntry('income')}
          activeOpacity={0.85}
        >
          <Ionicons name="wallet-outline" size={15} color="#475569" />
          <Text style={styles.secondaryActionBtnText}>+ Add Income</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryActionBtn}
          onPress={() => openEntry('transfer')}
          activeOpacity={0.85}
        >
          <Ionicons name="swap-horizontal-outline" size={15} color="#475569" />
          <Text style={styles.secondaryActionBtnText}>Bank Transfer</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryActionBtn}
          onPress={() => openEntry('withdrawal')}
          activeOpacity={0.85}
        >
          <Ionicons name="cash-outline" size={15} color="#475569" />
          <Text style={styles.secondaryActionBtnText}>Cash Withdrawal</Text>
        </TouchableOpacity>

        {onOpenCategorySetup && (
          <TouchableOpacity
            style={styles.secondaryActionBtn}
            onPress={onOpenCategorySetup}
            activeOpacity={0.85}
          >
            <Ionicons name="pricetags-outline" size={15} color="#475569" />
            <Text style={styles.secondaryActionBtnText}>Category & Budgets</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 1B. Ultra-Fast Smart Expense & Income Entry (Auto-Categorizes As You Type!) */}
      <QuickSmartEntryCard
        defaultKind="expense"
        onSaved={() => setExpenses(TransactionManager.getStoredExpenses())}
        onOpenFullModal={(k) => openEntry(k)}
      />

      {/* 1C. Full Live Incomes & Expenses List with Inline Edit & 1-Tap Reverse */}
      <LiveTransactionsLedgerCard title="All Recorded Incomes & Expenses (Inline Edit & 1-Tap Reverse)" />

      {/* 2. Executive Outflow Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View>
            <Text style={styles.summaryLabel}>TOTAL RECORDED CASH OUTFLOW</Text>
            <Text style={styles.summaryAmount}>
              ৳ {totalExpense.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.summarySub}>
              {expenses.length} Total Expenditures • Automatically Deducted from Bank & Cash Balances
            </Text>
          </View>
        </View>

        {/* 4-Sector Outflow Strip */}
        <View style={styles.strip}>
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>ASSET COSTS</Text>
            <Text style={styles.stripVal}>
              ৳ {assetExpensesTotal.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.stripPct}>
              {totalExpense > 0 ? Math.round((assetExpensesTotal / totalExpense) * 100) : 0}%
            </Text>
          </View>
          <View style={styles.vLine} />
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>HOUSEHOLD</Text>
            <Text style={styles.stripVal}>
              ৳ {householdTotal.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.stripPct}>
              {totalExpense > 0 ? Math.round((householdTotal / totalExpense) * 100) : 0}%
            </Text>
          </View>
          <View style={styles.vLine} />
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>DEBT EMIs</Text>
            <Text style={styles.stripVal}>
              ৳ {emiTotal.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.stripPct}>
              {totalExpense > 0 ? Math.round((emiTotal / totalExpense) * 100) : 0}%
            </Text>
          </View>
          <View style={styles.vLine} />
          <View style={styles.stripCol}>
            <Text style={styles.stripLabel}>PERSONAL & OTHER</Text>
            <Text style={styles.stripVal}>
              ৳ {personalTotal.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.stripPct}>
              {totalExpense > 0 ? Math.round((personalTotal / totalExpense) * 100) : 0}%
            </Text>
          </View>
        </View>
      </View>

      {/* 2B. Smart Category Trend Analysis, Burn Velocity & Monetary Intelligence */}
      <View style={{ marginBottom: Spacing.md }}>
        <MonetaryIntelligencePanel mode="trends_only" />
      </View>

      {/* 3. Search & Filter Bar */}
      <View style={styles.searchFilterContainer}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search expenses by title, note, bank or asset..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterBtn, selectedCategory === 'ALL' && styles.filterBtnActive]}
            onPress={() => setSelectedCategory('ALL')}
          >
            <Text style={[styles.filterBtnText, selectedCategory === 'ALL' && styles.filterBtnTextActive]}>
              All ({expenses.length})
            </Text>
          </TouchableOpacity>

          {expenseCategories.map((cat) => {
            const count = expenses.filter((e) => {
              const cName = (e.category || '').toLowerCase();
              const catName = cat.name.toLowerCase();
              return cName === catName || cName.includes(catName) || catName.includes(cName);
            }).length;
            const isSelected = selectedCategory.toLowerCase() === cat.name.toLowerCase();

            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.filterBtn, isSelected && styles.filterBtnActive]}
                onPress={() => setSelectedCategory(isSelected ? 'ALL' : cat.name)}
              >
                <Text style={[styles.filterBtnText, isSelected && styles.filterBtnTextActive]}>
                  {cat.icon} {cat.name} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}

          {expenses.length > 0 && (
            <TouchableOpacity
              style={styles.clearAllBtn}
              onPress={handleClearAllExpenses}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={13} color="#EF4444" />
              <Text style={styles.clearAllBtnText}>Clear All</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Selected Category Monthly Budget Variance Strip */}
        {selectedCategory !== 'ALL' && selectedCategoryObj && (
          <View style={styles.categoryBudgetCard}>
            <View style={styles.categoryBudgetTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 18 }}>{selectedCategoryObj.icon}</Text>
                <View>
                  <Text style={styles.categoryBudgetName}>{selectedCategoryObj.name} Budget</Text>
                  <Text style={styles.categoryBudgetSub}>
                    Ceiling: ৳ {selectedCatBudget.toLocaleString('en-IN')} • Spent: ৳ {selectedCatSpent.toLocaleString('en-IN')} ({selectedCatPercent}%)
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text
                  style={[
                    styles.categoryBudgetRemaining,
                    { color: selectedCatVariance >= 0 ? '#10B981' : '#EF4444' },
                  ]}
                >
                  {selectedCatVariance >= 0 ? '+' : ''}৳ {selectedCatVariance.toLocaleString('en-IN')}
                </Text>
                <Text style={styles.categoryBudgetStatus}>
                  {selectedCatVariance >= 0 ? 'Remaining Budget' : 'Over Budget!'}
                </Text>
              </View>
            </View>
            <View style={styles.categoryBudgetProgressTrack}>
              <View
                style={[
                  styles.categoryBudgetProgressFill,
                  {
                    width: `${Math.min(100, selectedCatPercent)}%`,
                    backgroundColor:
                      selectedCatPercent > 100
                        ? '#EF4444'
                        : selectedCatPercent >= 80
                        ? '#F59E0B'
                        : '#10B981',
                  },
                ]}
              />
            </View>
          </View>
        )}
      </View>

      {/* 4. Expenses List or Clean Slate Empty State */}
      {filtered.length === 0 ? (
        <GlassCard style={styles.emptyCard} padding={32}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="receipt-outline" size={44} color="#0284C7" />
          </View>
          <Text style={styles.emptyTitle}>
            {searchQuery ? 'No Matching Expenses Found' : 'No Expenses Recorded Yet'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {searchQuery
              ? 'Try modifying your search or clearing the category filter.'
              : 'Keep track of regular living costs, flat maintenance, or bills. Every expense logged automatically deducts from your bank account or cash in hand.'}
          </Text>
          <TouchableOpacity
            style={styles.emptyAddBtn}
            onPress={() => openEntry('expense')}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle" size={18} color="#FFFFFF" />
            <Text style={styles.emptyAddBtnText}>+ Record Your First Expense</Text>
          </TouchableOpacity>
        </GlassCard>
      ) : (
        <View style={styles.list}>
          {filtered.map((item) => {
            const isCash =
              item.paymentMethod === 'Cash in Hand' ||
              item.paymentMethod === 'Physical Cash' ||
              item.accountId === CASH_IN_HAND_ID;

            return (
              <GlassCard key={item.id} style={styles.card} padding={14}>
                <View style={styles.row}>
                  <View style={styles.leftCol}>
                    <View style={styles.titleRow}>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      {item.linkedAssetId && (
                        <View style={styles.assetBadge}>
                          <Text style={styles.assetBadgeText}>🔗 Asset: {item.linkedAssetId}</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.badgeRow}>
                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeText}>{item.category}</Text>
                      </View>

                      <View
                        style={[
                          styles.sourceBadge,
                          isCash && { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
                        ]}
                      >
                        <Ionicons
                          name={isCash ? 'cash' : 'card'}
                          size={12}
                          color={isCash ? '#059669' : '#0284C7'}
                        />
                        <Text
                          style={[
                            styles.sourceBadgeText,
                            isCash && { color: '#059669' },
                          ]}
                        >
                          {item.paymentMethod || 'Paid Account'}
                        </Text>
                      </View>

                      <Text style={styles.dateText}>📅 {item.date}</Text>
                    </View>

                    {item.notes && <Text style={styles.notesText}>Note: {item.notes}</Text>}
                  </View>

                  <View style={styles.rightCol}>
                    <Text style={styles.amountText}>
                      -৳ {item.amount.toLocaleString('en-IN')}
                    </Text>
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteExpense(item)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  </View>
                </View>
              </GlassCard>
            );
          })}
        </View>
      )}

      {/* Universal Modal */}
      <UniversalEntryModal
        visible={modalVisible}
        initialType={modalType}
        onClose={() => setModalVisible(false)}
        onSave={() => {
          setExpenses(TransactionManager.getStoredExpenses());
        }}
        onOpenCategorySetup={onOpenCategorySetup}
      />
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
  actionRibbon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.md,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  primaryActionBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    borderRadius: Radius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1,
  },
  secondaryActionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  summaryTop: {
    marginBottom: Spacing.md,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  summaryAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 3,
    letterSpacing: -0.5,
  },
  summarySub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  stripCol: {
    flex: 1,
    minWidth: 100,
    alignItems: 'center',
  },
  vLine: {
    width: 1,
    height: 32,
    backgroundColor: '#F1F5F9',
  },
  stripLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  stripVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  stripPct: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 1,
  },
  searchFilterContainer: {
    marginBottom: Spacing.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#0F172A',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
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
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginLeft: 'auto',
  },
  clearAllBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  categoryBudgetCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryBudgetTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryBudgetName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  categoryBudgetSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  categoryBudgetRemaining: {
    fontSize: 15,
    fontWeight: '900',
  },
  categoryBudgetStatus: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  categoryBudgetProgressTrack: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  categoryBudgetProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  list: {
    gap: 10,
  },
  card: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  leftCol: {
    flex: 1,
    paddingRight: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  assetBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  assetBadgeText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  categoryBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryBadgeText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700',
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sourceBadgeText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '700',
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  notesText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
    fontStyle: 'italic',
  },
  rightCol: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  amountText: {
    fontSize: 17,
    fontWeight: '900',
    color: '#DC2626',
  },
  deleteBtn: {
    padding: 6,
    borderRadius: Radius.sm,
    backgroundColor: '#F8FAFC',
    marginTop: 6,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    textAlign: 'center',
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 420,
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EF4444',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radius.md,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  emptyAddBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
