 package middleware
 
 import (
 	"context"
 	"crypto/rand"
 	"encoding/base64"
 	"net/http"
 
 	"github.com/valkey-io/valkey-go"
 )
 
 // CSRF implements the double-submit token pattern (server-architecture.md §4.5).
 // Applies to POST, PATCH, DELETE only. GET/HEAD/OPTIONS pass through.
 //
 // On login/register, the auth service calls IssueCSRFToken to set the aarvethu_csrf cookie.
 // The client reads this non-HttpOnly cookie and sends it as the X-CSRF-Token header.
 // The server compares the header value with the cookie value.
 //
 // Login and register are exempt: they are the first mutation a client makes and
 // carry no prior session, so no CSRF token exists yet. The aarvethu_csrf cookie
 // is issued in their response (§4.5), and all subsequent mutations require it.
 func CSRF(client valkey.Client) func(http.Handler) http.Handler {
 	return func(next http.Handler) http.Handler {
 		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
 			if isMutationMethod(r.Method) && !isAuthPath(r.URL.Path) {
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
 
 // isAuthPath reports whether the request targets a route that issues the CSRF
 // token in its response (login/register) and therefore must not require one.
 func isAuthPath(path string) bool {
 	return path == "/api/auth/login" || path == "/api/auth/register"
 }
 
 func isMutationMethod(method string) bool {
 	return method == http.MethodPost || method == http.MethodPatch || method == http.MethodDelete
 }
 
 func readCSRFCookie(r *http.Request) string {
 	cookie, err := r.Cookie("aarvethu_csrf")
 	if err != nil {
 		return ""
 	}
 	return cookie.Value
 }
 
 // IssueCSRFToken generates a random 32-byte CSRF token and sets it as a
 // non-HttpOnly cookie. Called by the auth service on login/register.
 func IssueCSRFToken(w http.ResponseWriter, isProduction bool) {
 	b := make([]byte, 32)
 	_, _ = rand.Read(b)
 	token := base64.StdEncoding.EncodeToString(b)
 
 	http.SetCookie(w, &http.Cookie{
 		Name:     "aarvethu_csrf",
 		Value:    token,
 		Path:     "/",
 		MaxAge:   86400 * 30, // 30 days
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
 	UserID    contextKey
 	UserEmail contextKey
 	Role      contextKey
 	CollegeID contextKey
 }{
 	UserID:    contextKey("user_id"),
 	UserEmail: contextKey("user_email"),
 	Role:      contextKey("role"),
 	CollegeID: contextKey("college_id"),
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

(End of file - total 122 lines)