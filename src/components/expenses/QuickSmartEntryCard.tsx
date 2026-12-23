import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import {
  TransactionManager,
  BankAccountItem,
  CASH_IN_HAND_ID,
  subscribeToBalanceUpdates,
} from '../../services/transactionManager';
import { CategoryManager, FinancialCategory } from '../../services/categoryManager';
import {
  predictSmartCategory,
  parseQuickTitleAndAmount,
} from '../../finance/monetaryIntelligenceEngine';
import { showToast } from '../shared/GlobalDialogHost';
import { FirebaseSyncService } from '../../services/firebaseSync';
import { useAuth } from '../../auth/AuthContext';
import { SmartScanSmsModal, SmartInputTab } from '../modals/SmartScanSmsModal';
import {
  RecurringEntryService,
  RecurringRuleItem,
} from '../../services/recurringAndBatchEntryService';

interface QuickSmartEntryCardProps {
  defaultKind?: 'expense' | 'income';
  onSaved?: () => void;
  onOpenFullModal?: (kind: 'expense' | 'income') => void;
}

const EXPENSE_QUICK_PRESETS = [
  { label: '🛒 Kitchen Bazar', title: 'Kitchen Bazar & Groceries', amount: '1500' },
  { label: '⚡ Electric / Utility', title: 'Electricity & Utility Bill', amount: '3500' },
  { label: '🚗 Fuel / Transport', title: 'Transport & Fuel', amount: '600' },
  { label: '🍽️ Tea / Dining', title: 'Snacks & Dining', amount: '450' },
  { label: '🏥 Pharmacy', title: 'Medicine & Pharmacy', amount: '800' },
];

const INCOME_QUICK_PRESETS = [
  { label: '💼 Monthly Salary', title: 'Monthly Salary Received', amount: '100000' },
  { label: '🏛️ FDR / Sanchaypatra Profit', title: 'Sanchaypatra / FDR Profit Credit', amount: '15000' },
  { label: '🚀 Business / Project Sales', title: 'Business / Consultancy Revenue', amount: '25000' },
  { label: '🏢 Rent Received', title: 'Monthly Property Rent', amount: '20000' },
];

