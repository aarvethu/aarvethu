// Package http provides shared HTTP helpers for all domain handlers.
package http

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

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

// Code is the stable machine-readable error code carried by every non-2xx
// response written through Error/Fail. Clients branch on it, so a Code value is
// a published contract: shared/contracts/gateway-contracts.ts is generated from
// this declaration by server/cmd/contractgen, and `make contracts-check` fails
// when a code outruns the committed union. Renaming a code is a breaking
// client change, never a refactor.
type Code string

const (
	CodeBadRequest           Code = "BAD_REQUEST"
	CodeUnauthorized         Code = "UNAUTHORIZED"
	CodeForbidden            Code = "FORBIDDEN"
	CodeNotFound             Code = "NOT_FOUND"
	CodeMethodNotAllowed     Code = "METHOD_NOT_ALLOWED"
	CodeConflict             Code = "CONFLICT"
	CodeGone                 Code = "GONE"
	CodePreconditionRequired Code = "PRECONDITION_REQUIRED"
	CodePayloadTooLarge      Code = "PAYLOAD_TOO_LARGE"
	CodeTooManyRequests      Code = "TOO_MANY_REQUESTS"
	CodeInternal             Code = "INTERNAL"
	CodeBadGateway           Code = "BAD_GATEWAY"
	CodeServiceUnavailable   Code = "SERVICE_UNAVAILABLE"
)

// statusCodes maps an HTTP status to the Code every client sees for it. The
// contract generator reads this map, so it stays a plain literal — no
// function-call indirection that go/ast cannot resolve.
var statusCodes = map[int]Code{
	http.StatusBadRequest:            CodeBadRequest,
	http.StatusUnauthorized:          CodeUnauthorized,
	http.StatusForbidden:             CodeForbidden,
	http.StatusNotFound:              CodeNotFound,
	http.StatusMethodNotAllowed:      CodeMethodNotAllowed,
	http.StatusConflict:              CodeConflict,
	http.StatusGone:                  CodeGone,
	http.StatusPreconditionRequired:  CodePreconditionRequired,
	http.StatusRequestEntityTooLarge: CodePayloadTooLarge,
	http.StatusTooManyRequests:       CodeTooManyRequests,
	http.StatusInternalServerError:   CodeInternal,
	http.StatusBadGateway:            CodeBadGateway,
	http.StatusServiceUnavailable:    CodeServiceUnavailable,
}

// CodeForStatus returns the stable Code for an HTTP status, defaulting to
// INTERNAL for unlisted 5xx and BAD_REQUEST for unlisted 4xx.
func CodeForStatus(status int) Code {
	if code, ok := statusCodes[status]; ok {
		return code
	}
	if status >= 500 {
		return CodeInternal
	}
	return CodeBadRequest
}

// ErrorEnvelope is the body of every non-2xx response written through this
// package. `error` predates the envelope and stays for existing clients; `code`
// and `message` are the contract-parity fields the generated TypeScript types
// consume (shared/contracts/gateway-contracts.ts).
type ErrorEnvelope struct {
	Error   string `json:"error"`
	Code    Code   `json:"code"`
	Message string `json:"message"`
}

// Fail writes the standard error envelope with an explicit Code. Handlers call
// it when a specific code matters; Error is its status-derived default.
func Fail(w http.ResponseWriter, status int, code Code, message string) {
	JSON(w, status, ErrorEnvelope{Error: message, Code: code, Message: message})
}

// Error writes a standard error response: {"error": "message"}.
func Error(w http.ResponseWriter, status int, message string) {
	Fail(w, status, CodeForStatus(status), message)
}

// ValidationError writes a validation error with field details: {"error": "message", "fields": {...}}.
func ValidationError(w http.ResponseWriter, message string, fields map[string]string) {
	JSON(w, http.StatusBadRequest, map[string]interface{}{
		"error":   message,
		"code":    CodeBadRequest,
		"message": message,
		"fields":  fields,
	})
}

// Decode reads a JSON body into dst. Returns an error if the body is invalid JSON
// or exceeds the limit set by the body_limit middleware.
func Decode(r *http.Request, dst interface{}) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}

// DecodeErrorMessage classifies a Decode error into named, non-PII copy so a
// client sees why a body was rejected (empty, malformed, or an unknown field)
// instead of the opaque "invalid request body". An unknown-field name is schema
// information the caller already knows and carries no user data.
func DecodeErrorMessage(err error) string {
	if err == nil {
		return ""
	}
	if errors.Is(err, io.EOF) {
		return "empty request body"
	}
	// A truncated body (`{`) surfaces as unexpected EOF, not a SyntaxError.
	if errors.Is(err, io.ErrUnexpectedEOF) || strings.Contains(err.Error(), "unexpected end of JSON input") {
		return "invalid JSON body"
	}
	if strings.Contains(err.Error(), "unknown field") {
		return "unknown field in request body"
	}
	var unmarshalErr *json.UnmarshalTypeError
	if errors.As(err, &unmarshalErr) {
		if strings.Contains(unmarshalErr.Value, "unknown field") {
			return "unknown field in request body"
		}
		if unmarshalErr.Field != "" {
			return "invalid value for field " + unmarshalErr.Field
		}
		return "invalid value in request body"
	}
	var syntaxErr *json.SyntaxError
	if errors.As(err, &syntaxErr) {
		return "invalid JSON body"
	}
	return "invalid request body"
}
