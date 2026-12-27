// auth-context.tsx — client session management for AARVETHU.
// Backed by the Go identity API: POST /auth/register (no session — creates the
// account only), /auth/email/otp/verify, /auth/google/mint, /auth/logout and
// GET /auth/me (server sets/clears httpOnly cookies). There is no password
// login path.
 //
 // This replaces the reference's plaintext session (aarvethu_session_v2) with
 // real cookie-auth. Session shape mirrors server identity.User.
 'use client';
import React, {
   createContext,
   useCallback,
   useContext,
   useEffect,
   useRef,
   useState,
} from 'react';
import { api, RateLimitError, MOBILE_REQUIRED_EVENT } from '@/lib/api-client';
import { dataSource } from '@/services/config';
import { deviceHashHeaders } from '@/lib/device-hash';
import { hasSessionCookie } from '@/lib/session-cookie';
import {
  clearFirebasePhoneSession,
  confirmFirebasePhoneCode,
  FirebasePhoneError,
  requestFirebasePhoneCode,
  type FirebasePhoneSession,
} from '@/lib/firebase';
import { OTP_MOCK_ENABLED } from '@/lib/otp-mock';
import { qaTestAccountsEnabled } from '@/lib/otp/dev-mode';
import { isQaTestPhone } from '@/lib/otp/qa-accounts';
import {
  apiConnectivity,
  type ApiConnectivity,
  subscribeAuthFailure,
  subscribeApiConnectivity,
} from '@/lib/api-connectivity';
 
 // Server identity.User (filtered — no password_hash ever).
 export type AuthRole = 'student' | 'guide' | 'college' | 'support' | 'admin';

 export interface AuthUser {
   id: string;
   email: string;
   mobile: string;
   role: AuthRole;
   name: string;
   student_id?: string;
   college_id?: string;
   suspended: boolean;
   created_at: string;
   // Verification flags (migration 075). needs_mobile_verification gates a
   // student out of the console until /verify-mobile succeeds.
   email_verified_at?: string | null;
   mobile_verified_at?: string | null;
   needs_mobile_verification?: boolean;
 }
 
 interface AuthResponse {
   user: AuthUser;
 }
 
  interface RegisterInput {
    email: string;
    // Required for students (the login identity); absent for college partners.
    mobile?: string;
    name: string;
    dob?: string;
    state?: string;
    city?: string;
     preferredCourse?: string;
     consent: boolean;
     // Dev-mock identity verification (student): the OTP must match the
     // configured demo OTP. Mirrors server RegisterRequest (dto.go). Aadhaar is
     // removed (user-directed deviation, 2026-09-15). Inert in production.
     // aadhaar?: string;
     otp?: string;
     // Firebase Phone Auth ID token proving mobile ownership at registration
     // (user-directed 2026-10-25). When present the server skips the dev-mock
     // OTP, verifies the token, and stamps mobile_verified_at on the new
     // student account.
     mobileFirebaseIdToken?: string;
   // College partner fields (role='college'). Mirrors server identity
   // RegisterRequest (dto.go) — reference PartnerWithUs form.
   role?: 'student' | 'college' | 'guide';
   categoryIds?: string[];
   institutionType?: string;
   ownership?: string;
   shortName?: string;
   establishedYear?: number;
   website?: string;
   officialEmail?: string;
   officialPhone?: string;
   altPhone?: string;
   district?: string;
   locality?: string;
   pin?: string;
   address?: string;
   repName?: string;
   repDesignation?: string;
   repEmail?: string;
   repMobile?: string;
// Proof-of-ownership tokens (user-directed 2026-10-13). Verified inline by
    // EmailOtpField, then HMAC-verified server-side on register. The first covers
    // the login email (guide register / college portal login email); the second
    // covers the college's official email; the third the optional representative
    // email (verified only when provided).
    emailVerificationToken?: string;
    officialEmailVerificationToken?: string;
    repEmailVerificationToken?: string;
  }
 
 interface AuthContextValue {
    user: AuthUser | null;
    loading: boolean; // true while initial /me resolves
    connection: ApiConnectivity;
    // Production email+OTP flow (public guide/college logins).
    requestEmailOtp: (email: string, role: AuthRole) => Promise<void>;
    loginWithEmailOtp: (email: string, role: AuthRole, otp: string) => Promise<AuthUser>;
    // Student Google (GIS) login: verifies the Google ID token at the Vercel
    // mint route and exchanges it for the AARVETHU session (user-directed
    // 2026-10-12).
    loginWithGoogle: (idToken: string, nonce?: string) => Promise<AuthUser>;
    // Student mobile-verification gate.
    requestStudentMobile: (mobile: string) => Promise<void>;
    verifyStudentMobile: (mobile: string, otp: string) => Promise<AuthUser>;
    register: (input: RegisterInput) => Promise<AuthUser>;
    checkEmailRegistered: (email: string, role?: AuthRole) => Promise<boolean>;
    // Local-mode demo sign-in (only shown when NEXT_PUBLIC_DATA_SOURCE=local).
    loginDemo: (role: AuthRole) => Promise<AuthUser>;
    logout: () => Promise<void>;
    refresh: () => Promise<AuthUser | null>;
  }
 
