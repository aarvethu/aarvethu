// validator.ts — pure request-shape checks for the OTP routes. No I/O, so it
// is unit-testable without SMTP or a database.
//
// The email shape lives in lib/email.ts (single rule shared by the UI and every
// route handler, user-directed 2026-10-13); isEmail is kept as a thin wrapper so
// existing callers do not change.

import { OTP_ROLES, type OtpRole } from './config';
import { isEmailShape, normalizeEmail } from '../email';

export { normalizeEmail };

export function isEmail(value: unknown): value is string {
  return isEmailShape(value);
}

export function isRole(value: unknown): value is OtpRole {
  return typeof value === 'string' && (OTP_ROLES as readonly string[]).includes(value);
}

// isOtpCode checks the submitted code matches the configured digit length.
export function isOtpCode(value: unknown, length: number): value is string {
  return typeof value === 'string' && new RegExp(`^\\d{${length}}$`).test(value);
}
