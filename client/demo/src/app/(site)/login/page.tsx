// login page — AARVETHU public login (user-directed 2026-10-11 rework; Student
// Google GIS 2026-10-12; Google-first student + partner grouping 2026-10-13).
// One `/login` route, two modes:
//   • Student (default, no visible tabs) → official "Continue with Google" GIS
//     button on top, then an email → Continue path that opens the Google chooser
//     with the typed email as login_hint. Google verifies the credential with its
//     own account chooser; the Student session is minted by Go at
//     /auth/google/mint (Vercel verifies the Google ID token first) — never an
//     OTP. A new student is gated to /verify-mobile.
//   • Partner (revealed by the "Continue as partner →" link) → a 2-tab sub-view
//     (Guide | College Partner), email → Continue (server email-existence probe)
//     → OTP → Verify & Continue. Unregistered partner emails show a "not
//     registered" notice whose CTA continues to that role's registration form,
//     and a "← Back to student sign-in" link returns to the student view.
// The demo/staff credential chips are removed — staff log in only through the
// isolated /superadmin and /supportadmin portals, which are never linked here.
// Post-login redirection uses the internal pending-redirect store
// (auth-redirect.ts) — never a URL parameter.
//
// Login hardening (user-directed 2026-10-13): the card now carries the DPDP §5
// notice limbs (data+purpose, rights, grievance + Data Protection Board), a
// consent microline, an anti-phishing line, and a PII-free footer. The partner
// Continue no longer branches on account existence pre-OTP — it always reports
// the generic "if an account exists…" message (anti-enumeration, OWASP); the
// registration CTA is revealed only after the mailbox is proven at verify.
'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { Btn, Field, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useAuth, type AuthRole } from '@/lib/auth-context';
import { ApiTransportError, RateLimitError } from '@/lib/api-client';
import { consumePendingRedirect } from '@/lib/auth-redirect';
import { roleHome, roleLabel } from '@/lib/roles';
import { dataSource, setRole } from '@/services';
import { GoogleStudentAuth, googleStudentEnabled } from '@/components/google-student-auth';
import { isDevOtpEnabled, devOtpCode, qaTestAccountsEnabled } from '@/lib/otp/dev-mode';
import { QA_TEST_OTP } from '@/lib/otp/qa-accounts';
import logoUrl from '@/assets/logo.webp';
import loginImageUrl from '@/assets/login-illustration.jpg';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { useToast } from '@/lib/toast-context';
import { emailError, isEmailShape } from '@/lib/email';
import {
  isInstitutionalEmail,
  INSTITUTIONAL_EMAIL_MESSAGE,
  INSTITUTIONAL_EMAIL_SHORT_MESSAGE,
  INSTITUTIONAL_EMAIL_CODE,
} from '@/lib/college-email';

// `mode` gates the partner sub-view; the partner sub-tabs map 1:1 to the two
// partner roles. `activeRole` is the single value the OTP calls receive.
type Mode = 'student' | 'partner';
type PartnerTab = 'guide' | 'college';

const PARTNER_TABS: { id: PartnerTab; label: string }[] = [
  { id: 'guide', label: 'Guide' },
  { id: 'college', label: 'College Partner' },
];

