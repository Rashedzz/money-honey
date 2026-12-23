import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Modal,
  ViewStyle,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '../../theme';

/**
 * Formats a numeric value using Bangladeshi / South Asian comma grouping (e.g. 12,50,000)
 */
export function formatBdtNumber(value: number | string): string {
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-') return cleaned;
  const parts = cleaned.split('.');
  const isNeg = parts[0].startsWith('-');
  const intPart = parts[0].replace('-', '');
  if (!intPart) return isNeg ? '-' : '';
  const num = Number(intPart);
  if (isNaN(num)) return cleaned;
  const formattedInt = num.toLocaleString('en-IN');
  const decPart = parts.length > 1 ? `.${parts[1].slice(0, 2)}` : '';
  return `${isNeg ? '-' : ''}${formattedInt}${decPart}`;
}

/**
 * Converts a BDT amount into instant plain-English magnitude (e.g. "12.50 Lakh", "1.45 Crore")
 */
export function formatBdtWords(amount: number): string {
  const abs = Math.abs(amount || 0);
  if (abs === 0) return '';
  if (abs >= 10000000) return `${(abs / 10000000).toFixed(2)} Crore BDT`;
  if (abs >= 100000) return `${(abs / 100000).toFixed(2)} Lakh BDT`;
  if (abs >= 1000) return `${(abs / 1000).toFixed(1)} Thousand BDT`;
  return `${Math.round(abs)} Taka`;
}

/**
 * Disciplined Executive Card primitive
 */
export const DSCard: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
  padding?: number;
}> = ({ children, style, padding = 18 }) => (
  <View style={[styles.card, { padding }, style]}>{children}</View>
);

/**
 * Disciplined Executive Button primitive
 */
export const DSButton: React.FC<{
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}> = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  fullWidth = false,
  style,
}) => {
  const bg =
    variant === 'primary'
      ? '#0F172A'
      : variant === 'success'
      ? '#16A34A'
      : variant === 'danger'
      ? '#DC2626'
      : variant === 'secondary'
      ? '#F1F5F9'
      : 'transparent';
  const textColor =
    variant === 'secondary' || variant === 'ghost' ? '#0F172A' : '#FFFFFF';
  const borderColor =
    variant === 'secondary' ? '#CBD5E1' : variant === 'ghost' ? '#E2E8F0' : bg;

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        { backgroundColor: bg, borderColor },
        fullWidth && { width: '100%' },
        disabled && { opacity: 0.5 },
        style,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
    >
      {icon && <Ionicons name={icon} size={17} color={textColor} />}
      <Text style={[styles.btnText, { color: textColor }]}>{label}</Text>
    </TouchableOpacity>
  );
};

/**
 * Disciplined Stat Tile with Tabular Numerals
 */
export const DSStat: React.FC<{
  label: string;
  value: string;
  sub?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
}> = ({ label, value, sub, tone = 'neutral' }) => {
  const valColor =
    tone === 'positive'
      ? '#16A34A'
      : tone === 'negative'
      ? '#DC2626'
      : tone === 'warning'
      ? '#D97706'
      : '#0F172A';
  return (
    <View style={styles.statBox}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statVal, { color: valColor }]} numberOfLines={1}>
        {value}
      </Text>
      {!!sub && <Text style={styles.statSub}>{sub}</Text>}
    </View>
  );
};

