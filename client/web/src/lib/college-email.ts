// college-email.ts — the single institutional-email policy for organisation
// identities (college, learning and career partners) (user-directed 2026-10-16).
//
// Before this file the only free-provider block was a 6-entry map buried in the
// support-only CreateCollegeAccount path (server/internal/admin/service.go), so
// the public /login, /partner and the OTP routes accepted a Gmail address as a
// "college". This module is the one web-side source of the exact-domain block;
// the Go mirror is server/internal/platform/collegeemail. It is a POLICY check,
// never DNS/MX — a college hosted on Google Workspace / Zoho Mail (e.g.
// user@sasc.edu.in) must stay allowed; only the provider's own domain
// (...@gmail.com, ...@zoho.com) is banned.
//
// It is shape-aware: a malformed address is rejected by lib/email.ts first, and
// isInstitutionalEmail returns false for it so a caller never treats garbage as
// "institutional".
//
// EXEMPT_COLLEGE_EMAILS is a deliberately narrow, user-directed per-address
// allowlist (2026-10-19): an exact address listed there bypasses the host block
// so a specific known account can use its provider mailbox. Prefer the domain
// rule; keep this set in lockstep with client/mobile/src/lib/college-email.ts
// and server/internal/platform/collegeemail.

import { isEmailShape } from './email.ts';

/**
 * FREE_MAIL_DOMAINS is the exact, lower-cased host blocklist (compared after
 * the final `@`). Copy-paste providers only — never a suffix test, so
 * `user@gmail.com.evil.com` is a different (allowed) domain.
 */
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

/**
 * EXEMPT_COLLEGE_EMAILS is the explicit per-address allowlist for the
 * institutional-email policy (user-directed exception, 2026-10-19). Exact
 * lower-cased full addresses listed here bypass the free-mail host block so a
 * specific known account can sign in with its provider address. Deliberately
 * narrow and auditable — prefer the domain policy where possible.
 */
export const EXEMPT_COLLEGE_EMAILS: ReadonlySet<string> = new Set([
  'ae989724@gmail.com',
]);

/** isExemptCollegeEmail reports whether the full address is explicitly allowed. */
export function isExemptCollegeEmail(value: unknown): boolean {
  return typeof value === 'string' && EXEMPT_COLLEGE_EMAILS.has(value.trim().toLowerCase());
}

/**
 * INSTITUTIONAL_EMAIL_MESSAGE is the full policy copy for the college login /
 * registration surface (one string, used by the login page and the OTP routes).
 */
export const INSTITUTIONAL_EMAIL_MESSAGE =
  "Please use your institution's official email address (Gmail, Yahoo, Outlook, Zoho and other free providers are not accepted for college accounts).";

/** Short inline variant for blur validation. */
export const INSTITUTIONAL_EMAIL_SHORT_MESSAGE =
  "Use your institution's official email domain.";

/**
 * ORGANISATION_EMAIL_MESSAGE is the same policy for the learning / career
 * partner tracks, where the entity is an organisation rather than a college.
 */
export const ORGANISATION_EMAIL_MESSAGE =
  "Please use your organisation's official email address (Gmail, Yahoo, Outlook, Zoho and other free providers are not accepted for partner accounts).";

/** Short inline variant for the learning / career tracks. */
export const ORGANISATION_EMAIL_SHORT_MESSAGE =
  "Use your organisation's official email domain.";

/** INSTITUTIONAL_EMAIL_CODE is the machine-readable discriminator clients map. */
export const INSTITUTIONAL_EMAIL_CODE = 'INSTITUTIONAL_EMAIL_REQUIRED';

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
 * as free-mail, so every caller inherits the exception.
 */
export function isFreeMailDomain(value: unknown): boolean {
  if (isExemptCollegeEmail(value)) return false;
  return FREE_MAIL_DOMAINS.has(emailDomain(value));
}

/**
 * isInstitutionalEmail reports whether `value` is a well-shaped address whose
 * domain is NOT a free-mail provider.
 */
export function isInstitutionalEmail(value: unknown): boolean {
  return isEmailShape(value) && !isFreeMailDomain(value);
}