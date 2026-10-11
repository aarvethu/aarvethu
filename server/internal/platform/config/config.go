// Package config loads all server configuration from environment variables.
// The only env file is server/.env (Phase 0 §0.11). No .env.example or .env.local.
package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds all server configuration loaded from env vars.
type Config struct {
	Port   string
	Env    string
	DB     DBConfig
	Valkey ValkeyConfig
	R2     R2Config
	JWT    JWTConfig
	CORS   CORSConfig
	// RateLimit tunes the fixed-window limiter. Two independent budget classes
	// (server-architecture.md §4): public catalog reads (the landing/search hot
	// path) get the generous budget, while auth/mutations/consoles keep the
	// strict budget where abuse protection matters.
	RateLimit RateLimitConfig
	// Payment gateway (Razorpay) is DISABLED as a gateway — the admissions
	// payment flow stays functional through the internal mock gateway only.
	// The real-Razorpay config fields + env reads are commented out (user-
	// directed deviation, 2026-09-15). See AGENTS.md §3.2.
	// Payment         PaymentConfig
	BankEncryptionKey  string
	CleanupRunInterval time.Duration
	// WS holds the realtime WebSocket limits and Origin allowlist. Realtime is
	// the read-side push channel replacing the doc'd long-poll (server-architecture
	// §5.6a); all values are env-tunable via WS_*.
	WS WSConfig
	// OTPDevCode is the accepted OTP (dev mock) for BOTH student registration
	// and student OTP login. See AGENTS.md §3.2 — the mobile+OTP check rides
	// the documented dev-mock surface.
	OTPDevCode string
	// OTPMockEnabled toggles the student mobile+OTP dev-mock REGARDLESS of
	// environment. User-directed deviation (2026-09-15): the mock OTP stays
	// active in production for now, decoupled from isProduction (which still
	// governs cookie Secure/CSRF). Defaults on; set OTP_MOCK_ENABLED=false to
	// disable.
	OTPMockEnabled bool
	// Email holds the production email+OTP auth configuration: the SMTP relay
	// used to deliver OTPs and the OTP policy (length/TTL/attempts/cooldown).
	// When SMTP is unconfigured the identity service falls back to a
	// code-logging dev mailer so the flow stays usable in dev.
	Email EmailConfig
	// LogLevel is the minimum slog level (LOG_LEVEL). Empty means
	// environment-derived: debug in development, info otherwise. See
	// internal/platform/observability.
	LogLevel string
	// Incidents configures the incident capture pipeline (§3.11). Capture is
	// real (no mock): the async writer persists to system.incident_log.
	Incidents IncidentConfig
	// AuditLog configures the audit_log retention scheduler. The audit trail is
	// append-only for UPDATE; this job is the single path allowed to DELETE rows
	// older than the retention window (user-directed §12.8 narrowing,
	// migration 071). It runs at a fixed wall-clock time in IST.
	AuditLog AuditLogConfig
}

// EmailConfig tunes the email+OTP auth flow (user-directed, 2026-10-11).
// OTP delivery is a plain SMTP relay so any provider (SES/SendGrid/Mailgun)
// works day-1 without a vendor SDK. When SMTPHost is empty the identity service
// uses a code-logging dev mailer (OTP is logged at WARN) rather than failing.
type EmailConfig struct {
	// OTPEnabled turns the email+OTP flow on (EMAIL_OTP_ENABLED). When false
	// the /auth/email/otp/* routes reject with a clear "disabled" error.
	OTPEnabled bool
	// OTPLength is the number of digits in a generated code (EMAIL_OTP_LENGTH).
	OTPLength int
	// OTPTTL is how long a code stays valid (EMAIL_OTP_TTL).
	OTPTTL time.Duration
	// OTPMaxAttempts caps wrong-code tries before a code is dead
	// (EMAIL_OTP_MAX_ATTEMPTS).
	OTPMaxAttempts int
	// OTPResendCooldown throttles re-sends per email+role
	// (EMAIL_OTP_RESEND_COOLDOWN).
	OTPResendCooldown time.Duration
	// SMTP relay settings (SMTP_HOST/PORT/USER/PASS/FROM). STARTTLS is used
	// when the server advertises it.
	SMTPHost string
	SMTPPort int
	SMTPUser string
	SMTPPass string
	From     string
	// MobileOTPMock makes POST /student/mobile/verify accept any 6-digit code
	// (MOBILE_OTP_MOCK). Temporary: flip to false once SMS delivery ships.
	MobileOTPMock bool
}

