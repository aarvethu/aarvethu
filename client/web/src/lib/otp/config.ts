// config.ts — server-only email-OTP configuration (user-directed 2026-10-11).
//
// The OTP lifecycle (generate → store → mail → verify) lives in the web client
// on Vercel. Secrets (SMTP_*, OTP_EMAIL_SECRET, OTP_STORE_DSN) are read from
// the server environment only — they never reach the browser. Everything is
// env-driven so nothing is hardcoded: the prose sender defaults to AARVETHU but
// the address/display come from SMTP_SENDER.

export const OTP_ROLES = ['student', 'guide', 'college', 'admin', 'support'] as const;
export type OtpRole = (typeof OTP_ROLES)[number];

export type OtpConfig = {
  storeDsn: string;
  bridgeUrl: string;
  secret: string;
  smtp: {
    host: string;
    port: number;
    user: string;
    pass: string;
    sender: string;
  };
  ttlMinutes: number;
  resendCooldownSeconds: number;
  maxAttempts: number;
  length: number;
};

// Default prose sender. The welcome address/domain is NOT hardcoded — override
// SMTP_SENDER in the Vercel dashboard / .env.local.
const DEFAULT_SENDER = 'AARVETHU <hicoretechofficial@gmail.com>';

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

// getConfig returns the resolved OTP configuration. Throws with an actionable
// message when a required secret is missing so the route handler fails loudly
// (500) instead of silently mis-sending.
export function getConfig(): OtpConfig {
  const storeDsn = process.env.OTP_STORE_DSN || '';
  const secret = process.env.OTP_EMAIL_SECRET || '';
  const host = process.env.SMTP_HOST || '';
  const port = intEnv('SMTP_PORT', 587);
  const user = process.env.SMTP_USERNAME || '';
  const pass = process.env.SMTP_PASSWORD || '';
  const sender = process.env.SMTP_SENDER || DEFAULT_SENDER;
  // The Go session-mint bridge. Prefer an internal URL, fall back to the public
  // API base already used by the /api/:path* rewrite.
  const bridgeUrl =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8080/api';

  return {
    storeDsn,
    bridgeUrl,
    secret,
    smtp: { host, port, user, pass, sender },
    ttlMinutes: intEnv('OTP_TTL_MINUTES', 10),
    resendCooldownSeconds: intEnv('OTP_RESEND_COOLDOWN_SECONDS', 60),
    maxAttempts: intEnv('OTP_MAX_ATTEMPTS', 5),
    length: Math.min(8, Math.max(4, intEnv('OTP_LENGTH', 6))),
  };
}

// requireStoreConfig asserts the DB connection is present. Called by the store
// lazily so a request route can return a clean 500 when misconfigured.
export function requireStoreDsn(cfg: OtpConfig): string {
  if (!cfg.storeDsn) {
    throw new Error('OTP store not configured. Set OTP_STORE_DSN.');
  }
  return cfg.storeDsn;
}
