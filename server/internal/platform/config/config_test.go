package config

import (
	"os"
	"testing"
	"time"
)

// unsetEnv clears key for the duration of the test and restores the original
// value on cleanup. Unlike t.Setenv (which always sets), this lets a test
// exercise the "variable absent" path even when the developer shell has it set.
func unsetEnv(t *testing.T, key string) {
	t.Helper()
	orig, had := os.LookupEnv(key)
	_ = os.Unsetenv(key)
	t.Cleanup(func() {
		if had {
			_ = os.Setenv(key, orig)
		} else {
			_ = os.Unsetenv(key)
		}
	})
}

// TestDefaultTrustedHops verifies the environment-derived hop default: the
// observed production chain is 4 trusted appends, every other environment is a
// direct connection (1).
func TestDefaultTrustedHops(t *testing.T) {
	if got := defaultTrustedHops("production"); got != 4 {
		t.Fatalf("defaultTrustedHops(production) = %d, want 4", got)
	}
	for _, env := range []string{"development", "staging", ""} {
		if got := defaultTrustedHops(env); got != 1 {
			t.Errorf("defaultTrustedHops(%q) = %d, want 1", env, got)
		}
	}
}

func loadRateLimitConfig(t *testing.T, env string) RateLimitConfig {
	t.Helper()
	t.Setenv("DB_DSN", "postgres://user:pass@localhost:5432/test")
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
	t.Setenv("ENV", env)
	t.Setenv("R2_ACCESS_KEY", "test-access")
	t.Setenv("R2_SECRET_KEY", "test-secret")
	t.Setenv("BANK_ENCRYPTION_KEY", "test-bank-key")
	unsetEnv(t, "TRUSTED_PROXY_HOPS")
	unsetEnv(t, "RATE_LIMIT_CREDENTIAL_IP_CEILING_PER_MINUTE")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}
	return cfg.RateLimit
}

// TestLoadTrustedHopsDefaultByEnvironment verifies TRUSTED_PROXY_HOPS is
// environment-derived when unset (production=4, dev=1) so the topology is
// correct even if the dashboard var is absent.
func TestLoadTrustedHopsDefaultByEnvironment(t *testing.T) {
	if got := loadRateLimitConfig(t, "production").TrustedHops; got != 4 {
		t.Fatalf("production unset hops = %d, want 4", got)
	}
	if got := loadRateLimitConfig(t, "development").TrustedHops; got != 1 {
		t.Fatalf("development unset hops = %d, want 1", got)
	}
}

// TestLoadTrustedHopsExplicitWins verifies the env var always overrides the
// environment-derived default.
func TestLoadTrustedHopsExplicitWins(t *testing.T) {
	t.Setenv("DB_DSN", "postgres://user:pass@localhost:5432/test")
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
	t.Setenv("ENV", "production")
	t.Setenv("R2_ACCESS_KEY", "test-access")
	t.Setenv("R2_SECRET_KEY", "test-secret")
	t.Setenv("BANK_ENCRYPTION_KEY", "test-bank-key")
	t.Setenv("TRUSTED_PROXY_HOPS", "2")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}
	if got := cfg.RateLimit.TrustedHops; got != 2 {
		t.Fatalf("explicit hops = %d, want 2", got)
	}
}

// TestLoadCredentialCeilingDefault verifies the credential per-IP ceiling is
// present at its default so cookie keying cannot weaken brute-force protection.
func TestLoadCredentialCeilingDefault(t *testing.T) {
	if got := loadRateLimitConfig(t, "development").CredentialIPCeilingPerMinute; got != 100 {
		t.Fatalf("credential ceiling default = %d, want 100", got)
	}
}

func setRequiredEnv(t *testing.T, env string) {
	t.Helper()
	t.Setenv("DB_DSN", "postgres://user:pass@localhost:5432/test")
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef")
	t.Setenv("ENV", env)
	t.Setenv("R2_ACCESS_KEY", "test-access")
	t.Setenv("R2_SECRET_KEY", "test-secret")
	t.Setenv("BANK_ENCRYPTION_KEY", "test-bank-key")
}

// TestLoadAuditLogDefaults verifies the audit retention knobs default to on,
// 365 days, and midnight IST.
func TestLoadAuditLogDefaults(t *testing.T) {
	setRequiredEnv(t, "development")
	for _, k := range []string{"AUDIT_LOG_PRUNE_ENABLED", "AUDIT_LOG_RETENTION_DAYS", "AUDIT_LOG_PRUNE_AT"} {
		unsetEnv(t, k)
	}
	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}
	if !cfg.AuditLog.Enabled {
		t.Error("AuditLog.Enabled default = false, want true")
	}
	if cfg.AuditLog.RetentionDays != 365 {
		t.Errorf("AuditLog.RetentionDays default = %d, want 365", cfg.AuditLog.RetentionDays)
	}
	if cfg.AuditLog.PruneAt != "00:00" {
		t.Errorf("AuditLog.PruneAt default = %q, want 00:00", cfg.AuditLog.PruneAt)
	}
}

// TestLoadAuditLogValidation rejects a non-positive retention window and a
// malformed schedule before boot.
func TestLoadAuditLogValidation(t *testing.T) {
	badDays := []string{"0", "-1"}
	for _, v := range badDays {
		t.Run("days="+v, func(t *testing.T) {
			setRequiredEnv(t, "development")
			t.Setenv("AUDIT_LOG_RETENTION_DAYS", v)
			if _, err := Load(); err == nil {
				t.Errorf("Load() with AUDIT_LOG_RETENTION_DAYS=%s = nil error, want error", v)
			}
		})
	}
	badAt := []string{"25:00", "12:60", "noon", "1:2"}
	for _, v := range badAt {
		t.Run("at="+v, func(t *testing.T) {
			setRequiredEnv(t, "development")
			t.Setenv("AUDIT_LOG_PRUNE_AT", v)
			if _, err := Load(); err == nil {
				t.Errorf("Load() with AUDIT_LOG_PRUNE_AT=%q = nil error, want error", v)
			}
		})
	}
}

