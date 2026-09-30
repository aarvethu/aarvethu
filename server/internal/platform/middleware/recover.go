package middleware

import (
	"log/slog"
	"net/http"
	"runtime/debug"

	"github.com/aarvethu/server/internal/platform/incident"
)

// Recover catches panics from downstream handlers, records a CRITICAL incident
// (asynchronously, on the recorder's own connection — the request transaction is
// unusable), logs a stack trace, and returns a generic 500 JSON response so the
// connection is never left hanging. The error shape matches the shared
// phttp.Error convention ({"error": "..."}) and never leaks the panic value.
//
// Recover is the outermost middleware (outside Logger), so a panicking request
// never reaches Logger's logging code: panic capture must live here, and must
// guarantee exactly one incident entry (Logger only handles non-panic 5xx).
func Recover(rec *incident.Recorder) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if panicVal := recover(); panicVal != nil {
					stack := string(debug.Stack())
					correlationID := r.Header.Get("X-Request-ID")

					code := ""
					if rec != nil && rec.Enabled() {
						fp := rec.FingerprintFor(incident.SourceServer, "panic", "", r.URL.Path, http.StatusInternalServerError)
						code = rec.CodeFor(fp)
						if code != "" {
							w.Header().Set("X-Incident-Id", code)
						}
						rec.Enqueue(incident.Entry{
							CorrelationID: correlationID,
							Fingerprint:   fp,
							IncidentCode:  code,
							Severity:      incident.SeverityCritical,
							Source:        incident.SourceServer,
							HTTPMethod:    r.Method,
							HTTPPath:      r.URL.Path,
							HTTPStatus:    http.StatusInternalServerError,
							UserID:        GetUserID(r.Context()),
							UserRole:      GetRole(r.Context()),
							CollegeID:     GetCollegeID(r.Context()),
							UserAgent:     r.UserAgent(),
							ErrorType:     "panic",
							ErrorMessage:  "",
							StackTrace:    stack,
							Context:       map[string]any{"panic": true},
						})
					}

					slog.Error("panic recovered",
						"method", r.Method,
						"path", r.URL.Path,
						"request_id", correlationID,
						"incident_code", code,
						"panic", panicVal,
						"stack", stack,
					)
					w.Header().Set("Content-Type", "application/json")
					w.WriteHeader(http.StatusInternalServerError)
					_, _ = w.Write([]byte(`{"error":"internal server error"}`))
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}
