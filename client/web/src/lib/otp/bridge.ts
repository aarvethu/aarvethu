// bridge.ts — Vercel → Go session-mint bridge.
//
// After the OTP is verified here, the Vercel handler asks the Go API to mint the
// AARVETHU session. The Go bridge is the single place that owns platform.sessions,
// argon2 identity, JWT signing, httpOnly cookies, RBAC and audit (AGENTS §3.5
// single mutation path). It is authenticated by an HMAC-SHA256 signature over
// the raw JSON body using the shared OTP_EMAIL_SECRET — the browser never holds
// that secret.

import { getConfig } from './config';
import { signBody } from './crypto';

export type MintOutcome =
  | {
      ok: true;
      user: unknown;
      accessToken: string;
      refreshToken: string;
      setCookies: string[];
    }
  | { ok: false; status: number; error: string; code?: string; actualRole?: string };

export async function mintSession(
  email: string,
  role: string,
  opts: { qaTestBypass?: boolean } = {},
): Promise<MintOutcome> {
  // qa_test_bypass tells the bridge the code was accepted under the visual-QA
  // allowlist (2026-12-06); the bridge re-checks the allowlist and refuses 403
  // for any other address or when the flag is off on the server.
  return callBridge(
    '/auth/email/otp/mint',
    JSON.stringify({ email, role, ...(opts.qaTestBypass ? { qa_test_bypass: true } : {}) }),
  );
}

// mintGoogleSession mints the AARVETHU session after the Vercel Google mint
// handler has verified a Google ID token (JWKS + aud/iss/exp/email_verified).
// Same HMAC bridge and response contract as the OTP mint; the Go bridge links
// the Google account id (`sub`) and issues cookies + bearer tokens
// (user-directed, 2026-10-12).
export async function mintGoogleSession(
  googleSub: string,
  email: string,
): Promise<MintOutcome> {
  return callBridge(
    '/auth/google/mint',
    JSON.stringify({ google_sub: googleSub, email }),
  );
}

// callBridge signs the raw JSON body and POSTs it to the given Go bridge path,
// returning the normalized outcome (user + tokens + Set-Cookie headers).
async function callBridge(path: string, body: string): Promise<MintOutcome> {
  const cfg = getConfig();
  if (!cfg.secret) {
    // Origin-tagged (A2): distinguish a Vercel-side missing OTP_EMAIL_SECRET
    // from a Go-side bridge 503 without ever logging the secret.
    return {
      ok: false,
      status: 500,
      error: 'Auth bridge is not configured',
      code: 'BRIDGE_SECRET_MISSING',
    };
  }

  const signature = signBody(cfg.secret, body);
  const url = `${cfg.bridgeUrl.replace(/\/$/, '')}${path}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Signature': signature,
        'X-Internal-Timestamp': String(Math.floor(Date.now() / 1000)),
      },
      body,
      cache: 'no-store',
    });
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'The service is unavailable. Please try again.',
      code: 'BRIDGE_UNREACHABLE',
    };
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      actualRole?: string;
    };
    // Log the Go status only — never the JWT/HMAC/body (§5.24).
    console.warn(JSON.stringify({ event: 'go_bridge_error', path, status: res.status }));
    return {
      ok: false,
      status: res.status,
      error: payload.error || 'Login failed',
      // Prefer the server's machine-readable code (e.g. ROLE_MISMATCH) and fall
      // back to the origin-tagged GO_BRIDGE_<status> so a Go-side 503 stays
      // distinguishable from a Vercel-side config failure.
      code: typeof payload.code === 'string' ? payload.code : `GO_BRIDGE_${res.status}`,
      // Preserve the post-credential role hint (ROLE_MISMATCH) so the client can
      // name the actual role and route to its portal.
      actualRole: typeof payload.actualRole === 'string' ? payload.actualRole : undefined,
    };
  }

  const payload = (await res.json()) as {
    user: unknown;
    access_token: string;
    refresh_token: string;
  };

  // Node exposes getSetCookie() on Headers; fall back to the singular accessor.
  const headers = res.headers as Headers & { getSetCookie?: () => string[] };
  const setCookies = headers.getSetCookie
    ? headers.getSetCookie()
    : (headers.get('set-cookie') ? [headers.get('set-cookie') as string] : []);

  return {
    ok: true,
    user: payload.user,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    setCookies,
  };
}
