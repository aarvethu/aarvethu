// otp_mailer.go — OTP delivery abstraction (user-directed, 2026-10-11).
//
// The identity service sends email OTP codes through this interface so the
// transport is swappable and testable. Production uses a plain SMTP relay
// (SES/SendGrid/Mailgun all speak SMTP), so there is no vendor SDK lock-in;
// when SMTP is unconfigured the flow falls back to a code-logging dev mailer
// so registration/login stay usable locally.
package identity

import (
	"context"
	"crypto/tls"
	"fmt"
	"log/slog"
	"net"
	"net/smtp"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

// OTPMailer delivers a one-time code to an email address.
type OTPMailer interface {
	SendOTP(ctx context.Context, email, code string) error
}

// NewMailer returns an SMTP mailer when a host is configured, else the
// code-logging dev mailer.
func NewMailer(cfg config.EmailConfig) OTPMailer {
	if cfg.SMTPConfigured() {
		return &smtpMailer{cfg: cfg}
	}
	return devLogMailer{}
}

// devLogMailer logs the code instead of sending it. This is the documented
// dev fallback — production always configures SMTP_HOST.
type devLogMailer struct{}

func (devLogMailer) SendOTP(_ context.Context, email, code string) error {
	slog.Warn("email OTP (dev mailer — no SMTP configured)", "email", email, "code", code)
	return nil
}

// smtpMailer sends via a STARTTLS-capable SMTP relay.
type smtpMailer struct{ cfg config.EmailConfig }

func (m *smtpMailer) SendOTP(ctx context.Context, email, code string) error {
	addr := net.JoinHostPort(m.cfg.SMTPHost, fmt.Sprintf("%d", m.cfg.SMTPPort))

	dialer := &net.Dialer{Timeout: 10 * time.Second}
	conn, err := dialer.DialContext(ctx, "tcp", addr)
	if err != nil {
		return fmt.Errorf("smtp dial: %w", err)
	}
	// Bound the whole exchange regardless of ctx cancellation (net/smtp does
	// not take a context).
	_ = conn.SetDeadline(time.Now().Add(15 * time.Second))

	c, err := smtp.NewClient(conn, m.cfg.SMTPHost)
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("smtp client: %w", err)
	}
	defer c.Close()

	if ok, _ := c.Extension("STARTTLS"); ok {
		if err := c.StartTLS(&tls.Config{ServerName: m.cfg.SMTPHost}); err != nil {
			return fmt.Errorf("smtp starttls: %w", err)
		}
	}
	if m.cfg.SMTPUser != "" {
		auth := smtp.PlainAuth("", m.cfg.SMTPUser, m.cfg.SMTPPass, m.cfg.SMTPHost)
		if ok, _ := c.Extension("AUTH"); ok {
			if err := c.Auth(auth); err != nil {
				return fmt.Errorf("smtp auth: %w", err)
			}
		}
	}
	if err := c.Mail(m.cfg.From); err != nil {
		return fmt.Errorf("smtp mail: %w", err)
	}
	if err := c.Rcpt(email); err != nil {
		return fmt.Errorf("smtp rcpt: %w", err)
	}
	w, err := c.Data()
	if err != nil {
		return fmt.Errorf("smtp data: %w", err)
	}
	if _, err := w.Write([]byte(m.message(email, code))); err != nil {
		_ = w.Close()
		return fmt.Errorf("smtp write: %w", err)
	}
	if err := w.Close(); err != nil {
		return fmt.Errorf("smtp close: %w", err)
	}
	return c.Quit()
}

// message builds a minimal RFC 5322 text/plain OTP email.
func (m *smtpMailer) message(email, code string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "From: %s\r\n", m.cfg.From)
	fmt.Fprintf(&b, "To: %s\r\n", email)
	fmt.Fprintf(&b, "Subject: Your AARVETHU verification code\r\n")
	fmt.Fprintf(&b, "MIME-Version: 1.0\r\n")
	fmt.Fprintf(&b, "Content-Type: text/plain; charset=\"UTF-8\"\r\n")
	fmt.Fprintf(&b, "\r\n")
	fmt.Fprintf(&b, "Your AARVETHU verification code is %s.\r\n", code)
	fmt.Fprintf(&b, "It expires in %d minutes. If you did not request this, ignore this email.\r\n",
		int(m.cfg.OTPTTL.Minutes()))
	return b.String()
}
