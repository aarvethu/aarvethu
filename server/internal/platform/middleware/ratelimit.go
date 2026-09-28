package middleware

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/valkey-io/valkey-go"
)

// clientIDCookieName is the server-issued, HMAC-signed anonymous client id that
// gives the public class a per-client bucket without needing a session. It is
// HttpOnly (no JS reads it) and carries no identity; it exists only so a shared
// NAT/proxy IP is not a single bucket. Deleting it just falls back to the IP
// ceiling.
const clientIDCookieName = "aarvethu_cid"

// RateLimit applies a fixed-window rate limit per client using Valkey:
// INCR ratelimit:{class}:{key}:{unix_minute} + EXPIRE 60s. Three budget classes
// (server-architecture.md §4):
//
//   - public — anonymous GET/HEAD /api/colleges*, /api/partners, /api/legal/*
//     and the /api/ws upgrade.
//   - strict — everything else under /api (auth, mutations, consoles), keyed by
//     authenticated identity when present, else IP.
//   - internal — /healthz and any non-/api path: never limited.
//
// A rejected request has its INCR rolled back (DECR) and receives Retry-After +
// RateLimit-* headers, so a 429 never consumes quota and the window recovers as
// soon as traffic eases.
//
// Fail-open: if Valkey is unavailable the middleware logs the error and lets
// the request through rather than taking the API down during a cache outage.
//
// secret/isProduction sign the anonymous client-id cookie. A rejected request
// is always logged with its class and key so a 429 can be attributed without
// guesswork (server-architecture.md §4).
func RateLimit(client valkey.Client, cfg config.RateLimitConfig, secret string, isProduction bool) func(http.Handler) http.Handler {
	if client == nil || (cfg.PublicPerMinute <= 0 && cfg.StrictPerMinute <= 0) {
		return func(next http.Handler) http.Handler { return next }
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			limit, burst, class := budgetFor(r, cfg)
			if limit <= 0 {
				next.ServeHTTP(w, r)
				return
			}

			ip := ClientIP(r, cfg)
			// A private/loopback key in production usually means
			// TRUSTED_PROXY_HOPS is wrong and every user is sharing a bucket.
			// Warn once so the misconfiguration is loud, not silent.
			maybeWarnPrivateKey(ip, r, cfg)

			now := time.Now()
			window := now.Format("20060102-1504")
			allowed := effectiveCeiling(limit, burst)

			// Coarse per-IP abuse ceiling for the public class: a client that
			// deletes its client cookie cannot mint unbounded buckets.
			if class == "public" && cfg.IPCeilingPerMinute > 0 {
				ceilKey := "ratelimit:ipceil:" + ip + ":" + window
				res := client.Do(r.Context(), client.B().Incr().Key(ceilKey).Build())
				c, err := res.AsInt64()
				if err != nil {
					slog.Warn("ratelimit: valkey unavailable, fail-open", "error", err.Error())
					next.ServeHTTP(w, r)
					return
				}
				if c == 1 {
					_ = client.Do(r.Context(), client.B().Expire().Key(ceilKey).Seconds(60).Build()).Error()
				}
				if c > int64(cfg.IPCeilingPerMinute) {
					writeLimited(w, class, ip, c, cfg.IPCeilingPerMinute, now, "ip_ceiling")
					return
				}
			}

			key, setCookie := primaryKey(r, class, ip, secret, isProduction)
			fullKey := "ratelimit:" + class + ":" + key + ":" + window

			res := client.Do(r.Context(), client.B().Incr().Key(fullKey).Build())
			n, err := res.AsInt64()
			if err != nil {
				slog.Warn("ratelimit: valkey unavailable, fail-open", "error", err.Error())
				next.ServeHTTP(w, r)
				return
			}
			if n == 1 {
				_ = client.Do(r.Context(), client.B().Expire().Key(fullKey).Seconds(60).Build()).Error()
			}

			if setCookie != nil {
				http.SetCookie(w, setCookie)
			}

			// Observable limits on every response (success and rejection).
			setRateLimitHeaders(w, allowed, int(n), now)

			if n > int64(allowed) {
				_ = client.Do(r.Context(), client.B().Decr().Key(fullKey).Build()).Error()
				writeLimited(w, class, key, n, allowed, now, "rate_limit")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// budgetFor selects the class and steady limit for a request.
func budgetFor(r *http.Request, cfg config.RateLimitConfig) (limit, burst int, class string) {
	switch {
	case isInternalPath(r.URL.Path):
		return 0, 0, "internal"
	case isPublicRead(r):
		return cfg.PublicPerMinute, cfg.PublicBurst, "public"
	default:
		return cfg.StrictPerMinute, cfg.StrictBurst, "strict"
	}
}

// isInternalPath reports whether the path must never be limited. Health probes
// (Render's healthCheckPath) are excluded so a 429 can never read as an
// unhealthy service. Non-/api paths are static assets/build artifacts.
func isInternalPath(path string) bool {
	return path == "/healthz" || !strings.HasPrefix(path, "/api/")
}

// isPublicRead reports whether the request is an anonymous public read: the
// catalog hot path, the landing partners rail, legal docs, and the WebSocket
// upgrade. Method-gating keeps mutations on the same paths in the strict class.
func isPublicRead(r *http.Request) bool {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		return false
	}
	p := r.URL.Path
	switch {
	case p == "/api/colleges" || strings.HasPrefix(p, "/api/colleges/"):
		return true
	case p == "/api/partners":
		return true
	case p == "/api/legal" || strings.HasPrefix(p, "/api/legal/"):
		return true
	case p == "/api/ws":
		return true
	}
	return false
}

// primaryKey returns the bucket key for the request. The strict class prefers
// the authenticated identity (so one NAT/proxy cannot collapse every user);
// the public class prefers the signed client-id cookie (issued on first sight).
// Both fall back to the trusted-proxy-derived IP. When a cookie is newly
// issued it is returned so the caller can set it on the response.
func primaryKey(r *http.Request, class, ip, secret string, isProduction bool) (string, *http.Cookie) {
	if class == "strict" {
		if uid := GetUserID(r.Context()); uid != "" {
			return "u:" + uid, nil
		}
		return "ip:" + ip, nil
	}
	if c, err := r.Cookie(clientIDCookieName); err == nil {
		if id, ok := verifyClientID(c.Value, secret); ok {
			return "c:" + id, nil
		}
	}
	id, cookie := issueClientID(secret, isProduction)
	return "c:" + id, cookie
}

// effectiveCeiling is the fixed-window ceiling: the steady limit plus the burst
// allowance. Burst extends the limit; it never replaces it (the old max()
// semantics silently made the per-minute knobs dead).
func effectiveCeiling(limit, burst int) int {
	if burst < 0 {
		burst = 0
	}
	return limit + burst
}

// setRateLimitHeaders exposes the enforced budget so a 429 is attributable
// from the client and from an intermediary.
func setRateLimitHeaders(w http.ResponseWriter, limit, count int, now time.Time) {
	remaining := limit - count
	if remaining < 0 {
		remaining = 0
	}
	w.Header().Set("RateLimit-Limit", strconv.Itoa(limit))
	w.Header().Set("RateLimit-Remaining", strconv.Itoa(remaining))
	w.Header().Set("RateLimit-Reset", strconv.Itoa(secondsToWindowEnd(now)))
}

// writeLimited emits a 429, logs it with the class and key, and sets
// Retry-After + RateLimit-* headers.
func writeLimited(w http.ResponseWriter, class, key string, count int64, limit int, now time.Time, reason string) {
	retry := secondsToWindowEnd(now)
	slog.Warn("rate limited",
		"class", class,
		"key", key,
		"count", count,
		"limit", limit,
		"retry_after", retry,
		"reason", reason,
	)
	setRateLimitHeaders(w, limit, int(count), now)
	w.Header().Set("Retry-After", strconv.Itoa(retry))
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusTooManyRequests)
	_, _ = w.Write([]byte(`{"error":"rate limit exceeded"}`))
}

// maybeWarnPrivateKey logs a one-time warning when the derived key looks
// private/loopback while a forwarded header is present, which in production
// almost always means TRUSTED_PROXY_HOPS is misconfigured and every user is
// sharing one bucket.
func maybeWarnPrivateKey(ip string, r *http.Request, cfg config.RateLimitConfig) {
	if r.Header.Get(cfg.ClientIPHeader) == "" {
		return
	}
	if !isPrivateIP(ip) {
		return
	}
	privateKeyWarnOnce.Do(func() {
		slog.Warn("ratelimit: resolved client key is private/loopback with a forwarded header present; check TRUSTED_PROXY_HOPS",
			"ip", ip, "trusted_hops", cfg.TrustedHops, "header", cfg.ClientIPHeader)
	})
}

var privateKeyWarnOnce sync.Once

func isPrivateIP(ip string) bool {
	parsed := net.ParseIP(ip)
	if parsed == nil {
		return false
	}
	return parsed.IsLoopback() || parsed.IsPrivate() ||
		parsed.IsUnspecified() || parsed.IsLinkLocalUnicast()
}

// issueClientID generates a signed anonymous client id and the HttpOnly cookie
// that carries it. The signature (HMAC over the id, keyed by the JWT secret)
// means a client cannot forge an arbitrary bucket key.
func issueClientID(secret string, isProduction bool) (string, *http.Cookie) {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	id := base64.RawURLEncoding.EncodeToString(b)
	value := id + "." + signClientID(id, secret)
	return id, &http.Cookie{
		Name:     clientIDCookieName,
		Value:    value,
		Path:     "/",
		MaxAge:   86400 * 30,
		HttpOnly: true,
		Secure:   isProduction,
		SameSite: http.SameSiteLaxMode,
	}
}

// verifyClientID validates a cookie value and returns the anonymous id it
// carries. A missing/invalid signature returns ok=false so the caller falls
// back to the IP (which the coarse ceiling bounds).
func verifyClientID(value, secret string) (string, bool) {
	id, sig, ok := strings.Cut(value, ".")
	if !ok || id == "" {
		return "", false
	}
	expected := signClientID(id, secret)
	if !hmac.Equal([]byte(expected), []byte(sig)) {
		return "", false
	}
	return id, true
}

func signClientID(id, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(id))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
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

// ClientIP extracts the client IP from the configured forwarded header,
// counting from the right so a client-supplied prefix can never move its own
// bucket. CF-Connecting-IP and X-Real-IP carry a single value and are used
// verbatim when named. Falls back to RemoteAddr (port stripped) when the
// header is absent. The ephemeral port is stripped either way.
func ClientIP(r *http.Request, cfg config.RateLimitConfig) string {
	header := cfg.ClientIPHeader
	if header == "" {
		header = "X-Forwarded-For"
	}
	if strings.EqualFold(header, "CF-Connecting-IP") || strings.EqualFold(header, "X-Real-IP") {
		if v := strings.TrimSpace(r.Header.Get(header)); v != "" {
			return stripPort(v)
		}
		return stripPort(r.RemoteAddr)
	}
	if fwd := r.Header.Get(header); fwd != "" {
		var parts []string
		for _, part := range strings.Split(fwd, ",") {
			if part = strings.TrimSpace(part); part != "" {
				parts = append(parts, part)
			}
		}
		hops := cfg.TrustedHops
		if hops < 1 {
			hops = 1
		}
		// Only trust the chain when it is at least as long as the number of
		// trusted hops. A shorter chain means a hop we require did not append
		// (or a client sent the header directly), so the value is not
		// attributable and we fall back to RemoteAddr rather than trusting a
		// possibly client-supplied prefix.
		if len(parts) >= hops {
			return stripPort(parts[len(parts)-hops])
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
