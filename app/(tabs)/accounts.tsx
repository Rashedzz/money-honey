import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, Radius } from '../../src/theme';
import { GlassCard } from '../../src/components/shared/GlassCard';
import { useAuth, getLocalVaultSecretKey } from '../../src/auth/AuthContext';
import {
  encryptVaultSecret,
  decryptVaultSecret,
  isEncryptedVaultSecret,
} from '../../src/utils/cryptoVault';
import { FirebaseSyncService } from '../../src/services/firebaseSync';
import { FormDraftManager } from '../../src/utils/formDrafts';
import { BiometricService } from '../../src/utils/biometrics';
import {
  TransactionManager,
  BankAccountItem,
  CASH_IN_HAND_ID,
  subscribeToBalanceUpdates,
} from '../../src/services/transactionManager';
import { AccountRecoveryService } from '../../src/services/accountRecoveryService';
import { AuditUndoService } from '../../src/services/auditUndoService';
import { UniversalEntryModal, EntryType } from '../../src/components/modals/UniversalEntryModal';
import { AccountStatementView } from '../../src/components/accounts/AccountStatementView';
import { showToast } from '../../src/components/shared/GlobalDialogHost';

export type { BankAccountItem };

export const getStoredBankAccounts = (): BankAccountItem[] => {
  return TransactionManager.getAccountsWithCash();
};

export const saveStoredBankAccounts = (list: BankAccountItem[], userId?: string) => {
  TransactionManager.saveAccounts(list, userId);
};

