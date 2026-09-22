package middleware

import (
	"context"
	"net/http"

	"github.com/google/uuid"
)

// reqIDKey is the unexported context key for the request ID.
type reqIDKey struct{}

// RequestID ensures every request carries a unique X-Request-ID. It reuses an
// inbound header when present (e.g. from a proxy) and otherwise generates a
// UUID. The ID is echoed on the response and stored in the context so the
// logger and downstream handlers can correlate logs.
func RequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if id == "" {
			id = uuid.NewString()
		}
		// Logger runs downstream and reads the request header after the handler
		// returns, so propagate generated IDs there as well as context/response.
		r.Header.Set("X-Request-ID", id)
		w.Header().Set("X-Request-ID", id)
		ctx := context.WithValue(r.Context(), reqIDKey{}, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

// GetRequestID returns the request ID set by RequestID, or "" if absent.
func GetRequestID(ctx context.Context) string {
	if v, ok := ctx.Value(reqIDKey{}).(string); ok {
		return v
	}
	return ""
}