// TestLoadOTPMockDisabledInProduction pins the security rule that the dev OTP
// mock (code 123456) can never be active on a production path, however the env
// var or the environment itself is set.
func TestLoadOTPMockDisabledInProduction(t *testing.T) {
	setRequiredEnv(t, "production")
	for _, v := range []string{"true", "1", ""} {
		t.Run("OTP_MOCK_ENABLED="+v, func(t *testing.T) {
			t.Setenv("OTP_MOCK_ENABLED", v)
			cfg, err := Load()
			if err != nil {
				t.Fatalf("Load() error: %v", err)
			}
			if cfg.OTPMockEnabled {
				t.Fatalf("OTPMockEnabled = true in production (OTP_MOCK_ENABLED=%q); the dev OTP mock must be forced off", v)
			}
		})
	}

	t.Run("development_default_on", func(t *testing.T) {
		setRequiredEnv(t, "development")
		unsetEnv(t, "OTP_MOCK_ENABLED")
		cfg, err := Load()
		if err != nil {
			t.Fatalf("Load() error: %v", err)
		}
		if !cfg.OTPMockEnabled {
			t.Fatal("OTPMockEnabled = false in development by default; local 123456 login must work")
		}
	})
}

// TestLoadAuditLogRejectsShortPurge pins the V4.0 §13 rule that the legacy
// 7-day (or any sub-month) audit purge can no longer be configured: a deploy
// that still sets the old value must fail at boot instead of silently pruning.
func TestLoadAuditLogRejectsShortPurge(t *testing.T) {
	for _, v := range []string{"7", "29"} {
		t.Run("days="+v, func(t *testing.T) {
			setRequiredEnv(t, "development")
			t.Setenv("AUDIT_LOG_RETENTION_DAYS", v)
			if _, err := Load(); err == nil {
				t.Fatalf("Load() accepted AUDIT_LOG_RETENTION_DAYS=%s; the audit purge window must be at least 30 days", v)
			}
		})
	}
}

// TestLoadDBConnectTimeout pins the Neon cold-start budget: the boot connect
// defaults to 30s (the old fixed 10s caller deadline failed the first deploy
// after the compute suspended), stays overridable, and never validates to a
// zero budget or zero attempts.
func TestLoadDBConnectTimeout(t *testing.T) {
	setRequiredEnv(t, "production")
	unsetEnv(t, "DB_CONNECT_TIMEOUT")
	unsetEnv(t, "DB_CONNECT_ATTEMPTS")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}
	if got := cfg.DB.ConnectTimeout; got != 30*time.Second {
		t.Errorf("DB.ConnectTimeout default = %v, want 30s", got)
	}
	if got := cfg.DB.ConnectAttempts; got != 5 {
		t.Errorf("DB.ConnectAttempts default = %d, want 5", got)
	}

	t.Setenv("DB_CONNECT_TIMEOUT", "45s")
	t.Setenv("DB_CONNECT_ATTEMPTS", "3")
	cfg, err = Load()
	if err != nil {
		t.Fatalf("Load() with override error: %v", err)
	}
	if got := cfg.DB.ConnectTimeout; got != 45*time.Second {
		t.Errorf("DB.ConnectTimeout override = %v, want 45s", got)
	}
	if got := cfg.DB.ConnectAttempts; got != 3 {
		t.Errorf("DB.ConnectAttempts override = %d, want 3", got)
	}

	for _, tc := range []struct{ key, value string }{
		{"DB_CONNECT_TIMEOUT", "0s"},
		{"DB_CONNECT_ATTEMPTS", "0"},
	} {
		setRequiredEnv(t, "production")
		unsetEnv(t, "DB_CONNECT_TIMEOUT")
		unsetEnv(t, "DB_CONNECT_ATTEMPTS")
		t.Setenv(tc.key, tc.value)
		if _, err := Load(); err == nil {
			t.Errorf("Load() accepted %s=%s, want validation error", tc.key, tc.value)
		}
	}
}

// TestGetEnvBoolTrimsDashboardPaste guards the QA allowlist switch: a value
// pasted into the Render dashboard can carry a trailing newline, and
// strconv.ParseBool rejects "true\n". Before the trim that fell back to false,
// so the mint bridge refused the bypass the Vercel handler had just granted
// (2026-12-06).
func TestGetEnvBoolTrimsDashboardPaste(t *testing.T) {
	for _, on := range []string{"true", "true\n", " true ", "TRUE", "1", "t"} {
		t.Setenv("QA_FLAG_TEST", on)
		if !getEnvBool("QA_FLAG_TEST", false) {
			t.Errorf("getEnvBool(%q) = false, want true", on)
		}
	}
	for _, off := range []string{"false", "false\n", "0", "garbage", ""} {
		t.Setenv("QA_FLAG_TEST", off)
		if getEnvBool("QA_FLAG_TEST", false) {
			t.Errorf("getEnvBool(%q) = true, want false", off)
		}
	}
	unsetEnv(t, "QA_FLAG_TEST")
	if getEnvBool("QA_FLAG_TEST", false) {
		t.Error("getEnvBool with the variable absent = true, want false")
	}
}
