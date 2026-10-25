'use client';

// Firebase Phone Auth for the student mobile-verification gate. The browser
// sends/confirms the SMS through the Firebase JS SDK; the Go API only receives
// the resulting ID token. Email OTP and Google login are untouched.
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
} from 'firebase/auth';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const RECAPTCHA_CONTAINER_ID = 'aarvethu-firebase-recaptcha';

export class FirebasePhoneError extends Error {
  body: { error: string };

  constructor(message: string) {
    super(message);
    this.name = 'FirebasePhoneError';
    this.body = { error: message };
  }
}

export interface FirebasePhoneSession {
  auth: Auth;
  confirmation: ConfirmationResult;
  verifier: RecaptchaVerifier;
}

export function firebaseConfigured(): boolean {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

function firebaseApp(): FirebaseApp | null {
  if (!firebaseConfigured()) return null;
  return getApps()[0] || initializeApp(config);
}

function recaptchaContainer(): string {
  if (typeof document === 'undefined') return RECAPTCHA_CONTAINER_ID;
  if (!document.getElementById(RECAPTCHA_CONTAINER_ID)) {
    const el = document.createElement('div');
    el.id = RECAPTCHA_CONTAINER_ID;
    el.style.position = 'fixed';
    el.style.bottom = '0';
    el.style.left = '-9999px';
    document.body.appendChild(el);
  }
  return RECAPTCHA_CONTAINER_ID;
}

function toE164(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  return `+91${digits}`;
}

export function firebasePhoneMessage(error: unknown, fallback: string): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-phone-number':
      return 'Enter a valid mobile number.';
    case 'auth/invalid-verification-code':
      return 'That code is incorrect. Try again.';
    case 'auth/code-expired':
      return 'That code has expired. Request a new one.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait and try again.';
    case 'auth/captcha-check-failed':
      return 'The verification challenge failed. Please try again.';
    case 'auth/unauthorized-domain':
      return 'Mobile verification is not available on this domain.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return (error as { message?: string })?.message || fallback;
  }
}

export async function requestFirebasePhoneCode(mobile: string): Promise<FirebasePhoneSession> {
  const app = firebaseApp();
  if (!app) {
    throw new FirebasePhoneError('Mobile verification is not configured yet.');
  }
  const auth = getAuth(app);
  const verifier = new RecaptchaVerifier(auth, recaptchaContainer(), { size: 'invisible' });
  try {
    const confirmation = await signInWithPhoneNumber(auth, toE164(mobile), verifier);
    return { auth, confirmation, verifier };
  } catch (error) {
    verifier.clear();
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Could not send the code.'));
  }
}

export async function confirmFirebasePhoneCode(session: FirebasePhoneSession, otp: string): Promise<string> {
  try {
    const credential = await session.confirmation.confirm(otp);
    const idToken = await credential.user.getIdToken();
    await signOut(session.auth).catch(() => undefined);
    session.verifier.clear();
    return idToken;
  } catch (error) {
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Verification failed.'));
  }
}

export function clearFirebasePhoneSession(session: FirebasePhoneSession | null): void {
  try {
    session?.verifier.clear();
  } catch {
    // Verifier may already be cleared.
  }
}
