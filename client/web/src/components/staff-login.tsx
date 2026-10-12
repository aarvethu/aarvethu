// staff-login.tsx — shared login form for the isolated staff portals
// (/superadmin and /supportadmin; user-directed 2026-10-11, OTP-only
// 2026-10-12). Staff accounts (admin/support) authenticate ONLY here — never
// through the public /login — and these routes are unlinked and noindex'd.
// Email → Continue → OTP → Verify. There is no password input: the OTP lifecycle
// runs in the Vercel route handlers (hashed, single-use, expiring, throttled)
// and the Go bridge mints the session; the expectedRole is enforced server-side
// (a valid credential for the other portal is rejected 403).
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { useAuth, type AuthRole } from '@/lib/auth-context';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';

const EMAIL_RE = /^[^@]+@[^@]+\.[^@]+$/;

// The OTP length is server-owned (OTP_LENGTH); NEXT_PUBLIC_OTP_LENGTH mirrors it
// to the client so the input slices to the SAME number of digits the Vercel
// verify handler validates.
const OTP_LENGTH = Math.min(8, Math.max(4, Number(process.env.NEXT_PUBLIC_OTP_LENGTH) || 6));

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
  if (msg === 'not_registered') return 'No staff account for this email.';
  if (msg === 'this account cannot sign in here') return 'This account cannot sign in here.';
  if (msg === 'account suspended') return 'Account suspended.';
  return msg || fallback;
}

export function StaffLogin({
  title,
  subtitle,
  expectedRole,
  home,
}: {
  title: string;
  subtitle: string;
  expectedRole: 'admin' | 'support';
  home: string;
}) {
  const router = useRouter();
  const { requestEmailOtp, loginWithEmailOtp } = useAuth();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async () => {
    setError('');
    if (!EMAIL_RE.test(email)) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      await requestEmailOtp(email, expectedRole as AuthRole);
      setOtpSent(true);
      setResendIn(60);
    } catch (e) {
      setError(requestError(e, 'Could not continue'));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0) return;
    setError('');
    setBusy(true);
    try {
      await requestEmailOtp(email, expectedRole as AuthRole);
      setResendIn(60);
    } catch (e) {
      setError(requestError(e, 'Could not resend the code'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError('');
    if (!otp) return setError('Enter the code sent to your email.');
    setBusy(true);
    try {
      await loginWithEmailOtp(email, expectedRole as AuthRole, otp, false);
      router.replace(home);
    } catch (e) {
      setError(requestError(e, 'Login failed'));
      setBusy(false);
    }
  };

  return (
    <div className="student-page-canvas min-h-screen flex items-center justify-center px-4 py-12">
      <StudentCard className="lumina-page-shell w-full max-w-md p-6 sm:p-8">
        <h1 className="type-h1 text-center text-lumina-foreground">{title}</h1>
        <p className="type-body text-center mt-1 mb-6 text-lumina-muted-foreground">{subtitle}</p>

        {error && <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>}

        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); otpSent ? verify() : sendCode(); }}
        >
          <Field label="Email">
            <TInput
              value={email}
              onChange={(e) => { setEmail(e.target.value); setOtpSent(false); setResendIn(0); setError(''); }}
              placeholder="staff@aarvethu.com"
              type="email"
              autoComplete="username"
              disabled={otpSent || busy}
            />
          </Field>

          {otpSent && (
            <>
              <Field label="Verification code">
                <TInput
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
                  placeholder={`Enter the ${OTP_LENGTH}-digit code`}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  disabled={busy}
                />
              </Field>
              <p className="text-[11px]" style={{ color: C.body }}>
                Enter the code we emailed you.
              </p>
              <button
                type="button"
                onClick={resend}
                disabled={busy || resendIn > 0}
                className="text-sm font-medium block mx-auto disabled:opacity-60"
                style={{ color: T.trust }}
              >
                {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </button>
            </>
          )}

          <Btn full className="min-h-[44px]" disabled={busy}>
            {busy ? (otpSent ? 'Verifying…' : 'Sending…') : otpSent ? 'Verify & Continue' : 'Continue'}
          </Btn>
        </form>

        <p className="text-[11px] text-center pt-6" style={{ color: C.body }}>
          Restricted staff area.
        </p>
      </StudentCard>
    </div>
  );
}