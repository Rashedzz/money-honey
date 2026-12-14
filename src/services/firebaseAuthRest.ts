/**
 * firebaseAuthRest.ts
 * Real Firebase Identity Toolkit v1 REST Authentication for Money-Honey.
 * Authenticates users with Firebase Auth to obtain short-lived JWT ID Tokens
 * attached as `Authorization: Bearer <idToken>` on Firestore REST requests.
 */

import { FIREBASE_CONFIG } from './firebaseRest';

const IDENTITY_BASE = 'https://identitytoolkit.googleapis.com/v1';
const SECURE_TOKEN_BASE = 'https://securetoken.googleapis.com/v1';
const TOKEN_STORAGE_KEY = 'mh_firebase_auth_token_session';

export interface FirebaseAuthTokenSession {
  idToken: string;
  refreshToken: string;
  localId: string;
  email: string;
  userId: string;
  expiresAt: number;
  providerStatus: 'ACTIVE' | 'NOT_ENABLED_IN_CONSOLE' | 'OFFLINE';
}

export function buildVaultAuthEmail(userId: string): string {
  const clean = userId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  return `${clean}@vault.moneyhoney.app`;
}

export function getStoredFirebaseTokenSession(): FirebaseAuthTokenSession | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as FirebaseAuthTokenSession;
      }
    }
  } catch (e) {}
  return null;
}

function saveFirebaseTokenSession(session: FirebaseAuthTokenSession | null): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (!session) {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      } else {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(session));
      }
    }
  } catch (e) {}
}

export function clearFirebaseAuthSession(): void {
  saveFirebaseTokenSession(null);
}

/**
 * Signs into Firebase Auth (or auto-provisions the Firebase Auth user on first login).
 * Works cleanly alongside both locked-down Firestore Security Rules and transition states.
 */
export async function authenticateWithFirebaseIdentity(
  userId: string,
  password: string
): Promise<{
  authenticated: boolean;
  idToken?: string;
  uid?: string;
  status: 'ACTIVE' | 'NOT_ENABLED_IN_CONSOLE' | 'INVALID_CREDENTIAL' | 'OFFLINE';
}> {
  const email = buildVaultAuthEmail(userId);
  // Firebase Auth enforces >= 6 char passwords; pad deterministic vault suffix only for Firebase Auth transport
  const firebasePw = password.length >= 6 ? password : `${password}#MH_v3`;

  try {
    const signInRes = await fetch(
      `${IDENTITY_BASE}/accounts:signInWithPassword?key=${FIREBASE_CONFIG.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: firebasePw, returnSecureToken: true }),
      }
    );

    const signInJson = await signInRes.json();
    if (signInRes.ok && signInJson.idToken) {
      const expiresInMs = (parseInt(signInJson.expiresIn, 10) || 3600) * 1000;
      const session: FirebaseAuthTokenSession = {
        idToken: signInJson.idToken,
        refreshToken: signInJson.refreshToken || '',
        localId: signInJson.localId || '',
        email,
        userId: userId.trim().toLowerCase(),
        expiresAt: Date.now() + expiresInMs - 60000,
        providerStatus: 'ACTIVE',
      };
      saveFirebaseTokenSession(session);
      return {
        authenticated: true,
        idToken: session.idToken,
        uid: session.localId,
        status: 'ACTIVE',
      };
    }

    const errMsg: string = signInJson?.error?.message || '';
    if (
      errMsg.includes('OPERATION_NOT_ALLOWED') ||
      errMsg.includes('CONFIGURATION_NOT_FOUND') ||
      errMsg.includes('ADMIN_ONLY_OPERATION')
    ) {
      return { authenticated: false, status: 'NOT_ENABLED_IN_CONSOLE' };
    }

    // Account doesn't exist in Firebase Auth yet — provision it cleanly
    if (
      errMsg.includes('EMAIL_NOT_FOUND') ||
      errMsg.includes('INVALID_LOGIN_CREDENTIALS') ||
      errMsg.includes('USER_NOT_FOUND')
    ) {
      const signUpRes = await fetch(
        `${IDENTITY_BASE}/accounts:signUp?key=${FIREBASE_CONFIG.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: firebasePw, returnSecureToken: true }),
        }
      );
      const signUpJson = await signUpRes.json();
      if (signUpRes.ok && signUpJson.idToken) {
        const expiresInMs = (parseInt(signUpJson.expiresIn, 10) || 3600) * 1000;
        const session: FirebaseAuthTokenSession = {
          idToken: signUpJson.idToken,
          refreshToken: signUpJson.refreshToken || '',
          localId: signUpJson.localId || '',
          email,
          userId: userId.trim().toLowerCase(),
          expiresAt: Date.now() + expiresInMs - 60000,
          providerStatus: 'ACTIVE',
        };
        saveFirebaseTokenSession(session);
        return {
          authenticated: true,
          idToken: session.idToken,
          uid: session.localId,
          status: 'ACTIVE',
        };
      }
      const upErr: string = signUpJson?.error?.message || '';
      if (upErr.includes('OPERATION_NOT_ALLOWED') || upErr.includes('CONFIGURATION_NOT_FOUND')) {
        return { authenticated: false, status: 'NOT_ENABLED_IN_CONSOLE' };
      }
      return { authenticated: false, status: 'INVALID_CREDENTIAL' };
    }

    return { authenticated: false, status: 'INVALID_CREDENTIAL' };
  } catch (e) {
    return { authenticated: false, status: 'OFFLINE' };
  }
}

/**
 * Returns a fresh Firebase Auth ID Token for the currently authenticated user, refreshing automatically when needed.
 */
export async function getValidFirebaseIdToken(expectedUserId?: string | null): Promise<string | null> {
  const session = getStoredFirebaseTokenSession();
  if (!session || !session.idToken) return null;
  if (expectedUserId && session.userId !== expectedUserId.trim().toLowerCase()) {
    return null;
  }

  if (Date.now() < session.expiresAt) {
    return session.idToken;
  }

  // Refresh expired ID token
  if (!session.refreshToken) return null;
  try {
    const res = await fetch(`${SECURE_TOKEN_BASE}/token?key=${FIREBASE_CONFIG.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`,
    });
    const json = await res.json();
    if (res.ok && json.id_token) {
      const updated: FirebaseAuthTokenSession = {
        ...session,
        idToken: json.id_token,
        refreshToken: json.refresh_token || session.refreshToken,
        expiresAt: Date.now() + (parseInt(json.expires_in, 10) || 3600) * 1000 - 60000,
      };
      saveFirebaseTokenSession(updated);
      return updated.idToken;
    }
  } catch (e) {}
  return null;
}

export function getFirebaseAuthStatusSummary(): {
  hasActiveToken: boolean;
  email?: string;
  uid?: string;
} {
  const s = getStoredFirebaseTokenSession();
  if (!s || !s.idToken) return { hasActiveToken: false };
  return {
    hasActiveToken: true,
    email: s.email,
    uid: s.localId,
  };
}
