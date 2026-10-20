// auth-redirect.ts — return-where-headed intent for deep links that arrive while
// the session is not verified. Mirrors the web's lib/auth-redirect.ts sanitize +
// 15-minute expiry so a aarvethu://applications?focus=X deep link lands in
// Applications post-login instead of dropping the student on Home.
//
// Pure parsing lives here (unit-testable); the navigation mapping lives in
// RootNavigator, which owns the navigation ref.
import {secureStore} from '@mobile/native/secure-store';

export const PENDING_REDIRECT_KEY = 'auth-pending-redirect';
export const PENDING_REDIRECT_TTL_MS = 15 * 60 * 1000;

// Allowed re-hydration targets — a freshly verified session may only resume a
// student shell screen, never a nested stack route like colleges/:id.
const ALLOWED = new Set(['dashboard', 'search', 'compare', 'applications', 'profile', 'saved-colleges', 'cutoff-predictor', 'guides', 'guidelines']);

export type RedirectTarget = {path: string; params: Record<string, string>};

function parseQuery(query?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!query) return out;
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const [k, v] = pair.split('=');
    if (!k) continue;
    out[decodeURIComponent(k)] = v ? decodeURIComponent(v) : '';
  }
  return out;
}

/** parseRedirect maps a raw aarvethu:// or https://app.aarvethu.in/ URL to an
 * allowed student-shell target, or null when the path is not on the whitelist
 * (never navigate an attacker-controlled destination). */
export function parseRedirect(raw: string | null | undefined): RedirectTarget | null {
  if (!raw) return null;
  const stripped = raw.replace(/^https:\/\/app\.aarvethu\.in\//, '').replace(/^aarvethu:\/\//, '');
  const [base, queryPart] = stripped.split('?');
  const path = (base || 'dashboard').replace(/\/+$/, '') || 'dashboard';
  if (!ALLOWED.has(path)) return null;
  return {path, params: parseQuery(queryPart)};
}

export async function savePendingRedirect(target: RedirectTarget): Promise<void> {
  await secureStore.set(PENDING_REDIRECT_KEY, JSON.stringify({path: target.path, params: target.params, at: Date.now()}));
}

/** stashPendingRedirect parses + persists intent for a session that is not yet
 * verified. Returns the parsed target (null when not allowed). */
export async function stashPendingRedirect(raw: string): Promise<RedirectTarget | null> {
  const target = parseRedirect(raw);
  if (target) {
    await savePendingRedirect(target);
  }
  return target;
}

/** takePendingRedirect consumes (removes) the stored intent, enforcing the
 * 15-minute expiry so a stale link from yesterday cannot hijack a fresh login. */
export async function takePendingRedirect(): Promise<RedirectTarget | null> {
  const raw = await secureStore.get(PENDING_REDIRECT_KEY);
  await secureStore.remove(PENDING_REDIRECT_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {path?: string; params?: Record<string, string>; at?: number};
    if (!parsed.path || typeof parsed.at !== 'number') return null;
    if (Date.now() - parsed.at > PENDING_REDIRECT_TTL_MS) return null;
    if (!ALLOWED.has(parsed.path)) return null;
    return {path: parsed.path, params: parsed.params || {}};
  } catch {
    return null;
  }
}