// SMTPConfigured reports whether a real SMTP relay is configured.
func (c EmailConfig) SMTPConfigured() bool { return c.SMTPHost != "" }

// AuditLogConfig tunes the nightly audit_log retention prune.
type AuditLogConfig struct {
	// Enabled turns the scheduler on/off (AUDIT_LOG_PRUNE_ENABLED).
	Enabled bool
	// RetentionDays is the age at which an audit row is pruned
	// (AUDIT_LOG_RETENTION_DAYS). Default 7.
	RetentionDays int
	// PruneAt is the daily wall-clock run time "HH:MM" in IST
	// (AUDIT_LOG_PRUNE_AT). Default "00:00" (midnight IST).
	PruneAt string
}

// IncidentConfig tunes the incident pipeline. Every knob is env-tunable so the
// pipeline can be disabled, damped or resized without a client release.
type IncidentConfig struct {
	// Enabled turns server-side capture on/off (INCIDENT_CAPTURE_ENABLED).
	Enabled bool
	// SampleRatePct is the percentage of qualifying events written (0–100).
	// WARN/ERROR/CRITICAL always qualify; 4xx only at a sampled rate.
	SampleRatePct int
	// QueueSize bounds the in-memory buffer. When full, entries are dropped and
	// counted (never blocking a response).
	QueueSize int
	// FlushInterval is how often the writer flushes a partial batch.
	FlushInterval time.Duration
	// MaxBatch caps how many rows one INSERT carries.
	MaxBatch int
	// MaxBodyBytes caps a client-reported body (POST /api/incidents).
	MaxBodyBytes int
	// RetentionDays is the age at which an incident row is pruned.
	RetentionDays int
	// ArchiveAfterDays is the age at which a month partition is archived to R2
	// by the cleanup job before final pruning.
	ArchiveAfterDays int
}

type DBConfig struct {
	DSN              string
	MaintDSN         string // superuser DSN used ONLY by the migrate tool for seeding (RLS bypass)
	MaxConns         int
	MinConns         int
	StatementTimeout time.Duration
	// KeepaliveInterval is how often the server pings Postgres to keep a
	// scale-to-zero compute (Neon) awake. pgxpool's own health check only
	// destroys expired connections; it never pings idle ones, so without this
	// loop the first request after an idle period pays the full cold-wake
	// penalty. 0 disables the loop; the 60s default is far below Neon's
	// autosuspend window, so a running API keeps the compute warm.
	KeepaliveInterval time.Duration
}

type ValkeyConfig struct {
	Addr     string
	Password string
	DB       int
	// TLS enables TLS for the Valkey connection. Managed Valkey providers
	// (Aiven) require TLS (rediss://); local Docker Valkey is plaintext. The
	// Render dashboard sets VALKEY_TLS=true; local dev leaves it false.
	TLS bool
}

type R2Config struct {
	AccountID string
	AccessKey string
	SecretKey string
	Bucket    string
	Endpoint  string
}

type JWTConfig struct {
	Secret     string
	AccessTTL  time.Duration
	RefreshTTL time.Duration
}

type CORSConfig struct {
	Origins []string
}

