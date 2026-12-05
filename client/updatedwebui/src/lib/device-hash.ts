// device-hash.ts — privacy-preserving device signal (user-directed 2026-10-13).
//
// A browser CANNOT read a device MAC or "hardware IP" — browsers deliberately
// hide them (mDNS hostnames, no MAC API). Anyone promising hardware-IP rate
// limiting on the web is selling fiction. What we CAN build is a
// privacy-preserving DEVICE HASH: a canonical string of coarse, non-identifying
// signals is salted and SHA-256 hashed IN THE BROWSER, and only the truncated
// hash ever leaves the page (the X-Device-Hash header). Raw user-agent,
// timezone, screen and canvas bytes are never transmitted or stored.
//
// It is a layered RISK SIGNAL — allow → soft-delay/CAPTCHA → block — never an
// authentication factor (NIST SP 800-63B). A new or incognito browser simply
// produces a new hash; making an attacker pay that per-device cost is the point.
// The login Privacy Notice discloses it. Server-side validation lives in
// lib/otp/rate-limit.ts (devicePrefix), which is what the route handlers use.

export const DEVICE_HASH_HEADER = 'X-Device-Hash';

// Salt is a fixed, public domain-separation string — the hash is a coarse
// bucketing signal, not a secret. Bump the suffix to invalidate every device
// hash if the canonical signal set changes.
const SALT = 'aarvethu-device-v1';

const HASH_RE = /^d:[a-f0-9]{12}$/;

// collectSignals builds the canonical string. Every entry is coarse and
// low-entropy on its own (the combination is what distinguishes a device).
function collectSignals(): string {
  const n = typeof navigator !== 'undefined' ? navigator : undefined;
  const parts = [
    n?.userAgent ?? '',
    n?.platform ?? '',
    n?.language ?? '',
    (n?.languages || []).join(','),
    String(n?.hardwareConcurrency ?? ''),
    String(n?.maxTouchPoints ?? ''),
    String(new Date().getTimezoneOffset()),
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? '',
    typeof screen !== 'undefined' ? `${screen.width}x${screen.height}x${screen.colorDepth}` : '',
    String(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1),
  ];

  // Canvas fingerprint: a tiny fixed drawing whose rendered bytes vary slightly
  // by GPU/font stack. Guarded — a hardened/incognito browser may throw or blank
  // it, in which case the signal is simply omitted.
  let canvas = '';
  try {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 60;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#f60';
      ctx.fillRect(125, 1, 62, 20);
      ctx.fillStyle = '#069';
      ctx.fillText('AARVETHU', 2, 15);
      ctx.fillStyle = 'rgba(102,204,0,0.7)';
      ctx.fillText('AARVETHU', 4, 17);
      canvas = c.toDataURL();
    }
  } catch {
    // no canvas — omit the signal
  }
  parts.push(canvas);
  return parts.join('|');
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// The hash is computed once per page load and cached. getDeviceHash resolves to
// an empty string whenever the environment cannot compute it (SSR, no WebCrypto,
// no window) so callers can simply omit the header.
let cached: Promise<string> | null = null;

export function getDeviceHash(): Promise<string> {
  if (typeof window === 'undefined' || typeof crypto === 'undefined' || !crypto.subtle) {
    return Promise.resolve('');
  }
  if (!cached) {
    cached = sha256Hex(`${SALT}|${collectSignals()}`)
      .then((hex) => `d:${hex.slice(0, 12)}`)
      .catch(() => '');
  }
  return cached;
}

// deviceHashHeaders returns the header object to spread into an api() call, or
// an empty object when no device hash is available.
export async function deviceHashHeaders(): Promise<Record<string, string>> {
  const hash = await getDeviceHash();
  return hash ? { [DEVICE_HASH_HEADER]: hash } : {};
}

// Server-safe validation of an inbound device-hash header.
export function isValidDeviceHash(value: string | null | undefined): boolean {
  return typeof value === 'string' && HASH_RE.test(value);
}