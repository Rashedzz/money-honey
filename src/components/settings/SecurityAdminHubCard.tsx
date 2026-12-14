import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Spacing, Radius } from '../../theme';
import { GlassCard } from '../shared/GlassCard';
import { useAuth, FamilyMember } from '../../auth/AuthContext';
import { useAppTheme } from '../../theme/ThemeContext';
import { AuditUndoService, AuditUndoEntry } from '../../services/auditUndoService';
import { showAppAlert, showToast } from '../shared/GlobalDialogHost';

/**
 * Security, Admin Command Center (Rashed), App Lock PIN, Dark Mode,
 * Encrypted Vault Backup, Family Vault Roles, and Audit / Undo History Hub.
 */
export const SecurityAdminHubCard: React.FC = () => {
  const {
    user,
    isAdmin,
    registeredUsers,
    familyMembers,
    firebaseTokenActive,
    appLockEnabled,
    setAppLockPin,
    disableAppLock,
    lockAppNow,
    exportEncryptedBackup,
    restoreLocalBackup,
    addFamilyMember,
    updateFamilyMemberRole,
    removeFamilyMember,
    adminResetUserPassword,
    adminDeleteLocalUser,
  } = useAuth();
  const { isDark, toggleTheme } = useAppTheme();

  // App Lock PIN state
  const [pinInput, setPinInput] = useState('');
  const [disablePinInput, setDisablePinInput] = useState('');

  // Encrypted Backup state
  const [backupPass, setBackupPass] = useState('');
  const [restoreText, setRestoreText] = useState('');
  const [restorePass, setRestorePass] = useState('');

  // Family Member form
  const [famName, setFamName] = useState('');
  const [famUserId, setFamUserId] = useState('');
  const [famRelation, setFamRelation] = useState('Spouse');
  const [famRole, setFamRole] = useState<FamilyMember['role']>('viewer');

  // Admin reset user password
  const [adminTargetId, setAdminTargetId] = useState('');
  const [adminNewPw, setAdminNewPw] = useState('');

  // Audit Log
  const [auditHistory, setAuditHistory] = useState<AuditUndoEntry[]>(() => AuditUndoService.getHistory());
  useEffect(() => {
    const unsub = AuditUndoService.subscribe(() => setAuditHistory(AuditUndoService.getHistory()));
    return unsub;
  }, []);

  const handleSetPin = () => {
    const res = setAppLockPin(pinInput);
    if (res.success) {
      setPinInput('');
      showToast('App Lock PIN enabled! You can lock the app anytime.');
    } else {
      showToast(res.error || 'Invalid PIN', 'error');
    }
  };

  const handleDisablePin = async () => {
    const res = await disableAppLock(disablePinInput);
    if (res.success) {
      setDisablePinInput('');
      showToast('App Lock PIN disabled.');
    } else {
      showToast(res.error || 'Incorrect PIN/Password', 'error');
    }
  };

  const handleEncryptedExport = () => {
    const res = exportEncryptedBackup(backupPass);
    if (res.success) {
      setBackupPass('');
      showToast('Encrypted .mhvault.json backup downloaded!');
    } else {
      showToast(res.error || 'Backup failed', 'error');
    }
  };

  const handleRestoreEncrypted = () => {
    if (!restoreText.trim()) {
      showToast('Paste your backup JSON text first.', 'error');
      return;
    }
    const res = restoreLocalBackup(restoreText.trim(), restorePass.trim() || undefined);
    if (res.success) {
      setRestoreText('');
      setRestorePass('');
      showToast('Vault restored successfully!');
    } else {
      showToast(res.error || 'Restore failed', 'error');
    }
  };

  const handleAddFamily = () => {
    if (!famName.trim() || !famUserId.trim()) {
      showToast('Enter family member name & User ID.', 'error');
      return;
    }
    addFamilyMember({
      name: famName.trim(),
      userId: famUserId.trim().toLowerCase(),
      relation: famRelation.trim() || 'Family',
      role: famRole,
    });
    setFamName('');
    setFamUserId('');
    showToast(`Added ${famName.trim()} (${famRole.toUpperCase()}) to Family Vault.`);
  };

  const handleAdminReset = async () => {
    if (!adminTargetId.trim() || !adminNewPw.trim()) {
      showToast('Enter Target User ID and new password.', 'error');
      return;
    }
    const res = await adminResetUserPassword(adminTargetId, adminNewPw);
    if (res.success) {
      setAdminNewPw('');
      showToast(`Admin reset password for @${adminTargetId}`);
    } else {
      showToast(res.error || 'Reset failed', 'error');
    }
  };

  return (
    <View style={{ gap: Spacing.md }}>
      {/* 1. APPEARANCE (DARK MODE) & APP LOCK PIN */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.sectionTitle}>🔐 App Lock PIN & Executive Dark Mode</Text>
        <View style={styles.rowWrap}>
          <TouchableOpacity style={styles.outlineBtn} onPress={toggleTheme} activeOpacity={0.85}>
            <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={18} color="#0F172A" />
            <Text style={styles.outlineBtnText}>
              {isDark ? 'Switch to Crisp Light Mode' : 'Switch to Executive Dark Mode'}
            </Text>
          </TouchableOpacity>

          {appLockEnabled && (
            <TouchableOpacity style={styles.darkBtn} onPress={lockAppNow} activeOpacity={0.85}>
              <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
              <Text style={styles.darkBtnText}>Lock App Now</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ marginTop: 14 }}>
          <Text style={styles.lbl}>
            {appLockEnabled ? 'APP LOCK ACTIVE (ENTER PIN OR PASSWORD TO DISABLE)' : 'ENABLE 4–6 DIGIT APP LOCK PIN'}
          </Text>
          {!appLockEnabled ? (
            <View style={styles.rowWrap}>
              <TextInput
                style={[styles.input, { flex: 1, minWidth: 160 }]}
                placeholder="Enter 4–6 digit PIN (e.g. 2580)"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
                secureTextEntry
                maxLength={6}
                value={pinInput}
                onChangeText={setPinInput}
              />
              <TouchableOpacity style={styles.darkBtn} onPress={handleSetPin}>
                <Text style={styles.darkBtnText}>Enable PIN Lock</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.rowWrap}>
              <TextInput
                style={[styles.input, { flex: 1, minWidth: 160 }]}
                placeholder="Enter current PIN or Account Password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={disablePinInput}
                onChangeText={setDisablePinInput}
              />
              <TouchableOpacity style={styles.dangerBtn} onPress={handleDisablePin}>
                <Text style={styles.darkBtnText}>Disable PIN</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </GlassCard>

      {/* 2. MASTER ADMIN COMMAND CENTER (EXCLUSIVELY FOR ADMIN RASHED) */}
      {isAdmin && (
        <GlassCard style={{ width: '100%' }} padding={18}>
          <View style={styles.adminHeaderBadge}>
            <Ionicons name="shield-checkmark" size={16} color="#38BDF8" />
            <Text style={styles.adminHeaderBadgeText}>MASTER ADMIN COMMAND CENTER • @{user?.displayHandle || 'Rashed'}</Text>
          </View>
          <Text style={styles.sub}>
            Permanent Admin Authority Active. PBKDF2-HMAC-SHA256 (60,000 iterations) password vault + encrypted Bank App secrets + Firebase Auth JWT Status:{' '}
            <Text style={{ fontWeight: '800', color: firebaseTokenActive ? '#16A34A' : '#D97706' }}>
              {firebaseTokenActive ? 'ACTIVE (Bearer JWT Attached)' : 'Ready — Enable Email/Password in Firebase Console & deploy firestore.rules'}
            </Text>
          </Text>

          <Text style={[styles.lbl, { marginTop: 12 }]}>DEVICE USER ACCOUNTS ({registeredUsers.length})</Text>
          <View style={{ gap: 8 }}>
            {registeredUsers.map((u) => (
              <View key={u.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {u.name} (@{u.id}) {u.role === 'admin' ? '👑 ADMIN' : ''}
                  </Text>
                  <Text style={styles.itemSub}>Isolated database vault</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    style={styles.smallPill}
                    onPress={() => setAdminTargetId(u.id)}
                  >
                    <Text style={styles.smallPillText}>Select</Text>
                  </TouchableOpacity>
                  {u.role !== 'admin' && (
                    <TouchableOpacity
                      style={[styles.smallPill, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                      onPress={() => {
                        showAppAlert('Delete User Vault', `Remove local account @${u.id}?`, [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => {
                              const r = adminDeleteLocalUser(u.id);
                              showToast(r.success ? `Removed @${u.id}` : r.error || 'Failed');
                            },
                          },
                        ]);
                      }}
                    >
                      <Text style={[styles.smallPillText, { color: '#DC2626' }]}>Remove</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
          </View>

          <Text style={[styles.lbl, { marginTop: 12 }]}>ADMIN PASSWORD RESET FOR ANY USER</Text>
          <View style={styles.rowWrap}>
            <TextInput
              style={[styles.input, { flex: 1, minWidth: 130 }]}
              placeholder="Target User ID"
              placeholderTextColor="#94A3B8"
              value={adminTargetId}
              onChangeText={setAdminTargetId}
            />
            <TextInput
              style={[styles.input, { flex: 1, minWidth: 150 }]}
              placeholder="New Password (6+ chars)"
              placeholderTextColor="#94A3B8"
              secureTextEntry
              value={adminNewPw}
              onChangeText={setAdminNewPw}
            />
            <TouchableOpacity style={styles.darkBtn} onPress={handleAdminReset}>
              <Text style={styles.darkBtnText}>Reset User PW</Text>
            </TouchableOpacity>
          </View>
        </GlassCard>
      )}

      {/* 3. ENCRYPTED VAULT BACKUP & RESTORE */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.sectionTitle}>🛡️ Encrypted Vault Backup & Restore</Text>
        <Text style={styles.sub}>
          Export your entire financial database encrypted with HMAC-authenticated CTR encryption (.mhvault.json).
        </Text>
        <View style={[styles.rowWrap, { marginTop: 10 }]}>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 180 }]}
            placeholder="Backup encryption passphrase (6+ chars)"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={backupPass}
            onChangeText={setBackupPass}
          />
          <TouchableOpacity style={styles.darkBtn} onPress={handleEncryptedExport}>
            <Ionicons name="shield-outline" size={16} color="#FFFFFF" />
            <Text style={styles.darkBtnText}>Download Encrypted Backup</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.lbl, { marginTop: 14 }]}>RESTORE FROM BACKUP JSON (ENCRYPTED OR STANDARD)</Text>
        <TextInput
          style={[styles.input, { minHeight: 76, textAlignVertical: 'top', paddingTop: 10 }]}
          multiline
          placeholder="Paste backup JSON content here..."
          placeholderTextColor="#94A3B8"
          value={restoreText}
          onChangeText={setRestoreText}
        />
        <View style={[styles.rowWrap, { marginTop: 8 }]}>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 160 }]}
            placeholder="Passphrase (if encrypted backup)"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={restorePass}
            onChangeText={setRestorePass}
          />
          <TouchableOpacity style={styles.outlineBtn} onPress={handleRestoreEncrypted}>
            <Text style={styles.outlineBtnText}>Restore Vault</Text>
          </TouchableOpacity>
        </View>
      </GlassCard>

      {/* 4. FAMILY / SHARED HOUSEHOLD VAULT ROLES */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.sectionTitle}>👨‍👩‍👧‍👦 Family / Household Vault Access Roles</Text>
        <Text style={styles.sub}>
          Assign trusted family members as Owner, Editor, or Read-Only Viewer for household financial coordination.
        </Text>
        <View style={[styles.rowWrap, { marginTop: 10 }]}>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 130 }]}
            placeholder="Name (e.g. Spouse)"
            placeholderTextColor="#94A3B8"
            value={famName}
            onChangeText={setFamName}
          />
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 120 }]}
            placeholder="User ID"
            placeholderTextColor="#94A3B8"
            value={famUserId}
            onChangeText={setFamUserId}
          />
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 110 }]}
            placeholder="Relation"
            placeholderTextColor="#94A3B8"
            value={famRelation}
            onChangeText={setFamRelation}
          />
        </View>
        <View style={[styles.rowWrap, { marginTop: 8 }]}>
          {(['owner', 'editor', 'viewer'] as const).map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.smallPill, famRole === r && styles.smallPillActive]}
              onPress={() => setFamRole(r)}
            >
              <Text style={[styles.smallPillText, famRole === r && { color: '#FFFFFF' }]}>
                {r.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.darkBtn} onPress={handleAddFamily}>
            <Text style={styles.darkBtnText}>+ Add Family Member</Text>
          </TouchableOpacity>
        </View>

        {familyMembers.length > 0 && (
          <View style={{ gap: 8, marginTop: 12 }}>
            {familyMembers.map((fm) => (
              <View key={fm.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {fm.name} (@{fm.userId}) • {fm.relation}
                  </Text>
                  <Text style={styles.itemSub}>Added {fm.addedAt}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {(['owner', 'editor', 'viewer'] as const).map((r) => (
                    <TouchableOpacity
                      key={r}
                      style={[styles.smallPill, fm.role === r && styles.smallPillActive]}
                      onPress={() => updateFamilyMemberRole(fm.id, r)}
                    >
                      <Text style={[styles.smallPillText, fm.role === r && { color: '#FFFFFF' }]}>
                        {r}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[styles.smallPill, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                    onPress={() => removeFamilyMember(fm.id)}
                  >
                    <Ionicons name="trash-outline" size={14} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}
      </GlassCard>

      {/* 5. CHANGE HISTORY & ATOMIC UNDO LOG */}
      <GlassCard style={{ width: '100%' }} padding={18}>
        <Text style={styles.sectionTitle}>↩️ Change History & Atomic Undo Log ({auditHistory.length})</Text>
        <Text style={styles.sub}>
          Every added or deleted transaction is logged with a full pre-change balance snapshot so nothing is ever lost accidentally.
        </Text>
        {auditHistory.length === 0 ? (
          <Text style={[styles.sub, { marginTop: 10, fontStyle: 'italic' }]}>
            No changes recorded yet in this session.
          </Text>
        ) : (
          <View style={{ gap: 8, marginTop: 10 }}>
            {auditHistory.slice(0, 12).map((entry) => (
              <View key={entry.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{entry.summary}</Text>
                  <Text style={styles.itemSub}>
                    {entry.actionType} • {new Date(entry.timestamp).toLocaleString()}
                  </Text>
                </View>
                {entry.restored ? (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B' }}>Undone</Text>
                ) : (
                  <TouchableOpacity
                    style={styles.smallPill}
                    onPress={() => {
                      const res = AuditUndoService.undoEntry(entry.id);
                      showToast(res.message, res.success ? 'info' : 'error');
                    }}
                  >
                    <Text style={styles.smallPillText}>↩ Undo</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        )}
      </GlassCard>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A' },
  sub: { fontSize: 13.5, color: '#64748B', marginTop: 3, lineHeight: 19 },
  lbl: { fontSize: 12, fontWeight: '800', color: '#475569', marginBottom: 6 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 13,
    minHeight: 46,
    fontSize: 16,
    color: '#0F172A',
  },
  darkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  darkBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 15,
    minHeight: 46,
    borderRadius: Radius.md,
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  adminHeaderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F172A',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    marginBottom: 8,
  },
  adminHeaderBadgeText: { fontSize: 12, fontWeight: '900', color: '#38BDF8', letterSpacing: 0.4 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
  },
  itemTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  itemSub: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  smallPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  smallPillActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  smallPillText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
});