export const QuickSmartEntryCard: React.FC<QuickSmartEntryCardProps> = ({
  defaultKind = 'expense',
  onSaved,
  onOpenFullModal,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const { user } = useAuth();

  const [kind, setKind] = useState<'expense' | 'income'>(defaultKind);
  const [rawTitle, setRawTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [amtFocused, setAmtFocused] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanModalTab, setScanModalTab] = useState<SmartInputTab>('scan_image');
  const [dueRecurring, setDueRecurring] = useState<RecurringRuleItem[]>(() =>
    RecurringEntryService.getDueThisMonthRules()
  );
  const [manualCategory, setManualCategory] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(CASH_IN_HAND_ID);
  const [dateIso, setDateIso] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [accounts, setAccounts] = useState<BankAccountItem[]>(() =>
    TransactionManager.getAccountsWithCash()
  );
  const [categories, setCategories] = useState<FinancialCategory[]>(() =>
    defaultKind === 'expense'
      ? CategoryManager.getExpenseCategories()
      : CategoryManager.getIncomeCategories()
  );

  useEffect(() => {
    const sync = () => {
      const accs = TransactionManager.getAccountsWithCash();
      setAccounts(accs);
      setDueRecurring(RecurringEntryService.getDueThisMonthRules());
      setCategories(
        kind === 'expense'
          ? CategoryManager.getExpenseCategories()
          : CategoryManager.getIncomeCategories()
      );
      if (accs.length > 0 && !accs.some((a) => a.id === selectedAccountId)) {
        const cash = accs.find((a) => a.id === CASH_IN_HAND_ID);
        setSelectedAccountId(cash ? cash.id : accs[0].id);
      }
    };
    sync();
    const u1 = subscribeToBalanceUpdates(sync);
    const u2 = CategoryManager.subscribeToCategoryUpdates(sync);
    return () => {
      u1();
      u2();
    };
  }, [kind]);

  // Smart auto-parse if user types e.g. "Bazar 1850"
  const inlineParsed = useMemo(() => parseQuickTitleAndAmount(rawTitle), [rawTitle]);

  // Smart Auto-Category Prediction
  const predicted = useMemo(
    () => predictSmartCategory(inlineParsed.extractedTitle || rawTitle, kind),
    [inlineParsed.extractedTitle, rawTitle, kind]
  );

  const activeCategoryName = manualCategory || predicted.categoryName;

  const todayIso = new Date().toISOString().slice(0, 10);
  const yestIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  }, []);

  const handleSwitchKind = (nextKind: 'expense' | 'income') => {
    setKind(nextKind);
    setManualCategory(null);
    if (nextKind === 'income') {
      const bank = accounts.find((a) => a.id !== CASH_IN_HAND_ID && a.accountType !== 'Physical Cash');
      if (bank) setSelectedAccountId(bank.id);
    }
  };

  const handleAddChipAmount = (addVal: number) => {
    const cur = parseFloat(amountText.replace(/,/g, '')) || 0;
    setAmountText(String(cur + addVal));
  };

  const handleQuickSave = () => {
    const explicitAmt = parseFloat(amountText.replace(/,/g, '')) || 0;
    const finalAmount = explicitAmt > 0 ? explicitAmt : inlineParsed.extractedAmount || 0;
    const finalTitle =
      (explicitAmt > 0 ? rawTitle.trim() : inlineParsed.extractedTitle) ||
      activeCategoryName;

    if (finalAmount <= 0) {
      showToast('Enter an amount (or type e.g. "Bazar 1500")', 'error');
      return;
    }

    const targetAccId = selectedAccountId || accounts[0]?.id || CASH_IN_HAND_ID;

    if (kind === 'expense') {
      TransactionManager.recordExpense({
        title: finalTitle,
        amount: finalAmount,
        category: activeCategoryName,
        accountId: targetAccId,
        date: dateIso || todayIso,
      });
      FirebaseSyncService.pushCategory(
        user?.id || null,
        'expenses',
        TransactionManager.getStoredExpenses()
      );
      FirebaseSyncService.pushCategory(
        user?.id || null,
        'bank_accounts',
        TransactionManager.getAccountsWithCash()
      );
      showToast(`Saved Expense: −৳${finalAmount.toLocaleString('en-IN')} (${activeCategoryName})`);
    } else {
      TransactionManager.recordIncome({
        title: finalTitle,
        amount: finalAmount,
        category: activeCategoryName,
        accountId: targetAccId,
        date: dateIso || todayIso,
      });
      FirebaseSyncService.pushCategory(
        user?.id || null,
        'incomes',
        TransactionManager.getStoredIncomes()
      );
      FirebaseSyncService.pushCategory(
        user?.id || null,
        'bank_accounts',
        TransactionManager.getAccountsWithCash()
      );
      showToast(`Saved Income: +৳${finalAmount.toLocaleString('en-IN')} (${activeCategoryName})`);
    }

    setRawTitle('');
    setAmountText('');
    setManualCategory(null);
    if (onSaved) onSaved();
  };

  const presets = kind === 'expense' ? EXPENSE_QUICK_PRESETS : INCOME_QUICK_PRESETS;

  return (
    <GlassCard style={{ width: '100%', marginBottom: 14 }} padding={isMobile ? 14 : 18}>
      {/* Top Row: Instant Mode Switcher + Date Pills */}
      <View style={styles.topBar}>
        <View style={styles.modeToggleWrap}>
          <TouchableOpacity
            style={[
              styles.modeBtn,
              kind === 'expense' && styles.modeBtnExpenseActive,
            ]}
            onPress={() => handleSwitchKind('expense')}
            activeOpacity={0.85}
          >
            <Ionicons
              name="remove-circle-outline"
              size={17}
              color={kind === 'expense' ? '#FFFFFF' : '#334155'}
            />
            <Text
              style={[
                styles.modeBtnText,
                kind === 'expense' && { color: '#FFFFFF' },
              ]}
            >
              Quick Expense
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeBtn,
              kind === 'income' && styles.modeBtnIncomeActive,
            ]}
            onPress={() => handleSwitchKind('income')}
            activeOpacity={0.85}
          >
            <Ionicons
              name="add-circle-outline"
              size={17}
              color={kind === 'income' ? '#FFFFFF' : '#334155'}
            />
            <Text
              style={[
                styles.modeBtnText,
                kind === 'income' && { color: '#FFFFFF' },
              ]}
            >
              Quick Income
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.datePillGroup}>
          <TouchableOpacity
            style={[styles.dateChip, dateIso === todayIso && styles.dateChipActive]}
            onPress={() => setDateIso(todayIso)}
          >
            <Text style={[styles.dateChipText, dateIso === todayIso && { color: '#FFFFFF' }]}>
              Today
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dateChip, dateIso === yestIso && styles.dateChipActive]}
            onPress={() => setDateIso(yestIso)}
          >
            <Text style={[styles.dateChipText, dateIso === yestIso && { color: '#FFFFFF' }]}>
              Yesterday
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dateChip, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}
            onPress={() => {
              setScanModalTab('scan_image');
              setScanModalOpen(true);
            }}
          >
            <Text style={[styles.dateChipText, { color: '#1D4ED8', fontWeight: '800' }]}>
              📷 Scan / Snapshot
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dateChip, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}
            onPress={() => {
              setScanModalTab('read_sms');
              setScanModalOpen(true);
            }}
          >
            <Text style={[styles.dateChipText, { color: '#15803D', fontWeight: '800' }]}>
              💬 Read SMS
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dateChip}
            onPress={() => {
              setScanModalTab('batch_sheet');
              setScanModalOpen(true);
            }}
          >
            <Text style={styles.dateChipText}>⚡ Batch / Recurring</Text>
          </TouchableOpacity>
          {onOpenFullModal && (
            <TouchableOpacity
              style={styles.dateChip}
              onPress={() => onOpenFullModal(kind)}
            >
              <Text style={styles.dateChipText}>Split →</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Due Monthly Recurring Reminder Strip */}
      {dueRecurring.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            backgroundColor: '#FFFBEB',
            borderWidth: 1,
            borderColor: '#FDE68A',
            borderRadius: Radius.md,
            paddingHorizontal: 12,
            paddingVertical: 8,
            marginBottom: 10,
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#92400E', flex: 1 }}>
            🔁 {dueRecurring.length} Monthly Recurring Item(s) Due: "{dueRecurring[0].title}" ({dueRecurring[0].kind === 'income' ? '+' : '−'}৳{dueRecurring[0].amount.toLocaleString('en-IN')})
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={{
                backgroundColor: '#0F172A',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: Radius.sm,
              }}
              onPress={() => {
                const res = RecurringEntryService.postRuleNow(
                  dueRecurring[0].id,
                  user?.id || undefined
                );
                if (res.success) {
                  showToast(res.message);
                  setDueRecurring(RecurringEntryService.getDueThisMonthRules());
                  onSaved?.();
                }
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>
                ✓ Post Now
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#CBD5E1',
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: Radius.sm,
              }}
              onPress={() => {
                setScanModalTab('recurring');
                setScanModalOpen(true);
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>
                Manage
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 1-Tap Instant Templates */}
      <View style={styles.presetRow}>
        {presets.map((p) => (
          <TouchableOpacity
            key={p.label}
            style={styles.presetChip}
            onPress={() => {
              setRawTitle(p.title);
              if (!amountText) setAmountText(p.amount);
              setManualCategory(null);
            }}
          >
            <Text style={styles.presetChipText}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Main 2-Field Easy Input Row */}
      <View style={[styles.inputsRow, isMobile && { flexDirection: 'column' }]}>
        <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.5, minWidth: 0 }}>
          <Text style={styles.fieldLabel}>
            WHAT FOR? (SMART AUTO-CATEGORY AS YOU TYPE)
          </Text>
          <TextInput
            style={styles.textInput}
            placeholder={
              kind === 'expense'
                ? 'e.g. Shwapno Bazar, DESCO Bill, Octane (or "Bazar 1800")'
                : 'e.g. Monthly Salary, Sanchaypatra Profit, Business Sales'
            }
            placeholderTextColor="#94A3B8"
            value={rawTitle}
            onChangeText={(t) => {
              setRawTitle(t);
              setManualCategory(null);
            }}
            onSubmitEditing={handleQuickSave}
          />
        </View>

        <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1, minWidth: 0 }}>
          <Text style={styles.fieldLabel}>AMOUNT (৳)</Text>
          <View style={[styles.amtBox, amtFocused && { borderColor: '#0F172A', borderWidth: 2 }]}>
            <Text style={styles.takaSign}>৳</Text>
            <TextInput
              style={[styles.amtInput, { outlineStyle: 'none' } as any]}
              placeholder={
                inlineParsed.extractedAmount
                  ? String(inlineParsed.extractedAmount)
                  : '0'
              }
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
              value={amountText}
              onChangeText={(v) => setAmountText(v.replace(/[^0-9.]/g, ''))}
              onFocus={() => setAmtFocused(true)}
              onBlur={() => setAmtFocused(false)}
              onSubmitEditing={handleQuickSave}
            />
          </View>
        </View>
      </View>

      {/* Quick +Amount Tapper & Smart Auto-Category Badge */}
      <View style={styles.helperStrip}>
        <View style={styles.amtChipsWrap}>
          {[500, 1000, 2000, 5000, 10000].map((v) => (
            <TouchableOpacity
              key={v}
              style={styles.plusAmtChip}
              onPress={() => handleAddChipAmount(v)}
            >
              <Text style={styles.plusAmtChipText}>+৳{v.toLocaleString('en-IN')}</Text>
            </TouchableOpacity>
          ))}
          {!!amountText && (
            <TouchableOpacity
              style={[styles.plusAmtChip, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
              onPress={() => setAmountText('')}
            >
              <Text style={[styles.plusAmtChipText, { color: '#DC2626' }]}>Clear</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.smartDetectBadge}>
          <Ionicons name="sparkles" size={14} color="#15803D" />
          <Text style={styles.smartDetectText} numberOfLines={1}>
            Smart Category: <Text style={{ fontWeight: '900' }}>{activeCategoryName}</Text>{' '}
            ({manualCategory ? 'Selected' : predicted.reason})
          </Text>
        </View>
      </View>

      {/* 1-Tap Visual Category Selector Pills */}
      <View style={styles.catGrid}>
        {categories.slice(0, 10).map((cat) => {
          const selected = activeCategoryName === cat.name;
          return (
            <TouchableOpacity
              key={cat.id}
              style={[styles.catPill, selected && styles.catPillActive]}
              onPress={() => setManualCategory(cat.name)}
            >
              <Text style={styles.catEmoji}>{cat.icon}</Text>
              <Text
                style={[styles.catPillText, selected && { color: '#FFFFFF' }]}
                numberOfLines={1}
              >
                {cat.name.split('&')[0].trim()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Account Selector + 1-Tap Save Button */}
      <View style={[styles.bottomSaveRow, isMobile && { flexDirection: 'column', alignItems: 'stretch' }]}>
        <View style={styles.accRow}>
          <Text style={styles.accPrefix}>{kind === 'expense' ? 'Pay From:' : 'Deposit To:'}</Text>
          {accounts.slice(0, 5).map((acc) => {
            const active = selectedAccountId === acc.id;
            return (
              <TouchableOpacity
                key={acc.id}
                style={[styles.accChip, active && styles.accChipActive]}
                onPress={() => setSelectedAccountId(acc.id)}
              >
                <Text style={[styles.accChipText, active && { color: '#FFFFFF' }]}>
                  {acc.bankName} (৳{Math.round(acc.currentBalance).toLocaleString('en-IN')})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={[
            styles.saveBtn,
            kind === 'income' && { backgroundColor: '#15803D' },
          ]}
          onPress={handleQuickSave}
          activeOpacity={0.85}
        >
          <Ionicons name="checkmark-circle" size={19} color="#FFFFFF" />
          <Text style={styles.saveBtnText}>
            {kind === 'expense' ? 'Save Expense' : 'Save Income'}
          </Text>
        </TouchableOpacity>
      </View>

      <SmartScanSmsModal
        visible={scanModalOpen}
        initialTab={scanModalTab}
        onClose={() => {
          setScanModalOpen(false);
          setDueRecurring(RecurringEntryService.getDueThisMonthRules());
        }}
        onRecorded={() => {
          setDueRecurring(RecurringEntryService.getDueThisMonthRules());
          onSaved?.();
        }}
      />
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  modeToggleWrap: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: Radius.md,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  modeBtnExpenseActive: {
    backgroundColor: '#0F172A',
  },
  modeBtnIncomeActive: {
    backgroundColor: '#15803D',
  },
  modeBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#334155',
  },
  datePillGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dateChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dateChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  dateChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1E293B',
    marginBottom: 5,
    letterSpacing: 0.3,
  },
  textInput: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    minHeight: 48,
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
  },
  amtBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
    width: '100%',
    minWidth: 0,
  },
  takaSign: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginRight: 6,
  },
  amtInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    paddingVertical: 10,
  },
  helperStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  amtChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  plusAmtChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  plusAmtChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  smartDetectBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    maxWidth: '100%',
  },
  smartDetectText: {
    fontSize: 12,
    color: '#14532D',
    fontWeight: '600',
    flexShrink: 1,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  catPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  catEmoji: {
    fontSize: 13,
  },
  catPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  bottomSaveRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  accRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  accPrefix: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    marginRight: 2,
  },
  accChip: {
    paddingHorizontal: 10,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  accChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  accChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F172A',
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
