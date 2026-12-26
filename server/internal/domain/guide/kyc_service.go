// guide KYC + three-way review service (migration 098).
//
// Single mutation path (§3.5): handler → service (validate) → repository.
// Server-side validation is authoritative (§3.4): document type, extension,
// MIME agreement, non-empty and ≤10 MB are checked before anything reaches R2.
package guide

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// MaxGuideKYCSize caps a guide KYC document at 10 MB (mirrors the student cap).
const MaxGuideKYCSize = 10 << 20

// guideKYCPresignTTL is the lifetime of a document's display URL (15 minutes).
const guideKYCPresignTTL = 15 * time.Minute

// KYCStore is the narrow object-storage surface this domain needs. Satisfied
// by *r2.Service; kept as an interface so the domain stays independent of the
// storage client and tests can substitute a stub.
type KYCStore interface {
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Delete(ctx context.Context, key string) error
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
	// IsMock reports whether storage is unconfigured (dev).
	IsMock() bool
}

// SetKYCStore wires object storage for guide document uploads.
func (s *Service) SetKYCStore(store KYCStore) { s.kyc = store }

// UploadGuideKYC validates and stores a guide KYC document, superseding the
// previous current document of the same type (preserved for audit).
func (s *Service) UploadGuideKYC(ctx context.Context, tx pgx.Tx, guideID, documentType, filename, contentType string, body io.Reader) (*GuideKYCDocument, error) {
	if s.kyc == nil || s.kyc.IsMock() {
		return nil, phttp.NewBadRequest("document storage is not configured")
	}
	documentType = strings.ToLower(strings.TrimSpace(documentType))
	if !allowedGuideKYCTypes[documentType] {
		return nil, phttp.NewBadRequest("choose a valid KYC document type")
	}

	ext := strings.ToLower(filepath.Ext(filename))
	ct, ok := allowedGuideKYCExt[ext]
	quarantineReason := ""
	if !ok {
		quarantineReason = "unsupported file type"
	} else if contentType != "" && contentType != ct {
		quarantineReason = "document content type does not match its extension"
	}

	data, err := io.ReadAll(io.LimitReader(body, MaxGuideKYCSize+1))
	if err != nil {
		return nil, err
	}
	if quarantineReason == "" {
		if len(data) == 0 {
			quarantineReason = "the uploaded document is empty"
		} else if int64(len(data)) > MaxGuideKYCSize {
			quarantineReason = "document exceeds 10MB limit"
		} else if sniffed := http.DetectContentType(data); sniffed != ct {
			quarantineReason = "document content does not match its extension"
		}
	}
	if quarantineReason != "" {
		if len(data) > MaxGuideKYCSize {
			data = data[:MaxGuideKYCSize]
		}
		if ct == "" {
			ct = http.DetectContentType(data)
		}
		qKey := fmt.Sprintf("guide-kyc-quarantine/%s/%d-%s%s", guideID, time.Now().UTC().UnixMilli(), documentType, ext)
		if err := s.kyc.Put(ctx, qKey, bytes.NewReader(data), ct); err != nil {
			return nil, err
		}
		doc, err := s.repo.QuarantineGuideKYC(ctx, tx, guideID, documentType, qKey, filename, ct, int64(len(data)), quarantineReason)
		if err != nil {
			_ = s.kyc.Delete(ctx, qKey)
			return nil, err
		}
		return doc, nil
	}

	key := fmt.Sprintf("guide-kyc/%s/%d-%s%s", guideID, time.Now().UTC().UnixMilli(), documentType, ext)
	if err := s.kyc.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return nil, err
	}

	doc, err := s.repo.ReplaceCurrentGuideKYC(ctx, tx, guideID, documentType, key, filename, ct, int64(len(data)))
	if err != nil {
		_ = s.kyc.Delete(ctx, key)
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, phttp.NewConflict("another KYC upload is in progress; please retry")
		}
		return nil, err
	}
	if url, perr := s.kyc.PresignGet(ctx, key, guideKYCPresignTTL); perr == nil {
		doc.URL = url
	}
	return doc, nil
}

