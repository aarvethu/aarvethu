// guide KYC + three-way review persistence (migration 098).
package guide

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
)

// CurrentGuideAgreement reads the current published guide agreement from
// system.terms_documents (doc_type = guide_partner_agreement, added by migration
// 101 and published by 102). It falls back to the in-code constant when no row
// is published, so a database that has not applied 102 still shows an agreement
// instead of an empty acceptance screen.
func (r *Repository) CurrentGuideAgreement(ctx context.Context, tx pgx.Tx) (GuideAgreement, error) {
	var a GuideAgreement
	err := tx.QueryRow(ctx, `
		SELECT id::text, version, content
		  FROM system.terms_documents
		 WHERE doc_type = 'guide_partner_agreement' AND is_current
		 LIMIT 1`).Scan(&a.LegalVersionID, &a.Version, &a.Text)
	if errors.Is(err, pgx.ErrNoRows) {
		return GuideAgreement{Version: GuideAgreementVersion, Text: GuideAgreementSummary}, nil
	}
	if err != nil {
		return GuideAgreement{}, err
	}
	a.Text = plainAgreementText(a.Text)
	return a, nil
}

// plainAgreementText strips the "## " markdown heading markers the public
// document uses, so the guide portal's plain-text (whitespace-pre-line) view of
// the agreement reads as prose rather than showing literal hashes.
func plainAgreementText(s string) string {
	lines := strings.Split(s, "\n")
	for i, line := range lines {
		if strings.HasPrefix(line, "## ") {
			lines[i] = strings.TrimPrefix(line, "## ")
		}
	}
	return strings.Join(lines, "\n")
}

// GuideOnboarding reads the verification row for the guide portal.
func (r *Repository) GuideOnboarding(ctx context.Context, tx pgx.Tx, guideID string) (*GuideOnboarding, error) {
	var o GuideOnboarding
	err := tx.QueryRow(ctx, `
		SELECT gp.verification_status::text,
		       to_char(gp.verification_status_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
		       gp.verification_reason, COALESCE(gp.correction_note, ''), gp.verified,
		       gp.agreement_version, gp.agreement_accepted_at IS NOT NULL,
		       COALESCE(gp.office_latitude, 0), COALESCE(gp.office_longitude, 0),
		       COALESCE(gp.office_accuracy_m, 0), gp.office_captured_at IS NOT NULL,
		       COALESCE(to_char(gp.office_captured_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
		       COALESCE(gp.office_photo_file_name, ''),
		       gp.home_based, gp.manual_review_requested
		  FROM crm.guide_profiles gp
		 WHERE gp.user_id = $1`, guideID).
		Scan(&o.VerificationStatus, &o.StatusChangedAt, &o.VerificationReason,
			&o.CorrectionNote, &o.Verified, &o.AgreementVersion, &o.AgreementAccepted,
			&o.OfficeLatitude, &o.OfficeLongitude, &o.OfficeAccuracyM,
			&o.HasOfficeLocation, &o.OfficeCapturedAt, &o.OfficePhotoFileName,
			&o.HomeBased, &o.ManualReviewRequested)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	o.AgreementRequired = GuideAgreementVersion
	o.AgreementText = GuideAgreementSummary
	if current, aerr := r.CurrentGuideAgreement(ctx, tx); aerr == nil {
		o.AgreementRequired = current.Version
		o.AgreementText = current.Text
	} else {
		return nil, aerr
	}
	o.RequiredDocuments = append([]string{}, requiredGuideKYCTypes...)
	return &o, nil
}

