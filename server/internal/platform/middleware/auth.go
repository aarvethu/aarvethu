 package middleware
 
 import (
 	"context"
 	"net/http"
 	"strings"
 
 	"github.com/aarvethu/server/internal/platform/config"
 
 	"github.com/golang-jwt/jwt/v5"
 )
 
 // Auth validates the JWT from the aarvethu_at httpOnly cookie.
 // Falls back to the Authorization: Bearer header for non-browser clients.
 // Sets user_id, email, role, college_id in context for downstream handlers.
 // server-architecture.md §4.1.
 func Auth(cfg config.JWTConfig) func(http.Handler) http.Handler {
 	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			// Pre-session and session-recovery routes self-authenticate (by
			// body or their own refresh/OTP cookie) and carry no bearer access
			// token as an input. A stale, expired, or foreign-secret
			// aarvethu_at cookie must not veto these attempts, so pass through
			// without parsing it. IsIdentitySelfAuthPath is the same list CSRF
			// uses, so the two middlewares can never drift. These routes still
			// run with a zero-user RLS context, exactly as before.
			if IsIdentitySelfAuthPath(r.URL.Path) {
				next.ServeHTTP(w, r)
				return
			}

			token := extractToken(r)
			if token == "" {
				next.ServeHTTP(w, r) // public route — no token, pass through
				return
			}
 
 			claims, err := parseJWT(token, cfg.Secret)
 			if err != nil {
 				clearAuthCookie(w, cfg)
 				http.Error(w, `{"error":"invalid token"}`, http.StatusUnauthorized)
 				return
 			}
 
			ctx := r.Context()
			ctx = context.WithValue(ctx, CtxKey.UserID, claims.UserID)
			ctx = context.WithValue(ctx, CtxKey.UserEmail, claims.Email)
			ctx = context.WithValue(ctx, CtxKey.Role, claims.Role)
			ctx = context.WithValue(ctx, CtxKey.CollegeID, claims.CollegeID)
			ctx = context.WithValue(ctx, CtxKey.MobileVerified, claims.MobileVerified)
			next.ServeHTTP(w, r.WithContext(ctx))
 		})
 	}
 }
 
 func extractToken(r *http.Request) string {
 	// 1. Cookie (browser client)
 	if cookie, err := r.Cookie("aarvethu_at"); err == nil && cookie.Value != "" {
 		return cookie.Value
 	}
 	// 2. Authorization header (non-browser client)
 	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
 		return strings.TrimPrefix(h, "Bearer ")
 	}
 	return ""
 }
 
type jwtClaims struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CollegeID string `json:"college_id"`
	// MobileVerified gates student routes (see GetMobileVerified).
	MobileVerified bool `json:"mv,omitempty"`
	jwt.RegisteredClaims
}
 
 func parseJWT(tokenStr, secret string) (*jwtClaims, error) {
 	claims := &jwtClaims{}
 	_, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
 		return []byte(secret), nil
 	})
 	if err != nil {
 		return nil, err
 	}
 	return claims, nil
 }
 
// clearAuthCookie expires the invalid access cookie AND the readable
// aarvethu_csrf session-presence heuristic. If the CSRF cookie survived, the
// next page load would falsely suggest a live session and trigger another
// /auth/me → /auth/refresh failure cycle. The CSRF token has no independent
// authentication value, so clearing it is safe; a successful login/refresh
// issues a fresh one.
func clearAuthCookie(w http.ResponseWriter, cfg config.JWTConfig) {
	for _, c := range []struct {
		name     string
		httpOnly bool
	}{
		{"aarvethu_at", true},
		{"aarvethu_csrf", false},
	} {
		http.SetCookie(w, &http.Cookie{
			Name:     c.name,
			Value:    "",
			Path:     "/",
			MaxAge:   -1,
			HttpOnly: c.httpOnly,
			Secure:   false, // matches the cookies' Secure flag
			SameSite: http.SameSiteLaxMode,
		})
	}
}