// The OTP length is server-owned (OTP_LENGTH); NEXT_PUBLIC_OTP_LENGTH mirrors it
// to the client so the input slices to the SAME number of digits the Vercel
// verify handler validates (avoids the former 7–8 digit mismatch).
const OTP_LENGTH = Math.min(8, Math.max(4, Number(process.env.NEXT_PUBLIC_OTP_LENGTH) || 6));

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
  if (msg === 'not_registered') return 'This mail was not registered.';
  // Institutional-email policy (2026-10-16): map the machine-readable code (the
  // server also sends the full copy as the message) so a direct API 403 renders
  // the policy sentence instead of a generic failure.
  const code = (error as { body?: { code?: string } })?.body?.code;
  if (code === INSTITUTIONAL_EMAIL_CODE || msg === INSTITUTIONAL_EMAIL_MESSAGE) {
    return INSTITUTIONAL_EMAIL_MESSAGE;
  }
  // Surface the incident reference (§3.11) when the server minted one, so a
  // user-quoted error joins to the exact request. The api-client already weaves
  // it into 5xx copy; this covers any error class that reaches here directly.
  const incidentId = (error as { incidentId?: string })?.incidentId;
  const base = msg || fallback;
  // A masked 5xx ("Something went wrong on our side") names nothing. The
  // machine code is what says which hop failed on this deployment —
  // SMTP_NOT_CONFIGURED / OTP_STORE_NOT_CONFIGURED / QA_FLAG_OFF on the request
  // hop, BRIDGE_UNREACHABLE / BRIDGE_SECRET_MISSING / GO_BRIDGE_<status> on the
  // session hop — so carry it to the screen (user-directed 2026-12-08).
  const tagged = code && !base.includes(code) ? `${base} (${code})` : base;
  return incidentId && !tagged.includes(incidentId) ? `${tagged} Reference: ${incidentId}.` : tagged;
}

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const { user, loading, connection, requestEmailOtp, loginWithEmailOtp, checkEmailRegistered, loginDemo } = useAuth();
  const [mode, setMode] = useState<Mode>('student');
  const [partnerTab, setPartnerTab] = useState<PartnerTab>('guide');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [notRegistered, setNotRegistered] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Resend cooldown (seconds). The server also enforces a 60s per-email
  // cooldown; this mirrors it in the UI (HICORE contract).
  const [resendIn, setResendIn] = useState(0);
  // Bumping this asks GoogleStudentAuth to open the Google account chooser with
  // the typed email as a login_hint (Student view "Continue with Google").
  const [triggerNonce, setTriggerNonce] = useState(0);
  // Blur-validate the email shape (shared rule, lib/email.ts). Typing mid-address
  // must not flash red, so the error appears only after the field is blurred.
  const [emailTouched, setEmailTouched] = useState(false);
  const emailShapeError = emailTouched ? emailError(email) : '';
  // Set by /register on success: the account exists, so the student only needs
  // to continue with Google using the same email.
  const [registeredNotice, setRegisteredNotice] = useState(false);
  // Institutional-email policy (user-directed 2026-10-16): the College Partner
  // tab rejects a free-mail domain inline. A policy message discloses policy,
  // never account existence, so it is safe to show on blur.
  const emailPolicyError =
    emailTouched &&
    mode === 'partner' &&
    partnerTab === 'college' &&
    isEmailShape(email) &&
    !isInstitutionalEmail(email)
      ? INSTITUTIONAL_EMAIL_SHORT_MESSAGE
      : '';
  const emailFieldError = emailShapeError || emailPolicyError;

  useEffect(() => {
    if (!loading && user) {
      router.replace(roleHome[user.role] || '/');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Prefill from a post-registration redirect (/login?email=…&tab=guide|college):
  // registration mints no session, so the new account signs in here by OTP. A
  // partner tab deep-link opens the partner sub-view with that tab active.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t === 'guide' || t === 'college') {
      setMode('partner');
      setPartnerTab(t);
    } else if (t === 'student') {
      setMode('student');
    }
    const em = params.get('email');
    if (em) setEmail(em);
    if (params.get('registered') === '1') setRegisteredNotice(true);
  }, []);

  if (!loading && user) return null;

  const activeRole: AuthRole = mode === 'student' ? 'student' : partnerTab;

  const demoLogin = async (role: AuthRole) => {
    setBusy(true);
    try {
      setRole(role as Parameters<typeof setRole>[0]);
      await loginDemo(role);
      router.replace(roleHome[role] || '/');
    } finally {
      setBusy(false);
    }
  };

  const finish = (authed: { role: string }) => {
    const fallback = roleHome[authed.role] || '/';
    router.replace(consumePendingRedirect(fallback));
  };

  // Every mode/tab switch clears credential state but keeps the typed email
  // (forgiving UX — a typed student email carries into partner mode).
  const clearCredentialState = () => {
    setOtpSent(false);
    setOtp('');
    setNotRegistered(false);
    setError('');
    setResendIn(0);
  };

  const enterPartner = (tab: PartnerTab) => {
    setMode('partner');
    setPartnerTab(tab);
    clearCredentialState();
  };

  const backToStudent = () => {
    setMode('student');
    clearCredentialState();
  };

  const switchPartnerTab = (tab: PartnerTab) => {
    setPartnerTab(tab);
    clearCredentialState();
  };

  // Post-credential cross-role outcome (server ROLE_MISMATCH, 2026-10-13): the
  // mailbox is proven but belongs to a different role. Name it and send the user
  // to their actual portal instead of a dead-end error. Returns true when handled.
  const handleRoleMismatch = (error: unknown): boolean => {
    const body = (error as { body?: { code?: string; actualRole?: string } })?.body;
    const role = body?.actualRole;
    if (body?.code === 'ROLE_MISMATCH' && role && roleHome[role]) {
      notify(`This email is registered as ${roleLabel(role)}. Redirecting to your account…`, 'error');
      router.replace(roleHome[role]);
      return true;
    }
    return false;
  };

  // Institutional-email policy for the College Partner tab (user-directed
  // 2026-10-16). A new Gmail "college" is stopped here BEFORE any SMTP send; an
  // EXISTING free-mail college is grandfathered (the probe says registered) so
  // the fix never becomes a lockout. The probe result feeds this one policy
  // branch only — it is never surfaced as an existence signal, and unknown
  // non-college emails still take the unchanged generic path below.
  const blockedCollegeFreeMail = async (): Promise<boolean> => {
    if (activeRole !== 'college' || isInstitutionalEmail(email)) return false;
    const registered = await checkEmailRegistered(email, 'college').catch(() => null);
    if (registered === false) {
      setEmailTouched(true);
      setError(INSTITUTIONAL_EMAIL_MESSAGE);
      return true;
    }
    return false;
  };

  const continueEmail = async () => {
    setError('');
    if (!isEmailShape(email)) {
      setEmailTouched(true);
      setError('Please enter a valid email');
      return;
    }
    setBusy(true);
    try {
      if (await blockedCollegeFreeMail()) return;
      // Anti-enumeration (OWASP): the existence probe is fired best-effort and
      // its result is deliberately IGNORED — it only feeds the admin
      // login-attempt record for unregistered guide/college emails. The UI
      // always proceeds to the same generic "if an account exists…" state, so
      // the pre-OTP flow can no longer distinguish registered from unknown.
      void checkEmailRegistered(email, activeRole).catch(() => {});
      await requestEmailOtp(email, activeRole);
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
      if (await blockedCollegeFreeMail()) return;
      await requestEmailOtp(email, activeRole);
      setResendIn(60);
    } catch (e) {
      setError(requestError(e, 'Could not resend the code'));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setError('');
    if (!otp) {
      setError('Enter the code sent to your email.');
      return;
    }
    setBusy(true);
    try {
      const authed = await loginWithEmailOtp(email, activeRole, otp);
      finish(authed);
    } catch (e) {
      if (handleRoleMismatch(e)) {
        setBusy(false);
        return;
      }
      const code = (e as { body?: { error?: string } })?.body?.error;
      // The mailbox is proven at this point (OTP consumed), so it is safe and
      // useful to reveal that no account exists and offer registration. This is
      // the ONLY place the not-registered state is set — never pre-OTP.
      if (code === 'not_registered') {
        setNotRegistered(true);
        setError('');
        setBusy(false);
        return;
      }
      setError(requestError(e, 'Login failed'));
      setBusy(false);
    }
  };

  const registerHref =
    partnerTab === 'college'
      ? `/partner?loginEmail=${encodeURIComponent(email)}`
      : `/partner?type=guide&loginEmail=${encodeURIComponent(email)}`;

  return (
    <div className="student-page-canvas min-h-screen flex relative">
      <div className="absolute top-5 left-5 z-10">
        <Image src={logoUrl} alt="AARVETHU" width={160} height={44} className="h-11 w-auto object-contain" />
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <StudentCard className="lumina-page-shell w-full max-w-md p-6 sm:p-8">
          <button
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-medium mb-8"
            style={{ color: T.ink, borderColor: C.border, background: T.surface }}
          >
            <I.ArrowL size={16} />
            Back
          </button>

          <h1 className="type-h1 text-center text-lumina-foreground">Welcome back</h1>
          <p className="type-body text-center mt-1 mb-6 text-lumina-muted-foreground">
            {mode === 'student'
              ? 'Continue with Google to sign in to your student account.'
              : 'Sign in with your email — we’ll send a one-time code.'}
          </p>

          {error && (
            <StudentInlineError className="mb-3 text-center text-xs">{error}</StudentInlineError>
          )}
          {!error && connection === 'unavailable' && (
            <StudentInlineError className="mb-3 text-center text-xs">
              The service is unavailable. Check your connection and try again.
            </StudentInlineError>
          )}

          {mode === 'student' ? (
            <div className="space-y-4">
              {registeredNotice && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                  Account created. Continue with Google using{' '}
                  <span className="font-medium">{email || 'the same email'}</span> to sign in.
                </div>
              )}
              {/* Official GIS button — always the primary Google path. Renders
                  the "being set up" notice in its place when unconfigured. */}
              <GoogleStudentAuth
                email={email}
                triggerNonce={triggerNonce}
                onDone={finish}
              />

              <div className="flex items-center gap-3" style={{ color: C.body }}>
                <span className="h-px flex-1" style={{ background: C.border }} aria-hidden />
                <span className="text-xs font-medium">or continue with email</span>
                <span className="h-px flex-1" style={{ background: C.border }} aria-hidden />
              </div>

              <Field label="Email">
                <TInput
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(''); }}
                  onBlur={() => setEmailTouched(true)}
                  placeholder="you@example.com"
                  type="email"
                  autoComplete="email"
                />
              </Field>
              {emailFieldError && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                  {emailFieldError}
                </p>
              )}

              {/* Renders only for a valid email; opens the Google chooser
                  with that email as login_hint. Never requests an OTP. */}
              {googleStudentEnabled() && isEmailShape(email) && (
                <Btn
                  full
                  className="min-h-[44px]"
                  onClick={() => setTriggerNonce((n) => n + 1)}
                >
                  Continue with Google
                </Btn>
              )}

              {/* Two non-Google sign-in paths share this panel:
                  - local development (NODE_ENV !== production): any seeded
                    account, email + OTP_DEV_CODE, no SMTP;
                  - visual QA (NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=true): the
                    five hardcoded QA emails on a deployed build, fixed code
                    only, no SMTP. Hidden by default (2026-12-06). */}
              {(isDevOtpEnabled() || qaTestAccountsEnabled()) && (
                <div className="rounded-2xl border border-dashed px-3 py-3" style={{ borderColor: C.border }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.body }}>
                    {isDevOtpEnabled() ? 'Development sign-in' : 'QA test sign-in'}
                  </p>
                  {!otpSent ? (
                    <Btn full className="mt-2 min-h-[44px]" variant="outline" onClick={continueEmail} disabled={busy}>
                      {isDevOtpEnabled() ? 'Send dev login code' : 'Send QA login code'}
                    </Btn>
                  ) : (
                    <div className="mt-2 space-y-3">
                      <Field label="Verification code">
                        <TInput
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
                          placeholder={`Dev code: ${isDevOtpEnabled() ? devOtpCode() : QA_TEST_OTP}`}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                        />
                      </Field>
                      <Btn full className="min-h-[44px]" onClick={verify} disabled={busy}>
                        Verify &amp; sign in
                      </Btn>
                    </div>
                  )}
                  <p className="mt-2 text-[11px]" style={{ color: C.body }}>
                    {isDevOtpEnabled()
                      ? `Local only — no email is sent. Use ${devOtpCode()} for a seeded account.`
                      : `QA only — ${QA_TEST_OTP} works for the five seeded test accounts. No email is sent.`}
                  </p>
                </div>
              )}

              {dataSource === 'local' && (
                <div className="rounded-2xl border border-dashed px-3 py-3" style={{ borderColor: C.border }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: C.body }}>
                    Demo sign-in — local mode
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['student', 'guide', 'support', 'admin'] as const).map((role) => (
                      <Btn
                        key={role}
                        variant="outline"
                        className="min-h-[44px]"
                        disabled={busy}
                        onClick={() => demoLogin(role)}
                      >
                        Demo {roleLabel(role)}
                      </Btn>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px]" style={{ color: C.body }}>
                    Demo only — signs in locally without the Go API. Set NEXT_PUBLIC_DATA_SOURCE=http to use real sign-in.
                  </p>
                </div>
              )}

              <p className="pt-4 text-center text-sm" style={{ color: C.body }}>
                New student?{' '}
                <Link href="/register" className="font-medium" style={{ color: T.trust }}>
                  Create an account
                </Link>
              </p>

              <button
                onClick={() => enterPartner('guide')}
                className="text-sm font-medium block mx-auto"
                style={{ color: T.trust }}
              >
                Continue as partner →
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Partner sub-view — Guide | College Partner. Defaults to guide
                  unless the URL deep-linked tab=college. */}
              <div className="grid grid-cols-2 gap-2">
                {PARTNER_TABS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => switchPartnerTab(t.id)}
                    className="rounded-xl px-2 py-2.5 text-xs font-semibold border transition-colors"
                    style={{
                      background: partnerTab === t.id ? T.trust : T.bg,
                      color: partnerTab === t.id ? '#fff' : T.trust,
                      borderColor: partnerTab === t.id ? T.trust : T.border,
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {notRegistered ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    This email isn&apos;t registered for this role yet. Create an
                    account to continue.
                  </div>
                  <Btn full className="min-h-[44px]" onClick={() => router.push(registerHref)}>
                    {partnerTab === 'college' ? 'Continue college registration' : 'Continue guide onboarding'}
                  </Btn>
                  <button
                    onClick={() => { setNotRegistered(false); setError(''); }}
                    className="text-sm font-medium block mx-auto pt-2"
                    style={{ color: T.trust }}
                  >
                    ← Use a different email
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <Field label="Email">
                    <TInput
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setOtpSent(false); setResendIn(0); setError(''); }}
                      onBlur={() => setEmailTouched(true)}
                      placeholder={partnerTab === 'college' ? 'you@your-institution.edu.in' : 'you@example.com'}
                      type="email"
                      autoComplete="email"
                      disabled={otpSent}
                    />
                  </Field>
                  {emailFieldError && !otpSent && (
                    <p className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                      {emailFieldError}
                    </p>
                  )}
                  {otpSent && (
                    <>
                      <Field label="Verification code">
                        <TInput
                          value={otp}
                          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
                          placeholder={`Enter the ${OTP_LENGTH}-digit code`}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                        />
                      </Field>
                      <p className="text-[11px]" style={{ color: C.body }}>
                        If an account exists for this role, we&apos;ve emailed a
                        code. It expires in 10 minutes.
                      </p>
                      <p className="text-[11px]" style={{ color: C.body }}>
                        Never share this code. AARVETHU staff will never call to
                        ask for it.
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

                  {!otpSent ? (
                    <Btn full className="min-h-[44px]" onClick={continueEmail} disabled={busy}>
                      {busy ? 'Checking…' : 'Continue'}
                    </Btn>
                  ) : (
                    <Btn full className="min-h-[44px]" onClick={verify} disabled={busy}>
                      {busy ? 'Verifying…' : 'Verify & Continue'}
                    </Btn>
                  )}
                </div>
              )}

              <button
                onClick={backToStudent}
                className="text-sm font-medium block mx-auto pt-4"
                style={{ color: T.trust }}
              >
                ← Back to student sign-in
              </button>
            </div>
          )}

          <LoginLegalFooter />
        </StudentCard>
      </div>

      <div className="relative hidden md:block w-[44%]">
        <Image
          src={loginImageUrl}
          alt="AARVETHU — one trusted platform for your college journey"
          fill
          priority
          sizes="44vw"
          className="object-cover"
        />
      </div>
    </div>
  );
}

