import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuditUndoService, AuditUndoEntry } from '../../services/auditUndoService';
import { showToast } from './GlobalDialogHost';
import { Radius } from '../../theme';

/**
 * Floating 1-Tap Undo Banner:
 * Automatically appears for 8 seconds whenever a financial change is made
 * (add/delete expense, income, transfer, asset, loan) so users can revert mistakes in 1 tap.
 */
export const UndoToastBar: React.FC = () => {
  const [latestEntry, setLatestEntry] = useState<AuditUndoEntry | null>(null);
  const lastSeenIdRef = useRef<string | null>(null);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    // Initialize lastSeenId so stale history doesn't pop up on page load
    const initial = AuditUndoService.getHistory()[0];
    if (initial) lastSeenIdRef.current = initial.id;

    const unsub = AuditUndoService.subscribe(() => {
      const top = AuditUndoService.getHistory().find((e) => !e.restored);
      if (top && top.id !== lastSeenIdRef.current) {
        lastSeenIdRef.current = top.id;
        setLatestEntry(top);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setLatestEntry(null);
        }, 8500);
      } else if (!top) {
        setLatestEntry(null);
      }
    });

    return () => {
      unsub();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!latestEntry) return null;

  const handleUndo = () => {
    const res = AuditUndoService.undoEntry(latestEntry.id);
    setLatestEntry(null);
    if (res.success) {
      showToast(res.message, 'info');
    } else {
      showToast(res.message, 'error');
    }
  };

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.bar}>
        <Ionicons name="time-outline" size={18} color="#38BDF8" />
        <Text style={styles.text} numberOfLines={2}>
          {latestEntry.summary}
        </Text>
        <TouchableOpacity style={styles.undoBtn} onPress={handleUndo} activeOpacity={0.85}>
          <Ionicons name="arrow-undo" size={14} color="#0F172A" />
          <Text style={styles.undoBtnText}>Undo</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setLatestEntry(null)} style={styles.closeBtn}>
          <Ionicons name="close" size={16} color="#94A3B8" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 78,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 90,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: Radius.lg,
    paddingVertical: 11,
    paddingHorizontal: 14,
    maxWidth: 520,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  text: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  undoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#38BDF8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  undoBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
});
