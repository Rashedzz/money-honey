import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../../theme';
import { DynamicMoneyTree } from '../visuals/DynamicMoneyTree';
import { BankAccountItem } from '../../services/transactionManager';

export type SidebarTabType =
  | 'dashboard'
  | 'super_ai'
  | 'investments_hub'
  | 'register'
  | 'income_expense_details'
  | 'paper_assets'
  | 'planner'
  | 'projects'
  | 'reports'
  | 'categories'
  | 'stocks'
  | 'accounts'
  | 'loans'
  | 'schedules'
  | 'physical_assets'
  | 'expenses'
  | 'settings';

interface AppSidebarProps {
  activeTab: SidebarTabType;
  onSelectTab: (tab: SidebarTabType) => void;
  onSelectAccountForRegister?: (accountId: string) => void;
  bankAccounts?: BankAccountItem[];
  netWorth?: number;
  totalAssets?: number;
  totalDebt?: number;
  stocksValuation?: number;
  paperAssetsValuation?: number;
  physicalAssetsValuation?: number;
  onQuickEntryPress: () => void;
  onOpenQrModal?: () => void;
  onOpenAuthModal?: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  userProfile?: {
    id?: string;
    name: string;
    avatar?: string;
    photoUri?: string;
  };
  isOnline?: boolean;
  pendingNotifCount?: number;
  onOpenVoiceInput?: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  activeTab,
  onSelectTab,
  onSelectAccountForRegister,
  bankAccounts = [],
  netWorth = 0,
  totalAssets = 0,
  totalDebt = 0,
  stocksValuation = 0,
  paperAssetsValuation = 0,
  physicalAssetsValuation = 0,
  onQuickEntryPress,
  onOpenQrModal,
  onOpenAuthModal,
  isCollapsed,
  onToggleCollapse,
  userProfile = { id: 'guest', name: 'Sign In', avatar: '🔒' },
  isOnline = true,
  pendingNotifCount = 0,
  onOpenVoiceInput,
}) => {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [bankingExpanded, setBankingExpanded] = useState(true);
  const [investingExpanded, setInvestingExpanded] = useState(true);
  const [propertyExpanded, setPropertyExpanded] = useState(true);

  // Subtotals
  const totalBanking = bankAccounts.reduce((sum, a) => sum + (a.currentBalance || 0), 0);
  const totalInvesting = stocksValuation + paperAssetsValuation;
  const totalProperty = physicalAssetsValuation;

  const workspaceMenuItems: Array<{
    id: SidebarTabType;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    badge?: string;
  }> = [
    { id: 'dashboard', label: 'Overview Dashboard', icon: 'grid-outline' },
    { id: 'super_ai', label: 'AI Super Intelligence', icon: 'sparkles-outline', badge: 'AI' },
    { id: 'investments_hub', label: 'All Investments Hub', icon: 'layers-outline', badge: 'All' },
    { id: 'income_expense_details', label: 'Daily Cash Book', icon: 'swap-horizontal-outline' },
    { id: 'paper_assets', label: 'FDR, DPS & Sanchaypatra', icon: 'lock-closed-outline' },
    { id: 'stocks', label: 'DSE Stocks & Predictions', icon: 'trending-up-outline' },
    { id: 'accounts', label: 'Bank Accounts & Cash', icon: 'wallet-outline' },
    { id: 'register', label: 'All Transactions', icon: 'receipt-outline' },
    { id: 'expenses', label: 'Expenses & Budgets', icon: 'pie-chart-outline' },
    { id: 'physical_assets', label: 'Land, Gold & Property', icon: 'business-outline' },
    { id: 'projects', label: 'Projects Income & Cost', icon: 'briefcase-outline' },
    { id: 'loans', label: 'Loans & Monthly EMI', icon: 'card-outline' },
    { id: 'planner', label: 'Goals, Zakat & Calc', icon: 'calculator-outline' },
    { id: 'reports', label: 'Reports & Tax', icon: 'document-text-outline' },
    { id: 'categories', label: 'Categories & Limits', icon: 'pricetags-outline' },
    {
      id: 'schedules',
      label: 'Bills & Reminders',
      icon: 'calendar-outline',
      badge: pendingNotifCount > 0 ? `${pendingNotifCount}` : undefined,
    },
    { id: 'settings', label: 'Settings & Users', icon: 'settings-outline' },
  ];

  return (
    <View style={[styles.sidebar, isCollapsed && styles.sidebarCollapsed]}>
      {Platform.OS === 'web' && (
        // @ts-ignore
        <style dangerouslySetInnerHTML={{
          __html: `
            .sidebar-scrollbar-container::-webkit-scrollbar {
              width: 5px;
            }
            .sidebar-scrollbar-container::-webkit-scrollbar-track {
              background: rgba(15, 23, 42, 0.3);
            }
            .sidebar-scrollbar-container::-webkit-scrollbar-thumb {
              background: #334155;
              border-radius: 4px;
            }
            .sidebar-scrollbar-container::-webkit-scrollbar-thumb:hover {
              background: #475569;
            }
            .sidebar-scrollbar-container {
              scrollbar-width: thin;
              scrollbar-color: #334155 rgba(15, 23, 42, 0.3);
            }
          `,
        }} />
      )}

      {/* 1. Brand Header */}
      <View style={[styles.brandHeader, isCollapsed && styles.brandHeaderCollapsed]}>
        {!isCollapsed ? (
          <View style={styles.brandRow}>
            <DynamicMoneyTree size={34} />
            <View style={styles.brandTextCol}>
              <Text style={styles.brandTitle} numberOfLines={1}>Money-Honey</Text>
              <Text style={styles.brandTag} numberOfLines={1}>Personal Wealth Suite</Text>
            </View>
          </View>
        ) : (
          <DynamicMoneyTree size={30} />
        )}

        <TouchableOpacity
          style={styles.collapseBtn}
          onPress={onToggleCollapse}
          activeOpacity={0.7}
        >
          <Ionicons
            name={isCollapsed ? 'chevron-forward' : 'chevron-back'}
            size={14}
            color="#94A3B8"
          />
        </TouchableOpacity>
      </View>

      {/* 2. Quicken Net Worth Mini Card */}
      {!isCollapsed && (
        <View style={styles.netWorthWidget}>
          <Text style={styles.netWorthLabel}>CONSOLIDATED NET WORTH</Text>
          <Text style={styles.netWorthAmount} numberOfLines={1}>
            ৳ {netWorth.toLocaleString('en-IN')}
          </Text>
          <View style={styles.netWorthBreakdown}>
            <Text style={styles.assetsText} numberOfLines={1}>
              Assets: ৳{(totalAssets / 100000).toFixed(1)}L
            </Text>
            <Text style={styles.debtText} numberOfLines={1}>
              Debt: ৳{(totalDebt / 100000).toFixed(1)}L
            </Text>
          </View>
        </View>
      )}

      {/* 3. New Entry & Voice Quick Actions */}
      <View style={styles.quickEntryWrapper}>
        <View style={{ flexDirection: 'row', gap: 6, width: '100%' }}>
          <TouchableOpacity
            style={[styles.quickEntryBtn, { flex: 1 }, isCollapsed && styles.quickEntryBtnCollapsed]}
            onPress={onQuickEntryPress}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" />
            {!isCollapsed && <Text style={styles.quickEntryText}>New Entry</Text>}
          </TouchableOpacity>

          {onOpenVoiceInput && (
            <TouchableOpacity
              style={[
                styles.voiceQuickBtn,
                isCollapsed && styles.voiceQuickBtnCollapsed,
              ]}
              onPress={onOpenVoiceInput}
              activeOpacity={0.85}
              // @ts-ignore
              title="Voice Data Input"
            >
              <Ionicons name="mic-outline" size={17} color="#94A3B8" />
              {!isCollapsed && <Text style={styles.voiceQuickText}>Voice</Text>}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* 4. Scrollable Navigation (Enhanced with desktop & PWA visible scrollbar) */}
      <ScrollView
        showsVerticalScrollIndicator={true}
        style={styles.menuList}
        contentContainerStyle={styles.menuListContent}
        // @ts-ignore
        className="sidebar-scrollbar-container"
        dataSet={{ class: 'sidebar-scrollbar-container' }}
      >
        {/* WORKSPACES */}
        <View style={styles.navGroup}>
          {!isCollapsed && <Text style={styles.groupHeaderTitle}>WORKSPACES</Text>}

          {workspaceMenuItems.map((item) => {
            const isActive = activeTab === item.id;
            const isHovered = hoveredItem === item.id && !isActive;

            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.navItem,
                  isCollapsed && styles.navItemCollapsed,
                  isActive && styles.navItemActive,
                  isHovered && styles.navItemHovered,
                ]}
                onPress={() => onSelectTab(item.id)}
                activeOpacity={0.8}
                // @ts-ignore
                onMouseEnter={() => setHoveredItem(item.id)}
                onMouseLeave={() => setHoveredItem(null)}
              >
                {isActive && <View style={styles.activeBar} />}

                <Ionicons
                  name={item.icon}
                  size={18}
                  color={isActive ? '#38BDF8' : isHovered ? '#0284C7' : '#94A3B8'}
                />

                {!isCollapsed && (
                  <View style={styles.labelRow}>
                    <Text
                      style={[
                        styles.navLabel,
                        isActive && styles.navLabelActive,
                        isHovered && styles.navLabelHovered,
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                    {item.badge && (
                      <View
                        style={[
                          styles.badge,
                          isActive && styles.badgeActive,
                          item.id === 'schedules' && {
                            backgroundColor: '#EF4444',
                            borderRadius: 10,
                            minWidth: 18,
                            paddingHorizontal: 5,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            isActive && { color: '#38BDF8' },
                            item.id === 'schedules' && { color: '#FFFFFF', fontWeight: '900' },
                          ]}
                        >
                          {item.badge}
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ACCOUNTS ACCORDION */}
        {!isCollapsed && (
          <View style={[styles.navGroup, { marginTop: 12 }]}>
            <Text style={styles.groupHeaderTitle}>ACCOUNTS & BALANCES</Text>

            {/* BANKING */}
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => setBankingExpanded(!bankingExpanded)}
              activeOpacity={0.7}
            >
              <View style={styles.accordionHeaderLeft}>
                <Ionicons
                  name={bankingExpanded ? 'chevron-down' : 'chevron-forward'}
                  size={12}
                  color="#94A3B8"
                />
                <Text style={styles.accordionTitle}>BANKING & CASH</Text>
              </View>
              <Text style={styles.accordionSubtotal} numberOfLines={1}>
                ৳ {totalBanking.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>

            {bankingExpanded && (
              <View style={styles.accountSubList}>
                {bankAccounts.map((acc) => (
                  <TouchableOpacity
                    key={acc.id}
                    style={[styles.accountItemRow, hoveredItem === acc.id && styles.accountItemRowHovered]}
                    onPress={() => {
                      if (onSelectAccountForRegister) {
                        onSelectAccountForRegister(acc.id);
                      } else {
                        onSelectTab('register');
                      }
                    }}
                    activeOpacity={0.7}
                    // @ts-ignore
                    onMouseEnter={() => setHoveredItem(acc.id)}
                    onMouseLeave={() => setHoveredItem(null)}
                  >
                    <View style={styles.accountItemLeft}>
                      <View style={[styles.accountColorDot, { backgroundColor: acc.color || '#0284C7' }]} />
                      <Text style={styles.accountItemName} numberOfLines={1}>
                        {acc.bankName}
                      </Text>
                    </View>
                    <Text style={styles.accountItemBal} numberOfLines={1}>
                      ৳ {acc.currentBalance.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* INVESTING */}
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => setInvestingExpanded(!investingExpanded)}
              activeOpacity={0.7}
            >
              <View style={styles.accordionHeaderLeft}>
                <Ionicons
                  name={investingExpanded ? 'chevron-down' : 'chevron-forward'}
                  size={12}
                  color="#94A3B8"
                />
                <Text style={styles.accordionTitle}>INVESTING</Text>
              </View>
              <Text style={styles.accordionSubtotal} numberOfLines={1}>
                ৳ {totalInvesting.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>

            {investingExpanded && (
              <View style={styles.accountSubList}>
                <TouchableOpacity
                  style={[styles.accountItemRow, activeTab === 'stocks' && styles.accountItemRowActive]}
                  onPress={() => onSelectTab('stocks')}
                  activeOpacity={0.7}
                >
                  <View style={styles.accountItemLeft}>
                    <View style={[styles.accountColorDot, { backgroundColor: '#10B981' }]} />
                    <Text style={styles.accountItemName} numberOfLines={1}>DSE Equities</Text>
                  </View>
                  <Text style={styles.accountItemBal} numberOfLines={1}>
                    ৳ {stocksValuation.toLocaleString('en-IN')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.accountItemRow, activeTab === 'paper_assets' && styles.accountItemRowActive]}
                  onPress={() => onSelectTab('paper_assets')}
                  activeOpacity={0.7}
                >
                  <View style={styles.accountItemLeft}>
                    <View style={[styles.accountColorDot, { backgroundColor: '#8B5CF6' }]} />
                    <Text style={styles.accountItemName} numberOfLines={1}>Sanchaypatra & FDR</Text>
                  </View>
                  <Text style={styles.accountItemBal} numberOfLines={1}>
                    ৳ {paperAssetsValuation.toLocaleString('en-IN')}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* PROPERTY & DEBT */}
            <TouchableOpacity
              style={styles.accordionHeader}
              onPress={() => setPropertyExpanded(!propertyExpanded)}
              activeOpacity={0.7}
            >
              <View style={styles.accordionHeaderLeft}>
                <Ionicons
                  name={propertyExpanded ? 'chevron-down' : 'chevron-forward'}
                  size={12}
                  color="#94A3B8"
                />
                <Text style={styles.accordionTitle}>PROPERTY & DEBT</Text>
              </View>
              <Text style={styles.accordionSubtotal} numberOfLines={1}>
                ৳ {totalProperty.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>

            {propertyExpanded && (
              <View style={styles.accountSubList}>
                <TouchableOpacity
                  style={[styles.accountItemRow, activeTab === 'physical_assets' && styles.accountItemRowActive]}
                  onPress={() => onSelectTab('physical_assets')}
                  activeOpacity={0.7}
                >
                  <View style={styles.accountItemLeft}>
                    <View style={[styles.accountColorDot, { backgroundColor: '#D97706' }]} />
                    <Text style={styles.accountItemName} numberOfLines={1}>Physical Assets</Text>
                  </View>
                  <Text style={styles.accountItemBal} numberOfLines={1}>
                    ৳ {physicalAssetsValuation.toLocaleString('en-IN')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.accountItemRow, activeTab === 'loans' && styles.accountItemRowActive]}
                  onPress={() => onSelectTab('loans')}
                  activeOpacity={0.7}
                >
                  <View style={styles.accountItemLeft}>
                    <View style={[styles.accountColorDot, { backgroundColor: '#EF4444' }]} />
                    <Text style={styles.accountItemName} numberOfLines={1}>Debts & Loans</Text>
                  </View>
                  <Text style={[styles.accountItemBal, { color: '#EF4444' }]} numberOfLines={1}>
                    -৳ {totalDebt.toLocaleString('en-IN')}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* 5. Footer: Dedicated Mobile App Utility Button + User Profile */}
      <View style={styles.footerSection}>
        {/* Eye-Catching Mobile App & PWA Trigger in Sidebar Utility */}
        {!isCollapsed && onOpenQrModal && (
          <TouchableOpacity
            style={styles.mobileAppUtilityBtn}
            onPress={onOpenQrModal}
            activeOpacity={0.85}
          >
            <Ionicons name="phone-portrait-outline" size={15} color="#38BDF8" />
            <Text style={styles.mobileAppUtilityText} numberOfLines={1}>
              Install Mobile App (PWA)
            </Text>
            <Ionicons name="chevron-forward" size={12} color="#64748B" />
          </TouchableOpacity>
        )}

        {/* User Profile Bar */}
        <TouchableOpacity
          style={[styles.userPill, isCollapsed && styles.userPillCollapsed]}
          onPress={onOpenAuthModal}
          activeOpacity={0.85}
        >
          <View style={styles.avatar}>
            {userProfile.photoUri ? (
              <Image source={{ uri: userProfile.photoUri }} style={styles.avatarImg} />
            ) : (
              <Text style={{ fontSize: 16 }}>{userProfile.avatar || '👨‍💼'}</Text>
            )}
          </View>
          {!isCollapsed && (
            <View style={styles.userMeta}>
              <View style={styles.userNameRow}>
                <Text style={styles.userName} numberOfLines={1}>
                  {userProfile.name}
                </Text>
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isOnline ? '#10B981' : '#F59E0B' },
                  ]}
                />
              </View>
              <Text style={styles.userRole} numberOfLines={1}>
                @{userProfile.id || 'guest'} • {isOnline ? 'Online' : 'Local'}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sidebar: {
    width: 275,
    minWidth: 275,
    maxWidth: 275,
    backgroundColor: '#0B132B', // Deep Quicken Obsidian Navy
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    paddingVertical: Spacing.md,
    zIndex: 40,
    overflow: 'hidden',
  },
  sidebarCollapsed: {
    width: 68,
    minWidth: 68,
    maxWidth: 68,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 8,
  },
  brandHeaderCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 6,
    flexDirection: 'column',
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  brandTextCol: {
    flex: 1,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  brandTag: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    letterSpacing: 0.4,
    marginTop: 1,
  },
  collapseBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  netWorthWidget: {
    marginHorizontal: 12,
    marginVertical: 4,
    backgroundColor: '#1E293B',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  netWorthLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  netWorthAmount: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 2,
    letterSpacing: -0.3,
  },
  netWorthBreakdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  assetsText: {
    fontSize: 11,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  debtText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  quickEntryWrapper: {
    paddingHorizontal: 12,
    marginVertical: 6,
  },
  quickEntryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingVertical: 8.5,
    borderRadius: Radius.md,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  quickEntryBtnCollapsed: {
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  quickEntryText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  voiceQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingVertical: 8.5,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
  },
  voiceQuickBtnCollapsed: {
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  voiceQuickText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#94A3B8',
  },
  menuList: {
    flex: 1,
    paddingHorizontal: 10,
    ...Platform.select({
      web: {
        overflowY: 'auto',
        overflowX: 'hidden',
      } as any,
      default: {
        overflow: 'hidden',
      },
    }),
  },
  menuListContent: {
    paddingBottom: 110, // Generous padding so lower menus (Physical Assets, Debt/Loans, Settings, Profile) are always reachable
  },
  navGroup: {
    marginBottom: 6,
  },
  groupHeaderTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7.5,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    marginVertical: 1,
    position: 'relative',
  },
  navItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  navItemActive: {
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
  },
  navItemHovered: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    width: 3,
    backgroundColor: '#3B82F6',
    borderRadius: 1.5,
  },
  labelRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  navLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  navLabelHovered: {
    color: '#38BDF8',
  },
  badge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  badgeActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.35)',
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#94A3B8',
  },
  accordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: '#111D38',
    borderRadius: 6,
    marginTop: 4,
    marginBottom: 2,
  },
  accordionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  accordionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  accordionSubtotal: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#E2E8F0',
  },
  accountSubList: {
    paddingLeft: 4,
    gap: 1.5,
  },
  accountItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 5,
  },
  accountItemRowHovered: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  accountItemRowActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.15)',
  },
  accountItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  accountColorDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  accountItemName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#CBD5E1',
    flex: 1,
  },
  accountItemBal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#F1F5F9',
    flexShrink: 0,
    marginLeft: 6,
  },
  footerSection: {
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    gap: 6,
  },
  mobileAppUtilityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111D38',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  mobileAppUtilityText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#38BDF8',
    flex: 1,
    marginLeft: 6,
  },
  userPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#111D38',
    padding: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  userPillCollapsed: {
    justifyContent: 'center',
    padding: 6,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImg: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  userMeta: {
    flex: 1,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
    flex: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  userRole: {
    fontSize: 11.5,
    color: '#94A3B8',
    marginTop: 1,
  },
});