const DEMO_ROLE_KEY = 'aarvethu_demo_role';

function makeDemoUser(role: AuthRole): AuthUser {
  return {
    id: `demo-${role}`,
    email: `demo.${role}@aarvethu.local`,
    mobile: '',
    role,
    name: `Demo ${role.charAt(0).toUpperCase()}${role.slice(1)}`,
    suspended: false,
    created_at: new Date(0).toISOString(),
  };
}

 const AuthContext = createContext<AuthContextValue | null>(null);
 
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<ApiConnectivity>(apiConnectivity);
  const phoneSessionRef = useRef<FirebasePhoneSession | null>(null);

  useEffect(() => subscribeApiConnectivity(setConnection), []);

  useEffect(() => subscribeAuthFailure(() => setUser(null)), []);

  // A 428 from any student API means the mobile-verification gate tripped;
  // flip the derived flag. AppShell listens to the same event and performs the
  // actual redirect to /verify-mobile (reactive-only, user-directed 2026-10-29),
  // so this provider stays navigation-free.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMobileRequired = () =>
      setUser((u) => (u ? { ...u, needs_mobile_verification: true } : u));
    window.addEventListener(MOBILE_REQUIRED_EVENT, onMobileRequired);
    return () => window.removeEventListener(MOBILE_REQUIRED_EVENT, onMobileRequired);
  }, []);
 
   // On mount, attempt to restore an existing session via GET /auth/me — but
   // only when the readable CSRF cookie suggests a session may exist. For a
   // first-time visitor there is nothing to restore, so probing /auth/me would
   // only emit an expected-but-noisy 401 (and a follow-on /auth/refresh 401).
   // The server stays authoritative; hasSessionCookie is just a heuristic.
   useEffect(() => {
     let cancelled = false;
     let retryTimer: ReturnType<typeof setTimeout> | undefined;
     if (dataSource === 'local') {
       const stored = window.localStorage.getItem(DEMO_ROLE_KEY);
       const allowed: AuthRole[] = ['student', 'guide', 'support', 'admin'];
       if (stored && allowed.includes(stored as AuthRole)) {
         setUser(makeDemoUser(stored as AuthRole));
       } else if (stored) {
         // A removed portal role (college/career/learning) was persisted by an
         // older build: drop it and start clean as a signed-out visitor.
         window.localStorage.removeItem(DEMO_ROLE_KEY);
       }
       setLoading(false);
       return;
     }
     if (!hasSessionCookie()) {
       setLoading(false);
       return;
     }
     // One background re-probe is allowed: a 429 on session restore is
     // transient, not proof of "no session". Concluding logout here would push
     // the user into the login flow, which is itself rate-limited — the exact
     // double-error this avoids. TanStack queries already retry 429s; /auth/me
     // bypasses TanStack, so it self-heals directly.
     const probe = async (isRetry: boolean) => {
       try {
         const res = await api<AuthResponse>('/auth/me');
         if (!cancelled) setUser(res.user);
       } catch (e) {
         if (cancelled) return;
         if (e instanceof RateLimitError && !isRetry) {
           const wait = Math.min(e.retryAfterMs || 30_000, 30_000);
           retryTimer = setTimeout(() => probe(true), wait);
           return;
         }
         // No session — leave user null.
       } finally {
         if (!cancelled) setLoading(false);
       }
     };
     probe(false);
     return () => {
       cancelled = true;
       if (retryTimer) clearTimeout(retryTimer);
     };
   }, []);
 
    // Production email+OTP flow (user-directed 2026-10-11). The OTP lifecycle
     // now lives in the Vercel route handlers; the same-origin paths are
     // unchanged, so these callers are unaffected apart from richer error codes.
     const requestEmailOtp = useCallback(async (email: string, role: AuthRole) => {
      await api<{ status: string }>('/auth/email/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email, role }),
        headers: await deviceHashHeaders(),
      });
    }, []);

    const loginWithEmailOtp = useCallback(
      async (email: string, role: AuthRole, otp: string) => {
        const res = await api<AuthResponse>('/auth/email/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ email, role, otp }),
          headers: await deviceHashHeaders(),
        });
        setUser(res.user);
        return res.user;
      },
      []
    );

    // Student Google (GIS) login (user-directed 2026-10-12). The GIS button
    // callback hands us the Google ID token; this posts it to the Vercel mint
    // route, which verifies the token (JWKS + aud/iss/exp/email_verified) and
    // asks Go to issue the AARVETHU cookies. The response is the same
    // AuthResponse shape as the email-OTP flow.
    const loginWithGoogle = useCallback(
      async (idToken: string, nonce?: string) => {
        const res = await api<AuthResponse>('/auth/google/mint', {
          method: 'POST',
          body: JSON.stringify({ idToken, nonce: nonce || undefined }),
          headers: await deviceHashHeaders(),
        });
        setUser(res.user);
        return res.user;
      },
      []
    );

    // The Go request endpoint still validates format and applies the rate
    // limit. In dev-mock mode (OTP_MOCK_ENABLED) there is no real SMS to send,
    // so Firebase is skipped; otherwise Firebase owns the SMS delivery.
    const requestStudentMobile = useCallback(async (mobile: string) => {
      await api<{ status: string }>('/auth/student/mobile/request', {
        method: 'POST',
        body: JSON.stringify({ mobile }),
      });
      clearFirebasePhoneSession(phoneSessionRef.current);
      phoneSessionRef.current = null;
      // Visual-QA mobiles need no SMS: the QA allowlist accepts the fixed code
      // on the Go side, so skip the Firebase send entirely (2026-12-06).
      if (OTP_MOCK_ENABLED || (qaTestAccountsEnabled() && isQaTestPhone(mobile))) return;
      try {
        phoneSessionRef.current = await requestFirebasePhoneCode(mobile);
      } catch (error) {
        phoneSessionRef.current = null;
        throw error;
      }
    }, []);

    // Dev-mock: Go validates OTP_DEV_CODE against the supplied mobile and rolls
    // the session. Otherwise Firebase confirms the OTP and Go verifies the
    // resulting ID token. Either way the mobile gate clears.
    const verifyStudentMobile = useCallback(async (mobile: string, otp: string) => {
      if (OTP_MOCK_ENABLED || (qaTestAccountsEnabled() && isQaTestPhone(mobile))) {
        const res = await api<AuthResponse>('/auth/student/mobile/verify', {
          method: 'POST',
          body: JSON.stringify({ mobile, otp }),
        });
        setUser(res.user);
        return res.user;
      }
      const session = phoneSessionRef.current;
      if (!session) {
        throw new FirebasePhoneError('Request a new code before verifying.');
      }
      const idToken = await confirmFirebasePhoneCode(session, otp);
      phoneSessionRef.current = null;
      const res = await api<AuthResponse>('/auth/student/mobile/verify', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setUser(res.user);
      return res.user;
    }, []);


 
    // Registration creates the account + role profile stubs but mints NO
    // session (server Register). The caller must complete the shared email-OTP
    // (guide/college) or Google (student) sign-in; this never touches `user`.
    const register = useCallback(async (input: RegisterInput) => {
      const { role, ...rest } = input;
      const res = await api<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...rest, role: role || 'student' }),
      });
      return res.user;
    }, []);

    // Email-existence probe used by the /login partner flow to branch between
    // "reveal password box" (registered) and "open partner registration" (new).
    // A probe is NOT a session change — it never touches user state. The
    // /auth/email/check route is CSRF-exempt (pre-session), so the first call
    // passes; the api() wrapper still builds the header defensively.
    const checkEmailRegistered = useCallback(async (email: string, role?: AuthRole) => {
      const res = await api<{ registered: boolean }>('/auth/email/check', {
        method: 'POST',
        body: JSON.stringify({ email, role }),
        headers: await deviceHashHeaders(),
      });
      return res.registered;
    }, []);
 
    const loginDemo = useCallback(async (role: AuthRole) => {
      const demo = makeDemoUser(role);
      window.localStorage.setItem(DEMO_ROLE_KEY, role);
      setUser(demo);
      return demo;
    }, []);

    const logout = useCallback(async () => {
      // setUser(null) always runs — even if the logout request 403/401s or the
      // network fails — so a failed logout never leaves ghost session UI.
      try {
        if (dataSource === 'local') {
          window.localStorage.removeItem(DEMO_ROLE_KEY);
        } else {
          await api<void>('/auth/logout', { method: 'POST' });
        }
      } finally {
        // GIS hygiene (user-directed 2026-10-13): drop any Google auto-select
        // state so a later One Tap/auto sign-in cannot resurrect a signed-out
        // user. Safe no-op when GIS is not loaded.
        window.google?.accounts?.id.disableAutoSelect();
        clearFirebasePhoneSession(phoneSessionRef.current);
        phoneSessionRef.current = null;
        setUser(null);
      }
    }, []);
 
   const refresh = useCallback(async () => {
     try {
       const res = await api<AuthResponse>('/auth/refresh', { method: 'POST' });
       setUser(res.user);
       return res.user;
     } catch {
       setUser(null);
       return null;
     }
   }, []);
 
   return (
      <AuthContext.Provider value={{ user, loading, connection, requestEmailOtp, loginWithEmailOtp, loginWithGoogle, requestStudentMobile, verifyStudentMobile, register, checkEmailRegistered, loginDemo, logout, refresh }}>
       {children}
     </AuthContext.Provider>
   );
 }
 
 export function useAuth(): AuthContextValue {
   const ctx = useContext(AuthContext);
   if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
   return ctx;
 }
