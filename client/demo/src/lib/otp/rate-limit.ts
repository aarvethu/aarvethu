// rate-limit.ts — best-effort fixed-window limiter (hardened 2026-10-13).
//
// The in-memory limiter below is per-instance (documented residual abuse
// window). When Valkey is configured (OTP_STORE_BACKEND=valkey / OTP_VALKEY_URL),
// the route handlers call the *Shared variants, which move the same fixed-window
// counters and strike counters into Valkey so the budget is shared across Vercel
// instances (user-directed 2026-10-13). The authoritative throttle remains the
// store resend cooldown and attempt cap; a Valkey hiccup falls back to the
// in-memory limiter so a store outage can never lock every user out.
//
// Never IP-only (shared NAT/CGNAT punishes innocents) and never account-only
// (an attacker rotates emails). The device key (d:) is a privacy-preserving,
// salted hash computed in the browser (lib/device-hash.ts) — a risk signal, not
// an authentication factor.

import { getConfig } from './config';
import { getValkey, valkeyConfigured } from './valkey';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type BucketSpec = { key: string; limit: number; windowMs: number };
export type LimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
};

function readBucket(key: string, windowMs: number, now: number): Bucket {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    return { count: 0, resetAt: now + windowMs };
  }
  return existing;
}

// limitAll evaluates every bucket first and only consumes quota when ALL allow,
// so a saturated shared bucket (e.g. a NAT IP) never burns a user's own email
// budget. `limit`/`resetSeconds` describe the tightest concrete budget for the
// response headers; on rejection they describe the failed bucket.
export function limitAll(specs: BucketSpec[]): LimitResult {
  const now = Date.now();
  const previews = specs.map((spec) => ({
    spec,
    bucket: readBucket(spec.key, spec.windowMs, now),
  }));

  const rejected = previews.filter((p) => p.bucket.count >= p.spec.limit);
  if (rejected.length > 0) {
    const resetSeconds = Math.max(
      1,
      ...rejected.map((p) => Math.ceil((p.bucket.resetAt - now) / 1000)),
    );
    const limit = Math.min(...rejected.map((p) => p.spec.limit));
    return { allowed: false, limit, remaining: 0, resetSeconds };
  }

  let minRemaining = Number.POSITIVE_INFINITY;
  let resetSeconds = 1;
  for (const { spec, bucket } of previews) {
    const fresh = readBucket(spec.key, spec.windowMs, now);
    fresh.count += 1;
    buckets.set(spec.key, fresh);
    minRemaining = Math.min(minRemaining, spec.limit - fresh.count);
    resetSeconds = Math.max(resetSeconds, Math.ceil((fresh.resetAt - now) / 1000));
  }
  return {
    allowed: true,
    limit: Math.min(...specs.map((s) => s.limit)),
    remaining: Math.max(0, minRemaining),
    resetSeconds: Math.max(1, resetSeconds),
  };
}

// check is the single-bucket convenience form, kept for callers that do not need
// headers. It consumes quota when allowed and never consumes on rejection.
export function check(key: string, limit: number, windowMs: number): boolean {
  return limitAll([{ key, limit, windowMs }]).allowed;
}

// increment/currentCount/clear back the verification strike step-up: a mailbox
// with repeated failed verifications gets a tighter resend budget for 10 min.
export function increment(key: string, windowMs: number): number {
  const now = Date.now();
  const bucket = readBucket(key, windowMs, now);
  bucket.count += 1;
  buckets.set(key, bucket);
  return bucket.count;
}

export function currentCount(key: string): number {
  const bucket = buckets.get(key);
  return bucket && bucket.resetAt > Date.now() ? bucket.count : 0;
}

export function clear(key: string): void {
  buckets.delete(key);
}

// ─── Valkey-shared variants (user-directed 2026-10-13) ───────────────────────
//
// These mirror limitAll/increment/currentCount/clear but keep the window and
// strike counters in Valkey so the budget is shared across instances. Each
// falls back to the in-memory implementation on any Valkey error.

async function sharedConsume(spec: BucketSpec): Promise<{ count: number; resetSeconds: number }> {
  const cfg = getConfig();
  const client = getValkey(cfg);
  const key = `otp:rl:${spec.key}`;
  const count = await client.incr(key);
  if (count === 1) await client.pexpire(key, spec.windowMs);
  const pttl = await client.pttl(key);
  return {
    count,
    resetSeconds: Math.max(1, Math.ceil((pttl > 0 ? pttl : spec.windowMs) / 1000)),
  };
}