// GuideOnboarding returns the guide portal's verification screen.
func (s *Service) GuideOnboarding(ctx context.Context, tx pgx.Tx, guideID string) (*GuideOnboarding, error) {
	o, err := s.repo.GuideOnboarding(ctx, tx, guideID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("guide profile not found")
	}
	if err != nil {
		return nil, err
	}
	o.AgreementCurrent = o.AgreementAccepted && o.AgreementVersion == o.AgreementRequired
	o.AgreementAccepted = o.AgreementCurrent

	docs, err := s.repo.ListGuideKYCDocuments(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	for i := range docs {
		if s.kyc != nil && docs[i].objectKey != "" {
			if url, perr := s.kyc.PresignGet(ctx, docs[i].objectKey, guideKYCPresignTTL); perr == nil {
				docs[i].URL = url
			}
		}
	}
	o.Documents = docs
	for i := range docs {
		if docs[i].IsCurrent {
			o.HasCurrentKYC = true
			break
		}
	}

	verdicts, err := s.repo.ListGuideVerdicts(ctx, tx, guideID, 50)
	if err != nil {
		return nil, err
	}
	o.Verdicts = verdicts
	latest, err := s.repo.LatestGuideVerdicts(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	o.Summary = summarizeVerdicts(latest)

	o.CanSubmitForReview = o.HasCurrentKYC && o.AgreementCurrent &&
		o.VerificationStatus != "approved" && o.VerificationStatus != "suspended"
	return o, nil
}

// AcceptGuideAgreement records the guide's acceptance of the current agreement.
func (s *Service) AcceptGuideAgreement(ctx context.Context, tx pgx.Tx, guideID, version, ip string) (*GuideOnboarding, error) {
	current, err := s.repo.CurrentGuideAgreement(ctx, tx)
	if err != nil {
		return nil, err
	}
	version = strings.TrimSpace(version)
	if version == "" {
		version = current.Version
	}
	if version != current.Version {
		return nil, phttp.NewConflict("a newer guide agreement is available; reload and review it")
	}
	if err := s.repo.AcceptGuideAgreement(ctx, tx, guideID, version, current.LegalVersionID, ip); err != nil {
		return nil, err
	}
	return s.GuideOnboarding(ctx, tx, guideID)
}

// SaveGuideLocation records the GPS consultancy-office capture or the
// home-based declaration (V4 §08 — home-based guides are not blocked; they
// request manual review instead).
func (s *Service) SaveGuideLocation(ctx context.Context, tx pgx.Tx, guideID string, in GuideLocationInput) error {
	in.ManualReviewWhy = strings.TrimSpace(in.ManualReviewWhy)
	if len(in.ManualReviewWhy) > 2000 {
		return phttp.NewBadRequestField("manual_review_reason", "reason must be 2000 characters or fewer")
	}
	if !in.HomeBased {
		// India-bound sanity: reject unit errors and null-island captures.
		if in.Latitude < -90 || in.Latitude > 90 || in.Longitude < -180 || in.Longitude > 180 ||
			(in.Latitude == 0 && in.Longitude == 0) {
			return phttp.NewBadRequestField("latitude", "capture the office location with the browser GPS, or declare home-based")
		}
		if in.AccuracyM < 0 || in.AccuracyM > 100000 {
			return phttp.NewBadRequestField("accuracy_m", "GPS accuracy is out of range")
		}
	} else if in.ManualReviewWhy == "" {
		return phttp.NewBadRequestField("manual_review_reason", "tell us why manual review is needed")
	}
	return s.repo.SaveGuideLocation(ctx, tx, guideID, in, "", "")
}

// UploadGuideLocationPhoto stores the GPS-tagged office photo (owner present)
// as the current office_photo KYC document and links it to the profile.
func (s *Service) UploadGuideLocationPhoto(ctx context.Context, tx pgx.Tx, guideID, filename, contentType string, body io.Reader) (*GuideKYCDocument, error) {
	doc, err := s.UploadGuideKYC(ctx, tx, guideID, "office_photo", filename, contentType, body)
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles
		   SET office_photo_object_key = $2, office_photo_file_name = $3
		 WHERE user_id = $1`, guideID, doc.ObjectKey(), doc.FileName); err != nil {
		return nil, err
	}
	return doc, nil
}

// SubmitGuideForReview moves a documented, agreement-accepted guide to review.
func (s *Service) SubmitGuideForReview(ctx context.Context, tx pgx.Tx, guideID string) (*GuideOnboarding, error) {
	o, err := s.GuideOnboarding(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	if o.VerificationStatus == "suspended" {
		return nil, phttp.NewForbidden("a suspended guide cannot submit for review")
	}
	if !o.HasCurrentKYC {
		return nil, phttp.NewBadRequest("upload at least one KYC document before submitting")
	}
	if !o.AgreementCurrent {
		return nil, phttp.NewBadRequest("accept the current guide agreement before submitting")
	}
	if o.VerificationStatus == "in_review" {
		return o, nil
	}
	if err := s.repo.SetGuideVerificationStatus(ctx, tx, guideID, "in_review", ""); err != nil {
		return nil, err
	}
	return s.GuideOnboarding(ctx, tx, guideID)
}

// SubmitGuideVerdict appends a three-way review verdict. The caller's role is
// enforced by the handler, but the service re-checks the substance: a college
// must belong to a college, and a student must have completed guidance with
// this guide.
func (s *Service) SubmitGuideVerdict(ctx context.Context, tx pgx.Tx, reviewerRole, reviewerID string, in GuideVerdictInput) (*GuideVerdict, error) {
	if !guideReviewerRoles[reviewerRole] {
		return nil, phttp.NewForbidden("this role cannot review a guide")
	}
	verdict := strings.ToLower(strings.TrimSpace(in.Verdict))
	if !guideVerdicts[verdict] {
		return nil, phttp.NewBadRequest("verdict must be approve, reject or flag")
	}
	if !phttp.ValidUUID(in.GuideID) {
		return nil, phttp.NewBadRequest("valid guide_id is required")
	}
	notes := strings.TrimSpace(in.Notes)
	if len(notes) > 2000 {
		return nil, phttp.NewBadRequest("notes must be 2000 characters or fewer")
	}
	if verdict == "reject" && notes == "" {
		return nil, phttp.NewBadRequest("a rejection needs a short reason")
	}
	if _, err := s.repo.GetGuideVerification(ctx, tx, in.GuideID); errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("guide not found")
	} else if err != nil {
		return nil, err
	}

	collegeID := ""
	switch reviewerRole {
	case "college":
		id, err := s.repo.CollegeOfUser(ctx, tx, reviewerID)
		if err != nil {
			return nil, err
		}
		if id == "" {
			return nil, phttp.NewForbidden("a college account is required to review a guide")
		}
		collegeID = id
	case "student":
		guided, err := s.repo.StudentGuidedBy(ctx, tx, reviewerID, in.GuideID)
		if err != nil {
			return nil, err
		}
		if !guided {
			return nil, phttp.NewForbidden("only a student who completed guidance with this guide can review them")
		}
	}
	return s.repo.InsertGuideVerdict(ctx, tx, in.GuideID, reviewerRole, reviewerID, collegeID, verdict, notes)
}

// DecideGuideVerification is the AARVETHU reviewer's decision.
func (s *Service) DecideGuideVerification(ctx context.Context, tx pgx.Tx, reviewerID, guideID string, in GuideDecisionInput) (*GuideVerificationDetail, error) {
	if !phttp.ValidUUID(guideID) {
		return nil, phttp.NewBadRequest("valid guide id is required")
	}
	decision := strings.ToLower(strings.TrimSpace(in.Decision))
	reason := strings.TrimSpace(in.Reason)
	if len(reason) > 2000 {
		return nil, phttp.NewBadRequest("reason must be 2000 characters or fewer")
	}
	row, err := s.repo.GetGuideVerification(ctx, tx, guideID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("guide not found")
	}
	if err != nil {
		return nil, err
	}

	status := ""
	verdict := ""
	switch decision {
	case "approve", "restore":
		current, cerr := s.repo.CurrentGuideAgreement(ctx, tx)
		if cerr != nil {
			return nil, cerr
		}
		if !row.AgreementAccepted || row.AgreementVersion != current.Version {
			return nil, phttp.NewBadRequest("the guide has not accepted the current agreement")
		}
		if !row.HasCurrentKYC {
			return nil, phttp.NewBadRequest("the guide has no current KYC document")
		}
		status, verdict = "approved", "approve"
	case "reject":
		if reason == "" {
			return nil, phttp.NewBadRequest("a rejection needs a short reason")
		}
		status, verdict = "rejected", "reject"
	case "correction":
		if reason == "" {
			return nil, phttp.NewBadRequest("a correction request needs a short note")
		}
		if err := s.repo.RequestGuideCorrection(ctx, tx, guideID, reason); err != nil {
			return nil, err
		}
		if _, err := s.repo.InsertGuideVerdict(ctx, tx, guideID, "aarvethu", reviewerID, "", "correction", reason); err != nil {
			return nil, err
		}
		return s.GuideVerificationDetail(ctx, tx, guideID)
	case "in_review":
		status = "in_review"
	case "suspend":
		if reason == "" {
			return nil, phttp.NewBadRequest("a suspension needs a reason")
		}
		status = "suspended"
	default:
		return nil, phttp.NewBadRequest("decision must be approve, reject, in_review, suspend or restore")
	}

	if err := s.repo.SetGuideVerificationStatus(ctx, tx, guideID, status, reason); err != nil {
		return nil, err
	}
	if status == "approved" {
		if err := s.repo.MarkGuideKYCDocumentsVerified(ctx, tx, guideID, reviewerID); err != nil {
			return nil, err
		}
	}
	if verdict != "" {
		if _, err := s.repo.InsertGuideVerdict(ctx, tx, guideID, "aarvethu", reviewerID, "", verdict, reason); err != nil {
			return nil, err
		}
	}
	return s.GuideVerificationDetail(ctx, tx, guideID)
}

// ListGuideVerifications is the admin verification queue with latest verdicts.
func (s *Service) ListGuideVerifications(ctx context.Context, tx pgx.Tx) ([]GuideVerificationRow, error) {
	rows, err := s.repo.ListGuideVerifications(ctx, tx)
	if err != nil {
		return nil, err
	}
	for i := range rows {
		latest, err := s.repo.LatestGuideVerdicts(ctx, tx, rows[i].GuideID)
		if err != nil {
			return nil, err
		}
		rows[i].Verdicts = summarizeVerdicts(latest)
	}
	return rows, nil
}

// GuideVerificationDetail returns one guide's verification record.
func (s *Service) GuideVerificationDetail(ctx context.Context, tx pgx.Tx, guideID string) (*GuideVerificationDetail, error) {
	if !phttp.ValidUUID(guideID) {
		return nil, phttp.NewBadRequest("valid guide id is required")
	}
	row, err := s.repo.GetGuideVerification(ctx, tx, guideID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("guide not found")
	}
	if err != nil {
		return nil, err
	}
	docs, err := s.repo.ListGuideKYCDocuments(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	for i := range docs {
		if s.kyc != nil && docs[i].objectKey != "" {
			if url, perr := s.kyc.PresignGet(ctx, docs[i].objectKey, guideKYCPresignTTL); perr == nil {
				docs[i].URL = url
			}
		}
	}
	history, err := s.repo.ListGuideVerdicts(ctx, tx, guideID, 100)
	if err != nil {
		return nil, err
	}
	latest, err := s.repo.LatestGuideVerdicts(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	row.Verdicts = summarizeVerdicts(latest)
	return &GuideVerificationDetail{
		GuideVerificationRow: *row,
		Documents:            docs,
		History:              history,
	}, nil
}

// summarizeVerdicts computes the consolidated outcome from the latest verdict
// per role. Any latest reject → rejected; any flag → flagged; an AARVETHU
// approve (with no reject) → approved; otherwise pending.
func summarizeVerdicts(latest map[string]string) GuideVerdictSummary {
	sum := GuideVerdictSummary{
		Aarvethu: latest["aarvethu"],
		College:  latest["college"],
		Student:  latest["student"],
	}
	switch {
	case sum.Aarvethu == "reject" || sum.College == "reject" || sum.Student == "reject":
		sum.Consolidated = "rejected"
	case sum.Aarvethu == "flag" || sum.College == "flag" || sum.Student == "flag":
		sum.Consolidated = "flagged"
	case sum.Aarvethu == "approve":
		sum.Consolidated = "approved"
	default:
		sum.Consolidated = "pending"
	}
	return sum
}
