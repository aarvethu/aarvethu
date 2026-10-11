package http

import (
	"errors"
	"log/slog"
	"net/http"
)

// APIError is a domain-level error that carries an HTTP status code.
// Domain services return *APIError; the handler maps it to the HTTP response.
type APIError struct {
	Status  int
	Message string
}

func (e *APIError) Error() string { return e.Message }

// NewBadRequest returns a 400 error.
func NewBadRequest(msg string) *APIError { return &APIError{Status: 400, Message: msg} }

// NewUnauthorized returns a 401 error.
func NewUnauthorized(msg string) *APIError { return &APIError{Status: 401, Message: msg} }

// NewForbidden returns a 403 error.
func NewForbidden(msg string) *APIError { return &APIError{Status: 403, Message: msg} }

// NewNotFound returns a 404 error.
func NewNotFound(msg string) *APIError { return &APIError{Status: 404, Message: msg} }

// NewConflict returns a 409 error.
func NewConflict(msg string) *APIError { return &APIError{Status: 409, Message: msg} }

// NewPreconditionRequired returns a 428 error. Used by the student mobile
// verification gate: the session is valid but the account must verify its
// mobile before the resource may be used (the client redirects to
// /verify-mobile on this status).
func NewPreconditionRequired(msg string) *APIError {
	return &APIError{Status: http.StatusPreconditionRequired, Message: msg}
}

// WriteError maps a domain error to an HTTP error response.
// If err is an *APIError, uses its Status and Message (unless the status is a
// 5xx, where the message is server-side detail and must never reach the
// client). Otherwise logs the underlying error and returns 500.
//
// WriteError has no *http.Request, so correlation uses the X-Request-ID header
// RequestID already set on the response — every 5xx log line carries the same
// request_id the response echoes, so a stack trace in Render joins to the
// incident row without a signature churn across every domain handler.
func WriteError(w http.ResponseWriter, err error) {
	reqID := w.Header().Get("X-Request-ID")
	var apiErr *APIError
	if errors.As(err, &apiErr) {
		if apiErr.Status >= http.StatusInternalServerError {
			slog.Error("internal error",
				"error", apiErr.Message, "status", apiErr.Status, "request_id", reqID)
			Error(w, apiErr.Status, "internal server error")
			return
		}
		Error(w, apiErr.Status, apiErr.Message)
		return
	}
	slog.Error("internal error", "error", err.Error(), "request_id", reqID)
	Error(w, http.StatusInternalServerError, "internal server error")
}
