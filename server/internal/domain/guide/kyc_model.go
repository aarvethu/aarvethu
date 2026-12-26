// guide KYC + three-way review models (migration 098, V4.0 §02/§07).
package guide

// GuideAgreementVersion is the fallback required version. Since migration 101/102
// the guide agreement is a published legal document
// (legal_doc_type = 'guide_partner_agreement'), so the current version and text
// come from system.terms_documents. The constant is used only when no version
// has been published yet (a database that has not applied 102), so the portal
// never renders an empty agreement.
const GuideAgreementVersion = "guide-agreement-2026-12-v1"

// GuideAgreement is the agreement currently required of a guide: the published
// document's version, its text, and the row id the acceptance is recorded
// against.
type GuideAgreement struct {
	Version        string
	Text           string
	LegalVersionID string
}

// GuideAgreementSummary is the plain-language agreement the guide accepts
// before verification. The client renders it verbatim; it is never invented
// per screen.
const GuideAgreementSummary = `As an AARVETHU Student Guide you agree to:
1. Provide honest, accurate college and admission guidance to students.
2. Keep student data confidential and use it only for the guidance they asked for.
3. Never charge a student for guidance through AARVETHU; guidance is free to students.
4. Never offer or accept payments for admissions, seats or ranks.
5. Disclose any college or consultancy relationship you have.
6. Accept that AARVETHU may suspend this account for a breach, and that
   AARVETHU never pays guide commissions (V4.0 §13).`

// guideVerificationStatuses is the platform-owned lifecycle vocabulary.
var guideVerificationStatuses = map[string]bool{
	"pending_kyc": true,
	"in_review":   true,
	"approved":    true,
	"rejected":    true,
	"suspended":   true,
}

// guideVerdicts is the verdict vocabulary of the three-way review loop.
var guideVerdicts = map[string]bool{"approve": true, "reject": true, "flag": true}

// guideReviewerRoles is the reviewer vocabulary: AARVETHU staff, a partner
// college that worked with the guide, and a student who was guided.
var guideReviewerRoles = map[string]bool{"aarvethu": true, "college": true, "student": true}

// allowedGuideKYCTypes mirrors the CHECK on crm.guide_kyc_documents (widened by
// migration 100 with the owner selfie and the GPS-tagged office photo).
var allowedGuideKYCTypes = map[string]bool{
	"aadhaar":            true,
	"pan":                true,
	"passport":           true,
	"voter_id":           true,
	"driving_license":    true,
	"degree_certificate": true,
	"experience_proof":   true,
	"owner_selfie":       true,
	"office_photo":       true,
	"other":              true,
}

// requiredGuideKYCTypes is the minimum an AARVETHU reviewer expects before a
// guide can be approved: one government identity and one qualification.
var requiredGuideKYCTypes = []string{"aadhaar", "degree_certificate"}

// allowedGuideKYCExt maps an allowed extension to its canonical content type.
var allowedGuideKYCExt = map[string]string{
	".pdf":  "application/pdf",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
}

// GuideKYCDocument is one uploaded guide document.
type GuideKYCDocument struct {
	ID           string `json:"id"`
	DocumentType string `json:"document_type"`
	FileName     string `json:"file_name"`
	ContentType  string `json:"content_type"`
	FileSize     int64  `json:"file_size"`
	IsCurrent    bool   `json:"is_current"`
	IsVerified       bool   `json:"is_verified"`
	Quarantine       bool   `json:"quarantine"`
	QuarantineReason string `json:"quarantine_reason,omitempty"`
	ReviewNotes      string `json:"review_notes"`
	CreatedAt        string `json:"created_at"`
	URL              string `json:"url,omitempty"`

	objectKey string
}

// ObjectKey exposes the private storage key to same-package callers.
func (d *GuideKYCDocument) ObjectKey() string { return d.objectKey }

// GuideKYCStatus is the guide's document history.
type GuideKYCStatus struct {
	Documents  []GuideKYCDocument `json:"documents"`
	HasCurrent bool               `json:"has_current"`
}

// GuideVerdict is one append-only review verdict.
type GuideVerdict struct {
	ID             string `json:"id"`
	ReviewerRole   string `json:"reviewer_role"`
	ReviewerUserID string `json:"reviewer_user_id"`
	ReviewerName   string `json:"reviewer_name,omitempty"`
	CollegeID      string `json:"college_id,omitempty"`
	Verdict        string `json:"verdict"`
	Notes          string `json:"notes"`
	CreatedAt      string `json:"created_at"`
}

