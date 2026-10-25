// POST /api/auth/google/mint
//
// Student Google (GIS) login bridge (user-directed, 2026-10-12). Vercel is the
// credential-verification boundary: this route verifies the Google ID token
// against Google's JWKS and then asks the Go API to mint the AARVETHU session
// via the same HMAC-SHA256 body-signed bridge the email-OTP verify handler uses.
// Go remains the single session authority (cookies/JWT/session row/audit) and
// never sees the raw Google JWT — only the HMAC-signed {google_sub, email}.
//
// The route accepts Google ID tokens from the web (GIS) and from the native
// mobile app (Android Credential Manager / iOS Google Sign-In SDK). Each
// platform uses its own Google OAuth client id, so audiences are matched
// against NEXT_PUBLIC_GOOGLE_CLIENT_IDS (comma-separated; falls back to the
// single NEXT_PUBLIC_GOOGLE_CLIENT_ID for web-only setups).
//
// Verification (Google's documented contract — never trust the browser):
//   • RS256 signature against https://www.googleapis.com/oauth2/v3/certs (JWKS)
//   • aud matches one of NEXT_PUBLIC_GOOGLE_CLIENT_IDS (exact; fail closed when unset)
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
import { createRemoteJWKSet, decodeJwt, jwtVerify } from 'jose';
import { mintGoogleSession } from '@/lib/otp/bridge';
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

const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const MAX_BODY_BYTES = 4096;

// audienceIds resolves the Google OAuth client ids the mint route accepts.
// NEXT_PUBLIC_GOOGLE_CLIENT_IDS is comma-separated (web, Android, iOS);
// NEXT_PUBLIC_GOOGLE_CLIENT_ID is kept as a single-client fallback so existing
// web-only deployments keep working without a config change.
function audienceIds(): string[] {
  const list = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_IDS || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
  return list
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
}
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

// verifyFailureBooleans extracts present/absent flags from the unverified
// claims purely for a PII-free server log line. The token is never logged.
function verifyFailureBooleans(idToken: string): { iss: boolean; aud: boolean; nonce: boolean } {
  try {
    const claims = decodeJwt(idToken);
    return {
      iss: typeof claims.iss === 'string',
      aud: claims.aud !== undefined,
      nonce: typeof claims.nonce === 'string',
    };
  } catch {
    return { iss: false, aud: false, nonce: false };
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  // Read per-request, not at module scope: NEXT_PUBLIC_* is inlined at build
  // time, but a warm serverless module would otherwise freeze a stale empty
  // value even after the var is added. Fail closed with a machine-readable code
  // so the UI/triage can tell this 503 apart from the Go bridge 503.
  const CLIENT_IDS = audienceIds();
  if (CLIENT_IDS.length === 0) {
    return NextResponse.json(
      { error: 'Student sign-in is not configured yet.', code: 'GOOGLE_CLIENT_ID_MISSING' },
      { status: 503 },
    );
  }

  // Cheap first line of defence: cap abuse per IP and per device BEFORE the
// (comparatively expensive) JWKS fetch and signature verification. Google owns
// the credential, but this route is an unauthenticated POST that triggers
// network work, so it must not be a free amplification point.
  const ip = clientIP(request.headers);
  const device = devicePrefix(request.headers.get('X-Device-Hash'));
  const specs: BucketSpec[] = [{ key: `gmint:ip:${ip}`, limit: 20, windowMs: 60_000 }];
  if (device) specs.push({ key: `gmint:dev:${device}`, limit: 20, windowMs: 60_000 });
  const limited = await limitAllShared(specs);
  if (!limited.allowed) {
    console.warn(
      JSON.stringify({ event: 'google_mint_limited', ip_class: ipClass(ip), device_hash_prefix: device }),
    );
    return NextResponse.json(
      { error: 'Too many requests — please wait a moment and try again.' },
      { status: 429, headers: rateLimitHeaders(limited, true) },
    );
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'request body too large' }, { status: 413 });
  }

  let body: { idToken?: unknown; nonce?: unknown };
  try {
    body = JSON.parse(raw || '{}') as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid request body' }, { status: 400 });
  }

  const idToken = typeof body.idToken === 'string' ? body.idToken : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : '';

  if (!idToken) {
    return NextResponse.json({ error: 'missing Google credential' }, { status: 400 });
  }

  let sub = '';
  let email = '';
  let lastErr: unknown = null;
  try {
    // Try each configured audience — web, Android, and iOS clients each use
    // their own Google OAuth client id. The first one whose RS256 signature
    // validates wins; aud is checked per-audience inside jwtVerify.
    for (const aud of CLIENT_IDS) {
      try {
        const { payload } = await jwtVerify(idToken, JWKS, {
          issuer: ISSUERS,
          audience: aud,
        });
        if (payload.email_verified !== true) throw new Error('email not verified');
        // Intentionally optional (B2): a future GIS params-flow token may omit the
        // top-level nonce claim; aud/iss/exp/email_verified/sub still verify it.
        if (nonce && payload.nonce !== nonce) throw new Error('nonce mismatch');
        if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('missing sub');
        if (typeof payload.email !== 'string' || !payload.email) throw new Error('missing email');
        sub = payload.sub;
        email = payload.email;
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        continue;
      }
    }
    if (lastErr !== null) throw lastErr;
  } catch {
    // Never log the token or any claim value. Booleans distinguish a Google
    // JWKS/outage failure from a user-token problem without PII (§5.19).
    const flags = verifyFailureBooleans(idToken);
    console.warn(
      JSON.stringify({
        event: 'google_mint_verify_failed',
        ...flags,
        ip_class: ipClass(ip),
        device_hash_prefix: device,
      }),
    );
    return NextResponse.json(
      { error: 'invalid Google credential', code: 'GOOGLE_CREDENTIAL_INVALID' },
      { status: 401 },
    );
  }

  const minted = await mintGoogleSession(sub, email);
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