// college-email.ts — mobile copy of the web's institutional-email policy
// (user-directed 2026-10-16). The mobile app has no bundler alias into
// client/web, so the rule is mirrored here; keep it in lockstep with
// client/web/src/lib/college-email.ts and the Go
// server/internal/platform/collegeemail package.

import { isEmailShape } from './email';

/** Exact, lower-cased host blocklist (compared after the final `@`). */
export const FREE_MAIL_DOMAINS: ReadonlySet<string> = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.in',
  'yahoo.co.in',
  'yahoo.co.uk',
  'outlook.com',
  'outlook.in',
  'hotmail.com',
  'live.com',
  'live.in',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'rediffmail.com',
  'zoho.com',
  'zohomail.com',
  'protonmail.com',
  'proton.me',
  'tutanota.com',
  'tutanota.de',
  'yandex.com',
  'yandex.ru',
  'aol.com',
  'gmx.com',
  'gmx.de',
  'mail.com',
  'inbox.com',
  'yeah.net',
]);

/** Full policy copy for a college identity. */
export const INSTITUTIONAL_EMAIL_MESSAGE =
  "Please use your institution's official email address (Gmail, Yahoo, Outlook, Zoho and other free providers are not accepted for college accounts).";

/**
 * EXEMPT_COLLEGE_EMAILS is the explicit per-address allowlist for the
 * institutional-email policy (user-directed exception, 2026-10-19). Exact
 * lower-cased full addresses listed here bypass the free-mail host block.
 * Keep in lockstep with client/web/src/lib/college-email.ts and the Go
 * server/internal/platform/collegeemail package.
 */
export const EXEMPT_COLLEGE_EMAILS: ReadonlySet<string> = new Set([
  'ae989724@gmail.com',
]);

/** isExemptCollegeEmail reports whether the full address is explicitly allowed. */
export function isExemptCollegeEmail(value: unknown): boolean {
  return typeof value === 'string' && EXEMPT_COLLEGE_EMAILS.has(value.trim().toLowerCase());
}

/** Short inline variant for blur validation. */
export const INSTITUTIONAL_EMAIL_SHORT_MESSAGE =
  "Use your institution's official email domain.";

/** emailDomain returns the lower-cased host after the final `@`, or ''. */
export function emailDomain(value: unknown): string {
  if (typeof value !== 'string') return '';
  const at = value.lastIndexOf('@');
  if (at < 0 || at === value.length - 1) return '';
  return value.slice(at + 1).trim().toLowerCase();
}

/**
 * isFreeMailDomain reports whether `value` is hosted on a blocked provider.
 * An explicitly exempted full address (EXEMPT_COLLEGE_EMAILS) is never treated
 * as free-mail.
 */
export function isFreeMailDomain(value: unknown): boolean {
  if (isExemptCollegeEmail(value)) return false;
  return FREE_MAIL_DOMAINS.has(emailDomain(value));
}

/** isInstitutionalEmail reports a well-shaped address on a non-blocked host. */
export function isInstitutionalEmail(value: unknown): boolean {
  return isEmailShape(value) && !isFreeMailDomain(value);
}