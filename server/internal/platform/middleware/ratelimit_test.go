package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

func defaultRateCfg() config.RateLimitConfig {
	return config.RateLimitConfig{
		PublicPerMinute:                  600,
		PublicBurst:                      600,
		StrictPerMinute:                  120,
		StrictBurst:                      180,
		IPCeilingPerMinute:               3000,
		CredentialIPCeilingPerMinute:     100,
		DeviceCredentialCeilingPerMinute: 30,
		ClientIPHeader:                   "X-Forwarded-For",
		TrustedHops:                      1,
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
		{"two trusted proxies", 2, "203.0.113.7:443, 10.0.0.1", "203.0.113.7"},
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
		{http.MethodGet, "/api/course-definitions", 600, "public"},
		{http.MethodGet, "/api/profile-schema", 600, "public"},
		{http.MethodPost, "/api/course-definitions", 120, "strict"},
		{http.MethodGet, "/api/partners", 600, "public"},
		{http.MethodGet, "/api/legal/terms", 600, "public"},
		{http.MethodGet, "/api/ws", 600, "public"},
		{http.MethodHead, "/api/colleges", 600, "public"},
		{http.MethodPost, "/api/colleges/abc-123/reviews", 120, "strict"},
		{http.MethodPost, "/api/partners", 120, "strict"},
		{http.MethodGet, "/api/notifications", 120, "strict"},
		{http.MethodGet, "/api/ws/ticket", 120, "strict"},
		{http.MethodPost, "/api/auth/register", 120, "strict"},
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

// TestStrictKeyPrefersUID verifies an authenticated request is keyed by user
// identity, so one NAT/proxy (or shared Render node) cannot collapse users.
func TestStrictKeyPrefersUID(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	r := httptest.NewRequest(http.MethodGet, "/api/notifications", nil)
	r = r.WithContext(context.WithValue(r.Context(), CtxKey.UserID, "user-42"))
	key, cookie := primaryKey(r, "strict", "10.28.19.133", secret, true)
	if key != "u:user-42" {
		t.Fatalf("primaryKey = %q, want u:user-42", key)
	}
	if cookie != nil {
		t.Fatal("primaryKey issued a cookie for an identity-keyed request")
	}
}

// TestStrictKeyFallsBackToClientID verifies a tokenless strict request carrying
// a valid signed client-id cookie buckets per browser, not per shared node.
func TestStrictKeyFallsBackToClientID(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	id, cookie := issueClientID(secret, true)
	r := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	r.AddCookie(cookie)
	key, issued := primaryKey(r, "strict", "10.28.19.133", secret, true)
	if key != "c:"+id {
		t.Fatalf("primaryKey = %q, want c:%s", key, id)
	}
	if issued != nil {
		t.Fatal("primaryKey re-issued a cookie for a request that already had a valid one")
	}
}

// TestStrictIssuesCIDOnlyOnCredentialPaths verifies the signed client-id cookie
// is minted on credential bootstrap routes only, so a cookie-less client cannot
// obtain unbounded strict buckets by hitting arbitrary strict reads.
func TestStrictIssuesCIDOnlyOnCredentialPaths(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	credential := []string{
		"/api/auth/register",
		"/api/auth/otp/request",
		"/api/auth/otp/verify",
		"/api/auth/email/check",
	}
	for _, path := range credential {
		r := httptest.NewRequest(http.MethodPost, path, nil)
		key, cookie := primaryKey(r, "strict", "10.28.19.133", secret, true)
		if !strings.HasPrefix(key, "c:") || cookie == nil {
			t.Errorf("%s: got key %q cookie %v, want issued c: key", path, key, cookie)
		}
	}
	nonCredential := []string{"/api/auth/me", "/api/notifications", "/api/student/profile"}
	for _, path := range nonCredential {
		r := httptest.NewRequest(http.MethodGet, path, nil)
		key, cookie := primaryKey(r, "strict", "10.28.19.133", secret, true)
		if key != "ip:10.28.19.133" || cookie != nil {
			t.Errorf("%s: got key %q cookie %v, want ip: fallback with no cookie", path, key, cookie)
		}
	}
}

// TestIsCredentialPath verifies the bootstrap-route allowlist is exact.
func TestIsCredentialPath(t *testing.T) {
	if !isCredentialPath("/api/auth/register") || !isCredentialPath("/api/auth/otp/verify") {
		t.Fatal("isCredentialPath rejected a credential bootstrap route")
	}
	if isCredentialPath("/api/auth/refresh") || isCredentialPath("/api/auth/me") || isCredentialPath("/api/notifications") {
		t.Fatal("isCredentialPath accepted a non-bootstrap route")
	}
}

// TestIPCeilingPolicy verifies which requests draw a coarse per-IP ceiling:
// public always, credential routes tighter, strict c:/ip: keys (never u:).
func TestIPCeilingPolicy(t *testing.T) {
	cfg := defaultRateCfg()
	tests := []struct {
		name        string
		class, key  string
		path        string
		device      string
		wantName    string
		wantLimit   int
		wantReason  string
		wantSubject string
	}{
		{"public read", "public", "c:abc", "/api/colleges", "", "ipceil", 3000, "ip_ceiling", "1.2.3.4"},
		{"credential route by cookie", "strict", "c:abc", "/api/auth/register", "", "credceil", 100, "credential_ip_ceiling", "1.2.3.4"},
		{"credential route by device", "strict", "c:abc", "/api/auth/register", "abcdef123456", "devceil", 30, "device_credential_ceiling", "abcdef123456"},
		{"strict identity key skips ceiling", "strict", "u:user-1", "/api/notifications", "", "", 0, "", ""},
		{"strict client key gets ceiling", "strict", "c:abc", "/api/notifications", "", "strictceil", 3000, "strict_ip_ceiling", "1.2.3.4"},
		{"strict ip key gets ceiling", "strict", "ip:1.2.3.4", "/api/notifications", "", "strictceil", 3000, "strict_ip_ceiling", "1.2.3.4"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			name, limit, reason, subject := ipCeilingFor(tc.class, tc.key, tc.path, "1.2.3.4", tc.device, cfg)
			if name != tc.wantName || limit != tc.wantLimit || reason != tc.wantReason || subject != tc.wantSubject {
				t.Fatalf("ipCeilingFor = (%q,%d,%q,%q), want (%q,%d,%q,%q)",
					name, limit, reason, subject, tc.wantName, tc.wantLimit, tc.wantReason, tc.wantSubject)
			}
		})
	}
}

// TestStrictDeviceKeyOrdering verifies a browser without a client-id cookie but
// with a valid device hash keys on the device (d:) rather than getting a fresh
// random cookie per request, and that a malformed hash is rejected.
func TestStrictDeviceKeyOrdering(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	r := httptest.NewRequest(http.MethodPost, "/api/auth/email/otp/request", nil)
	r.Header.Set(deviceHashHeader, "d:abcdef123456")
	key, cookie := primaryKey(r, "strict", "10.28.19.133", secret, true)
	if key != "d:abcdef123456" {
		t.Fatalf("primaryKey = %q, want d:abcdef123456", key)
	}
	if cookie != nil {
		t.Fatal("primaryKey issued a cookie for a device-keyed request")
	}

	bad := httptest.NewRequest(http.MethodPost, "/api/auth/email/otp/request", nil)
	bad.Header.Set(deviceHashHeader, "d:NOTHEX")
	// A malformed hash must fall through to the credential-path c: issuance.
	key, cookie = primaryKey(bad, "strict", "10.28.19.133", secret, true)
	if !strings.HasPrefix(key, "c:") || cookie == nil {
		t.Fatalf("primaryKey with malformed device = (%q,%v), want issued c: key", key, cookie)
	}
}

// TestDeviceKeyValidates verifies only a well-formed d:<12 hex> is accepted.
func TestDeviceKeyValidates(t *testing.T) {
	for _, v := range []string{"d:abcdef123456", "d:0123456789ab"} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		r.Header.Set(deviceHashHeader, v)
		if _, ok := deviceKey(r); !ok {
			t.Errorf("deviceKey rejected valid %q", v)
		}
	}
	for _, v := range []string{"", "abc", "d:xyz", "d:ABCDEF123456", "d:abcdef12345", "d:abcdef1234567"} {
		r := httptest.NewRequest(http.MethodGet, "/", nil)
		if v != "" {
			r.Header.Set(deviceHashHeader, v)
		}
		if _, ok := deviceKey(r); ok {
			t.Errorf("deviceKey accepted invalid %q", v)
		}
	}
}

// TestWriteLimitedSetsAttribution verifies a 429 carries the timing headers,
// names the endpoint in its body response, and never leaks a 5xx.
func TestWriteLimitedSetsAttribution(t *testing.T) {
	now := time.Date(2026, 9, 24, 10, 30, 15, 0, time.UTC)
	r := httptest.NewRequest(http.MethodPost, "/api/auth/register", nil)
	rec := httptest.NewRecorder()
	writeLimited(rec, r, "strict", "c:abc", 101, 100, now, "credential_ip_ceiling")
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("status = %d, want 429", rec.Code)
	}
	if got := rec.Header().Get("Retry-After"); got != "45" {
		t.Fatalf("Retry-After = %q, want 45", got)
	}
	if got := rec.Header().Get("RateLimit-Limit"); got != "100" {
		t.Fatalf("RateLimit-Limit = %q, want 100", got)
	}
	if !strings.Contains(rec.Body.String(), "rate limit exceeded") {
		t.Fatalf("body = %q, want rate limit error", rec.Body.String())
	}
}
