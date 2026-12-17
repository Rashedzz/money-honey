import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SidebarTabType } from './AppSidebar';

interface MobileBottomNavProps {
  activeTab: SidebarTabType;
  onSelectTab: (tab: SidebarTabType) => void;
  onOpenDrawer: () => void;
  onQuickEntryPress: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenDrawer,
  onQuickEntryPress,
}) => {
  return (
    <View style={styles.bottomBar}>
      {/* 1. Home Overview */}
      <TouchableOpacity
        style={styles.navItem}
        onPress={() => onSelectTab('dashboard')}
        activeOpacity={0.8}
      >
        <Ionicons
          name={activeTab === 'dashboard' ? 'grid' : 'grid-outline'}
          size={21}
          color={activeTab === 'dashboard' ? '#0F172A' : '#64748B'}
        />
        <Text style={[styles.navLabel, activeTab === 'dashboard' && styles.navLabelActive]}>
          Home
        </Text>
      </TouchableOpacity>

      {/* 2. AI Super Intelligence */}
      <TouchableOpacity
        style={styles.navItem}
        onPress={() => onSelectTab('super_ai')}
        activeOpacity={0.8}
      >
        <Ionicons
          name={activeTab === 'super_ai' ? 'sparkles' : 'sparkles-outline'}
          size={21}
          color={activeTab === 'super_ai' ? '#0F172A' : '#64748B'}
        />
        <Text
          style={[
            styles.navLabel,
            activeTab === 'super_ai' && styles.navLabelActive,
          ]}
        >
          AI Brain
        </Text>
      </TouchableOpacity>

      {/* 3. Center Quick Add Button (Expense, Income, FDR, DPS, Sanchaypatra, Transfer) */}
      <TouchableOpacity
        style={styles.centerAddBtn}
        onPress={onQuickEntryPress}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={28} color="#FFFFFF" />
      </TouchableOpacity>

      {/* 4. All Investments Hub (Sanchaypatra, FDR, DPS, Stocks, Assets, Projects) */}
      <TouchableOpacity
        style={styles.navItem}
        onPress={() => onSelectTab('investments_hub')}
        activeOpacity={0.8}
      >
        <Ionicons
          name={activeTab === 'investments_hub' ? 'layers' : 'layers-outline'}
          size={21}
          color={activeTab === 'investments_hub' ? '#0F172A' : '#64748B'}
        />
        <Text style={[styles.navLabel, activeTab === 'investments_hub' && styles.navLabelActive]}>
          Invest Hub
        </Text>
      </TouchableOpacity>

      {/* 5. Full Menu Drawer */}
      <TouchableOpacity
        style={styles.navItem}
        onPress={onOpenDrawer}
        activeOpacity={0.8}
      >
        <Ionicons name="menu" size={23} color="#64748B" />
        <Text style={styles.navLabel}>Menu</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 72,
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1.5,
    borderTopColor: '#CBD5E1',
    paddingHorizontal: 8,
    position: 'relative',
    zIndex: 20,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    minWidth: 0,
  },
  navLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 3,
  },
  navLabelActive: {
    color: '#0F172A',
    fontWeight: '900',
  },
  centerAddBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -18,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 6,
  },
});
