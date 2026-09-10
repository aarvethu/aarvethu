package middleware

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/valkey-io/valkey-go"
)

// RateLimit applies a fixed-window rate limit per client IP using Valkey:
// INCR ratelimit:{ip}:{unix_minute} + EXPIRE 60s. A request is rejected with
// 429 when the count exceeds limit (100/min), with a burst allowance of burst
// (200) that relaxes the threshold briefly.
//
// Fail-open: if Valkey is unavailable the middleware logs the error and lets
// the request through rather than taking the API down during a cache outage
// (server-architecture.md §4 — availability over strict limiting).
func RateLimit(client valkey.Client, limit, burst int) func(http.Handler) http.Handler {
	if client == nil || limit <= 0 {
		return func(next http.Handler) http.Handler { return next }
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := clientIP(r)
			now := time.Now()
			key := "ratelimit:" + ip + ":" + now.Format("20060102-1504")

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

			// Honor burst by allowing the first `burst` requests in a fresh
			// window to pass even if limit < burst.
			allowed := limit
			if burst > limit && n <= int64(burst) {
				allowed = burst
			}
			if n > int64(allowed) {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusTooManyRequests)
				_, _ = w.Write([]byte(`{"error":"rate limit exceeded"}`))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// clientIP extracts the client IP, honoring the X-Forwarded-For header when
// present (set by a trusted proxy in front of the API).
func clientIP(r *http.Request) string {
	if fwd := r.Header.Get("X-Forwarded-For"); fwd != "" {
		for _, part := range strings.Split(fwd, ",") {
			if part = strings.TrimSpace(part); part != "" {
				return part
			}
		}
	}
	return r.RemoteAddr
}
