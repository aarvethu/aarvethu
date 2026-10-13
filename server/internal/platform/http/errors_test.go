package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

// TestWriteErrorRoleMismatch locks the post-credential cross-role contract
// (user-directed 2026-10-13): a 403 that carries the machine-readable
// ROLE_MISMATCH code and the actual role, so the login page can name it and
// route the user to the correct portal.
func TestWriteErrorRoleMismatch(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteError(rec, NewRoleMismatch("guide"))

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusForbidden)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if body["code"] != "ROLE_MISMATCH" {
		t.Errorf("code = %v, want ROLE_MISMATCH", body["code"])
	}
	if body["actualRole"] != "guide" {
		t.Errorf("actualRole = %v, want guide", body["actualRole"])
	}
	if body["error"] == "" || body["error"] == nil {
		t.Error("error message is empty")
	}
}

// TestWriteErrorPlainShape verifies the default error body is unchanged for an
// APIError without a code/meta, so existing clients keep the {"error": "..."}.
func TestWriteErrorPlainShape(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteError(rec, NewNotFound("not_registered"))

	if rec.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusNotFound)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if _, ok := body["code"]; ok {
		t.Errorf("unexpected code in body: %v", body["code"])
	}
	if body["error"] != "not_registered" {
		t.Errorf("error = %v, want not_registered", body["error"])
	}
}