package middleware

import (
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/valkey-io/valkey-go"
)

// RateLimit applies a fixed-window rate limit per client IP using Valkey:
// INCR ratelimit:{class}:{ip}:{unix_minute} + EXPIRE 60s. Two independent budget
// classes keep the generous public-catalog budget from weakening auth or
// mutation protection (server-architecture.md §4):
//
//   - catalog: GET/HEAD /api/colleges* — the landing/search hot path.
//   - strict:  everything else (auth, mutations, consoles).
//
// A rejected request has its INCR rolled back (DECR) and receives a Retry-After
// header, so a 429 never consumes quota and the window recovers as soon as
// traffic eases. The legacy implementation charged rejected requests too, which
// made a saturated window self-sustaining under client retries.
//
// Fail-open: if Valkey is unavailable the middleware logs the error and lets
// the request through rather than taking the API down during a cache outage
// (server-architecture.md §4 — availability over strict limiting).
func RateLimit(client valkey.Client, cfg config.RateLimitConfig) func(http.Handler) http.Handler {
	if client == nil || (cfg.CatalogPerMinute <= 0 && cfg.StrictPerMinute <= 0) {
		return func(next http.Handler) http.Handler { return next }
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := clientIP(r)
			now := time.Now()
			limit, burst, class := budgetFor(r, cfg)
			if limit <= 0 {
				next.ServeHTTP(w, r)
				return
			}
			// Class-scoped key: a client's catalog reads never consume the
			// strict budget (and vice versa).
			key := "ratelimit:" + class + ":" + ip + ":" + now.Format("20060102-1504")

			res := client.Do(r.Context(), client.B().Incr().Key(key).Build())
			n, err := res.AsInt64()
			if err != nil {
				slog.Warn("ratelimit: valkey unavailable, fail-open", "error", err.Error())
				next.ServeHTTP(w, r)
				return
			}
			// Set the window expiry only on the first request of the window.
			if n == 1 {
				_ = client.Do(r.Context(), client.B().Expire().Key(key).Seconds(60).Build()).Error()
			}

			// Burst relaxes the threshold; effective ceiling is the larger of
			// the two configured values.
			allowed := limit
			if burst > allowed {
				allowed = burst
			}
			if n > int64(allowed) {
				// Rejected requests must not consume quota: roll the INCR back
				// so the window can recover instead of staying saturated.
				_ = client.Do(r.Context(), client.B().Decr().Key(key).Build()).Error()
				w.Header().Set("Retry-After", strconv.Itoa(secondsToWindowEnd(now)))
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusTooManyRequests)
				_, _ = w.Write([]byte(`{"error":"rate limit exceeded"}`))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// budgetFor selects the class and budget for a request. Public GET/HEAD
// /api/colleges* reads use the catalog budget; every other request uses the
// strict budget.
func budgetFor(r *http.Request, cfg config.RateLimitConfig) (limit, burst int, class string) {
	if isPublicCatalogRead(r) {
		return cfg.CatalogPerMinute, cfg.CatalogBurst, "catalog"
	}
	return cfg.StrictPerMinute, cfg.StrictBurst, "strict"
}

// isPublicCatalogRead reports whether the request is a public catalog read.
// Matching on method keeps the mutation on the same path (POST
// /colleges/{id}/reviews) in the strict class.
func isPublicCatalogRead(r *http.Request) bool {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return false
	}
	p := r.URL.Path
	return p == "/api/colleges" || strings.HasPrefix(p, "/api/colleges/")
}

// secondsToWindowEnd returns the number of seconds until the current
// minute-aligned window ends (at least 1).
func secondsToWindowEnd(now time.Time) int {
	remaining := 60 - now.Second()
	if remaining < 1 {
		return 1
	}
	return remaining
}

// clientIP extracts the client IP, honoring the X-Forwarded-For header when
// present (set by a trusted proxy in front of the API). The ephemeral port is
// stripped so direct clients (e.g. the mobile app) are keyed by IP rather than
// by connection — otherwise the limiter silently never applies to them.
func clientIP(r *http.Request) string {
	if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
		for _, part := range strings.Split(fwd, ",") {
			if part = strings.TrimSpace(part); part != "" {
				return stripPort(part)
			}
		}
	}
	return stripPort(r.RemoteAddr)
}

// stripPort removes the :port suffix from a host:port value, returning the host
// unchanged when it has no port.
func stripPort(host string) string {
	if h, _, err := net.SplitHostPort(host); err == nil {
		return h
	}
	return host
}
