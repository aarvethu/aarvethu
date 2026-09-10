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

// WriteError maps a domain error to an HTTP error response.
// If err is an *APIError, uses its Status and Message.
// Otherwise logs the underlying error and returns 500.
func WriteError(w http.ResponseWriter, err error) {
	var apiErr *APIError
	if errors.As(err, &apiErr) {
		Error(w, apiErr.Status, apiErr.Message)
		return
	}
	slog.Error("internal error", "error", err.Error())
	Error(w, http.StatusInternalServerError, "internal server error")
}
