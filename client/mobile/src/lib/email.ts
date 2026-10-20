// email.ts — mobile copy of the web's single email-shape rule (user-directed
// 2026-10-13). The mobile app has no bundler alias into client/web, so the rule
// is mirrored here; keep it in lockstep with client/web/src/lib/email.ts.

/** The one inline error copy for a malformed address — mirrors web's
 * INVALID_EMAIL_MESSAGE so the two clients never render different copy. */
export const INVALID_EMAIL_MESSAGE = 'Please enter a valid email';

const LOCAL_CHARS_RE = /^[A-Za-z0-9._%+-]+$/;
const DOMAIN_LABEL_RE = /^[A-Za-z0-9-]+$/;
const TLD_RE = /^[A-Za-z]{2,}$/;

/** isEmailShape reports whether `value` looks like `local@domain.tld`. */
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

  return TLD_RE.test(labels[labels.length - 1]);
}

/** emailError returns '' when the value is empty (unless `required`), '' when it
 * is a valid shape, and the shared inline message otherwise. Export parity with
 * client/web/src/lib/email.ts. Callers render the returned string inline on blur. */
export function emailError(value: string, required = false): string {
  const email = (value ?? '').trim();
  if (!email) return required ? INVALID_EMAIL_MESSAGE : '';
  return isEmailShape(email) ? '' : INVALID_EMAIL_MESSAGE;
}

/** normalizeEmail lower-cases and trims an address for storage/comparison. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}