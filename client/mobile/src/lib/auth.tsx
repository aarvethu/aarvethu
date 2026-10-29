import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {request} from './request';
import {mobileConfig} from './config';
import {secureStore} from '@mobile/native/secure-store';
import {queryClient} from './queryClient';
import {
  confirmFirebasePhoneCode,
  FirebasePhoneError,
  requestFirebasePhoneCode,
  type MobilePhoneSession,
} from './firebase';

export type AuthUser = {id: string; name: string; mobile: string; email: string; role: 'student'; suspended: boolean; created_at: string; needs_mobile_verification?: boolean};
type Grant = {user: AuthUser; access_token?: string; refresh_token?: string};
type AuthValue = {
  user: AuthUser | null;
  loading: boolean;
  // Public email+OTP login (the OTP lifecycle is owned by the web/Vercel
  // handlers, reached through the transport for /auth/email/otp/*).
  requestEmailOtp: (email: string, role: 'student') => Promise<void>;
  loginWithEmailOtp: (email: string, role: 'student', otp: string) => Promise<void>;
  // Student Google sign-in: the native layer returns a Google ID token JWT;
  // this posts it to the Vercel /auth/google/mint handler (JWKS verify +
  // HMAC bridge to Go), which mints the AARVETHU bearer session.
  loginWithGoogle: (idToken: string) => Promise<void>;
  // Post-login mobile-verification gate (student only).
  requestStudentMobile: (mobile: string) => Promise<void>;
  verifyStudentMobile: (mobile: string, otp: string) => Promise<void>;
  register: (input: Record<string, unknown>) => Promise<void>;
  logout: () => Promise<void>;
};
const Context = createContext<AuthValue | null>(null);

async function keepGrant(grant: Grant) {
  if (grant.user.role !== 'student') {throw new Error('This app is for students');}
  if (mobileConfig.transport === 'gateway' && (!grant.access_token || !grant.refresh_token)) {
    throw new Error('Mobile bearer-token grant is unavailable on this gateway');
  }
  if (grant.access_token) {await secureStore.set('access_token', grant.access_token);}
  if (grant.refresh_token) {await secureStore.set('refresh_token', grant.refresh_token);}
}

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const phoneSessionRef = useRef<MobilePhoneSession | null>(null);
  useEffect(() => {
    request<{user: AuthUser}>('/auth/me').then(result => setUser(result.user)).catch(() => undefined).finally(() => setLoading(false));
  }, []);
  const requestEmailOtp = useCallback(async (email: string, role: 'student') => {
    await request<{status: string}>('/auth/email/otp/request', {method: 'POST', body: JSON.stringify({email, role})});
  }, []);
  const loginWithEmailOtp = useCallback(async (email: string, role: 'student', otp: string) => {
    // Always-long parity with web (user-directed 2026-10-13): no rememberMe
    // exists here; the Go mint ignores the field and uses the full rolling
    // RefreshTTL (30d) for every role. Rotation persists the new refresh_token.
    const result = await request<Grant>('/auth/email/otp/verify', {method: 'POST', body: JSON.stringify({email, role, otp})});
    await keepGrant(result);
    setUser(result.user);
  }, []);

  const loginWithGoogle = useCallback(async (idToken: string) => {
    // /auth/google/mint is owned by the web client (Vercel) — it verifies the
    // Google ID token then HMAC-bridges to Go, so route it to otpUrl like the
    // email-OTP lifecycle (see gatewayTransport).
    const result = await request<Grant>('/auth/google/mint', {
      method: 'POST',
      body: JSON.stringify({idToken}),
    });
    await keepGrant(result);
    setUser(result.user);
  }, []);
  const requestStudentMobile = useCallback(async (mobile: string) => {
    await request<{status: string}>('/auth/student/mobile/request', {method: 'POST', body: JSON.stringify({mobile})});
    // No real SMS in the mock transport or the dev-mock OTP mode; the gate
    // accepts the configured dev code instead (user-directed 2026-10-29).
    if (mobileConfig.transport === 'mock') return;
    if (mobileConfig.otpMock?.enabled) return;
    phoneSessionRef.current = await requestFirebasePhoneCode(mobile);
  }, []);
  const verifyStudentMobile = useCallback(async (mobile: string, otp: string) => {
    // Mock transport has its own 123456 sandbox; in gateway mode the dev-mock
    // flag routes the raw {mobile, otp} to the server, which validates it
    // against OTP_DEV_CODE when OTP_MOCK_ENABLED is true.
    if (mobileConfig.transport === 'mock' || mobileConfig.otpMock?.enabled) {
      const result = await request<Grant>('/auth/student/mobile/verify', {method: 'POST', body: JSON.stringify({mobile, otp})});
      await keepGrant(result);
      setUser(result.user);
      return;
    }
    const session = phoneSessionRef.current;
    if (!session) {
      throw new FirebasePhoneError('Request a new code before verifying.');
    }
    const idToken = await confirmFirebasePhoneCode(session, otp);
    phoneSessionRef.current = null;
    const result = await request<Grant>('/auth/student/mobile/verify', {method: 'POST', body: JSON.stringify({idToken})});
    await keepGrant(result);
    setUser(result.user);
  }, []);
  const register = useCallback(async (input: Record<string, unknown>) => {
    const result = await request<Grant>('/auth/register', {method: 'POST', body: JSON.stringify({...input, role: 'student'})});
    await keepGrant(result);
    setUser(result.user);
  }, []);
  const logout = useCallback(async () => {
    try {await request('/auth/logout', {method: 'POST'});} finally {
      await Promise.all([secureStore.remove('access_token'), secureStore.remove('refresh_token')]);
      phoneSessionRef.current = null;
      queryClient.clear();
      setUser(null);
    }
  }, []);
  return <Context.Provider value={{user, loading, requestEmailOtp, loginWithEmailOtp, loginWithGoogle, requestStudentMobile, verifyStudentMobile, register, logout}}>{children}</Context.Provider>;
}
export function useAuth() {const value = useContext(Context); if (!value) {throw new Error('useAuth must be inside AuthProvider');} return value;}
