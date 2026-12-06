// POST /api/auth/email/otp/request
//
// Generates, stores and emails a one-time code for the given email + role. This
// route handler lives in the web client (Vercel) and takes precedence over the
// next.config.js /api/:path* rewrite to the Go API. Never reveals whether a
// guide/college email exists — it always attempts delivery.
//
// NOTE (2026-10-12): the web Student tab now uses Google GIS, but role='student' is
// intentionally still served here because the mobile app keeps the email-OTP
// flow (Option A). Do not reject student here — it would break mobile login.
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/otp/config';
import { randomDigits, hashOTP } from '@/lib/otp/crypto';
import { isEmail, isRole, normalizeEmail } from '@/lib/otp/validator';
import { isInstitutionalEmail, INSTITUTIONAL_EMAIL_MESSAGE, INSTITUTIONAL_EMAIL_CODE } from '@/lib/college-email';
import { isRegisteredCollegeEmail } from '@/lib/otp/college-guard';
import { storeOTP, otpStoreBackend } from '@/lib/otp/otp-store';
import { isDevOtpEnabled, devOtpCode, qaTestAccountsServerEnabled } from '@/lib/otp/dev-mode';
import { isQaTestEmail } from '@/lib/otp/qa-accounts';
import { sendOTP } from '@/lib/otp/mailer';
import { otpEmailHtml, otpEmailText, OTP_SUBJECT } from '@/lib/otp/template';
import {
  limitAllShared,
  rateLimitHeaders,
  clientIP,
  devicePrefix,
  ipClass,
  strikeCount,
  type BucketSpec,
} from '@/lib/otp/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  let payload: { email?: unknown; role?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  if (!isEmail(payload.email)) {
    return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
  }
  if (!isRole(payload.role)) {
    return NextResponse.json({ error: 'invalid role' }, { status: 400 });
  }
  const email = normalizeEmail(payload.email);
  const role = payload.role;

  const ip = clientIP(request.headers);
  const device = devicePrefix(request.headers.get('X-Device-Hash'));

  // Layered OWASP triple: per-IP ∧ per-email ∧ per-device (when disclosed).
  // A mailbox with recent failed verifications (strike counter, set by the
  // verify handler) is stepped up to a 3-per-10-minutes budget. Never a hard
  // lockout — the account itself is never disabled. The strike key hashes the
  // email so no raw PII reaches the shared Valkey keyspace.
  const strikeKey = `strike:em:${hashOTP(email)}`;
  const strikes = await strikeCount(strikeKey);
  const specs: BucketSpec[] = [
    { key: `req:ip:${ip}`, limit: 20, windowMs: 60_000 },
    { key: `req:em:${hashOTP(email)}`, limit: strikes >= 3 ? 3 : 5, windowMs: strikes >= 3 ? 600_000 : 60_000 },
  ];
  if (device) specs.push({ key: `req:dev:${device}`, limit: 30, windowMs: 60_000 });

  const limited = await limitAllShared(specs);
  if (!limited.allowed) {
    console.warn(
      JSON.stringify({ event: 'otp_request_limited', role, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: rateLimitHeaders(limited, true) },
    );
  }

  // Institutional-email policy (user-directed 2026-10-16): a college identity
  // may not use a free-mail provider. Existing free-mail colleges are
  // grandfathered (the probe reports them registered); an unknown free-mail
  // address is refused here, BEFORE any code is generated/stored/mailed.
  if (role === 'college' && !isInstitutionalEmail(email)) {
    const registered = await isRegisteredCollegeEmail(email);
    if (registered === false) {
      console.warn(
        JSON.stringify({ event: 'otp_request_college_freemail', ip_class: ipClass(ip) }),
      );
      return NextResponse.json(
        { error: INSTITUTIONAL_EMAIL_MESSAGE, code: INSTITUTIONAL_EMAIL_CODE },
        { status: 403 },
      );
    }
  }

  // Local development only (NODE_ENV !== production): answer with the fixed dev
  // code instead of storing + mailing a random one, so a seeded account can log
  // in without SMTP or Valkey. Never reachable from a production build.
  if (isDevOtpEnabled()) {
    console.warn(JSON.stringify({ event: 'otp_request_dev_bypass', role, ip_class: ipClass(ip) }));
    return NextResponse.json({ status: 'sent', dev: true, dev_code: devOtpCode() });
  }

  // Visual-QA allowlist (user-directed 2026-12-06): an allowlisted QA mailbox
  // gets no SMTP call at all — the verify handler accepts the fixed code. Any
  // other address still goes through generation + delivery.
  if (qaTestAccountsServerEnabled() && isQaTestEmail(email)) {
    console.warn(JSON.stringify({ event: 'otp_request_qa_skip_send', role, ip_class: ipClass(ip) }));
    return NextResponse.json({ status: 'sent', qa: true });
  }

  const cfg = getConfig();
  const backend = otpStoreBackend();
  const code = randomDigits(cfg.length);

  let result;
  try {
    result = await storeOTP(
      email,
      role,
      hashOTP(code),
      cfg.ttlMinutes * 60,
      cfg.resendCooldownSeconds,
    );
  } catch (err) {
    console.error('otp store error:', err);
    return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }

  if (result === 'cooldown') {
    return NextResponse.json(
      { error: 'please wait before requesting another code' },
      { status: 429, headers: { 'Retry-After': String(cfg.resendCooldownSeconds) } },
    );
  }

  try {
    await sendOTP(email, OTP_SUBJECT, otpEmailHtml(code, cfg.ttlMinutes), otpEmailText(code, cfg.ttlMinutes));
  } catch (err) {
    console.error('otp send error:', err);
    return NextResponse.json(
      { error: 'Could not send the code. Please try again.' },
      { status: 502 },
    );
  }

  // PII-free telemetry: backend + result only (never the email or code).
  console.info(JSON.stringify({ event: 'otp_request_sent', role, otp_store_backend: backend }));
  return NextResponse.json({ status: 'sent' }, { headers: rateLimitHeaders(limited) });
}
