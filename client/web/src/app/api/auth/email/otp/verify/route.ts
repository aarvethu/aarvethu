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
import { consumeOTP } from '@/lib/otp/store';
import { mintSession } from '@/lib/otp/bridge';
import { check, clientIP } from '@/lib/otp/rate-limit';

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
  let payload: { email?: unknown; role?: unknown; otp?: unknown; rememberMe?: unknown };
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
  const rememberMe = payload.rememberMe === true;

  const ip = clientIP(request.headers);
  if (!check(`ver:ip:${ip}`, 30, 60_000) || !check(`ver:em:${email}`, 10, 60_000)) {
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': '60' } },
    );
  }

  let result;
  try {
    result = await consumeOTP(email, role, hashOTP(payload.otp), cfg.maxAttempts);
  } catch (err) {
    console.error('otp consume error:', err);
    return NextResponse.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }
  if (result !== 'ok') {
    const mapped = consumeMessages[result] || { status: 401, error: 'invalid OTP' };
    return NextResponse.json({ error: mapped.error }, { status: mapped.status });
  }

  const minted = await mintSession(email, role, rememberMe);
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

  const response = NextResponse.json({
    user: minted.user,
    access_token: minted.accessToken,
    refresh_token: minted.refreshToken,
  });
  for (const cookie of minted.setCookies) response.headers.append('set-cookie', cookie);
  return response;
}