export default function AccountsScreen() {
  const { user, verifyCurrentUserPassword, unlockAppWithPin } = useAuth();
  const [accounts, setAccounts] = useState<BankAccountItem[]>(() => {
    const raw = TransactionManager.getAccountsWithCash();
    if (raw.length === 0) {
      const recovered = AccountRecoveryService.recoverAccounts(false);
      return recovered.accounts;
    }
    return raw;
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccountItem | null>(null);
  const [expandedStatementAccountId, setExpandedStatementAccountId] = useState<string | null>(null);

  // Quick Action Modals
  const [entryModalVisible, setEntryModalVisible] = useState(false);
  const [entryModalType, setEntryModalType] = useState<EntryType>('withdrawal');

  // Form State
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [routingNumber, setRoutingNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [address, setAddress] = useState('');
  const [accountType, setAccountType] = useState<BankAccountItem['accountType']>('Savings');
  const [initialBalance, setInitialBalance] = useState('');
  const [bankAppId, setBankAppId] = useState('');
  const [bankAppPassword, setBankAppPassword] = useState('');

  // Security Unlock State
  const [unlockedAccounts, setUnlockedAccounts] = useState<Record<string, boolean>>({});
  const [securityModalTarget, setSecurityModalTarget] = useState<string | null>(null);
  const [securityInputPin, setSecurityInputPin] = useState('');
  const [securityError, setSecurityError] = useState('');

  useEffect(() => {
    const checkAndLoad = () => {
      const current = getStoredBankAccounts();
      if (current.length === 0) {
        const recovered = AccountRecoveryService.recoverAccounts(false, user?.id || null);
        setAccounts(recovered.accounts);
      } else {
        setAccounts(current);
      }
    };
    checkAndLoad();
    const unsub = subscribeToBalanceUpdates(checkAndLoad);
    if (typeof window !== 'undefined') {
      window.addEventListener('mh_user_switched', checkAndLoad);
    }

    // Restore draft if user minimized app while filling
    const draft = FormDraftManager.loadDraft('account_form', {
      bankName: '',
      accountName: '',
      accountNumber: '',
      routingNumber: '',
      branch: '',
      address: '',
      accountType: 'Savings',
      initialBalance: '',
      bankAppId: '',
      isOpen: false,
    });
    if (draft.isOpen || draft.bankName || draft.accountNumber) {
      setBankName(draft.bankName || '');
      setAccountName(draft.accountName || '');
      setAccountNumber(draft.accountNumber || '');
      setRoutingNumber(draft.routingNumber || '');
      setBranch(draft.branch || '');
      setAddress(draft.address || '');
      if (draft.accountType) setAccountType(draft.accountType as any);
      setInitialBalance(draft.initialBalance || '');
      setBankAppId(draft.bankAppId || '');
      if (draft.isOpen) setShowAddForm(true);
    }

    return () => {
      unsub();
      if (typeof window !== 'undefined') {
        window.removeEventListener('mh_user_switched', checkAndLoad);
      }
    };
  }, [user?.id]);

  // Auto-save draft on any change when creating
  useEffect(() => {
    if (!editingAccount && (showAddForm || bankName || accountNumber || routingNumber)) {
      FormDraftManager.saveDraft('account_form', {
        bankName,
        accountName,
        accountNumber,
        routingNumber,
        branch,
        address,
        accountType,
        initialBalance,
        bankAppId,
        isOpen: showAddForm,
      });
    }
  }, [showAddForm, bankName, accountName, accountNumber, routingNumber, branch, address, accountType, initialBalance, bankAppId, editingAccount]);

  const updateAccountsList = (updated: BankAccountItem[]) => {
    setAccounts(updated);
    // saveStoredBankAccounts atomically writes localStorage + vault backup, stamps timestamp,
    // pushes once to Firebase with active userId, and notifies all listening screens.
    saveStoredBankAccounts(updated, user?.id);
  };

  const totalBalance = accounts.reduce((sum, a) => sum + a.currentBalance, 0);

  const resetForm = () => {
    FormDraftManager.clearDraft('account_form');
    setBankName('');
    setAccountName('');
    setAccountNumber('');
    setRoutingNumber('');
    setBranch('');
    setAddress('');
    setInitialBalance('');
    setBankAppId('');
    setBankAppPassword('');
    setEditingAccount(null);
    setShowAddForm(false);
  };

  const handleOpenEdit = (acc: BankAccountItem) => {
    if (editingAccount?.id === acc.id) {
      resetForm();
      return;
    }
    setShowAddForm(false);
    setEditingAccount(acc);
    setBankName(acc.bankName);
    setAccountName(acc.accountName);
    setAccountNumber(acc.accountNumber);
    setRoutingNumber(acc.routingNumber || '');
    setBranch(acc.branch || '');
    setAddress(acc.address || '');
    setAccountType(acc.accountType);
    setInitialBalance(acc.currentBalance.toString());
    setBankAppId(acc.bankAppId || '');
    // Do not prefill encrypted bank password unless user explicitly enters a replacement
    setBankAppPassword('');
  };

  const handleDelete = (id: string) => {
    Alert.alert(
      'Confirm Deletion',
      'Are you sure you want to delete this bank account from your vault?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const updated = accounts.filter((a) => a.id !== id);
            updateAccountsList(updated);
          },
        },
      ]
    );
  };

  const handleSaveAccount = () => {
    const cleanedBalStr = initialBalance.replace(/[^0-9.-]/g, '').trim();
    if (!bankName.trim() || cleanedBalStr === '' || isNaN(Number(cleanedBalStr))) {
      Alert.alert('Required', 'Please enter a valid Bank/Institution Name and numeric Balance (0 or greater).');
      return;
    }

    const parsedBal = Math.max(0, Number(cleanedBalStr));
    const vaultKey = getLocalVaultSecretKey(user?.id);
    const encryptedPw = bankAppPassword.trim()
      ? encryptVaultSecret(bankAppPassword.trim(), vaultKey)
      : editingAccount?.bankAppPassword || '';

    const beforeSnapshot = AuditUndoService.captureCheckpoint();

    if (editingAccount) {
      // Edit existing (supports lowering balance to any amount including ৳0!)
      const oldBal = editingAccount.currentBalance || 0;
      const updated = accounts.map((a) =>
        a.id === editingAccount.id
          ? {
              ...a,
              bankName: bankName.trim(),
              accountName: accountName.trim() || `${bankName} Account`,
              accountNumber: accountNumber.trim(),
              routingNumber: routingNumber.trim(),
              branch: branch.trim(),
              address: address.trim(),
              accountType,
              currentBalance: parsedBal,
              bankAppId: bankAppId.trim(),
              bankAppPassword: encryptedPw,
            }
          : a
      );
      updateAccountsList(updated);
      AuditUndoService.recordAction({
        actionType: 'ACCOUNT_UPDATED',
        summary: `Updated ${bankName.trim()} balance: ৳${oldBal.toLocaleString('en-IN')} → ৳${parsedBal.toLocaleString('en-IN')}`,
        amount: parsedBal,
        beforeSnapshot,
      });
      showToast(`Saved ${bankName.trim()}: ৳${parsedBal.toLocaleString('en-IN')}`);
    } else {
      // Create new
      const newAcc: BankAccountItem = {
        id: `ACC-${Math.floor(100 + Math.random() * 900)}`,
        bankName: bankName.trim(),
        accountName: accountName.trim() || `${bankName} Account`,
        accountNumber: accountNumber.trim() || '0000',
        routingNumber: routingNumber.trim(),
        branch: branch.trim(),
        address: address.trim(),
        accountType,
        currentBalance: parsedBal,
        bankAppId: bankAppId.trim(),
        bankAppPassword: encryptedPw,
        color: '#0284C7',
      };
      updateAccountsList([newAcc, ...accounts]);
      AuditUndoService.recordAction({
        actionType: 'ACCOUNT_UPDATED',
        summary: `Added account ${newAcc.bankName} (৳${parsedBal.toLocaleString('en-IN')})`,
        amount: parsedBal,
        beforeSnapshot,
      });
      showToast(`Added ${newAcc.bankName}: ৳${parsedBal.toLocaleString('en-IN')}`);
    }

    resetForm();
  };

  const [isBiometricPrompting, setIsBiometricPrompting] = useState(false);

  const handleUnlockCredentials = async (accountId: string) => {
    setSecurityModalTarget(accountId);
    setSecurityInputPin('');
    setSecurityError('');
    // Automatically attempt biometric prompt on mobile devices
    try {
      const hasBio = await BiometricService.isBiometricAvailable();
      if (hasBio) {
        handleBiometricUnlock(accountId);
      }
    } catch (e) {}
  };

  const handleBiometricUnlock = async (targetId?: string) => {
    const actId = targetId || securityModalTarget;
    if (!actId) return;

    setIsBiometricPrompting(true);
    setSecurityError('');
    try {
      const res = await BiometricService.authenticateWithBiometrics(
        'Scan fingerprint or use screen lock to view bank credentials'
      );
      if (res.success) {
        setUnlockedAccounts((prev) => ({ ...prev, [actId]: true }));
        setSecurityModalTarget(null);
        // Auto-relock after 60 seconds
        setTimeout(() => {
          setUnlockedAccounts((prev) => ({ ...prev, [actId]: false }));
        }, 60000);
      } else if (res.error && !res.error.includes('cancelled')) {
        setSecurityError(res.error);
      }
    } catch (e: any) {
      setSecurityError(e?.message || 'Biometric authentication failed');
    } finally {
      setIsBiometricPrompting(false);
    }
  };

  const verifySecurityCode = async () => {
    const code = securityInputPin.trim();
    if (!code) {
      setSecurityError('Please enter your Account Password or App Lock PIN.');
      return;
    }

    const validPassword = await verifyCurrentUserPassword(code);
    const validPin = validPassword ? true : await unlockAppWithPin(code);

    if (!validPassword && !validPin) {
      setSecurityError('Incorrect Account Password or App Lock PIN. Access denied.');
      return;
    }

    const targetId = securityModalTarget;
    if (targetId) {
      setUnlockedAccounts((prev) => ({ ...prev, [targetId]: true }));
      // Auto-relock after 30 seconds for banking security
      setTimeout(() => {
        setUnlockedAccounts((prev) => ({ ...prev, [targetId]: false }));
      }, 30000);
    }

    setSecurityInputPin('');
    setSecurityError('');
    setSecurityModalTarget(null);
  };

  const handleRecoverAccounts = () => {
    const res = AccountRecoveryService.recoverAccounts(true, user?.id || null);
    setAccounts(res.accounts);
    Alert.alert(
      res.success ? '🛡️ Vault Accounts Retrieved' : 'Vault Notice',
      res.message
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Total Liquid Balance Hero Card */}
      <GlassCard style={styles.summaryCard} padding={20} glowColor={Colors.primary}>
        <View style={styles.summaryRow}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.summaryLabel}>TOTAL LIQUID CASH IN HAND & BANKS</Text>
            <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit>
              ৳ {totalBalance.toLocaleString('en-IN')}
            </Text>
            <Text style={styles.summarySub}>
              ৳ {(totalBalance / 100000).toFixed(2)} Lakhs Liquid Reserves • {accounts.length} Accounts
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <TouchableOpacity
              style={[styles.outlineBtn]}
              onPress={handleRecoverAccounts}
              activeOpacity={0.85}
            >
              <Ionicons name="shield-checkmark-outline" size={15} color="#475569" />
              <Text style={styles.outlineBtnText}>Recover Data</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => {
                if (showAddForm && !editingAccount) {
                  resetForm();
                } else {
                  resetForm();
                  setShowAddForm(true);
                }
              }}
              activeOpacity={0.85}
            >
              <Ionicons name={showAddForm && !editingAccount ? 'close' : 'add'} size={18} color="#FFFFFF" />
              <Text style={styles.addBtnText}>
                {showAddForm && !editingAccount ? 'Cancel' : '+ Add Bank Account'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </GlassCard>

      {/* Quick Action Ribbon: Withdrawal, Transfer, Income, Expense */}
      <View style={styles.actionRibbon}>
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            setEntryModalType('withdrawal');
            setEntryModalVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="cash-outline" size={16} color="#475569" />
          <Text style={styles.actionBtnText}>Cash Withdrawal</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            setEntryModalType('transfer');
            setEntryModalVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="swap-horizontal" size={16} color="#475569" />
          <Text style={styles.actionBtnText}>Bank Transfer</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            setEntryModalType('income');
            setEntryModalVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="add-circle-outline" size={16} color="#16A34A" />
          <Text style={styles.actionBtnText}>+ Add Income</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            setEntryModalType('expense');
            setEntryModalVisible(true);
          }}
          activeOpacity={0.85}
        >
          <Ionicons name="remove-circle-outline" size={16} color="#DC2626" />
          <Text style={styles.actionBtnText}>Record Expense</Text>
        </TouchableOpacity>
      </View>

      {/* Add New Bank Account Form (Top — strictly for + Add Bank Account; Edit opens inline inside the clicked card!) */}
      {showAddForm && !editingAccount && (
        <GlassCard style={styles.formCard} padding={20} glowColor={Colors.primary}>
          <Text style={styles.formTitle}>
            Add Bank Account, Wallet or Cash Reserve
          </Text>

          <Text style={styles.inputLabel}>BANK OR INSTITUTION NAME *</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Eastern Bank Ltd., Dutch-Bangla, City Bank, bKash"
            placeholderTextColor="#94A3B8"
            value={bankName}
            onChangeText={setBankName}
          />

          <View style={styles.formRow}>
            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>ACCOUNT NAME / NICKNAME</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Salary A/C, Daily Expenses"
                placeholderTextColor="#94A3B8"
                value={accountName}
                onChangeText={setAccountName}
              />
            </View>

            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>ACCOUNT NUMBER</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 1029384729"
                placeholderTextColor="#94A3B8"
                value={accountNumber}
                onChangeText={setAccountNumber}
              />
            </View>
          </View>

          <View style={styles.formRow}>
            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>ROUTING NUMBER (9 DIGITS - BEFTN / NPSB / RTGS)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 095261234 (BEFTN Routing Number)"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                maxLength={9}
                value={routingNumber}
                onChangeText={setRoutingNumber}
              />
            </View>

            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>BRANCH NAME</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Gulshan 1 Branch"
                placeholderTextColor="#94A3B8"
                value={branch}
                onChangeText={setBranch}
              />
            </View>

            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>BRANCH ADDRESS / LOCATION</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Plot 15, Road 11, Dhaka"
                placeholderTextColor="#94A3B8"
                value={address}
                onChangeText={setAddress}
              />
            </View>
          </View>

          <View style={styles.formRow}>
            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>ACCOUNT TYPE</Text>
              <View style={styles.typeSelectorRow}>
                {(['Savings', 'Salary', 'Current', 'MFS Wallet', 'Physical Cash'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.typeOption, accountType === t && styles.typeOptionActive]}
                    onPress={() => setAccountType(t)}
                  >
                    <Text style={[styles.typeOptionText, accountType === t && styles.typeOptionTextActive]}>
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.formCol}>
              <Text style={styles.inputLabel}>CURRENT BALANCE (৳) *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 250000"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                value={initialBalance}
                onChangeText={setInitialBalance}
              />
            </View>
          </View>

          {/* Secure Bank App Credentials Section */}
          <View style={styles.securityBox}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Ionicons name="shield-checkmark" size={16} color="#16A34A" />
              <Text style={styles.securityBoxTitle}>
                BANK APP DIGITAL CREDENTIALS VAULT (PROTECTED & ENCRYPTED)
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: '#64748B', marginBottom: Spacing.sm }}>
              Stored encrypted on your local device. Protected by your device lock / security code.
            </Text>

            <View style={styles.formRow}>
              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>BANK APP USER ID / LOGIN ID</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. rashed_citytouch"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  value={bankAppId}
                  onChangeText={setBankAppId}
                />
              </View>

              <View style={styles.formCol}>
                <Text style={styles.inputLabel}>BANK APP PASSWORD / MPIN</Text>
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry
                  value={bankAppPassword}
                  onChangeText={setBankAppPassword}
                />
              </View>
            </View>
          </View>

          <TouchableOpacity style={styles.submitBtn} onPress={handleSaveAccount} activeOpacity={0.85}>
            <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
            <Text style={styles.submitBtnText}>
              {editingAccount ? 'Update Bank Account' : 'Save Account to Vault'}
            </Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {/* Account List Cards */}
      <Text style={styles.sectionHeading}>ENLISTED BANK & CASH ACCOUNTS ({accounts.length})</Text>

      {accounts.length === 0 ? (
        <GlassCard style={{ alignItems: 'center', padding: 32 }} padding={32}>
          <Ionicons name="wallet-outline" size={48} color="#0284C7" />
          <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 10 }}>
            No Bank Accounts Enlisted Yet
          </Text>
          <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 4, maxWidth: 380 }}>
            Click "+ Add Bank Account" above to register your savings, current, MFS wallet, or cash vaults.
          </Text>
        </GlassCard>
      ) : (
        <View style={styles.accList}>
          {accounts.map((acc) => {
            const isUnlocked = !!unlockedAccounts[acc.id];

            return (
              <GlassCard key={acc.id} style={styles.accCard} padding={18} glowColor={acc.color}>
                {/* 1. Card Top: Bank Identity & Action Buttons (Edit & Delete) */}
                <View style={styles.cardHeader}>
                  <View style={styles.cardLeft}>
                    <View style={styles.bankIcon}>
                      <Ionicons
                        name={acc.accountType === 'Physical Cash' ? 'cash' : acc.accountType === 'MFS Wallet' ? 'phone-portrait' : 'business'}
                        size={22}
                        color="#0284C7"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={styles.accBankName}>{acc.bankName}</Text>
                        <View style={styles.typeBadge}>
                          <Text style={styles.typeBadgeText}>{acc.accountType}</Text>
                        </View>
                      </View>
                      <Text style={styles.accName}>{acc.accountName}</Text>
                      <Text style={styles.accNum}>
                        A/C: {acc.accountNumber} • {acc.branch || 'Main Branch'}
                        {acc.address ? ` (${acc.address})` : ''}
                      </Text>
                      {acc.routingNumber ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                          <Text style={[styles.accNum, { color: '#0284C7', fontWeight: '800' }]}>
                            BEFTN Routing: {acc.routingNumber}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                navigator.clipboard.writeText(acc.routingNumber || '');
                                Alert.alert('Copied', `Routing Number ${acc.routingNumber} copied to clipboard!`);
                              }
                            }}
                            style={{ paddingHorizontal: 4, paddingVertical: 2 }}
                          >
                            <Ionicons name="copy-outline" size={13} color="#0284C7" />
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Top Right Action Buttons (Edit & Delete) */}
                  <View style={styles.headerActions}>
                    <TouchableOpacity
                      style={[
                        styles.smallActionBtn,
                        editingAccount?.id === acc.id && {
                          backgroundColor: '#0F172A',
                          borderColor: '#0F172A',
                        },
                      ]}
                      onPress={() => handleOpenEdit(acc)}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={editingAccount?.id === acc.id ? 'close' : 'pencil'}
                        size={13}
                        color={editingAccount?.id === acc.id ? '#FFFFFF' : '#0F172A'}
                      />
                      <Text
                        style={[
                          styles.smallActionText,
                          { color: editingAccount?.id === acc.id ? '#FFFFFF' : '#0F172A' },
                        ]}
                      >
                        {editingAccount?.id === acc.id ? 'Close Edit' : 'Edit'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={[styles.smallActionBtn, styles.deleteActionBtn]} onPress={() => handleDelete(acc.id)} activeOpacity={0.75}>
                      <Ionicons name="trash-outline" size={13} color="#DC2626" />
                      <Text style={[styles.smallActionText, { color: '#DC2626' }]}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* INLINE IN-PLACE EDIT FORM (Appears right where user clicked Edit — zero scrolling to top!) */}
                {editingAccount?.id === acc.id && (
                  <View style={styles.inlineEditPanel}>
                    <View style={styles.inlineEditHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Ionicons name="create-outline" size={18} color="#0F172A" />
                        <Text style={styles.inlineEditTitle}>
                          Editing {acc.bankName} — Update Fields Right Here
                        </Text>
                      </View>
                      <TouchableOpacity onPress={resetForm} style={styles.inlineCancelPill}>
                        <Text style={styles.inlineCancelPillText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.inputLabel}>BANK OR INSTITUTION NAME *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. Sonali Bank PLC, BRAC Bank, City Bank, bKash"
                      placeholderTextColor="#94A3B8"
                      value={bankName}
                      onChangeText={setBankName}
                    />

                    <View style={styles.formRow}>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>ACCOUNT NAME / NICKNAME</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. Salary A/C, Savings"
                          placeholderTextColor="#94A3B8"
                          value={accountName}
                          onChangeText={setAccountName}
                        />
                      </View>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>ACCOUNT NUMBER</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 1029384729"
                          placeholderTextColor="#94A3B8"
                          value={accountNumber}
                          onChangeText={setAccountNumber}
                        />
                      </View>
                    </View>

                    <View style={styles.formRow}>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>ROUTING NUMBER (9 DIGITS)</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 200270000"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          maxLength={9}
                          value={routingNumber}
                          onChangeText={setRoutingNumber}
                        />
                      </View>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>BRANCH NAME</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. Motijheel Principal Branch"
                          placeholderTextColor="#94A3B8"
                          value={branch}
                          onChangeText={setBranch}
                        />
                      </View>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>BRANCH ADDRESS</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. Dhaka"
                          placeholderTextColor="#94A3B8"
                          value={address}
                          onChangeText={setAddress}
                        />
                      </View>
                    </View>

                    <View style={styles.formRow}>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>ACCOUNT TYPE</Text>
                        <View style={styles.typeSelectorRow}>
                          {(['Savings', 'Salary', 'Current', 'MFS Wallet', 'Physical Cash'] as const).map((t) => (
                            <TouchableOpacity
                              key={t}
                              style={[styles.typeOption, accountType === t && styles.typeOptionActive]}
                              onPress={() => setAccountType(t)}
                            >
                              <Text style={[styles.typeOptionText, accountType === t && styles.typeOptionTextActive]}>
                                {t}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                      <View style={styles.formCol}>
                        <Text style={styles.inputLabel}>CURRENT BALANCE (৳) *</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 250000"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={initialBalance}
                          onChangeText={setInitialBalance}
                        />
                      </View>
                    </View>

                    <View style={styles.securityBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <Ionicons name="shield-checkmark" size={16} color="#16A34A" />
                        <Text style={styles.securityBoxTitle}>
                          UPDATE BANK APP CREDENTIALS (OPTIONAL — ENCRYPTED)
                        </Text>
                      </View>
                      <View style={styles.formRow}>
                        <View style={styles.formCol}>
                          <Text style={styles.inputLabel}>BANK APP USER ID</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="App Login ID"
                            placeholderTextColor="#94A3B8"
                            autoCapitalize="none"
                            value={bankAppId}
                            onChangeText={setBankAppId}
                          />
                        </View>
                        <View style={styles.formCol}>
                          <Text style={styles.inputLabel}>NEW PASSWORD / MPIN (LEAVE BLANK TO KEEP)</Text>
                          <TextInput
                            style={styles.input}
                            placeholder="Leave blank to keep existing"
                            placeholderTextColor="#94A3B8"
                            secureTextEntry
                            value={bankAppPassword}
                            onChangeText={setBankAppPassword}
                          />
                        </View>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                      <TouchableOpacity
                        style={styles.inlineSecondaryCancelBtn}
                        onPress={resetForm}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.inlineSecondaryCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.submitBtn, { flex: 1, marginTop: 0 }]}
                        onPress={handleSaveAccount}
                        activeOpacity={0.85}
                      >
                        <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                        <Text style={styles.submitBtnText}>Save Account Changes</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* 2. Card Bottom: Dedicated Balance Container (Below the bank info) */}
                <View style={styles.balanceContainer}>
                  <View style={styles.balanceLabelRow}>
                    <Ionicons name="wallet-outline" size={15} color="#0284C7" />
                    <Text style={styles.balLabel}>AVAILABLE BALANCE</Text>
                  </View>
                  <View style={styles.balanceAmountRow}>
                    <Text style={styles.balAmount}>৳ {acc.currentBalance.toLocaleString('en-IN')}</Text>
                    <View style={styles.lakhsBadge}>
                      <Text style={styles.lakhsBadgeText}>
                        (৳ {(acc.currentBalance / 100000).toFixed(2)} Lakhs)
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Bank App Digital Credentials Vault Section */}
                <View style={styles.credentialsRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name={isUnlocked ? 'lock-open' : 'lock-closed'} size={15} color={isUnlocked ? '#16A34A' : '#64748B'} />
                    <Text style={styles.credentialsTitle}>
                      BANK APP LOGIN CREDENTIALS:
                    </Text>
                  </View>

                  {isUnlocked ? (
                    <View style={styles.unlockedBox}>
                      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Text style={styles.credText}>
                          App ID: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{acc.bankAppId || 'Not set'}</Text>
                        </Text>
                        <Text style={styles.credText}>
                          Password:{' '}
                          <Text style={{ fontWeight: '800', color: '#0F172A' }}>
                            {(() => {
                              if (!acc.bankAppPassword) return 'Not set';
                              if (isEncryptedVaultSecret(acc.bankAppPassword)) {
                                return (
                                  decryptVaultSecret(acc.bankAppPassword, getLocalVaultSecretKey(user?.id)) ||
                                  'Encrypted (unlock with original key)'
                                );
                              }
                              return acc.bankAppPassword;
                            })()}
                          </Text>
                        </Text>
                        <Text style={{ fontSize: 11, color: '#16A34A', fontWeight: '700' }}>
                          ⏱️ Auto-locking in 30s
                        </Text>
                      </View>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.viewCredBtn}
                      onPress={() => handleUnlockCredentials(acc.id)}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="eye-outline" size={14} color="#0284C7" />
                      <Text style={styles.viewCredBtnText}>Unlock & View App ID / Password</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* 4. Cash Flow Graph, Debit & Credit Statement Toggle Button */}
                <TouchableOpacity
                  style={[
                    styles.statementToggleBtn,
                    expandedStatementAccountId === acc.id && styles.statementToggleBtnActive,
                  ]}
                  onPress={() =>
                    setExpandedStatementAccountId(
                      expandedStatementAccountId === acc.id ? null : acc.id
                    )
                  }
                  activeOpacity={0.85}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <Ionicons
                      name={expandedStatementAccountId === acc.id ? 'bar-chart' : 'analytics-outline'}
                      size={15}
                      color={expandedStatementAccountId === acc.id ? '#FFFFFF' : '#475569'}
                    />
                    <Text
                      style={[
                        styles.statementToggleText,
                        expandedStatementAccountId === acc.id && styles.statementToggleTextActive,
                      ]}
                    >
                      {expandedStatementAccountId === acc.id
                        ? 'Hide Cash Flow Graph & Statement'
                        : 'Cash Flow Graph, Debits, Credits & Statement'}
                    </Text>
                  </View>
                  <Ionicons
                    name={expandedStatementAccountId === acc.id ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={expandedStatementAccountId === acc.id ? '#FFFFFF' : '#475569'}
                  />
                </TouchableOpacity>

                {/* 5. Expandable Embedded Statement & Analytics */}
                {expandedStatementAccountId === acc.id && (
                  <AccountStatementView
                    accountId={acc.id}
                    accountName={acc.bankName}
                    accountType={acc.accountType}
                    currentBalance={acc.currentBalance}
                    color={acc.color}
                    onClose={() => setExpandedStatementAccountId(null)}
                  />
                )}
              </GlassCard>
            );
          })}
        </View>
      )}

      {/* Security Verification Modal to Reveal Credentials */}
      <Modal visible={!!securityModalTarget} transparent animationType="fade">
        <View style={styles.secModalOverlay}>
          <View style={styles.secModalCard}>
            <View style={styles.secIconCircle}>
              <Ionicons name="finger-print" size={40} color="#0284C7" />
            </View>
            <Text style={styles.secModalTitle}>Security Verification</Text>
            <Text style={styles.secModalSubtitle}>
              Scan your mobile fingerprint, screen pattern, or enter Master Password to view Bank App login details.
            </Text>

            {securityError ? (
              <View style={styles.secErrorBanner}>
                <Ionicons name="alert-circle" size={16} color="#EF4444" />
                <Text style={styles.secErrorText}>{securityError}</Text>
              </View>
            ) : null}

            {/* 1. Primary One-Tap Biometric Prompt Button */}
            <TouchableOpacity
              style={styles.biometricPromptBtn}
              onPress={() => handleBiometricUnlock()}
              disabled={isBiometricPrompting}
              activeOpacity={0.85}
            >
              <Ionicons name="finger-print" size={22} color="#FFFFFF" />
              <Text style={styles.biometricPromptBtnText}>
                {isBiometricPrompting ? 'Verifying Sensor...' : 'Scan Fingerprint / Screen Lock'}
              </Text>
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.secDividerRow}>
              <View style={styles.secDividerLine} />
              <Text style={styles.secDividerText}>OR MASTER PASSWORD</Text>
              <View style={styles.secDividerLine} />
            </View>

            <TextInput
              style={styles.secInput}
              placeholder="Enter Master Password / PIN"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              value={securityInputPin}
              onChangeText={setSecurityInputPin}
            />

            <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: Spacing.sm }}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#F1F5F9' }]}
                onPress={() => setSecurityModalTarget(null)}
              >
                <Text style={{ fontWeight: '700', color: '#475569' }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#0F172A' }]}
                onPress={() => verifySecurityCode()}
              >
                <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>Verify Password</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Universal Modal for Quick Cash Flow Operations */}
      <UniversalEntryModal
        visible={entryModalVisible}
        initialType={entryModalType}
        onClose={() => setEntryModalVisible(false)}
        onSave={() => {
          setAccounts(TransactionManager.getAccountsWithCash());
        }}
      />
    </ScrollView>
  );
}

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
    gap: Spacing.md,
  },
  summaryCard: {
    marginBottom: Spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  summaryAmount: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 2,
  },
  summarySub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  outlineBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: Radius.full,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  actionRibbon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 4,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  actionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  formCard: {
    marginBottom: Spacing.md,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: Spacing.sm,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 10,
    marginBottom: 5,
    letterSpacing: 0.3,
  },
  input: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '600',
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    width: '100%',
    minWidth: 0,
  },
  formCol: {
    flex: 1,
    minWidth: 185,
  },
  inlineEditPanel: {
    marginTop: 14,
    marginBottom: 4,
    padding: 16,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderColor: '#0F172A',
  },
  inlineEditHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 10,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  inlineEditTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  inlineCancelPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  inlineCancelPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#334155',
  },
  inlineSecondaryCancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: Radius.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineSecondaryCancelText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#334155',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    marginTop: 4,
  },
  typeOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  typeOptionActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  typeOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  typeOptionTextActive: {
    color: '#FFFFFF',
  },
  securityBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 14,
    marginTop: Spacing.md,
  },
  securityBoxTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingVertical: 14,
    borderRadius: Radius.md,
    marginTop: Spacing.lg,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.5,
  },
  accList: {
    gap: Spacing.sm,
  },
  accCard: {
    width: '100%',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
  },
  cardLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flex: 1,
    minWidth: 210,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 0,
  },
  bankIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0F9FF',
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    justifyContent: 'center',
    alignItems: 'center',
  },
  accBankName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  accName: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
    marginTop: 1,
  },
  accNum: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  balanceContainer: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  balanceLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    flexWrap: 'wrap',
  },
  lakhsBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lakhsBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  balLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  balAmount: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  deleteActionBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  smallActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  credentialsRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 6,
  },
  credentialsTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  unlockedBox: {
    backgroundColor: '#F0FDF4',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginTop: 4,
  },
  credText: {
    fontSize: 12,
    color: '#334155',
  },
  viewCredBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  viewCredBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  secModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  secModalCard: {
    width: '94%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  secModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 10,
  },
  secModalSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: Spacing.md,
    lineHeight: 18,
  },
  secInput: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    fontSize: 16,
    color: '#0F172A',
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  secIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  secErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    width: '100%',
    marginBottom: Spacing.sm,
  },
  secErrorText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  biometricPromptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#0F172A',
    width: '100%',
    paddingVertical: 14,
    borderRadius: Radius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  biometricPromptBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    marginVertical: Spacing.sm,
  },
  secDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  secDividerText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  quickOwnerBypassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    paddingVertical: 6,
  },
  quickOwnerBypassText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  statementToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statementToggleBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  statementToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  statementToggleTextActive: {
    color: '#FFFFFF',
  },
});
