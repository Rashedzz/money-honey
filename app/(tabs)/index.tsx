import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  StatusBar,
  SafeAreaView,
  TouchableOpacity,
  useWindowDimensions,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius } from '../../src/theme';
import { GlassCard } from '../../src/components/shared/GlassCard';
import { AppSidebar, SidebarTabType } from '../../src/components/navigation/AppSidebar';
import { MobileDrawer } from '../../src/components/navigation/MobileDrawer';
import { MobileBottomNav } from '../../src/components/navigation/MobileBottomNav';
import { PwaInstallModal } from '../../src/components/modals/PwaInstallModal';
import { FirebaseSyncModal } from '../../src/components/modals/FirebaseSyncModal';
import { FirebaseSyncService } from '../../src/services/firebaseSync';
import { NotificationCenterModal } from '../../src/components/modals/NotificationCenterModal';
import { SoundService } from '../../src/services/soundEffects';
import { SanchaypatraEarningsService } from '../../src/services/sanchaypatraEarningsService';
import { AppNotificationService } from '../../src/services/appNotificationService';
import { RadialGauge } from '../../src/components/visuals/RadialGauge';
import { SegmentedDonut } from '../../src/components/visuals/SegmentedDonut';
import { FlowBreakdownBar } from '../../src/components/visuals/FlowBreakdownBar';
import { HealthStatusMeter } from '../../src/components/visuals/HealthStatusMeter';
import { ProjectionComparisonCard } from '../../src/components/visuals/ProjectionComparisonCard';
import { ScheduleTimeline, ScheduleEvent } from '../../src/components/visuals/ScheduleTimeline';
import { NetWorthMeter } from '../../src/components/dashboard/NetWorthMeter';
import { CountdownCard } from '../../src/components/dashboard/CountdownCard';
import { EMIReminderCard } from '../../src/components/dashboard/EMIReminderCard';
import { UniversalEntryModal, EntryType } from '../../src/components/modals/UniversalEntryModal';
import { DynamicMoneyTree } from '../../src/components/visuals/DynamicMoneyTree';
import { UndoToastBar } from '../../src/components/shared/UndoToastBar';
import { AppLockScreen } from '../../src/components/shared/AppLockScreen';
import { QuickSmartEntryCard } from '../../src/components/expenses/QuickSmartEntryCard';
import { LiveTransactionsLedgerCard } from '../../src/components/expenses/LiveTransactionsLedgerCard';
import { useAppTheme } from '../../src/theme/ThemeContext';

// Auth System & Stock Market Modules
import { useAuth } from '../../src/auth/AuthContext';
import { AuthModal } from '../../src/components/modals/AuthModal';
import { useStocks } from '../../src/hooks/useStocks';
import { StockMarketScreen } from '../../src/components/screens/StockMarketScreen';

// Dedicated Screen Views
import { SuperIntelligenceScreen } from '../../src/components/screens/SuperIntelligenceScreen';
import { InvestmentsHubScreen } from '../../src/components/screens/InvestmentsHubScreen';
import { PhysicalAssetsScreen } from '../../src/components/screens/PhysicalAssetsScreen';
import { StockLearningEngine } from '../../src/finance/stockLearningEngine';
import { PaperAssetsScreen } from '../../src/components/screens/PaperAssetsScreen';
import { WealthPlannerScreen } from '../../src/components/screens/WealthPlannerScreen';
import { ExpensesScreen } from '../../src/components/screens/ExpensesScreen';
import { SettingsScreen } from '../../src/components/screens/SettingsScreen';
import { ScheduleScreen } from '../../src/components/screens/ScheduleScreen';
import { FinancialStatementsScreen } from '../../src/components/screens/FinancialStatementsScreen';
import { IncomeExpenseDetailsScreen } from '../../src/components/screens/IncomeExpenseDetailsScreen';
import { ProjectsScreen } from '../../src/components/screens/ProjectsScreen';
import { CategorySetupScreen } from '../../src/components/screens/CategorySetupScreen';
import { PaperAssetsManager } from '../../src/services/paperAssetsManager';
import { QuickenBudgetPacingMeter } from '../../src/components/quicken/QuickenBudgetPacingMeter';
import { QuickenSpendingWheel } from '../../src/components/quicken/QuickenSpendingWheel';
import { QuickenIncomeVsExpenseChart } from '../../src/components/quicken/QuickenIncomeVsExpenseChart';
import { QuickenBillsScheduleStrip } from '../../src/components/quicken/QuickenBillsScheduleStrip';
import { QuickenRegisterScreen } from '../../src/components/quicken/QuickenRegisterScreen';
import { CategoryManager } from '../../src/services/categoryManager';
import { VoiceInputModal } from '../../src/components/voice/VoiceInputModal';
import { SmartScanSmsModal, SmartInputTab } from '../../src/components/modals/SmartScanSmsModal';
import { GlobalVaultSearchModal } from '../../src/components/modals/GlobalVaultSearchModal';
import AccountsScreen, { getStoredBankAccounts, BankAccountItem } from './accounts';
import LoansScreen from './loans';
import { useAutoCloudSync } from '../../src/hooks/useAutoCloudSync';
import {
  TransactionManager,
  subscribeToBalanceUpdates,
} from '../../src/services/transactionManager';
import { AccountRecoveryService } from '../../src/services/accountRecoveryService';

// Math Engines
import { AssetItem, evaluateAssets } from '../../src/finance/assetEvaluation';
import {
  LifeInsurancePolicy,
  BirthdayEvent,
  calculateInsuranceSummary,
} from '../../src/finance/insuranceBirthday';

// Local storage helpers for local device persistence
const getStoredData = <T,>(key: string, fallback: T): T => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const item = window.localStorage.getItem(key);
      if (item) return JSON.parse(item);
    }
  } catch (e) {}
  return fallback;
};

const setStoredData = <T,>(key: string, value: T) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch (e) {}
};

