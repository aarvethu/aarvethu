// /register — public student account creation with real mobile OTP
// (user-directed 2026-10-25).
//
// The student proves mobile ownership with Firebase Phone Auth (real SMS)
// before the account exists, so registration no longer relies on the dev-mock
// OTP and the /verify-mobile gate is already cleared when the student first
// signs in. Registration still mints NO session: the account is created through
// the single mutation path (register() → POST /auth/register) and the student
// continues with Google using the same email.
'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import { ApiError, ApiTransportError, RateLimitError } from '@/lib/api-client';
import {
  clearFirebasePhoneSession,
  confirmFirebasePhoneCode,
  firebaseConfigured,
  requestFirebasePhoneCode,
  type FirebasePhoneSession,
} from '@/lib/firebase';
import { emailError, isEmailShape } from '@/lib/email';
import { roleHome } from '@/lib/roles';
import logoUrl from '@/assets/logo.webp';
import loginImageUrl from '@/assets/login-illustration.jpg';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { InlineLoader } from '@/components/ui/full-screen-loader';

const MOBILE_RE = /^[6-9]\d{9}$/;

function requestError(error: unknown, fallback: string): string {
  if (error instanceof ApiTransportError) {
    return error.kind === 'timeout'
      ? 'The service took too long to respond. Please try again.'
      : 'The service is unavailable. Check your connection and try again.';
  }
  if (error instanceof RateLimitError) {
    const seconds = Math.ceil((error.retryAfterMs || 0) / 1000);
    return seconds > 0 ? `Too many requests — please wait ~${seconds}s and try again.` : 'Too many requests.';
  }
  const msg = (error as { body?: { error?: string } })?.body?.error;
  return msg || fallback;
}

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading, register } = useAuth();
  const sessionRef = useRef<FirebasePhoneSession | null>(null);

  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const emailShapeError = emailTouched ? emailError(email) : '';
  const canUseFirebase = firebaseConfigured();

  useEffect(() => () => clearFirebasePhoneSession(sessionRef.current), []);

  if (loading) return <InlineLoader />;
  if (user) {
    return (
      <div className="student-page-canvas min-h-screen flex items-center justify-center px-4 py-12">
        <StudentCard className="lumina-page-shell w-full max-w-md p-6 text-center sm:p-8">
          <h1 className="type-h1 text-lumina-foreground">You&apos;re signed in</h1>
          <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground">
            You are already signed in as{' '}
            <span className="font-medium text-lumina-foreground">{user.email}</span>.
          </p>
          <Btn full className="mt-5 min-h-[44px]" onClick={() => router.replace(roleHome[user.role] || '/')}>
            Go to my console
          </Btn>
        </StudentCard>
      </div>
    );
  }

  const resetPhone = () => {
    clearFirebasePhoneSession(sessionRef.current);
    sessionRef.current = null;
    setOtpSent(false);
    setOtp('');
    setVerifiedToken(null);
    setError('');
  };

  const sendOtp = async () => {
    setError('');
    if (!MOBILE_RE.test(mobile)) return setError('Enter a valid 10-digit Indian mobile number.');
    if (!canUseFirebase) return setError('Mobile verification is not configured yet.');
    setBusy(true);
    try {
      clearFirebasePhoneSession(sessionRef.current);
      sessionRef.current = await requestFirebasePhoneCode(mobile);
      setOtpSent(true);
      setVerifiedToken(null);
    } catch (e) {
      sessionRef.current = null;
      setError(requestError(e, 'Could not send the code'));
    } finally {
      setBusy(false);
    }
  };

  const confirmOtp = async () => {
    setError('');
    if (!otp) return setError('Enter the code sent to your mobile.');
    if (!sessionRef.current) return setError('Request a new code before verifying.');
    setBusy(true);
    try {
      const idToken = await confirmFirebasePhoneCode(sessionRef.current, otp);
      sessionRef.current = null;
      setVerifiedToken(idToken);
      setOtpSent(false);
      setOtp('');
    } catch (e) {
      setError(requestError(e, 'Verification failed'));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!isEmailShape(email)) return setError('Enter a valid email address.');
    if (!name.trim()) return setError('Enter your name.');
    if (!MOBILE_RE.test(mobile)) return setError('Enter a valid 10-digit Indian mobile number.');
    if (!verifiedToken) return setError('Verify your mobile number before continuing.');
    if (!consent) return setError('Please accept the terms to continue.');
    setBusy(true);
    try {
      await register({
        role: 'student',
        email,
        mobile,
        name: name.trim(),
        consent,
        mobileFirebaseIdToken: verifiedToken,
      });
      // No session is minted by registration — continue with Google using the
      // same email. `registered=1` asks the login page for a success notice.
      router.replace(`/login?email=${encodeURIComponent(email)}&tab=student&registered=1`);
    } catch (e) {
      // A 401 means the Firebase proof expired or was rejected; drop it so the
      // student can re-verify instead of being stuck on a dead token.
      if (e instanceof ApiError && e.status === 401) setVerifiedToken(null);
      setError(requestError(e, 'Registration failed'));
      setBusy(false);
    }
  };

  return (
    <div className="student-page-canvas min-h-screen flex relative">
      <div className="absolute top-5 left-5 z-10">
        <Image src={logoUrl} alt="AARVETHU" width={160} height={44} className="h-11 w-auto object-contain" />
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <StudentCard className="lumina-page-shell w-full max-w-md p-6 sm:p-8">
          <h1 className="type-h1 text-center text-lumina-foreground">Create your student account</h1>
          <p className="type-body text-center mt-1 mb-6 text-lumina-muted-foreground">
            Verify your mobile with a one-time SMS code. You&apos;ll sign in with Google
            using the same email afterwards.
          </p>

          {error && <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>}

          <div className="space-y-4">
            <Field label="Full name">
              <TInput
                value={name}
                onChange={(e) => { setName(e.target.value); setError(''); }}
                placeholder="Your name"
                autoComplete="name"
              />
            </Field>

            <Field label="Email (your Google account)">
              <TInput
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(''); }}
                onBlur={() => setEmailTouched(true)}
                placeholder="you@gmail.com"
                type="email"
                autoComplete="email"
              />
            </Field>
            {emailShapeError && (
              <p className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {emailShapeError}
              </p>
            )}

            <Field label="Mobile number">
              <TInput
                value={mobile}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 10);
                  if (next !== mobile) resetPhone();
                  setMobile(next);
                }}
                placeholder="10-digit mobile"
                inputMode="numeric"
                autoComplete="tel-national"
                disabled={Boolean(verifiedToken)}
              />
            </Field>

            {verifiedToken ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                <p>Mobile verified. You can create your account now.</p>
                <button
                  onClick={() => { resetPhone(); setMobile(''); }}
                  className="mt-1 font-semibold underline underline-offset-2"
                >
                  Change number
                </button>
              </div>
            ) : otpSent ? (
              <>
                <Field label="Verification code">
                  <TInput
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    placeholder="Enter the code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                </Field>
                <Btn full className="min-h-[44px]" onClick={confirmOtp} disabled={busy}>
                  {busy ? 'Verifying…' : 'Verify mobile'}
                </Btn>
                <button
                  onClick={resetPhone}
                  className="text-sm font-medium block mx-auto"
                  style={{ color: T.trust }}
                >
                  Change number or resend
                </button>
              </>
            ) : (
              <Btn
                full
                className="min-h-[44px]"
                onClick={sendOtp}
                disabled={busy || !canUseFirebase}
              >
                {busy ? 'Sending…' : 'Send verification code'}
              </Btn>
            )}

            {!canUseFirebase && (
              <p className="text-center text-xs leading-relaxed" style={{ color: C.body }}>
                Mobile verification is not configured on this deployment yet.
              </p>
            )}

            <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: C.body }}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span className="min-w-0 leading-relaxed">
                I agree to the{' '}
                <Link href="/terms" className="font-medium text-ed-blue underline-offset-2 hover:underline">
                  Terms &amp; Conditions
                </Link>
                ,{' '}
                <Link href="/privacy" className="font-medium text-ed-blue underline-offset-2 hover:underline">
                  Privacy Notice
                </Link>{' '}
                and{' '}
                <Link href="/refund-policy" className="font-medium text-ed-blue underline-offset-2 hover:underline">
                  Refund Policy
                </Link>
                .
              </span>
            </label>

            <Btn
              full
              className="min-h-[44px]"
              onClick={submit}
              disabled={busy || !verifiedToken || !consent}
            >
              {busy ? 'Creating account…' : 'Create account'}
            </Btn>
          </div>

          <p className="text-center text-sm pt-6" style={{ color: C.body }}>
            Already have an account?{' '}
            <Link href="/login" className="font-medium" style={{ color: T.trust }}>
              Sign in
            </Link>
          </p>
        </StudentCard>
      </div>

      <div className="relative hidden md:block w-[44%]">
        <Image src={loginImageUrl} alt="AARVETHU" fill priority sizes="44vw" className="object-cover" />
      </div>
    </div>
  );
}
