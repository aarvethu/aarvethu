// POST /api/auth/email/otp/verify
//
// Consumes the submitted code, then asks the Go API to mint the session via the
// signed internal bridge. Forwards the Go response's Set-Cookie headers to the
// browser (httpOnly aarvethu_at/rt + aarvethu_csrf) and returns the user (plus
// the bearer tokens for the mobile app, which has no cookie jar).
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/otp/config';
import { hashOTP } from '@/lib/otp/crypto';
import { isEmail, isRole, isOtpCode, normalizeEmail } from '@/lib/otp/validator';
import { isInstitutionalEmail, INSTITUTIONAL_EMAIL_MESSAGE, INSTITUTIONAL_EMAIL_CODE } from '@/lib/college-email';
import { isRegisteredCollegeEmail } from '@/lib/otp/college-guard';
import { consumeOTP, otpStoreBackend } from '@/lib/otp/otp-store';
import { isDevOtpEnabled, devOtpCode, qaTestAccountsServerEnabled } from '@/lib/otp/dev-mode';
import { isQaTestEmail, QA_TEST_OTP } from '@/lib/otp/qa-accounts';
import { mintSession } from '@/lib/otp/bridge';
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

// consumeOutcome maps the DB result to the client error contract.
const consumeMessages: Record<string, { status: number; error: string }> = {
  invalid: { status: 401, error: 'invalid OTP' },
  expired: { status: 410, error: 'this code has expired — request a new one' },
  too_many: { status: 403, error: 'too many incorrect attempts — request a new code' },
  none: { status: 404, error: 'no code was requested for this email' },
};

export async function POST(request: Request): Promise<NextResponse> {
  let payload: { email?: unknown; role?: unknown; otp?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  const cfg = getConfig();
  if (!isEmail(payload.email)) {
    return NextResponse.json({ error: 'valid email is required' }, { status: 400 });
  }
  if (!isRole(payload.role)) {
    return NextResponse.json({ error: 'invalid role' }, { status: 400 });
  }
  if (!isOtpCode(payload.otp, cfg.length)) {
    return NextResponse.json({ error: 'OTP is required' }, { status: 400 });
  }
  const email = normalizeEmail(payload.email);
  const role = payload.role;

  const ip = clientIP(request.headers);
  const device = devicePrefix(request.headers.get('X-Device-Hash'));

  // Layered OWASP triple: per-IP ∧ per-email ∧ per-device. A failure here also
  // feeds the strike counter that tightens the request budget (see request route).
  const specs: BucketSpec[] = [
    { key: `ver:ip:${ip}`, limit: 30, windowMs: 60_000 },
    { key: `ver:em:${email}`, limit: 10, windowMs: 60_000 },
  ];
  if (device) specs.push({ key: `ver:dev:${device}`, limit: 20, windowMs: 60_000 });

  const limited = await limitAllShared(specs);
  if (!limited.allowed) {
    console.warn(
      JSON.stringify({ event: 'otp_verify_limited', role, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: rateLimitHeaders(limited, true) },
    );
  }

  // Defence-in-depth institutional-email policy (user-directed 2026-10-16):
  // an unknown free-mail college address is refused before the code is
  // consumed, so it can never reach the mint. A registered free-mail college is
  // grandfathered and continues to the mint.
  if (role === 'college' && !isInstitutionalEmail(email)) {
    const registered = await isRegisteredCollegeEmail(email);
    if (registered === false) {
      console.warn(
        JSON.stringify({ event: 'otp_verify_college_freemail', ip_class: ipClass(ip) }),
      );
      return NextResponse.json(
        { error: INSTITUTIONAL_EMAIL_MESSAGE, code: INSTITUTIONAL_EMAIL_CODE },
        { status: 403 },
      );
    }
  }

  // Hashing the email keeps raw PII out of the shared Valkey strike keyspace.
  const strikeKey = `strike:em:${hashOTP(email)}`;
  const backend = otpStoreBackend();

  // Visual-QA allowlist (user-directed 2026-12-06): with the flag on, the fixed
  // code is accepted for the five hardcoded QA emails ONLY — no stored record,
  // no mail. Any other address falls through to the real consume path, where
  // the same code is just a wrong code.
  const qaBypass = qaTestAccountsServerEnabled() && isQaTestEmail(email) && payload.otp === QA_TEST_OTP;

  let result;
  if (isDevOtpEnabled() && payload.otp === devOtpCode()) {
    // Local development only: accept the fixed dev code with no stored record.
    // NODE_ENV is production on every deployed build, so this is inert there.
    console.warn(JSON.stringify({ event: 'otp_verify_dev_bypass', role, ip_class: ipClass(ip) }));
    result = 'ok';
  } else if (qaBypass) {
    console.warn(JSON.stringify({ event: 'otp_verify_qa_bypass', role, ip_class: ipClass(ip) }));
    result = 'ok';
  } else {
    try {
      result = await consumeOTP(email, role, hashOTP(payload.otp), cfg.maxAttempts);
    } catch (err) {
      console.error('otp consume error:', err);
      return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
    }
  }
  if (result !== 'ok') {
    // Step-up signal: repeated failed verifications tighten the resend budget.
    // PII-free structured log — never the OTP, never the email address.
    await strikeIncrement(strikeKey, 600_000);
    console.warn(
      JSON.stringify({ event: 'otp_verify_failed', outcome: result, role, otp_store_backend: backend, ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    const mapped = consumeMessages[result] || { status: 401, error: 'invalid OTP' };
    return NextResponse.json(
      { error: mapped.error },
      { status: mapped.status, headers: rateLimitHeaders(limited) },
    );
  }
  // A proven mailbox clears its strike record.
  await strikeClear(strikeKey);

  const minted = await mintSession(email, role, { qaTestBypass: qaBypass });
  if (!minted.ok) {
    return NextResponse.json(
      {
        error: minted.error,
        ...(minted.code ? { code: minted.code } : {}),
        ...(minted.actualRole ? { actualRole: minted.actualRole } : {}),
      },
      { status: minted.status },
    );
  }

  const response = NextResponse.json(
    {
      user: minted.user,
      access_token: minted.accessToken,
      refresh_token: minted.refreshToken,
    },
    { headers: rateLimitHeaders(limited) },
  );
  for (const cookie of minted.setCookies) response.headers.append('set-cookie', cookie);
  return response;
}