// RateLimitConfig bounds requests per client over a fixed 60s window. Three
// classes (server-architecture.md §4):
//
//   - public  — anonymous GET/HEAD reads on /api/colleges*, /api/partners,
//     /api/legal/* and the /api/ws upgrade. Generous; the landing/search hot
//     path. These reads never consume the strict budget.
//   - strict  — everything else under /api (auth bootstrap/OTP/refresh, all
//     mutations, all console reads). Keyed by authenticated identity when
//     present, so one NAT/proxy share cannot collapse every user.
//   - internal — /healthz and non-/api paths: never limited (a health probe
//     must not be able to read as an unhealthy service).
//
// The effective ceiling for a class is limit + burst (never max()); burst is a
// genuine small allowance above the steady rate, not a replacement for it.
type RateLimitConfig struct {
	// PublicPerMinute / PublicBurst apply to public reads. A single landing
	// page visit costs a handful of requests, so the default leaves headroom
	// for many visitors/min/client. RATE_LIMIT_PER_MINUTE / RATE_LIMIT_BURST
	// remain aliases for these two knobs.
	PublicPerMinute int
	PublicBurst     int
	// StrictPerMinute / StrictBurst apply to auth, mutations and console routes.
	StrictPerMinute int
	StrictBurst     int
	// IPCeilingPerMinute is the coarse per-IP abuse ceiling applied on top of
	// per-client keying. It tolerates NAT/proxy sharing (defaults high) but
	// stops a client that deletes its client cookie from getting an unbounded
	// number of buckets. It backs both the public (ipceil) and the strict
	// non-identity (strictceil) ceilings; authenticated u: keys are exempt.
	IPCeilingPerMinute int
	// CredentialIPCeilingPerMinute is the per-IP ceiling for credential
	// bootstrap routes (login/register/otp/*/email-check). Cookie keying makes
	// those buckets per-browser, so this replaces the shared-node bucket that
	// accidentally bounded brute force before: an attacker rotating client
	// cookies must still be capped per source IP.
	CredentialIPCeilingPerMinute int
	// ClientIPHeader names the header carrying the client IP in production.
	// Defaults to X-Forwarded-For; CF-Connecting-IP / X-Real-IP are also
	// supported when named explicitly.
	ClientIPHeader string
	// TrustedHops is the number of trusted proxies between the client and the
	// API. The client IP is counted from the RIGHT of the forwarded chain, so
	// a client-supplied prefix can never move its own bucket. The observed
	// production chain is browser → Vercel → Cloudflare → Render edge → Render
	// internal LB = 4 appends (see docs/DEPLOYMENT.md §3 / server-architecture
	// §4); dev is a direct connection = 1. A wrong value collapses many users
	// into one bucket. The env var always wins; when unset the default is
	// environment-derived (production=4, otherwise 1).
	TrustedHops int
}

// defaultTrustedHops returns the environment-derived hop count used when
// TRUSTED_PROXY_HOPS is unset. Production is the observed
// browser → Vercel → Cloudflare → Render edge → Render internal LB chain = 4
// appends (forensic log evidence: a REST line's resolved ip must equal the
// leftmost of 4 X-Forwarded-For entries). Every other environment is a direct
// connection to the API = 1.
func defaultTrustedHops(env string) int {
	if env == "production" {
		return 4
	}
	return 1
}

// WSConfig tunes the realtime WebSocket channel (server-architecture §5.6a).
// These bound resource use per connection: they are what keep an idle realtime
// conn at a few KB of RAM with zero DB connections held.
type WSConfig struct {
	// Origins is the strict Origin allowlist for the WS handshake (same list
	// as CORS_ORIGINS). WS handshake CSRF defense — CORS alone does not block
	// GET upgrades.
	Origins []string
	// MaxConnsPerUser caps concurrent connections per user identity.
	MaxConnsPerUser int
	// MaxLifetime caps a single connection's lifetime (session revocation
	// stays meaningful given 15m access tokens).
	MaxLifetime time.Duration
	// PingInterval is how often the server pings the client.
	PingInterval time.Duration
	// MaxMessageRate caps client→server messages per second per conn
	// (misbehaving client → close 1008).
	MaxMessageRate int
	// TicketTTL is how long a one-time WS ticket stays valid.
	TicketTTL time.Duration
}

// Razorpay gateway disabled — see AGENTS.md §3.2 / config.Config comment.
// type PaymentConfig struct {
// 	Mode           string
// 	RazorpayKeyID  string
// 	RazorpaySecret string
// 	WebhookSecret  string
// }

