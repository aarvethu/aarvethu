// dev-mode.ts — local-development email-OTP bypass (user-directed 2026-12-05).
//
// Purpose: let a developer sign in as a seeded student/guide/college/staff
// account with email + OTP_DEV_CODE without SMTP or Valkey locally.
//
// Gating: active ONLY in a non-production Next.js runtime. `next dev` sets
// NODE_ENV=development; `next build` / `next start` (and every deployed bundle)
// set production, so this module can never serve the bypass in production. An
// explicit OTP_MOCK_ENABLED=false also disables it in development.
//
// It never touches the OTP store: the request handler answers with the dev code
// and the verify handler accepts it without consuming a stored code.

export function isDevOtpEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (process.env.OTP_MOCK_ENABLED === 'false') return false;
  if (process.env.NEXT_PUBLIC_OTP_MOCK_ENABLED === 'false') return false;
  return true;
}

export function devOtpCode(): string {
  return process.env.OTP_DEV_CODE || process.env.NEXT_PUBLIC_OTP_DEV_CODE || '123456';
}

// Visual-QA allowlist switch (user-directed 2026-12-06). Unlike isDevOtpEnabled
// this is NOT gated on NODE_ENV: it exists precisely so the five seeded QA
// accounts can sign in on a production deployment. It grants the fixed code to
// nothing but the hardcoded allowlist in lib/otp/qa-accounts.ts, and the Go
// bridge re-checks the same list before minting a session.
// Browser-safe check: NEXT_PUBLIC_* is inlined at build time, which is the only
// signal a client component (login page, auth-context) can see.
export function qaTestAccountsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED === 'true';
}

// Server-side check for the /api/auth/email/otp/* handlers. The unprefixed
// QA_TEST_ACCOUNTS_ENABLED is read at request time (same name the Go API uses),
// so flipping it in the Vercel dashboard takes effect without a rebuild — a
// NEXT_PUBLIC_* flip after a deploy does not, because Next inlines it into the
// bundle at build time (2026-12-06: that gap sent an allowlisted @aarvethu.local
// QA login to Gmail SMTP, which cannot deliver a .local address anyway).
export function qaTestAccountsServerEnabled(): boolean {
  return process.env.QA_TEST_ACCOUNTS_ENABLED === 'true' || qaTestAccountsEnabled();
}