// GuideVerdictSummary is the latest verdict per reviewer role plus the
// consolidated outcome. Consolidation rule: any latest "reject" → rejected;
// otherwise any latest "flag" → flagged; otherwise an AARVETHU "approve"
// → approved; otherwise pending.
type GuideVerdictSummary struct {
	Aarvethu     string `json:"aarvethu"`
	College      string `json:"college"`
	Student      string `json:"student"`
	Consolidated string `json:"consolidated"`
}

// GuideOnboarding is the guide portal's verification screen.
type GuideOnboarding struct {
	VerificationStatus string              `json:"verification_status"`
	StatusChangedAt    string              `json:"verification_status_at"`
	VerificationReason string              `json:"verification_reason"`
	CorrectionNote     string              `json:"correction_note,omitempty"`
	Verified           bool                `json:"verified"`
	AgreementVersion   string              `json:"agreement_version"`
	AgreementRequired  string              `json:"agreement_required"`
	AgreementAccepted  bool                `json:"agreement_accepted"`
	AgreementCurrent   bool                `json:"agreement_current"`
	AgreementText      string              `json:"agreement_text"`
	RequiredDocuments  []string            `json:"required_documents"`
	Documents          []GuideKYCDocument  `json:"documents"`
	HasCurrentKYC      bool                `json:"has_current_kyc"`
	CanSubmitForReview bool                `json:"can_submit_for_review"`
	Verdicts           []GuideVerdict      `json:"verdicts"`
	Summary            GuideVerdictSummary `json:"summary"`

	// Owner selfie / liveness and GPS office capture (migration 100, V4 §08).
	SelfieUploaded        bool    `json:"selfie_uploaded"`
	OfficeLatitude        float64 `json:"office_latitude,omitempty"`
	OfficeLongitude       float64 `json:"office_longitude,omitempty"`
	OfficeAccuracyM       float64 `json:"office_accuracy_m,omitempty"`
	OfficeCapturedAt      string  `json:"office_captured_at,omitempty"`
	OfficePhotoFileName   string  `json:"office_photo_file_name,omitempty"`
	HasOfficeLocation     bool    `json:"has_office_location"`
	HomeBased             bool    `json:"home_based"`
	ManualReviewRequested bool    `json:"manual_review_requested"`
}

// GuideLocationInput is POST /guide/kyc/location.
type GuideLocationInput struct {
	Latitude        float64 `json:"latitude"`
	Longitude       float64 `json:"longitude"`
	AccuracyM       float64 `json:"accuracy_m"`
	CapturedAt      string  `json:"captured_at"`
	HomeBased       bool    `json:"home_based"`
	ManualReviewWhy string  `json:"manual_review_reason"`
}

// GuideAgreementInput is POST /guide/agreement.
type GuideAgreementInput struct {
	Version string `json:"version"`
}

// GuideVerdictInput is a three-way review submission.
type GuideVerdictInput struct {
	GuideID string `json:"guide_id"`
	Verdict string `json:"verdict"`
	Notes   string `json:"notes"`
}

// GuideDecisionInput is the AARVETHU reviewer's decision.
type GuideDecisionInput struct {
	Decision string `json:"decision"` // approve | reject | in_review | suspend | restore
	Reason   string `json:"reason"`
}

// GuideVerificationRow is one row of the admin verification queue.
type GuideVerificationRow struct {
	GuideID            string              `json:"guide_id"`
	Name               string              `json:"name"`
	Email              string              `json:"email"`
	Headline           string              `json:"headline"`
	VerificationStatus string              `json:"verification_status"`
	StatusChangedAt    string              `json:"verification_status_at"`
	VerificationReason string              `json:"verification_reason"`
	CorrectionNote     string              `json:"correction_note,omitempty"`
	Verified           bool                `json:"verified"`
	GuideCode          string              `json:"guide_code"`
	AgreementVersion   string              `json:"agreement_version"`
	AgreementAccepted  bool                `json:"agreement_accepted"`
	HasCurrentKYC      bool                `json:"has_current_kyc"`
	HomeBased          bool                `json:"home_based"`
	ManualReview       bool                `json:"manual_review_requested"`
	HasOfficeLocation  bool                `json:"has_office_location"`
	OfficeLatitude     float64             `json:"office_latitude,omitempty"`
	OfficeLongitude    float64             `json:"office_longitude,omitempty"`
	OfficeAccuracyM    float64             `json:"office_accuracy_m,omitempty"`
	OfficePhotoFile    string              `json:"office_photo_file_name,omitempty"`
	SelfieUploaded     bool                `json:"selfie_uploaded"`
	Verdicts           GuideVerdictSummary `json:"verdicts"`
}

// GuideVerificationDetail adds documents and verdict history.
type GuideVerificationDetail struct {
	GuideVerificationRow
	Documents []GuideKYCDocument `json:"documents"`
	History   []GuideVerdict     `json:"history"`
}