// Load reads all configuration from environment variables.
// It validates that required fields are present and panics if any are missing.
func Load() (*Config, error) {
	env := getEnv("ENV", "development")
	cfg := &Config{
		Port: getEnv("PORT", "8080"),
		Env:  env,
		DB: DBConfig{
			DSN:               getEnv("DB_DSN", ""),
			MaintDSN:          getEnv("DB_MAINT_DSN", ""),
			MaxConns:          getEnvInt("PGPOOL_MAX_CONNS", 25),
			MinConns:          getEnvInt("PGPOOL_MIN_CONNS", 5),
			StatementTimeout:  getEnvDuration("PG_STATEMENT_TIMEOUT", 8*time.Second),
			KeepaliveInterval: getEnvDuration("DB_KEEPALIVE_INTERVAL", 60*time.Second),
		},
		Valkey: ValkeyConfig{
			Addr:     getEnv("VALKEY_ADDR", "localhost:6379"),
			Password: getEnv("VALKEY_PASSWORD", ""),
			DB:       getEnvInt("VALKEY_DB", 0),
			TLS:      getEnv("VALKEY_TLS", "false") == "true",
		},
		R2: R2Config{
			AccountID: getEnv("R2_ACCOUNT_ID", ""),
			AccessKey: getEnv("R2_ACCESS_KEY", ""),
			SecretKey: getEnv("R2_SECRET_KEY", ""),
			Bucket:    getEnv("R2_BUCKET", "aarvethu-documents"),
			Endpoint:  getEnv("R2_ENDPOINT", ""),
		},
		JWT: JWTConfig{
			Secret:     getEnv("JWT_SECRET", ""),
			AccessTTL:  getEnvDuration("JWT_ACCESS_TTL", 15*time.Minute),
			RefreshTTL: getEnvDuration("JWT_REFRESH_TTL", 720*time.Hour),
		},
		CORS: CORSConfig{
			Origins: strings.Split(getEnv("CORS_ORIGINS", "http://localhost:3000"), ","),
		},
		RateLimit: RateLimitConfig{
			PublicPerMinute: getEnvInt("RATE_LIMIT_PUBLIC_PER_MINUTE", getEnvInt("RATE_LIMIT_PER_MINUTE", 600)),
			PublicBurst:     getEnvInt("RATE_LIMIT_PUBLIC_BURST", getEnvInt("RATE_LIMIT_BURST", 600)),
			StrictPerMinute: getEnvInt("RATE_LIMIT_STRICT_PER_MINUTE", 120),
			StrictBurst:     getEnvInt("RATE_LIMIT_STRICT_BURST", 180),

			IPCeilingPerMinute:           getEnvInt("RATE_LIMIT_IP_CEILING_PER_MINUTE", 3000),
			CredentialIPCeilingPerMinute: getEnvInt("RATE_LIMIT_CREDENTIAL_IP_CEILING_PER_MINUTE", 100),
			ClientIPHeader:               getEnv("CLIENT_IP_HEADER", "X-Forwarded-For"),
			TrustedHops:                  getEnvInt("TRUSTED_PROXY_HOPS", defaultTrustedHops(env)),
		},
		// Payment: PaymentConfig{
		// 	Mode:           getEnv("PAYMENT_MODE", "sandbox"),
		// 	RazorpayKeyID:  getEnv("RAZORPAY_KEY_ID", ""),
		// 	RazorpaySecret: getEnv("RAZORPAY_KEY_SECRET", ""),
		// 	WebhookSecret:  getEnv("RAZORPAY_WEBHOOK_SECRET", ""),
		// },
		BankEncryptionKey:  getEnv("BANK_ENCRYPTION_KEY", ""),
		CleanupRunInterval: getEnvDuration("CLEANUP_RUN_INTERVAL", 24*time.Hour),
		WS: WSConfig{
			Origins:         strings.Split(getEnv("WS_ORIGINS", getEnv("CORS_ORIGINS", "http://localhost:3000")), ","),
			MaxConnsPerUser: getEnvInt("WS_MAX_CONNS_PER_USER", 5),
			MaxLifetime:     getEnvDuration("WS_MAX_LIFETIME", 30*time.Minute),
			PingInterval:    getEnvDuration("WS_PING_INTERVAL", 25*time.Second),
			MaxMessageRate:  getEnvInt("WS_MAX_MESSAGE_RATE", 10),
			TicketTTL:       getEnvDuration("WS_TICKET_TTL", 30*time.Second),
		},
		OTPDevCode:     getEnv("OTP_DEV_CODE", "123456"),
		OTPMockEnabled: getEnvBool("OTP_MOCK_ENABLED", true),
		Email: EmailConfig{
			OTPEnabled:        getEnvBool("EMAIL_OTP_ENABLED", true),
			OTPLength:         getEnvInt("EMAIL_OTP_LENGTH", 6),
			OTPTTL:            getEnvDuration("EMAIL_OTP_TTL", 10*time.Minute),
			OTPMaxAttempts:    getEnvInt("EMAIL_OTP_MAX_ATTEMPTS", 5),
			OTPResendCooldown: getEnvDuration("EMAIL_OTP_RESEND_COOLDOWN", 60*time.Second),
			SMTPHost:          getEnv("SMTP_HOST", ""),
			SMTPPort:          getEnvInt("SMTP_PORT", 587),
			SMTPUser:          getEnv("SMTP_USER", ""),
			SMTPPass:          getEnv("SMTP_PASS", ""),
			From:              getEnv("SMTP_FROM", "no-reply@aarvethu.com"),
			MobileOTPMock:     getEnvBool("MOBILE_OTP_MOCK", true),
		},
		LogLevel:       getEnv("LOG_LEVEL", ""),
		Incidents: IncidentConfig{
			Enabled:          getEnvBool("INCIDENT_CAPTURE_ENABLED", true),
			SampleRatePct:    getEnvInt("INCIDENT_SAMPLE_RATE_PCT", 100),
			QueueSize:        getEnvInt("INCIDENT_QUEUE_SIZE", 2048),
			FlushInterval:    getEnvDuration("INCIDENT_FLUSH_INTERVAL", time.Second),
			MaxBatch:         getEnvInt("INCIDENT_MAX_BATCH", 50),
			MaxBodyBytes:     getEnvInt("INCIDENT_MAX_BODY_BYTES", 8*1024),
			RetentionDays:    getEnvInt("INCIDENT_RETENTION_DAYS", 90),
			ArchiveAfterDays: getEnvInt("INCIDENT_ARCHIVE_AFTER_DAYS", 30),
		},
		AuditLog: AuditLogConfig{
			Enabled:       getEnvBool("AUDIT_LOG_PRUNE_ENABLED", true),
			RetentionDays: getEnvInt("AUDIT_LOG_RETENTION_DAYS", 7),
			PruneAt:       getEnv("AUDIT_LOG_PRUNE_AT", "00:00"),
		},
	}

	if err := cfg.validate(); err != nil {
		return nil, err
	}
	return cfg, nil
}

