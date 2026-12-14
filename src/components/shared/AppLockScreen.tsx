import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../auth/AuthContext';
import { DynamicMoneyTree } from '../visuals/DynamicMoneyTree';
import { Radius } from '../../theme';

export const AppLockScreen: React.FC = () => {
  const { user, isAppLocked, unlockAppWithPin, logout } = useAuth();
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [usePasswordMode, setUsePasswordMode] = useState(false);

  if (!isAppLocked || !user) return null;

  const handleUnlock = async (val?: string) => {
    const code = (val !== undefined ? val : pinInput).trim();
    if (!code) {
      setError('Enter your App Lock PIN or Master Password.');
      return;
    }
    const ok = await unlockAppWithPin(code);
    if (!ok) {
      setError('Incorrect PIN or Password. Please try again.');
      setPinInput('');
    } else {
      setError('');
      setPinInput('');
    }
  };

  const handleDigit = (d: string) => {
    setError('');
    if (d === '⌫') {
      setPinInput((p) => p.slice(0, -1));
      return;
    }
    if (pinInput.length >= 6) return;
    const next = `${pinInput}${d}`;
    setPinInput(next);
    if (next.length === 4 || next.length === 6) {
      unlockAppWithPin(next).then((ok) => {
        if (ok) {
          setPinInput('');
          setError('');
        }
      });
    }
  };

  return (
    <Modal visible={isAppLocked} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <DynamicMoneyTree size={44} />
          <Text style={styles.title}>Vault Locked</Text>
          <Text style={styles.sub}>
            Signed in as <Text style={{ fontWeight: '800', color: '#0F172A' }}>{user.name}</Text> (@
            {user.displayHandle || user.id})
          </Text>

          {!!error && <Text style={styles.errorText}>{error}</Text>}

          {!usePasswordMode ? (
            <>
              <View style={styles.dotsRow}>
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <View
                    key={idx}
                    style={[styles.dot, idx < pinInput.length && styles.dotFilled]}
                  />
                ))}
              </View>

              <View style={styles.keypad}>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map((k) => (
                  <TouchableOpacity
                    key={k}
                    style={[styles.keyBtn, k === '✓' && styles.keyBtnSubmit]}
                    onPress={() => (k === '✓' ? handleUnlock() : handleDigit(k))}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.keyText, k === '✓' && { color: '#FFFFFF' }]}>{k}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : (
            <View style={{ width: '100%', gap: 10, marginTop: 12 }}>
              <TextInput
                style={styles.pwInput}
                placeholder="Enter Master Account Password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={pinInput}
                onChangeText={setPinInput}
                onSubmitEditing={() => handleUnlock()}
              />
              <TouchableOpacity style={styles.unlockBtn} onPress={() => handleUnlock()}>
                <Ionicons name="lock-open-outline" size={18} color="#FFFFFF" />
                <Text style={styles.unlockBtnText}>Unlock Vault</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.footerRow}>
            <TouchableOpacity
              onPress={() => {
                setUsePasswordMode(!usePasswordMode);
                setPinInput('');
                setError('');
              }}
            >
              <Text style={styles.linkText}>
                {usePasswordMode ? 'Use PIN Keypad' : 'Unlock with Account Password'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={logout}>
              <Text style={[styles.linkText, { color: '#DC2626' }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(9, 13, 22, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  title: { fontSize: 22, fontWeight: '900', color: '#0F172A', marginTop: 4 },
  sub: { fontSize: 13.5, color: '#64748B', textAlign: 'center' },
  errorText: { fontSize: 13, fontWeight: '700', color: '#DC2626', textAlign: 'center', marginTop: 4 },
  dotsRow: { flexDirection: 'row', gap: 12, marginVertical: 14 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#CBD5E1',
  },
  dotFilled: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 260,
    gap: 10,
  },
  keyBtn: {
    width: '30%',
    height: 54,
    borderRadius: Radius.lg,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBtnSubmit: { backgroundColor: '#0F172A' },
  keyText: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  pwInput: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    fontSize: 16,
    color: '#0F172A',
  },
  unlockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    minHeight: 48,
    borderRadius: Radius.md,
  },
  unlockBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  linkText: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
});
