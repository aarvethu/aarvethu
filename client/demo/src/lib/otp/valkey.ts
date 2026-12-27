// valkey.ts — the Valkey (Redis-protocol) client for the OTP store
// (user-directed 2026-10-13).
//
// The OTP lifecycle moved off Neon's `platform.email_otps` onto Valkey so the
// hot login path pays no cross-region Postgres round-trip and the code
// auto-expires via native TTL (no prune job, no expires_at polling). The DB
// adapter (lib/otp/store.ts) is retained as the instant-rollback path and for
// local dev without Valkey.
//
// ioredis speaks the Redis protocol over TCP/TLS, which works against both the
// existing Aiven Valkey (ap-south-1, rediss://) and the local docker valkey:8
// service. The client is a module-level singleton so warm serverless
// invocations reuse the connection. Keys are namespaced `otp:*` and always use
// a hashed email (never raw PII). Errors are surfaced (fail-closed on the store
// path) rather than silently falling back to DB, which would risk split-brain
// codes.

import Redis from 'ioredis';
import { requireValkeyUrl, type OtpConfig } from './config';

const globalForValkey = globalThis as unknown as { __aarvethuOtpValkey?: Redis };

/** valkeyConfigured is true when the active backend is Valkey and it is set up. */
export function valkeyConfigured(cfg: OtpConfig): boolean {
  return cfg.backend === 'valkey' && Boolean(cfg.valkey.url);
}

// getValkey returns the shared client, creating it on first use. A failed
// connection rejects the command (never hangs): maxRetriesPerRequest bounds the
// wait and the retry strategy gives up after a few attempts.
export function getValkey(cfg: OtpConfig): Redis {
  if (!globalForValkey.__aarvethuOtpValkey) {
    const client = new Redis(requireValkeyUrl(cfg), {
      password: cfg.valkey.token || undefined,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: true,
      connectTimeout: 8_000,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1_000)),
    });
    client.on('error', (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(JSON.stringify({ event: 'otp_valkey_error', message: message.slice(0, 120) }));
    });
    globalForValkey.__aarvethuOtpValkey = client;
  }
  return globalForValkey.__aarvethuOtpValkey;
}

// valkeyHealth is the additive /healthz probe. It never throws: an unreachable
// store reports ok=false and the caller keeps `status` unchanged.
export async function valkeyHealth(cfg: OtpConfig): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now();
  try {
    const reply = await getValkey(cfg).ping();
    return { ok: reply === 'PONG', latencyMs: Date.now() - started };
  } catch {
    return { ok: false, latencyMs: Date.now() - started };
  }
}