import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../theme';
import {
  TransactionManager,
  BankAccountItem,
  CASH_IN_HAND_ID,
} from '../../services/transactionManager';
import { CategoryManager, FinancialCategory } from '../../services/categoryManager';
import {
  ScannedConfirmationDraft,
  scanImageSnapshotToDrafts,
  parseSmsTextToConfirmationDrafts,
} from '../../services/smartScanOcrService';
import {
  RecurringEntryService,
  RecurringRuleItem,
} from '../../services/recurringAndBatchEntryService';
import { predictSmartCategory } from '../../finance/monetaryIntelligenceEngine';
import { showToast } from '../shared/GlobalDialogHost';
import { useAuth } from '../../auth/AuthContext';

export type SmartInputTab = 'scan_image' | 'read_sms' | 'batch_sheet' | 'recurring';

interface SmartScanSmsModalProps {
  visible: boolean;
  initialTab?: SmartInputTab;
  onClose: () => void;
  onRecorded?: () => void;
}

interface BatchRowDraft {
  id: string;
  kind: 'expense' | 'income';
  title: string;
  amount: string;
  accountId: string;
  category: string;
}

const SAMPLE_SMS_DEMO = `Payment Tk 3,450.00 to DESCO Prepaid is successful via bKash. Balance Tk 18,200.00. TrxID BK9921A
Your A/C ***0405 has been debited by BDT 4,200.00 at Shwapno Super Shop on 2026-12-23.
Your A/C ***0405 credited with BDT 115,000.00 (Monthly Salary) on 2026-12-23.`;

