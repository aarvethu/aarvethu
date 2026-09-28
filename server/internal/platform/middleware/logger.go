package middleware

import (
	"bufio"
	"bytes"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

// maxErrorBodyBytes caps how much of an error response body the logger buffers
// to extract the reason. API errors are tiny JSON objects, so this only guards
// against an unexpected large error body.
const maxErrorBodyBytes = 512

// statusWriter wraps http.ResponseWriter to capture the response status code.
// It is used by RLS (to decide commit vs rollback) and Logger (to log the
// final status). It forwards the optional Flush and Hijack interfaces so
// document streaming and long-poll flows continue to work. For error statuses
// it also buffers a small prefix of the body so Logger can surface the API
// error reason.
type statusWriter struct {
	http.ResponseWriter
	status int
	body   bytes.Buffer
}

func (w *statusWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if w.status >= http.StatusBadRequest && w.body.Len() < maxErrorBodyBytes {
		remaining := maxErrorBodyBytes - w.body.Len()
		if len(b) < remaining {
			remaining = len(b)
		}
		w.body.Write(b[:remaining])
	}
	return w.ResponseWriter.Write(b)
}

func (w *statusWriter) Flush() {
	if f, ok := w.ResponseWriter.(http.Flusher); ok {
		f.Flush()
	}
}

func (w *statusWriter) Hijack() (net.Conn, *bufio.ReadWriter, error) {
	if h, ok := w.ResponseWriter.(http.Hijacker); ok {
		return h.Hijack()
	}
	return nil, nil, http.ErrNotSupported
}

// slowRequestThreshold is the duration above which a request is logged at WARN
// so cold-dependency and pool-starvation regressions surface in logs.
const slowRequestThreshold = 5 * time.Second

// Logger logs one structured line per request with status and duration.
// Health-check traffic is skipped to keep logs clean. The request ID, when
// present (set by RequestID), is attached to the log line. The resolved client
// IP and the raw forwarded header are included so a shared/spoofed rate-limit
// key can be diagnosed directly from production logs.
func Logger(rateCfg config.RateLimitConfig) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/healthz" {
				next.ServeHTTP(w, r)
				return
			}
			start := time.Now()
			sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(sw, r)

			duration := time.Since(start)
			attrs := []any{
				"method", r.Method,
				"path", r.URL.Path,
				"status", sw.status,
				"duration_ms", duration.Milliseconds(),
				"request_id", r.Header.Get("X-Request-ID"),
				"ip", ClientIP(r, rateCfg),
			}
			if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
				attrs = append(attrs, "xff", xff)
			}
			// Distinguish "no valid credentials" from "bad credentials" on 401s:
			// surface the API error message (e.g. "invalid email or password" vs
			// "not authenticated") written by phttp.WriteError.
			if reason := errorReason(&sw.body); reason != "" {
				attrs = append(attrs, "reason", reason)
			}
			if duration >= slowRequestThreshold {
				slog.Warn("slow request", attrs...)
				return
			}
			slog.Info("request", attrs...)
		})
	}
}

// errorReason extracts the "error" field from a buffered API error JSON body.
// Returns "" when the body is absent or not a JSON error object.
func errorReason(body *bytes.Buffer) string {
	if body.Len() == 0 {
		return ""
	}
	var payload struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(body.Bytes(), &payload); err != nil {
		return ""
	}
	return payload.Error
}
