 package middleware
 
import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"net/http"
	"time"

	"github.com/valkey-io/valkey-go"
)
 
// CSRF implements the double-submit token pattern (server-architecture.md §5.1,
// auth endpoints). Applies to POST, PATCH, PUT, DELETE. GET/HEAD/OPTIONS pass
// through.
//
// On login/register/otp-verify, the auth service calls IssueCSRFToken to set the
// aarvethu_csrf cookie. The client reads this non-HttpOnly cookie and sends it as
// the X-CSRF-Token header. The server compares the header value with the cookie
// value.
//
// A small set of pre-session and session-recovery routes is exempt (isCSRFExempt)
// because the double-submit pair cannot exist or must not be required there:
//   - register, email/check, otp/request, otp/verify — the first mutations a
//     client makes; they carry no prior session, so no CSRF token exists yet. The
//     aarvethu_csrf cookie is issued in their response, and all subsequent
//     mutations require it.
//   - refresh — session recovery. It is already protected by SameSite=Lax (a
//     cross-site POST carries no aarvethu_rt httpOnly cookie) plus one-time
//     rotation; requiring a JS-readable pair adds no security and breaks session
//     recovery after the csrf cookie ages out. Refresh re-issues the csrf cookie
//     on rotation (identity handler).
//   - logout — logout-CSRF is a nuisance-class attack (it only ever signs a user
//     out); blocking it would strand users with dead sessions. Clearing the
//     session requires no CSRF pair.
//
// Native mobile clients never require the double-submit pair. They authenticate
// with an Authorization: Bearer grant held in the OS secure store — there are no
// ambient cookies to protect, and a cross-site request cannot forge an unknown
// bearer header (CSRF exists only to defend browsers whose credentials ride
// along in cookies). So when a Bearer header is present, the pair is skipped and
// Auth (next in the chain) is the gate. This is the mobile cutover path, not a
// weakening of the browser defense.
func CSRF(client valkey.Client) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if isMutationMethod(r.Method) && !isCSRFExempt(r.URL.Path) && BearerToken(r) == "" {
 				cookieValue := readCSRFCookie(r)
 				headerValue := r.Header.Get("X-CSRF-Token")
 				if cookieValue == "" || headerValue == "" || cookieValue != headerValue {
 					http.Error(w, "csrf token mismatch", http.StatusForbidden)
 					return
 				}
 			}
 			next.ServeHTTP(w, r)
 		})
 	}
 }
 
// IsIdentitySelfAuthPath reports whether the request targets a pre-session or
// session-recovery route that self-authenticates (by body or its own cookie)
// and therefore must not be gated by an outer credential-bearing middleware.
// This is the single source of truth shared by CSRF (which must not require
// the double-submit pair here) and Auth (which must not reject these on a
// stale/invalid aarvethu_at cookie). register/email/check
// are the bootstrap routes that issue the aarvethu_csrf cookie in their
// response; refresh re-issues it on rotation; logout must never be
// CSRF-blockable.
//
// /api/auth/email/otp/mint is the internal server-to-server session-mint bridge
// (user-directed OTP rework, 2026-10-11). It is never browser-called: it
// authenticates with an HMAC-SHA256 signature over the raw body (OTP_EMAIL_SECRET),
// so it carries no cookie-based CSRF pair and must not be vetoed by a stale one.
//
// /api/incidents is included as a deliberate extension (user-directed
// 2026-09-30): it is the unauthenticated client crash report, so no CSRF pair
// can exist for an anonymous visitor, and a stale access cookie must not veto a
// logged-in user's crash report. It is not credentials-bearing; abuse is bounded
// by the strict/IP rate limiter, an 8KB body cap and server-side fingerprint
// dedupe (server-architecture.md §5.18) — never by a token.
//
// /api/landing/guide-request is the anonymous "Ask a Guide" landing capture
// (user-directed 2026-10-04): a visitor with no session has no CSRF pair, so it
// is exempt and bounded by the credential/strict limiter and a 4KB body cap.
//
// /api/partner-requests is the public partner-intake capture (user-directed
// 2026-10-13): like the "Ask a Guide" capture it has no session, so it is
// exempt and bounded by the strict/IP limiter, a 4KB body cap and a honeypot.
func IsIdentitySelfAuthPath(path string) bool {
	switch path {
	case "/api/auth/register",
		"/api/auth/email/check",
		"/api/auth/email/otp/mint",
		"/api/auth/google/mint",
		"/api/auth/refresh",
		"/api/auth/logout",
		"/api/landing/guide-request",
		"/api/partner-requests",
		"/api/partner-applications",
		"/api/partner-applications/resubmit",
		"/api/partner-invites/redeem",
		"/api/partner-kyc/evidence",
		"/api/partner-publications",
		"/api/incidents":
		return true
	}
	return false
}