// ListGuideKYCDocuments returns the guide's document history, newest first.
func (r *Repository) ListGuideKYCDocuments(ctx context.Context, tx pgx.Tx, guideID string) ([]GuideKYCDocument, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, document_type, file_name, content_type, file_size,
		       is_current, is_verified, review_notes,
		       to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), object_key,
		       quarantine, quarantine_reason
		  FROM crm.guide_kyc_documents
		 WHERE guide_id = $1
		 ORDER BY created_at DESC`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideKYCDocument{}
	for rows.Next() {
		var d GuideKYCDocument
		if err := rows.Scan(&d.ID, &d.DocumentType, &d.FileName, &d.ContentType,
			&d.FileSize, &d.IsCurrent, &d.IsVerified, &d.ReviewNotes,
			&d.CreatedAt, &d.objectKey, &d.Quarantine, &d.QuarantineReason); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// ReplaceCurrentGuideKYC supersedes the for-the-record document of the same
// type so a re-upload after rejection is the new current document.
func (r *Repository) ReplaceCurrentGuideKYC(ctx context.Context, tx pgx.Tx, guideID, documentType, objectKey, fileName, contentType string, fileSize int64) (*GuideKYCDocument, error) {
	if _, err := tx.Exec(ctx, `
		UPDATE crm.guide_kyc_documents
		   SET is_current = false, updated_at = now()
		 WHERE guide_id = $1 AND document_type = $2 AND is_current`,
		guideID, documentType); err != nil {
		return nil, err
	}
	var d GuideKYCDocument
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_kyc_documents
			(guide_id, document_type, object_key, file_name, content_type, file_size, is_current)
		VALUES ($1, $2, $3, $4, $5, $6, true)
		RETURNING id::text, document_type, file_name, content_type, file_size,
		          is_current, is_verified, review_notes,
		          to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), object_key`,
		guideID, documentType, objectKey, fileName, contentType, fileSize).
		Scan(&d.ID, &d.DocumentType, &d.FileName, &d.ContentType, &d.FileSize,
			&d.IsCurrent, &d.IsVerified, &d.ReviewNotes, &d.CreatedAt, &d.objectKey)
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// QuarantineGuideKYC records an unsafe/unsupported upload without superseding
// the current document or attaching any verified badge.
func (r *Repository) QuarantineGuideKYC(ctx context.Context, tx pgx.Tx, guideID, documentType, objectKey, fileName, contentType string, fileSize int64, reason string) (*GuideKYCDocument, error) {
	var d GuideKYCDocument
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_kyc_documents
			(guide_id, document_type, object_key, file_name, content_type, file_size,
			 is_current, is_verified, quarantine, quarantine_reason)
		VALUES ($1, $2, $3, $4, $5, $6, false, false, true, $7)
		RETURNING id::text, document_type, file_name, content_type, file_size,
		          is_current, is_verified, review_notes,
		          to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), object_key,
		          quarantine, quarantine_reason`,
		guideID, documentType, objectKey, fileName, contentType, fileSize, reason).
		Scan(&d.ID, &d.DocumentType, &d.FileName, &d.ContentType, &d.FileSize,
			&d.IsCurrent, &d.IsVerified, &d.ReviewNotes, &d.CreatedAt, &d.objectKey,
			&d.Quarantine, &d.QuarantineReason)
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// HasCurrentGuideKYC reports whether the guide has at least one current document.
func (r *Repository) HasCurrentGuideKYC(ctx context.Context, tx pgx.Tx, guideID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM crm.guide_kyc_documents WHERE guide_id=$1 AND is_current)`, guideID).Scan(&ok)
	return ok, err
}

// AcceptGuideAgreement records a versioned acceptance (idempotent per version)
// against the exact published document that was shown.
func (r *Repository) AcceptGuideAgreement(ctx context.Context, tx pgx.Tx, guideID, version, legalVersionID, ip string) error {
	var docID any
	if legalVersionID != "" {
		docID = legalVersionID
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO crm.guide_agreements (guide_id, agreement_version, legal_version_id, accepted_ip)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (guide_id, agreement_version) DO NOTHING`, guideID, version, docID, ip); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles
		   SET agreement_version = $2, agreement_accepted_at = now()
		 WHERE user_id = $1`, guideID, version)
	return err
}

// SetGuideVerificationStatus moves the guide lifecycle and keeps the legacy
// `verified` flag as a derived mirror.
func (r *Repository) SetGuideVerificationStatus(ctx context.Context, tx pgx.Tx, guideID, status, reason string) error {
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles
		   SET verification_status = $2::crm_guide_verification_status,
		       verification_status_at = now(),
		       verification_reason = $3,
		       verified = ($2 = 'approved'),
		       correction_note = CASE WHEN $2 = 'approved' THEN '' ELSE correction_note END,
		       submitted_at = CASE WHEN $2 = 'in_review' THEN now() ELSE submitted_at END,
		       guide_code = CASE WHEN $2 = 'approved'
		                         THEN COALESCE(guide_code, 'GD-' || lpad(nextval('crm.guide_code_seq')::text, 4, '0'))
		                         ELSE guide_code END
		 WHERE user_id = $1`, guideID, status, reason)
	return err
}

// RequestGuideCorrection returns a submitted guide to the correction loop with
// a note the guide sees on their console.
func (r *Repository) RequestGuideCorrection(ctx context.Context, tx pgx.Tx, guideID, note string) error {
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles
		   SET verification_status = 'correction_requested',
		       verification_status_at = now(),
		       verification_reason = $2,
		       correction_note = $2,
		       verified = false
		 WHERE user_id = $1`, guideID, note)
	return err
}

