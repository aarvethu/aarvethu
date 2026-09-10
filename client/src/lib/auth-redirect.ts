// auth-redirect.ts — internal post-login redirect intent store.
//
// Deep links that require login should let the user return to exactly where
// they were headed after signing in. The intent is stored in sessionStorage
// (never a URL parameter) so it cannot be forged into an open redirect, is
// sanitized to same-origin internal paths, and expires after a short window.
'use client';

const STORAGE_KEY = 'aarvethu_pending_redirect';
const INTENT_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface StoredIntent {
  path: string;
  at: number;
}

// Only allow absolute same-origin internal paths: must start with "/", must not
// start with "//" or contain a backslash, must not contain control characters,
// and must not loop back into the login page.
export function sanitizeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith('/')) return null;
  if (raw.startsWith('//')) return null;
  if (raw.includes('\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  if (raw.split('?')[0] === '/login') return null;
  return raw;
}

export function setPendingRedirect(path: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizeRedirectPath(path);
  if (!clean) {
    clearPendingRedirect();
    return;
  }
  const intent: StoredIntent = { path: clean, at: Date.now() };
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(intent));
  } catch {
    // storage unavailable — ignore; login falls back to the role home.
  }
}

export function consumePendingRedirect(fallback: string): string {
  const intent = readPendingRedirect();
  clearPendingRedirect();
  return intent ?? fallback;
}

export function peekPendingRedirect(): string | null {
  return readPendingRedirect();
}

export function clearPendingRedirect(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function readPendingRedirect(): string | null {
  if (typeof window === 'undefined') return null;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let intent: StoredIntent;
  try {
    intent = JSON.parse(raw) as StoredIntent;
  } catch {
    return null;
  }
  if (!intent || typeof intent.path !== 'string') return null;
  if (!intent.at || Date.now() - intent.at > INTENT_TTL_MS) return null;
  return sanitizeRedirectPath(intent.path);
}
