// env-report.ts — what THIS deployment can actually see at runtime
// (user-directed 2026-12-08).
//
// Why this exists. Vercel scopes environment variables per environment
// (Production / Preview / Development) and applies a change only to builds made
// after it. A Preview deployment with the OTP vars set for Production alone
// therefore fails both login surfaces at once — the email-OTP request hop 502s
// on an unconfigured SMTP transport and the Google mint hop 500s on the missing
// bridge secret — and the client masks both into "Something went wrong on our
// side", which names nothing. This module turns that silence into a
// self-report.
//
// Safety: it reports PRESENCE and hostnames only. It never returns a secret, a
// DSN, a password, a token or an email address, so its output is safe to log and
// safe to render on a non-production deployment.

import { getConfig, type OtpConfig } from './config';
import { isDevOtpEnabled, qaTestAccountsEnabled, qaTestAccountsServerEnabled } from './dev-mode';

export type EnvReport = {
  /** Vercel's own environment name ("production" | "preview" | "development"). */
  vercel_env: string | null;
  /** The git commit the deployment was built from (Vercel-injected). */
  commit: string | null;
  runtime: string;
  flags: {
    /** Server-side QA gate as resolved by THIS deployment. */
    qa_test_accounts: boolean;
    /** The build-time-inlined NEXT_PUBLIC flag (client bundle + QA panel). */
    qa_test_accounts_public: boolean;
    /** Local-development OTP bypass (never true in a deployed build). */
    dev_otp: boolean;
  };
  otp_store: { backend: 'valkey' | 'db'; dsn: boolean; valkey: boolean };
  smtp: { configured: boolean; host: string | null; port: number; sender: boolean; password: boolean };
  bridge: { host: string | null; secret: boolean };
  /** Environment variables a complete OTP login needs and this deploy lacks. */
  missing: string[];
  /** True when a missing variable would break the email-OTP login path. */
  incomplete: boolean;
};

// hostOf reduces a configured base URL to its host, so a report can name the
// endpoint without leaking a path or any credential embedded in it.
function hostOf(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  try {
    return new URL(value).host || null;
  } catch {
    return 'invalid-url';
  }
}

// missingVars lists the variables a working email-OTP login needs but this
// deployment does not have. Names only — never values.
function missingVars(cfg: OtpConfig): string[] {
  const missing: string[] = [];
  if (!cfg.smtp.host) missing.push('SMTP_HOST');
  if (!cfg.smtp.user) missing.push('SMTP_USERNAME');
  if (!cfg.smtp.pass) missing.push('SMTP_PASSWORD');
  if (cfg.backend === 'valkey') {
    if (!cfg.valkey.url) missing.push('OTP_VALKEY_URL');
  } else if (!cfg.storeDsn) {
    missing.push('OTP_STORE_DSN');
  }
  if (!cfg.secret) missing.push('OTP_EMAIL_SECRET');
  if (!process.env.API_INTERNAL_URL && !process.env.NEXT_PUBLIC_API_URL) {
    missing.push('NEXT_PUBLIC_API_URL');
  }
  if (!qaTestAccountsServerEnabled()) missing.push('QA_TEST_ACCOUNTS_ENABLED');
  return missing;
}

// emailOtpIncomplete reports whether the email-OTP login can work at all: the
// QA allowlist can skip SMTP, but a session still needs the store and the
// bridge secret.
function emailOtpIncomplete(cfg: OtpConfig): boolean {
  const storeMissing = cfg.backend === 'valkey' ? !cfg.valkey.url : !cfg.storeDsn;
  return storeMissing || !cfg.secret;
}

// envReport is the single builder used by the diagnostic route and the login
// banner. Pure and PII-free.
export function envReport(): EnvReport {
  const cfg = getConfig();
  return {
    vercel_env: process.env.VERCEL_ENV || null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
    runtime: process.env.NEXT_RUNTIME || 'nodejs',
    flags: {
      qa_test_accounts: qaTestAccountsServerEnabled(),
      qa_test_accounts_public: qaTestAccountsEnabled(),
      dev_otp: isDevOtpEnabled(),
    },
    otp_store: {
      backend: cfg.backend,
      dsn: Boolean(cfg.storeDsn),
      valkey: Boolean(cfg.valkey.url),
    },
    smtp: {
      configured: Boolean(cfg.smtp.host && cfg.smtp.user && cfg.smtp.pass),
      host: cfg.smtp.host || null,
      port: cfg.smtp.port,
      sender: Boolean(cfg.smtp.sender),
      password: Boolean(cfg.smtp.pass),
    },
    bridge: {
      host: hostOf(cfg.bridgeUrl),
      secret: Boolean(cfg.secret),
    },
    missing: missingVars(cfg),
    incomplete: emailOtpIncomplete(cfg),
  };
}
