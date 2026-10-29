package student

import (
	"context"
	"errors"
	"io"
	"strings"
	"testing"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// stubKYCStore proves validation rejects bad input before any object write.
type stubKYCStore struct {
	puts int
}

func (s *stubKYCStore) Put(context.Context, string, io.Reader, string) error { s.puts++; return nil }
func (s *stubKYCStore) Delete(context.Context, string) error                 { return nil }
func (s *stubKYCStore) PresignGet(context.Context, string, time.Duration) (string, error) {
	return "https://example.test/doc", nil
}
func (s *stubKYCStore) IsMock() bool { return false }

func TestUploadKYCRejectsInvalidInputBeforeStorage(t *testing.T) {
	cases := []struct {
		name        string
		docType     string
		filename    string
		contentType string
		body        string
		wantStatus  int
	}{
		{"unknown document type", "nope", "id.pdf", "application/pdf", "x", 400},
		{"still-removed type pan", "pan", "id.pdf", "application/pdf", "x", 400},
		{"still-removed type voter_id", "voter_id", "id.pdf", "application/pdf", "x", 400},
		{"removed type driving_license", "driving_license", "id.pdf", "application/pdf", "x", 400},
		{"removed type other", "other", "id.pdf", "application/pdf", "x", 400},
		{"unsupported extension", "aadhaar", "id.gif", "image/gif", "x", 400},
		{"svg rejected", "aadhaar", "id.svg", "image/svg+xml", "x", 400},
		{"mime/extension mismatch", "aadhaar", "id.pdf", "image/png", "x", 400},
		{"empty document", "aadhaar", "id.pdf", "application/pdf", "", 400},
		{"oversized document", "aadhaar", "id.pdf", "application/pdf", strings.Repeat("a", MaxKYCDocumentSize+1), 400},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &stubKYCStore{}
			svc := NewService(NewRepository(), store)
			_, err := svc.UploadKYC(context.Background(), nil, "user-1", tc.docType, tc.filename, tc.contentType, strings.NewReader(tc.body))
			if err == nil {
				t.Fatal("expected an error")
			}
			var apiErr *phttp.APIError
			if !errors.As(err, &apiErr) || apiErr.Status != tc.wantStatus {
				t.Fatalf("err = %v, want APIError status %d", err, tc.wantStatus)
			}
			if store.puts != 0 {
				t.Fatalf("storage Put called %d time(s) on invalid input", store.puts)
			}
		})
	}
}

// TestAllowedKYCDocumentTypes pins the platform vocabulary after the 2026-11-03
// expansion (migration 093): the Aadhaar card, passport and the 10th/12th
// marksheets are accepted; every prior government-ID type outside that set
// stays rejected. The validation path is exercised end-to-end through
// allowedKYCDocumentTypes by TestUploadKYCRejectsInvalidInputBeforeStorage (for
// rejected types); accepted types continue past validation to storage + the
// repository write, so only the vocabulary itself is asserted here.
func TestAllowedKYCDocumentTypes(t *testing.T) {
	allowed := []string{"aadhaar", "passport", "tenth_marksheet", "twelfth_marksheet"}
	for _, docType := range allowed {
		if !allowedKYCDocumentTypes[docType] {
			t.Errorf("allowedKYCDocumentTypes[%q] = false, want true", docType)
		}
	}
	rejected := []string{"pan", "voter_id", "driving_license", "other", "", "nope", "marksheet"}
	for _, docType := range rejected {
		if allowedKYCDocumentTypes[docType] {
			t.Errorf("allowedKYCDocumentTypes[%q] = true, want false", docType)
		}
	}
}

func TestUploadKYCRejectsStoreWhenUnconfigured(t *testing.T) {
	svc := NewService(NewRepository(), nil)
	_, err := svc.UploadKYC(context.Background(), nil, "user-1", "aadhaar", "id.pdf", "application/pdf", strings.NewReader("x"))
	var apiErr *phttp.APIError
	if !errors.As(err, &apiErr) || apiErr.Status != 400 {
		t.Fatalf("err = %v, want APIError 400", err)
	}
}
