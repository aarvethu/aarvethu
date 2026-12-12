// qa-accounts.ts — visual-QA account allowlist (user-directed 2026-12-06).
//
// In production the global OTP mock stays off. When
// NEXT_PUBLIC_QA_TEST_ACCOUNTS_ENABLED=true the fixed dev OTP is accepted for
// these five seeded accounts ONLY (and the Go bridge re-checks the same list
// server-side). Keep in sync with server/internal/platform/qaaccounts and
// server/scripts/seed_dev_roles.sql.

export const QA_TEST_ACCOUNTS = [
  'student.test@aarvethu.local',
  'guide.test@aarvethu.local',
  'registrar@testcollege.edu.in',
  'support.test@aarvethu.local',
  'admin.test@aarvethu.local',
] as const;

export const QA_TEST_PHONES = ['9000000001', '9000000002', '9000000003'] as const;

export const QA_TEST_OTP = '123456';

export function isQaTestEmail(email: string): boolean {
  return (QA_TEST_ACCOUNTS as readonly string[]).includes(email.trim().toLowerCase());
}

// isUnmailableAddress reports whether an address can never be delivered by any
// provider (user-directed 2026-12-08). RFC 6762 reserves `.local` for
// link-local mDNS names, so Gmail (and every other public relay) refuses them
// outright — which is why mailing an allowlisted `@aarvethu.local` QA account
// could only ever produce a 502. Such an address must take the store-only QA
// path or be refused with a named reason, never handed to Nodemailer.
export function isUnmailableAddress(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return isQaTestEmail(normalized) || normalized.endsWith('.local');
}

export function normalizeQaPhone(phone: string): string {
  let digits = phone.replace(/[\s\-()]/g, '').trim();
  if (digits.startsWith('+')) digits = digits.slice(1);
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return digits;
}

export function isQaTestPhone(phone: string): boolean {
  return (QA_TEST_PHONES as readonly string[]).includes(normalizeQaPhone(phone));
}