export const SmartScanSmsModal: React.FC<SmartScanSmsModalProps> = ({
  visible,
  initialTab = 'scan_image',
  onClose,
  onRecorded,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<SmartInputTab>(initialTab);
  const [accounts, setAccounts] = useState<BankAccountItem[]>([]);
  const [expenseCats, setExpenseCats] = useState<FinancialCategory[]>([]);
  const [incomeCats, setIncomeCats] = useState<FinancialCategory[]>([]);

  // Image Scan State
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgressText, setScanProgressText] = useState('');
  const [scanEngineLabel, setScanEngineLabel] = useState('');
  const [rawOcrPreview, setRawOcrPreview] = useState('');
  const [attachSnapshotToRecord, setAttachSnapshotToRecord] = useState(true);

  // SMS Reader State
  const [smsInputText, setSmsInputText] = useState('');

  // Shared Confirmation Drafts (from Snapshot OCR OR SMS Reader)
  const [drafts, setDrafts] = useState<ScannedConfirmationDraft[]>([]);

  // Rapid Multi-Row Batch Sheet State
  const [batchRows, setBatchRows] = useState<BatchRowDraft[]>([]);

  // Recurring Rules State
  const [recurringRules, setRecurringRules] = useState<RecurringRuleItem[]>([]);
  const [recKind, setRecKind] = useState<'expense' | 'income'>('expense');
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recDay, setRecDay] = useState('5');
  const [recAccountId, setRecAccountId] = useState(CASH_IN_HAND_ID);

  useEffect(() => {
    if (visible) {
      setActiveTab(initialTab);
      const accs = TransactionManager.getAccountsWithCash();
      setAccounts(accs);
      setExpenseCats(CategoryManager.getExpenseCategories());
      setIncomeCats(CategoryManager.getIncomeCategories());
      setRecurringRules(RecurringEntryService.getRules());
      const defAcc = accs[0]?.id || CASH_IN_HAND_ID;
      setRecAccountId(defAcc);
      if (batchRows.length === 0) {
        setBatchRows([
          { id: 'b1', kind: 'expense', title: '', amount: '', accountId: defAcc, category: '' },
          { id: 'b2', kind: 'expense', title: '', amount: '', accountId: defAcc, category: '' },
          { id: 'b3', kind: 'income', title: '', amount: '', accountId: defAcc, category: '' },
        ]);
      }
    }
  }, [visible, initialTab]);

  // Support Ctrl+V Clipboard Image Paste on Web when on scan_image tab!
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onPaste = (e: any) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                setActiveTab('scan_image');
                runImageOcr(reader.result);
              }
            };
            reader.readAsDataURL(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [visible]);

  const runImageOcr = async (dataUrl: string) => {
    setPreviewDataUrl(dataUrl);
    setIsScanning(true);
    setScanProgressText('Starting Smart Snapshot OCR...');
    try {
      const res = await scanImageSnapshotToDrafts(dataUrl, (msg) => {
        setScanProgressText(msg);
      });
      setDrafts(res.drafts);
      setRawOcrPreview(res.extractedText);
      setScanEngineLabel(res.engineUsed);
      showToast(`Snapshot read! Review details below & tap Confirm.`);
    } catch (e) {
      showToast('Could not auto-read text — enter amount below & confirm.', 'info');
    } finally {
      setIsScanning(false);
      setScanProgressText('');
    }
  };

  const triggerWebFileInput = (useCamera: boolean) => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      showToast('Use Web / Mobile PWA browser to scan camera photos or upload screenshots.', 'info');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (useCamera) {
      input.setAttribute('capture', 'environment');
    }
    input.onchange = (ev: any) => {
      const file = ev.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          runImageOcr(reader.result);
        }
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const handlePasteSmsFromClipboard = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt && txt.trim()) {
          setSmsInputText(txt);
          const parsed = parseSmsTextToConfirmationDrafts(txt);
          setDrafts(parsed);
          if (parsed.length > 0) {
            showToast(`Detected ${parsed.length} transaction(s) from clipboard!`);
          } else {
            showToast('Text pasted — tap "Read & Extract SMS" after checking.', 'info');
          }
          return;
        }
      }
      showToast('Long-press the box below and tap Paste.', 'info');
    } catch (e) {
      showToast('Long-press the text box below and tap Paste.', 'info');
    }
  };

  const handleParseSmsBox = () => {
    if (!smsInputText.trim()) {
      showToast('Please paste an SMS, bank alert, or receipt text first.', 'error');
      return;
    }
    const parsed = parseSmsTextToConfirmationDrafts(smsInputText);
    setDrafts(parsed);
    if (parsed.length > 0) {
      showToast(`Extracted ${parsed.length} transaction(s) — review & tap Confirm!`);
    } else {
      showToast('No clear Taka amount found in message. Include amount e.g. "Tk 2500".', 'error');
    }
  };

  const updateDraftField = (id: string, patch: Partial<ScannedConfirmationDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const next = { ...d, ...patch };
        if (patch.accountId) {
          const acc = accounts.find((a) => a.id === patch.accountId);
          if (acc) next.accountLabel = acc.bankName;
        }
        return next;
      })
    );
  };

  const handleConfirmAndRecordDrafts = () => {
    const selected = drafts.filter((d) => d.selected);
    if (selected.length === 0) {
      showToast('Select at least one item to confirm & record.', 'error');
      return;
    }
    const invalid = selected.find((d) => !d.amount || d.amount <= 0);
    if (invalid) {
      showToast(`Please enter a valid Taka amount (> 0) for "${invalid.title}".`, 'error');
      return;
    }

    let recordedCount = 0;
    for (const d of selected) {
      if (d.kind === 'income') {
        TransactionManager.recordIncome({
          title: d.title.trim() || 'Scanned Income',
          amount: d.amount,
          category: d.category,
          accountId: d.accountId,
          date: d.date,
          notes: d.notes,
          receiptImageUri: attachSnapshotToRecord ? d.receiptImageUri : undefined,
          userId: user?.id || undefined,
        });
      } else {
        TransactionManager.recordExpense({
          title: d.title.trim() || 'Scanned Expense',
          amount: d.amount,
          category: d.category,
          accountId: d.accountId,
          date: d.date,
          notes: d.notes,
          receiptImageUri: attachSnapshotToRecord ? d.receiptImageUri : undefined,
          userId: user?.id || undefined,
        });
      }
      recordedCount++;
    }

    showToast(`Confirmed & recorded ${recordedCount} transaction(s)!`);
    setDrafts([]);
    setPreviewDataUrl('');
    setSmsInputText('');
    setRawOcrPreview('');
    onRecorded?.();
    onClose();
  };

  // Batch Multi-Row Handlers
  const handleUpdateBatchRow = (id: string, patch: Partial<BatchRowDraft>) => {
    setBatchRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.title !== undefined || patch.kind !== undefined) {
          const pred = predictSmartCategory(next.title, next.kind);
          if (!r.category || patch.kind !== undefined || pred.confidence !== 'Default') {
            next.category = pred.categoryName;
          }
        }
        return next;
      })
    );
  };

  const handleSaveBatchSheet = () => {
    const valid = batchRows.filter(
      (r) => r.title.trim() && (parseFloat(r.amount.replace(/,/g, '')) || 0) > 0
    );
    if (valid.length === 0) {
      showToast('Enter Title and Amount on at least 1 row.', 'error');
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    valid.forEach((r) => {
      const amt = Math.round(parseFloat(r.amount.replace(/,/g, '')) || 0);
      const cat =
        r.category || predictSmartCategory(r.title, r.kind).categoryName;
      if (r.kind === 'income') {
        TransactionManager.recordIncome({
          title: r.title.trim(),
          amount: amt,
          category: cat,
          accountId: r.accountId,
          date: todayIso,
          notes: 'Rapid Batch Entry',
          userId: user?.id || undefined,
        });
      } else {
        TransactionManager.recordExpense({
          title: r.title.trim(),
          amount: amt,
          category: cat,
          accountId: r.accountId,
          date: todayIso,
          notes: 'Rapid Batch Entry',
          userId: user?.id || undefined,
        });
      }
    });

    showToast(`Recorded ${valid.length} transactions from Batch Sheet!`);
    const defAcc = accounts[0]?.id || CASH_IN_HAND_ID;
    setBatchRows([
      { id: 'b1', kind: 'expense', title: '', amount: '', accountId: defAcc, category: '' },
      { id: 'b2', kind: 'expense', title: '', amount: '', accountId: defAcc, category: '' },
      { id: 'b3', kind: 'income', title: '', amount: '', accountId: defAcc, category: '' },
    ]);
    onRecorded?.();
    onClose();
  };

  // Recurring Rule Handlers
  const handleAddRecurringRule = () => {
    const amt = parseFloat(recAmount.replace(/,/g, '')) || 0;
    if (!recTitle.trim() || amt <= 0) {
      showToast('Enter Recurring Title and Amount (> 0).', 'error');
      return;
    }
    RecurringEntryService.addRule({
      kind: recKind,
      title: recTitle,
      amount: amt,
      accountId: recAccountId,
      dayOfMonth: parseInt(recDay, 10) || 1,
    });
    setRecurringRules(RecurringEntryService.getRules());
    setRecTitle('');
    setRecAmount('');
    showToast('Monthly recurring rule saved!');
  };

  const renderConfirmationCards = () => {
    if (drafts.length === 0) return null;
    const curMonthCats = (k: 'expense' | 'income') =>
      k === 'income' ? incomeCats : expenseCats;

    return (
      <View style={styles.confirmSection}>
        <View style={styles.confirmHeader}>
          <Ionicons name="shield-checkmark" size={18} color="#15803D" />
          <Text style={styles.confirmHeading}>
            STEP 2: REVIEW & CONFIRM BEFORE RECORDING ({drafts.filter((d) => d.selected).length} SELECTED)
          </Text>
        </View>
        <Text style={styles.confirmHint}>
          Nothing is saved until you verify the extracted fields below and tap "Confirm & Record".
        </Text>

        {drafts.map((d) => (
          <View key={d.id} style={styles.draftCard}>
            <View style={styles.draftTopRow}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                onPress={() => updateDraftField(d.id, { selected: !d.selected })}
              >
                <Ionicons
                  name={d.selected ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={d.selected ? '#0F172A' : '#64748B'}
                />
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                  {d.sourceLabel}
                </Text>
              </TouchableOpacity>

              <View style={styles.kindSwitchRow}>
                <TouchableOpacity
                  style={[
                    styles.miniKindBtn,
                    d.kind === 'expense' && { backgroundColor: '#DC2626', borderColor: '#DC2626' },
                  ]}
                  onPress={() =>
                    updateDraftField(d.id, {
                      kind: 'expense',
                      category: predictSmartCategory(d.title, 'expense').categoryName,
                    })
                  }
                >
                  <Text
                    style={[
                      styles.miniKindText,
                      d.kind === 'expense' && { color: '#FFFFFF' },
                    ]}
                  >
                    − Expense
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.miniKindBtn,
                    d.kind === 'income' && { backgroundColor: '#15803D', borderColor: '#15803D' },
                  ]}
                  onPress={() =>
                    updateDraftField(d.id, {
                      kind: 'income',
                      category: predictSmartCategory(d.title, 'income').categoryName,
                    })
                  }
                >
                  <Text
                    style={[
                      styles.miniKindText,
                      d.kind === 'income' && { color: '#FFFFFF' },
                    ]}
                  >
                    + Income
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.twoCol, isMobile && { flexDirection: 'column' }]}>
              <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.4, minWidth: 0 }}>
                <Text style={styles.lbl}>MERCHANT / DESCRIPTION</Text>
                <TextInput
                  style={styles.input}
                  value={d.title}
                  onChangeText={(v) =>
                    updateDraftField(d.id, {
                      title: v,
                      category: predictSmartCategory(v, d.kind).categoryName,
                    })
                  }
                  placeholder="Merchant or description"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
                <Text style={styles.lbl}>AMOUNT (৳ BDT) *</Text>
                <TextInput
                  style={styles.input}
                  value={d.amount > 0 ? String(d.amount) : ''}
                  onChangeText={(v) =>
                    updateDraftField(d.id, {
                      amount: Math.round(parseFloat(v.replace(/[^0-9.]/g, '')) || 0),
                    })
                  }
                  keyboardType="numeric"
                  placeholder="Enter ৳ amount"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.85, minWidth: 0 }}>
                <Text style={styles.lbl}>DATE</Text>
                <TextInput
                  style={styles.input}
                  value={d.date}
                  onChangeText={(v) => updateDraftField(d.id, { date: v })}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <Text style={styles.lbl}>ACCOUNT ({d.kind === 'income' ? 'CREDIT TO' : 'DEDUCT FROM'})</Text>
            <View style={styles.chipWrap}>
              {accounts.map((acc) => {
                const sel = d.accountId === acc.id;
                return (
                  <TouchableOpacity
                    key={acc.id}
                    style={[styles.chip, sel && styles.chipActive]}
                    onPress={() => updateDraftField(d.id, { accountId: acc.id })}
                  >
                    <Text style={[styles.chipText, sel && { color: '#FFFFFF' }]}>
                      {acc.bankName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.lbl}>CATEGORY</Text>
            <View style={styles.chipWrap}>
              {curMonthCats(d.kind)
                .slice(0, 8)
                .map((c) => {
                  const sel = d.category === c.name;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.chip, sel && styles.chipActive]}
                      onPress={() => updateDraftField(d.id, { category: c.name })}
                    >
                      <Text style={[styles.chipText, sel && { color: '#FFFFFF' }]}>
                        {c.icon} {c.name.split('&')[0].trim()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </View>
          </View>
        ))}

        {!!previewDataUrl && (
          <TouchableOpacity
            style={styles.attachRow}
            onPress={() => setAttachSnapshotToRecord(!attachSnapshotToRecord)}
          >
            <Ionicons
              name={attachSnapshotToRecord ? 'checkbox' : 'square-outline'}
              size={19}
              color="#0F172A"
            />
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>
              Attach snapshot image to transaction record for audit proof
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.confirmSaveBtn}
          onPress={handleConfirmAndRecordDrafts}
          activeOpacity={0.85}
        >
          <Ionicons name="checkmark-done-circle" size={20} color="#FFFFFF" />
          <Text style={styles.confirmSaveBtnText}>
            ✓ Confirm & Record {drafts.filter((d) => d.selected).length} Transaction(s)
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isMobile ? 'slide' : 'fade'}
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, isMobile && styles.overlayMobile]}>
        <View style={[styles.modalCard, isMobile && styles.modalCardMobile]}>
          {isMobile && <View style={styles.sheetHandle} />}

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Smart Scan, SMS Reader & Rapid Input Hub</Text>
              <Text style={styles.subtitle}>
                Scan receipts/screenshots, read SMS alerts, batch-enter rows, or set monthly recurring items
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>

          {/* 4-Mode Tab Bar */}
          <View style={styles.tabBar}>
            {(
              [
                { id: 'scan_image', label: '📷 Scan / Snapshot', icon: 'camera-outline' },
                { id: 'read_sms', label: '💬 Read SMS', icon: 'chatbubble-ellipses-outline' },
                { id: 'batch_sheet', label: '⚡ Multi-Row Sheet', icon: 'grid-outline' },
                { id: 'recurring', label: '🔁 Auto-Recurring', icon: 'repeat-outline' },
              ] as const
            ).map((t) => {
              const active = activeTab === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  onPress={() => {
                    setActiveTab(t.id);
                    if (t.id === 'scan_image' || t.id === 'read_sms') setDrafts([]);
                  }}
                >
                  <Text style={[styles.tabPillText, active && { color: '#FFFFFF' }]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            style={{ flex: 1, width: '100%', minWidth: 0 }}
            contentContainerStyle={{ paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            {/* ==================== TAB 1: CAMERA SCAN / UPLOAD SNAPSHOT ==================== */}
            {activeTab === 'scan_image' && (
              <View style={{ gap: 12 }}>
                <View style={styles.uploadHeroBox}>
                  <Ionicons name="scan-circle-outline" size={40} color="#0F172A" />
                  <Text style={styles.uploadHeroTitle}>
                    Scan Receipt, Bill Slip, or bKash / Nagad / Bank Screenshot
                  </Text>
                  <Text style={styles.uploadHeroSub}>
                    Take a live camera photo, upload any picture/snapshot from gallery, or press Ctrl+V to paste a screenshot. OCR reads the merchant & Taka amount for your confirmation!
                  </Text>

                  <View style={styles.uploadBtnsRow}>
                    <TouchableOpacity
                      style={styles.primaryScanBtn}
                      onPress={() => triggerWebFileInput(true)}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="camera" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryScanBtnText}>📸 Camera Scan</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.secondaryUploadBtn}
                      onPress={() => triggerWebFileInput(false)}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="image-outline" size={18} color="#0F172A" />
                      <Text style={styles.secondaryUploadBtnText}>
                        🖼️ Upload Picture / Snapshot
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {isScanning && (
                  <View style={styles.progressCard}>
                    <ActivityIndicator size="small" color="#0F172A" />
                    <Text style={styles.progressText}>
                      {scanProgressText || 'Reading image text...'}
                    </Text>
                  </View>
                )}

                {!!previewDataUrl && (
                  <View style={styles.previewBox}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                        UPLOADED SNAPSHOT {scanEngineLabel ? `• ${scanEngineLabel}` : ''}
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setPreviewDataUrl('');
                          setDrafts([]);
                          setRawOcrPreview('');
                        }}
                      >
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#DC2626' }}>
                          Clear Image
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Image
                      source={{ uri: previewDataUrl }}
                      style={{ width: '100%', height: 180, borderRadius: Radius.md, backgroundColor: '#F1F5F9' }}
                      resizeMode="contain"
                    />
                    {!!rawOcrPreview && (
                      <Text style={styles.ocrRawText} numberOfLines={3}>
                        Detected Text: {rawOcrPreview}
                      </Text>
                    )}
                  </View>
                )}

                {renderConfirmationCards()}
              </View>
            )}

            {/* ==================== TAB 2: READ SMS / BANK ALERTS ==================== */}
            {activeTab === 'read_sms' && (
              <View style={{ gap: 12 }}>
                <View style={styles.smsActionRow}>
                  <TouchableOpacity
                    style={styles.primaryScanBtn}
                    onPress={handlePasteSmsFromClipboard}
                  >
                    <Ionicons name="clipboard-outline" size={17} color="#FFFFFF" />
                    <Text style={styles.primaryScanBtnText}>📋 Paste SMS from Clipboard</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.secondaryUploadBtn}
                    onPress={() => {
                      setSmsInputText(SAMPLE_SMS_DEMO);
                      setDrafts(parseSmsTextToConfirmationDrafts(SAMPLE_SMS_DEMO));
                    }}
                  >
                    <Text style={styles.secondaryUploadBtnText}>Try Sample BD SMS</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.lbl}>
                  PASTE 1 OR MULTIPLE SMS ALERTS (bKash, Nagad, Rocket, Sonali, BRAC, City, EBL, DBBL, CSV)
                </Text>
                <TextInput
                  style={[styles.input, { minHeight: 110, textAlignVertical: 'top' }]}
                  multiline
                  placeholder="Paste your bank or mobile wallet SMS here — e.g. 'Payment Tk 3,450.00 to DESCO is successful via bKash...'"
                  placeholderTextColor="#94A3B8"
                  value={smsInputText}
                  onChangeText={setSmsInputText}
                />

                <TouchableOpacity
                  style={[styles.primaryScanBtn, { alignSelf: 'flex-start' }]}
                  onPress={handleParseSmsBox}
                >
                  <Ionicons name="sparkles-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryScanBtnText}>Read & Extract Transactions</Text>
                </TouchableOpacity>

                {renderConfirmationCards()}
              </View>
            )}

            {/* ==================== TAB 3: RAPID MULTI-ROW SHEET ==================== */}
            {activeTab === 'batch_sheet' && (
              <View style={{ gap: 10 }}>
                <Text style={styles.confirmHint}>
                  Enter multiple daily expenses or incomes rapidly in one table — categories auto-detect as you type!
                </Text>

                {batchRows.map((row, idx) => (
                  <View key={row.id} style={styles.draftCard}>
                    <View style={styles.draftTopRow}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#475569' }}>
                        ROW #{idx + 1} {row.category ? `• Auto: ${row.category}` : ''}
                      </Text>
                      <View style={styles.kindSwitchRow}>
                        <TouchableOpacity
                          style={[
                            styles.miniKindBtn,
                            row.kind === 'expense' && { backgroundColor: '#DC2626', borderColor: '#DC2626' },
                          ]}
                          onPress={() => handleUpdateBatchRow(row.id, { kind: 'expense' })}
                        >
                          <Text style={[styles.miniKindText, row.kind === 'expense' && { color: '#FFFFFF' }]}>
                            − Expense
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.miniKindBtn,
                            row.kind === 'income' && { backgroundColor: '#15803D', borderColor: '#15803D' },
                          ]}
                          onPress={() => handleUpdateBatchRow(row.id, { kind: 'income' })}
                        >
                          <Text style={[styles.miniKindText, row.kind === 'income' && { color: '#FFFFFF' }]}>
                            + Income
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={[styles.twoCol, isMobile && { flexDirection: 'column' }]}>
                      <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.5, minWidth: 0 }}>
                        <TextInput
                          style={styles.input}
                          placeholder="What for? (e.g. Bazar, Fuel, Salary)"
                          placeholderTextColor="#94A3B8"
                          value={row.title}
                          onChangeText={(v) => handleUpdateBatchRow(row.id, { title: v })}
                        />
                      </View>
                      <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
                        <TextInput
                          style={styles.input}
                          placeholder="Amount ৳"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={row.amount}
                          onChangeText={(v) =>
                            handleUpdateBatchRow(row.id, { amount: v.replace(/[^0-9.]/g, '') })
                          }
                        />
                      </View>
                    </View>

                    <View style={styles.chipWrap}>
                      {accounts.slice(0, 4).map((acc) => {
                        const sel = row.accountId === acc.id;
                        return (
                          <TouchableOpacity
                            key={acc.id}
                            style={[styles.chip, sel && styles.chipActive]}
                            onPress={() => handleUpdateBatchRow(row.id, { accountId: acc.id })}
                          >
                            <Text style={[styles.chipText, sel && { color: '#FFFFFF' }]}>
                              {acc.bankName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <TouchableOpacity
                    style={styles.secondaryUploadBtn}
                    onPress={() =>
                      setBatchRows((prev) => [
                        ...prev,
                        {
                          id: `b-${Date.now()}`,
                          kind: 'expense',
                          title: '',
                          amount: '',
                          accountId: accounts[0]?.id || CASH_IN_HAND_ID,
                          category: '',
                        },
                      ])
                    }
                  >
                    <Ionicons name="add" size={18} color="#0F172A" />
                    <Text style={styles.secondaryUploadBtnText}>+ Add Another Row</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.confirmSaveBtn} onPress={handleSaveBatchSheet}>
                    <Ionicons name="checkmark-done-circle" size={19} color="#FFFFFF" />
                    <Text style={styles.confirmSaveBtnText}>✓ Record All Filled Rows</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ==================== TAB 4: MONTHLY AUTO-RECURRING RULES ==================== */}
            {activeTab === 'recurring' && (
              <View style={{ gap: 12 }}>
                <View style={styles.draftCard}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>
                    Create Monthly Recurring Income or Expense
                  </Text>
                  <Text style={styles.confirmHint}>
                    Set fixed monthly items (Salary, House Rent, Internet, Tuition, Maid) and post them in 1 tap every month!
                  </Text>

                  <View style={styles.kindSwitchRow}>
                    <TouchableOpacity
                      style={[
                        styles.miniKindBtn,
                        recKind === 'expense' && { backgroundColor: '#DC2626', borderColor: '#DC2626' },
                      ]}
                      onPress={() => setRecKind('expense')}
                    >
                      <Text style={[styles.miniKindText, recKind === 'expense' && { color: '#FFFFFF' }]}>
                        − Monthly Expense
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.miniKindBtn,
                        recKind === 'income' && { backgroundColor: '#15803D', borderColor: '#15803D' },
                      ]}
                      onPress={() => setRecKind('income')}
                    >
                      <Text style={[styles.miniKindText, recKind === 'income' && { color: '#FFFFFF' }]}>
                        + Monthly Income
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.twoCol, isMobile && { flexDirection: 'column' }]}>
                    <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 1.5, minWidth: 0 }}>
                      <Text style={styles.lbl}>TITLE *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. House Rent, Monthly Salary, Broadband"
                        placeholderTextColor="#94A3B8"
                        value={recTitle}
                        onChangeText={setRecTitle}
                      />
                    </View>
                    <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.9, minWidth: 0 }}>
                      <Text style={styles.lbl}>AMOUNT (৳) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="e.g. 35000"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={recAmount}
                        onChangeText={(v) => setRecAmount(v.replace(/[^0-9.]/g, ''))}
                      />
                    </View>
                    <View style={{ width: isMobile ? '100%' : undefined, flex: isMobile ? undefined : 0.6, minWidth: 0 }}>
                      <Text style={styles.lbl}>DAY (1–28)</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="5"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                        value={recDay}
                        onChangeText={setRecDay}
                      />
                    </View>
                  </View>

                  <View style={styles.chipWrap}>
                    {accounts.map((acc) => {
                      const sel = recAccountId === acc.id;
                      return (
                        <TouchableOpacity
                          key={acc.id}
                          style={[styles.chip, sel && styles.chipActive]}
                          onPress={() => setRecAccountId(acc.id)}
                        >
                          <Text style={[styles.chipText, sel && { color: '#FFFFFF' }]}>
                            {acc.bankName}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <TouchableOpacity style={styles.primaryScanBtn} onPress={handleAddRecurringRule}>
                    <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryScanBtnText}>Save Monthly Recurring Rule</Text>
                  </TouchableOpacity>
                </View>

                {recurringRules.length > 0 && (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.lbl}>SAVED RECURRING ITEMS ({recurringRules.length})</Text>
                    {recurringRules.map((r) => {
                      const postedThisMonth =
                        r.lastPostedMonth === RecurringEntryService.getCurrentMonthKey();
                      return (
                        <View key={r.id} style={styles.draftCard}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                            <View style={{ flex: 1, minWidth: 180 }}>
                              <Text style={{ fontSize: 14.5, fontWeight: '800', color: '#0F172A' }}>
                                {r.title} ({r.kind === 'income' ? '+' : '−'}৳{r.amount.toLocaleString('en-IN')})
                              </Text>
                              <Text style={{ fontSize: 12, color: '#475569' }}>
                                Day {r.dayOfMonth} of month • {r.category}
                              </Text>
                            </View>

                            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                              <TouchableOpacity
                                style={[
                                  styles.primaryScanBtn,
                                  { paddingVertical: 8, paddingHorizontal: 12 },
                                  postedThisMonth && { backgroundColor: '#15803D' },
                                ]}
                                onPress={() => {
                                  const res = RecurringEntryService.postRuleNow(
                                    r.id,
                                    user?.id || undefined
                                  );
                                  if (res.success) {
                                    showToast(res.message);
                                    setRecurringRules(RecurringEntryService.getRules());
                                    onRecorded?.();
                                  }
                                }}
                              >
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' }}>
                                  {postedThisMonth ? '✓ Posted (Post Again)' : 'Post Now'}
                                </Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                onPress={() => {
                                  RecurringEntryService.deleteRule(r.id);
                                  setRecurringRules(RecurringEntryService.getRules());
                                }}
                              >
                                <Ionicons name="trash-outline" size={18} color="#DC2626" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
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
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
    overflow: 'hidden',
  },
  overlayMobile: {
    justifyContent: 'flex-end',
    alignItems: 'stretch',
    padding: 0,
  },
  sheetHandle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 8,
  },
  modalCard: {
    width: '100%',
    maxWidth: 720,
    minWidth: 0,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  modalCardMobile: {
    maxWidth: '100%',
    maxHeight: '94%',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#475569',
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
  },
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 8.5,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  tabPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  uploadHeroBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#94A3B8',
    borderRadius: Radius.lg,
    padding: 18,
  },
  uploadHeroTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 8,
    textAlign: 'center',
  },
  uploadHeroSub: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
    maxWidth: 520,
  },
  uploadBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 14,
  },
  primaryScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
  },
  primaryScanBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  secondaryUploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  secondaryUploadBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: Radius.md,
    padding: 12,
  },
  progressText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#1E3A8A',
  },
  previewBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
  },
  ocrRawText: {
    fontSize: 12,
    color: '#475569',
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: Radius.sm,
  },
  smsActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  confirmSection: {
    marginTop: 6,
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: Radius.lg,
    padding: 12,
  },
  confirmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmHeading: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#14532D',
  },
  confirmHint: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  draftCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radius.md,
    padding: 12,
    gap: 8,
  },
  draftTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  kindSwitchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  miniKindBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  miniKindText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  lbl: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1E293B',
    marginBottom: 4,
  },
  input: {
    width: '100%',
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 45,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  attachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  confirmSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#15803D',
    paddingHorizontal: 18,
    paddingVertical: 13,
    minHeight: 48,
    borderRadius: Radius.md,
  },
  confirmSaveBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
