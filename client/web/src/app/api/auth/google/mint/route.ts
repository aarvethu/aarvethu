// POST /api/auth/google/mint
//
// Student Google (GIS) login bridge (user-directed, 2026-10-12). Vercel is the
// credential-verification boundary: this route verifies the Google ID token
// against Google's JWKS and then asks the Go API to mint the AARVETHU session
// via the same HMAC-SHA256 body-signed bridge the email-OTP verify handler uses.
// Go remains the single session authority (cookies/JWT/session row/audit) and
// never sees the raw Google JWT — only the HMAC-signed {google_sub, email}.
//
// Verification (Google's documented contract — never trust the browser):
//   • RS256 signature against https://www.googleapis.com/oauth2/v3/certs (JWKS)
//   • aud === NEXT_PUBLIC_GOOGLE_CLIENT_ID (exact; fail closed when unset)
//   • iss ∈ {"accounts.google.com", "https://accounts.google.com"}
//   • exp not expired (jose validates with clock tolerance)
//   • email_verified === true
//   • sub present (the stable, never-reused Google account id — the join key)
//   • nonce matches when the client sent one
//
// The route takes precedence over the next.config.js /api/:path* rewrite to the
// Go API because a local file exists here. It is listed in the client's
// AUTH_SELF_401 + the Go IsIdentitySelfAuthPath/isCredentialPath lists.
//
// Traceability: docs/server-architecture.md §5.24, docs/client-web-architecture.md §6.1.

import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { mintGoogleSession } from '@/lib/otp/bridge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Google is optional at build/runtime: without a client id the student tab
// renders a configuration notice and this route fails closed with 503.
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const MAX_BODY_BYTES = 4096;
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export async function POST(request: Request): Promise<NextResponse> {
  if (!CLIENT_ID) {
    return NextResponse.json({ error: 'Student sign-in is not configured yet.' }, { status: 503 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'request body too large' }, { status: 413 });
  }

  let body: { idToken?: unknown; nonce?: unknown; rememberMe?: unknown };
  try {
    body = JSON.parse(raw || '{}') as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  const idToken = typeof body.idToken === 'string' ? body.idToken : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : '';
  const rememberMe = body.rememberMe === true;

  if (!idToken) {
    return NextResponse.json({ error: 'missing Google credential' }, { status: 400 });
  }

  let sub = '';
  let email = '';
  try {
    const { payload } = await jwtVerify(idToken, JWKS, {
      issuer: ISSUERS,
      audience: CLIENT_ID,
    });
    if (payload.email_verified !== true) throw new Error('email not verified');
    if (nonce && payload.nonce !== nonce) throw new Error('nonce mismatch');
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('missing sub');
    if (typeof payload.email !== 'string' || !payload.email) throw new Error('missing email');
    sub = payload.sub;
    email = payload.email;
  } catch {
    // Never log the token. The payload (and thus sub) is not even parsed here.
    return NextResponse.json({ error: 'invalid Google credential' }, { status: 401 });
  }

  const minted = await mintGoogleSession(sub, email, rememberMe);
  if (!minted.ok) {
    return NextResponse.json({ error: minted.error }, { status: minted.status });
  }

  const response = NextResponse.json({
    user: minted.user,
    access_token: minted.accessToken,
    refresh_token: minted.refreshToken,
  });
  for (const cookie of minted.setCookies) response.headers.append('set-cookie', cookie);
  return response;
}