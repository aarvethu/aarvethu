// /guide-register — minimal public guide onboarding (user-directed 2026-10-11).
// Reached only from the /login Guide tab when the email is not yet registered.
// Creates platform.users(role=guide) + a guide profile stub, then sends the
// guide to the email-OTP sign-in. Kept intentionally small (email + name);
// richer guide details are completed later from the console. There is no
// password — the guide signs in by emailed one-time code.
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useAuth } from '@/lib/auth-context';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
import logoUrl from '@/assets/logo.webp';
import loginImageUrl from '@/assets/login_image.webp';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { EmailOtpField } from '@/components/email-otp-field';
import { isEmailShape } from '@/lib/email';

function requestError(error: unknown, fallback: string): string {
  if (error instanceof ApiTransportError) {
    return error.kind === 'timeout'
      ? 'The service took too long to respond. Please try again.'
      : 'The service is unavailable. Check your connection and try again.';
  }
  if (error instanceof RateLimitError) {
    const seconds = Math.ceil((error.retryAfterMs || 0) / 1000);
    return seconds > 0
      ? `Too many requests — please wait ~${seconds}s and try again.`
      : 'Too many requests — please wait a moment and try again.';
  }
  const msg = (error as { body?: { error?: string } })?.body?.error;
  return msg || fallback;
}

export default function GuideRegisterPage() {
  const router = useRouter();
  const { user, loading, register } = useAuth();
  const [email, setEmail] = useState('');
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get('loginEmail');
    if (prefill) setEmail(prefill);
  }, []);

  useEffect(() => {
    if (!loading && user) router.replace('/guide/dashboard');
  }, [loading, user, router]);

  if (!loading && user) return null;

  const submit = async () => {
    setError('');
    if (!isEmailShape(email)) return setError('Enter a valid email address.');
    if (!emailToken) return setError('Please verify your email before continuing.');
    if (!name.trim()) return setError('Enter your name.');
    if (!consent) return setError('Please accept the terms to continue.');
    setBusy(true);
    try {
      await register({ role: 'guide', email, name: name.trim(), consent, emailVerificationToken: emailToken });
      // No session is minted by registration — send the guide to the OTP
      // sign-in with the email prefilled.
      router.replace(`/login?email=${encodeURIComponent(email)}&tab=guide`);
    } catch (e) {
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
          <button
            onClick={() => router.push('/login')}
            aria-label="Go back"
            className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium mb-8"
            style={{ color: T.ink, borderColor: C.border, background: T.surface }}
          >
            <I.ArrowL size={16} />
            Back to login
          </button>

          <h1 className="type-h1 text-center text-lumina-foreground">Become a guide</h1>
          <p className="type-body text-center mt-1 mb-4 text-lumina-muted-foreground">
            Create your guide account to start guiding students.
          </p>

          <div className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800 mb-5">
            You&apos;ll sign in with a one-time code we email you — no password
            to create or remember.
          </div>

          {error && <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>}

          <div className="space-y-4">
            <Field label="Full name">
              <TInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
            </Field>
            <EmailOtpField
              label="Email"
              value={email}
              onChange={setEmail}
              purpose="verify:guide-register"
              onVerified={setEmailToken}
            />
            <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: C.body }}>
              <input type="checkbox" className="mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              I agree to the{' '}
              <Link href="/terms" className="font-medium underline-offset-2 hover:underline" style={{ color: T.trust }}>
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link href="/refund-policy" className="font-medium underline-offset-2 hover:underline" style={{ color: T.trust }}>
                Refund Policy
              </Link>
              .
            </label>
            <Btn full className="min-h-[44px]" onClick={submit} disabled={busy || !emailToken}>
              {busy ? 'Creating account…' : 'Create guide account'}
            </Btn>
          </div>
        </StudentCard>
      </div>

      <div className="relative hidden md:block w-[44%]">
        <Image src={loginImageUrl} alt="AARVETHU" fill priority sizes="44vw" className="object-cover" />
      </div>
    </div>
  );
}
