// mailer.ts — Nodemailer SMTP transport (ported from the HICORE reference).
//
// A lazy module-level singleton so warm Vercel invocations reuse the pooled
// connection to Gmail. `secure` is true only for port 465 (implicit TLS);
// 587 uses STARTTLS, which Nodemailer negotiates automatically.

import nodemailer, { type Transporter } from 'nodemailer';
import { getConfig, type OtpConfig } from './config';

const globalForMailer = globalThis as unknown as { __aarvethuOtpMailer?: Transporter };

function getTransport(cfg: OtpConfig): Transporter {
  if (!cfg.smtp.host || !cfg.smtp.user || !cfg.smtp.pass) {
    throw new Error(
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
// ("AARVETHU <addr>"), exactly as the HICORE send-otp route does.
export async function sendOTP(to: string, subject: string, html: string, text: string): Promise<void> {
  const cfg = getConfig();
  try {
    await getTransport(cfg).sendMail({ from: cfg.smtp.sender, to, subject, html, text });
  } catch (err) {
    // Gmail answers 535-5.7.8 for a rejected app password. That is a deployment
    // misconfiguration, not a transient failure, so name it in one greppable
    // line (no address, no secret) and let the caller surface the failure.
    if ((err as { code?: string }).code === 'EAUTH') {
      console.error(
        JSON.stringify({
          event: 'otp_smtp_auth_failed',
          remediation:
            'Gmail rejected SMTP_USERNAME/SMTP_PASSWORD. Use a Google App Password for the same account (2-Step Verification on); app passwords are revoked when that account password changes.',
        }),
      );
    }
    throw err;
  }
}
