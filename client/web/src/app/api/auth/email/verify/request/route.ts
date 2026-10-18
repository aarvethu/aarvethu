// POST /api/auth/email/verify/request
//
// Proof-only email verification for forms that must show mailbox ownership
// WITHOUT minting a session (guide registration on /partner, college
// registration, the anonymous "Ask a Guide" landing capture). The login OTP
// routes (/api/auth/email/otp/*) are untouched: they still mint a session and
// are keyed by role. Here the code is keyed by one of VERIFY_PURPOSES, so a code
// mailed for one form can never be replayed against another (user-directed
// 2026-10-13).
//
// Lifecycle: generate → store (Valkey or DB) → mail. Never reveals whether an
// address exists — it always attempts delivery.
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/otp/config';
import { randomDigits, hashOTP } from '@/lib/otp/crypto';
import { isEmail, normalizeEmail } from '@/lib/otp/validator';
import { isVerifyPurpose } from '@/lib/otp/purposes';
import { isInstitutionalEmail, INSTITUTIONAL_EMAIL_MESSAGE, INSTITUTIONAL_EMAIL_CODE } from '@/lib/college-email';
import { storeOTP, otpStoreBackend } from '@/lib/otp/otp-store';
import { sendOTP } from '@/lib/otp/mailer';
import { otpEmailHtml, otpEmailText, VERIFY_SUBJECT } from '@/lib/otp/template';
import {
  limitAllShared,
  rateLimitHeaders,
  clientIP,
  devicePrefix,
  ipClass,
  type BucketSpec,
} from '@/lib/otp/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// College identity purposes that must never be proven with a free-mail address
// (user-directed 2026-10-16). The representative purpose is intentionally
// absent — it names a person. The guide/landing/partner/staff purposes stay
// free-mail friendly.
const COLLEGE_INSTITUTIONAL_PURPOSES = new Set<string>([
  'verify:college-login',
  'verify:college-official',
  'verify:college-profile-edit',
]);

export async function POST(request: Request): Promise<NextResponse> {
  let payload: { email?: unknown; purpose?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  if (!isEmail(payload.email)) {
    return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
  }
  if (!isVerifyPurpose(payload.purpose)) {
    return NextResponse.json({ error: 'invalid purpose' }, { status: 400 });
  }
  const email = normalizeEmail(payload.email);
  const purpose = payload.purpose;

  // Institutional-email policy: no free-mail address may be proven for a
  // college identity purpose. Blocks before store/send.
  if (COLLEGE_INSTITUTIONAL_PURPOSES.has(purpose) && !isInstitutionalEmail(email)) {
    console.warn(JSON.stringify({ event: 'otp_verify_request_college_freemail', purpose }));
    return NextResponse.json(
      { error: INSTITUTIONAL_EMAIL_MESSAGE, code: INSTITUTIONAL_EMAIL_CODE },
      { status: 403 },
    );
  }

  const ip = clientIP(request.headers);
  const device = devicePrefix(request.headers.get('X-Device-Hash'));

  // Layered OWASP triple, scoped by purpose so one form's budget never spends
  // another's. The strike counter (set on a failed confirm) tightens resends.
  const hash = hashOTP(email);
  const specs: BucketSpec[] = [
    { key: `vreq:ip:${ip}`, limit: 20, windowMs: 60_000 },
    { key: `vreq:em:${hash}`, limit: 5, windowMs: 60_000 },
    { key: `vreq:${purpose}:ip:${ip}`, limit: 10, windowMs: 60_000 },
  ];
  if (device) specs.push({ key: `vreq:dev:${device}`, limit: 30, windowMs: 60_000 });

  const limited = await limitAllShared(specs);
  if (!limited.allowed) {
    console.warn(
      JSON.stringify({ event: 'otp_verify_request_limited', purpose, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: rateLimitHeaders(limited, true) },
    );
  }

  const cfg = getConfig();
  const code = randomDigits(cfg.length);

  let result;
  try {
    result = await storeOTP(email, purpose, hashOTP(code), cfg.ttlMinutes * 60, cfg.resendCooldownSeconds);
  } catch (err) {
    console.error('otp verify store error:', err);
    return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }

  if (result === 'cooldown') {
    return NextResponse.json(
      { error: 'please wait before requesting another code' },
      { status: 429, headers: { 'Retry-After': String(cfg.resendCooldownSeconds) } },
    );
  }

  try {
    await sendOTP(email, VERIFY_SUBJECT, otpEmailHtml(code, cfg.ttlMinutes), otpEmailText(code, cfg.ttlMinutes));
  } catch (err) {
    console.error('otp verify send error:', err);
    return NextResponse.json({ error: 'Could not send the code. Please try again.' }, { status: 502 });
  }

  console.info(
    JSON.stringify({ event: 'otp_verify_request_sent', purpose, otp_store_backend: otpStoreBackend() }),
  );
  return NextResponse.json({ status: 'sent' }, { headers: rateLimitHeaders(limited) });
}