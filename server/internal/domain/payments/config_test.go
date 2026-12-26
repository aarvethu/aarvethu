package payments

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLoadConfigFromEnvGuards(t *testing.T) {
	cases := []struct {
		name    string
		env     map[string]string
		wantErr string
	}{
		{"mock default in dev", map[string]string{"ENV": "development"}, ""},
		{"mock refused in production", map[string]string{"ENV": "production", "RAZORPAY_MODE": "mock"}, "refused when ENV/APP_ENV=production"},
		{"mock refused when APP_ENV is production", map[string]string{"APP_ENV": "production", "RAZORPAY_MODE": "mock"}, "refused when ENV/APP_ENV=production"},
		{"missing mode when APP_ENV is production", map[string]string{"APP_ENV": "production"}, "required in production"},
		{"missing mode in production", map[string]string{"ENV": "production"}, "required in production"},
		{"live with test key", map[string]string{"ENV": "production", "RAZORPAY_MODE": "live", "RAZORPAY_KEY_ID": "rzp_test_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w"}, "requires a rzp_live_ key"},
		{"live with non-razorpay base", map[string]string{"ENV": "production", "RAZORPAY_MODE": "live", "RAZORPAY_KEY_ID": "rzp_live_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w", "RAZORPAY_BASE_URL": "http://127.0.0.1:8089/v1"}, "must be https://api.razorpay.com/v1"},
		{"live with http razorpay host", map[string]string{"ENV": "production", "RAZORPAY_MODE": "live", "RAZORPAY_KEY_ID": "rzp_live_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w", "RAZORPAY_BASE_URL": "http://api.razorpay.com/v1"}, "must be https://api.razorpay.com/v1"},
		{"live valid", map[string]string{"ENV": "production", "RAZORPAY_MODE": "live", "RAZORPAY_KEY_ID": "rzp_live_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w"}, ""},
		{"test with live key", map[string]string{"ENV": "staging", "RAZORPAY_MODE": "test", "RAZORPAY_KEY_ID": "rzp_live_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w"}, "refuses a rzp_live_ key"},
		{"test with local base", map[string]string{"ENV": "staging", "RAZORPAY_MODE": "test", "RAZORPAY_KEY_ID": "rzp_test_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w", "RAZORPAY_BASE_URL": "http://127.0.0.1:8089/v1"}, "must be https://api.razorpay.com/v1"},
		{"test valid", map[string]string{"ENV": "staging", "RAZORPAY_MODE": "test", "RAZORPAY_KEY_ID": "rzp_test_abc", "RAZORPAY_KEY_SECRET": "s", "RAZORPAY_WEBHOOK_SECRET": "w"}, ""},
		{"test missing secret", map[string]string{"ENV": "staging", "RAZORPAY_MODE": "test", "RAZORPAY_KEY_ID": "rzp_test_abc", "RAZORPAY_KEY_SECRET": "s"}, "RAZORPAY_WEBHOOK_SECRET are required"},
		{"unknown mode", map[string]string{"ENV": "development", "RAZORPAY_MODE": "staging"}, "must be one of mock, test, live"},
		{"bad timeout", map[string]string{"ENV": "development", "RAZORPAY_MODE": "mock", "RAZORPAY_TIMEOUT_MS": "abc"}, "must be an integer"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			for _, key := range []string{"ENV", "APP_ENV", "RAZORPAY_MODE", "RAZORPAY_BASE_URL", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAY_WEBHOOK_SECRET_PREVIOUS", "RAZORPAY_TIMEOUT_MS"} {
				t.Setenv(key, "")
			}
			for k, v := range tc.env {
				t.Setenv(k, v)
			}
			cfg, err := LoadConfigFromEnv()
			if tc.wantErr == "" {
				if err != nil {
					t.Fatalf("LoadConfigFromEnv() error = %v, want nil", err)
				}
				if cfg.Timeout < 100*time.Millisecond {
					t.Fatalf("timeout = %v, want >= 100ms", cfg.Timeout)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("LoadConfigFromEnv() error = %v, want substring %q", err, tc.wantErr)
			}
		})
	}
}

func TestMockPayGuardFailsClosed(t *testing.T) {
	cases := []struct {
		name       string
		cfg        Config
		remoteAddr string
		xff        string
		wantStatus int
	}{
		{"test mode refused on loopback", Config{Mode: ModeTest, AppEnv: "development"}, "127.0.0.1:50000", "", http.StatusNotFound},
		{"production refused even in mock mode", Config{Mode: ModeMock, AppEnv: "production"}, "127.0.0.1:50000", "", http.StatusNotFound},
		{"spoofed X-Forwarded-For cannot bypass", Config{Mode: ModeMock, AppEnv: "development"}, "203.0.113.7:5555", "127.0.0.1", http.StatusNotFound},
		{"malformed RemoteAddr fails closed", Config{Mode: ModeMock, AppEnv: "development"}, "not-an-addr", "", http.StatusNotFound},
		{"mock dev loopback reaches the handler past the guard", Config{Mode: ModeMock, AppEnv: "development"}, "127.0.0.1:50000", "", http.StatusInternalServerError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(NewService(nil, tc.cfg))
			req := httptest.NewRequest(http.MethodPost, "/api/payments/orders/o-1/mock-pay", strings.NewReader(`{}`))
			req.RemoteAddr = tc.remoteAddr
			if tc.xff != "" {
				req.Header.Set("X-Forwarded-For", tc.xff)
			}
			rec := httptest.NewRecorder()
			h.MockPay(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tc.wantStatus, rec.Body.String())
			}
		})
	}
}

func TestPublicConfigNeverExposesSecrets(t *testing.T) {
	cfg := Config{
		Mode:          ModeMock,
		BaseURL:       MockBaseURL,
		KeyID:         "rzp_test_public",
		KeySecret:     "super_secret_key_value",
		WebhookSecret: "super_secret_webhook_value",
		Timeout:       time.Second,
	}
	raw, err := json.Marshal(cfg.PublicConfig())
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	body := string(raw)
	if strings.Contains(body, cfg.KeySecret) || strings.Contains(body, cfg.WebhookSecret) {
		t.Fatalf("public config leaked a secret: %s", body)
	}
	if !strings.Contains(body, cfg.KeyID) || !strings.Contains(body, ModeMock) {
		t.Fatalf("public config missing key_id/mode: %s", body)
	}
}