// MarkGuideKYCDocumentsVerified signs off every current document at approval.
func (r *Repository) MarkGuideKYCDocumentsVerified(ctx context.Context, tx pgx.Tx, guideID, reviewerID string) error {
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_kyc_documents
		   SET is_verified = true, verified_at = now(), verified_by = $2, updated_at = now()
		 WHERE guide_id = $1 AND is_current`, guideID, reviewerID)
	return err
}

// InsertGuideVerdict appends a review verdict (append-only history).
func (r *Repository) InsertGuideVerdict(ctx context.Context, tx pgx.Tx, guideID, reviewerRole, reviewerID, collegeID, verdict, notes string) (*GuideVerdict, error) {
	var v GuideVerdict
	var college *string
	if collegeID != "" {
		college = &collegeID
	}
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_review_verdicts
			(guide_id, reviewer_role, reviewer_user_id, college_id, verdict, notes)
		VALUES ($1,
		        $2,
		        $3,
		        $4::uuid,
		        $5,
		        $6)
		RETURNING id::text, reviewer_role, reviewer_user_id::text,
		          COALESCE(college_id::text, ''), verdict, notes,
		          to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF')`,
		guideID, reviewerRole, reviewerID, college, verdict, notes).
		Scan(&v.ID, &v.ReviewerRole, &v.ReviewerUserID, &v.CollegeID, &v.Verdict,
			&v.Notes, &v.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// ListGuideVerdicts returns the review history with reviewer names.
func (r *Repository) ListGuideVerdicts(ctx context.Context, tx pgx.Tx, guideID string, limit int) ([]GuideVerdict, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := tx.Query(ctx, `
		SELECT v.id::text, v.reviewer_role, v.reviewer_user_id::text,
		       COALESCE(u.name, ''), COALESCE(v.college_id::text, ''), v.verdict,
		       v.notes, to_char(v.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF')
		  FROM crm.guide_review_verdicts v
		  LEFT JOIN platform.users u ON u.id = v.reviewer_user_id
		 WHERE v.guide_id = $1
		 ORDER BY v.created_at DESC
		 LIMIT $2`, guideID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideVerdict{}
	for rows.Next() {
		var v GuideVerdict
		if err := rows.Scan(&v.ID, &v.ReviewerRole, &v.ReviewerUserID,
			&v.ReviewerName, &v.CollegeID, &v.Verdict, &v.Notes, &v.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

// LatestGuideVerdicts returns the newest verdict per reviewer role.
func (r *Repository) LatestGuideVerdicts(ctx context.Context, tx pgx.Tx, guideID string) (map[string]string, error) {
	rows, err := tx.Query(ctx, `
		SELECT DISTINCT ON (reviewer_role) reviewer_role, verdict
		  FROM crm.guide_review_verdicts
		 WHERE guide_id = $1
		 ORDER BY reviewer_role, created_at DESC`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var role, verdict string
		if err := rows.Scan(&role, &verdict); err != nil {
			return nil, err
		}
		out[role] = verdict
	}
	return out, rows.Err()
}

// GuideAccessGranted reports whether a guide is approved and may receive leads.
func (r *Repository) GuideAccessGranted(ctx context.Context, tx pgx.Tx, guideID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM crm.guide_profiles
			 WHERE user_id = $1 AND verification_status = 'approved'
		)`, guideID).Scan(&ok)
	return ok, err
}

// StudentGuidedBy reports whether the student completed guidance with the guide.
func (r *Repository) StudentGuidedBy(ctx context.Context, tx pgx.Tx, studentID, guideID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM crm.guidance_requests
			 WHERE student_id = $1 AND guide_id = $2 AND status = 'completed'
		)`, studentID, guideID).Scan(&ok)
	return ok, err
}

// CollegeOfUser returns the college a college-role user belongs to.
func (r *Repository) CollegeOfUser(ctx context.Context, tx pgx.Tx, userID string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `SELECT COALESCE(college_id::text, '') FROM platform.users WHERE id = $1`, userID).Scan(&id)
	return id, err
}

// ListGuideVerifications is the admin verification queue.
func (r *Repository) ListGuideVerifications(ctx context.Context, tx pgx.Tx) ([]GuideVerificationRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT gp.user_id::text, u.name, u.email::text, gp.headline,
		       gp.verification_status::text,
		       to_char(gp.verification_status_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
		       gp.verification_reason, COALESCE(gp.correction_note, ''),
		       gp.verified, COALESCE(gp.guide_code, ''),
		       gp.agreement_version, gp.agreement_accepted_at IS NOT NULL,
		       EXISTS(SELECT 1 FROM crm.guide_kyc_documents d
		               WHERE d.guide_id = gp.user_id AND d.is_current),
		       gp.home_based, gp.manual_review_requested,
		       gp.office_captured_at IS NOT NULL,
		       COALESCE(gp.office_latitude, 0), COALESCE(gp.office_longitude, 0),
		       COALESCE(gp.office_accuracy_m, 0),
		       COALESCE(gp.office_photo_file_name, ''),
		       EXISTS(SELECT 1 FROM crm.guide_kyc_documents s
		               WHERE s.guide_id = gp.user_id AND s.is_current
		                 AND s.document_type = 'owner_selfie')
		  FROM crm.guide_profiles gp
		  JOIN platform.users u ON u.id = gp.user_id
		 ORDER BY (gp.verification_status IN ('pending_kyc', 'in_review')) DESC,
		          gp.verification_status_at DESC,
		          gp.display_name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideVerificationRow{}
	for rows.Next() {
		var v GuideVerificationRow
		if err := rows.Scan(&v.GuideID, &v.Name, &v.Email, &v.Headline,
			&v.VerificationStatus, &v.StatusChangedAt, &v.VerificationReason,
			&v.CorrectionNote,
			&v.Verified, &v.GuideCode, &v.AgreementVersion, &v.AgreementAccepted,
			&v.HasCurrentKYC, &v.HomeBased, &v.ManualReview,
			&v.HasOfficeLocation, &v.OfficeLatitude, &v.OfficeLongitude,
			&v.OfficeAccuracyM, &v.OfficePhotoFile, &v.SelfieUploaded); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

// SaveGuideLocation stores the GPS office capture (or the home-based
// declaration) and the current office-photo reference on the guide profile.
func (r *Repository) SaveGuideLocation(ctx context.Context, tx pgx.Tx, guideID string, in GuideLocationInput, photoKey, photoName string) error {
	_, err := tx.Exec(ctx, `
		UPDATE crm.guide_profiles
		   SET office_latitude = $2,
		       office_longitude = $3,
		       office_accuracy_m = $4,
		       office_captured_at = COALESCE(NULLIF($5, '')::timestamptz, now()),
		       office_photo_object_key = COALESCE(NULLIF($6, ''), office_photo_object_key),
		       office_photo_file_name = COALESCE(NULLIF($7, ''), office_photo_file_name),
		       home_based = $8,
		       manual_review_requested = $9
		 WHERE user_id = $1`,
		guideID, in.Latitude, in.Longitude, in.AccuracyM, in.CapturedAt,
		photoKey, photoName, in.HomeBased, in.ManualReviewWhy != "")
	return err
}

// GetGuideVerification reads one guide's verification row for the admin detail.
func (r *Repository) GetGuideVerification(ctx context.Context, tx pgx.Tx, guideID string) (*GuideVerificationRow, error) {
	var v GuideVerificationRow
	err := tx.QueryRow(ctx, `
		SELECT gp.user_id::text, u.name, u.email::text, gp.headline,
		       gp.verification_status::text,
		       to_char(gp.verification_status_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'),
		       gp.verification_reason, COALESCE(gp.correction_note, ''),
		       gp.verified, COALESCE(gp.guide_code, ''),
		       gp.agreement_version, gp.agreement_accepted_at IS NOT NULL,
		       EXISTS(SELECT 1 FROM crm.guide_kyc_documents d
		               WHERE d.guide_id = gp.user_id AND d.is_current),
		       gp.home_based, gp.manual_review_requested,
		       gp.office_captured_at IS NOT NULL,
		       COALESCE(gp.office_latitude, 0), COALESCE(gp.office_longitude, 0),
		       COALESCE(gp.office_accuracy_m, 0),
		       COALESCE(gp.office_photo_file_name, ''),
		       EXISTS(SELECT 1 FROM crm.guide_kyc_documents s
		               WHERE s.guide_id = gp.user_id AND s.is_current
		                 AND s.document_type = 'owner_selfie')
		  FROM crm.guide_profiles gp
		  JOIN platform.users u ON u.id = gp.user_id
		 WHERE gp.user_id = $1`, guideID).
		Scan(&v.GuideID, &v.Name, &v.Email, &v.Headline, &v.VerificationStatus,
			&v.StatusChangedAt, &v.VerificationReason, &v.CorrectionNote, &v.Verified, &v.GuideCode,
			&v.AgreementVersion, &v.AgreementAccepted, &v.HasCurrentKYC,
			&v.HomeBased, &v.ManualReview, &v.HasOfficeLocation,
			&v.OfficeLatitude, &v.OfficeLongitude, &v.OfficeAccuracyM,
			&v.OfficePhotoFile, &v.SelfieUploaded)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}
