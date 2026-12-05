// otp-store.ts — the single store selector used by the route handlers
// (user-directed 2026-10-13).
//
// `OTP_STORE_BACKEND` (or the mere presence of OTP_VALKEY_URL) selects Valkey;
// otherwise the retained platform.email_otps adapter is used. Both adapters
// share the exact same signatures and outcome strings, so a rollback is an env
// flip with no code change. When Valkey is selected but misconfigured or
// unreachable the adapter throws — the route returns the friendly 5xx path; it
// never silently falls back to the DB (which would risk split-brain codes).

import { getConfig, type OtpBackend } from './config';
import {
  storeOTP as dbStoreOTP,
  consumeOTP as dbConsumeOTP,
  type OtpStoreResult,
  type OtpConsumeResult,
} from './store';
import { storeOTP as valkeyStoreOTP, consumeOTP as valkeyConsumeOTP } from './valkey-store';

export type { OtpStoreResult, OtpConsumeResult };

/** otpStoreBackend reports the active backend for structured logging/health. */
export function otpStoreBackend(): OtpBackend {
  return getConfig().backend;
}

export function storeOTP(
  email: string,
  purpose: string,
  otpHash: string,
  ttlSeconds: number,
  cooldownSeconds: number,
): Promise<OtpStoreResult> {
  return getConfig().backend === 'valkey'
    ? valkeyStoreOTP(email, purpose, otpHash, ttlSeconds, cooldownSeconds)
    : dbStoreOTP(email, purpose, otpHash, ttlSeconds, cooldownSeconds);
}

export function consumeOTP(
  email: string,
  purpose: string,
  otpHash: string,
  maxAttempts: number,
): Promise<OtpConsumeResult> {
  return getConfig().backend === 'valkey'
    ? valkeyConsumeOTP(email, purpose, otpHash, maxAttempts)
    : dbConsumeOTP(email, purpose, otpHash, maxAttempts);
}