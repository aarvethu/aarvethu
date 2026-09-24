package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

// TestClientIPStripsPort verifies a direct client's ephemeral port is removed,
// so the limiter keys by IP rather than by connection (the old behavior let
// non-XFF clients silently escape limiting).
func TestClientIPStripsPort(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:53211"
	if got := clientIP(r); got != "127.0.0.1" {
		t.Fatalf("clientIP = %q, want %q", got, "127.0.0.1")
	}
}

// TestClientIPHonorsXFFAndStripsItsPort verifies the first non-empty
// X-Forwarded-For entry wins and any port on it is stripped.
func TestClientIPHonorsXFFAndStripsItsPort(t *testing.T) {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:53211"
	r.Header.Set("X-Forwarded-For", "203.0.113.7:443, 10.0.0.1")
	if got := clientIP(r); got != "203.0.113.7" {
		t.Fatalf("clientIP = %q, want %q", got, "203.0.113.7")
	}
}

// TestStripPortFallsBackToRawValue verifies hostnames without a port pass
// through unchanged (net.SplitHostPort would otherwise error).
func TestStripPortFallsBackToRawValue(t *testing.T) {
	if got := stripPort("2001:db8::1"); got != "2001:db8::1" {
		t.Fatalf("stripPort = %q, want %q", got, "2001:db8::1")
	}
}

// TestBudgetForClassifiesCatalogReads verifies public college reads use the
// generous catalog budget while mutations on the same path and all other
// routes use the strict budget.
func TestBudgetForClassifiesCatalogReads(t *testing.T) {
	cfg := config.RateLimitConfig{
		CatalogPerMinute: 300, CatalogBurst: 900,
		StrictPerMinute: 100, StrictBurst: 200,
	}

	tests := []struct {
		method, path string
		wantLimit    int
		wantClass    string
	}{
		{http.MethodGet, "/api/colleges", 300, "catalog"},
		{http.MethodGet, "/api/colleges/stats", 300, "catalog"},
		{http.MethodGet, "/api/colleges/categories", 300, "catalog"},
		{http.MethodGet, "/api/colleges/facets", 300, "catalog"},
		{http.MethodGet, "/api/colleges/abc-123", 300, "catalog"},
		{http.MethodHead, "/api/colleges", 300, "catalog"},
		{http.MethodPost, "/api/colleges/abc-123/reviews", 100, "strict"},
		{http.MethodPost, "/api/auth/login", 100, "strict"},
		{http.MethodGet, "/api/student/profile", 100, "strict"},
	}
	for _, tc := range tests {
		r := httptest.NewRequest(tc.method, tc.path, nil)
		limit, _, class := budgetFor(r, cfg)
		if limit != tc.wantLimit || class != tc.wantClass {
			t.Errorf("%s %s: got (%d, %q), want (%d, %q)",
				tc.method, tc.path, limit, class, tc.wantLimit, tc.wantClass)
		}
	}
}

// TestSecondsToWindowEnd verifies the Retry-After value points at the next
// minute boundary and is never zero.
func TestSecondsToWindowEnd(t *testing.T) {
	now := time.Date(2026, 9, 24, 10, 30, 15, 0, time.UTC)
	if got := secondsToWindowEnd(now); got != 45 {
		t.Fatalf("secondsToWindowEnd = %d, want 45", got)
	}
	// At :59 the next window is 1s away; never return 0.
	atBoundary := time.Date(2026, 9, 24, 10, 30, 59, 0, time.UTC)
	if got := secondsToWindowEnd(atBoundary); got != 1 {
		t.Fatalf("secondsToWindowEnd at :59 = %d, want 1", got)
	}
}
