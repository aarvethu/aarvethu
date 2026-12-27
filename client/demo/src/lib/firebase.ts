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

// Every request renders into its own hidden container. reCAPTCHA refuses to
// render a second widget into an element that already holds one — and the
// invisible verifier's clear() deliberately leaves that widget in the DOM — so
// reusing one container is what produced "reCAPTCHA has already been rendered
// in this element" on a resend / rapid second click.
let recaptchaSequence = 0;

// Sends are serialized: two overlapping requests would otherwise both tear
// down and rebuild the widget, and the loser's container could be removed
// while Firebase is still using it.
let recaptchaQueue: Promise<unknown> = Promise.resolve();

// The verifier most recently handed to a caller. A new request disposes it
// first so an abandoned/superseded attempt (double click, edited mobile) can
// never leave a rendered widget behind.
let activeSession: FirebasePhoneSession | null = null;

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
  containerId: string;
}

export function firebaseConfigured(): boolean {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

function firebaseApp(): FirebaseApp | null {
  if (!firebaseConfigured()) return null;
  return getApps()[0] || initializeApp(config);
}

function removeRecaptchaContainer(containerId: string): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(containerId);
  if (el?.parentNode) el.parentNode.removeChild(el);
}

function createRecaptchaContainer(): string {
  if (typeof document === 'undefined') return RECAPTCHA_CONTAINER_ID;
  const containerId = `${RECAPTCHA_CONTAINER_ID}-${++recaptchaSequence}`;
  const el = document.createElement('div');
  el.id = containerId;
  el.style.position = 'fixed';
  el.style.bottom = '0';
  el.style.left = '-9999px';
  document.body.appendChild(el);
  return containerId;
}

function disposeSession(session: FirebasePhoneSession | null): void {
  if (!session) return;
  if (activeSession === session) activeSession = null;
  try {
    session.verifier.clear();
  } catch {
    // Verifier may already be cleared/destroyed.
  }
  removeRecaptchaContainer(session.containerId);
}

function enqueueRecaptcha<T>(task: () => Promise<T>): Promise<T> {
  const run = recaptchaQueue.then(task, task);
  recaptchaQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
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
    default: {
      const message = (error as { message?: string })?.message || '';
      if (/reCAPTCHA has already been rendered/i.test(message)) {
        return 'The verification challenge got stuck. Reload the page and try again.';
      }
      return message || fallback;
    }
  }
}

export function requestFirebasePhoneCode(mobile: string): Promise<FirebasePhoneSession> {
  return enqueueRecaptcha(async () => {
    const app = firebaseApp();
    if (!app) {
      throw new FirebasePhoneError('Mobile verification is not configured yet.');
    }
    disposeSession(activeSession);
    const auth = getAuth(app);
    const containerId = createRecaptchaContainer();
    let verifier: RecaptchaVerifier | null = null;
    try {
      verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
      const confirmation = await signInWithPhoneNumber(auth, toE164(mobile), verifier);
      const session: FirebasePhoneSession = { auth, confirmation, verifier, containerId };
      activeSession = session;
      return session;
    } catch (error) {
      if (verifier) {
        try {
          verifier.clear();
        } catch {
          // Verifier never finished rendering.
        }
      }
      removeRecaptchaContainer(containerId);
      throw new FirebasePhoneError(firebasePhoneMessage(error, 'Could not send the code.'));
    }
  });
}

export async function confirmFirebasePhoneCode(session: FirebasePhoneSession, otp: string): Promise<string> {
  try {
    const credential = await session.confirmation.confirm(otp);
    const idToken = await credential.user.getIdToken();
    await signOut(session.auth).catch(() => undefined);
    return idToken;
  } catch (error) {
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Verification failed.'));
  } finally {
    // ConfirmationResult stays valid without the verifier, so tearing the
    // widget down here is safe even when the code was wrong and will be retried.
    disposeSession(session);
  }
}

export function clearFirebasePhoneSession(session: FirebasePhoneSession | null): void {
  disposeSession(session);
}
