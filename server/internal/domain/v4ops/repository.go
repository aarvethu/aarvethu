// Package v4ops — V4.0 Batch 2 operational tables: support queues, college
// compliance / refunds / waiting list / certificate returns, guide referrals,
// payable invoices and external-admission evidence.
//
// All reads/writes run through the per-request RLS transaction. Role gates are
// enforced here as well; the policies in migration 107 are the outer wall.
package v4ops

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

// Repository handles the batch-2 operational SQL.
type Repository struct{}

// NewRepository creates the repository.
func NewRepository() *Repository { return &Repository{} }

// ── Support queues ────────────────────────────────────────────────────────

// KYCQueueRow is one document awaiting support review.
type KYCQueueRow struct {
	Kind       string `json:"kind"`
	ID         string `json:"id"`
	OwnerEmail string `json:"owner_email"`
	DocType    string `json:"document_type"`
	CreatedAt  string `json:"created_at"`
}

// ListKYCQueue returns student and guide KYC documents awaiting review.
func (r *Repository) ListKYCQueue(ctx context.Context, tx pgx.Tx) ([]KYCQueueRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT 'student', d.id::text, u.email::text, d.document_type,
		       to_char(d.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM student.student_kyc_documents d
		  JOIN platform.users u ON u.id = d.user_id
		 WHERE d.is_current AND NOT d.is_verified
		UNION ALL
		SELECT 'guide', d.id::text, u.email::text, d.document_type,
		       to_char(d.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM crm.guide_kyc_documents d
		  JOIN platform.users u ON u.id = d.guide_id
		 WHERE d.is_current AND NOT d.is_verified
		 ORDER BY 5 DESC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []KYCQueueRow{}
	for rows.Next() {
		var k KYCQueueRow
		if err := rows.Scan(&k.Kind, &k.ID, &k.OwnerEmail, &k.DocType, &k.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}

// SLAQueueRow is an application past its college response window.
type SLAQueueRow struct {
	ApplicationID string `json:"application_id"`
	AppNumber     string `json:"app_number"`
	CollegeName   string `json:"college_name"`
	Status        string `json:"status"`
	AgeHours      int    `json:"age_hours"`
	Bucket        string `json:"bucket"`
}

// ListSLAQueue returns applications waiting longer than 24h (due) or 48h
// (overdue) for a college decision.
func (r *Repository) ListSLAQueue(ctx context.Context, tx pgx.Tx) ([]SLAQueueRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT a.id::text, a.app_number, c.name, a.status::text,
		       EXTRACT(EPOCH FROM (now() - a.created_at))::int / 3600,
		       CASE WHEN now() - a.created_at >= interval '48 hours'
		            THEN 'overdue' ELSE 'due_soon' END
		  FROM admissions.applications a
		  JOIN catalog.colleges c ON c.id = a.college_id
		 WHERE a.status IN ('submitted', 'under_review')
		   AND now() - a.created_at >= interval '24 hours'
		 ORDER BY a.created_at ASC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SLAQueueRow{}
	for rows.Next() {
		var s SLAQueueRow
		if err := rows.Scan(&s.ApplicationID, &s.AppNumber, &s.CollegeName, &s.Status, &s.AgeHours, &s.Bucket); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// RefundQueueRow is a refund awaiting a support recommendation.
type RefundQueueRow struct {
	ID        string `json:"id"`
	AppNumber string `json:"app_number"`
	Amount    string `json:"amount"`
	Status    string `json:"status"`
	Reason    string `json:"reason"`
	CreatedAt string `json:"created_at"`
}

// ListRefundQueue returns refund requests for the support queue.
func (r *Repository) ListRefundQueue(ctx context.Context, tx pgx.Tx) ([]RefundQueueRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT r.id::text, a.app_number, r.amount::text, r.status::text,
		       r.reason, to_char(r.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM admissions.refund_requests r
		  JOIN admissions.applications a ON a.id = r.application_id
		 ORDER BY r.created_at DESC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RefundQueueRow{}
	for rows.Next() {
		var q RefundQueueRow
		if err := rows.Scan(&q.ID, &q.AppNumber, &q.Amount, &q.Status, &q.Reason, &q.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, q)
	}
	return out, rows.Err()
}

// RecommendRefund records support's recommendation on a refund as a decision
// note without moving money (the admin finance path settles it).
func (r *Repository) RecommendRefund(ctx context.Context, tx pgx.Tx, id, note, email string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE admissions.refund_requests
		   SET decision_note = $2, decided_by = $3, updated_at = now()
		 WHERE id = $1`, id, note, email)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errors.New("refund not found")
	}
	return nil
}

// VerifyGuideKYC marks a guide document verified (or rejected with notes).
func (r *Repository) VerifyGuideKYC(ctx context.Context, tx pgx.Tx, id, reviewerID string, verified bool, notes string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE crm.guide_kyc_documents
		   SET is_verified = $2, review_notes = $3,
		       verified_at = CASE WHEN $2 THEN now() ELSE NULL END,
		       verified_by = $4, updated_at = now()
		 WHERE id = $1`, id, verified, notes, reviewerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrKYCDocumentNotFound
	}
	return nil
}

// ErrKYCDocumentNotFound is returned when a KYC verify/reject target does not
// exist for the selected kind.
var ErrKYCDocumentNotFound = errors.New("document not found")

// VerifyStudentKYC updates the student's current KYC document verification
// state. Student KYC rows have no review_notes column, so notes are accepted
// only by the guide path.
func (r *Repository) VerifyStudentKYC(ctx context.Context, tx pgx.Tx, id, reviewerID string, verified bool) error {
	tag, err := tx.Exec(ctx, `
		UPDATE student.student_kyc_documents
		   SET is_verified = $2,
		       verified_at = CASE WHEN $2 THEN now() ELSE NULL END,
		       verified_by = $3,
		       updated_at = now()
		 WHERE id = $1`, id, verified, reviewerID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrKYCDocumentNotFound
	}
	return nil
}

// ── College ──────────────────────────────────────────────────────────────

// ComplianceItem is one checklist row with this college's status.
type ComplianceItem struct {
	Code         string `json:"code"`
	Label        string `json:"label"`
	Description  string `json:"description"`
	Status       string `json:"status"`
	EvidenceNote string `json:"evidence_note"`
	UpdatedAt    string `json:"updated_at"`
}

// ListCompliance returns the 13-item checklist joined with the college status.
func (r *Repository) ListCompliance(ctx context.Context, tx pgx.Tx, collegeID string) ([]ComplianceItem, error) {
	rows, err := tx.Query(ctx, `
		SELECT i.code, i.label, i.description,
		       COALESCE(s.status, 'pending'), COALESCE(s.evidence_note, ''),
		       COALESCE(to_char(s.updated_at, 'YYYY-MM-DD'), '')
		  FROM catalog.college_compliance_items i
		  LEFT JOIN catalog.college_compliance_status s
		         ON s.item_code = i.code AND s.college_id = $1
		 ORDER BY i.sort_order`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ComplianceItem{}
	for rows.Next() {
		var c ComplianceItem
		if err := rows.Scan(&c.Code, &c.Label, &c.Description, &c.Status, &c.EvidenceNote, &c.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// SetCompliance upserts one checklist row.
func (r *Repository) SetCompliance(ctx context.Context, tx pgx.Tx, collegeID, code, status, note, email string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO catalog.college_compliance_status
		       (college_id, item_code, status, evidence_note, updated_by)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (college_id, item_code) DO UPDATE
		   SET status = EXCLUDED.status,
		       evidence_note = EXCLUDED.evidence_note,
		       updated_by = EXCLUDED.updated_by,
		       updated_at = now()`, collegeID, code, status, note, email)
	return err
}

// CollegeRefundRow is a refund for an application to this college.
type CollegeRefundRow struct {
	ID        string `json:"id"`
	AppNumber string `json:"app_number"`
	Amount    string `json:"amount"`
	Status    string `json:"status"`
	Reason    string `json:"reason"`
	CreatedAt string `json:"created_at"`
}

// ListCollegeRefunds returns refund requests for this college's applications.
func (r *Repository) ListCollegeRefunds(ctx context.Context, tx pgx.Tx, collegeID string) ([]CollegeRefundRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT r.id::text, a.app_number, r.amount::text, r.status::text,
		       r.reason, to_char(r.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM admissions.refund_requests r
		  JOIN admissions.applications a ON a.id = r.application_id
		 WHERE a.college_id = $1
		 ORDER BY r.created_at DESC
		 LIMIT 200`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CollegeRefundRow{}
	for rows.Next() {
		var q CollegeRefundRow
		if err := rows.Scan(&q.ID, &q.AppNumber, &q.Amount, &q.Status, &q.Reason, &q.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, q)
	}
	return out, rows.Err()
}

// WaitingRow is a course's waiting-list counter.
type WaitingRow struct {
	CourseID     string `json:"course_id"`
	CourseLabel  string `json:"course_label"`
	WaitingCount int    `json:"waiting_count"`
}

// ListWaiting returns waiting-list counters for this college's courses.
func (r *Repository) ListWaiting(ctx context.Context, tx pgx.Tx, collegeID string) ([]WaitingRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT co.id::text, co.name, COALESCE(w.waiting_count, 0)
		  FROM catalog.courses co
		  LEFT JOIN catalog.college_waiting_list w ON w.course_id = co.id
		 WHERE co.college_id = $1
		 ORDER BY co.name`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []WaitingRow{}
	for rows.Next() {
		var w WaitingRow
		if err := rows.Scan(&w.CourseID, &w.CourseLabel, &w.WaitingCount); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

// SetWaiting upserts a course waiting-list counter (college-scoped).
func (r *Repository) SetWaiting(ctx context.Context, tx pgx.Tx, collegeID, courseID string, count int) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO catalog.college_waiting_list (college_id, course_id, waiting_count)
		SELECT $1, co.id, $3 FROM catalog.courses co
		 WHERE co.id = $2 AND co.college_id = $1
		ON CONFLICT (course_id) DO UPDATE
		   SET waiting_count = EXCLUDED.waiting_count, updated_at = now()`,
		collegeID, courseID, count)
	return err
}

// CertRow is an original-certificate return record.
type CertRow struct {
	ID            string `json:"id"`
	ApplicationID string `json:"application_id"`
	AppNumber     string `json:"app_number"`
	Status        string `json:"status"`
	CourierRef    string `json:"courier_ref"`
	Note          string `json:"note"`
}

// ListCertificates returns certificate returns visible to the caller's scope.
func (r *Repository) ListCertificates(ctx context.Context, tx pgx.Tx, collegeID, studentID string) ([]CertRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT cr.id::text, cr.application_id::text, a.app_number,
		       cr.status, cr.courier_ref, cr.note
		  FROM admissions.certificate_returns cr
		  JOIN admissions.applications a ON a.id = cr.application_id
		 WHERE ($1 <> '' AND a.college_id = $1::uuid)
		    OR ($2 <> '' AND a.student_id = $2::uuid)
		 ORDER BY cr.created_at DESC
		 LIMIT 200`, collegeID, studentID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CertRow{}
	for rows.Next() {
		var c CertRow
		if err := rows.Scan(&c.ID, &c.ApplicationID, &c.AppNumber, &c.Status, &c.CourierRef, &c.Note); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// SetCertificate upserts the return state for an application owned by the
// college running the update.
func (r *Repository) SetCertificate(ctx context.Context, tx pgx.Tx, collegeID, applicationID, status, courier, note string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO admissions.certificate_returns
		       (application_id, college_id, status, courier_ref, note)
		SELECT a.id, a.college_id, $3, $4, $5
		  FROM admissions.applications a
		 WHERE a.id = $1 AND a.college_id = $2
		ON CONFLICT (application_id) DO UPDATE
		   SET status = EXCLUDED.status,
		       courier_ref = EXCLUDED.courier_ref,
		       note = EXCLUDED.note,
		       dispatched_at = CASE WHEN EXCLUDED.status = 'dispatched'
		                            THEN now() ELSE admissions.certificate_returns.dispatched_at END,
		       updated_at = now()`, applicationID, collegeID, status, courier, note)
	return err
}

// ── Guide ────────────────────────────────────────────────────────────────

// Referral is a Student Connect referral code.
type Referral struct {
	ID              string `json:"id"`
	Code            string `json:"code"`
	Status          string `json:"status"`
	CreditsReserved int    `json:"credits_reserved"`
	CreatedAt       string `json:"created_at"`
}

// ListReferrals returns this guide's referral codes.
func (r *Repository) ListReferrals(ctx context.Context, tx pgx.Tx, guideID string) ([]Referral, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, code, status, credits_reserved,
		       to_char(created_at, 'YYYY-MM-DD')
		  FROM crm.guide_referrals
		 WHERE guide_id = $1
		 ORDER BY created_at DESC
		 LIMIT 100`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Referral{}
	for rows.Next() {
		var x Referral
		if err := rows.Scan(&x.ID, &x.Code, &x.Status, &x.CreditsReserved, &x.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// CreateReferral mints a referral code for the guide.
func (r *Repository) CreateReferral(ctx context.Context, tx pgx.Tx, guideID string) (Referral, error) {
	var x Referral
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_referrals (guide_id, code)
		VALUES ($1, 'SC-' || upper(substr(md5(random()::text), 1, 8)))
		RETURNING id::text, code, status, credits_reserved,
		          to_char(created_at, 'YYYY-MM-DD')`, guideID).
		Scan(&x.ID, &x.Code, &x.Status, &x.CreditsReserved, &x.CreatedAt)
	return x, err
}

// Invoice is a guide payable invoice.
type Invoice struct {
	ID        string `json:"id"`
	InvoiceNo string `json:"invoice_no"`
	Period    string `json:"period"`
	Amount    string `json:"amount"`
	Status    string `json:"status"`
	DueDate   string `json:"due_date"`
}

// ListInvoices returns this guide's payable invoices.
func (r *Repository) ListInvoices(ctx context.Context, tx pgx.Tx, guideID string) ([]Invoice, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, invoice_no, period, amount::text, status,
		       to_char(due_date, 'YYYY-MM-DD')
		  FROM crm.guide_payable_invoices
		 WHERE guide_id = $1
		 ORDER BY due_date DESC
		 LIMIT 100`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Invoice{}
	for rows.Next() {
		var x Invoice
		if err := rows.Scan(&x.ID, &x.InvoiceNo, &x.Period, &x.Amount, &x.Status, &x.DueDate); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// ExternalAdmission is guide-uploaded evidence of an off-platform admission.
type ExternalAdmission struct {
	ID             string `json:"id"`
	StudentMobile  string `json:"student_mobile"`
	CollegeName    string `json:"college_name"`
	CourseLabel    string `json:"course_label"`
	EvidenceURL    string `json:"evidence_url"`
	Status         string `json:"status"`
	CreatedAt      string `json:"created_at"`
	ReviewedBy     string `json:"reviewed_by"`
	ReviewedAt     string `json:"reviewed_at"`
	ReviewReason   string `json:"review_reason"`
	CreditState    string `json:"credit_state"`
	CreditAmount   int    `json:"credit_amount"`
	IdempotencyKey string `json:"idempotency_key,omitempty"`
}

// ListExternalAdmissions returns one keyset page of this guide's submitted
// evidence (newest first) and the opaque cursor for the next page, or "" when
// the last page has been returned.
func (r *Repository) ListExternalAdmissions(ctx context.Context, tx pgx.Tx, guideID string, limit int, cursor string) ([]ExternalAdmission, string, error) {
	curTime, curID, err := cursorBounds(cursor)
	if err != nil {
		return nil, "", err
	}
	rows, err := tx.Query(ctx, `
		SELECT id::text, student_mobile, college_name, course_label,
		       evidence_url, status, to_char(created_at, 'YYYY-MM-DD'),
		       COALESCE(reviewed_by::text, ''),
		       COALESCE(to_char(reviewed_at, 'YYYY-MM-DD HH24:MI'), ''),
		       review_reason, credit_state, credit_amount, created_at
		  FROM crm.guide_external_admissions
		 WHERE guide_id = $1
		   AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::uuid))
		 ORDER BY created_at DESC, id DESC
		 LIMIT $4`, guideID, curTime, curID, limit+1)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	out := []ExternalAdmission{}
	times := []time.Time{}
	for rows.Next() {
		var x ExternalAdmission
		var raw time.Time
		if err := rows.Scan(&x.ID, &x.StudentMobile, &x.CollegeName, &x.CourseLabel,
			&x.EvidenceURL, &x.Status, &x.CreatedAt, &x.ReviewedBy, &x.ReviewedAt,
			&x.ReviewReason, &x.CreditState, &x.CreditAmount, &raw); err != nil {
			return nil, "", err
		}
		out = append(out, x)
		times = append(times, raw)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	next := ""
	if len(out) > limit {
		next = encodePageCursor(times[limit-1], out[limit-1].ID)
		out = out[:limit]
	}
	return out, next, nil
}

// CreateExternalAdmission records one evidence row for the guide through the
// credit-charging workflow function (500 purchased credits held, A-2 D-1/D-4).
func (r *Repository) CreateExternalAdmission(ctx context.Context, tx pgx.Tx, guideID string, in ExternalAdmission) (ExternalAdmission, error) {
	var id string
	if err := tx.QueryRow(ctx, `
		SELECT crm.fn_submit_external_admission($1::uuid, $2, $3, $4, $5, $6)::text`,
		guideID, in.StudentMobile, in.CollegeName, in.CourseLabel,
		in.EvidenceURL, in.IdempotencyKey).Scan(&id); err != nil {
		return ExternalAdmission{}, err
	}
	var x ExternalAdmission
	err := tx.QueryRow(ctx, `
		SELECT id::text, student_mobile, college_name, course_label,
		       evidence_url, status, to_char(created_at, 'YYYY-MM-DD'),
		       COALESCE(reviewed_by::text, ''),
		       COALESCE(to_char(reviewed_at, 'YYYY-MM-DD HH24:MI'), ''),
		       review_reason, credit_state, credit_amount
		  FROM crm.guide_external_admissions
		 WHERE id = $1::uuid`, id).
		Scan(&x.ID, &x.StudentMobile, &x.CollegeName, &x.CourseLabel,
			&x.EvidenceURL, &x.Status, &x.CreatedAt, &x.ReviewedBy, &x.ReviewedAt,
			&x.ReviewReason, &x.CreditState, &x.CreditAmount)
	if err != nil {
		return ExternalAdmission{}, err
	}
	if err := r.NotifySupportAdmins(ctx, tx,
		"External admission claim submitted for "+x.CollegeName+" ("+x.CourseLabel+") awaiting verification."); err != nil {
		return ExternalAdmission{}, err
	}
	return x, nil
}

// ── Batch 3: moderation, disputes, routing ────────────────────────────────

// CreativeRow is one uploaded asset awaiting moderation.
type CreativeRow struct {
	ID        string `json:"id"`
	Owner     string `json:"owner"`
	Slot      string `json:"slot"`
	FileURL   string `json:"file_url"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
}

// ListCreatives returns assets awaiting moderation (or all when pendingOnly is false).
func (r *Repository) ListCreatives(ctx context.Context, tx pgx.Tx) ([]CreativeRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT a.id::text,
		       COALESCE(c.name, u.email::text, 'unknown'),
		       a.slot, a.file_url, a.status,
		       to_char(a.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM system.creative_assets a
		  LEFT JOIN catalog.colleges c ON c.id = a.college_id
		  LEFT JOIN platform.users u ON u.id = a.guide_id
		 WHERE a.status = 'pending'
		 ORDER BY a.created_at ASC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CreativeRow{}
	for rows.Next() {
		var x CreativeRow
		if err := rows.Scan(&x.ID, &x.Owner, &x.Slot, &x.FileURL, &x.Status, &x.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// ReviewCreative approves or rejects one asset.
func (r *Repository) ReviewCreative(ctx context.Context, tx pgx.Tx, id, reviewer string, approved bool, note string) error {
	status := "rejected"
	if approved {
		status = "approved"
	}
	tag, err := tx.Exec(ctx, `
		UPDATE system.creative_assets
		   SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now()
		 WHERE id = $1 AND status = 'pending'`, id, status, note, reviewer)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errors.New("asset not pending")
	}
	return nil
}

// DisputeRow is a student credit dispute.
type DisputeRow struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	Reference string `json:"transaction_ref"`
	Amount    string `json:"amount"`
	Reason    string `json:"reason"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
}

// ListDisputes returns credit disputes for the support queue.
func (r *Repository) ListDisputes(ctx context.Context, tx pgx.Tx) ([]DisputeRow, error) {
	rows, err := tx.Query(ctx, `
		SELECT d.id::text, u.email::text, d.transaction_ref, d.amount::text,
		       d.reason, d.status, to_char(d.created_at, 'YYYY-MM-DD HH24:MI')
		  FROM admissions.credit_disputes d
		  JOIN platform.users u ON u.id = d.student_id
		 WHERE d.status IN ('open', 'recommended')
		 ORDER BY d.created_at ASC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DisputeRow{}
	for rows.Next() {
		var x DisputeRow
		if err := rows.Scan(&x.ID, &x.Email, &x.Reference, &x.Amount, &x.Reason, &x.Status, &x.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// ResolveDispute records support's recommendation (recommended) or admin's
// final resolution on a credit dispute.
func (r *Repository) ResolveDispute(ctx context.Context, tx pgx.Tx, id, status, note, email string) error {
	tag, err := tx.Exec(ctx, `
		UPDATE admissions.credit_disputes
		   SET status = $2, resolution_note = $3, resolved_by = $4,
		       resolved_at = CASE WHEN $2 IN ('resolved', 'rejected') THEN now() ELSE NULL END
		 WHERE id = $1`, id, status, note, email)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errors.New("dispute not found")
	}
	return nil
}

// ListExternalForSupport returns one keyset page of guide-submitted external
// admissions awaiting review (oldest first) and the next-page cursor.
func (r *Repository) ListExternalForSupport(ctx context.Context, tx pgx.Tx, limit int, cursor, status string) ([]ExternalAdmission, string, error) {
	curTime, curID, err := cursorBounds(cursor)
	if err != nil {
		return nil, "", err
	}
	rows, err := tx.Query(ctx, `
		SELECT id::text, student_mobile, college_name, course_label,
		       evidence_url, status, to_char(created_at, 'YYYY-MM-DD'),
		       COALESCE(reviewed_by::text, ''),
		       COALESCE(to_char(reviewed_at, 'YYYY-MM-DD HH24:MI'), ''),
		       review_reason, created_at
		  FROM crm.guide_external_admissions
		 WHERE (
		        $4::text = 'all'
		        OR ($4::text = 'active' AND status IN ('pending', 'needs_proof', 'support_verified'))
		        OR status = $4::text
		       )
		   AND ($1::timestamptz IS NULL OR (created_at, id) > ($1::timestamptz, $2::uuid))
		 ORDER BY created_at ASC, id ASC
		 LIMIT $3`, curTime, curID, limit+1, status)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	out := []ExternalAdmission{}
	times := []time.Time{}
	for rows.Next() {
		var x ExternalAdmission
		var raw time.Time
		if err := rows.Scan(&x.ID, &x.StudentMobile, &x.CollegeName, &x.CourseLabel,
			&x.EvidenceURL, &x.Status, &x.CreatedAt, &x.ReviewedBy, &x.ReviewedAt,
			&x.ReviewReason, &raw); err != nil {
			return nil, "", err
		}
		out = append(out, x)
		times = append(times, raw)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	next := ""
	if len(out) > limit {
		next = encodePageCursor(times[limit-1], out[limit-1].ID)
		out = out[:limit]
	}
	return out, next, nil
}

// InsertAuditLog appends one row to the append-only audit trail
// (trust rule §12.8). Same shape as the other domains' InsertAuditLog, with an
// explicit enum cast: NULLIF($2, ”) resolves to text, which does not assign
// to the user_role column without the cast (SQLSTATE 42804).
func (r *Repository) InsertAuditLog(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result)
		VALUES (NULLIF($1, ''), NULLIF($2, '')::public.user_role, $3, $4, 'success')`,
		email, role, action, resource)
	return err
}

// Typed external-claim notification event codes (launch audit #7).
const (
	EventExternalClaimSubmitted       = "external_claim.submitted"
	EventExternalClaimSupportVerified = "external_claim.support_verified"
	EventExternalClaimApproved        = "external_claim.approved"
	EventExternalClaimRejected        = "external_claim.rejected"
)

// Notify writes one typed engagement notification for a user email.
func (r *Repository) Notify(ctx context.Context, tx pgx.Tx, userEmail, eventCode, text string) error {
	if userEmail == "" {
		return nil
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.notifications (user_email, text, event_code)
		VALUES ($1, $2, $3)`, userEmail, text, eventCode)
	return err
}

// NotifyRole inserts one typed notification for every active user holding role.
func (r *Repository) NotifyRole(ctx context.Context, tx pgx.Tx, role, eventCode, text string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.notifications (user_email, text, event_code)
		SELECT u.email, $2, $3
		  FROM platform.users u
		 WHERE u.role = $1
		   AND NOT EXISTS (
		       SELECT 1 FROM engagement.notifications n
		        WHERE n.user_email = u.email
		          AND n.event_code = $3
		          AND n.text = $2
		   )`, role, text, eventCode)
	return err
}

// NotifySupportAdmins alerts the Support Admin queue on a new external claim.
func (r *Repository) NotifySupportAdmins(ctx context.Context, tx pgx.Tx, text string) error {
	return r.NotifyRole(ctx, tx, "support", EventExternalClaimSubmitted, text)
}

// NotifySuperAdminEscalation alerts Super Admins once the two-step
// Support -> Super Admin review split lands (event hook ready, not wired yet).
func (r *Repository) NotifySuperAdminEscalation(ctx context.Context, tx pgx.Tx, text string) error {
	return r.NotifyRole(ctx, tx, "admin", EventExternalClaimSupportVerified, text)
}

// NotifyLinkedCollegePartner alerts the partner college's contact when the
// submitted college_name resolves to a college row.
func (r *Repository) NotifyLinkedCollegePartner(ctx context.Context, tx pgx.Tx, admissionID, eventCode, text string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.notifications (user_email, text, event_code)
		SELECT DISTINCT contact, $2, $3
		  FROM (
		      SELECT COALESCE(NULLIF(btrim(c.official_email), ''), u.email) AS contact
		        FROM crm.guide_external_admissions a
		        JOIN catalog.colleges c ON lower(c.name) = lower(a.college_name)
		        LEFT JOIN platform.users u
		               ON u.college_id = c.id AND u.role = 'college'
		       WHERE a.id = $1::uuid
		  ) linked
		 WHERE contact IS NOT NULL`,
		admissionID, text, eventCode)
	return err
}

// ReviewExternalAdmission approves or rejects a pending guide submission through
// crm.fn_review_external_admission (approved decisions A-2 D-1/D-8/D-9/D-12):
// approval captures the held 500 credits and activates the student membership;
// rejection releases the credits back to the original lot slices. The function
// locks the row, so a second review raises SQLSTATE 23505. reason is optional
// (D-16) and stored when given.
func (r *Repository) ReviewExternalAdmission(ctx context.Context, tx pgx.Tx, id string, verified bool, reason, reviewerEmail, reviewerRole string) error {
	var guideEmail, studentEmail, collegeName, courseLabel string
	err := tx.QueryRow(ctx, `
		SELECT guide_email, student_email, college_name, course_label
		  FROM crm.fn_review_external_admission($1::uuid, $2, $3, $4)`,
		id, verified, reason, reviewerEmail).
		Scan(&guideEmail, &studentEmail, &collegeName, &courseLabel)
	if err != nil {
		return err
	}
	if err := r.InsertAuditLog(ctx, tx, reviewerEmail, reviewerRole,
		"external_admission_review", "guide_external_admissions/"+id); err != nil {
		return err
	}
	if verified {
		if err := r.Notify(ctx, tx, guideEmail, EventExternalClaimApproved,
			"Your external admission submission for "+collegeName+" ("+courseLabel+") was approved. 500 AARVETHU Credits have been captured."); err != nil {
			return err
		}
		if err := r.Notify(ctx, tx, studentEmail, EventExternalClaimApproved,
			"Your admission to "+collegeName+" ("+courseLabel+") was verified. Your AARVETHU student membership is now active."); err != nil {
			return err
		}
		return r.NotifyLinkedCollegePartner(ctx, tx, id, EventExternalClaimApproved,
			"External admission claim for "+collegeName+" ("+courseLabel+") was verified.")
	}
	text := "Your external admission submission for " + collegeName + " (" + courseLabel + ") was rejected."
	if reason != "" {
		text += " Reason: " + reason
	}
	if err := r.Notify(ctx, tx, guideEmail, EventExternalClaimRejected, text); err != nil {
		return err
	}
	if err := r.Notify(ctx, tx, studentEmail, EventExternalClaimRejected,
		"The admission verification for "+collegeName+" ("+courseLabel+") was not approved."); err != nil {
		return err
	}
	return r.NotifyLinkedCollegePartner(ctx, tx, id, EventExternalClaimRejected,
		"External admission claim for "+collegeName+" ("+courseLabel+") was rejected.")
}

// StudentExternalAdmission is one decided external-admission row linked to the
// signed-in student (A-2 D-3: decided rows only, no confirmation gate).
type StudentExternalAdmission struct {
	ID               string `json:"id"`
	CollegeName      string `json:"college_name"`
	CourseLabel      string `json:"course_label"`
	Status           string `json:"status"`
	ReviewedAt       string `json:"reviewed_at"`
	ReviewReason     string `json:"review_reason"`
	MembershipStatus string `json:"membership_status"`
}

// ListStudentExternalAdmissions returns the decided external admissions linked
// to this student by mobile at submission time (D-13).
func (r *Repository) ListStudentExternalAdmissions(ctx context.Context, tx pgx.Tx, studentID string, limit int, cursor string) ([]StudentExternalAdmission, string, error) {
	curTime, curID, err := cursorBounds(cursor)
	if err != nil {
		return nil, "", err
	}
	rows, err := tx.Query(ctx, `
		SELECT a.id::text, a.college_name, a.course_label, a.status,
		       COALESCE(to_char(a.reviewed_at, 'YYYY-MM-DD HH24:MI'), ''),
		       a.review_reason, COALESCE(m.status, ''), a.created_at
		  FROM crm.guide_external_admissions a
		  LEFT JOIN crm.external_admission_memberships m ON m.submission_id = a.id
		 WHERE a.student_user_id = $1::uuid
		   AND a.status IN ('verified', 'rejected')
		   AND ($2::timestamptz IS NULL OR (a.created_at, a.id) < ($2::timestamptz, $3::uuid))
		 ORDER BY a.created_at DESC, a.id DESC
		 LIMIT $4`, studentID, curTime, curID, limit+1)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()
	out := []StudentExternalAdmission{}
	times := []time.Time{}
	for rows.Next() {
		var x StudentExternalAdmission
		var raw time.Time
		if err := rows.Scan(&x.ID, &x.CollegeName, &x.CourseLabel, &x.Status,
			&x.ReviewedAt, &x.ReviewReason, &x.MembershipStatus, &raw); err != nil {
			return nil, "", err
		}
		out = append(out, x)
		times = append(times, raw)
	}
	if err := rows.Err(); err != nil {
		return nil, "", err
	}
	next := ""
	if len(out) > limit {
		next = encodePageCursor(times[limit-1], out[limit-1].ID)
		out = out[:limit]
	}
	return out, next, nil
}

// RoutingRule is a dedicated-guide routing rule.
type RoutingRule struct {
	ID          string `json:"id"`
	GuideEmail  string `json:"guide_email"`
	CollegeName string `json:"college_name"`
	State       string `json:"state"`
	Active      bool   `json:"active"`
}

// ListRouting returns every routing rule.
func (r *Repository) ListRouting(ctx context.Context, tx pgx.Tx) ([]RoutingRule, error) {
	rows, err := tx.Query(ctx, `
		SELECT r.id::text, u.email::text,
		       COALESCE(c.name, ''), COALESCE(r.state, ''), r.active
		  FROM crm.guide_routing_rules r
		  JOIN platform.users u ON u.id = r.guide_id
		  LEFT JOIN catalog.colleges c ON c.id = r.college_id
		 ORDER BY r.created_at DESC
		 LIMIT 200`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []RoutingRule{}
	for rows.Next() {
		var x RoutingRule
		if err := rows.Scan(&x.ID, &x.GuideEmail, &x.CollegeName, &x.State, &x.Active); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// CreateRouting inserts one rule for an existing guide.
func (r *Repository) CreateRouting(ctx context.Context, tx pgx.Tx, guideEmail, collegeID, state, createdBy string) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO crm.guide_routing_rules (guide_id, college_id, state, created_by)
		SELECT u.id, NULLIF($2, '')::uuid, NULLIF($3, ''), $4
		  FROM platform.users u
		 WHERE u.email = $1 AND u.role = 'guide'`, guideEmail, collegeID, state, createdBy)
	return err
}

// DeleteRouting deactivates a rule (rules are never hard-deleted).
func (r *Repository) DeleteRouting(ctx context.Context, tx pgx.Tx, id string) error {
	tag, err := tx.Exec(ctx, `UPDATE crm.guide_routing_rules SET active = false WHERE id = $1`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return errors.New("rule not found")
	}
	return nil
}
