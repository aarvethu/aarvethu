// Package payments owns the Razorpay payment gateway integration: order
// creation, checkout/webhook signature verification, refunds, disputes and the
// shared idempotent wallet-credit path.
package payments

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const (
	ModeMock = "mock"
	ModeTest = "test"
	ModeLive = "live"

	RazorpayAPIBaseURL = "https://api.razorpay.com/v1"
	MockBaseURL        = "http://127.0.0.1:8089/v1"

	defaultMockKeyID         = "rzp_test_mock_key"
	defaultMockKeySecret     = "mock_secret"
	defaultMockWebhookSecret = "whsec_mock_local"
)

// Config holds the Razorpay runtime configuration. Secrets are never rendered
// in any API response; PublicConfig exposes only Mode and KeyID.
type Config struct {
	Mode                  string
	BaseURL               string
	KeyID                 string
	KeySecret             string
	WebhookSecret         string
	WebhookSecretPrevious string
	Timeout               time.Duration
	AppEnv                string
}

// PublicConfig is the browser-safe subset returned by GET /api/payments/config.
type PublicConfig struct {
	Mode  string `json:"mode"`
	KeyID string `json:"key_id"`
}

// PublicConfig returns only the checkout-safe fields.
func (c Config) PublicConfig() PublicConfig {
	return PublicConfig{Mode: c.Mode, KeyID: c.KeyID}
}

// LoadConfigFromEnv reads RAZORPAY_* from the process environment and applies
// the boot guards. A zero/unknown mode defaults to mock ONLY outside
// production; in production an unset mode is rejected so a missing env var can
// never silently activate the local mock gateway.
func LoadConfigFromEnv() (Config, error) {
	appEnv := resolvedAppEnv()
	mode := strings.ToLower(strings.TrimSpace(os.Getenv("RAZORPAY_MODE")))
	if mode == "" {
		if appEnv == "production" {
			return Config{}, fmt.Errorf("RAZORPAY_MODE is required in production (test or live)")
		}
		mode = ModeMock
	}
	timeoutMS := 5000
	if raw := strings.TrimSpace(os.Getenv("RAZORPAY_TIMEOUT_MS")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil {
			return Config{}, fmt.Errorf("RAZORPAY_TIMEOUT_MS must be an integer: %w", err)
		}
		timeoutMS = n
	}
	cfg := Config{
		Mode:                  mode,
		BaseURL:               strings.TrimRight(strings.TrimSpace(os.Getenv("RAZORPAY_BASE_URL")), "/"),
		KeyID:                 strings.TrimSpace(os.Getenv("RAZORPAY_KEY_ID")),
		KeySecret:             strings.TrimSpace(os.Getenv("RAZORPAY_KEY_SECRET")),
		WebhookSecret:         strings.TrimSpace(os.Getenv("RAZORPAY_WEBHOOK_SECRET")),
		WebhookSecretPrevious: strings.TrimSpace(os.Getenv("RAZORPAY_WEBHOOK_SECRET_PREVIOUS")),
		Timeout:               time.Duration(timeoutMS) * time.Millisecond,
		AppEnv:                appEnv,
	}
	if cfg.BaseURL == "" {
		if cfg.Mode == ModeMock {
			cfg.BaseURL = MockBaseURL
		} else {
			cfg.BaseURL = RazorpayAPIBaseURL
		}
	}
	if cfg.Mode == ModeMock {
		if cfg.KeyID == "" {
			cfg.KeyID = defaultMockKeyID
		}
		if cfg.KeySecret == "" {
			cfg.KeySecret = defaultMockKeySecret
		}
		if cfg.WebhookSecret == "" {
			cfg.WebhookSecret = defaultMockWebhookSecret
		}
	}
	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// resolvedAppEnv resolves the deployment environment from ENV and APP_ENV.
// Either one naming production wins, so mock mode can never slip through when
// only APP_ENV is set on the host.
func resolvedAppEnv() string {
	env := strings.ToLower(strings.TrimSpace(os.Getenv("ENV")))
	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	if env == "production" || appEnv == "production" {
		return "production"
	}
	if env != "" {
		return env
	}
	return appEnv
}

// Validate enforces the boot guards:
//   - production refuses mock mode
//   - live refuses rzp_test_ keys, non-Razorpay base URLs and http URLs
//   - test refuses rzp_live_ keys and non-Razorpay base URLs
//   - test/live require key id, key secret and webhook secret
//   - every mode requires a positive timeout
func (c Config) Validate() error {
	if c.Timeout < 100*time.Millisecond {
		return fmt.Errorf("RAZORPAY_TIMEOUT_MS must be at least 100")
	}
	switch c.Mode {
	case ModeMock:
		if c.AppEnv == "production" {
			return fmt.Errorf("RAZORPAY_MODE=mock is refused when ENV/APP_ENV=production")
		}
		if c.KeyID == "" || c.KeySecret == "" || c.WebhookSecret == "" {
			return fmt.Errorf("mock mode requires RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET")
		}
		if _, err := url.ParseRequestURI(c.BaseURL); err != nil {
			return fmt.Errorf("RAZORPAY_BASE_URL is invalid: %w", err)
		}
		return nil
	case ModeTest:
		if strings.HasPrefix(c.KeyID, "rzp_live_") {
			return fmt.Errorf("RAZORPAY_MODE=test refuses a rzp_live_ key")
		}
		if !strings.HasPrefix(c.KeyID, "rzp_test_") {
			return fmt.Errorf("RAZORPAY_MODE=test requires a rzp_test_ key")
		}
		if err := requireRazorpayBaseURL(c.BaseURL); err != nil {
			return fmt.Errorf("RAZORPAY_MODE=test: %w", err)
		}
	case ModeLive:
		if !strings.HasPrefix(c.KeyID, "rzp_live_") {
			return fmt.Errorf("RAZORPAY_MODE=live requires a rzp_live_ key")
		}
		if err := requireRazorpayBaseURL(c.BaseURL); err != nil {
			return fmt.Errorf("RAZORPAY_MODE=live: %w", err)
		}
	default:
		return fmt.Errorf("RAZORPAY_MODE must be one of mock, test, live (got %q)", c.Mode)
	}
	if c.KeyID == "" || c.KeySecret == "" || c.WebhookSecret == "" {
		return fmt.Errorf("RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are required in %s mode", c.Mode)
	}
	return nil
}

func requireRazorpayBaseURL(base string) error {
	u, err := url.Parse(base)
	if err != nil {
		return fmt.Errorf("RAZORPAY_BASE_URL is invalid: %w", err)
	}
	if u.Scheme != "https" || u.Host != "api.razorpay.com" || strings.TrimRight(u.Path, "/") != "/v1" {
		return fmt.Errorf("RAZORPAY_BASE_URL must be %s (got %q)", RazorpayAPIBaseURL, base)
	}
	return nil
}
