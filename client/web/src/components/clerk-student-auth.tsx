// clerk-student-auth.tsx — the Student tab's Clerk sign-in surface
// (user-directed, 2026-10-12).
//
// Clerk owns the student credential (email + Clerk's own OTP/OAuth); once Clerk
// reports a signed-in session this component exchanges it for the AARVETHU
// session via auth-context `loginWithClerk()` (POST /api/auth/clerk/mint). The
// Go API remains the single session authority.
//
// Clerk is OPTIONAL: when NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is absent the
// component renders a friendly configuration notice so local dev / preview
// still builds and the guide/college OTP tabs keep working.
'use client';
import { useEffect, useRef, useState } from 'react';
import { ClerkProvider, SignIn, useUser } from '@clerk/nextjs';
import { useAuth, type AuthUser } from '@/lib/auth-context';
import { T } from '@/lib/tokens';
import { StudentInlineError } from '@/components/ui/student-feedback';

const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

/** Whether the Clerk student surface is configured for this deployment. */
export function clerkStudentEnabled(): boolean {
  return Boolean(publishableKey);
}

export function ClerkStudentAuth({
  rememberMe,
  onDone,
}: {
  rememberMe: boolean;
  onDone: (user: AuthUser) => void;
}) {
  if (!publishableKey) {
    return (
      <div
        className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        role="status"
      >
        Student sign-in is being set up. Please try again shortly, or use the
        Guide / College Partner tabs.
      </div>
    );
  }
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      appearance={{
        variables: {
          colorPrimary: T.action,
          colorText: T.ink,
          borderRadius: '12px',
          fontFamily: 'var(--font-sans)',
        },
        elements: {
          rootBox: 'w-full flex justify-center',
          cardBox: 'w-full shadow-none',
          card: 'shadow-none border-0 bg-transparent px-0',
        },
      }}
    >
      <ClerkInner rememberMe={rememberMe} onDone={onDone} />
    </ClerkProvider>
  );
}

// ClerkInner watches the Clerk session and mints the AARVETHU session exactly
// once per mounted sign-in flow. `withSignUp` enables Clerk's sign-in-or-up so a
// brand-new student can create the Clerk identity inline.
function ClerkInner({
  rememberMe,
  onDone,
}: {
  rememberMe: boolean;
  onDone: (user: AuthUser) => void;
}) {
  const { isLoaded, isSignedIn } = useUser();
  const { loginWithClerk } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || started.current) return;
    started.current = true;
    setBusy(true);
    loginWithClerk(rememberMe)
      .then(onDone)
      .catch((e: unknown) => {
        const msg = (e as { body?: { error?: string } })?.body?.error;
        setError(msg || 'Could not complete sign-in. Please try again.');
        setBusy(false);
        started.current = false;
      });
  }, [isLoaded, isSignedIn, rememberMe, loginWithClerk, onDone]);

  if (busy) {
    return (
      <p className="text-center text-sm py-8" style={{ color: T.muted }}>
        Signing you in…
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error && <StudentInlineError className="text-center text-xs">{error}</StudentInlineError>}
      <SignIn
        withSignUp
        routing="hash"
        fallbackRedirectUrl="/login"
        signUpFallbackRedirectUrl="/login"
      />
    </div>
  );
}