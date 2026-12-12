// bridge.ts — Vercel → Go session-mint bridge.
//
// After the OTP is verified here, the Vercel handler asks the Go API to mint the
// AARVETHU session. The Go bridge is the single place that owns platform.sessions,
// argon2 identity, JWT signing, httpOnly cookies, RBAC and audit (AGENTS §3.5
// single mutation path). It is authenticated by an HMAC-SHA256 signature over
// the raw JSON body using the shared OTP_EMAIL_SECRET — the browser never holds
// that secret.
//
// Readiness (user-directed 2026-12-08): the same bridge serves the Google mint
// and the email-OTP verify, so a transport failure here breaks EVERY login
// surface at once while the client masks the 5xx into "Something went wrong on
// our side". This module therefore bounds the call with a timeout, classifies
// the failure into a stable code, logs the endpoint HOST (never a secret), and
// retries the next configured base — a Render-internal hostname in
// API_INTERNAL_URL is unreachable from Vercel, while NEXT_PUBLIC_API_URL is the
// public base the /api/:path* rewrite already proves works.

import { bridgeBases, getConfig } from './config';
import { signBody } from './crypto';
import { classifyBridgeError } from './bridge-errors';

export type MintOutcome =
  | {
      ok: true;
      user: unknown;
      accessToken: string;
      refreshToken: string;
      setCookies: string[];
    }
  | { ok: false; status: number; error: string; code?: string; actualRole?: string };

// The bridge is a regional server-to-server hop; 8 s is generous for a warm
// Render instance and short enough that a dead endpoint fails while the user is
// still looking at the screen.
const BRIDGE_TIMEOUT_MS = 8_000;

// hostOf reduces a base URL to its host for logging (never a path or a secret).
function hostOf(base: string): string {
  try {
    return new URL(base).host || 'invalid-url';
  } catch {
    return 'invalid-url';
  }
}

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
// returning the normalized outcome (user + tokens + Set-Cookie headers). A
// transport failure against one base moves on to the next configured base.
async function callBridge(path: string, body: string): Promise<MintOutcome> {
  const cfg = getConfig();
  if (!cfg.secret) {
    // Origin-tagged (A2): distinguish a Vercel-side missing OTP_EMAIL_SECRET
    // from a Go-side bridge 503 without ever logging the secret.
    console.error(
      JSON.stringify({ event: 'go_bridge_misconfigured', path, code: 'BRIDGE_SECRET_MISSING' }),
    );
    return {
      ok: false,
      status: 500,
      error: 'Auth bridge is not configured',
      code: 'BRIDGE_SECRET_MISSING',
    };
  }

  const signature = signBody(cfg.secret, body);
  let lastTransport: MintOutcome | undefined;

  for (const base of bridgeBases()) {
    const outcome = await postSigned(base.replace(/\/$/, ''), path, body, signature);
    if (outcome.ok) return outcome;
    // Only a transport failure is worth another base. A real Go answer (403
    // ROLE_MISMATCH, 403 QA_BYPASS_REFUSED, 500 …) is final: asking a second
    // host the same question cannot change it, and re-asking would replace the
    // meaningful code with a transport one.
    if (!isTransportFailure(outcome.code)) return outcome;
    lastTransport = outcome;
  }

  return (
    lastTransport ?? {
      ok: false,
      status: 502,
      error: 'The service is unavailable. Please try again.',
      code: 'BRIDGE_UNREACHABLE',
    }
  );
}

// isTransportFailure reports whether a failure happened before the Go API could
// answer — the only class another base can fix.
function isTransportFailure(code: string | undefined): boolean {
  return code === 'BRIDGE_TIMEOUT' || code === 'BRIDGE_TLS' || code === 'BRIDGE_UNREACHABLE';
}

// postSigned performs one signed POST against one base. A transport failure is
// returned as a 502/504 outcome carrying its classified code so callBridge can
// try the next base and the route can name it.
async function postSigned(
  base: string,
  path: string,
  body: string,
  signature: string,
): Promise<MintOutcome> {
  const url = `${base}${path}`;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, BRIDGE_TIMEOUT_MS);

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
      signal: controller.signal,
    });
  } catch (err) {
    const code = classifyBridgeError(err, timedOut);
    // Host only: the endpoint is configuration, the body and the secret are not.
    console.error(
      JSON.stringify({ event: 'go_bridge_transport_failed', path, code, bridge_host: hostOf(base) }),
    );
    return {
      ok: false,
      status: code === 'BRIDGE_TIMEOUT' ? 504 : 502,
      error: 'The service is unavailable. Please try again.',
      code,
    };
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      actualRole?: string;
    };
    // Log the Go status and code only — never the JWT/HMAC/body (§5.24).
    console.warn(
      JSON.stringify({
        event: 'go_bridge_error',
        path,
        status: res.status,
        code: typeof payload.code === 'string' ? payload.code : null,
        bridge_host: hostOf(base),
      }),
    );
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
