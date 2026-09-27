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

// RateLimitConfig bounds requests per client IP over a fixed 60s window. The
// catalog class covers public GET /api/colleges* reads (list/profile/stats/
// categories/facets/cutoffs); all other traffic uses the strict class so the
// generous read budget can never weaken auth or mutation protection.
type RateLimitConfig struct {
	// CatalogPerMinute / CatalogBurst apply to public catalog reads. A single
	// landing-page visit costs ~10–12 requests, so the default is calibrated
	// for ~25+ visitors/min/IP of headroom.
	CatalogPerMinute int
	CatalogBurst     int
	// StrictPerMinute / StrictBurst apply to auth, mutations and console routes.
	StrictPerMinute int
	StrictBurst     int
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
	cfg := &Config{
		Port: getEnv("PORT", "8080"),
		Env:  getEnv("ENV", "development"),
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
			CatalogPerMinute: getEnvInt("RATE_LIMIT_PER_MINUTE", 300),
			CatalogBurst:     getEnvInt("RATE_LIMIT_BURST", 900),
			StrictPerMinute:  getEnvInt("RATE_LIMIT_STRICT_PER_MINUTE", 100),
			StrictBurst:      getEnvInt("RATE_LIMIT_STRICT_BURST", 200),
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
