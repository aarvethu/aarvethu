 // auth-context.tsx — client session management for AARVETHU.
 // Backed by the Go identity API: POST /auth/login, /auth/register,
 // /auth/logout, GET /auth/me (server sets/clears httpOnly cookies).
 //
 // This replaces the reference's plaintext session (aarvethu_session_v2) with
 // real cookie-auth. Session shape mirrors server identity.User.
 'use client';
import React, {
   createContext,
   useCallback,
   useContext,
   useEffect,
   useState,
} from 'react';
import { api, RateLimitError, MOBILE_REQUIRED_EVENT } from '@/lib/api-client';
import { hasSessionCookie } from '@/lib/session-cookie';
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
    password: string;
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
 }
 
 interface AuthContextValue {
    user: AuthUser | null;
    loading: boolean; // true while initial /me resolves
    connection: ApiConnectivity;
    login: (email: string, password: string, rememberMe?: boolean) => Promise<AuthUser>;
    // Production email+OTP flow (public guide/college logins).
    requestEmailOtp: (email: string, role: AuthRole) => Promise<void>;
    loginWithEmailOtp: (email: string, role: AuthRole, otp: string, rememberMe?: boolean) => Promise<AuthUser>;
    // Student Clerk login: exchanges a verified Clerk session for the AARVETHU
    // session via the Vercel Clerk mint route (user-directed 2026-10-12).
    loginWithClerk: (rememberMe?: boolean) => Promise<AuthUser>;
    // Isolated staff portals (/superadmin, /supportadmin).
    staffLogin: (email: string, password: string, expectedRole: 'admin' | 'support', rememberMe?: boolean) => Promise<AuthUser>;
    // Student mobile-verification gate.
    requestStudentMobile: (mobile: string) => Promise<void>;
    verifyStudentMobile: (mobile: string, otp: string) => Promise<AuthUser>;
    register: (input: RegisterInput) => Promise<AuthUser>;
    checkEmailRegistered: (email: string, role?: AuthRole) => Promise<boolean>;
    logout: () => Promise<void>;
    refresh: () => Promise<AuthUser | null>;
  }
 
 const AuthContext = createContext<AuthContextValue | null>(null);
 
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<ApiConnectivity>(apiConnectivity);

  useEffect(() => subscribeApiConnectivity(setConnection), []);

  useEffect(() => subscribeAuthFailure(() => setUser(null)), []);

  // A 428 from any student API means the mobile-verification gate tripped;
  // flip the derived flag so useRoleGate routes to /verify-mobile immediately.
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
 
    const login = useCallback(
      async (email: string, password: string, rememberMe?: boolean) => {
        const res = await api<AuthResponse>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, rememberMe: !!rememberMe }),
        });
        setUser(res.user);
        return res.user;
      },
      []
    );

     // Production email+OTP flow (user-directed 2026-10-11). The OTP lifecycle
     // now lives in the Vercel route handlers; the same-origin paths are
     // unchanged, so these callers are unaffected apart from richer error codes.
     const requestEmailOtp = useCallback(async (email: string, role: AuthRole) => {
      await api<{ status: string }>('/auth/email/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      });
    }, []);

    const loginWithEmailOtp = useCallback(
      async (email: string, role: AuthRole, otp: string, rememberMe?: boolean) => {
        const res = await api<AuthResponse>('/auth/email/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ email, role, otp, rememberMe: !!rememberMe }),
        });
        setUser(res.user);
        return res.user;
      },
      []
    );

    // Student Clerk login (user-directed 2026-10-12). The Clerk session cookie
    // is already present (the student tab renders Clerk's own sign-in); this
    // posts to the Vercel Clerk mint route, which verifies the Clerk session and
    // asks Go to issue the AARVETHU cookies. The response is the same
    // AuthResponse shape as the email-OTP flow.
    const loginWithClerk = useCallback(async (rememberMe?: boolean) => {
      const res = await api<AuthResponse>('/auth/clerk/mint', {
        method: 'POST',
        body: JSON.stringify({ rememberMe: !!rememberMe }),
      });
      setUser(res.user);
      return res.user;
    }, []);

    const staffLogin = useCallback(
      async (email: string, password: string, expectedRole: 'admin' | 'support', rememberMe?: boolean) => {
        const res = await api<AuthResponse>('/auth/staff/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, expectedRole, rememberMe: !!rememberMe }),
        });
        setUser(res.user);
        return res.user;
      },
      []
    );

    const requestStudentMobile = useCallback(async (mobile: string) => {
      await api<{ status: string }>('/auth/student/mobile/request', {
        method: 'POST',
        body: JSON.stringify({ mobile }),
      });
    }, []);

    const verifyStudentMobile = useCallback(async (mobile: string, otp: string) => {
      const res = await api<AuthResponse>('/auth/student/mobile/verify', {
        method: 'POST',
        body: JSON.stringify({ mobile, otp }),
      });
      setUser(res.user);
      return res.user;
    }, []);

 
    const register = useCallback(async (input: RegisterInput) => {
      const { role, ...rest } = input;
      const res = await api<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...rest, role: role || 'student' }),
      });
      setUser(res.user);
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
      });
      return res.registered;
    }, []);
 
    const logout = useCallback(async () => {
      // setUser(null) always runs — even if the logout request 403/401s or the
      // network fails — so a failed logout never leaves ghost session UI.
      try {
        await api<void>('/auth/logout', { method: 'POST' });
      } finally {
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
      <AuthContext.Provider value={{ user, loading, connection, login, requestEmailOtp, loginWithEmailOtp, loginWithClerk, staffLogin, requestStudentMobile, verifyStudentMobile, register, checkEmailRegistered, logout, refresh }}>
       {children}
     </AuthContext.Provider>
   );
 }
 
 export function useAuth(): AuthContextValue {
   const ctx = useContext(AuthContext);
   if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
   return ctx;
 }
