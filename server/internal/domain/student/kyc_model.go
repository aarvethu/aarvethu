// Package student — KYC document model.
// One row per upload; `is_current` marks the active document. Re-upload inserts
// a new current row and soft-sets every previous row to non-current (preserved
// for audit; nothing is deleted). See migration 091.
package student

// allowedKYCDocumentTypes is the platform-owned vocabulary of KYC document
// types. A student picks one; the server rejects anything else. Mirrors the
// CHECK constraint on student.student_kyc_documents.document_type.
//
// Expanded (user-directed 2026-11-03, migration 093) to add the passport and
// the 10th/12th marksheets alongside the Aadhaar card. Historical rows with a
// previously-allowed type still outside this set (pan/voter_id/driving_license/
// other) are preserved for audit but can no longer be uploaded.
var allowedKYCDocumentTypes = map[string]bool{
	"aadhaar":           true,
	"passport":          true,
	"tenth_marksheet":   true,
	"twelfth_marksheet": true,
}

// allowedKYCExt maps an allowed document extension to its canonical content
// type. PDF plus the three web image formats; no SVG.
var allowedKYCExt = map[string]string{
	".pdf":  "application/pdf",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
}

// KYCDocument is one uploaded KYC document as returned to the client. ObjectKey
// is never serialised — the client receives only a short-lived presigned URL.
type KYCDocument struct {
	ID           string `json:"id"`
	DocumentType string `json:"document_type"`
	FileName     string `json:"file_name"`
	ContentType  string `json:"content_type"`
	FileSize     int64  `json:"file_size"`
	IsCurrent    bool   `json:"is_current"`
	IsVerified   bool   `json:"is_verified"`
	CreatedAt    string `json:"created_at"`
	// URL is a 15-minute presigned GET URL for viewing/downloading the document.
	// Empty when object storage is unavailable, never a raw object key.
	URL string `json:"url,omitempty"`

	// objectKey is the R2 key; it stays server-side and is never serialised.
	objectKey string
}

// KYCStatus is the GET /student/kyc payload: the full document history
// (current first) plus a convenience `has_current` flag the client uses to
// decide whether to prompt at offer acceptance.
type KYCStatus struct {
	Documents  []KYCDocument `json:"documents"`
	HasCurrent bool          `json:"has_current"`
}
