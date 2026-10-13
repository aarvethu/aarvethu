// legal_test.go locks the public legal-document read surface.
//
// GetTermsDoc takes its ?type= value straight into a SQL parameter, so
// legalDocTypes is the allowlist that stops an arbitrary enum read. It widened
// from two entries to five in 081_legal_document_types.sql, and a label that
// reaches the database but is missing here is a 400 — the exact failure the
// startup schema guard now reports (requiredEnumValues "legal_doc_type").
package system

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// TestLegalDocTypesCoverEveryPublishedDocument pins the allowlist to the five
// document types the platform publishes. Adding a doc type to 081 without adding
// it here makes the new page return 400; removing one here silently orphans a
// route and its sitemap entry.
func TestLegalDocTypesCoverEveryPublishedDocument(t *testing.T) {
	want := []string{"terms", "refund_policy", "privacy", "fee_schedule", "service_levels"}
	if len(legalDocTypes) != len(want) {
		t.Fatalf("legalDocTypes has %d entries, want %d", len(legalDocTypes), len(want))
	}
	for _, docType := range want {
		if !legalDocTypes[docType] {
			t.Errorf("legalDocTypes is missing %q — its route would return 400", docType)
		}
	}
}

// TestGetTermsDocRejectsUnknownType proves the allowlist is enforced before any
// database work happens. A nil Repository is safe here precisely because the
// rejection returns first: if the check were ever moved below the repo call,
// this test would panic instead of silently passing.
func TestGetTermsDocRejectsUnknownType(t *testing.T) {
	h := NewHandler(nil)

	for _, query := range []string{
		"?type=internal_notes",      // a real-looking value that is not a published type
		"?type=admin_notes",         // tempting injection target, still not a type
		"?type=terms%27%20OR%201=1", // quoted SQL metacharacters
	} {
		rec := httptest.NewRecorder()
		h.GetTermsDoc(rec, httptest.NewRequest(http.MethodGet, "/legal/terms"+query, nil))

		if rec.Code != http.StatusBadRequest {
			t.Errorf("GET /legal/terms%s = %d, want %d", query, rec.Code, http.StatusBadRequest)
		}
	}
}

// TestGetTermsDocNormalisesAndDefaults proves the parameter is trimmed, lowercased
// and defaulted before the allowlist check, so a padded or mixed-case value still
// resolves to its document instead of 400ing on whitespace. "Past the allowlist"
// is observable as a 500 on the absent transaction, since NewHandler(nil) has no
// database to reach.
func TestGetTermsDocNormalisesAndDefaults(t *testing.T) {
	h := NewHandler(nil)

	for _, path := range []string{
		"/legal/terms",
		"/legal/terms?type=",
		"/legal/terms?type=%20%20",
		"/legal/terms?type=TERMS",
		"/legal/terms?type=terms%20",
		"/legal/terms?type=PRIVACY",
	} {
		rec := httptest.NewRecorder()
		h.GetTermsDoc(rec, httptest.NewRequest(http.MethodGet, path, nil))

		if rec.Code != http.StatusInternalServerError {
			t.Errorf("GET %s = %d, want %d (doc type accepted, then no transaction)",
				path, rec.Code, http.StatusInternalServerError)
		}
	}
}
