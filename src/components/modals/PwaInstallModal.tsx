import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius } from '../../theme';
import { DynamicMoneyTree } from '../visuals/DynamicMoneyTree';
import { QrCodeSvg } from '../shared/QrCodeSvg';

interface PwaInstallModalProps {
  visible: boolean;
  onClose: () => void;
  appUrl?: string;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  visible,
  onClose,
  appUrl = 'https://rashedzz.github.io/money-honey/',
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleShareLink = async () => {
    if (typeof navigator !== 'undefined' && (navigator as any).share) {
      try {
        await (navigator as any).share({
          title: 'Money-Honey Personal Wealth Suite',
          text: 'Install Money-Honey and create your own private User ID & empty financial database:',
          url: appUrl,
        });
        return;
      } catch (e) {}
    }
    handleCopyLink();
  };

  const [canInstallDirectly, setCanInstallDirectly] = useState(
    typeof window !== 'undefined' && !!(window as any).deferredPWAInstallPrompt
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleInstallable = () => setCanInstallDirectly(true);
      window.addEventListener('pwa-installable', handleInstallable);
      return () => window.removeEventListener('pwa-installable', handleInstallable);
    }
  }, []);

  const handleDownloadApk = () => {
    const apkReleaseUrl = 'https://github.com/Rashedzz/money-honey/releases';
    if (typeof window !== 'undefined') {
      window.open(apkReleaseUrl, '_blank');
    } else {
      Linking.openURL(apkReleaseUrl);
    }
  };

  const handleDirectInstall = async () => {
    if (typeof window !== 'undefined' && (window as any).deferredPWAInstallPrompt) {
      try {
        const prompt = (window as any).deferredPWAInstallPrompt;
        prompt.prompt();
        await prompt.userChoice;
        (window as any).deferredPWAInstallPrompt = null;
        setCanInstallDirectly(false);
      } catch (err) {
        console.warn('PWA direct prompt error:', err);
      }
    } else {
      Alert.alert(
        'Install Standalone App',
        'To install Money-Honey on your device:\n\n• Chrome on Android: Tap top menu (⋮) → tap "Install app".\n• Safari on iPhone: Tap Share (⎋) → tap "Add to Home Screen".\n• Chrome/Edge on Laptop: Click the "Install App" icon (⊕) in the address bar.'
      );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <DynamicMoneyTree size={36} />
              <View>
                <Text style={styles.title}>Scan QR Code & Install App</Text>
                <Text style={styles.subtitle}>Share or install on Mobile & Laptop (Isolated Multi-User DB)</Text>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={true}
            style={{ flex: 1, width: '100%' }}
            contentContainerStyle={styles.body}
          >
            {/* High-Contrast Offline Vector SVG QR Code Card */}
            <View style={styles.qrCard}>
              <View style={styles.qrFrame}>
                <QrCodeSvg value={appUrl} size={204} fgColor="#0F172A" bgColor="#FFFFFF" quietZone={4} />
              </View>
              <Text style={styles.scanTitle}>Scan with Any Phone Camera</Text>
              <Text style={styles.scanHint}>
                Opens Money-Honey directly on Android or iPhone. Every new user creates their own User ID & Password with a 100% empty private database.
              </Text>
            </View>

            {/* URL Copy & Share Bar */}
            <View style={styles.urlBox}>
              <Text style={styles.urlText} numberOfLines={1}>
                {appUrl}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity style={styles.copyBtn} onPress={handleCopyLink}>
                  <Ionicons
                    name={copied ? 'checkmark' : 'copy-outline'}
                    size={14}
                    color="#FFFFFF"
                  />
                  <Text style={styles.copyBtnText}>{copied ? 'Copied!' : 'Copy'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.shareBtn} onPress={handleShareLink}>
                  <Ionicons name="share-social-outline" size={14} color="#0F172A" />
                  <Text style={styles.shareBtnText}>Share</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Action 1: Direct 1-Click PWA Install Button */}
            <TouchableOpacity
              style={styles.directInstallBtn}
              onPress={handleDirectInstall}
              activeOpacity={0.85}
            >
              <View style={styles.btnIconCol}>
                <Ionicons name="phone-portrait-outline" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.directInstallBtnText}>
                  {canInstallDirectly ? '1-Click Install App Now' : 'Install Web & Mobile App (PWA)'}
                </Text>
                <Text style={styles.directInstallBtnSub}>Works full-screen offline & online on Android, iPhone & Laptop</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            {/* Action 2: Direct Android APK Download Button */}
            <TouchableOpacity
              style={styles.apkDownloadBtn}
              onPress={handleDownloadApk}
              activeOpacity={0.85}
            >
              <View style={styles.btnIconCol}>
                <Ionicons name="logo-android" size={22} color="#0F172A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.apkDownloadBtnTitle}>Download Android APK (.apk)</Text>
                <Text style={styles.apkDownloadBtnSub}>Standalone Android package from GitHub Releases</Text>
              </View>
              <Ionicons name="cloud-download-outline" size={18} color="#0F172A" />
            </TouchableOpacity>

            {/* Privacy & Multi-User Isolation Notice */}
            <View style={styles.privacyNoticeBox}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <Ionicons name="lock-closed" size={15} color="#15803D" />
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#15803D' }}>
                  100% PRIVATE & ISOLATED PER USER
                </Text>
              </View>
              <Text style={{ fontSize: 11.5, color: '#334155', lineHeight: 16 }}>
                When anyone installs the app via this QR code, they start on the Sign-In / Create Account screen with an empty database. Each user's data is isolated under their own User ID & Password.
              </Text>
            </View>
          </ScrollView>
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
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
    overflow: 'hidden',
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    minWidth: 0,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: Spacing.lg,
    alignItems: 'center',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 6,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 1,
  },
  closeBtn: {
    padding: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  body: {
    alignItems: 'center',
    width: '100%',
    paddingBottom: 8,
  },
  qrCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.md,
    width: '100%',
  },
  qrFrame: {
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  scanTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  scanHint: {
    textAlign: 'center',
    color: '#475569',
    fontSize: 12,
    lineHeight: 17,
  },
  urlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    width: '100%',
    marginBottom: Spacing.md,
    gap: 8,
  },
  urlText: {
    flex: 1,
    fontSize: 11.5,
    color: '#0F172A',
    fontWeight: '600',
    fontFamily: Platform.OS === 'web' ? 'monospace' : undefined,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  copyBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  shareBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  directInstallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0F172A',
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: Radius.lg,
    marginBottom: Spacing.sm,
  },
  directInstallBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  directInstallBtnSub: {
    color: '#CBD5E1',
    fontSize: 11,
    marginTop: 2,
  },
  apkDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: Radius.lg,
    marginBottom: Spacing.md,
  },
  apkDownloadBtnTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  apkDownloadBtnSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  btnIconCol: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyNoticeBox: {
    width: '100%',
    backgroundColor: '#F0FDF4',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: 12,
  },
});
