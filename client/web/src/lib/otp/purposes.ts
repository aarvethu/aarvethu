// purposes.ts — the allowlist of proof-only email-verification purposes
// (user-directed 2026-10-13).
//
// Login OTP (the /api/auth/email/otp/* routes) mints a session and is keyed by
// role. Form-verify OTP (the /api/auth/email/verify/* routes) proves mailbox
// ownership WITHOUT minting a session and is keyed by one of these purposes, so
// a code mailed for one form can never be replayed against another. Go enforces
// the same strings when it HMAC-verifies the returned verificationToken.

export const VERIFY_PURPOSES = [
  'verify:guide-register',
  'verify:college-login',
  'verify:college-official',
  'verify:college-rep',
  'verify:landing',
  'verify:staff-create',
] as const;

export type VerifyPurpose = (typeof VERIFY_PURPOSES)[number];

export function isVerifyPurpose(value: unknown): value is VerifyPurpose {
  return typeof value === 'string' && (VERIFY_PURPOSES as readonly string[]).includes(value);
}