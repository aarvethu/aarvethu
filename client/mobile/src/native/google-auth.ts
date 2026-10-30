import {Platform} from 'react-native';
import NativeGoogleAuth from './specs/NativeGoogleAuth';
import {isMockTransport, nativeModule} from './capability';
import {mobileConfig} from '@mobile/lib/config';

export type GoogleAuthResult = {idToken: string; email: string};

/**
 * True when the Google sign-in surface can run in this build. The mock sandbox
 * always works (deterministic token); a real build needs the compile-time
 * capability plus at least one native Google client id.
 */
export function googleAuthConfigured(): boolean {
  if (!mobileConfig.capabilities.googleAuth) return false;
  if (isMockTransport()) return true;
  const platformClientId = Platform.OS === 'ios'
    ? mobileConfig.googleAuth.iosClientId
    : mobileConfig.googleAuth.androidClientId;
  return (
    mobileConfig.googleAuth.enabled &&
    !!mobileConfig.googleAuth.serverClientId &&
    !!platformClientId
  );
}

/**
 * Native Google sign-in facade. Returns the Google ID token + email, or null
 * when the googleAuth capability is off or the native module isn't linked —
 * the screen then shows a "being set up" notice instead of crashing.
 *
 * Under the mock sandbox transport a deterministic result is returned so the
 * dev loop exercises the full /auth/google/mint flow without GCP credentials.
 */
export const googleAuth = {
  async signInWithGoogle(): Promise<GoogleAuthResult | null> {
    if (!googleAuthConfigured()) return null;
    if (isMockTransport()) {
      // Deterministic mock ID token so the dev sandbox loops end-to-end.
      return {
        idToken: 'mock-google-id-token',
        email: 'student@aarvethu.local',
      };
    }
    const native = nativeModule('GoogleAuth', 'googleAuth', NativeGoogleAuth);
    if (!native) return null;
    try {
      // serverClientId is the ID-token audience (web client); iosClientId is
      // the native iOS OAuth client (ignored on Android).
      const payload = await native.signInWithGoogle(
        mobileConfig.googleAuth.serverClientId,
        mobileConfig.googleAuth.iosClientId,
      );
      return JSON.parse(payload) as GoogleAuthResult;
    } catch (e) {
      // Capability-off / module-unlinked still degrades to the "being set up"
      // notice (the null path above). A real native rejection, however, is
      // surfaced so the failure is actionable (SHA-1 not registered, no Google
      // account, play-services missing, etc.) instead of a silent null.
      console.warn('[google-auth] native sign-in failed', e);
      throw e instanceof Error ? e : new Error('Google sign-in failed');
    }
  },
};
