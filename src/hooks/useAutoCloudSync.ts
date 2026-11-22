import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import { FirebaseSyncService } from '../services/firebaseSync';

export interface CloudSyncState {
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncStatus: 'synced' | 'syncing' | 'idle' | 'error';
  errorMessage?: string;
  syncNow: () => Promise<boolean>;
}

export function useAutoCloudSync(
  userId?: string | null,
  onDataHydrated?: () => void
): CloudSyncState {
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('mh_last_cloud_sync_time');
        return saved ? new Date(saved) : null;
      }
    } catch (e) {}
    return null;
  });
  const [syncStatus, setSyncStatus] = useState<'synced' | 'syncing' | 'idle' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const isSyncingRef = useRef(false);

  const performSync = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    if (isSyncingRef.current) return false;
    isSyncingRef.current = true;
    setIsSyncing(true);
    setSyncStatus('syncing');
    setErrorMessage(undefined);

    try {
      const res = await FirebaseSyncService.restoreAllFromFirebase(userId);
      const now = new Date();
      setLastSyncedAt(now);
      setSyncStatus('synced');

      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('mh_last_cloud_sync_time', now.toISOString());
        }
      } catch (e) {}

      if (onDataHydrated) {
        onDataHydrated();
      }

      return res.success;
    } catch (err: any) {
      setSyncStatus('error');
      setErrorMessage(err?.message || 'Sync failed');
      return false;
    } finally {
      setIsSyncing(false);
      isSyncingRef.current = false;
    }
  }, [userId, onDataHydrated]);

  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => {
      performSync();
    }, 1200);
    return () => clearTimeout(timer);
  }, [userId, performSync]);

  const lastFocusSyncRef = useRef<number>(0);

  useEffect(() => {
    if (!userId) return;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleWindowFocus = () => {
        const now = Date.now();
        if (now - lastFocusSyncRef.current > 60000) {
          lastFocusSyncRef.current = now;
          performSync();
        }
      };
      window.addEventListener('focus', handleWindowFocus);
      return () => {
        window.removeEventListener('focus', handleWindowFocus);
      };
    }

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        const now = Date.now();
        if (now - lastFocusSyncRef.current > 60000) {
          lastFocusSyncRef.current = now;
          performSync();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [userId, performSync]);

  return {
    isSyncing,
    lastSyncedAt,
    syncStatus,
    errorMessage,
    syncNow: performSync,
  };
}
