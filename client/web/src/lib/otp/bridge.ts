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
  | { ok: false; status: number; error: string };

export async function mintSession(
  email: string,
  role: string,
  rememberMe: boolean,
): Promise<MintOutcome> {
  const cfg = getConfig();
  if (!cfg.secret) {
    return { ok: false, status: 500, error: 'OTP bridge is not configured' };
  }

  const body = JSON.stringify({ email, role, rememberMe });
  const signature = signBody(cfg.secret, body);
  const url = `${cfg.bridgeUrl.replace(/\/$/, '')}/auth/email/otp/mint`;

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
    return { ok: false, status: 502, error: 'The service is unavailable. Please try again.' };
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, status: res.status, error: payload.error || 'Login failed' };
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
