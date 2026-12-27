// valkey-store.ts — the Valkey-backed OTP adapter (user-directed 2026-10-13).
//
// Behavior-identical to the retained DB adapter (lib/otp/store.ts): hashed,
// single-use, attempt-capped, resend-cooldown, 10-minute expiry. Only the
// backend changes. Two Lua scripts make each operation atomic:
//
//  • store   — NX cooldown guard + hash write + native EX TTL in one call.
//  • consume — attempt cap + constant-time-ish hash compare + DEL.
//
// A separate tombstone key (`otp:exp:…`, TTL = code TTL + grace) preserves the
// DB contract's distinct `expired` outcome: once the code key expires natively,
// the tombstone still proves a code once existed, so a late submission gets 410
// rather than the 404 `none`.

import { getConfig, type OtpConfig } from './config';
import { getValkey } from './valkey';
import { hashOTP } from './crypto';
import { normalizeEmail } from '../email';

export type OtpStoreResult = 'stored' | 'cooldown';
export type OtpConsumeResult = 'ok' | 'invalid' | 'expired' | 'too_many' | 'none';

// Tombstone grace beyond the code TTL so `expired` stays distinguishable.
const TOMBSTONE_GRACE_SECONDS = 900;

const STORE_SCRIPT = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 'cooldown'
end
redis.call('HSET', KEYS[1], 'hash', ARGV[1], 'attempts', '0')
redis.call('EXPIRE', KEYS[1], ARGV[2])
redis.call('SET', KEYS[3], '1', 'EX', ARGV[4])
if tonumber(ARGV[3]) > 0 then
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[3])
end
return 'stored'
`;

const CONSUME_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  if redis.call('EXISTS', KEYS[2]) == 1 then
    return 'expired'
  end
  return 'none'
end
local attempts = tonumber(redis.call('HGET', KEYS[1], 'attempts') or '0')
local max = tonumber(ARGV[2])
if attempts >= max then
  return 'too_many'
end
local stored = redis.call('HGET', KEYS[1], 'hash')
if stored == ARGV[1] then
  redis.call('DEL', KEYS[1], KEYS[2])
  return 'ok'
end
attempts = attempts + 1
redis.call('HSET', KEYS[1], 'attempts', attempts)
if attempts >= max then
  return 'too_many'
end
return 'invalid'
`;

// keys returns the code / cooldown / tombstone keys for an email + purpose.
// The email is SHA-256 hashed — raw PII never enters the keyspace.
function keys(email: string, purpose: string): { code: string; cool: string; tomb: string } {
  const h = hashOTP(normalizeEmail(email));
  return {
    code: `otp:code:${purpose}:${h}`,
    cool: `otp:cool:${purpose}:${h}`,
    tomb: `otp:exp:${purpose}:${h}`,
  };
}

function asResult<T extends string>(value: unknown, fallback: T): T {
  return typeof value === 'string' ? (value as T) : fallback;
}

// storeOTP invalidates any prior unconsumed code for email+purpose and stores
// the new hashed code with a native TTL. Returns 'cooldown' when the last code
// was minted inside the resend window.
export async function storeOTP(
  email: string,
  purpose: string,
  otpHash: string,
  ttlSeconds: number,
  cooldownSeconds: number,
): Promise<OtpStoreResult> {
  const cfg = getConfig();
  const { code, cool, tomb } = keys(email, purpose);
  const reply = await getValkey(cfg).eval(
    STORE_SCRIPT,
    3,
    code,
    cool,
    tomb,
    otpHash,
    String(ttlSeconds),
    String(cooldownSeconds),
    String(ttlSeconds + TOMBSTONE_GRACE_SECONDS),
  );
  return asResult<OtpStoreResult>(reply, 'stored');
}

// consumeOTP atomically validates the stored code against the attempt cap.
export async function consumeOTP(
  email: string,
  purpose: string,
  otpHash: string,
  maxAttempts: number,
): Promise<OtpConsumeResult> {
  const cfg = getConfig();
  const { code, tomb } = keys(email, purpose);
  const reply = await getValkey(cfg).eval(
    CONSUME_SCRIPT,
    2,
    code,
    tomb,
    otpHash,
    String(maxAttempts),
  );
  return asResult<OtpConsumeResult>(reply, 'none');
}

/** valkeyStoreConfigured mirrors valkeyConfigured for the selector. */
export function valkeyStoreConfigured(cfg: OtpConfig = getConfig()): boolean {
  return cfg.backend === 'valkey' && Boolean(cfg.valkey.url);
}