import admin from 'firebase-admin';
import crypto from 'node:crypto';
import { config } from '../config.js';

let firebaseInitialized = false;

export function initFirebaseAdmin(): boolean {
  if (firebaseInitialized) return true;

  const { projectId, clientEmail, privateKey } = config.firebase;
  if (!projectId) {
    return false;
  }

  try {
    if (admin.apps.length === 0) {
      if (clientEmail && privateKey) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId,
            clientEmail,
            privateKey
          })
        });
      } else {
        // Public JWT signature verification only requires Firebase projectId
        admin.initializeApp({ projectId });
      }
    }
    firebaseInitialized = true;
    return true;
  } catch (err) {
    console.error('[Auth] Failed to initialize Firebase Admin:', err);
    return false;
  }
}

export interface VerifiedIdentity {
  firebaseUid: string;
  suggestedDisplayName: string;
  isGuest: boolean;
}

/**
 * Verifies a Firebase ID token or Google Identity Services JWT on the server.
 * Note: Email is NEVER returned or exposed to other players.
 */
export async function verifyGoogleOrFirebaseToken(idToken: string): Promise<VerifiedIdentity> {
  const hasFirebase = initFirebaseAdmin();

  if (hasFirebase) {
    try {
      const decoded = await admin.auth().verifyIdToken(idToken);
      const rawName = (decoded.name || 'ApexRacer').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
      const safeName = rawName.slice(0, 18) || `Driver-${decoded.uid.slice(0, 5)}`;
      return {
        firebaseUid: decoded.uid,
        suggestedDisplayName: safeName,
        isGuest: false
      };
    } catch (fbErr) {
      if (!config.googleOAuthClientId) {
        throw fbErr;
      }
    }
  }

  // Fallback: Verify Google Identity Services (GIS) ID token via Google's tokeninfo endpoint
  if (config.googleOAuthClientId) {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!res.ok) {
      throw new Error('Invalid Google Sign-In credential.');
    }
    const payload = (await res.json()) as {
      sub?: string;
      aud?: string;
      name?: string;
      email_verified?: string;
    };
    if (
      !payload.sub ||
      payload.aud !== config.googleOAuthClientId ||
      payload.email_verified !== 'true'
    ) {
      throw new Error('Google token verification failed.');
    }
    const rawName = (payload.name || 'ApexRacer').replace(/[^a-zA-Z0-9 _-]/g, '').trim();
    return {
      firebaseUid: `google_${payload.sub}`,
      suggestedDisplayName: rawName.slice(0, 18) || `Driver-${payload.sub.slice(0, 5)}`,
      isGuest: false
    };
  }

  throw new Error(
    'Google Sign-In is not configured on the server yet. Set FIREBASE_* or GOOGLE_CLIENT_ID in .env.'
  );
}

export function createGuestIdentity(guestName?: string, existingGuestUid?: string): VerifiedIdentity {
  if (!config.allowDevGuestAuth) {
    throw new Error('Guest access is disabled. Please sign in with credentials or Google.');
  }
  const cleanGuestName = (guestName || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .trim()
    .slice(0, 18);

  const suffix = existingGuestUid || crypto.randomBytes(12).toString('hex');
  return {
    firebaseUid: `guest_${suffix}`,
    suggestedDisplayName: cleanGuestName || `Racer-${suffix.slice(0, 4).toUpperCase()}`,
    isGuest: true
  };
}
