import React, { useState, useEffect } from 'react';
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
import { Colors, Spacing, Radius } from '../../theme';
import { AssetItem } from '../../finance/assetEvaluation';
import { FormDraftManager } from '../../utils/formDrafts';

interface AddAssetModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (asset: AssetItem) => void;
}

const DEFAULT_CATEGORIES = [
  'Real Estate',
  'Precious Metals',
  'Vehicles',
  'Commercial',
  'Agriculture',
  'Equities',
  'Other',
];

const DEFAULT_UOMS = ['Katha', 'Bhori', 'Grams', 'Decimal', 'Sq. Ft', 'Units'];

export const AddAssetModal: React.FC<AddAssetModalProps> = ({
  visible,
  onClose,
  onSave,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 720;

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Real Estate');
  const [customCategory, setCustomCategory] = useState('');
  const [currentValuation, setCurrentValuation] = useState('');
  const [quantity, setQuantity] = useState('');
  const [uom, setUom] = useState('Katha');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [appreciationRate, setAppreciationRate] = useState('12');

  useEffect(() => {
    if (visible) {
      const draft = FormDraftManager.loadDraft('physical_asset_form', {
        name: '',
        category: 'Real Estate',
        customCategory: '',
        currentValuation: '',
        quantity: '',
        uom: 'Katha',
        monthlyIncome: '',
        appreciationRate: '12',
      });
      setName(draft.name || '');
      setCategory(draft.category || 'Real Estate');
      setCustomCategory(draft.customCategory || '');
      setCurrentValuation(draft.currentValuation || '');
      setQuantity(draft.quantity || '');
      setUom(draft.uom || 'Katha');
      setMonthlyIncome(draft.monthlyIncome || '');
      setAppreciationRate(draft.appreciationRate || '12');
    }
  }, [visible]);

  useEffect(() => {
    if (visible && (name || currentValuation || monthlyIncome)) {
      FormDraftManager.saveDraft('physical_asset_form', {
        name,
        category,
        customCategory,
        currentValuation,
        quantity,
        uom,
        monthlyIncome,
        appreciationRate,
      });
    }
  }, [name, category, customCategory, currentValuation, quantity, uom, monthlyIncome, appreciationRate, visible]);

  const resetForm = () => {
    FormDraftManager.clearDraft('physical_asset_form');
    setName('');
    setCurrentValuation('');
    setMonthlyIncome('');
    setQuantity('');
    setCustomCategory('');
  };

  const handleSave = () => {
    if (!name.trim() || !currentValuation.trim()) return;

    const val = parseFloat(currentValuation.replace(/,/g, '')) || 0;
    const inc = parseFloat(monthlyIncome.replace(/,/g, '')) || 0;
    const qty = quantity ? parseFloat(quantity) : undefined;
    const appRate = parseFloat(appreciationRate) || 8;
    const finalCategory = customCategory.trim() || category;
    const ratePerUom = qty && qty > 0 ? Math.round(val / qty) : undefined;

    const newAsset: AssetItem = {
      id: `AST-${Math.floor(100 + Math.random() * 900)}`,
      name: name.trim(),
      category: finalCategory,
      purchasePrice: val,
      currentValuation: val,
      quantity: qty,
      uom: qty ? uom : undefined,
      currentRatePerUoM: ratePerUom,
      monthlyIncome: inc,
      appreciationRateAnnualPct: appRate,
      isIdle: inc === 0,
      acquiredDate: new Date().toISOString().split('T')[0],
    };

    onSave(newAsset);
    resetForm();
    onClose();
  };

  const rowStyle = isMobile ? styles.oneCol : styles.row;
  const colStyle = isMobile ? styles.colMobile : styles.col;

  return (
    <Modal visible={visible} transparent animationType={isMobile ? 'slide' : 'fade'} onRequestClose={onClose}>
      <View style={[styles.overlay, isMobile && styles.overlayMobile]}>
        <View style={[styles.modalContent, isMobile && styles.modalContentMobile]}>
          {isMobile && <View style={styles.sheetHandle} />}
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Add Physical / Tangible Asset</Text>
              <Text style={styles.subtitle}>Record land, flat, gold, vehicle or commercial property</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={true}
            keyboardShouldPersistTaps="handled"
          >
            {/* Asset Name */}
            <Text style={styles.label}>ASSET NAME & DESCRIPTION *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Purbachal 5-Katha Land Plot"
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={setName}
            />

            {/* Category Selector */}
            <Text style={styles.label}>ASSET CATEGORY</Text>
            <View style={styles.chipsWrap}>
              {DEFAULT_CATEGORIES.map((cat) => {
                const active = category === cat && !customCategory;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => {
                      setCategory(cat);
                      setCustomCategory('');
                    }}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Custom Category Input */}
            <TextInput
              style={[styles.input, { marginTop: 8 }]}
              placeholder="Or type custom category (e.g. Commercial Shop)"
              placeholderTextColor="#94A3B8"
              value={customCategory}
              onChangeText={setCustomCategory}
            />

            {/* Current Valuation & Monthly Income Row */}
            <View style={rowStyle}>
              <View style={colStyle}>
                <Text style={styles.label}>CURRENT VALUATION (৳) *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 17500000"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={currentValuation}
                  onChangeText={setCurrentValuation}
                />
              </View>
              <View style={colStyle}>
                <Text style={styles.label}>MONTHLY RENTAL / INCOME (৳)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0 if Idle Asset"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={monthlyIncome}
                  onChangeText={setMonthlyIncome}
                />
              </View>
            </View>

            {/* UoM & Quantity */}
            <Text style={styles.label}>QUANTITY & UNIT OF MEASURE (OPTIONAL)</Text>
            <View style={rowStyle}>
              <View style={colStyle}>
                <TextInput
                  style={styles.input}
                  placeholder="Quantity (e.g. 5)"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={quantity}
                  onChangeText={setQuantity}
                />
              </View>
              <View style={colStyle}>
                <View style={styles.chipsWrap}>
                  {DEFAULT_UOMS.map((u) => (
                    <TouchableOpacity
                      key={u}
                      onPress={() => setUom(u)}
                      style={[styles.chip, uom === u && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, uom === u && styles.chipTextActive]}>
                        {u}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Expected Appreciation Rate % */}
            <Text style={styles.label}>PROJECTED ANNUAL APPRECIATION (% YoY)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 12.0"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
              value={appreciationRate}
              onChangeText={setAppreciationRate}
            />

            <View style={styles.hintBox}>
              <Ionicons name="information-circle-outline" size={18} color="#0F172A" />
              <Text style={styles.hintText}>
                If monthly income is ৳0, this asset is tracked as an{' '}
                <Text style={{ color: '#D97706', fontWeight: '800' }}>Idle Capital Asset</Text>{' '}
                so AI can recommend cash-flow monetization options.
              </Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.submitBtn} onPress={handleSave} activeOpacity={0.85}>
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              <Text style={styles.submitBtnText}>Save Asset</Text>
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
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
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
  modalContent: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  modalContentMobile: {
    maxWidth: '100%',
    maxHeight: '93%',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
  closeBtn: {
    padding: 8,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
  },
  formScroll: {
    flex: 1,
    width: '100%',
    minWidth: 0,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 12,
    marginBottom: 6,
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
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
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
    fontSize: 13.5,
    color: '#334155',
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    minWidth: 0,
  },
  oneCol: {
    flexDirection: 'column',
    gap: 10,
    width: '100%',
    minWidth: 0,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  colMobile: {
    width: '100%',
    minWidth: 0,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: Radius.md,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  hintText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: Radius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#334155',
  },
  submitBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingVertical: 12,
    minHeight: 48,
    borderRadius: Radius.md,
  },
  submitBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
