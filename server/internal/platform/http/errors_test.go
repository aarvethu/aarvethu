package http

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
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
// The envelope-parity amendment (constitution §9.3) adds `code` and `message`
// additively: clients that read only `error` are unaffected, and new clients
// get the same discriminator on every non-2xx.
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
	if got, want := body["code"], "NOT_FOUND"; got != want {
		t.Errorf("code = %v, want %v", got, want)
	}
	if got, want := body["message"], "not_registered"; got != want {
		t.Errorf("message = %v, want %v", got, want)
	}
	if body["error"] != "not_registered" {
		t.Errorf("error = %v, want not_registered", body["error"])
	}
}

// TestWriteErrorFieldShape locks the field-tagged validation contract: a
// NewBadRequestField error emits {"error":…, "fields":{field:message}} so the
// admin forms can highlight the exact rejected input.
func TestWriteErrorFieldShape(t *testing.T) {
	rec := httptest.NewRecorder()
	WriteError(rec, NewBadRequestField("website_url", "website URL is required"))

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusBadRequest)
	}
	var body struct {
		Error  string            `json:"error"`
		Fields map[string]string `json:"fields"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if body.Fields["website_url"] != "website URL is required" {
		t.Errorf("fields.website_url = %q, want the field message", body.Fields["website_url"])
	}
	if body.Error != "website URL is required" {
		t.Errorf("error = %q, want the field message", body.Error)
	}
}

type decodeTarget struct {
	Title string `json:"title"`
}

// TestDecodeErrorMessage locks the named decode failures so a rejected body
// names the cause (empty, malformed, unknown field, wrong type) instead of the
// former opaque "invalid request body".
func TestDecodeErrorMessage(t *testing.T) {
	cases := []struct {
		name, body, want string
	}{
		{"empty", "", "empty request body"},
		{"malformed", "{", "invalid JSON body"},
		{"unknown field", `{"title":"a","extra":1}`, "unknown field"},
		{"wrong type", `{"title":123}`, "invalid value for field title"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(c.body))
			err := Decode(r, &decodeTarget{})
			if err == nil {
				t.Fatal("expected a decode error")
			}
			got := DecodeErrorMessage(err)
			if !strings.Contains(got, c.want) {
				t.Fatalf("DecodeErrorMessage = %q, want substring %q", got, c.want)
			}
		})
	}
}
