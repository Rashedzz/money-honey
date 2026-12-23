/**
 * QuickenRegisterScreen.tsx
 * All Transactions & Passbook Register Workstation (Mobile & Laptop Optimized).
 * Features:
 * - True 2D Horizontal + Vertical scrolling on mobile with ◀ / ▶ scroll controls + visible scrollbar
 * - 1-Tap switch between Full Table View (Swipe ↔) and Mobile Card View
 * - Full multi-account or single-account passbook view with Running Balance
 * - Date Range filters (All, Today, This Month, Last Month), Type filters, and Instant Search
 * - Inline In-Place Edit & 1-Tap Reverse (atomically refunds expenses / reverses incomes & transfers)
 * - 1-Tap Reconciliation toggle, CSV Export, and Print
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../../theme';
import {
  TransactionManager,
  BankAccountItem,
  subscribeToBalanceUpdates,
  CASH_IN_HAND_ID,
} from '../../services/transactionManager';
import { CategoryManager } from '../../services/categoryManager';
import { showAppAlert, showToast } from '../shared/GlobalDialogHost';
import { useAuth } from '../../auth/AuthContext';

export interface QuickenTransactionRow {
  id: string;
  rawId: string;
  sourceKind: 'expense' | 'income' | 'transfer';
  date: string; // YYYY-MM-DD
  accountId: string;
  accountName: string;
  accountColor: string;
  payee: string;
  category: string;
  memo?: string;
  type: 'debit' | 'credit';
  amount: number;
  isCleared: boolean;
  runningBalance?: number;
}

type DateFilterMode = 'all' | 'today' | 'this_month' | 'last_month';

interface QuickenRegisterScreenProps {
  initialAccountId?: string;
  onOpenNewTransaction?: () => void;
  onOpenCategorySetup?: () => void;
}

export const QuickenRegisterScreen: React.FC<QuickenRegisterScreenProps> = ({
  initialAccountId = 'all',
  onOpenNewTransaction,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const { user } = useAuth();

  const tableHorizRef = useRef<ScrollView>(null);
  const [horizScrollX, setHorizScrollX] = useState(0);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(initialAccountId);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'debit' | 'credit' | 'uncleared'>('all');
  const [dateFilter, setDateFilter] = useState<DateFilterMode>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Inline Edit State
  const [editingRow, setEditingRow] = useState<QuickenTransactionRow | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editMemo, setEditMemo] = useState('');

  const [clearedMap, setClearedMap] = useState<Record<string, boolean>>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem('mh_quicken_cleared_txs');
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {}
    return {};
  });
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (initialAccountId) {
      setSelectedAccountId(initialAccountId);
    }
  }, [initialAccountId]);

  useEffect(() => {
    const unsub = subscribeToBalanceUpdates(() => {
      setRefreshKey((k) => k + 1);
    });
    return () => unsub();
  }, []);

  const accounts = useMemo(() => {
    const _ = refreshKey;
    return TransactionManager.getAccountsWithCash();
  }, [refreshKey]);

  const expenseCategories = useMemo(() => {
    const _ = refreshKey;
    return CategoryManager.getExpenseCategories();
  }, [refreshKey]);

  const incomeCategories = useMemo(() => {
    const _ = refreshKey;
    return CategoryManager.getIncomeCategories();
  }, [refreshKey]);

  const allRows: QuickenTransactionRow[] = useMemo(() => {
    const _ = refreshKey;
    const list: QuickenTransactionRow[] = [];

    const expenses = TransactionManager.getStoredExpenses();
    const incomes = TransactionManager.getStoredIncomes();
    const transfers = TransactionManager.getStoredTransfers();

    const accMap = new Map<string, BankAccountItem>();
    accounts.forEach((a) => accMap.set(a.id, a));

    expenses.forEach((exp) => {
      const acc = accMap.get(exp.accountId || '') || {
        bankName: exp.paymentMethod || 'Cash in Hand',
        color: '#DC2626',
      };
      list.push({
        id: `exp_${exp.id}`,
        rawId: exp.id,
        sourceKind: 'expense',
        date: exp.date || new Date().toISOString().split('T')[0],
        accountId: exp.accountId || CASH_IN_HAND_ID,
        accountName: acc.bankName,
        accountColor: acc.color || '#DC2626',
        payee: exp.title || 'Expense Outflow',
        category: exp.category || 'General Expense',
        memo: exp.notes || (exp.paymentMethod ? `Via ${exp.paymentMethod}` : ''),
        type: 'debit',
        amount: Number(exp.amount) || 0,
        isCleared: clearedMap[`exp_${exp.id}`] ?? true,
      });
    });

    incomes.forEach((inc) => {
      const acc = accMap.get(inc.accountId || inc.destinationAccount || '') || {
        bankName: inc.destinationAccount || 'Liquid Account',
        color: '#16A34A',
      };
      list.push({
        id: `inc_${inc.id}`,
        rawId: inc.id,
        sourceKind: 'income',
        date: inc.date || new Date().toISOString().split('T')[0],
        accountId: inc.accountId || CASH_IN_HAND_ID,
        accountName: acc.bankName,
        accountColor: acc.color || '#16A34A',
        payee: inc.title || 'Income Credit',
        category: inc.category || 'Salary / Revenue',
        memo: inc.notes || '',
        type: 'credit',
        amount: Number(inc.amount) || 0,
        isCleared: clearedMap[`inc_${inc.id}`] ?? true,
      });
    });

    transfers.forEach((tr) => {
      list.push({
        id: `tr_from_${tr.id}`,
        rawId: tr.id,
        sourceKind: 'transfer',
        date: tr.date || new Date().toISOString().split('T')[0],
        accountId: tr.fromAccountId,
        accountName: tr.fromAccountName || 'Source Account',
        accountColor: '#6366F1',
        payee: `Transfer to ${tr.toAccountName}`,
        category: tr.type === 'withdrawal' ? 'Cash Withdrawal' : 'Internal Transfer',
        memo: tr.notes || (tr.fee ? `Fee: ৳${tr.fee}` : ''),
        type: 'debit',
        amount: Number(tr.amount) || 0,
        isCleared: clearedMap[`tr_from_${tr.id}`] ?? true,
      });

      list.push({
        id: `tr_to_${tr.id}`,
        rawId: tr.id,
        sourceKind: 'transfer',
        date: tr.date || new Date().toISOString().split('T')[0],
        accountId: tr.toAccountId,
        accountName: tr.toAccountName || 'Dest Account',
        accountColor: '#6366F1',
        payee: `Transfer from ${tr.fromAccountName}`,
        category: tr.type === 'withdrawal' ? 'Cash Withdrawal' : 'Internal Transfer',
        memo: tr.notes || '',
        type: 'credit',
        amount: Number(tr.amount) || 0,
        isCleared: clearedMap[`tr_to_${tr.id}`] ?? true,
      });
    });

    list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let running = 0;
    list.forEach((row) => {
      if (row.type === 'credit') running += row.amount;
      else running -= row.amount;
      row.runningBalance = running;
    });

    return list.reverse();
  }, [accounts, clearedMap, refreshKey]);

  const filteredRows = useMemo(() => {
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const thisMonthPrefix = todayIso.slice(0, 7);
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    return allRows.filter((row) => {
      if (selectedAccountId !== 'all' && row.accountId !== selectedAccountId) {
        return false;
      }
      if (dateFilter === 'today' && row.date !== todayIso) return false;
      if (dateFilter === 'this_month' && !row.date.startsWith(thisMonthPrefix)) return false;
      if (dateFilter === 'last_month' && !row.date.startsWith(lastMonthPrefix)) return false;

      if (typeFilter === 'debit' && row.type !== 'debit') return false;
      if (typeFilter === 'credit' && row.type !== 'credit') return false;
      if (typeFilter === 'uncleared' && row.isCleared) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          row.payee.toLowerCase().includes(q) ||
          row.category.toLowerCase().includes(q) ||
          (row.memo || '').toLowerCase().includes(q) ||
          String(row.amount).includes(q) ||
          row.accountName.toLowerCase().includes(q) ||
          row.date.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [allRows, selectedAccountId, dateFilter, typeFilter, searchQuery]);

  const handleToggleCleared = (id: string) => {
    setClearedMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('mh_quicken_cleared_txs', JSON.stringify(next));
        }
      } catch (e) {}
      return next;
    });
  };

  const handleReconcileAll = () => {
    setClearedMap((prev) => {
      const next = { ...prev };
      filteredRows.forEach((row) => {
        next[row.id] = true;
      });
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('mh_quicken_cleared_txs', JSON.stringify(next));
        }
      } catch (e) {}
      return next;
    });
    showToast(`Marked ${filteredRows.length} transactions as Cleared`);
  };

  const handleStartEdit = (row: QuickenTransactionRow) => {
    if (row.sourceKind === 'transfer') {
      showToast('Transfers cannot be edited inline — use ↺ Reverse instead.', 'info');
      return;
    }
    if (editingRow?.id === row.id) {
      setEditingRow(null);
      return;
    }
    setEditingRow(row);
    setEditTitle(row.payee);
    setEditAmount(String(row.amount));
    setEditDate(row.date);
    setEditCategory(row.category);
    setEditAccountId(row.accountId || accounts[0]?.id || CASH_IN_HAND_ID);
    setEditMemo(row.memo || '');
  };

  const handleSaveEdit = () => {
    if (!editingRow) return;
    const amt = parseFloat(editAmount.replace(/,/g, '')) || 0;
    if (amt <= 0 || !editTitle.trim()) {
      showToast('Enter a valid description and amount (> 0).', 'error');
      return;
    }
    if (editingRow.sourceKind === 'expense') {
      const res = TransactionManager.updateExpense(
        editingRow.rawId,
        {
          title: editTitle.trim(),
          amount: amt,
          date: editDate || editingRow.date,
          category: editCategory || editingRow.category,
          accountId: editAccountId,
          notes: editMemo.trim() || undefined,
        },
        user?.id || undefined
      );
      if (res.success) showToast(res.message);
    } else if (editingRow.sourceKind === 'income') {
      const res = TransactionManager.updateIncome(
        editingRow.rawId,
        {
          title: editTitle.trim(),
          amount: amt,
          date: editDate || editingRow.date,
          category: editCategory || editingRow.category,
          accountId: editAccountId,
          notes: editMemo.trim() || undefined,
        },
        user?.id || undefined
      );
      if (res.success) showToast(res.message);
    }
    setEditingRow(null);
    setRefreshKey((k) => k + 1);
  };

  const handleReverseRow = (row: QuickenTransactionRow) => {
    showAppAlert(
      'Reverse This Transaction?',
      `Reverse "${row.payee}" (৳${row.amount.toLocaleString('en-IN')}) and restore ${row.accountName} balance automatically?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: '↺ Reverse & Restore Balance',
          style: 'destructive',
          onPress: () => {
            if (row.sourceKind === 'expense') {
              const res = TransactionManager.reverseExpense(row.rawId, user?.id || undefined);
              if (res.success) showToast(res.message);
            } else if (row.sourceKind === 'income') {
              const res = TransactionManager.reverseIncome(row.rawId, user?.id || undefined);
              if (res.success) showToast(res.message);
            } else {
              const res = TransactionManager.reverseTransfer(row.rawId, user?.id || undefined);
              if (res.success) showToast(res.message);
            }
            if (editingRow?.id === row.id) setEditingRow(null);
            setRefreshKey((k) => k + 1);
          },
        },
      ]
    );
  };

  const scrollTableHorizontal = (delta: number) => {
    const nextX = Math.max(0, horizScrollX + delta);
    tableHorizRef.current?.scrollTo({ x: nextX, animated: true });
    setHorizScrollX(nextX);
  };

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
  const totalClearedBalance = filteredRows
    .filter((r) => r.isCleared)
    .reduce((sum, r) => sum + (r.type === 'credit' ? r.amount : -r.amount), 0);
  const totalDeposits = filteredRows
    .filter((r) => r.type === 'credit')
    .reduce((s, r) => s + r.amount, 0);
  const totalPayments = filteredRows
    .filter((r) => r.type === 'debit')
    .reduce((s, r) => s + r.amount, 0);

  const unclearedCount = filteredRows.filter((r) => !r.isCleared).length;
  const unclearedSum = filteredRows
    .filter((r) => !r.isCleared)
    .reduce((sum, r) => sum + (r.type === 'credit' ? r.amount : -r.amount), 0);

  const handleExportCsv = () => {
    if (typeof window === 'undefined') return;
    const headers = [
      'Date',
      'Account',
      'Cleared',
      'Payee / Description',
      'Category',
      'Memo',
      'Payment (Debit)',
      'Deposit (Credit)',
      'Balance',
    ];
    const rows = filteredRows.map((r) => [
      r.date,
      `"${r.accountName}"`,
      r.isCleared ? 'Y' : 'N',
      `"${r.payee.replace(/"/g, '""')}"`,
      `"${r.category}"`,
      `"${(r.memo || '').replace(/"/g, '""')}"`,
      r.type === 'debit' ? r.amount : '',
      r.type === 'credit' ? r.amount : '',
      r.runningBalance ?? '',
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `All_Transactions_${selectedAccountId}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Transactions CSV downloaded');
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && window.print) {
      window.print();
    }
  };

  // Fixed table width ensures clean horizontal scrolling on mobile without ever squashing right-side columns!
  const tableMinWidth = selectedAccountId === 'all' ? 1180 : 1050;

  return (
    <ScrollView
      style={styles.screenScroll}
      contentContainerStyle={[
        styles.container,
        isMobile && { padding: 12, paddingBottom: 110 },
      ]}
      showsVerticalScrollIndicator={true}
    >
      {Platform.OS === 'web' && (
        // @ts-ignore
        <style
          dangerouslySetInnerHTML={{
            __html: `
              .mh-register-hscroll::-webkit-scrollbar {
                height: 10px;
                width: 8px;
              }
              .mh-register-hscroll::-webkit-scrollbar-track {
                background: #E2E8F0;
                border-radius: 6px;
              }
              .mh-register-hscroll::-webkit-scrollbar-thumb {
                background: #475569;
                border-radius: 6px;
              }
              .mh-register-hscroll {
                overflow-x: auto !important;
                -webkit-overflow-scrolling: touch;
                scrollbar-width: thin;
                scrollbar-color: #475569 #E2E8F0;
              }
            `,
          }}
        />
      )}

      {/* 1. Top Toolbar */}
      <View style={styles.toolbar}>
        <View style={styles.toolbarLeft}>
          <View style={styles.quickenLogoBadge}>
            <Ionicons name="receipt-outline" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={styles.registerTitle}>ALL TRANSACTIONS & PASSBOOK</Text>
            <Text style={styles.registerSubtitle}>
              {selectedAccountId === 'all'
                ? `All Accounts Combined (${filteredRows.length} entries)`
                : `${selectedAccount?.bankName || 'Account'} Register (${filteredRows.length} entries)`}
            </Text>
          </View>
        </View>

        <View style={styles.toolbarActions}>
          {onOpenNewTransaction && (
            <TouchableOpacity
              style={[styles.toolBtn, styles.primaryBtn]}
              onPress={onOpenNewTransaction}
              activeOpacity={0.85}
            >
              <Ionicons name="add-circle" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>+ Transaction</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.toolBtn} onPress={handleReconcileAll} activeOpacity={0.8}>
            <Ionicons name="checkmark-done" size={15} color="#15803D" />
            <Text style={styles.toolBtnText}>Reconcile</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.toolBtn} onPress={handleExportCsv} activeOpacity={0.8}>
            <Ionicons name="download-outline" size={15} color="#0F172A" />
            <Text style={styles.toolBtnText}>CSV</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.toolBtn} onPress={handlePrint} activeOpacity={0.8}>
            <Ionicons name="print-outline" size={15} color="#0F172A" />
            <Text style={styles.toolBtnText}>Print</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Account Selector Tabs */}
      <View style={styles.accountStrip}>
        <TouchableOpacity
          style={[styles.accountTab, selectedAccountId === 'all' && styles.accountTabActive]}
          onPress={() => setSelectedAccountId('all')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.accountTabText,
              selectedAccountId === 'all' && styles.accountTabTextActive,
            ]}
          >
            All Accounts
          </Text>
          <View style={styles.accountBadgeCount}>
            <Text style={styles.accountBadgeCountText}>{allRows.length}</Text>
          </View>
        </TouchableOpacity>

        {accounts.map((acc) => {
          const isSelected = selectedAccountId === acc.id;
          return (
            <TouchableOpacity
              key={acc.id}
              style={[
                styles.accountTab,
                isSelected && styles.accountTabActive,
                { borderLeftColor: acc.color || '#0F172A', borderLeftWidth: 3 },
              ]}
              onPress={() => setSelectedAccountId(acc.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.accountTabText, isSelected && styles.accountTabTextActive]}>
                {acc.bankName}
              </Text>
              <Text style={[styles.accountTabBal, isSelected && { color: '#FFFFFF' }]}>
                ৳ {acc.currentBalance.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 3. Search + Date + Type + View Mode Ribbon */}
      <View style={styles.filterRibbon}>
        <View style={[styles.searchBox, isMobile && { width: '100%', minWidth: 0 }]}>
          <Ionicons name="search-outline" size={16} color="#475569" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search payee, category, memo, or amount..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        {/* View Mode Switcher: Swipe Table vs Mobile Cards */}
        <View style={styles.viewModeWrap}>
          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'table' && styles.viewModeBtnActive]}
            onPress={() => setViewMode('table')}
          >
            <Ionicons
              name="grid-outline"
              size={14}
              color={viewMode === 'table' ? '#FFFFFF' : '#334155'}
            />
            <Text style={[styles.viewModeText, viewMode === 'table' && { color: '#FFFFFF' }]}>
              Table (Swipe ↔)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewModeBtn, viewMode === 'cards' && styles.viewModeBtnActive]}
            onPress={() => setViewMode('cards')}
          >
            <Ionicons
              name="list-outline"
              size={14}
              color={viewMode === 'cards' ? '#FFFFFF' : '#334155'}
            />
            <Text style={[styles.viewModeText, viewMode === 'cards' && { color: '#FFFFFF' }]}>
              Mobile Cards
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Date & Type Filter Pills */}
      <View style={styles.subFiltersRow}>
        <View style={styles.typeFilterGroup}>
          {(
            [
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
            ] as const
          ).map((df) => (
            <TouchableOpacity
              key={df.id}
              style={[styles.typePill, dateFilter === df.id && styles.typePillActive]}
              onPress={() => setDateFilter(df.id)}
            >
              <Text style={[styles.typePillText, dateFilter === df.id && styles.typePillTextActive]}>
                {df.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.typeFilterGroup}>
          <TouchableOpacity
            style={[styles.typePill, typeFilter === 'all' && styles.typePillActive]}
            onPress={() => setTypeFilter('all')}
          >
            <Text style={[styles.typePillText, typeFilter === 'all' && styles.typePillTextActive]}>
              All ({allRows.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typePill, typeFilter === 'debit' && styles.typePillActive]}
            onPress={() => setTypeFilter('debit')}
          >
            <Text style={[styles.typePillText, typeFilter === 'debit' && styles.typePillTextActive]}>
              Payments (−)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typePill, typeFilter === 'credit' && styles.typePillActive]}
            onPress={() => setTypeFilter('credit')}
          >
            <Text style={[styles.typePillText, typeFilter === 'credit' && styles.typePillTextActive]}>
              Deposits (+)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typePill, typeFilter === 'uncleared' && styles.typePillActive]}
            onPress={() => setTypeFilter('uncleared')}
          >
            <Text
              style={[styles.typePillText, typeFilter === 'uncleared' && styles.typePillTextActive]}
            >
              Uncleared ({allRows.filter((r) => !r.isCleared).length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Inline Edit Panel (When user clicks Edit on any row in Table or Card mode) */}
      {editingRow && (
        <View style={styles.inlineEditPanel}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <Text style={styles.inlineEditTitle}>
              ✏️ Editing {editingRow.sourceKind === 'income' ? 'Income' : 'Expense'}: "{editingRow.payee}"
            </Text>
            <TouchableOpacity onPress={() => setEditingRow(null)}>
              <Ionicons name="close-circle" size={22} color="#475569" />
            </TouchableOpacity>
          </View>

          <View style={[styles.editRowGrid, isMobile && { flexDirection: 'column' }]}>
            <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.5, minWidth: 0 }}>
              <Text style={styles.editLbl}>PAYEE / DESCRIPTION</Text>
              <TextInput
                style={styles.editInput}
                value={editTitle}
                onChangeText={setEditTitle}
                placeholder="Description"
                placeholderTextColor="#94A3B8"
              />
            </View>
            <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
              <Text style={styles.editLbl}>AMOUNT (৳)</Text>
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
              <Text style={styles.editLbl}>DATE (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.editInput}
                value={editDate}
                onChangeText={setEditDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
              />
            </View>
          </View>

          <Text style={styles.editLbl}>ACCOUNT</Text>
          <View style={styles.typeFilterGroup}>
            {accounts.map((acc) => {
              const sel = editAccountId === acc.id;
              return (
                <TouchableOpacity
                  key={acc.id}
                  style={[styles.typePill, sel && styles.typePillActive]}
                  onPress={() => setEditAccountId(acc.id)}
                >
                  <Text style={[styles.typePillText, sel && styles.typePillTextActive]}>
                    {acc.bankName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.editLbl}>CATEGORY</Text>
          <View style={styles.typeFilterGroup}>
            {(editingRow.sourceKind === 'income' ? incomeCategories : expenseCategories)
              .slice(0, 10)
              .map((cat) => {
                const sel = editCategory === cat.name;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.typePill, sel && styles.typePillActive]}
                    onPress={() => setEditCategory(cat.name)}
                  >
                    <Text style={[styles.typePillText, sel && styles.typePillTextActive]}>
                      {cat.icon} {cat.name.split('&')[0].trim()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
            <TouchableOpacity style={styles.toolBtn} onPress={() => setEditingRow(null)}>
              <Text style={styles.toolBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.toolBtn, styles.primaryBtn]} onPress={handleSaveEdit}>
              <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Save & Adjust Balance</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 4A. FULL PASSBOOK TABLE VIEW WITH TRUE 2D HORIZONTAL + VERTICAL SCROLL */}
      {viewMode === 'table' && (
        <View style={styles.registerTableCard}>
          {/* Mobile & Desktop Left/Right Scroll Helper Strip */}
          <View style={styles.scrollHintBar}>
            <Text style={styles.scrollHintText}>
              ↔ Swipe left / right to view Payment, Deposit, Balance, Edit & Reverse
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TouchableOpacity
                style={styles.scrollArrowBtn}
                onPress={() => scrollTableHorizontal(-260)}
                activeOpacity={0.8}
              >
                <Ionicons name="chevron-back" size={15} color="#0F172A" />
                <Text style={styles.scrollArrowText}>Left</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.scrollArrowBtn}
                onPress={() => scrollTableHorizontal(260)}
                activeOpacity={0.8}
              >
                <Text style={styles.scrollArrowText}>Right</Text>
                <Ionicons name="chevron-forward" size={15} color="#0F172A" />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            ref={tableHorizRef}
            horizontal
            showsHorizontalScrollIndicator={true}
            nestedScrollEnabled={true}
            scrollEventThrottle={16}
            onScroll={(e) => setHorizScrollX(e.nativeEvent.contentOffset.x)}
            style={styles.horizScrollContainer}
            // @ts-ignore web scrollbar styling
            className="mh-register-hscroll"
            contentContainerStyle={{ minWidth: tableMinWidth }}
          >
            <View style={{ width: tableMinWidth }}>
              {/* Table Column Headers */}
              <View style={styles.tableHeaderRow}>
                <Text style={[styles.th, { width: 96 }]}>Date</Text>
                <Text style={[styles.th, { width: 38, textAlign: 'center' }]}>Clr</Text>
                {selectedAccountId === 'all' && (
                  <Text style={[styles.th, { width: 126 }]}>Account</Text>
                )}
                <Text style={[styles.th, { width: 195 }]}>Payee / Description</Text>
                <Text style={[styles.th, { width: 145 }]}>Category</Text>
                <Text style={[styles.th, { width: 115 }]}>Memo / Ref</Text>
                <Text style={[styles.th, { width: 108, textAlign: 'right' }]}>Payment (−)</Text>
                <Text style={[styles.th, { width: 108, textAlign: 'right' }]}>Deposit (+)</Text>
                <Text style={[styles.th, { width: 114, textAlign: 'right' }]}>Balance</Text>
                <Text style={[styles.th, { width: 125, textAlign: 'center' }]}>Edit / Reverse</Text>
              </View>

              {/* Vertical Rows Container */}
              <ScrollView
                style={styles.tableBody}
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
              >
                {filteredRows.length === 0 ? (
                  <View style={styles.emptyTable}>
                    <Text style={{ fontSize: 30 }}>📖</Text>
                    <Text style={styles.emptyTableTitle}>No Register Records Found</Text>
                    <Text style={styles.emptyTableSub}>
                      Try changing your date/search filter or tap "+ Transaction" to record an entry.
                    </Text>
                  </View>
                ) : (
                  filteredRows.map((row, idx) => {
                    const isDebit = row.type === 'debit';
                    const isEven = idx % 2 === 0;

                    return (
                      <View
                        key={row.id}
                        style={[
                          styles.tableRow,
                          isEven ? styles.tableRowEven : styles.tableRowOdd,
                          !row.isCleared && styles.tableRowUncleared,
                        ]}
                      >
                        <Text style={[styles.td, { width: 96, fontWeight: '700', color: '#0F172A' }]}>
                          {row.date}
                        </Text>

                        <View style={{ width: 38, alignItems: 'center' }}>
                          <TouchableOpacity
                            style={[styles.clrBox, row.isCleared && styles.clrBoxChecked]}
                            onPress={() => handleToggleCleared(row.id)}
                            activeOpacity={0.7}
                          >
                            {row.isCleared ? (
                              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            ) : (
                              <Text style={styles.clrText}>U</Text>
                            )}
                          </TouchableOpacity>
                        </View>

                        {selectedAccountId === 'all' && (
                          <View
                            style={[
                              styles.accountPill,
                              { width: 126, borderColor: `${row.accountColor}55` },
                            ]}
                          >
                            <View
                              style={[styles.accountDot, { backgroundColor: row.accountColor }]}
                            />
                            <Text style={styles.accountPillText} numberOfLines={1}>
                              {row.accountName}
                            </Text>
                          </View>
                        )}

                        <View style={{ width: 195 }}>
                          <Text style={styles.payeeText} numberOfLines={1}>
                            {row.payee}
                          </Text>
                        </View>

                        <View style={[styles.categoryPill, { width: 145 }]}>
                          <Text style={styles.categoryPillText} numberOfLines={1}>
                            {row.category}
                          </Text>
                        </View>

                        <View style={{ width: 115 }}>
                          <Text style={styles.memoText} numberOfLines={1}>
                            {row.memo || '—'}
                          </Text>
                        </View>

                        <Text
                          style={[
                            styles.td,
                            styles.paymentText,
                            { width: 108, textAlign: 'right' },
                          ]}
                        >
                          {isDebit ? `৳ ${row.amount.toLocaleString('en-IN')}` : '—'}
                        </Text>

                        <Text
                          style={[
                            styles.td,
                            styles.depositText,
                            { width: 108, textAlign: 'right' },
                          ]}
                        >
                          {!isDebit ? `৳ ${row.amount.toLocaleString('en-IN')}` : '—'}
                        </Text>

                        <Text
                          style={[
                            styles.td,
                            styles.balanceText,
                            { width: 114, textAlign: 'right' },
                          ]}
                        >
                          {row.runningBalance !== undefined
                            ? `৳ ${row.runningBalance.toLocaleString('en-IN')}`
                            : '—'}
                        </Text>

                        <View
                          style={{
                            width: 125,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                          }}
                        >
                          {row.sourceKind !== 'transfer' && (
                            <TouchableOpacity
                              style={styles.rowEditBtn}
                              onPress={() => handleStartEdit(row)}
                            >
                              <Ionicons name="create-outline" size={14} color="#0F172A" />
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            style={styles.rowReverseBtn}
                            onPress={() => handleReverseRow(row)}
                          >
                            <Text style={styles.rowReverseBtnText}>↺ Reverse</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </ScrollView>
        </View>
      )}

      {/* 4B. MOBILE-FRIENDLY CARD VIEW (ZERO HORIZONTAL SCROLL NEEDED) */}
      {viewMode === 'cards' && (
        <View style={{ gap: 8 }}>
          {filteredRows.length === 0 ? (
            <View style={styles.emptyTable}>
              <Text style={{ fontSize: 30 }}>📖</Text>
              <Text style={styles.emptyTableTitle}>No Register Records Found</Text>
              <Text style={styles.emptyTableSub}>
                Try changing filters or tap "+ Transaction" to add an entry.
              </Text>
            </View>
          ) : (
            filteredRows.map((row) => {
              const isDebit = row.type === 'debit';
              return (
                <View key={row.id} style={styles.mobileCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={[styles.clrBox, row.isCleared && styles.clrBoxChecked]}
                        onPress={() => handleToggleCleared(row.id)}
                      >
                        {row.isCleared ? (
                          <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                        ) : (
                          <Text style={styles.clrText}>U</Text>
                        )}
                      </TouchableOpacity>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#475569' }}>
                        {row.date}
                      </Text>
                      <View style={styles.mobileAccTag}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A' }}>
                          {row.accountName}
                        </Text>
                      </View>
                    </View>
                    <Text
                      style={{
                        fontSize: 16,
                        fontWeight: '900',
                        color: isDebit ? '#DC2626' : '#15803D',
                      }}
                    >
                      {isDebit ? '−' : '+'}৳ {row.amount.toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <Text style={{ fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 6 }}>
                    {row.payee}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
                    {row.category}
                    {row.memo ? ` • ${row.memo}` : ''}
                  </Text>

                  <View style={styles.mobileCardFooter}>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>
                      Running Bal: ৳ {(row.runningBalance ?? 0).toLocaleString('en-IN')}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {row.sourceKind !== 'transfer' && (
                        <TouchableOpacity
                          style={styles.rowEditBtn}
                          onPress={() => handleStartEdit(row)}
                        >
                          <Ionicons name="create-outline" size={14} color="#0F172A" />
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                            Edit
                          </Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.rowReverseBtn}
                        onPress={() => handleReverseRow(row)}
                      >
                        <Text style={styles.rowReverseBtnText}>↺ Reverse</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      )}

      {/* 5. Bottom Register Summary KPIs */}
      <View style={styles.footerKpis}>
        <View style={styles.footerKpiBox}>
          <Text style={styles.footerKpiLabel}>Total Deposits (+)</Text>
          <Text style={[styles.footerKpiVal, { color: '#15803D' }]}>
            +৳ {totalDeposits.toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={styles.footerKpiBox}>
          <Text style={styles.footerKpiLabel}>Total Payments (−)</Text>
          <Text style={[styles.footerKpiVal, { color: '#DC2626' }]}>
            −৳ {totalPayments.toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={styles.footerKpiBox}>
          <Text style={styles.footerKpiLabel}>Uncleared ({unclearedCount})</Text>
          <Text style={[styles.footerKpiVal, { color: unclearedCount > 0 ? '#D97706' : '#475569' }]}>
            ৳ {Math.abs(unclearedSum).toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={styles.footerKpiBox}>
          <Text style={styles.footerKpiLabel}>Ending Balance</Text>
          <Text style={[styles.footerKpiVal, { color: '#0F172A', fontWeight: '900' }]}>
            ৳ {(selectedAccount?.currentBalance ?? totalClearedBalance).toLocaleString('en-IN')}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screenScroll: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  container: {
    padding: Spacing.lg,
    paddingBottom: 110,
    maxWidth: 1380,
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.md,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexWrap: 'wrap',
    gap: 12,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 210,
  },
  quickenLogoBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  registerTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  registerSubtitle: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '600',
    marginTop: 2,
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  toolBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  primaryBtn: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  accountStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accountTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  accountTabActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  accountTabText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
  },
  accountTabTextActive: {
    color: '#FFFFFF',
  },
  accountTabBal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },
  accountBadgeCount: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  accountBadgeCountText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  filterRibbon: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
    flex: 1,
    minWidth: 220,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14.5,
    color: '#0F172A',
    paddingVertical: 3,
  },
  viewModeWrap: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: Radius.full,
    padding: 3,
    gap: 4,
  },
  viewModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  viewModeBtnActive: {
    backgroundColor: '#0F172A',
  },
  viewModeText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#334155',
  },
  subFiltersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeFilterGroup: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  typePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  typePillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  typePillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  typePillTextActive: {
    color: '#FFFFFF',
  },
  inlineEditPanel: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0F172A',
    borderRadius: Radius.lg,
    padding: 14,
    gap: 6,
  },
  inlineEditTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
    flex: 1,
  },
  editRowGrid: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  editLbl: {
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
  registerTableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
    width: '100%',
  },
  scrollHintBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  scrollHintText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    flex: 1,
    minWidth: 180,
  },
  scrollArrowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#94A3B8',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  scrollArrowText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  horizScrollContainer: {
    width: '100%',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 11,
    gap: 6,
  },
  th: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tableBody: {
    maxHeight: 520,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 6,
  },
  tableRowEven: {
    backgroundColor: '#FFFFFF',
  },
  tableRowOdd: {
    backgroundColor: '#F8FAFC',
  },
  tableRowUncleared: {
    borderLeftWidth: 3,
    borderLeftColor: '#F59E0B',
  },
  td: {
    fontSize: 13,
    color: '#1E293B',
    fontVariant: ['tabular-nums'],
  },
  clrBox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clrBoxChecked: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  clrText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  accountDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  accountPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  payeeText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  categoryPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  memoText: {
    fontSize: 12,
    color: '#475569',
  },
  paymentText: {
    fontWeight: '800',
    color: '#DC2626',
  },
  depositText: {
    fontWeight: '800',
    color: '#15803D',
  },
  balanceText: {
    fontWeight: '900',
    color: '#0F172A',
  },
  rowEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  rowReverseBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rowReverseBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  mobileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 13,
  },
  mobileAccTag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: Radius.full,
  },
  mobileCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  emptyTable: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
  },
  emptyTableTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
  },
  emptyTableSub: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
  },
  footerKpis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  footerKpiBox: {
    flex: 1,
    minWidth: 145,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
  },
  footerKpiLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
  },
  footerKpiVal: {
    fontSize: 17,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
});
