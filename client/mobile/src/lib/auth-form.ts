/** auth-form.ts — pure form helpers for the student auth surfaces (login,
 * verify-mobile). Kept free of React so they can be unit-tested and shared.
 * Mirror of client/web login copy where the flows overlap; the mobile student
 * login is Google-first (user-directed 2026-10-25, supersedes the earlier
 * email→OTP-only decision). */
import {GatewayError} from './transports/gatewayTransport';

/** Server-owned OTP length. The web mirrors it from NEXT_PUBLIC_OTP_LENGTH
 * (default 6); the mobile client has no per-build env for it, so it pins the
 * same default the Vercel verify handler validates. */
export const OTP_LENGTH = 6;

/** MOBILE_RE — Indian 10-digit mobile starting 6–9 (web /verify-mobile parity). */
export const MOBILE_RE = /^[6-9]\d{9}$/;

export const INVALID_MOBILE_MESSAGE = 'Enter a valid 10-digit Indian mobile number';

/** Human labels for the post-credential ROLE_MISMATCH hint (Go `actualRole`). */
const ROLE_LABELS: Record<string, string> = {
  student: 'student',
  guide: 'guide',
  college: 'college partner',
  admin: 'administrator',
  support: 'support',
};

/** sanitizeDigits keeps only digits and caps the length (web strips /\D/g and
 * slices). Applied on every keystroke so a phone-pad paste can never overflow. */
export function sanitizeDigits(value: string, max: number): string {
  return String(value ?? '').replace(/\D/g, '').slice(0, max);
}

/** mobileError mirrors web's inline error: '' when empty (unless required),
 * '' for a valid number, shared copy otherwise. */
export function mobileError(value: string, required = false): string {
  const mobile = String(value ?? '').trim();
  if (!mobile) return required ? INVALID_MOBILE_MESSAGE : '';
  return MOBILE_RE.test(mobile) ? '' : INVALID_MOBILE_MESSAGE;
}

/** authErrorMessage maps transport failures to the same friendly copy the web
 * login screens show (transport-unavailable / rate-limit / server 5xx) while
 * surfacing validated field messages verbatim. Non-transport errors keep their
 * original message so the server's authoritative copy wins. */
export function authErrorMessage(error: unknown, fallback = 'Please try again'): string {
  if (error instanceof GatewayError) {
    // The app is student-only: a Google account registered under another role
    // cannot mint a student session. Name the role and send the user to the web.
    if (error.code === 'ROLE_MISMATCH' && error.actualRole) {
      const role = ROLE_LABELS[error.actualRole] || error.actualRole;
      return `This Google account is registered as a ${role}. Use the ${role} portal on the web.`;
    }
    if (error.status === 429) return 'Too many requests — please wait a moment and try again.';
    if (error.status === 503) return 'The service is unavailable. Check your connection and try again.';
    if (error.status >= 500) return 'Something went wrong on our side. Reference: ' + (error.message || 'ERR');
    return error.message || fallback;
  }
  if (typeof error === 'object' && error !== null && (error as {name?: string}).name === 'AbortError') {
    return 'The service took too long to respond. Please try again.';
  }
  if (error instanceof Error) return error.message || fallback;
  return fallback;
}