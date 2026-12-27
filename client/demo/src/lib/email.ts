// email.ts — the single email-shape rule shared by the UI and the server route
// handlers (user-directed 2026-10-13).
//
// Before this file there were six copy-pasted `/^[^@]+@[^@]+\.[^@]+$/` checks
// scattered across the login, guide-registration, partner-registration, ask-a-guide
// and staff-login surfaces. That regex accepts `a@.com`, `a@b.c`, `test@gmail`
// and trailing dots. This is the one place the shape is defined: a strict
// `local@domain.tld` check (local ≤ 64, total ≤ 254, no leading/trailing
// `.`/`-`, domain labels valid, TLD ≥ 2 alpha, exactly one `@`).
//
// It is a SHAPE check — never an MX/DNS lookup. A client-side DNS probe would
// add latency, leak the address, and reject legitimate corporate domains; the
// server keeps the authoritative mailbox proof (the OTP). The route handlers
// import this same module so client and server never disagree.

/** The one inline error copy for a malformed address (Lumina inline error). */
export const INVALID_EMAIL_MESSAGE = 'Please enter a valid email';

const LOCAL_CHARS_RE = /^[A-Za-z0-9._%+-]+$/;
const DOMAIN_LABEL_RE = /^[A-Za-z0-9-]+$/;
const TLD_RE = /^[A-Za-z]{2,}$/;

/**
 * isEmailShape reports whether `value` looks like `local@domain.tld`.
 * Non-strings are rejected; the value is trimmed first.
 */
export function isEmailShape(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const email = value.trim();
  if (email.length < 3 || email.length > 254) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (!local || local.length > 64) return false;
  if (!LOCAL_CHARS_RE.test(local)) return false;
  if (local.startsWith('.') || local.endsWith('.')) return false;
  if (local.startsWith('-') || local.endsWith('-')) return false;
  if (local.includes('..')) return false;

  if (!domain || domain.length > 253) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (label.length < 1 || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
    if (!DOMAIN_LABEL_RE.test(label)) return false;
  }

  const tld = labels[labels.length - 1];
  if (!TLD_RE.test(tld)) return false;

  return true;
}

/**
 * emailError returns '' when the value is empty (unless `required`), '' when it
 * is a valid shape, and the shared inline message otherwise. Callers render the
 * returned string in an inline Lumina error slot on blur.
 */
export function emailError(value: string, required = false): string {
  const email = (value ?? '').trim();
  if (!email) return required ? INVALID_EMAIL_MESSAGE : '';
  return isEmailShape(email) ? '' : INVALID_EMAIL_MESSAGE;
}

/** normalizeEmail lower-cases and trims an address for storage/comparison. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}