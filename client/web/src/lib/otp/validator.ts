// validator.ts — pure request-shape checks for the OTP routes. No I/O, so it
// is unit-testable without SMTP or a database.

import { OTP_ROLES, type OtpRole } from './config';

const EMAIL_RE = /^[^@]+@[^@]+\.[^@]+$/;

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && EMAIL_RE.test(value.trim());
}

export function isRole(value: unknown): value is OtpRole {
  return typeof value === 'string' && (OTP_ROLES as readonly string[]).includes(value);
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

// isOtpCode checks the submitted code matches the configured digit length.
export function isOtpCode(value: unknown, length: number): value is string {
  return typeof value === 'string' && new RegExp(`^\\d{${length}}$`).test(value);
}
