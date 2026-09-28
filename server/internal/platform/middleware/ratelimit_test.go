package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

func defaultRateCfg() config.RateLimitConfig {
	return config.RateLimitConfig{
		PublicPerMinute:    600,
		PublicBurst:        600,
		StrictPerMinute:    120,
		StrictBurst:        180,
		IPCeilingPerMinute: 3000,
		ClientIPHeader:     "X-Forwarded-For",
		TrustedHops:        1,
	}
}

// TestClientIPStripsPort verifies a direct client's ephemeral port is removed,
// so the limiter keys by IP rather than by connection.
func TestClientIPStripsPort(t *testing.T) {
	cfg := defaultRateCfg()
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:53211"
	if got := ClientIP(r, cfg); got != "127.0.0.1" {
		t.Fatalf("ClientIP = %q, want %q", got, "127.0.0.1")
	}
}

// TestClientIPCountsFromTheRight verifies the trusted-hop count is applied from
// the right of the forwarded chain, so a client-supplied prefix cannot move its
// own bucket.
func TestClientIPCountsFromTheRight(t *testing.T) {
	tests := []struct {
		name string
		hops int
		xff  string
		want string
	}{
		{"one trusted proxy", 1, "203.0.113.7:443, 10.0.0.1", "10.0.0.1"},
		{"two trusted proxies (production)", 2, "203.0.113.7:443, 10.0.0.1", "203.0.113.7"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			cfg := defaultRateCfg()
			cfg.TrustedHops = tc.hops
			r := httptest.NewRequest(http.MethodGet, "/", nil)
			r.RemoteAddr = "127.0.0.1:53211"
			r.Header.Set("X-Forwarded-For", tc.xff)
			if got := ClientIP(r, cfg); got != tc.want {
				t.Fatalf("ClientIP = %q, want %q", got, tc.want)
			}
		})
	}
}

// TestClientIPRejectsShortSpoofedChain verifies that when the forwarded chain
// is shorter than the trusted-hop count (a client sent the header directly, or
// a required proxy did not append), the header is not trusted and RemoteAddr is
// used instead.
func TestClientIPRejectsShortSpoofedChain(t *testing.T) {
	cfg := defaultRateCfg()
	cfg.TrustedHops = 2
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "198.51.100.9:443"
	r.Header.Set("X-Forwarded-For", "1.2.3.4")
	if got := ClientIP(r, cfg); got != "198.51.100.9" {
		t.Fatalf("ClientIP = %q, want RemoteAddr fallback %q", got, "198.51.100.9")
	}
}

// TestClientIPAbsentHeaderFallsBack verifies RemoteAddr is used when no
// forwarded header is present.
func TestClientIPAbsentHeaderFallsBack(t *testing.T) {
	cfg := defaultRateCfg()
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "203.0.113.5:53211"
	if got := ClientIP(r, cfg); got != "203.0.113.5" {
		t.Fatalf("ClientIP = %q, want %q", got, "203.0.113.5")
	}
}

// TestClientIPIPv6WithPort verifies bracketed IPv6 hosts are unwrapped and the
// port removed.
func TestClientIPIPv6WithPort(t *testing.T) {
	cfg := defaultRateCfg()
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "[2001:db8::1]:53211"
	if got := ClientIP(r, cfg); got != "2001:db8::1" {
		t.Fatalf("ClientIP = %q, want %q", got, "2001:db8::1")
	}
}

// TestClientIPSkipsEmptyEntries verifies blank list entries are ignored.
func TestClientIPSkipsEmptyEntries(t *testing.T) {
	cfg := defaultRateCfg()
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:1"
	r.Header.Set("X-Forwarded-For", " , 203.0.113.7 , ")
	if got := ClientIP(r, cfg); got != "203.0.113.7" {
		t.Fatalf("ClientIP = %q, want %q", got, "203.0.113.7")
	}
}

// TestClientIPNamedSingleValueHeader verifies CF-Connecting-IP / X-Real-IP are
// used verbatim when configured.
func TestClientIPNamedSingleValueHeader(t *testing.T) {
	cfg := defaultRateCfg()
	cfg.ClientIPHeader = "CF-Connecting-IP"
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.RemoteAddr = "127.0.0.1:1"
	r.Header.Set("CF-Connecting-IP", "203.0.113.9")
	if got := ClientIP(r, cfg); got != "203.0.113.9" {
		t.Fatalf("ClientIP = %q, want %q", got, "203.0.113.9")
	}
}

