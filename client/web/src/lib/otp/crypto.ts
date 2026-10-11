// crypto.ts — OTP code generation, hashing and bridge signing.
//
// Ported from the retired server policy (server/internal/handlers/auth.go /
// otp_service.go): a cryptographically-random numeric code, a SHA-256 hex digest
// for storage (short-lived + single-use, so a plain digest is sufficient), and
// an HMAC-SHA256 signature that authenticates the Vercel → Go session-mint
// bridge.

import { createHmac, createHash, randomInt } from 'crypto';

// randomDigits returns n cryptographically-random decimal digits.
export function randomDigits(n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) out += String(randomInt(0, 10));
  return out;
}

// hashOTP returns the hex SHA-256 of a code.
export function hashOTP(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

// signBody returns the hex HMAC-SHA256 of a raw request body. The Go bridge
// recomputes it with the same OTP_EMAIL_SECRET and rejects a mismatch.
export function signBody(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}
