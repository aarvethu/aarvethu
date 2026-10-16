// POST /api/auth/email/verify/confirm
//
// Proof-only: consumes the code and returns a short-lived signed
// `verificationToken` bound to `email + purpose + expiry`. It mints NO session.
// The final form POST presents the token; Go recomputes the HMAC with the shared
// OTP_EMAIL_SECRET and rejects a missing/invalid token — the client can never
// simply claim "verified" (user-directed 2026-10-13, trust rule §3.4).
//
// Error contract matches the login verify route: invalid→401, expired→410,
// too_many→403, none→404.
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/otp/config';
import { hashOTP, signVerificationToken } from '@/lib/otp/crypto';
import { isEmail, isOtpCode, normalizeEmail } from '@/lib/otp/validator';
import { isVerifyPurpose } from '@/lib/otp/purposes';
import { isInstitutionalEmail, INSTITUTIONAL_EMAIL_MESSAGE, INSTITUTIONAL_EMAIL_CODE } from '@/lib/college-email';
import { consumeOTP, otpStoreBackend } from '@/lib/otp/otp-store';
import {
  limitAllShared,
  rateLimitHeaders,
  clientIP,
  devicePrefix,
  ipClass,
  strikeIncrement,
  strikeClear,
  type BucketSpec,
} from '@/lib/otp/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// The verificationToken is valid for 15 minutes — long enough to finish the form
// after verifying, short enough that a leaked token has limited value.
const VERIFICATION_TOKEN_TTL_SECONDS = 900;

// College identity purposes that must never be proven with a free-mail address
// (user-directed 2026-10-16). The representative purpose is intentionally
// absent — it names a person.
const COLLEGE_INSTITUTIONAL_PURPOSES = new Set<string>([
  'verify:college-login',
  'verify:college-official',
  'verify:college-profile-edit',
]);

const consumeMessages: Record<string, { status: number; error: string }> = {
  invalid: { status: 401, error: 'invalid OTP' },
  expired: { status: 410, error: 'this code has expired — request a new one' },
  too_many: { status: 403, error: 'too many incorrect attempts — request a new code' },
  none: { status: 404, error: 'no code was requested for this email' },
};

export async function POST(request: Request): Promise<NextResponse> {
  let payload: { email?: unknown; purpose?: unknown; otp?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  const cfg = getConfig();
  if (!isEmail(payload.email)) {
    return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
  }
  if (!isVerifyPurpose(payload.purpose)) {
    return NextResponse.json({ error: 'invalid purpose' }, { status: 400 });
  }
  if (!isOtpCode(payload.otp, cfg.length)) {
    return NextResponse.json({ error: 'OTP is required' }, { status: 400 });
  }
  const email = normalizeEmail(payload.email);
  const purpose = payload.purpose;

  // Institutional-email policy: never mint a proof token for a free-mail
  // address on a college identity purpose.
  if (COLLEGE_INSTITUTIONAL_PURPOSES.has(purpose) && !isInstitutionalEmail(email)) {
    console.warn(JSON.stringify({ event: 'otp_verify_confirm_college_freemail', purpose }));
    return NextResponse.json(
      { error: INSTITUTIONAL_EMAIL_MESSAGE, code: INSTITUTIONAL_EMAIL_CODE },
      { status: 403 },
    );
  }

  const ip = clientIP(request.headers);
  const device = devicePrefix(request.headers.get('X-Device-Hash'));

  const hash = hashOTP(email);
  const specs: BucketSpec[] = [
    { key: `vcon:ip:${ip}`, limit: 30, windowMs: 60_000 },
    { key: `vcon:em:${hash}`, limit: 10, windowMs: 60_000 },
    { key: `vcon:${purpose}:ip:${ip}`, limit: 20, windowMs: 60_000 },
  ];
  if (device) specs.push({ key: `vcon:dev:${device}`, limit: 20, windowMs: 60_000 });

  const limited = await limitAllShared(specs);
  if (!limited.allowed) {
    console.warn(
      JSON.stringify({ event: 'otp_verify_confirm_limited', purpose, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: rateLimitHeaders(limited, true) },
    );
  }

  const strikeKey = `strike:em:${hash}`;
  const backend = otpStoreBackend();

  let result;
  try {
    result = await consumeOTP(email, purpose, hashOTP(payload.otp), cfg.maxAttempts);
  } catch (err) {
    console.error('otp verify consume error:', err);
    return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }

  if (result !== 'ok') {
    await strikeIncrement(strikeKey, 600_000);
    console.warn(
      JSON.stringify({ event: 'otp_verify_confirm_failed', outcome: result, purpose, otp_store_backend: backend, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    const mapped = consumeMessages[result] || { status: 401, error: 'invalid OTP' };
    return NextResponse.json({ error: mapped.error }, { status: mapped.status, headers: rateLimitHeaders(limited) });
  }

  await strikeClear(strikeKey);

  if (!cfg.secret) {
    console.error('otp verify confirm error: OTP_EMAIL_SECRET is not configured');
    return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }
  const verificationToken = signVerificationToken(cfg.secret, email, purpose, VERIFICATION_TOKEN_TTL_SECONDS);

  console.info(
    JSON.stringify({ event: 'otp_verify_confirmed', purpose, otp_store_backend: backend }),
  );
  return NextResponse.json(
    { verified: true, verificationToken },
    { headers: rateLimitHeaders(limited) },
  );
}