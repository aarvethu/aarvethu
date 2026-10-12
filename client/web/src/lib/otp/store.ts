// store.ts — the OTP persistence adapter.
//
// Vercel is stateless, so the hashed, single-use, expiring OTP must live in the
// database. AARVETHU already has exactly the right primitive: migration 075's
// platform.fn_email_otp_store / fn_email_otp_consume (SECURITY DEFINER, owned
// by the DB owner, granted to aarvethu_app). Reusing them preserves today's
// exact security posture — hashed, single-use, expiring, attempt-capped and
// resend-cooldown — without a new table or a new migration. The Go server no
// longer calls them; the Vercel handlers do.
//
// The connection is a module-level singleton so warm serverless invocations
// reuse it. OTP_STORE_DSN points at the same Postgres/Neon database as the API
// (aarvethu_app role in production, the local dev database locally).

import { Pool } from 'pg';
import { getConfig, requireStoreDsn, type OtpConfig } from './config';

export type OtpStoreResult = 'stored' | 'cooldown';
export type OtpConsumeResult = 'ok' | 'invalid' | 'expired' | 'too_many' | 'none';

// Cache the pool across hot reloads (dev) and warm invocations (serverless).
const globalForOtp = globalThis as unknown as { __aarvethuOtpPool?: Pool };

function getPool(cfg: OtpConfig): Pool {
  if (!globalForOtp.__aarvethuOtpPool) {
    globalForOtp.__aarvethuOtpPool = new Pool({
      connectionString: requireStoreDsn(cfg),
      max: 2,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      // Neon and most managed Postgres require TLS; local dev usually does not.
      ssl: /sslmode=require|neon\.tech/.test(cfg.storeDsn) ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalForOtp.__aarvethuOtpPool;
}

// storeOTP invalidates any prior unconsumed OTP for email+role and stores the
// new hashed code. Returns 'cooldown' when the last code was minted inside the
// resend window.
export async function storeOTP(
  email: string,
  role: string,
  otpHash: string,
  ttlSeconds: number,
  cooldownSeconds: number,
): Promise<OtpStoreResult> {
  const cfg = getConfig();
  const pool = getPool(cfg);
  const { rows } = await pool.query<{ result: OtpStoreResult }>(
    'SELECT platform.fn_email_otp_store($1::text, $2::text, $3::text, $4::int, $5::int) AS result',
    [email, role, otpHash, ttlSeconds, cooldownSeconds],
  );
  return rows[0]?.result ?? 'stored';
}

// consumeOTP atomically validates the newest unconsumed OTP.
export async function consumeOTP(
  email: string,
  role: string,
  otpHash: string,
  maxAttempts: number,
): Promise<OtpConsumeResult> {
  const cfg = getConfig();
  const pool = getPool(cfg);
  const { rows } = await pool.query<{ result: OtpConsumeResult }>(
    'SELECT platform.fn_email_otp_consume($1::text, $2::text, $3::text, $4::int) AS result',
    [email, role, otpHash, maxAttempts],
  );
  return rows[0]?.result ?? 'none';
}