func isCSRFExempt(path string) bool {
	return IsIdentitySelfAuthPath(path)
}
 
 func isMutationMethod(method string) bool {
 	return method == http.MethodPost || method == http.MethodPatch || method == http.MethodPut || method == http.MethodDelete
 }
 
 func readCSRFCookie(r *http.Request) string {
 	cookie, err := r.Cookie("aarvethu_csrf")
 	if err != nil {
 		return ""
 	}
 	return cookie.Value
 }
 
// IssueCSRFToken generates a random 32-byte CSRF token and sets it as a
// non-HttpOnly cookie. Called by the identity service on login/register/otp-verify
// (session bootstrap) and on refresh (session recovery / rotation). ttl is the
// session lifetime the cookie must track — the CSRF heuristic must expire with
// the refresh cookie, not on a hardcoded window (user-directed 2026-10-13).
 func IssueCSRFToken(w http.ResponseWriter, isProduction bool, ttl time.Duration) {
 	b := make([]byte, 32)
 	_, _ = rand.Read(b)
 	token := base64.StdEncoding.EncodeToString(b)

 	http.SetCookie(w, &http.Cookie{
 		Name:     "aarvethu_csrf",
 		Value:    token,
 		Path:     "/",
 		MaxAge:   int(ttl.Seconds()),
 		HttpOnly: false,       // JS must read this to set the X-CSRF-Token header
 		Secure:   isProduction,
 		SameSite: http.SameSiteLaxMode,
 	})
 }
 
 // contextKey is unexported to avoid collisions.
 type contextKey string
 
 func (c contextKey) String() string { return string(c) }
 
// CtxKey is the key for context values set by middleware.
var CtxKey = struct {
	UserID         contextKey
	UserEmail      contextKey
	Role           contextKey
	CollegeID      contextKey
	MobileVerified contextKey
}{
	UserID:         contextKey("user_id"),
	UserEmail:      contextKey("user_email"),
	Role:           contextKey("role"),
	CollegeID:      contextKey("college_id"),
	MobileVerified: contextKey("mobile_verified"),
}
 
 // GetUserID retrieves the authenticated user ID from context.
 func GetUserID(ctx context.Context) string {
 	if v, ok := ctx.Value(CtxKey.UserID).(string); ok {
 		return v
 	}
 	return ""
 }
 
 // GetRole retrieves the authenticated role from context.
 func GetRole(ctx context.Context) string {
 	if v, ok := ctx.Value(CtxKey.Role).(string); ok {
 		return v
 	}
 	return ""
 }
 
 // GetCollegeID retrieves the college ID from context (empty for non-college users).
 func GetCollegeID(ctx context.Context) string {
 	if v, ok := ctx.Value(CtxKey.CollegeID).(string); ok {
 		return v
 	}
 	return ""
 }
 
// GetEmail retrieves the authenticated email from context.
func GetEmail(ctx context.Context) string {
	if v, ok := ctx.Value(CtxKey.UserEmail).(string); ok {
		return v
	}
	return ""
}

// GetMobileVerified reports whether the caller's mobile is verified. The flag is
// carried in the access JWT; a student must complete /auth/student/mobile/verify
// (which re-issues tokens) before student routes unlock.
func GetMobileVerified(ctx context.Context) bool {
	if v, ok := ctx.Value(CtxKey.MobileVerified).(bool); ok {
		return v
	}
	return false
}