export default function MasterDashboardScreen() {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const { user, isOnline, openAuthModal, closeAuthModal, isAuthModalVisible, appLockEnabled, lockAppNow } = useAuth();
  const { isDark, toggleTheme } = useAppTheme();
  const { stocks, summary: stockSummary, addStock, updateStockPrice, deleteStock } = useStocks();

  const [activeTab, setActiveTab] = useState<SidebarTabType>('dashboard');
  const [selectedRegisterAccountId, setSelectedRegisterAccountId] = useState<string | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [birthDate, setBirthDateState] = useState<string>(() =>
    getStoredData('mh_user_birthdate', user?.birthDate || '')
  );

  const setBirthDate = (newDob: string) => {
    setBirthDateState(newDob);
    setStoredData('mh_user_birthdate', newDob);
  };

  const reloadAllUserStores = () => {
    StockLearningEngine.reloadFromStorage();
    setBankAccounts(TransactionManager.getAccountsWithCash());
    setExpensesState(TransactionManager.getStoredExpenses());
    setIncomesState(TransactionManager.getStoredIncomes());
    setPaperSummary(PaperAssetsManager.getSummary());
    setPaperSchedule(PaperAssetsManager.getProfitDepositAndMaturitySchedule());
    setAssetsState(getStoredData('mh_user_assets', []));
    setCashListState(getStoredData('mh_user_cash', []));
    setLoanListState(getStoredData('mh_user_loans', []));
    setPoliciesState(getStoredData('mh_user_policies', []));
    setBirthdaysState(getStoredData('mh_user_birthdays', []));
    setSchedulesState(getStoredData('mh_user_schedules', []));
  };

  const { syncStatus, lastSyncedAt, isSyncing, syncNow } = useAutoCloudSync(
    user?.id || null,
    reloadAllUserStores
  );
  const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>(() => {
    return TransactionManager.getAccountsWithCash();
  });

  // Master State - Isolated per authenticated user
  const [assets, setAssetsState] = useState<AssetItem[]>(() => getStoredData('mh_user_assets', []));
  const [cashList, setCashListState] = useState<any[]>(() => getStoredData('mh_user_cash', []));
  const [loanList, setLoanListState] = useState<any[]>(() => getStoredData('mh_user_loans', []));
  const [incomes, setIncomesState] = useState<any[]>(() => getStoredData('mh_user_incomes', []));
  const [expenses, setExpensesState] = useState<any[]>(() => getStoredData('mh_user_expenses', []));
  const [policies, setPoliciesState] = useState<LifeInsurancePolicy[]>(() => getStoredData('mh_user_policies', []));
  const [birthdays, setBirthdaysState] = useState<BirthdayEvent[]>(() => getStoredData('mh_user_birthdays', []));
  const [schedules, setSchedulesState] = useState<ScheduleEvent[]>(() => getStoredData('mh_user_schedules', []));
  const [paperSummary, setPaperSummary] = useState(() => PaperAssetsManager.getSummary());
  const [paperSchedule, setPaperSchedule] = useState(() =>
    PaperAssetsManager.getProfitDepositAndMaturitySchedule()
  );

  // Sync bank accounts, paper savings, and cash flows when tab or user changes
  useEffect(() => {
    reloadAllUserStores();
  }, [activeTab, user?.id]);

  useEffect(() => {
    const handleBalanceChanged = () => {
      setBankAccounts(TransactionManager.getAccountsWithCash());
      setExpensesState(TransactionManager.getStoredExpenses());
      setIncomesState(TransactionManager.getStoredIncomes());
      setPaperSummary(PaperAssetsManager.getSummary());
      setPaperSchedule(PaperAssetsManager.getProfitDepositAndMaturitySchedule());
    };
    const unsub1 = subscribeToBalanceUpdates(handleBalanceChanged);
    const unsub2 = PaperAssetsManager.subscribe(() => {
      setPaperSummary(PaperAssetsManager.getSummary());
      setPaperSchedule(PaperAssetsManager.getProfitDepositAndMaturitySchedule());
      setBankAccounts(TransactionManager.getAccountsWithCash());
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('mh_user_switched', reloadAllUserStores);
    }
    return () => {
      unsub1();
      unsub2();
      if (typeof window !== 'undefined') {
        window.removeEventListener('mh_user_switched', reloadAllUserStores);
      }
    };
  }, []);

  const setAssets = (updater: any) => {
    setAssetsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_assets', next);
      return next;
    });
  };
  const setCashList = (updater: any) => {
    setCashListState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_cash', next);
      return next;
    });
  };
  const setLoanList = (updater: any) => {
    setLoanListState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_loans', next);
      return next;
    });
  };
  const setIncomes = (updater: any) => {
    setIncomesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_incomes', next);
      return next;
    });
  };
  const setExpenses = (updater: any) => {
    setExpensesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_expenses', next);
      return next;
    });
  };
  const setPolicies = (updater: any) => {
    setPoliciesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_policies', next);
      return next;
    });
  };
  const setBirthdays = (updater: any) => {
    setBirthdaysState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setStoredData('mh_user_birthdays', next);
      return next;
    });
  };

  // Modals
  const [entryModalVisible, setEntryModalVisible] = useState(false);
  const [modalInitialType, setModalInitialType] = useState<EntryType>('expense');
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);
  const [smartScanModalVisible, setSmartScanModalVisible] = useState(false);
  const [smartScanInitialTab, setSmartScanInitialTab] = useState<SmartInputTab>('scan_image');
  const [globalSearchVisible, setGlobalSearchVisible] = useState(false);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [firebaseModalVisible, setFirebaseModalVisible] = useState(false);
  const [notificationModalVisible, setNotificationModalVisible] = useState(false);
  const [pendingNotifCount, setPendingNotifCount] = useState(0);
  const [topUrgentAlertTitle, setTopUrgentAlertTitle] = useState<string>('');
  const [attentionBannerDismissed, setAttentionBannerDismissed] = useState(false);

  const calculatePendingNotifs = () => {
    try {
      if (!user) {
        setPendingNotifCount(0);
        setTopUrgentAlertTitle('');
        return;
      }
      const activeList = AppNotificationService.getActiveNotifications();
      const count = activeList.length;
      setPendingNotifCount(count);
      setTopUrgentAlertTitle(activeList[0]?.title || '');
      if (count > 0) {
        // Proactively ring attention alert chime when financial notifications require user attention
        SoundService.triggerProactiveAttentionAlert(
          count,
          `${count} active financial alert(s): ${activeList[0]?.title || 'Check Money-Honey'}`
        );
      }
    } catch (e) {
      setPendingNotifCount(0);
    }
  };

  useEffect(() => {
    calculatePendingNotifs();
    if (typeof window !== 'undefined') {
      window.addEventListener('mh_notifications_updated', calculatePendingNotifs);
      window.addEventListener('mh_sanchaypatra_coupon_updated', calculatePendingNotifs);
      window.addEventListener('mh_paper_assets_updated', calculatePendingNotifs);
      return () => {
        window.removeEventListener('mh_notifications_updated', calculatePendingNotifs);
        window.removeEventListener('mh_sanchaypatra_coupon_updated', calculatePendingNotifs);
        window.removeEventListener('mh_paper_assets_updated', calculatePendingNotifs);
      };
    }
  }, [user?.id]);

  // Computed Values - Harmonized with AccountsScreen storage
  const totalBankBalances = bankAccounts.reduce((sum, a) => sum + (a.currentBalance || 0), 0);
  const totalCashListBalances = cashList.reduce((sum, item) => sum + (item.amount || item.currentBalance || 0), 0);
  const totalCashInHand = bankAccounts.length > 0 ? totalBankBalances : totalCashListBalances;

  // Active liquid display segments: prefer actual bank accounts if available, otherwise cashList
  const liquidSegments = bankAccounts.length > 0
    ? bankAccounts.map((b) => ({
        id: b.id,
        label: b.bankName,
        amount: b.currentBalance,
        color: b.color || '#0284C7',
      }))
    : cashList;

  const totalLoans = loanList.reduce((sum, item) => sum + (item.outstandingPrincipal !== undefined ? item.outstandingPrincipal : (item.amount || 0)), 0);
  const assetSummary = evaluateAssets(assets);
  const insuranceSummary = calculateInsuranceSummary(policies, totalLoans);

  // Strict Current Calendar Month (YYYY-MM) Cash Flow — never sums all-time history
  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const thisMonthIncomesList = incomes.filter(
    (inc) => inc?.date && String(inc.date).startsWith(currentMonthPrefix)
  );
  const thisMonthExpensesList = expenses.filter(
    (exp) => exp?.date && String(exp.date).startsWith(currentMonthPrefix)
  );

  const currentIncomeItems = [
    ...(assetSummary.totalMonthlyAssetIncome > 0
      ? [
          {
            id: 'asset_rent',
            name: 'Asset Cash Flow (Rent/Yield)',
            sub: `${assetSummary.incomeGeneratingCount} Active Generating Assets`,
            amount: assetSummary.totalMonthlyAssetIncome,
            color: '#16A34A',
          },
        ]
      : []),
    ...thisMonthIncomesList.map((inc) => ({
      id: inc.id,
      name: inc.title || inc.name,
      sub: inc.category || 'Income',
      amount: inc.amount,
      color: '#0284C7',
    })),
  ];

  const totalCurrentIncome = currentIncomeItems.reduce((sum, item) => sum + item.amount, 0);

  const currentExpenseItems = [
    ...loanList
      .map((loan) => {
        const emi =
          typeof loan.monthlyEMI === 'number' && loan.monthlyEMI > 0
            ? loan.monthlyEMI
            : 0;
        return {
          id: `loan_${loan.id}`,
          name: `${loan.title || loan.name || 'Loan'} Monthly EMI`,
          sub: loan.lenderName || loan.sub || 'Bank Liability',
          amount: emi,
          color: '#EF4444',
        };
      })
      .filter((item) => item.amount > 0),
    ...thisMonthExpensesList.map((exp) => ({
      id: exp.id,
      name: exp.title || exp.name,
      sub: exp.category || 'Expense',
      amount: exp.amount,
      color: '#F59E0B',
    })),
  ];

  const totalCurrentExpense = currentExpenseItems.reduce((sum, item) => sum + item.amount, 0);

  const paperAssetsTotal = paperSummary.totalCapital;

  const consolidatedNetWorth =
    totalCashInHand +
    stockSummary.currentValue +
    paperAssetsTotal +
    assetSummary.totalAssetValuation -
    totalLoans;

  const handleUniversalSave = (type: EntryType, data: any) => {
    const currentUid = user?.id || null;
    if (type === 'fdr' || type === 'dps' || type === 'sanchaypatra') {
      setPaperSummary(PaperAssetsManager.getSummary());
      setPaperSchedule(PaperAssetsManager.getProfitDepositAndMaturitySchedule());
      setBankAccounts(TransactionManager.getAccountsWithCash());
      setExpensesState(TransactionManager.getStoredExpenses());
      FirebaseSyncService.pushCategory(currentUid, 'paper_assets', PaperAssetsManager.getStoredPaperAssets());
    } else if (type === 'asset') {
      setAssets((prev: any) => {
        const next = [data, ...prev];
        FirebaseSyncService.pushCategory(currentUid, 'physical_assets', next);
        return next;
      });
    } else if (type === 'stock') {
      addStock(data);
      FirebaseSyncService.pushCategory(currentUid, 'stocks', [data, ...stocks]);
    } else if (type === 'income') {
      const storedIncomes = TransactionManager.getStoredIncomes();
      setIncomesState(storedIncomes);
      setBankAccounts(TransactionManager.getAccountsWithCash());
      FirebaseSyncService.pushCategory(currentUid, 'incomes', storedIncomes);
    } else if (type === 'expense') {
      const storedExpenses = TransactionManager.getStoredExpenses();
      setExpensesState(storedExpenses);
      setBankAccounts(TransactionManager.getAccountsWithCash());
      FirebaseSyncService.pushCategory(currentUid, 'expenses', storedExpenses);
    } else if (type === 'withdrawal' || type === 'transfer') {
      setBankAccounts(TransactionManager.getAccountsWithCash());
      setExpensesState(TransactionManager.getStoredExpenses());
    } else if (type === 'insurance') {
      setPolicies((prev: any) => {
        const next = [data, ...prev];
        FirebaseSyncService.pushCategory(currentUid, 'policies', next);
        return next;
      });
    } else if (type === 'birthday') {
      setBirthdays((prev: any) => {
        const next = [data, ...prev];
        FirebaseSyncService.pushCategory(currentUid, 'birthdays', next);
        return next;
      });
    } else if (type === 'bank') {
      const updatedBanks = TransactionManager.getAccountsWithCash();
      setBankAccounts(updatedBanks);
      FirebaseSyncService.pushCategory(currentUid, 'bank_accounts', updatedBanks);
    } else if (type === 'loan') {
      setLoanList((prev: any) => {
        const next = [...prev, { id: data.id, name: data.title, sub: data.category, amount: data.amount, color: '#EF4444' }];
        FirebaseSyncService.pushCategory(currentUid, 'loans', next);
        return next;
      });
    }
  };

  const openModal = (type: EntryType) => {
    setModalInitialType(type);
    setEntryModalVisible(true);
  };

  const onRefresh = () => {
    setRefreshing(true);
    setBankAccounts(getStoredBankAccounts());
    syncNow();
    setTimeout(() => setRefreshing(false), 500);
  };

  const pageTitles: Record<SidebarTabType, string> = {
    dashboard: 'Personal Wealth Overview',
    super_ai: 'AI Wealth Super-Intelligence',
    investments_hub: 'All Financial Investments Hub',
    register: 'All Transactions & Passbook',
    income_expense_details: 'Daily Cash Book (Incomes & Expenses)',
    paper_assets: 'Savings Vault: FDR, DPS & Sanchaypatra',
    planner: 'Goals, Zakat & Smart Calculators',
    projects: 'Projects Income & Expense Ledger',
    reports: 'Financial Reports & Tax Statements',
    categories: 'Categories & Monthly Budget Limits',
    stocks: 'Stock Market & DSE Predictions',
    accounts: 'Bank Accounts & Cash Wallet',
    loans: 'Loans & Monthly EMI Tracker',
    schedules: 'Upcoming Bills & Profit Reminders',
    physical_assets: 'Land, Gold & Physical Property',
    expenses: 'Spending & Monthly Budgets',
    settings: 'Settings, Backup & Multi-User',
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      <View style={styles.appShell}>
        {/* 1. Left Sidebar: Quicken Account Bar */}
        {isDesktop && (
          <AppSidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onSelectAccountForRegister={(accId) => {
              setSelectedRegisterAccountId(accId);
              setActiveTab('register');
            }}
            bankAccounts={bankAccounts}
            netWorth={consolidatedNetWorth}
            totalAssets={totalCashInHand + stockSummary.currentValue + assetSummary.totalAssetValuation + paperAssetsTotal}
            totalDebt={totalLoans}
            stocksValuation={stockSummary.currentValue}
            paperAssetsValuation={paperAssetsTotal}
            physicalAssetsValuation={assetSummary.totalAssetValuation}
            onQuickEntryPress={() => openModal('expense')}
            onOpenQrModal={() => setQrModalVisible(true)}
            onOpenAuthModal={openAuthModal}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            userProfile={user || { name: 'Sign In Required', avatar: '🔒', id: 'guest' }}
            isOnline={isOnline}
            pendingNotifCount={pendingNotifCount}
            onOpenVoiceInput={() => setVoiceModalVisible(true)}
          />
        )}

        {/* 2. Main Content Container (Sky Blue Background) */}
        <View style={styles.mainContent}>
          {/* Top Utility Header */}
          <View style={[styles.topUtilityBar, !isDesktop && { paddingHorizontal: 14, paddingVertical: 11, gap: 8 }]}>
            <View style={[styles.headerTitleRow, { flex: 1, minWidth: 0 }]}>
              {!isDesktop && (
                <TouchableOpacity
                  style={styles.mobileMenuBtn}
                  onPress={() => setMobileDrawerOpen(true)}
                >
                  <Ionicons name="menu" size={23} color={Colors.textPrimary} />
                </TouchableOpacity>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                {!isDesktop && <DynamicMoneyTree size={34} />}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.pageTitle, !isDesktop && { fontSize: 18 }]} numberOfLines={1}>
                    {pageTitles[activeTab]}
                  </Text>
                  <Text style={styles.pageSubtitle} numberOfLines={1}>
                    {isOnline ? '🌐 Online • Multi-User Vault' : '🟢 Offline • Local Vault Active'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.topActions, !isDesktop && { width: '100%', justifyContent: 'space-between' }]}>
              {/* User Account / Profile Pill */}
              <TouchableOpacity
                style={[styles.authHeaderBtn, !isDesktop && { paddingHorizontal: 10, paddingVertical: 7 }]}
                onPress={openAuthModal}
                activeOpacity={0.8}
              >
                {user?.photoUri ? (
                  <Image
                    source={{ uri: user.photoUri }}
                    style={{ width: 22, height: 22, borderRadius: 11, marginRight: 6 }}
                  />
                ) : (
                  <Ionicons name="person-circle-outline" size={18} color="#1E293B" />
                )}
                <Text style={styles.authHeaderBtnText}>
                  {user ? `@${user.id}` : 'Sign In'}
                </Text>
                {user && !isDesktop && (
                  <View
                    style={[
                      styles.syncDot,
                      {
                        marginLeft: 4,
                        backgroundColor:
                          syncStatus === 'synced' ? '#16A34A' : syncStatus === 'syncing' ? '#F59E0B' : '#94A3B8',
                      },
                    ]}
                  />
                )}
              </TouchableOpacity>

              {/* Cloud Sync Status Indicator (Desktop) */}
              {user && isDesktop && (
                <TouchableOpacity
                  style={styles.syncStatusPill}
                  onPress={syncNow}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.syncDot,
                      { backgroundColor: syncStatus === 'synced' ? '#16A34A' : syncStatus === 'syncing' ? '#F59E0B' : '#94A3B8' },
                    ]}
                  />
                  <Text style={styles.syncStatusText}>
                    {isSyncing ? 'Syncing...' : lastSyncedAt ? 'Cloud Synced' : 'Sync'}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {/* Light / Dark Executive Theme Toggle */}
                <TouchableOpacity
                  style={styles.utilityOutlineBtn}
                  onPress={toggleTheme}
                  activeOpacity={0.8}
                >
                  <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={16} color="#0F172A" />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>{isDark ? 'Light' : 'Dark'}</Text>}
                </TouchableOpacity>

                {/* 1-Tap App Lock Button (when PIN Lock enabled) */}
                {appLockEnabled && (
                  <TouchableOpacity
                    style={styles.utilityOutlineBtn}
                    onPress={lockAppNow}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="lock-closed-outline" size={16} color="#0F172A" />
                    {isDesktop && <Text style={styles.utilityOutlineBtnText}>Lock</Text>}
                  </TouchableOpacity>
                )}

                {/* Easy 1-Tap QR Code & Share App Button */}
                <TouchableOpacity
                  style={styles.utilityOutlineBtn}
                  onPress={() => setQrModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="qr-code-outline" size={16} color="#0F172A" />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>QR / Share App</Text>}
                </TouchableOpacity>

                {/* Global Instant Vault Search Button */}
                <TouchableOpacity
                  style={styles.utilityOutlineBtn}
                  onPress={() => setGlobalSearchVisible(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="search-outline" size={16} color="#0F172A" />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>Search</Text>}
                </TouchableOpacity>

                {/* Smart Snapshot OCR Scan & SMS Reader Button */}
                <TouchableOpacity
                  style={styles.utilityOutlineBtn}
                  onPress={() => {
                    setSmartScanInitialTab('scan_image');
                    setSmartScanModalVisible(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="scan-outline" size={16} color="#0F172A" />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>Scan / SMS</Text>}
                </TouchableOpacity>

                {/* Voice Data Input Button */}
                <TouchableOpacity
                  style={styles.utilityOutlineBtn}
                  onPress={() => setVoiceModalVisible(true)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="mic-outline" size={16} color="#0F172A" />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>Voice</Text>}
                </TouchableOpacity>

                {/* Notification Center Alerts Bell */}
                <TouchableOpacity
                  style={[
                    styles.utilityOutlineBtn,
                    pendingNotifCount > 0 && { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
                  ]}
                  onPress={() => {
                    setNotificationModalVisible(true);
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={pendingNotifCount > 0 ? 'notifications' : 'notifications-outline'}
                    size={16}
                    color={pendingNotifCount > 0 ? '#D97706' : '#0F172A'}
                  />
                  {isDesktop && <Text style={styles.utilityOutlineBtnText}>Alerts</Text>}
                  {pendingNotifCount > 0 && (
                    <View style={[styles.notifBadge, { backgroundColor: '#DC2626' }]}>
                      <Text style={styles.notifBadgeText}>{pendingNotifCount}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {/* Primary Action Button: Executive Deep Slate/Navy */}
                <TouchableOpacity
                  style={styles.primaryExecutiveBtn}
                  onPress={() => openModal('expense')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryExecutiveBtnText}>{isDesktop ? '+ Quick Add' : '+ Add'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Proactive Attention Alert Strip (Automatic Sound + Visual Attention Banner) */}
          {user && pendingNotifCount > 0 && !attentionBannerDismissed && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#FFFBEB',
                borderBottomWidth: 1,
                borderBottomColor: '#FDE68A',
                paddingHorizontal: Spacing.lg,
                paddingVertical: 8,
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}
                onPress={() => setNotificationModalVisible(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="notifications" size={16} color="#D97706" />
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#92400E', flex: 1 }} numberOfLines={1}>
                  🔔 {pendingNotifCount} Financial Alert{pendingNotifCount > 1 ? 's' : ''} Ready:{' '}
                  <Text style={{ fontWeight: '600' }}>{topUrgentAlertTitle || 'Profit deposit or bill due'}</Text>
                </Text>
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#0F172A',
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: Radius.full,
                  }}
                  onPress={() => setNotificationModalVisible(true)}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>
                    View & Deposit
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setAttentionBannerDismissed(true)}
                  style={{ padding: 4 }}
                >
                  <Ionicons name="close" size={16} color="#92400E" />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Screen Routing */}
          {activeTab === 'super_ai' && (
            <SuperIntelligenceScreen onNavigateTab={setActiveTab} />
          )}
          {activeTab === 'investments_hub' && (
            <InvestmentsHubScreen
              stocks={stocks}
              assets={assets}
              onOpenEntry={(type) => openModal(type)}
              onNavigateTab={setActiveTab}
            />
          )}
          {activeTab === 'register' && (
            <QuickenRegisterScreen
              initialAccountId={selectedRegisterAccountId || undefined}
              onOpenNewTransaction={() => openModal('expense')}
              onOpenCategorySetup={() => setActiveTab('categories')}
            />
          )}
          {activeTab === 'income_expense_details' && <IncomeExpenseDetailsScreen />}
          {activeTab === 'projects' && <ProjectsScreen />}
          {activeTab === 'reports' && <FinancialStatementsScreen />}
          {activeTab === 'categories' && <CategorySetupScreen onBackToExpenses={() => setActiveTab('expenses')} />}
          {activeTab === 'stocks' && (
            <StockMarketScreen
              stocks={stocks}
              onAddStockPress={() => openModal('stock')}
              onDeleteStock={deleteStock}
              onUpdatePrice={updateStockPrice}
            />
          )}
          {activeTab === 'accounts' && <AccountsScreen />}
          {activeTab === 'loans' && <LoansScreen />}
          {activeTab === 'schedules' && <ScheduleScreen />}
          {activeTab === 'paper_assets' && <PaperAssetsScreen />}
          {activeTab === 'planner' && (
            <WealthPlannerScreen
              stocksValue={stockSummary.currentValue}
              physicalAssetsValue={assetSummary.totalAssetValuation}
              loansTotal={totalLoans}
              onNavigateToSavings={() => setActiveTab('paper_assets')}
            />
          )}
          {activeTab === 'physical_assets' && (
            <PhysicalAssetsScreen
              assets={assets}
              onAddAsset={(a) => setAssets([a, ...assets])}
              onUpdateAsset={(updated) => {
                setAssets((prev: AssetItem[]) => {
                  const next = prev.map((item) => (item.id === updated.id ? updated : item));
                  FirebaseSyncService.pushCategory(user?.id || null, 'physical_assets', next);
                  return next;
                });
              }}
              onOpenAddAsset={() => openModal('asset')}
              onDeleteAsset={(id) => {
                setAssets((prev: AssetItem[]) => {
                  const next = prev.filter((item) => item.id !== id);
                  FirebaseSyncService.pushCategory(user?.id || null, 'physical_assets', next);
                  return next;
                });
              }}
            />
          )}
          {activeTab === 'expenses' && (
            <ExpensesScreen onOpenCategorySetup={() => setActiveTab('categories')} />
          )}
          {activeTab === 'settings' && (
            <SettingsScreen
              birthDate={birthDate}
              onUpdateBirthDate={setBirthDate}
              policies={policies}
              birthdays={birthdays}
              onAddPolicy={() => openModal('insurance')}
              onAddBirthday={(b) => {
                if (b) setBirthdays((prev: any) => [b, ...prev]);
                else openModal('birthday');
              }}
              onDeleteBirthday={(id) => {
                setBirthdays((prev: any) => prev.filter((item: any) => item.id !== id));
              }}
            />
          )}

          {/* Master Dashboard Screen */}
          {activeTab === 'dashboard' && (
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={[
                styles.dashboardContainer,
                !isDesktop && { padding: 12, paddingBottom: 96 },
              ]}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
            >
              {/* 1. Flagship Consolidated Net Worth Hero Card */}
              <NetWorthMeter
                netWorth={consolidatedNetWorth}
                totalAssets={totalCashInHand + stockSummary.currentValue + paperAssetsTotal + assetSummary.totalAssetValuation}
                totalLiabilities={totalLoans}
                monthlyIncome={totalCurrentIncome}
                monthlyExpense={totalCurrentExpense}
                allocation={{
                  cash: totalCashInHand,
                  stocks: stockSummary.currentValue,
                  paperAssets: paperAssetsTotal,
                  physicalAssets: assetSummary.totalAssetValuation,
                }}
              />

              {/* 2. 1-Tap Quick Actions Bar (Mobile & Laptop Friendly) */}
              <View style={styles.actionRibbon}>
                <TouchableOpacity
                  style={[styles.actionPill, { backgroundColor: '#0F172A', borderColor: '#0F172A' }]}
                  onPress={() => setActiveTab('super_ai')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="sparkles" size={16} color="#38BDF8" />
                  <Text style={[styles.actionPillText, { color: '#FFFFFF', fontWeight: '800' }]}>
                    AI Super Intelligence
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionPill, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}
                  onPress={() => setActiveTab('investments_hub')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="layers-outline" size={16} color="#1D4ED8" />
                  <Text style={[styles.actionPillText, { color: '#1E3A8A', fontWeight: '800' }]}>
                    All Investments Hub
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionPill, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                  onPress={() => openModal('expense')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="remove-circle-outline" size={16} color="#DC2626" />
                  <Text style={[styles.actionPillText, { color: '#B91C1C', fontWeight: '800' }]}>
                    + Expense
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionPill, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}
                  onPress={() => openModal('income')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="add-circle-outline" size={16} color="#15803D" />
                  <Text style={[styles.actionPillText, { color: '#15803D', fontWeight: '800' }]}>
                    + Income
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() => openModal('fdr')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="shield-checkmark-outline" size={16} color="#0F172A" />
                  <Text style={[styles.actionPillText, { color: '#0F172A', fontWeight: '800' }]}>
                    + Add FDR / DPS
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() => setActiveTab('stocks')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="trending-up-outline" size={16} color="#0F172A" />
                  <Text style={styles.actionPillText}>
                    DSE Predictions
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() => setActiveTab('income_expense_details')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="book-outline" size={16} color="#475569" />
                  <Text style={styles.actionPillText}>
                    Daily Cash Book
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionPill}
                  onPress={() => openModal('transfer')}
                  activeOpacity={0.8}
                >
                  <Ionicons name="swap-horizontal-outline" size={16} color="#475569" />
                  <Text style={styles.actionPillText}>
                    Bank Transfer
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 2B. Effortless 1-Tap Quick Expense & Income Smart Entry */}
              <QuickSmartEntryCard onOpenFullModal={(k) => openModal(k)} />

              {/* 2C. Live Recent Incomes & Expenses List with Inline Edit & 1-Tap Reverse */}
              <LiveTransactionsLedgerCard
                title="Recent Incomes & Expenses (Edit or Reverse Any Entry)"
                compactDefaultLimit={6}
              />

              {/* 3. All Financial Investments At A Glance & Profit Deposit Schedule */}
              <View style={styles.fullWidthBox}>
                <View style={styles.whiteCard}>
                  <View style={styles.stockCardContent}>
                    <View style={{ flex: 1, minWidth: 240 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.stockIconBadge, { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' }]}>
                          <Ionicons name="shield-checkmark" size={16} color="#0F172A" />
                        </View>
                        <Text style={styles.stockCardHeaderTitle}>
                          ALL MY FINANCIAL INVESTMENTS AT A GLANCE & PROFIT SCHEDULE
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                        <Text style={styles.stockCardAmount}>
                          ৳ {(paperSummary.totalCapital + stockSummary.currentValue + assetSummary.totalAssetValuation).toLocaleString('en-IN')}
                        </Text>
                        <View style={{ backgroundColor: '#F8FAFC', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#E2E8F0' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#334155' }}>
                            (৳ {((paperSummary.totalCapital + stockSummary.currentValue + assetSummary.totalAssetValuation) / 100000).toFixed(2)} Lakhs Total Invested Wealth)
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.stockCardSub}>
                        Savings Vault (Sanchaypatra, FDR, DPS): ৳ {paperSummary.totalCapital.toLocaleString('en-IN')} • Monthly Passive Profit: +৳ {(paperSummary.monthlyNetYield + assetSummary.totalMonthlyAssetIncome).toLocaleString('en-IN')}/mo
                      </Text>
                    </View>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <TouchableOpacity
                        style={{ backgroundColor: '#0F172A', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                        onPress={() => openModal('fdr')}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="add" size={15} color="#FFFFFF" />
                        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Add FDR</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                        onPress={() => openModal('dps')}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="add" size={15} color="#0F172A" />
                        <Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '800' }}>Add DPS</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, paddingVertical: 8, borderRadius: Radius.full, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                        onPress={() => openModal('sanchaypatra')}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="add" size={15} color="#0F172A" />
                        <Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '800' }}>Sanchaypatra</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setActiveTab('paper_assets')}
                        style={styles.stockTerminalBtn}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.stockTerminalBtnText, { color: '#0F172A' }]}>Open Vault</Text>
                        <Ionicons name="arrow-forward" size={14} color="#0F172A" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* 5 Investment Classes At-A-Glance Grid */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12 }}>
                    <TouchableOpacity
                      style={{ flex: 1, minWidth: 155, backgroundColor: '#F8FAFC', borderRadius: Radius.md, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}
                      onPress={() => setActiveTab('paper_assets')}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>Govt. Sanchaypatra</Text>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                        ৳ {paperSummary.sanchaypatraTotal.toLocaleString('en-IN')}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#16A34A', fontWeight: '700', marginTop: 2 }}>
                        {paperSummary.sanchaypatraCount} certificates • 3-Mo Profit
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ flex: 1, minWidth: 155, backgroundColor: '#F8FAFC', borderRadius: Radius.md, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}
                      onPress={() => setActiveTab('paper_assets')}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>Fixed Deposits (FDR)</Text>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                        ৳ {paperSummary.fdrTotal.toLocaleString('en-IN')}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                        {paperSummary.fdrCount} active FDRs
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ flex: 1, minWidth: 155, backgroundColor: '#F8FAFC', borderRadius: Radius.md, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}
                      onPress={() => setActiveTab('paper_assets')}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>Monthly DPS Schemes</Text>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                        ৳ {paperSummary.dpsTotal.toLocaleString('en-IN')}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                        {paperSummary.dpsCount} running schemes
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ flex: 1, minWidth: 155, backgroundColor: '#F8FAFC', borderRadius: Radius.md, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}
                      onPress={() => setActiveTab('stocks')}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>Stock Market (DSE/CSE)</Text>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                        ৳ {stockSummary.currentValue.toLocaleString('en-IN')}
                      </Text>
                      <Text style={{ fontSize: 11, color: stockSummary.isProfitable ? '#16A34A' : '#DC2626', fontWeight: '700', marginTop: 2 }}>
                        {stockSummary.totalHoldingsCount} stocks ({stockSummary.isProfitable ? '+' : ''}{stockSummary.totalGainLossPercent.toFixed(1)}%)
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={{ flex: 1, minWidth: 155, backgroundColor: '#F8FAFC', borderRadius: Radius.md, padding: 10, borderWidth: 1, borderColor: '#E2E8F0' }}
                      onPress={() => setActiveTab('physical_assets')}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>Land, Flat & Gold</Text>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                        ৳ {assetSummary.totalAssetValuation.toLocaleString('en-IN')}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                        {assets.length} physical assets
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Schedule of Profit Deposit Dates (Day of Month) & Maturity Dates */}
                  {paperSchedule.length > 0 && (
                    <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 12 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A', letterSpacing: 0.4 }}>
                          🗓️ SCHEDULE OF PROFIT DEPOSIT DATES (DAY OF MONTH) & MATURITY DATES
                        </Text>
                        <TouchableOpacity onPress={() => setActiveTab('paper_assets')}>
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                            View Full Schedule ({paperSchedule.length}) →
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ gap: 6 }}>
                        {paperSchedule.slice(0, 6).map((row) => (
                          <TouchableOpacity
                            key={`dash-sch-${row.id}`}
                            onPress={() => setActiveTab('paper_assets')}
                            activeOpacity={0.8}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              backgroundColor: row.daysUntilNextDate <= 0 ? '#FFFBEB' : '#F8FAFC',
                              borderWidth: 1,
                              borderColor: row.daysUntilNextDate <= 0 ? '#FDE68A' : '#E2E8F0',
                              borderRadius: Radius.md,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              flexWrap: 'wrap',
                              gap: 8,
                            }}
                          >
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 220 }}>
                              <View
                                style={{
                                  backgroundColor: '#0F172A',
                                  borderRadius: 6,
                                  paddingHorizontal: 7,
                                  paddingVertical: 4,
                                  minWidth: 44,
                                  alignItems: 'center',
                                }}
                              >
                                <Text style={{ fontSize: 11, fontWeight: '900', color: '#FFFFFF' }}>
                                  {row.depositDayOrdinal}
                                </Text>
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }} numberOfLines={1}>
                                  {row.assetType} #{row.referenceNumber} • {row.bankName}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#64748B' }}>
                                  Cycle: {row.depositScheduleLabel} • Matures: <Text style={{ fontWeight: '700', color: '#334155' }}>{row.maturityDate}</Text>
                                </Text>
                              </View>
                            </View>

                            <View style={{ alignItems: 'flex-end' }}>
                              <Text style={{ fontSize: 13, fontWeight: '900', color: row.isProfitPayout ? '#16A34A' : '#0F172A' }}>
                                {row.isProfitPayout ? '+' : ''}৳ {row.netProfitPerPayout.toLocaleString('en-IN')}
                              </Text>
                              <Text style={{ fontSize: 10.5, fontWeight: '700', color: row.daysUntilNextDate <= 5 ? '#D97706' : '#64748B' }}>
                                Next: {row.nextProfitOrDepositDate} ({row.daysUntilNextDate <= 0 ? 'Due Now' : `in ${row.daysUntilNextDate}d`})
                              </Text>
                            </View>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {/* 4. Quicken 'What's Left to Spend' Budget Pacing Meter */}
              <QuickenBudgetPacingMeter
                totalBudget={CategoryManager.getTotalExpenseBudget()}
                totalSpent={totalCurrentExpense}
                onOpenBudgetSetup={() => setActiveTab('categories')}
              />

              {/* 5. Quicken Upcoming Bills & Projected Checking Cushion */}
              <QuickenBillsScheduleStrip
                currentCashBalance={totalCashInHand}
                loans={loanList}
                schedules={schedules}
                onRecordBillPayment={() => openModal('expense')}
                onOpenScheduleScreen={() => setActiveTab('schedules')}
              />

              {/* 6. Quicken Visual Charts Row: Spending Wheel Donut & 6-Month Cash Flow Trend */}
              <View style={isDesktop ? styles.gridRowTwoCol : styles.gridRow}>
                <View style={styles.gridCol}>
                  <QuickenSpendingWheel
                    expenses={expenses}
                    onOpenCategorySetup={() => setActiveTab('categories')}
                    onFilterByCategory={() => setActiveTab('expenses')}
                  />
                </View>
                <View style={styles.gridCol}>
                  <QuickenIncomeVsExpenseChart
                    currentMonthIncome={totalCurrentIncome}
                    currentMonthExpense={totalCurrentExpense}
                  />
                </View>
              </View>

              {/* 7. DSE / CSE Stock Market & Listed Equities Card */}
              <View style={styles.fullWidthBox}>
                <View style={styles.stockCard}>
                  <View style={styles.stockCardContent}>
                    <View style={{ flex: 1, minWidth: 240 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={styles.stockIconBadge}>
                          <Ionicons name="trending-up" size={16} color="#0D9488" />
                        </View>
                        <Text style={styles.stockCardHeaderTitle}>STOCK MARKET PORTFOLIO (DSE / CSE)</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                        <Text style={styles.stockCardAmount}>
                          ৳ {stockSummary.currentValue.toLocaleString('en-IN')}
                        </Text>
                        <View style={{ backgroundColor: '#F0FDFA', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: '#CCFBF1' }}>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#0D9488' }}>
                            (৳ {(stockSummary.currentValue / 100000).toFixed(2)} Lakhs)
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.stockCardSub}>
                        Total Invested: ৳ {stockSummary.totalInvested.toLocaleString('en-IN')} (৳ {(stockSummary.totalInvested / 100000).toFixed(2)} Lakhs) • {stockSummary.totalHoldingsCount} Stock Holdings
                      </Text>
                    </View>

                    <View style={styles.stockCardRight}>
                      <View style={[
                        styles.trendPill,
                        { backgroundColor: stockSummary.isProfitable ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)' }
                      ]}>
                        <Text style={[
                          styles.trendPillText,
                          { color: stockSummary.isProfitable ? '#059669' : '#DC2626' }
                        ]}>
                          {stockSummary.isProfitable ? '▲ +' : '▼ −'}৳ {Math.abs(stockSummary.totalGainLoss).toLocaleString('en-IN')} ({stockSummary.totalGainLossPercent.toFixed(2)}%)
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setActiveTab('stocks')}
                        style={styles.stockTerminalBtn}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.stockTerminalBtnText}>Open Stock Market</Text>
                        <Ionicons name="arrow-forward" size={14} color="#0284C7" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Quick Holdings Snapshot Table */}
                  {stocks.length > 0 && (
                    <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#64748B', letterSpacing: 0.5, marginBottom: 6 }}>
                        YOUR SHARES & PROFIT / LOSS
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {stocks.map((s) => {
                          const sInv = s.quantity * s.buyPrice;
                          const sVal = s.quantity * s.currentPrice;
                          const sGain = sVal - sInv;
                          const sGainPct = sInv > 0 ? (sGain / sInv) * 100 : 0;
                          const isGain = sGain >= 0;

                          return (
                            <View
                              key={s.id}
                              style={{
                                flex: 1,
                                minWidth: 180,
                                backgroundColor: '#F8FAFC',
                                borderRadius: Radius.md,
                                padding: 10,
                                borderWidth: 1,
                                borderColor: '#E2E8F0',
                              }}
                            >
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={{ fontSize: 14, fontWeight: '900', color: '#0F172A' }}>{s.symbol}</Text>
                                <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: isGain ? '#DCFCE7' : '#FEE2E2' }}>
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: isGain ? '#15803D' : '#B91C1C' }}>
                                    {isGain ? '+' : ''}{sGainPct.toFixed(1)}%
                                  </Text>
                                </View>
                              </View>
                              <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                                {s.quantity} shrs • Buy: ৳{s.buyPrice.toFixed(1)} • Now: ৳{s.currentPrice.toFixed(1)}
                              </Text>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, borderTopWidth: 1, borderTopColor: '#EEF2F6', paddingTop: 4 }}>
                                <Text style={{ fontSize: 11, color: '#64748B' }}>Val: ৳{Math.round(sVal).toLocaleString('en-IN')}</Text>
                                <Text style={{ fontSize: 11, fontWeight: '800', color: isGain ? '#16A34A' : '#DC2626' }}>
                                  {isGain ? '+' : '−'}৳{Math.round(Math.abs(sGain)).toLocaleString('en-IN')}
                                </Text>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {/* 8. Cash vs Loans Safety Meter */}
              <HealthStatusMeter totalCashInHand={totalCashInHand} totalLoans={totalLoans} />

              {/* 9. Responsive 2-Column Grid: Cash & Bank Accounts vs Loans */}
              <View style={[styles.gridRow, isDesktop && styles.gridRowTwoCol]}>
                <View style={[styles.gridCol, isDesktop && styles.colHalf]}>
                  <View style={styles.whiteCard}>
                    <View style={styles.cardHeaderRow}>
                      <Ionicons name="wallet-outline" size={16} color="#475569" />
                      <Text style={styles.cardLabel}>CASH & BANK ACCOUNTS</Text>
                    </View>
                    {liquidSegments.length === 0 ? (
                      <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                        <Text style={{ fontSize: 13, color: '#64748B', fontStyle: 'italic', textAlign: 'center' }}>
                          No bank accounts recorded yet. Tap below to add one.
                        </Text>
                        <TouchableOpacity
                          style={{ marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#0F172A', borderRadius: Radius.full }}
                          onPress={() => openModal('bank')}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>+ Add Bank Account</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <>
                        <SegmentedDonut
                          segments={liquidSegments}
                          totalLabel="Total Cash"
                          totalFormatted={`৳ ${totalCashInHand.toLocaleString('en-IN')}`}
                          size={140}
                        />
                        <View style={{ marginTop: 4, alignItems: 'center' }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                            (৳ {(totalCashInHand / 100000).toFixed(2)} Lakhs)
                          </Text>
                        </View>
                        {/* List of active bank accounts */}
                        {bankAccounts.length > 0 && (
                          <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 }}>
                            {bankAccounts.slice(0, 4).map((b) => (
                              <View key={b.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: b.color || '#334155' }} />
                                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }}>{b.bankName}</Text>
                                  <Text style={{ fontSize: 11, color: '#64748B' }}>({b.accountNumber ? b.accountNumber.slice(-4) : '****'})</Text>
                                </View>
                                <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                                  ৳ {b.currentBalance.toLocaleString('en-IN')}
                                </Text>
                              </View>
                            ))}
                            {bankAccounts.length > 4 && (
                              <TouchableOpacity onPress={() => setActiveTab('accounts')} style={{ marginTop: 4 }}>
                                <Text style={{ fontSize: 11, color: '#0F172A', fontWeight: '700', textAlign: 'right' }}>
                                  View all {bankAccounts.length} accounts →
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}
                      </>
                    )}
                  </View>
                </View>

                <View style={[styles.gridCol, isDesktop && styles.colHalf]}>
                  <View style={styles.whiteCard}>
                    <View style={styles.cardHeaderRow}>
                      <Ionicons name="card-outline" size={16} color="#DC2626" />
                      <Text style={[styles.cardLabel, { color: '#DC2626' }]}>
                        LOANS & OUTSTANDING DEBT
                      </Text>
                    </View>
                    {loanList.length === 0 ? (
                      <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                        <Text style={{ fontSize: 13, color: '#64748B', fontStyle: 'italic' }}>
                          No loans recorded — zero debt!
                        </Text>
                      </View>
                    ) : (
                      <RadialGauge
                        score={totalLoans > 0 ? 80 : 0}
                        title={`৳ ${(totalLoans / 100000).toFixed(1)} Lakhs`}
                        subtitle="Bank & Personal Loans"
                        statusLabel="Total Debt"
                        statusColor={Colors.danger}
                        size={140}
                      />
                    )}
                  </View>
                </View>
              </View>

              {/* 10. Responsive 2-Column Grid: Incomes & Expenses */}
              <View style={[styles.gridRow, isDesktop && styles.gridRowTwoCol]}>
                <View style={[styles.gridCol, isDesktop && styles.colHalf]}>
                  <View style={styles.whiteCard}>
                    <FlowBreakdownBar
                      items={currentIncomeItems}
                      total={totalCurrentIncome}
                      title="THIS MONTH'S INCOMES"
                      totalFormatted={`৳ ${totalCurrentIncome.toLocaleString('en-IN')}`}
                    />
                  </View>
                </View>

                <View style={[styles.gridCol, isDesktop && styles.colHalf]}>
                  <View style={styles.whiteCard}>
                    <FlowBreakdownBar
                      items={currentExpenseItems}
                      total={totalCurrentExpense}
                      title="THIS MONTH'S EXPENSES"
                      totalFormatted={`৳ ${totalCurrentExpense.toLocaleString('en-IN')}`}
                    />
                  </View>
                </View>
              </View>
            </ScrollView>
          )}
        </View>
      </View>

      {/* Mobile Sticky Bottom Navigation Bar */}
      {!isDesktop && (
        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenDrawer={() => setMobileDrawerOpen(true)}
          onQuickEntryPress={() => openModal('expense')}
        />
      )}

      {/* Mobile Slide-Out Navigation Drawer */}
      <MobileDrawer
        visible={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickEntryPress={() => openModal('expense')}
        onOpenQrModal={() => setQrModalVisible(true)}
        onOpenAuthModal={openAuthModal}
        userProfile={user || { name: 'Sign In Required', avatar: '🔒', id: 'guest' }}
        isOnline={isOnline}
        pendingNotifCount={pendingNotifCount}
      />

      {/* Universal Data Entry Vault Modal */}
      <UniversalEntryModal
        visible={entryModalVisible}
        initialType={modalInitialType}
        onClose={() => setEntryModalVisible(false)}
        onSave={handleUniversalSave}
        onOpenCategorySetup={() => setActiveTab('categories')}
        onOpenVoiceInput={() => setVoiceModalVisible(true)}
        onOpenSmartScan={() => {
          setSmartScanInitialTab('scan_image');
          setSmartScanModalVisible(true);
        }}
      />

      {/* Global Instant Vault Search Modal */}
      <GlobalVaultSearchModal
        visible={globalSearchVisible}
        onClose={() => setGlobalSearchVisible(false)}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      {/* Smart Camera/Snapshot OCR, SMS Reader, Multi-Row Sheet & Recurring Hub */}
      <SmartScanSmsModal
        visible={smartScanModalVisible}
        initialTab={smartScanInitialTab}
        onClose={() => setSmartScanModalVisible(false)}
        onRecorded={() => reloadAllUserStores()}
      />

      {/* PWA Phone Install Modal */}
      <PwaInstallModal visible={qrModalVisible} onClose={() => setQrModalVisible(false)} />

      {/* User ID & Password Auth Modal (Mandatory Gate when Signed Out / New Device) */}
      <AuthModal visible={isAuthModalVisible || !user} onClose={closeAuthModal} />

      {/* App Lock PIN / Master Password Overlay */}
      <AppLockScreen />

      {/* Firebase Cloud Sync Engine Modal */}
      <FirebaseSyncModal
        visible={firebaseModalVisible}
        onClose={() => setFirebaseModalVisible(false)}
        userId={user?.id || ''}
        onDataRestored={() => {
          reloadAllUserStores();
        }}
      />

      {/* Notification Center & Audio Alerts Modal */}
      <NotificationCenterModal
        visible={notificationModalVisible}
        onClose={() => setNotificationModalVisible(false)}
        onNavigateToSchedules={() => setActiveTab('schedules')}
        onNavigateToSanchaypatra={() => setActiveTab('paper_assets')}
      />

      {/* AI Voice Data Input Modal */}
      <VoiceInputModal
        visible={voiceModalVisible}
        onClose={() => setVoiceModalVisible(false)}
        accounts={bankAccounts}
        onSaved={() => {
          setBankAccounts(TransactionManager.getAccountsWithCash());
          setExpensesState(TransactionManager.getStoredExpenses());
          setIncomesState(TransactionManager.getStoredIncomes());
        }}
      />
      {/* Floating 1-Tap Undo Toast Bar */}
      <UndoToastBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  appShell: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  mainContent: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  topUtilityBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    zIndex: 10,
    flexWrap: 'wrap',
    gap: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mobileMenuBtn: {
    padding: 6,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
  },
  pageTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  authHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  authHeaderBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  syncStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  syncDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  syncStatusText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  utilityOutlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: 38,
    minWidth: 38,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  utilityOutlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  notifBadge: {
    backgroundColor: '#0F172A',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    marginLeft: 2,
  },
  notifBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  primaryExecutiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 9,
    minHeight: 38,
    borderRadius: Radius.full,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 2,
  },
  primaryExecutiveBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  scrollArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  dashboardContainer: {
    padding: Spacing.lg,
    paddingBottom: 100,
    maxWidth: 1280,
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.md,
  },
  actionRibbon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: Spacing.xs,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.full,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  actionPillText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  gridRow: {
    flexDirection: 'column',
    gap: Spacing.md,
  },
  gridRowTwoCol: {
    flexDirection: 'row',
  },
  gridCol: {
    flex: 1,
  },
  colHalf: {
    width: '50%',
  },
  fullWidthBox: {
    width: '100%',
  },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    width: '100%',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  stockCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    width: '100%',
  },
  stockCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
  },
  stockIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#F0FDFA',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CCFBF1',
  },
  stockCardHeaderTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  stockCardAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
    letterSpacing: -0.5,
  },
  stockCardSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  stockCardRight: {
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 4,
  },
  trendPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  trendPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  stockTerminalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  stockTerminalBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0284C7',
  },
});
