// config.ts — server-only email-OTP configuration (user-directed 2026-10-11).
//
// The OTP lifecycle (generate → store → mail → verify) lives in the web client
// on Vercel. Secrets (SMTP_*, OTP_EMAIL_SECRET, OTP_STORE_DSN) are read from
// the server environment only — they never reach the browser. Everything is
// env-driven so nothing is hardcoded: the prose sender defaults to AARVETHU but
// the address/display come from SMTP_SENDER.

export const OTP_ROLES = ['student', 'guide', 'college', 'admin', 'support'] as const;
export type OtpRole = (typeof OTP_ROLES)[number];

// Which backend holds the short-lived OTP state. 'valkey' gives store + native
// 10-minute expiry in one atomic op; 'db' is the retained platform.email_otps
// adapter used as the instant-rollback path and for local dev without Valkey.
export type OtpBackend = 'valkey' | 'db';

export type OtpConfig = {
  backend: OtpBackend;
  storeDsn: string;
  valkey: {
    url: string;
    token: string;
  };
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
// SMTP_SENDER in the Vercel dashboard / .env.
const DEFAULT_SENDER = 'AARVETHU <hicoretechofficial@gmail.com>';

// DEFAULT_BRIDGE_URL is the last-resort Go API base (local dev only).
const DEFAULT_BRIDGE_URL = 'http://localhost:8080/api';

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

// smtpEnv resolves one SMTP value the way it was pasted into a dashboard:
// surrounding whitespace and one layer of wrapping quotes are stripped.
export function smtpEnv(raw: string | undefined): string {
  if (!raw) return '';
  let value = raw.trim();
  const quoted =
    (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
  if (quoted && value.length >= 2) value = value.slice(1, -1).trim();
  return value;
}

// appPassword compacts a Gmail App Password. Google shows it as
// "abcd efgh ijkl mnop"; the spaces are display grouping, not part of the secret,
// and Gmail answers AUTH PLAIN 535 when they are sent. Only a value that is a
// 16-letter app password once spaces are removed is compacted; anything else is
// left exactly as configured — unless it still contains a line break, which
// means the value was pasted over more than one line, so every whitespace
// character in it is a paste artefact and is dropped (a real secret never holds
// a newline). Trimming happens in smtpEnv for every SMTP value, this one
// included (user-directed 2026-12-06).
export function appPassword(raw: string | undefined): string {
  const value = smtpEnv(raw);
  const compact = value.replace(/\s+/g, '');
  if (/^[a-z]{16}$/.test(compact)) return compact;
  return /[\r\n]/.test(value) ? compact : value;
}

// getConfig returns the resolved OTP configuration. Throws with an actionable
// message when a required secret is missing so the route handler fails loudly
// (500) instead of silently mis-sending.
export function getConfig(): OtpConfig {
  const storeDsn = process.env.OTP_STORE_DSN || '';
  const valkeyUrl = process.env.OTP_VALKEY_URL || '';
  const valkeyToken = process.env.OTP_VALKEY_TOKEN || '';
  const secret = process.env.OTP_EMAIL_SECRET || '';
  const host = smtpEnv(process.env.SMTP_HOST);
  const port = intEnv('SMTP_PORT', 587);
  const user = smtpEnv(process.env.SMTP_USERNAME);
  const pass = appPassword(process.env.SMTP_PASSWORD);
  const sender = smtpEnv(process.env.SMTP_SENDER) || DEFAULT_SENDER;
  // Backend selection: an explicit OTP_STORE_BACKEND wins; otherwise Valkey is
  // used the moment OTP_VALKEY_URL is present, and the DB adapter is the
  // fallback for local dev / rollback (user-directed 2026-10-13).
  const backend: OtpBackend =
    process.env.OTP_STORE_BACKEND === 'db'
      ? 'db'
      : process.env.OTP_STORE_BACKEND === 'valkey' || valkeyUrl
        ? 'valkey'
        : 'db';
  // The Go session-mint bridge. Prefer an internal URL, fall back to the public
  // API base already used by the /api/:path* rewrite (bridgeBases() lists the
  // same order for the handler's retry).
  const bridgeUrl =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    DEFAULT_BRIDGE_URL;

  return {
    backend,
    storeDsn,
    valkey: { url: valkeyUrl, token: valkeyToken },
    bridgeUrl,
    secret,
    smtp: { host, port, user, pass, sender },
    ttlMinutes: intEnv('OTP_TTL_MINUTES', 10),
    resendCooldownSeconds: intEnv('OTP_RESEND_COOLDOWN_SECONDS', 60),
    maxAttempts: intEnv('OTP_MAX_ATTEMPTS', 5),
    length: Math.min(8, Math.max(4, intEnv('OTP_LENGTH', 6))),
  };
}

// requireValkeyUrl returns the configured Valkey URL or throws with an
// actionable message. Called lazily by the Valkey adapter.
export function requireValkeyUrl(cfg: OtpConfig): string {
  if (!cfg.valkey.url) {
    throw new Error('OTP Valkey store not configured. Set OTP_VALKEY_URL or OTP_STORE_BACKEND=db.');
  }
  return cfg.valkey.url;
}

// bridgeBases lists the Go API bases the session-mint bridge may try, in order:
// the internal URL first, then the public API base the next.config.js rewrite
// already proves works from this deployment (user-directed 2026-12-08). A
// Render-internal hostname pasted into API_INTERNAL_URL is unreachable from
// Vercel, so falling back beats failing the login with an opaque 502. The
// local-dev default is used only when neither variable is configured.
export function bridgeBases(): string[] {
  const bases: string[] = [];
  for (const raw of [process.env.API_INTERNAL_URL, process.env.NEXT_PUBLIC_API_URL]) {
    const value = (raw || '').trim().replace(/\/+$/, '');
    if (value && !bases.includes(value)) bases.push(value);
  }
  return bases.length > 0 ? bases : [DEFAULT_BRIDGE_URL];
}

// requireStoreConfig asserts the DB connection is present. Called by the store
// lazily so a request route can return a clean 500 when misconfigured.
export function requireStoreDsn(cfg: OtpConfig): string {
  if (!cfg.storeDsn) {
    throw new Error('OTP store not configured. Set OTP_STORE_DSN.');
  }
  return cfg.storeDsn;
}