/**
 * Interactive Visual Calendar Date Picker (Replaces manual YYYY-MM-DD text typing!)
 */
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const DSDatePicker: React.FC<{
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  showQuickPresets?: boolean;
}> = ({ label, value, onChange, showQuickPresets = true }) => {
  const [open, setOpen] = useState(false);

  const parsedDate = useMemo(() => {
    const parts = (value || '').split('-').map((x) => parseInt(x, 10));
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  }, [value]);

  const [viewYear, setViewYear] = useState(parsedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsedDate.getMonth());

  const openModal = () => {
    setViewYear(parsedDate.getFullYear());
    setViewMonth(parsedDate.getMonth());
    setOpen(true);
  };

  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const todayIso = toIso(new Date());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yestIso = toIso(yestDate);
  const firstIso = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;

  const displayLabel = useMemo(() => {
    if (!value) return 'Select date';
    const d = parsedDate;
    return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
  }, [value, parsedDate]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <View style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}
      <TouchableOpacity style={styles.dateTrigger} onPress={openModal} activeOpacity={0.8}>
        <Ionicons name="calendar-outline" size={18} color="#0F172A" />
        <Text style={styles.dateTriggerText}>{displayLabel}</Text>
        <Text style={styles.dateIsoTag}>{value || 'YYYY-MM-DD'}</Text>
        <Ionicons name="chevron-down" size={16} color="#64748B" />
      </TouchableOpacity>

      {showQuickPresets && (
        <View style={styles.quickRow}>
          {[
            { label: 'Today', iso: todayIso },
            { label: 'Yesterday', iso: yestIso },
            { label: '1st of Month', iso: firstIso },
          ].map((p) => {
            const active = value === p.iso;
            return (
              <TouchableOpacity
                key={p.label}
                style={[styles.miniChip, active && styles.miniChipActive]}
                onPress={() => onChange(p.iso)}
              >
                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.calOverlay}>
          <View style={styles.calModal}>
            <View style={styles.calHeader}>
              <TouchableOpacity style={styles.calNavBtn} onPress={() => stepMonth(-12)}>
                <Ionicons name="play-back" size={14} color="#0F172A" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.calNavBtn} onPress={() => stepMonth(-1)}>
                <Ionicons name="chevron-back" size={18} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.calMonthTitle}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>
              <TouchableOpacity style={styles.calNavBtn} onPress={() => stepMonth(1)}>
                <Ionicons name="chevron-forward" size={18} color="#0F172A" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.calNavBtn} onPress={() => stepMonth(12)}>
                <Ionicons name="play-forward" size={14} color="#0F172A" />
              </TouchableOpacity>
            </View>

            <View style={styles.calWeekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={styles.calWeekCell}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <View key={`e-${idx}`} style={styles.calDayCell} />;
                }
                const cellIso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const isSelected = cellIso === value;
                const isToday = cellIso === todayIso;
                return (
                  <TouchableOpacity
                    key={cellIso}
                    style={[
                      styles.calDayCell,
                      isToday && !isSelected && styles.calDayToday,
                      isSelected && styles.calDaySelected,
                    ]}
                    onPress={() => {
                      onChange(cellIso);
                      setOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.calDayText,
                        isToday && !isSelected && { color: '#2563EB', fontWeight: '900' },
                        isSelected && { color: '#FFFFFF', fontWeight: '900' },
                      ]}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.calFooter}>
              <TouchableOpacity
                style={styles.calTodayBtn}
                onPress={() => {
                  onChange(todayIso);
                  setOpen(false);
                }}
              >
                <Text style={styles.calTodayBtnText}>Jump to Today</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.calCloseBtn} onPress={() => setOpen(false)}>
                <Text style={styles.calCloseBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

/**
 * Bangladeshi Amount Input with live ৳12,50,000 formatting, Lakh/Crore words preview,
 * quick preset chips, and built-in inline calculator (+ − × ÷ =).
 */
export const DSAmountInput: React.FC<{
  label?: string;
  value: string; // raw numeric string
  onChangeValue: (rawNumeric: string) => void;
  placeholder?: string;
  presets?: Array<{ label: string; value: string }>;
}> = ({ label, value, onChangeValue, placeholder = '0', presets }) => {
  const [showCalc, setShowCalc] = useState(false);
  const [calcExpr, setCalcExpr] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const numericVal = parseFloat((value || '').replace(/,/g, '')) || 0;
  const formattedDisplay = value ? formatBdtNumber(value) : '';
  const words = formatBdtWords(numericVal);

  const handleTextChange = (txt: string) => {
    const clean = txt.replace(/[^0-9.]/g, '');
    // Prevent multiple decimals
    const parts = clean.split('.');
    const normalized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : clean;
    onChangeValue(normalized);
  };

  const evaluateSimpleExpression = (expr: string): number | null => {
    try {
      const safe = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/[^0-9+\-*/.() ]/g, '');
      if (!safe.trim()) return null;
      // Safe deterministic shunting-yard evaluation (no eval)
      const tokens = safe.match(/(\d+\.?\d*|[+\-*/])/g);
      if (!tokens || tokens.length === 0) return null;
      const values: number[] = [];
      const ops: string[] = [];
      const prec: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2 };
      const applyOp = () => {
        const b = values.pop();
        const a = values.pop();
        const op = ops.pop();
        if (a === undefined || b === undefined || !op) return;
        if (op === '+') values.push(a + b);
        else if (op === '-') values.push(a - b);
        else if (op === '*') values.push(a * b);
        else if (op === '/') values.push(b !== 0 ? a / b : 0);
      };
      for (const tok of tokens) {
        if (/^\d/.test(tok)) {
          values.push(parseFloat(tok));
        } else {
          while (ops.length > 0 && prec[ops[ops.length - 1]] >= prec[tok]) {
            applyOp();
          }
          ops.push(tok);
        }
      }
      while (ops.length > 0) applyOp();
      const res = values[0];
      return typeof res === 'number' && isFinite(res) ? Math.max(0, Math.round(res * 100) / 100) : null;
    } catch (e) {
      return null;
    }
  };

  const handleCalcKey = (key: string) => {
    if (key === 'C') {
      setCalcExpr('');
      onChangeValue('');
      return;
    }
    if (key === '⌫') {
      setCalcExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '=') {
      const result = evaluateSimpleExpression(calcExpr);
      if (result !== null) {
        onChangeValue(String(result));
        setCalcExpr(String(result));
      }
      return;
    }
    setCalcExpr((prev) => `${prev}${key}`);
  };

  return (
    <View style={{ width: '100%', minWidth: 0, maxWidth: '100%', marginBottom: 4 }}>
      {!!label && <Text style={styles.fieldLabel}>{label}</Text>}

      <View
        style={[
          styles.amountInputWrap,
          isFocused && { borderColor: '#0F172A', borderWidth: 2 },
        ]}
      >
        <Text style={styles.takaPrefix}>৳</Text>
        <TextInput
          style={[
            styles.amountInput,
            Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : null,
          ]}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          keyboardType="numeric"
          value={formattedDisplay}
          onChangeText={handleTextChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        <TouchableOpacity
          style={[styles.calcToggleBtn, showCalc && styles.calcToggleBtnActive]}
          onPress={() => {
            if (!showCalc) setCalcExpr(value || '');
            setShowCalc(!showCalc);
          }}
          activeOpacity={0.8}
        >
          <Ionicons
            name="calculator-outline"
            size={18}
            color={showCalc ? '#FFFFFF' : '#0F172A'}
          />
        </TouchableOpacity>
      </View>

      {!!words && (
        <View style={styles.wordsRow}>
          <Text style={styles.wordsText}>≈ {words}</Text>
        </View>
      )}

      {showCalc && (
        <View style={styles.calcPad}>
          <View style={styles.calcDisplayRow}>
            <Text style={styles.calcExprText} numberOfLines={1}>
              {calcExpr || '0'}
            </Text>
            <TouchableOpacity
              style={styles.calcApplyBtn}
              onPress={() => {
                const res = evaluateSimpleExpression(calcExpr);
                if (res !== null) onChangeValue(String(res));
                setShowCalc(false);
              }}
            >
              <Text style={styles.calcApplyText}>Use Result</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.calcGrid}>
            {['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', 'C', '0', '⌫', '+', '='].map(
              (k) => {
                const isOp = ['÷', '×', '−', '+', '='].includes(k);
                return (
                  <TouchableOpacity
                    key={k}
                    style={[
                      styles.calcKey,
                      isOp && styles.calcKeyOp,
                      k === '=' && styles.calcKeyEq,
                    ]}
                    onPress={() => handleCalcKey(k)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.calcKeyText,
                        (isOp || k === '=') && { color: '#FFFFFF' },
                      ]}
                    >
                      {k}
                    </Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>
        </View>
      )}

      {presets && presets.length > 0 && (
        <View style={styles.quickRow}>
          {presets.map((p) => {
            const active = value.replace(/,/g, '') === p.value;
            return (
              <TouchableOpacity
                key={p.value}
                style={[styles.miniChip, active && styles.miniChipActive]}
                onPress={() => onChangeValue(p.value)}
              >
                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  statBox: {
    flex: 1,
    minWidth: 135,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  statVal: {
    fontSize: 20,
    fontWeight: '900',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  statSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 12,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  dateTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    minHeight: 48,
    width: '100%',
    minWidth: 0,
    maxWidth: '100%',
  },
  dateTriggerText: {
    flex: 1,
    minWidth: 0,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  dateIsoTag: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 7,
  },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  miniChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  miniChipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  miniChipTextActive: {
    color: '#FFFFFF',
  },
  calOverlay: {
    flex: 1,
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  calModal: {
    width: '100%',
    maxWidth: 360,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.xl,
    padding: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  calWeekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  calWeekCell: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayCell: {
    width: '14.28%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  calDayToday: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  calDaySelected: {
    backgroundColor: '#0F172A',
  },
  calDayText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  calFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  calTodayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
  },
  calTodayBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  calCloseBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: Radius.md,
    backgroundColor: '#0F172A',
  },
  calCloseBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  amountInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: Radius.md,
    paddingLeft: 12,
    paddingRight: 6,
    minHeight: 50,
    width: '100%',
    minWidth: 0,
    maxWidth: '100%',
  },
  takaPrefix: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    width: '100%',
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    paddingVertical: 10,
    fontVariant: ['tabular-nums'],
  },
  calcToggleBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcToggleBtnActive: {
    backgroundColor: '#0F172A',
  },
  wordsRow: {
    marginTop: 5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  wordsText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#16A34A',
  },
  calcPad: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  calcDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  calcExprText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    fontVariant: ['tabular-nums'],
  },
  calcApplyBtn: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  calcApplyText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  calcGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  calcKey: {
    width: '23%',
    height: 40,
    borderRadius: Radius.sm,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calcKeyOp: {
    backgroundColor: '#334155',
    borderColor: '#334155',
  },
  calcKeyEq: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  calcKeyText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
});
