package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// TestStatusWriterCapturesErrorReason verifies that the logger wrapper buffers
// an API error body so the request log line can surface why a 401/4xx happened.
func TestStatusWriterCapturesErrorReason(t *testing.T) {
	rec := httptest.NewRecorder()
	sw := &statusWriter{ResponseWriter: rec, status: http.StatusOK}

	sw.WriteHeader(http.StatusUnauthorized)
	if _, err := sw.Write([]byte(`{"error":"invalid email or password"}`)); err != nil {
		t.Fatalf("write failed: %v", err)
	}

	if got := errorReason(&sw.body); got != "invalid email or password" {
		t.Fatalf("errorReason = %q, want %q", got, "invalid email or password")
	}
}

// TestStatusWriterIgnoresSuccessAndNonJSONBody verifies no reason is reported
// for 2xx responses or bodies that are not JSON error objects.
func TestStatusWriterIgnoresSuccessAndNonJSONBody(t *testing.T) {
	rec := httptest.NewRecorder()
	sw := &statusWriter{ResponseWriter: rec, status: http.StatusOK}
	if _, err := sw.Write([]byte(`{"error":"should not be captured"}`)); err != nil {
		t.Fatalf("write failed: %v", err)
	}
	if got := errorReason(&sw.body); got != "" {
		t.Fatalf("errorReason for 200 = %q, want empty", got)
	}

	rec = httptest.NewRecorder()
	sw = &statusWriter{ResponseWriter: rec, status: http.StatusOK}
	sw.WriteHeader(http.StatusNotFound)
	if _, err := sw.Write([]byte("not json")); err != nil {
		t.Fatalf("write failed: %v", err)
	}
	if got := errorReason(&sw.body); got != "" {
		t.Fatalf("errorReason for non-JSON = %q, want empty", got)
	}
}