// LoginLegalFooter — the shared consent line for BOTH login modes
// (user-directed 2026-10-13). The fuller DPDP block ("Why we need this",
// anti-phishing line, rights + grievance footer) was removed by user request
// (2026-10-13); the consent microline remains. Links are Lumina/T.trust only.
//
// The "How we protect your data" link moved from /terms#privacy-notice to
// /privacy on 2026-10-13: the DPDP notice is now its own versioned, indexed
// document (081 added the `privacy` doc type), so the consent line can cite a
// real URL instead of an anchor inside another document.
function LoginLegalFooter() {
  return (
    <div className="mt-6 border-t pt-4" style={{ borderColor: C.border }}>
      <p className="text-[11px] leading-relaxed text-center" style={{ color: C.body }}>
        By continuing you agree to our{' '}
        <Link href="/terms" className="font-medium underline-offset-2 hover:underline" style={{ color: T.trust }}>
          Terms &amp; Conditions
        </Link>{' '}
        and{' '}
        <Link href="/refund-policy" className="font-medium underline-offset-2 hover:underline" style={{ color: T.trust }}>
          Refund Policy
        </Link>
        . We use your email, OTP/Google verification and basic device info only to
        verify you and prevent misuse.{' '}
        <Link href="/privacy" className="font-medium underline-offset-2 hover:underline" style={{ color: T.trust }}>
          How we protect your data
        </Link>
        .
      </p>
    </div>
  );
}
