import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../theme';
import { useAuth } from '../../auth/AuthContext';
import { DynamicMoneyTree } from '../visuals/DynamicMoneyTree';
import { QrCodeSvg } from '../shared/QrCodeSvg';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ visible, onClose }) => {
  const { login, register, logout, getSecurityQuestion, recoverPassword, user, isOnline } = useAuth();
  const [tab, setTab] = useState<'login' | 'register' | 'recover'>('login');
  const [showQrPreview, setShowQrPreview] = useState(false);

  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [securityAnswerInput, setSecurityAnswerInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Recovery State
  const [securityQuestion, setSecurityQuestion] = useState('');
  const [securityAnswer, setSecurityAnswer] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryStep, setRecoveryStep] = useState<1 | 2>(1);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setErrorMsg('');
    setSuccessMsg('');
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
        'What was your first school or hometown?',
        securityAnswerInput
      );
      setLoading(false);
      if (!res.success) {
        setErrorMsg(res.error || 'Registration failed.');
      } else {
        setPassword('');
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
      setSecurityQuestion(res.question1 || 'What was your first school or hometown?');
      setRecoveryStep(2);
    }
  };

  const handleExecuteRecovery = async () => {
    setErrorMsg('');
    if (!securityAnswer.trim() || !newPassword.trim()) {
      setErrorMsg('Please fill in the security answer and your new password.');
      return;
    }
    setLoading(true);
    const res = await recoverPassword(userId, securityAnswer, newPassword);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Recovery failed.');
    } else {
      setSuccessMsg('Password successfully reset! You are now signed in.');
      setTimeout(() => {
        onClose();
      }, 1000);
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
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <DynamicMoneyTree size={44} />
              <View>
                <Text style={styles.appTitle}>Money-Honey Vault</Text>
                <Text style={styles.appTag}>Private Multi-User Personal Finance Suite</Text>
              </View>
            </View>
            {user && (
              <TouchableOpacity onPress={onClose} style={styles.closeIconBtn}>
                <Ionicons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            )}
          </View>

          {/* Active User Strip if already signed in */}
          {user && (
            <View style={styles.activeUserBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.activeUserTitle}>
                  Signed in as {user.name} (@{user.id})
                </Text>
                <Text style={styles.activeUserSub}>
                  Your database is isolated and protected under @{user.id}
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
                <Ionicons name="log-out-outline" size={14} color="#DC2626" />
                <Text style={styles.logoutBtnText}>Sign Out / Lock</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Tab Switcher */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'login' && styles.tabBtnActive]}
              onPress={() => {
                setTab('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, tab === 'login' && styles.tabBtnTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, tab === 'register' && styles.tabBtnActive]}
              onPress={() => {
                setTab('register');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, tab === 'register' && styles.tabBtnTextActive]}>
                Create New Account
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, tab === 'recover' && styles.tabBtnActive]}
              onPress={() => {
                setTab('recover');
                setErrorMsg('');
                setSuccessMsg('');
                setRecoveryStep(1);
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, tab === 'recover' && styles.tabBtnTextActive]}>
                Recovery
              </Text>
            </TouchableOpacity>
          </View>

          {/* Plain-English Guide Banner for New Users vs Returning Users */}
          {tab === 'register' ? (
            <View style={styles.infoBanner}>
              <Ionicons name="sparkles-outline" size={16} color="#15803D" />
              <Text style={styles.infoBannerText}>
                <Text style={{ fontWeight: '800', color: '#15803D' }}>New User Empty Database:</Text> Create your own User ID & Password below. You will receive a 100% blank personal vault and will never see anyone else's data.
              </Text>
            </View>
          ) : tab === 'login' ? (
            <View style={[styles.infoBanner, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
              <Ionicons name="shield-checkmark-outline" size={16} color="#0F172A" />
              <Text style={[styles.infoBannerText, { color: '#475569' }]}>
                Enter your User ID and Password to unlock your private financial data. New here? Tap <Text style={{ fontWeight: '800', color: '#0F172A' }}>"Create New Account"</Text> above.
              </Text>
            </View>
          ) : null}

          {/* Error & Success Messages */}
          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={16} color="#DC2626" />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {successMsg ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          ) : null}

          <ScrollView style={{ width: '100%' }} showsVerticalScrollIndicator={false}>
            {tab !== 'recover' && (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>
                    {tab === 'register' ? 'CHOOSE YOUR USER ID *' : 'USER ID / USERNAME *'}
                  </Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="person-outline" size={18} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder={tab === 'register' ? 'e.g. tanvir01 or rahim_bd' : 'Enter your User ID'}
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      value={userId}
                      onChangeText={setUserId}
                    />
                  </View>
                </View>

                {tab === 'register' && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>YOUR FULL NAME *</Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="id-card-outline" size={18} color="#64748B" />
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. Tanvir Ahmed"
                        placeholderTextColor="#94A3B8"
                        value={name}
                        onChangeText={setName}
                      />
                    </View>
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>PASSWORD *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
                    <TextInput
                      style={styles.input}
                      placeholder="Enter password (min 4 chars)"
                      placeholderTextColor="#94A3B8"
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={{ padding: 4 }}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                {tab === 'register' && (
                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>
                      RECOVERY ANSWER: FIRST SCHOOL OR HOMETOWN (OPTIONAL)
                    </Text>
                    <View style={styles.inputBox}>
                      <Ionicons name="key-outline" size={18} color="#64748B" />
                      <TextInput
                        style={styles.input}
                        placeholder="Used if you ever forget your password"
                        placeholderTextColor="#94A3B8"
                        value={securityAnswerInput}
                        onChangeText={setSecurityAnswerInput}
                      />
                    </View>
                  </View>
                )}

                {tab === 'login' && (
                  <TouchableOpacity
                    onPress={() => {
                      setTab('recover');
                      setErrorMsg('');
                    }}
                    style={styles.forgotLink}
                  >
                    <Text style={styles.forgotLinkText}>Forgot Password? Tap here to recover</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleSubmit}
                  activeOpacity={0.85}
                  disabled={loading}
                >
                  <Ionicons
                    name={tab === 'login' ? 'log-in-outline' : 'person-add-outline'}
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.submitBtnText}>
                    {loading
                      ? 'Verifying Vault...'
                      : tab === 'login'
                      ? 'Sign In to My Vault'
                      : 'Create My Account (Empty Database)'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* Account Recovery Flow */}
            {tab === 'recover' && (
              <View style={{ width: '100%' }}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.inputLabel}>ENTER YOUR USER ID *</Text>
                  <View style={styles.inputBox}>
                    <Ionicons name="person-outline" size={18} color="#64748B" />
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
                    <Ionicons name="search-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>
                      {loading ? 'Verifying...' : 'Find Security Question'}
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
                        <Ionicons name="key-outline" size={18} color="#64748B" />
                        <TextInput
                          style={styles.input}
                          placeholder="Your answer"
                          placeholderTextColor="#94A3B8"
                          value={securityAnswer}
                          onChangeText={setSecurityAnswer}
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.inputLabel}>NEW PASSWORD *</Text>
                      <View style={styles.inputBox}>
                        <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
                        <TextInput
                          style={styles.input}
                          placeholder="••••••••"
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
                      <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.submitBtnText}>
                        {loading ? 'Resetting...' : 'Reset Password & Sign In'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* Easy QR Code Toggle for Installing on Another Device */}
            <View style={styles.qrSection}>
              <TouchableOpacity
                style={styles.qrToggleBtn}
                onPress={() => setShowQrPreview((v) => !v)}
                activeOpacity={0.8}
              >
                <Ionicons name="qr-code-outline" size={16} color="#0F172A" />
                <Text style={styles.qrToggleBtnText}>
                  {showQrPreview ? 'Hide Install QR Code' : 'Show QR Code to Install on Another Phone'}
                </Text>
                <Ionicons
                  name={showQrPreview ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#64748B"
                />
              </TouchableOpacity>

              {showQrPreview && (
                <View style={styles.qrInlineBox}>
                  <QrCodeSvg
                    value="https://rashedzz.github.io/money-honey/"
                    size={164}
                    fgColor="#0F172A"
                    bgColor="#FFFFFF"
                    quietZone={4}
                  />
                  <Text style={styles.qrInlineHint}>
                    Scan with any phone camera to install Money-Honey with a fresh empty database.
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
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '94%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
  },
  closeIconBtn: {
    padding: 6,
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
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  activeUserBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 10,
    marginBottom: 8,
    gap: 8,
  },
  activeUserTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  activeUserSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  logoutBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 4,
    width: '100%',
    marginVertical: 6,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: Radius.sm,
  },
  tabBtnActive: {
    backgroundColor: '#0F172A',
  },
  tabBtnText: {
    fontSize: 12,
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
    padding: 10,
    width: '100%',
    marginVertical: 6,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 11.5,
    color: '#166534',
    lineHeight: 16,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: Radius.md,
    padding: 10,
    width: '100%',
    marginVertical: 4,
  },
  errorBannerText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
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
    padding: 10,
    width: '100%',
    marginVertical: 4,
  },
  successBannerText: {
    color: '#15803D',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  fieldGroup: {
    width: '100%',
    marginBottom: 10,
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 5,
    letterSpacing: 0.4,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    padding: 0,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    marginBottom: 10,
  },
  forgotLinkText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    width: '100%',
    paddingVertical: 13,
    borderRadius: Radius.md,
    marginTop: 4,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  questionCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
    marginBottom: 10,
  },
  questionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  questionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 3,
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
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrToggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  qrInlineBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: Radius.md,
    padding: 12,
    marginTop: 8,
  },
  qrInlineHint: {
    fontSize: 11.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 16,
  },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 6,
  },
  cancelBtnText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
