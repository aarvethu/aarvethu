package config

import (
	"os"
	"testing"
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
