// Package http provides shared HTTP helpers for all domain handlers.
package http

import (
	"encoding/json"
	"net/http"

	"github.com/google/uuid"
)

// ValidUUID reports whether s is a well-formed UUID. Handlers use it to
// reject malformed {id} path params with a 400 instead of a SQL cast error.
func ValidUUID(s string) bool {
	_, err := uuid.Parse(s)
	return err == nil
}

// JSON encodes v as JSON and writes it to the response with the given status code.
func JSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// NoContent writes a 204 response with no body.
func NoContent(w http.ResponseWriter) {
	w.WriteHeader(http.StatusNoContent)
}

// PublicCache marks an identity-free public read as cacheable by browsers and
// shared caches. s-maxage/stale-while-revalidate let an edge (Vercel) absorb
// bursts, so the landing/search hot path stops translating traffic into
// upstream rate-limit budget. Only apply to handlers that read no cookie or
// session context.
func PublicCache(w http.ResponseWriter) {
	w.Header().Set("Cache-Control", "public, max-age=30, s-maxage=60, stale-while-revalidate=300")
}

// Error writes a standard error response: {"error": "message"}.
func Error(w http.ResponseWriter, status int, message string) {
	JSON(w, status, map[string]string{"error": message})
}

// ValidationError writes a validation error with field details: {"error": "message", "fields": {...}}.
func ValidationError(w http.ResponseWriter, message string, fields map[string]string) {
	JSON(w, http.StatusBadRequest, map[string]interface{}{
		"error":  message,
		"fields": fields,
	})
}

// Decode reads a JSON body into dst. Returns an error if the body is invalid JSON
// or exceeds the limit set by the body_limit middleware.
func Decode(r *http.Request, dst interface{}) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}
