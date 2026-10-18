// guide-registration-form.tsx — the ONE public guide-account registration form
// (user-directed 2026-10-18, extracted from the retired /guide-register page).
//
// The standalone page was consolidated into the guide tab of the /partner hub
// (next.config.js redirects /guide-register → /partner?type=guide). This
// component owns the exact payload, validation, consent gate and post-success
// redirect the old page owned, so the single mutation path (§3.5) is unchanged:
// it calls register({role:"guide"}) → POST /auth/register, which mints no
// session and HMAC-verifies the inline proof token (verify:guide-register). The
// guide then signs in by email OTP.
'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EdButton } from '@/components/editorial/kit';
import { Field, TInput } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { EmailOtpField } from '@/components/email-otp-field';
import { useAuth } from '@/lib/auth-context';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
import { isEmailShape } from '@/lib/email';
import { roleHome } from '@/lib/roles';
import { C } from '@/lib/tokens';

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

export function GuideRegistrationForm({ initialEmail = '' }: { initialEmail?: string }) {
  const router = useRouter();
  const { user, loading, register } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // A post-registration handoff (?loginEmail=) prefills the field. EmailOtpField
  // resets the proof whenever the address changes, so prefill never carries a
  // stale verified state.
  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  const submit = async () => {
    setError('');
    if (!isEmailShape(email)) return setError('Enter a valid email address.');
    if (!emailToken) return setError('Please verify your email before continuing.');
    if (!name.trim()) return setError('Enter your name.');
    if (!consent) return setError('Please accept the terms to continue.');
    setBusy(true);
    try {
      await register({
        role: 'guide',
        email,
        name: name.trim(),
        consent,
        emailVerificationToken: emailToken,
      });
      // No session is minted by registration — send the guide to the OTP
      // sign-in with the email prefilled.
      router.replace(`/login?email=${encodeURIComponent(email)}&tab=guide`);
    } catch (e) {
      setError(requestError(e, 'Registration failed'));
      setBusy(false);
    }
  };

  // Already signed in (e.g. an independent consultant returning to the hub):
  // registering again would hit a role-mismatch, so point them at their console.
  if (!loading && user) {
    return (
      <StudentCard className="mx-auto max-w-3xl p-6 text-center md:p-8">
        <h2 className="text-2xl font-semibold text-lumina-foreground">You&apos;re signed in</h2>
        <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground">
          You are already signed in as{' '}
          <span className="font-medium text-lumina-foreground">{user.email}</span>. Head to your
          console to manage your guide profile.
        </p>
        <EdButton className="mt-5" onClick={() => router.push(roleHome[user.role] || '/')}>
          Go to my console
        </EdButton>
      </StudentCard>
    );
  }

  return (
    <StudentCard className="mx-auto max-w-3xl p-6 md:p-8">
      <h2 className="text-2xl font-semibold text-lumina-foreground">Become a guide</h2>
      <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground">
        Create your account with a verified email. Complete your guide details later in your
        console.
      </p>
      <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800">
        You&apos;ll sign in with a one-time code we email you.
      </div>

      {error && <StudentInlineError className="mt-3 text-center text-xs">{error}</StudentInlineError>}

      <div className="mt-4 space-y-4">
        <Field label="Full name">
          <TInput
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="name"
          />
        </Field>
        <EmailOtpField
          label="Email"
          value={email}
          onChange={setEmail}
          purpose="verify:guide-register"
          onVerified={setEmailToken}
        />
        <label className="flex items-start gap-2 text-sm cursor-pointer" style={{ color: C.body }}>
          <input
            type="checkbox"
            className="mt-0.5"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span className="min-w-0 leading-relaxed">
            I agree to the{' '}
            <Link
              href="/terms"
              className="font-medium text-ed-blue underline-offset-2 hover:underline"
            >
              Terms &amp; Conditions
            </Link>{' '}
            and{' '}
            <Link
              href="/refund-policy"
              className="font-medium text-ed-blue underline-offset-2 hover:underline"
            >
              Refund Policy
            </Link>
            .
          </span>
        </label>
        <EdButton className="w-full" onClick={submit} disabled={busy || !emailToken}>
          {busy ? 'Creating account…' : 'Create guide account'}
        </EdButton>
      </div>
    </StudentCard>
  );
}