// TestStripPortFallsBackToRawValue verifies hostnames without a port pass
// through unchanged.
func TestStripPortFallsBackToRawValue(t *testing.T) {
	if got := stripPort("2001:db8::1"); got != "2001:db8::1" {
		t.Fatalf("stripPort = %q, want %q", got, "2001:db8::1")
	}
}

// TestBudgetForClassifies verifies the three classes: public reads, strict
// everything-else-under-/api, and internal (never limited).
func TestBudgetForClassifies(t *testing.T) {
	cfg := defaultRateCfg()

	tests := []struct {
		method, path string
		wantLimit    int
		wantClass    string
	}{
		{http.MethodGet, "/api/colleges", 600, "public"},
		{http.MethodGet, "/api/colleges/stats", 600, "public"},
		{http.MethodGet, "/api/colleges/categories", 600, "public"},
		{http.MethodGet, "/api/colleges/facets", 600, "public"},
		{http.MethodGet, "/api/colleges/abc-123", 600, "public"},
		{http.MethodGet, "/api/partners", 600, "public"},
		{http.MethodGet, "/api/legal/terms", 600, "public"},
		{http.MethodGet, "/api/ws", 600, "public"},
		{http.MethodHead, "/api/colleges", 600, "public"},
		{http.MethodPost, "/api/colleges/abc-123/reviews", 120, "strict"},
		{http.MethodPost, "/api/partners", 120, "strict"},
		{http.MethodGet, "/api/notifications", 120, "strict"},
		{http.MethodGet, "/api/ws/ticket", 120, "strict"},
		{http.MethodPost, "/api/auth/login", 120, "strict"},
		{http.MethodGet, "/api/student/profile", 120, "strict"},
		{http.MethodGet, "/healthz", 0, "internal"},
		{http.MethodGet, "/", 0, "internal"},
		{http.MethodGet, "/favicon.ico", 0, "internal"},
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

// TestEffectiveCeilingExtendsLimit verifies burst extends the limit rather than
// replacing it (the old max() semantics made the per-minute knobs dead).
func TestEffectiveCeilingExtendsLimit(t *testing.T) {
	if got := effectiveCeiling(600, 600); got != 1200 {
		t.Fatalf("effectiveCeiling(600,600) = %d, want 1200", got)
	}
	if got := effectiveCeiling(120, 180); got != 300 {
		t.Fatalf("effectiveCeiling(120,180) = %d, want 300", got)
	}
	// A burst smaller than the limit must not shrink the ceiling.
	if got := effectiveCeiling(600, 10); got != 610 {
		t.Fatalf("effectiveCeiling(600,10) = %d, want 610", got)
	}
}

// TestClientIDRoundTrip verifies a signed client id verifies and a tampered one
// does not, so a client cannot forge an arbitrary bucket key.
func TestClientIDRoundTrip(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	id, cookie := issueClientID(secret, false)
	if got, ok := verifyClientID(cookie.Value, secret); !ok || got != id {
		t.Fatalf("verifyClientID round trip = (%q, %v), want (%q, true)", got, ok, id)
	}
	if _, ok := verifyClientID(cookie.Value, "different-secret"); ok {
		t.Fatal("verifyClientID accepted a cookie signed with a different secret")
	}
	if _, ok := verifyClientID(id+"."+"AAAA", secret); ok {
		t.Fatal("verifyClientID accepted a forged signature")
	}
}

// TestSecondsToWindowEnd verifies the Retry-After value points at the next
// minute boundary and is never zero.
func TestSecondsToWindowEnd(t *testing.T) {
	now := time.Date(2026, 9, 24, 10, 30, 15, 0, time.UTC)
	if got := secondsToWindowEnd(now); got != 45 {
		t.Fatalf("secondsToWindowEnd = %d, want 45", got)
	}
	atBoundary := time.Date(2026, 9, 24, 10, 30, 59, 0, time.UTC)
	if got := secondsToWindowEnd(atBoundary); got != 1 {
		t.Fatalf("secondsToWindowEnd at :59 = %d, want 1", got)
	}
}
