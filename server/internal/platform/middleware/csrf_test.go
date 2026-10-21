package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// testHandler is a minimal downstream handler that reports the request reached it.
func testHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
}

func doRequest(method, path string, cookie string, header string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	if cookie != "" {
		req.AddCookie(&http.Cookie{Name: "aarvethu_csrf", Value: cookie})
	}
	if header != "" {
		req.Header.Set("X-CSRF-Token", header)
	}
	rr := httptest.NewRecorder()
	// The CSRF middleware's valkey client param is unused by the double-submit
	// check, so nil is safe here.
	CSRF(nil)(testHandler()).ServeHTTP(rr, req)
	return rr
}

func TestCSRFExemptPaths(t *testing.T) {
	// Pre-session / session-recovery POSTs must pass with no cookies at all.
	exempt := []string{
		"/api/auth/register",
		"/api/auth/email/check",
		"/api/auth/email/otp/mint",
		"/api/auth/refresh",
		"/api/auth/logout",
	}
	for _, path := range exempt {
		rr := doRequest(http.MethodPost, path, "", "")
		if rr.Code != http.StatusOK {
			t.Errorf("POST %s with no CSRF pair: got %d, want 200", path, rr.Code)
		}
	}
}

func TestCSRFNonExemptPostRejected(t *testing.T) {
	cases := []struct {
		name   string
		cookie string
		header string
	}{
		{"no cookie no header", "", ""},
		{"cookie only", "abc123", ""},
		{"header only", "", "abc123"},
		{"mismatch", "cookie-value", "different-header-value"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rr := doRequest(http.MethodPost, "/api/student/profile", tc.cookie, tc.header)
			if rr.Code != http.StatusForbidden {
				t.Fatalf("got %d, want 403", rr.Code)
			}
			if body := rr.Body.String(); body != "csrf token mismatch\n" {
				t.Fatalf("body = %q, want %q", body, "csrf token mismatch\n")
			}
		})
	}
}

func TestCSRFNonExemptPostMatchingPairPasses(t *testing.T) {
	rr := doRequest(http.MethodPost, "/api/student/profile", "tok", "tok")
	if rr.Code != http.StatusOK {
		t.Fatalf("got %d, want 200", rr.Code)
	}
}

func TestCSRFGetAlwaysPasses(t *testing.T) {
	// GET/HEAD/OPTIONS bypass the check entirely, with or without cookies.
	for _, method := range []string{http.MethodGet, http.MethodHead, http.MethodOptions} {
		rr := doRequest(method, "/api/auth/me", "", "")
		if rr.Code != http.StatusOK {
			t.Errorf("%s: got %d, want 200", method, rr.Code)
		}
	}
}

func TestCSRFNonExemptPostBearerClientPasses(t *testing.T) {
	// Native mobile clients authenticate with an Authorization: Bearer grant
	// held in the OS secure store — there are no ambient cookies to protect and
	// a cross-site request cannot forge the header. The mobile cutover requires
	// the double-submit pair to be skipped for these callers; Auth (next in the
	// chain) remains the gate on the token itself.
	req := httptest.NewRequest(http.MethodPost, "/api/student/profile", nil)
	req.Header.Set("Authorization", "Bearer some-grant-token")
	rr := httptest.NewRecorder()
	CSRF(nil)(testHandler()).ServeHTTP(rr, req)
	if rr.Code != http.StatusOK {
		t.Fatalf("bearer POST without CSRF pair: got %d, want 200", rr.Code)
	}
}

func TestCSRFNonExemptPostBearerSkippedForAllMutationVerbs(t *testing.T) {
	// The bearer skip must cover PATCH/PUT/DELETE too — the mobile app mutates
	// profile, saved/compare, applications and payments through all of them.
	for _, method := range []string{http.MethodPost, http.MethodPatch, http.MethodPut, http.MethodDelete} {
		req := httptest.NewRequest(method, "/api/student/profile", nil)
		req.Header.Set("Authorization", "Bearer token-abcd")
		rr := httptest.NewRecorder()
		CSRF(nil)(testHandler()).ServeHTTP(rr, req)
		if rr.Code != http.StatusOK {
			t.Errorf("%s bearer without CSRF pair: got %d, want 200", method, rr.Code)
		}
	}
}

func TestCSRFNonExemptPostNonBearerAuthHeaderRejected(t *testing.T) {
	// An Authorization header that is NOT a bearer grant must not unlock the
	// mutation — the skip is narrowly scoped to the mobile bearer path.
	req := httptest.NewRequest(http.MethodPost, "/api/student/profile", nil)
	req.Header.Set("Authorization", "Basic dXNlcjpwYXNz")
	rr := httptest.NewRecorder()
	CSRF(nil)(testHandler()).ServeHTTP(rr, req)
	if rr.Code != http.StatusForbidden {
		t.Fatalf("non-bearer Authorization POST without CSRF pair: got %d, want 403", rr.Code)
	}
}

func TestCSRFPatchPutAndDelete(t *testing.T) {
	// PATCH, PUT and DELETE are mutations too and must be enforced (PUT covers
	// PUT /college/categories + PUT /college/food-menu/{day}).
	for _, method := range []string{http.MethodPatch, http.MethodPut, http.MethodDelete} {
		rejected := doRequest(method, "/api/student/profile", "", "")
		if rejected.Code != http.StatusForbidden {
			t.Errorf("%s without pair: got %d, want 403", method, rejected.Code)
		}
		passed := doRequest(method, "/api/student/profile", "tok", "tok")
		if passed.Code != http.StatusOK {
			t.Errorf("%s with pair: got %d, want 200", method, passed.Code)
		}
	}
}
