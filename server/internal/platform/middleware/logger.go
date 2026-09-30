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
	"github.com/aarvethu/server/internal/platform/incident"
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
//
// When an incident recorder is attached (Logger only), a 5xx mints a stable
// incident code synchronously at WriteHeader time — the only moment the header
// can still be set before the body is flushed — and stamps it on the response
// as X-Incident-Id so a user can quote it.
type statusWriter struct {
	http.ResponseWriter
	status int
	body   bytes.Buffer

	req          *http.Request
	recorder     *incident.Recorder
	fingerprint  string
	incidentCode string
}

func (w *statusWriter) WriteHeader(code int) {
	w.status = code
	if code >= http.StatusInternalServerError && w.recorder != nil && w.recorder.Enabled() && w.incidentCode == "" && w.req != nil {
		w.fingerprint = w.recorder.FingerprintFor(incident.SourceServer, errorTypeForStatus(code), "", w.req.URL.Path, code)
		w.incidentCode = w.recorder.CodeFor(w.fingerprint)
		if w.incidentCode != "" {
			w.Header().Set("X-Incident-Id", w.incidentCode)
		}
	}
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
//
// When rec is non-nil and enabled, a 5xx also produces one incident entry
// (enqueued asynchronously on the recorder's own connection — never the
// request's rolled-back transaction). The response body prefix is NOT logged
// for 5xx: a validation field value one careless change away from PII must not
// be streamed to stdout forever.
func Logger(rateCfg config.RateLimitConfig, rec *incident.Recorder) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/healthz" {
				next.ServeHTTP(w, r)
				return
			}
			start := time.Now()
			sw := &statusWriter{ResponseWriter: w, status: http.StatusOK, req: r, recorder: rec}
			next.ServeHTTP(sw, r)

			duration := time.Since(start)
			reason := errorReason(&sw.body)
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
			if sw.incidentCode != "" {
				attrs = append(attrs, "incident_code", sw.incidentCode)
			}
			// Distinguish "no valid credentials" from "bad credentials" on 401s:
			// surface the API error message written by phttp.WriteError. For 5xx
			// the reason is deliberately omitted from the log line (PII safety);
			// the sanitized incident row carries it instead.
			if reason != "" && sw.status < http.StatusInternalServerError {
				attrs = append(attrs, "reason", reason)
			}
			if sw.status >= http.StatusInternalServerError {
				slog.Error("request failed", attrs...)
			} else if duration >= slowRequestThreshold {
				slog.Warn("slow request", attrs...)
			} else {
				slog.Info("request", attrs...)
			}

			// One deduplicated incident per 5xx, off the request transaction.
			if sw.status >= http.StatusInternalServerError && rec != nil && rec.Enabled() {
				rec.Enqueue(incident.Entry{
					CorrelationID: r.Header.Get("X-Request-ID"),
					Fingerprint:   sw.fingerprint,
					IncidentCode:  sw.incidentCode,
					Severity:      incident.SeverityError,
					Source:        incident.SourceServer,
					HTTPMethod:    r.Method,
					HTTPPath:      r.URL.Path,
					HTTPStatus:    sw.status,
					DurationMS:    int(duration.Milliseconds()),
					UserID:        GetUserID(r.Context()),
					UserRole:      GetRole(r.Context()),
					CollegeID:     GetCollegeID(r.Context()),
					ClientIP:      ClientIP(r, rateCfg),
					UserAgent:     r.UserAgent(),
					ErrorType:     errorTypeForStatus(sw.status),
					ErrorMessage:  reason,
					Context:       map[string]any{"route": r.URL.Path},
				})
			}
		})
	}
}

// errorTypeForStatus is the coarse error class for a status code.
func errorTypeForStatus(code int) string {
	switch code {
	case http.StatusInternalServerError:
		return "http_500"
	case http.StatusBadGateway:
		return "http_502"
	case http.StatusServiceUnavailable:
		return "http_503"
	case http.StatusGatewayTimeout:
		return "http_504"
	default:
		return "http_5xx"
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
