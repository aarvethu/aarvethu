// /verify-mobile — student mobile-verification gate (user-directed 2026-10-11).
// The server rejects gated student routes with 428 until mobile_verified_at is
// set; the client routes here via useRoleGate + the MOBILE_REQUIRED_EVENT.
// Email OTP is the primary identity; a verified mobile is required for the
// contact surface (guides, admission follow-ups).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import { OTP_MOCK_ENABLED, OTP_DEV_CODE } from '@/lib/otp-mock';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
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

export default function VerifyMobilePage() {
  const router = useRouter();
  const { user, loading, requestStudentMobile, verifyStudentMobile, logout } = useAuth();
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <InlineLoader />;
  if (!user) {
    router.replace('/login');
    return null;
  }

  const sendOtp = async () => {
    setError('');
    if (!MOBILE_RE.test(mobile)) return setError('Enter a valid 10-digit Indian mobile number.');
    setBusy(true);
    try {
      await requestStudentMobile(mobile);
      setOtpSent(true);
    } catch (e) {
      setError(requestError(e, 'Could not send the code'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError('');
    if (!otp) return setError('Enter the code sent to your mobile.');
    setBusy(true);
    try {
      await verifyStudentMobile(mobile, otp);
      router.replace('/dashboard');
    } catch (e) {
      setError(requestError(e, 'Verification failed'));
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
          <h1 className="type-h1 text-center text-lumina-foreground">Verify your mobile</h1>
          <p className="type-body text-center mt-1 mb-6 text-lumina-muted-foreground">
            We need a verified mobile number before you can use the platform.
          </p>

          {error && <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>}

          <div className="space-y-4">
            <Field label="Mobile number">
              <TInput
                value={mobile}
                onChange={(e) => { setMobile(e.target.value.replace(/\D/g, '').slice(0, 10)); setOtpSent(false); setError(''); }}
                placeholder="10-digit mobile"
                inputMode="numeric"
                disabled={otpSent}
              />
            </Field>
            {otpSent && (
              <Field label="Verification code">
                <TInput
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 8))}
                  placeholder="Enter the code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </Field>
            )}
            {!otpSent ? (
              <Btn full className="min-h-[44px]" onClick={sendOtp} disabled={busy}>
                {busy ? 'Sending…' : 'Send code'}
              </Btn>
            ) : (
              <Btn full className="min-h-[44px]" onClick={verify} disabled={busy}>
                {busy ? 'Verifying...' : 'Verify mobile'}
              </Btn>
            )}
            {OTP_MOCK_ENABLED && otpSent && (
              <p className="type-caption text-center text-lumina-muted-foreground">
                Sandbox mode — enter {OTP_DEV_CODE} to verify.
              </p>
            )}
          </div>

          <div className="text-center pt-6">
            <button
              onClick={async () => { await logout(); router.replace('/login'); }}
              className="text-sm font-medium"
              style={{ color: T.trust }}
            >
              Sign out
            </button>
          </div>
        </StudentCard>
      </div>

      <div className="relative hidden md:block w-[44%]">
        <Image src={loginImageUrl} alt="AARVETHU" fill priority sizes="44vw" className="object-cover" />
      </div>
    </div>
  );
}