export async function limitAllShared(specs: BucketSpec[]): Promise<LimitResult> {
  const cfg = getConfig();
  if (!valkeyConfigured(cfg)) return limitAll(specs);
  try {
    const client = getValkey(cfg);
    // Preview every bucket first (GET/PTTL) so a saturated shared bucket never
    // burns another user's own email budget.
    const previews = await Promise.all(
      specs.map(async (spec) => {
        const key = `otp:rl:${spec.key}`;
        const raw = await client.get(key);
        const count = raw ? Number.parseInt(raw, 10) : 0;
        const pttl = raw ? await client.pttl(key) : -1;
        return {
          spec,
          count,
          resetSeconds: Math.max(1, Math.ceil((pttl > 0 ? pttl : spec.windowMs) / 1000)),
        };
      }),
    );

    const rejected = previews.filter((p) => p.count >= p.spec.limit);
    if (rejected.length > 0) {
      return {
        allowed: false,
        limit: Math.min(...rejected.map((p) => p.spec.limit)),
        remaining: 0,
        resetSeconds: Math.max(1, ...rejected.map((p) => p.resetSeconds)),
      };
    }

    let minRemaining = Number.POSITIVE_INFINITY;
    let resetSeconds = 1;
    for (const preview of previews) {
      const consumed = await sharedConsume(preview.spec);
      minRemaining = Math.min(minRemaining, preview.spec.limit - consumed.count);
      resetSeconds = Math.max(resetSeconds, consumed.resetSeconds);
    }
    return {
      allowed: true,
      limit: Math.min(...specs.map((s) => s.limit)),
      remaining: Math.max(0, minRemaining),
      resetSeconds,
    };
  } catch {
    return limitAll(specs);
  }
}

// strikeIncrement/strikeCount/strikeClear share the verification strike record.
// Callers pass an already-hashed email key (see strikeEmailKey).
export async function strikeIncrement(key: string, windowMs: number): Promise<void> {
  const cfg = getConfig();
  if (!valkeyConfigured(cfg)) {
    increment(key, windowMs);
    return;
  }
  try {
    const vkey = `otp:strike:${key}`;
    const count = await getValkey(cfg).incr(vkey);
    if (count === 1) await getValkey(cfg).pexpire(vkey, windowMs);
  } catch {
    increment(key, windowMs);
  }
}

export async function strikeCount(key: string): Promise<number> {
  const cfg = getConfig();
  if (!valkeyConfigured(cfg)) return currentCount(key);
  try {
    const raw = await getValkey(cfg).get(`otp:strike:${key}`);
    return raw ? Number.parseInt(raw, 10) : 0;
  } catch {
    return currentCount(key);
  }
}

export async function strikeClear(key: string): Promise<void> {
  const cfg = getConfig();
  if (!valkeyConfigured(cfg)) {
    clear(key);
    return;
  }
  try {
    await getValkey(cfg).del(`otp:strike:${key}`);
  } catch {
    clear(key);
  }
}

// rateLimitHeaders mirrors the Go limiter's observability contract (§3.9):
// every response carries RateLimit-Limit/-Remaining/-Reset, and a rejection adds
// Retry-After.
export function rateLimitHeaders(result: LimitResult, retry = false): Record<string, string> {
  const headers: Record<string, string> = {
    'RateLimit-Limit': String(result.limit),
    'RateLimit-Remaining': String(result.remaining),
    'RateLimit-Reset': String(result.resetSeconds),
  };
  if (retry) headers['Retry-After'] = String(result.resetSeconds);
  return headers;
}

// clientIP extracts a best-effort caller IP from the standard proxy headers.
export function clientIP(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return headers.get('x-real-ip') || 'unknown';
}

// devicePrefix validates and strips an inbound X-Device-Hash (d: + 12 hex).
// Anything malformed yields '' so the caller omits the device bucket — an
// attacker cannot smuggle an arbitrary bucket key.
export function devicePrefix(header: string | null | undefined): string {
  if (typeof header !== 'string') return '';
  return /^d:[a-f0-9]{12}$/.test(header) ? header.slice(2) : '';
}

// ipClass is a coarse, PII-free classification for the abuse-telemetry log line.
// It never records the address itself.
export function ipClass(ip: string): 'private' | 'public' | 'unknown' {
  if (!ip || ip === 'unknown' || ip === '::1') return ip === '::1' ? 'private' : 'unknown';
  if (ip.startsWith('10.') || ip.startsWith('127.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
    return 'private';
  }
  if (ip.startsWith('172.')) {
    const second = Number.parseInt(ip.split('.')[1] || '', 10);
    if (second >= 16 && second <= 31) return 'private';
  }
  if (ip.includes(':')) {
    const lower = ip.toLowerCase();
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) return 'private';
  }
  return 'public';
}

// Sweep occasionally so a long-lived process does not grow unbounded.
if (typeof setInterval !== 'undefined') {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  }, 60_000);
  // Do not keep the event loop alive solely for the sweeper.
  if (typeof timer === 'object' && 'unref' in timer) timer.unref();
}