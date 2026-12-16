package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

// authHandler returns the Auth middleware wrapped around a downstream handler
// that asserts it reached the handler (i.e. Auth passed it through).
func authHandler() http.Handler {
	return Auth(config.JWTConfig{Secret: "test-secret", AccessTTL: time.Minute})(
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusOK)
		}),
	)
}

func doAuthRequest(method, path string, atCookie string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	if atCookie != "" {
		req.AddCookie(&http.Cookie{Name: "aarvethu_at", Value: atCookie})
	}
	rr := httptest.NewRecorder()
	authHandler().ServeHTTP(rr, req)
	return rr
}

func TestAuthSelfAuthPathsPassWithGarbageCookie(t *testing.T) {
	// Pre-session / session-recovery routes must reach the handler even with a
	// stale/invalid aarvethu_at cookie — they self-authenticate and must not be
	// vetoed by a poisoned bearer cookie. This is the regression for the
	// first-attempt login 401s.
	for _, path := range []string{
		"/api/auth/register",
		"/api/auth/email/check",
		"/api/auth/email/otp/mint",
		"/api/auth/refresh",
		"/api/auth/logout",
	} {
		rr := doAuthRequest(http.MethodPost, path, "garbage-token")
		if rr.Code != http.StatusOK {
			t.Errorf("POST %s with garbage cookie: got %d, want 200 (handler reached)", path, rr.Code)
		}
	}
}

func TestAuthSelfAuthPathsPassWithNoCookie(t *testing.T) {
	// The same routes must pass with no cookie at all (fully anonymous).
	for _, path := range []string{
		"/api/auth/register",
		"/api/auth/email/check",
		"/api/auth/email/otp/mint",
		"/api/auth/refresh",
		"/api/auth/logout",
	} {
		rr := doAuthRequest(http.MethodPost, path, "")
		if rr.Code != http.StatusOK {
			t.Errorf("POST %s with no cookie: got %d, want 200", path, rr.Code)
		}
	}
}

func TestAuthProtectedRouteRejectsGarbageCookie(t *testing.T) {
	// The guard on non-self-auth routes is unchanged: a garbage cookie must
	// 401 and clear the cookie before the handler runs.
	req := httptest.NewRequest(http.MethodGet, "/api/student/profile", nil)
	req.AddCookie(&http.Cookie{Name: "aarvethu_at", Value: "garbage-token"})
	rr := httptest.NewRecorder()
	authHandler().ServeHTTP(rr, req)
	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("GET /api/student/profile with garbage cookie: got %d, want 401", rr.Code)
	}
	// Envelope parity (constitution §8.3): the 401 carries the standard
	// error/code/message body, so a client can branch on the generated code.
	if body := rr.Body.String(); body != "{\"error\":\"invalid token\",\"code\":\"UNAUTHORIZED\",\"message\":\"invalid token\"}\n" {
		t.Fatalf("body = %q, want the UNAUTHORIZED envelope", body)
	}
}

func TestAuthProtectedRouteClearsAccessAndCSRFCookies(t *testing.T) {
	// An invalid access cookie is terminal for the session: the middleware must
	// clear the readable aarvethu_csrf heuristic too, otherwise the next page
	// load thinks a session exists and repeats /auth/me → /auth/refresh.
	req := httptest.NewRequest(http.MethodGet, "/api/student/profile", nil)
	req.AddCookie(&http.Cookie{Name: "aarvethu_at", Value: "garbage-token"})
	req.AddCookie(&http.Cookie{Name: "aarvethu_csrf", Value: "stale-csrf"})
	rr := httptest.NewRecorder()
	authHandler().ServeHTTP(rr, req)

	if rr.Code != http.StatusUnauthorized {
		t.Fatalf("got %d, want 401", rr.Code)
	}
	cleared := map[string]bool{"aarvethu_at": false, "aarvethu_csrf": false}
	for _, c := range rr.Result().Cookies() {
		if _, ok := cleared[c.Name]; !ok {
			continue
		}
		cleared[c.Name] = true
		if c.Value != "" || c.MaxAge != -1 {
			t.Errorf("%s: Value=%q MaxAge=%d, want cleared", c.Name, c.Value, c.MaxAge)
		}
	}
	for name, seen := range cleared {
		if !seen {
			t.Errorf("invalid token did not clear %s", name)
		}
	}
}

func TestAuthProtectedRoutePassesWithoutCookie(t *testing.T) {
	// A public (no-token) request to a protected route passes through with no
	// token — downstream RLS/handlers enforce the actual authorization.
	rr := doAuthRequest(http.MethodGet, "/api/student/profile", "")
	if rr.Code != http.StatusOK {
		t.Fatalf("GET /api/student/profile with no cookie: got %d, want 200", rr.Code)
	}
}

func TestBearerToken(t *testing.T) {
	// The shared cookie-vs-bearer split: only an Authorization: Bearer header
	// yields the raw token (case-insensitive scheme, trimmed). Basic/absent
	// headers yield "" so the CSRF/Auth gates stay as strict as before.
	cases := []struct {
		name string
		head string
		want string
	}{
		{"absent", "", ""},
		{"upper bearer", "Bearer token123", "token123"},
		{"lower bearer", "bearer abc", "abc"},
		{"mixed case", "bEaReR xyz", "xyz"},
		{"trailing space", "Bearer  spaced-token ", "spaced-token"},
		{"basic not bearer", "Basic dXNlcjpwYXNz", ""},
		{"bare word", "token123", ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
			if tc.head != "" {
				req.Header.Set("Authorization", tc.head)
			}
			if got := BearerToken(req); got != tc.want {
				t.Errorf("BearerToken(%q) = %q, want %q", tc.head, got, tc.want)
			}
		})
	}
}
