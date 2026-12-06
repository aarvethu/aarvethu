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
export function qaTestAccountsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED === 'true';
}
