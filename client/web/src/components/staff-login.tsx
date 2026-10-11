// staff-login.tsx — shared login form for the isolated staff portals
// (/superadmin and /supportadmin; user-directed 2026-10-11). Staff accounts
// (admin/support) authenticate ONLY here — never through the public /login,
// and these routes are unlinked and noindex'd. Email + password → the
// expectedRole check is enforced server-side (/auth/staff/login).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';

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
  if (msg === 'invalid_credentials') return 'Invalid email or password.';
  if (msg === 'wrong_portal') return 'This account cannot sign in here.';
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
  const { staffLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (!email || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await staffLogin(email, password, expectedRole);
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
          onSubmit={(e) => { e.preventDefault(); submit(); }}
        >
          <Field label="Email">
            <TInput
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@aarvethu.com"
              type="email"
              autoComplete="username"
            />
          </Field>
          <Field label="Password">
            <TInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              type="password"
              autoComplete="current-password"
            />
          </Field>
          <Btn full className="min-h-[44px]" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </Btn>
        </form>

        <p className="text-[11px] text-center pt-6" style={{ color: C.body }}>
          Restricted staff area.
        </p>
      </StudentCard>
    </div>
  );
}
