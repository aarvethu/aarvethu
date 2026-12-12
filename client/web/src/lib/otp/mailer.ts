// mailer.ts — Nodemailer SMTP transport (ported from the HICORE reference).
//
// A lazy module-level singleton so warm Vercel invocations reuse the pooled
// connection to Gmail. `secure` is true only for port 465 (implicit TLS);
// 587 uses STARTTLS, which Nodemailer negotiates automatically.
//
// Every failure leaves here as a SmtpError carrying a classified code, so the
// route handlers can answer with a structured error instead of an opaque 502
// (user-directed 2026-12-06).

import nodemailer, { type Transporter } from 'nodemailer';
import { getConfig, type OtpConfig } from './config';

// SmtpErrorCode is the machine-readable failure class a route returns to the
// caller and logs. Never derived from user input.
export type SmtpErrorCode =
  | 'SMTP_NOT_CONFIGURED'
  | 'SMTP_AUTH_FAILED'
  | 'SMTP_UNREACHABLE'
  | 'SMTP_SEND_FAILED';

// SmtpError carries the classified code plus Nodemailer's own err.code (when it
// supplied one), so no caller has to parse an error message. Messages never
// contain the recipient address or the secret.
export class SmtpError extends Error {
  readonly code: SmtpErrorCode;
  readonly smtpCode?: string;

  constructor(code: SmtpErrorCode, message: string, smtpCode?: string) {
    super(message);
    this.name = 'SmtpError';
    this.code = code;
    this.smtpCode = smtpCode;
  }
}

// Codes that mean "could not reach the SMTP server" rather than "the server
// rejected this message". Gmail also answers EAUTH (535-5.7.8) for a rejected
// app password, which is a deployment misconfiguration, so it gets its own code.
const UNREACHABLE_CODES = new Set([
  'ESOCKET',
  'ETIMEDOUT',
  'ECONNECTION',
  'ECONNREFUSED',
  'ECONNRESET',
  'EDNS',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

const AUTH_REMEDIATION =
  'Gmail rejected SMTP_USERNAME/SMTP_PASSWORD. Use a Google App Password for the same account (2-Step Verification on); app passwords are revoked when that account password changes.';

// toSmtpError classifies anything thrown by the transport. An SmtpError is
// returned unchanged so a configuration failure keeps its own code.
export function toSmtpError(err: unknown): SmtpError {
  if (err instanceof SmtpError) return err;
  const raw = (err as { code?: unknown } | null)?.code;
  const smtpCode = typeof raw === 'string' ? raw : undefined;
  const code: SmtpErrorCode =
    smtpCode === 'EAUTH'
      ? 'SMTP_AUTH_FAILED'
      : smtpCode && UNREACHABLE_CODES.has(smtpCode)
        ? 'SMTP_UNREACHABLE'
        : 'SMTP_SEND_FAILED';
  return new SmtpError(code, err instanceof Error ? err.message : 'SMTP send failed', smtpCode);
}

// Cache the transport across hot reloads (dev) and warm invocations (serverless).
const globalForMailer = globalThis as unknown as { __aarvethuOtpMailer?: Transporter };

function getTransport(cfg: OtpConfig): Transporter {
  if (!cfg.smtp.host || !cfg.smtp.user || !cfg.smtp.pass) {
    throw new SmtpError(
      'SMTP_NOT_CONFIGURED',
      'SMTP not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_SENDER.',
    );
  }
  if (!globalForMailer.__aarvethuOtpMailer) {
    globalForMailer.__aarvethuOtpMailer = nodemailer.createTransport({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.port === 465,
      auth: { user: cfg.smtp.user, pass: cfg.smtp.pass },
    });
  }
  return globalForMailer.__aarvethuOtpMailer;
}

// sendOTP delivers the code. `from` is passed verbatim from SMTP_SENDER
// ("AARVETHU <addr>"), exactly as the HICORE send-otp route does. A failure
// throws an SmtpError (code + Nodemailer's own code) after one greppable log
// line with no address and no secret in it.
export async function sendOTP(to: string, subject: string, html: string, text: string): Promise<void> {
  const cfg = getConfig();
  try {
    await getTransport(cfg).sendMail({ from: cfg.smtp.sender, to, subject, html, text });
  } catch (err) {
    const failure = toSmtpError(err);
    console.error(
      JSON.stringify({
        event: 'otp_smtp_send_failed',
        code: failure.code,
        smtp_code: failure.smtpCode ?? null,
        host: cfg.smtp.host || null,
        port: cfg.smtp.port,
        ...(failure.code === 'SMTP_AUTH_FAILED' ? { remediation: AUTH_REMEDIATION } : {}),
      }),
    );
    throw failure;
  }
}
