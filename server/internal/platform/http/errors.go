package http

import (
	"errors"
	"log/slog"
	"net/http"
)

// APIError is a domain-level error that carries an HTTP status code.
// Domain services return *APIError; the handler maps it to the HTTP response.
//
// Code is an optional machine-readable discriminator the client branches on
// (e.g. ROLE_MISMATCH) and Meta carries optional structured detail the client
// needs alongside it (e.g. actualRole). Both are only ever populated with
// server-controlled values for non-5xx responses.
type APIError struct {
	Status  int
	Message string
	Code    string
	Meta    map[string]any
	Fields  map[string]string
}

func (e *APIError) Error() string { return e.Message }

// NewBadRequest returns a 400 error.
func NewBadRequest(msg string) *APIError { return &APIError{Status: 400, Message: msg} }

// NewBadRequestField returns a 400 error tagged with the offending field name
// and message, so a form can highlight the exact input the server rejected.
func NewBadRequestField(field, msg string) *APIError {
	return &APIError{Status: 400, Message: msg, Fields: map[string]string{field: msg}}
}

// NewUnauthorized returns a 401 error.
func NewUnauthorized(msg string) *APIError { return &APIError{Status: 401, Message: msg} }

// NewForbidden returns a 403 error.
func NewForbidden(msg string) *APIError { return &APIError{Status: 403, Message: msg} }

// NewNotFound returns a 404 error.
func NewNotFound(msg string) *APIError { return &APIError{Status: 404, Message: msg} }

// NewRoleMismatch returns the post-credential cross-role error: the caller has
// already proven ownership of the mailbox (OTP consumed or Google ID token
// verified) but the account belongs to a different role/surface. It is a 403
// with code ROLE_MISMATCH and the actual role, so the login page can name it
// and route the user to the correct portal. Never returned pre-credential —
// /auth/email/check stays a boolean so anonymous probing learns nothing.
func NewRoleMismatch(actualRole string) *APIError {
	return &APIError{
		Status:  http.StatusForbidden,
		Message: "this email is registered under a different role",
		Code:    "ROLE_MISMATCH",
		Meta:    map[string]any{"actualRole": actualRole},
	}
}

// NewInstitutionalEmailRequired returns the 403 a college/partner identity must
// present when its email is hosted on a free-mail provider (user-directed
// 2026-10-16). It carries the machine-readable code the client maps to the
// full policy copy. Post-credential only for the login mint (the mailbox is
// already proven there); pre-send for registration/email-change paths.
func NewInstitutionalEmailRequired(msg string) *APIError {
	return &APIError{
		Status:  http.StatusForbidden,
		Message: msg,
		Code:    "INSTITUTIONAL_EMAIL_REQUIRED",
	}
}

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
		if apiErr.Code == "" && len(apiErr.Meta) == 0 && len(apiErr.Fields) == 0 {
			Error(w, apiErr.Status, apiErr.Message)
			return
		}
		body := map[string]any{"error": apiErr.Message}
		if apiErr.Code != "" {
			body["code"] = apiErr.Code
		} else {
			// Envelope parity (§8.3): a coded response without an explicit Code
			// still carries the status-derived default so every client sees the
			// same discriminator.
			body["code"] = CodeForStatus(apiErr.Status)
		}
		body["message"] = apiErr.Message
		if len(apiErr.Fields) > 0 {
			body["fields"] = apiErr.Fields
		}
		for k, v := range apiErr.Meta {
			body[k] = v
		}
		JSON(w, apiErr.Status, body)
		return
	}
	slog.Error("internal error", "error", err.Error(), "request_id", reqID)
	Error(w, http.StatusInternalServerError, "internal server error")
}

// Domain error codes shared with the portal screens. Each value is a stable
// discriminator carried in the {error, code, message} envelope.
const (
	CodeMappingLimit    Code = "MAPPING_LIMIT_REACHED"
	CodeDuplicateActive Code = "DUPLICATE_ACTIVE"
	CodeCourseMismatch  Code = "COURSE_MISMATCH"
	CodeCooldownActive  Code = "COOLDOWN_ACTIVE"
	CodeDeclarationReq  Code = "DECLARATION_REQUIRED"
	CodeUnlistedReq     Code = "UNLISTED_REQUIRED"
	CodeMappingInvalid  Code = "MAPPING_INVALID"
	CodeWeightsSum      Code = "WEIGHTS_SUM"
	CodeRefundExpired   Code = "REFUND_EXPIRED"
	CodeProofTooLarge   Code = "PROOF_TOO_LARGE"
	CodeProofBadType    Code = "PROOF_BAD_TYPE"
	CodeNoteRequired    Code = "NOTE_REQUIRED"
	CodeInvalidTrans    Code = "INVALID_TRANSITION"
	CodeAlreadyDone     Code = "ALREADY_DONE"
	CodeConsentReq      Code = "CONSENT_REQUIRED"
)

// Coded returns an *APIError carrying a stable code in the response envelope.
func Coded(status int, code Code, msg string) *APIError {
	return &APIError{Status: status, Code: string(code), Message: msg}
}
