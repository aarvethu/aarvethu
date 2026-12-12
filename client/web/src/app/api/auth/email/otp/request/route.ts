// POST /api/auth/email/otp/request
//
// Generates, stores and emails a one-time code for the given email + role. This
// route handler lives in the web client (Vercel) and takes precedence over the
// next.config.js /api/:path* rewrite to the Go API. Never reveals whether a
// guide/college email exists — it always attempts delivery, except for the five
// allowlisted visual-QA accounts, which are stored, never mailed (see below).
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
import { isQaTestEmail, isUnmailableAddress, QA_TEST_OTP } from '@/lib/otp/qa-accounts';
import { envReport } from '@/lib/otp/env-report';
import { sendOTP, toSmtpError } from '@/lib/otp/mailer';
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

  const cfg = getConfig();
  const backend = otpStoreBackend();

  // Visual-QA allowlist (user-directed 2026-12-06): an allowlisted QA mailbox
  // never reaches Nodemailer. Gmail cannot deliver to @aarvethu.local at all, so
  // the send used to crash this handler with a 502 on the login screen; instead
  // the fixed QA code is written straight into the OTP store and the handler
  // answers 200 immediately. The verify handler accepts QA_TEST_OTP on its own,
  // so even a failed store write still lets the account in.
  if (qaTestAccountsServerEnabled() && isQaTestEmail(email)) {
    await seedQaOtp(email, role);
    console.warn(
      JSON.stringify({
        event: 'otp_request_qa_skip_send',
        role,
        otp_store_backend: backend,
        ip_class: ipClass(ip),
      }),
    );
    return NextResponse.json({ status: 'sent', qa: true }, { headers: rateLimitHeaders(limited) });
  }

  // A QA mailbox — or any @aarvethu.local address — can never be delivered: RFC
  // 6762 reserves `.local`, and Gmail refuses it outright. Reaching here means
  // the QA flag is off on THIS deployment (Vercel scopes env per environment, so
  // a Preview deployment sees only the Preview values), so name the switch and
  // the deployment's missing variables instead of handing the address to a
  // transport that can only answer 502.
  if (isUnmailableAddress(email)) {
    const report = envReport();
    console.warn(
      JSON.stringify({
        event: 'otp_request_qa_flag_off',
        role,
        vercel_env: report.vercel_env,
        missing: report.missing,
        ip_class: ipClass(ip),
      }),
    );
    return NextResponse.json(
      {
        error: 'QA sign-in is switched off on this deployment.',
        code: 'QA_FLAG_OFF',
        vercel_env: report.vercel_env,
        commit: report.commit,
        missing: report.missing,
      },
      { status: 503, headers: rateLimitHeaders(limited) },
    );
  }

  // Configuration pre-flight (user-directed 2026-12-08): a deployment that is
  // missing its OTP env must name the variable instead of writing a row and then
  // failing inside Nodemailer with an opaque 502 the client masks anyway.
  if (backend === 'valkey' ? !cfg.valkey.url : !cfg.storeDsn) {
    const missing = [backend === 'valkey' ? 'OTP_VALKEY_URL' : 'OTP_STORE_DSN'];
    console.error(
      JSON.stringify({ event: 'otp_request_config_missing', code: 'OTP_STORE_NOT_CONFIGURED', missing }),
    );
    return NextResponse.json(
      {
        error: 'Email sign-in is not configured on this deployment.',
        code: 'OTP_STORE_NOT_CONFIGURED',
        missing,
      },
      { status: 503, headers: rateLimitHeaders(limited) },
    );
  }
  if (!cfg.smtp.host || !cfg.smtp.user || !cfg.smtp.pass) {
    const missing = [
      ...(!cfg.smtp.host ? ['SMTP_HOST'] : []),
      ...(!cfg.smtp.user ? ['SMTP_USERNAME'] : []),
      ...(!cfg.smtp.pass ? ['SMTP_PASSWORD'] : []),
    ];
    console.error(
      JSON.stringify({ event: 'otp_request_config_missing', code: 'SMTP_NOT_CONFIGURED', missing }),
    );
    return NextResponse.json(
      {
        error: 'Email delivery is not configured on this deployment.',
        code: 'SMTP_NOT_CONFIGURED',
        missing,
      },
      { status: 503, headers: rateLimitHeaders(limited) },
    );
  }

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
    // Structured and actionable instead of an unhandled 502: the caller gets a
    // stable code, the logs get the classified cause (never the address or the
    // code). A delivery failure stays 502 (bad upstream); a missing SMTP
    // configuration is 503 — retrying cannot fix it, an operator must.
    const failure = toSmtpError(err);
    console.error(
      JSON.stringify({
        event: 'otp_request_send_failed',
        code: failure.code,
        smtp_code: failure.smtpCode ?? null,
        role,
        otp_store_backend: backend,
      }),
    );
    return NextResponse.json(
      {
        error: smtpFailureMessage(failure.code),
        code: failure.code,
        retryable: failure.code !== 'SMTP_NOT_CONFIGURED',
      },
      {
        status: failure.code === 'SMTP_NOT_CONFIGURED' ? 503 : 502,
        headers: rateLimitHeaders(limited),
      },
    );
  }

  // PII-free telemetry: backend + result only (never the email or code).
  console.info(JSON.stringify({ event: 'otp_request_sent', role, otp_store_backend: backend }));
  return NextResponse.json({ status: 'sent' }, { headers: rateLimitHeaders(limited) });
}

// seedQaOtp writes the fixed QA code into the OTP store so the normal verify
// path works for an allowlisted account without any mail. Best-effort by design:
// an allowlisted login must never fail because Valkey/Postgres is unreachable —
// the verify handler accepts QA_TEST_OTP on its own. A zero cooldown always
// refreshes the record instead of reporting 'cooldown' for a code nobody mailed.
async function seedQaOtp(email: string, role: string): Promise<void> {
  const cfg = getConfig();
  try {
    await storeOTP(email, role, hashOTP(QA_TEST_OTP), cfg.ttlMinutes * 60, 0);
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: 'otp_request_qa_store_failed',
        reason: err instanceof Error ? err.name : 'unknown',
      }),
    );
  }
}

// smtpFailureMessage is the user-facing copy for a classified SMTP failure.
// Stable wording so the login screen never shows a raw transport error.
function smtpFailureMessage(code: string): string {
  switch (code) {
    case 'SMTP_NOT_CONFIGURED':
      return 'Email sign-in is not configured on this deployment. Please contact support.';
    case 'SMTP_AUTH_FAILED':
      return 'The email service rejected our credentials, so the code could not be sent. Please contact support.';
    case 'SMTP_UNREACHABLE':
      return 'The email service is unavailable right now. Please try again in a moment.';
    default:
      return 'Could not send the code. Please try again in a moment.';
  }
}
