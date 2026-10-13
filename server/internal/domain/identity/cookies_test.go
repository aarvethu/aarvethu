package identity

import (
	"net/http/httptest"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// cookieNames extracts the names of all cookies set on a response.
func cookieNames(rr *httptest.ResponseRecorder) map[string]bool {
	names := map[string]bool{}
	for _, c := range rr.Result().Cookies() {
		names[c.Name] = true
	}
	return names
}

// TestClearAuthCookiesClearsAllSessionCookies verifies that a terminal session
// failure removes the access, refresh, AND readable CSRF cookies. The CSRF
// cookie is the client's session-presence heuristic; leaving it behind causes
// repeated /auth/me → /auth/refresh recovery loops.
func TestClearAuthCookiesClearsAllSessionCookies(t *testing.T) {
	rr := httptest.NewRecorder()
	ClearAuthCookies(rr, true)

	cookies := rr.Result().Cookies()
	want := map[string]bool{"aarvethu_at": false, "aarvethu_rt": false, "aarvethu_csrf": false}
	for _, c := range cookies {
		if _, ok := want[c.Name]; !ok {
			continue
		}
		want[c.Name] = true
		if c.Value != "" {
			t.Errorf("%s: Value = %q, want empty", c.Name, c.Value)
		}
		if c.MaxAge != -1 {
			t.Errorf("%s: MaxAge = %d, want -1", c.Name, c.MaxAge)
		}
	}
	for name, seen := range want {
		if !seen {
			t.Errorf("ClearAuthCookies did not clear %s", name)
		}
	}
}

// TestClearAuthCookiesCSRFNotHttpOnly keeps the deletion cookie's flags aligned
// with the issued aarvethu_csrf cookie (JS-readable).
func TestClearAuthCookiesCSRFNotHttpOnly(t *testing.T) {
	rr := httptest.NewRecorder()
	ClearAuthCookies(rr, true)

	for _, c := range rr.Result().Cookies() {
		if c.Name == "aarvethu_csrf" && c.HttpOnly {
			t.Error("aarvethu_csrf deletion cookie must not be HttpOnly")
		}
		if c.Name == "aarvethu_at" && !c.HttpOnly {
			t.Error("aarvethu_at deletion cookie must be HttpOnly")
		}
	}
}

// TestSessionBootstrapSetsAllThreeCookies verifies a successful session
// bootstrap issues the full cookie set the client and CSRF double-submit depend
// on: httpOnly access + refresh plus the readable CSRF token.
func TestSessionBootstrapSetsAllThreeCookies(t *testing.T) {
	svc := &Service{cfg: config.JWTConfig{AccessTTL: 15 * time.Minute}}
	rr := httptest.NewRecorder()

	svc.SetAuthCookies(rr, "access-token", "refresh-token", 24*time.Hour, false)
	pmw.IssueCSRFToken(rr, false, 24*time.Hour)

	names := cookieNames(rr)
	for _, name := range []string{"aarvethu_at", "aarvethu_rt", "aarvethu_csrf"} {
		if !names[name] {
			t.Errorf("session bootstrap did not set %s", name)
		}
	}
	for _, c := range rr.Result().Cookies() {
		if c.Name == "aarvethu_csrf" && c.Value == "" {
			t.Error("aarvethu_csrf was set with an empty value")
		}
	}
}

// TestSessionTTLInvariant locks the always-long session invariant (user-directed
// 2026-10-13): the refresh cookie MaxAge and the CSRF heuristic MaxAge both
// track the SAME session TTL, and the access cookie stays short. There is no
// rememberMe fork — every portal (student GIS, guide/college OTP, staff OTP,
// mobile) mints through this one path with s.cfg.RefreshTTL.
func TestSessionTTLInvariant(t *testing.T) {
	const refreshTTL = 720 * time.Hour
	svc := &Service{cfg: config.JWTConfig{AccessTTL: 15 * time.Minute, RefreshTTL: refreshTTL}}
	rr := httptest.NewRecorder()

	svc.SetAuthCookies(rr, "access-token", "refresh-token", svc.cfg.RefreshTTL, false)
	pmw.IssueCSRFToken(rr, false, svc.cfg.RefreshTTL)

	got := map[string]int{}
	for _, c := range rr.Result().Cookies() {
		got[c.Name] = c.MaxAge
	}
	if want := int(refreshTTL.Seconds()); got["aarvethu_rt"] != want {
		t.Errorf("aarvethu_rt MaxAge = %d, want %d (RefreshTTL)", got["aarvethu_rt"], want)
	}
	if want := int(refreshTTL.Seconds()); got["aarvethu_csrf"] != want {
		t.Errorf("aarvethu_csrf MaxAge = %d, want %d (must track the session TTL)", got["aarvethu_csrf"], want)
	}
	if want := int(svc.cfg.AccessTTL.Seconds()); got["aarvethu_at"] != want {
		t.Errorf("aarvethu_at MaxAge = %d, want %d (AccessTTL)", got["aarvethu_at"], want)
	}
}
