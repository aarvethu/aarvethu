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
  return sha256Hex(code);
}

// sha256Hex is the shared hex SHA-256 used for OTP digests and for the hashed
// (never raw) email keys in the Valkey keyspace.
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

// signVerificationToken mints a short-lived, tamper-proof proof that a mailbox
// was verified for a specific purpose. Format: `<exp>.<hex hmac>` where the HMAC
// covers `email|purpose|exp` with the shared OTP_EMAIL_SECRET. The final form
// POST presents it; Go recomputes the same HMAC from the body's email + the
// expected purpose, so a token issued for one purpose can never be replayed for
// another (user-directed 2026-10-13, trust rule §3.4).
export function signVerificationToken(
  secret: string,
  email: string,
  purpose: string,
  ttlSeconds: number,
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${email.trim().toLowerCase()}|${purpose}|${exp}`;
  return `${exp}.${createHmac('sha256', secret).update(payload).digest('hex')}`;
}

// signBody returns the hex HMAC-SHA256 of a raw request body. The Go bridge
// recomputes it with the same OTP_EMAIL_SECRET and rejects a mismatch.
export function signBody(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}
