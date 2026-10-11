// rate-limit.ts — best-effort fixed-window limiter.
//
// Vercel has no shared cache in this stack, so this is per-instance in-memory
// (documented residual abuse window). The authoritative throttle remains the
// database resend cooldown (platform.fn_email_otp_store) and attempt cap
// (fn_email_otp_consume); this only blunts a burst hitting one warm instance.

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// check returns true when the call is allowed, false when the window is full.
export function check(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}

// clientIP extracts a best-effort caller IP from the standard proxy headers.
export function clientIP(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return headers.get('x-real-ip') || 'unknown';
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
