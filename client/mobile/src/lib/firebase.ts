import { getApp, getApps, initializeApp } from '@react-native-firebase/app';
import {
  getAuth,
  signInWithPhoneNumber,
  signOut,
  type FirebaseAuthTypes,
} from '@react-native-firebase/auth';
import { mobileConfig } from './config';

export class FirebasePhoneError extends Error {
  body: { error: string };

  constructor(message: string) {
    super(message);
    this.name = 'FirebasePhoneError';
    this.body = { error: message };
  }
}

export interface MobilePhoneSession {
  auth: FirebaseAuthTypes.Module;
  confirmation: FirebaseAuthTypes.ConfirmationResult;
}

export function firebaseConfigured(): boolean {
  const cfg = mobileConfig.firebase;
  return Boolean(
    cfg?.apiKey &&
      cfg?.projectId &&
      cfg?.appId &&
      cfg?.storageBucket &&
      cfg?.messagingSenderId &&
      cfg?.databaseURL,
  );
}

async function firebaseAuth(): Promise<FirebaseAuthTypes.Module | null> {
  const cfg = mobileConfig.firebase;
  if (!firebaseConfigured()) return null;
  const app = getApps().length
    ? getApp()
    : await initializeApp({
        apiKey: cfg.apiKey,
        appId: cfg.appId,
        projectId: cfg.projectId,
        storageBucket: cfg.storageBucket,
        messagingSenderId: cfg.messagingSenderId,
        databaseURL: cfg.databaseURL,
      });
  return getAuth(app);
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
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return (error as { message?: string })?.message || fallback;
  }
}

export async function requestFirebasePhoneCode(mobile: string): Promise<MobilePhoneSession> {
  let auth: FirebaseAuthTypes.Module | null = null;
  try {
    auth = await firebaseAuth();
  } catch (error) {
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Mobile verification is not configured yet.'));
  }
  if (!auth) {
    throw new FirebasePhoneError('Mobile verification is not configured yet.');
  }
  try {
    const confirmation = await signInWithPhoneNumber(auth, `+91${mobile}`);
    return { auth, confirmation };
  } catch (error) {
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Could not send the code.'));
  }
}

export async function confirmFirebasePhoneCode(session: MobilePhoneSession, otp: string): Promise<string> {
  try {
    const credential = await session.confirmation.confirm(otp);
    if (!credential?.user) {
      throw new FirebasePhoneError('Verification failed.');
    }
    const idToken = await credential.user.getIdToken();
    await signOut(session.auth).catch(() => undefined);
    return idToken;
  } catch (error) {
    if (error instanceof FirebasePhoneError) throw error;
    throw new FirebasePhoneError(firebasePhoneMessage(error, 'Verification failed.'));
  }
}