func (c *Config) validate() error {
	if c.DB.DSN == "" {
		return fmt.Errorf("DB_DSN is required")
	}
	if c.JWT.Secret == "" {
		return fmt.Errorf("JWT_SECRET is required")
	}
	if len(c.JWT.Secret) < 32 {
		return fmt.Errorf("JWT_SECRET must be at least 32 bytes")
	}
	// Never let the strict budget exceed the public one: a copy-paste that
	// silently inverted them would weaken auth/mutation protection
	// (server-architecture.md §4).
	if strict, public := c.RateLimit.StrictPerMinute+c.RateLimit.StrictBurst,
		c.RateLimit.PublicPerMinute+c.RateLimit.PublicBurst; strict > public {
		return fmt.Errorf("rate limit: strict ceiling %d must not exceed public ceiling %d", strict, public)
	}
	if c.RateLimit.TrustedHops < 1 {
		return fmt.Errorf("TRUSTED_PROXY_HOPS must be at least 1")
	}
	if c.Email.OTPLength < 4 || c.Email.OTPLength > 8 {
		return fmt.Errorf("EMAIL_OTP_LENGTH must be between 4 and 8")
	}
	if c.Email.OTPTTL <= 0 {
		return fmt.Errorf("EMAIL_OTP_TTL must be positive")
	}
	if c.Email.OTPMaxAttempts < 1 {
		return fmt.Errorf("EMAIL_OTP_MAX_ATTEMPTS must be at least 1")
	}
	if c.Email.OTPResendCooldown < 0 {
		return fmt.Errorf("EMAIL_OTP_RESEND_COOLDOWN must not be negative")
	}
	if c.Incidents.SampleRatePct < 0 || c.Incidents.SampleRatePct > 100 {
		return fmt.Errorf("INCIDENT_SAMPLE_RATE_PCT must be between 0 and 100")
	}
	if c.Incidents.QueueSize < 1 {
		return fmt.Errorf("INCIDENT_QUEUE_SIZE must be at least 1")
	}
	if c.Incidents.MaxBatch < 1 {
		return fmt.Errorf("INCIDENT_MAX_BATCH must be at least 1")
	}
	// Archive must precede retention, otherwise the archive window is empty and
	// every expired row is deleted before it can be copied to cold storage.
	if c.Incidents.ArchiveAfterDays < 1 || c.Incidents.ArchiveAfterDays >= c.Incidents.RetentionDays {
		return fmt.Errorf("INCIDENT_ARCHIVE_AFTER_DAYS must be >= 1 and less than INCIDENT_RETENTION_DAYS")
	}
	if c.Incidents.RetentionDays < 1 {
		return fmt.Errorf("INCIDENT_RETENTION_DAYS must be at least 1")
	}
	if c.AuditLog.RetentionDays < 1 {
		return fmt.Errorf("AUDIT_LOG_RETENTION_DAYS must be at least 1")
	}
	if _, _, err := parseHHMM(c.AuditLog.PruneAt); err != nil {
		return fmt.Errorf("AUDIT_LOG_PRUNE_AT: %w", err)
	}
	// In development, external integration keys (R2, Razorpay,
	// bank encryption) are optional — their services fall back to mock mode.
	// In production, all keys are required.
	if c.IsProduction() {
		if c.BankEncryptionKey == "" {
			return fmt.Errorf("BANK_ENCRYPTION_KEY is required in production")
		}
		if c.R2.AccessKey == "" || c.R2.SecretKey == "" {
			return fmt.Errorf("R2 credentials are required in production")
		}
		// if c.Payment.RazorpayKeyID == "" {
		// 	return fmt.Errorf("RAZORPAY_KEY_ID is required in production")
		// }
	}
	return nil
}

func (c *Config) IsProduction() bool { return c.Env == "production" }

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	if v := os.Getenv(key); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return fallback
}

func getEnvDuration(key string, fallback time.Duration) time.Duration {
	if v := os.Getenv(key); v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			return d
		}
	}
	return fallback
}

// parseHHMM parses a 24-hour wall-clock time "HH:MM" into hour and minute.
// Kept dependency-free so config validation can reject a malformed
// AUDIT_LOG_PRUNE_AT before boot (the scheduler never has to guess).
func parseHHMM(s string) (int, int, error) {
	parts := strings.Split(s, ":")
	if len(parts) != 2 || len(parts[0]) != 2 || len(parts[1]) != 2 {
		return 0, 0, fmt.Errorf("must be HH:MM, got %q", s)
	}
	h, err := strconv.Atoi(parts[0])
	if err != nil || h < 0 || h > 23 {
		return 0, 0, fmt.Errorf("hour must be 00-23, got %q", parts[0])
	}
	m, err := strconv.Atoi(parts[1])
	if err != nil || m < 0 || m > 59 {
		return 0, 0, fmt.Errorf("minute must be 00-59, got %q", parts[1])
	}
	return h, m, nil
}
