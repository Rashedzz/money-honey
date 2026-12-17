import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../theme';
import {
  useAuth,
  evaluatePasswordStrength,
  SECURITY_QUESTION_OPTIONS,
} from '../../auth/AuthContext';
import { DynamicMoneyTree } from '../visuals/DynamicMoneyTree';
import { QrCodeSvg } from '../shared/QrCodeSvg';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ visible, onClose }) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 560;

  const {
    login,
    register,
    logout,
    getSecurityQuestion,
    recoverPassword,
    findUserIdByEmail,
    user,
    registeredUsers,
  } = useAuth();

  const [tab, setTab] = useState<'login' | 'register' | 'recover'>('login');
  const [recoverMode, setRecoverMode] = useState<'password' | 'userid'>('password');
  const [showQrPreview, setShowQrPreview] = useState(false);

  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedSecQuestion, setSelectedSecQuestion] = useState(SECURITY_QUESTION_OPTIONS[0]);
  const [securityAnswerInput, setSecurityAnswerInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Recovery State
  const [securityQuestion, setSecurityQuestion] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<1 | 2>(1);
  const [lookupEmail, setLookupEmail] = useState('');
  const [foundUserIdInfo, setFoundUserIdInfo] = useState<{ userId: string; name?: string } | null>(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const pwdStrength = evaluatePasswordStrength(password);

  const handleSubmit = async () => {
    setErrorMsg('');
    setSuccessMsg('');

    if (tab === 'register') {
      if (!name.trim()) {
        setErrorMsg('Please enter your Full Name.');
        return;
      }
      if (!userId.trim() || userId.trim().length < 3) {
        setErrorMsg('Please choose a User ID (at least 3 characters).');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please re-enter carefully.');
        return;
      }
      if (!securityAnswerInput.trim()) {
        setErrorMsg('Please enter a Security Answer so you can recover your password if ever forgotten.');
        return;
      }
    }

    setLoading(true);

    if (tab === 'login') {
      const res = await login(userId, password);
      setLoading(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Sign in failed.');
      } else {
        setPassword('');
        onClose();
      }
    } else if (tab === 'register') {
      const res = await register(
        userId,
        name,
        password,
        selectedSecQuestion,
        securityAnswerInput,
        recoveryEmail
      );
      setLoading(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Registration failed.');
      } else {
        setPassword('');
        setConfirmPassword('');
        setSecurityAnswerInput('');
        onClose();
      }
    }
  };

  const handleFetchQuestion = async () => {
    setErrorMsg('');
    if (!userId.trim()) {
      setErrorMsg('Please enter your User ID.');
      return;
    }
    setLoading(true);
    const res = await getSecurityQuestion(userId);
    setLoading(false);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setSecurityQuestion(res.question1 || SECURITY_QUESTION_OPTIONS[0]);
      setRecoveryStep(2);
    }
  };

  const handleExecuteRecovery = async () => {
    setErrorMsg('');
    if (!securityAnswer.trim() || !newPassword.trim()) {
      setErrorMsg('Please fill in your security answer and new password.');
      return;
    }
    setLoading(true);
    const res = await recoverPassword(userId, securityAnswer, newPassword);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Recovery failed.');
    } else {
      setSuccessMsg('Password reset successfully! Signing you in...');
      setTimeout(() => {
        onClose();
      }, 900);
    }
  };

  const handleLookupUserId = async () => {
    setErrorMsg('');
    setFoundUserIdInfo(null);
    if (!lookupEmail.trim()) {
      setErrorMsg('Please enter your registered Recovery Email.');
      return;
    }
    setLoading(true);
    const res = await findUserIdByEmail(lookupEmail);
    setLoading(false);
    if (res.error || !res.userId) {
      setErrorMsg(res.error || 'No account found with that email.');
    } else {
      setFoundUserIdInfo({ userId: res.userId, name: res.name });
      setUserId(res.userId);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (user) onClose();
      }}
    >
      <View style={[styles.overlay, isMobile && { padding: 10 }]}>
        <View style={[styles.modalCard, isMobile && { padding: 16, borderRadius: Radius.lg }]}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <DynamicMoneyTree size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.appTitle}>Money-Honey Vault</Text>
                <Text style={styles.appTag}>Multi-User Private Financial Intelligence</Text>
              </View>
            </View>
            {user && (
              <TouchableOpacity onPress={onClose} style={styles.closeIconBtn}>
                <Ionicons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            )}
          </View>

          {/* Active Signed-In User Strip */}
          {user && (
            <View style={styles.activeUserBanner}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={styles.activeUserTitle}>
                  Signed in: {user.name} (@{user.id})
                </Text>
                <Text style={styles.activeUserSub}>
                  Isolated private database active for @{user.id}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={() => {
                  logout();
                  setUserId('');
                  setPassword('');
                  setErrorMsg('');
                }}
              >
                <Ionicons name="log-out-outline" size={15} color="#DC2626" />
                <Text style={styles.logoutBtnText}>Sign Out / Switch</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Wrapped Mobile-Safe Tab Switcher */}
          <View style={styles.tabsRow}>
            {(
              [
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Create Account' },
                { id: 'recover', label: 'Recovery' },
              ] as const
            ).map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.tabBtn, tab === t.id && styles.tabBtnActive]}
                onPress={() => {
                  setTab(t.id);
                  setErrorMsg('');
                  setSuccessMsg('');
                  setRecoveryStep(1);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabBtnText, tab === t.id && styles.tabBtnTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Contextual Guidance Banner */}
          {tab === 'register' && (
            <View style={styles.infoBanner}>
              <Ionicons name="shield-checkmark" size={18} color="#15803D" />
              <Text style={styles.infoBannerText}>
                <Text style={{ fontWeight: '800', color: '#15803D' }}>100% Empty Private Database:</Text> Every new user gets their own encrypted cloud & local vault — completely separate from all other users.
              </Text>
            </View>
          )}

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={18} color="#DC2626" />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {successMsg ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          ) : null}

          <ScrollView style={{ width: '100%' }} showsVerticalScrollIndicator={true}>
            {/* SIGN IN TAB */}
            {tab === 'login' && (
              <>
                {registeredUsers.length > 0 && (
                  <View style={styles.userDirectoryBox}>
                    <Text style={styles.userDirectoryLabel}>
                      ACCOUNTS ON THIS DEVICE (TAP TO SELECT ID):
                    </Text>
                    <View style={styles.userChipsWrap}>
                      {registeredUsers.map((ru) => {
                        const selected = userId.trim().toLowerCase() === ru.id.toLowerCase();
                        return (
                          <TouchableOpacity
                            key={ru.id}
                            style={[styles.userChip, selected && styles.userChipActive]}
                            onPress={() => {
                              setUserId(ru.id);
                              setErrorMsg('');
                            }}
                          >
                            <Text style={{ fontSize: 15 }}>{ru.avatar || '👨‍💼'}</Text>
                            <Text style={[styles.userChipText, selected && styles.userChipTextActive]}>
                              @{ru.id}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>USER ID *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="person-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your User ID"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={userId}
                      onChangeText={setUserId}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>PASSWORD *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="lock-closed-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your password"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={{ padding: 6 }}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#475569"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.helperLinksRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setTab('register');
                      setErrorMsg('');
                    }}
                  >
                    <Text style={styles.helperLinkPrimary}>New User? Create Account</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => {
                      setTab('recover');
                      setErrorMsg('');
                    }}
                  >
                    <Text style={styles.helperLinkMuted}>Forgot ID or Password?</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleSubmit}
                  activeOpacity={0.85}
                  disabled={loading}
                >
                  <Ionicons name="log-in-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>
                    {loading ? 'Unlocking Vault...' : 'Sign In to My Vault'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* CREATE NEW ACCOUNT TAB */}
            {tab === 'register' && (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>YOUR FULL NAME *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="id-card-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. Tanvir Ahmed"
                      placeholderTextColor="#94A3B8"
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>CHOOSE UNIQUE USER ID (NO SPACES) *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="at-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. tanvir2026"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={userId}
                      onChangeText={setUserId}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>RECOVERY EMAIL (FOR FORGOT USER ID)</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="mail-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. tanvir@gmail.com"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      keyboardType="email-address"
                      value={recoveryEmail}
                      onChangeText={setRecoveryEmail}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>CREATE PASSWORD *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="lock-closed-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="At least 6 characters recommended"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={{ padding: 6 }}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#475569"
                      />
                    </TouchableOpacity>
                  </View>
                  {password.length > 0 && (
                    <View style={styles.strengthBarWrap}>
                      <View style={styles.strengthTrack}>
                        <View
                          style={[
                            styles.strengthFill,
                            {
                              width: `${Math.max(15, (pwdStrength.score / 4) * 100)}%`,
                              backgroundColor: pwdStrength.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.strengthLabel, { color: pwdStrength.color }]}>
                        Strength: {pwdStrength.label}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>CONFIRM PASSWORD *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="checkmark-done-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="Re-enter your password"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>CHOOSE PASSWORD RECOVERY QUESTION *</Text>
                  <View style={styles.questionChipsWrap}>
                    {SECURITY_QUESTION_OPTIONS.map((q) => {
                      const active = selectedSecQuestion === q;
                      return (
                        <TouchableOpacity
                          key={q}
                          style={[styles.questionChip, active && styles.questionChipActive]}
                          onPress={() => setSelectedSecQuestion(q)}
                        >
                          <Text style={[styles.questionChipText, active && styles.questionChipTextActive]}>
                            {q}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>YOUR SECRET RECOVERY ANSWER *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="key-outline" size={20} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="Enter your secret answer"
                      placeholderTextColor="#94A3B8"
                      value={securityAnswerInput}
                      onChangeText={setSecurityAnswerInput}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleSubmit}
                  activeOpacity={0.85}
                  disabled={loading}
                >
                  <Ionicons name="person-add-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.submitBtnText}>
                    {loading ? 'Creating Isolated Vault...' : 'Create Account (Empty Database)'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* RECOVERY TAB (PASSWORD RESET + FORGOT USER ID) */}
            {tab === 'recover' && (
              <View style={{ width: '100%' }}>
                <View style={styles.subToggleRow}>
                  <TouchableOpacity
                    style={[styles.subToggleBtn, recoverMode === 'password' && styles.subToggleBtnActive]}
                    onPress={() => {
                      setRecoverMode('password');
                      setErrorMsg('');
                    }}
                  >
                    <Text style={[styles.subToggleText, recoverMode === 'password' && styles.subToggleTextActive]}>
                      Reset Password
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.subToggleBtn, recoverMode === 'userid' && styles.subToggleBtnActive]}
                    onPress={() => {
                      setRecoverMode('userid');
                      setErrorMsg('');
                    }}
                  >
                    <Text style={[styles.subToggleText, recoverMode === 'userid' && styles.subToggleTextActive]}>
                      Find My User ID
                    </Text>
                  </TouchableOpacity>
                </View>

                {recoverMode === 'password' ? (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.inputLabel}>ENTER YOUR USER ID *</Text>
                      <View style={styles.inputBox}>
                        <Ionicons name="person-outline" size={20} color="#64748B" />
                        <TextInput
                          style={styles.input}
                          placeholder="Enter your registered User ID"
                          placeholderTextColor="#94A3B8"
                          autoCapitalize="none"
                          value={userId}
                          onChangeText={setUserId}
                        />
                      </View>
                    </View>

                    {recoveryStep === 1 ? (
                      <TouchableOpacity
                        style={styles.submitBtn}
                        onPress={handleFetchQuestion}
                        activeOpacity={0.85}
                        disabled={loading}
                      >
                        <Ionicons name="search-outline" size={19} color="#FFFFFF" />
                        <Text style={styles.submitBtnText}>
                          {loading ? 'Looking Up...' : 'Find Security Question'}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <View style={styles.questionCard}>
                          <Text style={styles.questionLabel}>YOUR SECURITY QUESTION:</Text>
                          <Text style={styles.questionText}>{securityQuestion}</Text>
                        </View>

                        <View style={styles.fieldGroup}>
                          <Text style={styles.inputLabel}>YOUR SECURITY ANSWER *</Text>
                          <View style={styles.inputBox}>
                            <Ionicons name="key-outline" size={20} color="#64748B" />
                            <TextInput
                              style={styles.input}
                              placeholder="Enter your secret answer"
                              placeholderTextColor="#94A3B8"
                              value={securityAnswer}
                              onChangeText={setSecurityAnswer}
                            />
                          </View>
                        </View>

                        <View style={styles.fieldGroup}>
                          <Text style={styles.inputLabel}>SET NEW PASSWORD *</Text>
                          <View style={styles.inputBox}>
                            <Ionicons name="lock-closed-outline" size={20} color="#64748B" />
                            <TextInput
                              style={styles.input}
                              placeholder="New password (min 4 chars)"
                              placeholderTextColor="#94A3B8"
                              secureTextEntry={!showPassword}
                              value={newPassword}
                              onChangeText={setNewPassword}
                            />
                          </View>
                        </View>

                        <TouchableOpacity
                          style={styles.submitBtn}
                          onPress={handleExecuteRecovery}
                          activeOpacity={0.85}
                          disabled={loading}
                        >
                          <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                          <Text style={styles.submitBtnText}>
                            {loading ? 'Resetting...' : 'Reset Password & Sign In'}
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.inputLabel}>ENTER REGISTERED RECOVERY EMAIL *</Text>
                      <View style={styles.inputBox}>
                        <Ionicons name="mail-outline" size={20} color="#64748B" />
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. tanvir@gmail.com"
                          placeholderTextColor="#94A3B8"
                          autoCapitalize="none"
                          keyboardType="email-address"
                          value={lookupEmail}
                          onChangeText={setLookupEmail}
                        />
                      </View>
                    </View>

                    <TouchableOpacity
                      style={styles.submitBtn}
                      onPress={handleLookupUserId}
                      activeOpacity={0.85}
                      disabled={loading}
                    >
                      <Ionicons name="search-outline" size={19} color="#FFFFFF" />
                      <Text style={styles.submitBtnText}>
                        {loading ? 'Searching...' : 'Find My User ID'}
                      </Text>
                    </TouchableOpacity>

                    {foundUserIdInfo && (
                      <View style={styles.foundIdCard}>
                        <Text style={styles.foundIdLabel}>ACCOUNT FOUND:</Text>
                        <Text style={styles.foundIdVal}>
                          User ID: @{foundUserIdInfo.userId}
                        </Text>
                        {foundUserIdInfo.name ? (
                          <Text style={styles.foundIdName}>Name: {foundUserIdInfo.name}</Text>
                        ) : null}
                        <TouchableOpacity
                          style={styles.foundIdActionBtn}
                          onPress={() => {
                            setUserId(foundUserIdInfo.userId);
                            setTab('login');
                            setErrorMsg('');
                          }}
                        >
                          <Text style={styles.foundIdActionText}>Use This ID to Sign In →</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* Offline Vector QR Code Toggle */}
            <View style={styles.qrSection}>
              <TouchableOpacity
                style={styles.qrToggleBtn}
                onPress={() => setShowQrPreview((v) => !v)}
                activeOpacity={0.8}
              >
                <Ionicons name="qr-code-outline" size={18} color="#0F172A" />
                <Text style={styles.qrToggleBtnText}>
                  {showQrPreview ? 'Hide Install QR Code' : 'Show QR Code to Install on Another Phone'}
                </Text>
                <Ionicons
                  name={showQrPreview ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color="#64748B"
                />
              </TouchableOpacity>

              {showQrPreview && (
                <View style={styles.qrInlineBox}>
                  <QrCodeSvg
                    value="https://rashedzz.github.io/money-honey/"
                    size={172}
                    fgColor="#0F172A"
                    bgColor="#FFFFFF"
                    quietZone={4}
                  />
                  <Text style={styles.qrInlineHint}>
                    Scan with any phone camera to open Money-Honey with a fresh empty database.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          {user && (
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.7}>
              <Text style={styles.cancelBtnText}>Continue as {user.name} (@{user.id})</Text>
            </TouchableOpacity>
          )}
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
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
    overflow: 'hidden',
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    minWidth: 0,
    maxHeight: '95%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: Spacing.lg,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 10,
    gap: 8,
  },
  closeIconBtn: {
    padding: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  appTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  appTag: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
  },
  activeUserBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  activeUserTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  activeUserSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  logoutBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 4,
    width: '100%',
    marginVertical: 8,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minWidth: 96,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderRadius: Radius.sm,
  },
  tabBtnActive: {
    backgroundColor: '#0F172A',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: 12,
    width: '100%',
    marginBottom: 8,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#166534',
    lineHeight: 18,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radius.md,
    padding: 12,
    width: '100%',
    marginBottom: 8,
  },
  errorBannerText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: 12,
    width: '100%',
    marginBottom: 8,
  },
  successBannerText: {
    color: '#15803D',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  userDirectoryBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 10,
    marginBottom: 10,
  },
  userDirectoryLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  userChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  userChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  userChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  userChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  userChipTextActive: {
    color: '#FFFFFF',
  },
  fieldGroup: {
    width: '100%',
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    minHeight: 48,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '600',
    padding: 0,
  },
  strengthBarWrap: {
    marginTop: 6,
  },
  strengthTrack: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  strengthFill: {
    height: '100%',
    borderRadius: 3,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3,
  },
  questionChipsWrap: {
    gap: 6,
  },
  questionChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  questionChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  questionChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  questionChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  helperLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  helperLinkPrimary: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  helperLinkMuted: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    textDecorationLine: 'underline',
  },
  subToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  subToggleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  subToggleBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  subToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  subToggleTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    width: '100%',
    minHeight: 50,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: Radius.md,
    marginTop: 4,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  questionCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 12,
  },
  questionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  questionText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  foundIdCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: Radius.md,
    padding: 14,
    marginTop: 12,
  },
  foundIdLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  foundIdVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  foundIdName: {
    fontSize: 13,
    color: '#334155',
    marginTop: 2,
  },
  foundIdActionBtn: {
    marginTop: 10,
    backgroundColor: '#0F172A',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  foundIdActionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  qrSection: {
    width: '100%',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  qrToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrToggleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  qrInlineBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 14,
    marginTop: 8,
  },
  qrInlineHint: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 8,
  },
  cancelBtnText: {
    color: '#334155',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
