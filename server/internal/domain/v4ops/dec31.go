// dec31.go — Dec 31 external-admission workflow + Guide Terms (G01–G13).
// ADR-0003. Reuses migration 135 functions on top of the 129/131/134 tables.
package v4ops

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	MaxProofBytes   = 5 * 1024 * 1024
	admissionPrefix = "external-admissions/"
)

var externalHashRe = regexp.MustCompile(`^[0-9a-f]{64}$`)

// LegalAgreement is one server-owned entry of the Guide Terms register.
type LegalAgreement struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Version  string `json:"version"`
	Required bool   `json:"required"`
	Note     string `json:"note,omitempty"`
	TextHash string `json:"text_hash,omitempty"`
}

// agreementTextHash is the canonical sha256 of the agreement text served to
// clients; acceptance must echo this exact hash so a client cannot record an
// arbitrary digest.
func agreementTextHash(a LegalAgreement) string {
	h := sha256.Sum256([]byte(a.ID + "|" + a.Version + "|" + a.Title + "|" + a.Note))
	return hex.EncodeToString(h[:])
}

func agreementsWithHash() []LegalAgreement {
	out := make([]LegalAgreement, len(guideAgreements))
	copy(out, guideAgreements)
	for i := range out {
		out[i].TextHash = agreementTextHash(out[i])
	}
	return out
}

// guideAgreements binds G01–G13 identifiers to the Guide_Terms.pdf (v1.0)
// titles and mandatory declaration wording. Every checkbox starts unchecked;
// text/version hashes are recorded per acceptance.
var guideAgreements = []LegalAgreement{
	{ID: "G01", Title: "Partnership enquiry", Version: "v1",
		Note: "I confirm the accuracy and authority of my submission and consent to contact concerning this enquiry."},
	{ID: "G02", Title: "Registration and account security", Version: "v1",
		Note: "I accept the Student Guide Terms and Conditions. I acknowledge the Privacy Notice."},
	{ID: "G03", Title: "KYC and data protection undertaking", Version: "v1",
		Note: "I certify that my submitted information and documents are genuine. I authorise verification for the stated purposes. I accept the Student Data Protection and Legal Responsibility Undertaking."},
	{ID: "G04", Title: "Guide engagement and code of conduct", Version: "v1",
		Note: "I accept the Guide Engagement Agreement and Code of Conduct. I accept the separately displayed, approved commercial schedule."},
	{ID: "G05", Title: "College mapping and authorisation", Version: "v1",
		Note: "I certify the accuracy of this mapping and will not misrepresent institutional authorisation."},
	{ID: "G06", Title: "Payment, credits and refunds", Version: "v1",
		Note: "I have reviewed and accept the displayed price, validity, payment and refund conditions. I authorise this specific payment."},
	{ID: "G07", Title: "Student lead confidentiality and restricted use", Version: "v1",
		Note: "I will use this student’s permitted information solely for authorised admission assistance. I accept the confidentiality, restricted-use and legal responsibility obligations. I accept the displayed credit deduction, if applicable."},
	{ID: "G08", Title: "Student invitations and assisted applications", Version: "v1",
		Note: "I confirm that I will act only within the student’s recorded authorisation. I will not submit final consent, acceptance or payment on behalf of the student."},
	{ID: "G09", Title: "External admission claim", Version: "v1", Required: true,
		Note: "I certify that the admission and uploaded proof are genuine and not knowingly duplicated. I confirm that the student has authorised linking to the correct account. I accept the displayed claim-specific credit reservation and reversal rules."},
	{ID: "G10", Title: "Offers, quotes and promotions", Version: "v1",
		Note: "I certify that the offer is accurate, authorised and not misleading."},
	{ID: "G11", Title: "Staff access and confidentiality", Version: "v1",
		Note: "Guide owner: I accept responsibility for authorised staff access and compliance. Staff member: I accept the confidentiality, restricted-use and conduct obligations applicable to my access."},
	{ID: "G12", Title: "Dedicated Guide assignment", Version: "v1",
		Note: "I accept the displayed Dedicated Guide scope, duration, service obligations and commercial schedule."},
	{ID: "G13", Title: "Enforcement, suspension and legal remedies", Version: "v1",
		Note: "I accept the Suspension, Termination, Dispute and Legal Remedies Policy."},
}

func validAgreement(id string) (LegalAgreement, bool) {
	for _, a := range guideAgreements {
		if a.ID == id {
			return a, true
		}
	}
	return LegalAgreement{}, false
}

// ExternalClaim is one external-admission row with its Dec 31 fields.
type ExternalClaim struct {
	ID                 string `json:"id"`
	PayerRole          string `json:"payer_role"`
	StudentMobile      string `json:"student_mobile"`
	CollegeName        string `json:"college_name"`
	CourseLabel        string `json:"course_label"`
	Status             string `json:"status"`
	CreditState        string `json:"credit_state"`
	CreditAmount       int    `json:"credit_amount"`
	ProofMime          string `json:"proof_mime"`
	ProofSizeBytes     int    `json:"proof_size_bytes"`
	ProofUploaded      bool   `json:"proof_uploaded"`
	DeclarationVersion string `json:"declaration_version"`
	LinkConfirmed      bool   `json:"link_confirmed"`
	DisputeStatus      string `json:"dispute_status"`
	DisputeReason      string `json:"dispute_reason"`
	NeedsProofDeadline string `json:"needs_proof_deadline"`
	RefundExpiryAt     string `json:"refund_expiry_at"`
	ReviewReason       string `json:"review_reason"`
	SupportVerifiedBy  string `json:"support_verified_by"`
	ReviewedBy         string `json:"reviewed_by"`
	CreatedAt          string `json:"created_at"`
	ReviewedAt         string `json:"reviewed_at"`
}

const externalClaimCols = `
	a.id::text, a.payer_role, a.student_mobile, a.college_name, a.course_label,
	a.status, a.credit_state, a.credit_amount, a.proof_mime,
	COALESCE(a.proof_size_bytes, 0), COALESCE(a.proof_object_key, '') <> '',
	a.declaration_version, a.link_confirmed_at IS NOT NULL, a.dispute_status,
	a.dispute_reason,
	COALESCE(to_char(a.needs_proof_deadline AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
	COALESCE(to_char(a.refund_expiry_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'), ''),
	a.review_reason, COALESCE(a.support_verified_by::text, ''),
	COALESCE(a.reviewed_by::text, ''),
	to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
	COALESCE(to_char(a.reviewed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), '')`

func scanExternalClaim(rows pgx.Rows) (ExternalClaim, error) {
	var c ExternalClaim
	err := rows.Scan(&c.ID, &c.PayerRole, &c.StudentMobile, &c.CollegeName, &c.CourseLabel,
		&c.Status, &c.CreditState, &c.CreditAmount, &c.ProofMime,
		&c.ProofSizeBytes, &c.ProofUploaded, &c.DeclarationVersion, &c.LinkConfirmed,
		&c.DisputeStatus, &c.DisputeReason, &c.NeedsProofDeadline, &c.RefundExpiryAt,
		&c.ReviewReason, &c.SupportVerifiedBy, &c.ReviewedBy, &c.CreatedAt, &c.ReviewedAt)
	return c, err
}

func (r *Repository) queryExternalClaims(ctx context.Context, tx pgx.Tx, where string, args ...any) ([]ExternalClaim, error) {
	rows, err := tx.Query(ctx, `SELECT `+externalClaimCols+`
		FROM crm.guide_external_admissions a WHERE `+where+`
		ORDER BY a.created_at DESC, a.id DESC LIMIT 200`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ExternalClaim{}
	for rows.Next() {
		c, err := scanExternalClaim(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// ListPayerExternalAdmissions lists claims paid by this guide or college user.
func (r *Repository) ListPayerExternalAdmissions(ctx context.Context, tx pgx.Tx, payerID string) ([]ExternalClaim, error) {
	return r.queryExternalClaims(ctx, tx, `COALESCE(a.payer_user_id, a.guide_id) = $1::uuid`, payerID)
}

// ListStudentExternalClaims lists every claim linked to this student
// (including pending, needs_proof, support_verified and disputed).
func (r *Repository) ListStudentExternalClaims(ctx context.Context, tx pgx.Tx, studentID string) ([]ExternalClaim, error) {
	return r.queryExternalClaims(ctx, tx, `a.student_user_id = $1::uuid`, studentID)
}

// ListOpenExternalDisputes returns claims with an open dispute.
func (r *Repository) ListOpenExternalDisputes(ctx context.Context, tx pgx.Tx) ([]ExternalClaim, error) {
	return r.queryExternalClaims(ctx, tx, `a.dispute_status = 'open'`)
}

// HasLegalAcceptance reports whether the actor accepted (agreement, version).
func (r *Repository) HasLegalAcceptance(ctx context.Context, tx pgx.Tx, actor, id, version string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `SELECT system.fn_has_legal_acceptance($1::uuid, $2, $3)`, actor, id, version).Scan(&ok)
	return ok, err
}

// RecordLegalAcceptance stores one immutable acceptance row.
func (r *Repository) RecordLegalAcceptance(ctx context.Context, tx pgx.Tx, actor, id, version, hash, action, refID string) (string, error) {
	var out string
	err := tx.QueryRow(ctx, `SELECT system.fn_record_legal_acceptance($1::uuid, $2, $3, $4, $5, $6)::text`,
		actor, id, version, hash, action, refID).Scan(&out)
	return out, err
}

// LegalAcceptance is one immutable acceptance history row.
type LegalAcceptance struct {
	ID          string `json:"id"`
	AgreementID string `json:"agreement_id"`
	Version     string `json:"version"`
	TextHash    string `json:"text_hash"`
	Action      string `json:"action"`
	RefID       string `json:"ref_id"`
	Outcome     string `json:"outcome"`
	AcceptedAt  string `json:"accepted_at"`
}

func (r *Repository) ListLegalAcceptances(ctx context.Context, tx pgx.Tx, actor string) ([]LegalAcceptance, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, agreement_id, version, text_hash, action, ref_id, outcome,
		       to_char(accepted_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM system.legal_acceptances
		 WHERE actor_id = $1::uuid
		 ORDER BY accepted_at DESC, id DESC LIMIT 200`, actor)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []LegalAcceptance{}
	for rows.Next() {
		var a LegalAcceptance
		if err := rows.Scan(&a.ID, &a.AgreementID, &a.Version, &a.TextHash, &a.Action, &a.RefID, &a.Outcome, &a.AcceptedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// SubmitInput is the v2 submit payload.
type SubmitInput struct {
	StudentMobile      string `json:"student_mobile"`
	CollegeName        string `json:"college_name"`
	CourseLabel        string `json:"course_label"`
	CollegeID          string `json:"college_id"`
	DeclarationVersion string `json:"declaration_version"`
	IdempotencyKey     string `json:"idempotency_key"`
	Proof              []byte
	ProofMime          string
	ProofExt           string
}

func (r *Repository) SubmitExternalV2(ctx context.Context, tx pgx.Tx, actor, payerRole string, in SubmitInput) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `
		SELECT crm.fn_submit_external_admission_v2(
			$1::uuid, $2, $3, $4, $5, '', '', NULL, $6, $7, NULLIF($8, '')::uuid)::text`,
		actor, payerRole, in.StudentMobile, in.CollegeName, in.CourseLabel,
		in.DeclarationVersion, in.IdempotencyKey, in.CollegeID).Scan(&id)
	return id, err
}

func (r *Repository) AttachExternalProof(ctx context.Context, tx pgx.Tx, id, actor, key, mime string, size int) (string, error) {
	var status string
	err := tx.QueryRow(ctx, `SELECT crm.fn_attach_external_admission_proof($1::uuid, $2::uuid, $3, $4, $5)`,
		id, actor, key, mime, size).Scan(&status)
	return status, err
}

func (r *Repository) ConfirmExternalLink(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_student_confirm_link($1::uuid)`, id)
	return err
}

func (r *Repository) DisputeExternalLink(ctx context.Context, tx pgx.Tx, id, reason string) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_student_dispute_link($1::uuid, $2)`, id, reason)
	return err
}

func (r *Repository) VerifyExternalProof(ctx context.Context, tx pgx.Tx, id, verifierEmail string) error {
	var guideID, studentID *string
	var gEmail, sEmail, college, course, status, mobile string
	err := tx.QueryRow(ctx, `
		SELECT guide_id::text, student_user_id::text, guide_email, student_email,
		       college_name, course_label, status, student_mobile
		  FROM crm.fn_support_verify_external_admission($1::uuid, $2)`,
		id, verifierEmail).Scan(&guideID, &studentID, &gEmail, &sEmail, &college, &course, &status, &mobile)
	return err
}

func (r *Repository) ResolveExternalDispute(ctx context.Context, tx pgx.Tx, id string, upheld bool, note, actorEmail string) (string, error) {
	var status string
	err := tx.QueryRow(ctx, `SELECT crm.fn_resolve_external_dispute($1::uuid, $2, $3, $4)`,
		id, upheld, note, actorEmail).Scan(&status)
	return status, err
}

type SweepResult struct {
	ConsentReminders int `json:"consent_reminders"`
	ProofReminders   int `json:"proof_reminders"`
	AutoRejected     int `json:"auto_rejected"`
	ProofsPurged     int `json:"proofs_purged"`
}

func (r *Repository) SweepExternalAdmissions(ctx context.Context, tx pgx.Tx) (SweepResult, error) {
	var res SweepResult
	err := tx.QueryRow(ctx, `
		SELECT consent_reminders, proof_reminders, auto_rejected
		  FROM crm.fn_sweep_external_admissions()`).
		Scan(&res.ConsentReminders, &res.ProofReminders, &res.AutoRejected)
	return res, err
}

type expiredProof struct {
	ID  string
	Key string
}

func (r *Repository) ListExpiredProofs(ctx context.Context, tx pgx.Tx) ([]expiredProof, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, proof_object_key
		  FROM crm.guide_external_admissions
		 WHERE proof_object_key <> ''
		   AND proof_purge_after IS NOT NULL
		   AND proof_purge_after <= now()
		 LIMIT 100`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []expiredProof{}
	for rows.Next() {
		var e expiredProof
		if err := rows.Scan(&e.ID, &e.Key); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (r *Repository) PurgeExternalProof(ctx context.Context, tx pgx.Tx, id string) (string, error) {
	var key string
	err := tx.QueryRow(ctx, `SELECT crm.fn_purge_external_proof($1::uuid)`, id).Scan(&key)
	return key, err
}

func (r *Repository) ExternalProofKey(ctx context.Context, tx pgx.Tx, id string) (string, error) {
	var key string
	err := tx.QueryRow(ctx, `SELECT COALESCE(proof_object_key, '') FROM crm.guide_external_admissions WHERE id = $1::uuid`, id).Scan(&key)
	return key, err
}

// RunExternalSweep runs the Day 3/6 reminders and Day 7 auto-reject sweep on a
// fixed interval. Safe to run repeatedly.
func RunExternalSweep(ctx context.Context, pool *pgxpool.Pool, store objectStore, every time.Duration) {
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			tx, err := pool.Begin(ctx)
			if err != nil {
				continue
			}
			_, _ = tx.Exec(ctx, `SELECT * FROM crm.fn_sweep_external_admissions()`)
			if store != nil {
				repo := NewRepository()
				if expired, qerr := repo.ListExpiredProofs(ctx, tx); qerr == nil {
					for _, e := range expired {
						if store.Delete(ctx, e.Key) == nil {
							_, _ = repo.PurgeExternalProof(ctx, tx, e.ID)
						}
					}
				}
			}
			_ = tx.Commit(ctx)
		}
	}
}

// RegisterDec31 mounts the Dec 31 routes on the API router.
func (h *Handler) RegisterDec31(r chi.Router) {
	r.Post("/college/external-admissions/submit", h.SubmitExternalAdmissionV2)
	r.Get("/college/external-admissions", h.ListCollegeExternalAdmissions)
	r.Post("/college/external-admissions/{id}/proof", h.UploadExternalProof)
	r.Get("/college/external-admissions/{id}/proof-url", h.PayerProofURL)

	r.Post("/guide/external-admissions/submit", h.SubmitExternalAdmissionV2)
	r.Get("/guide/external-admissions", h.ListPayerExternalAdmissions)
	r.Post("/guide/external-admissions/{id}/proof", h.UploadExternalProof)
	r.Get("/guide/external-admissions/{id}/proof-url", h.PayerProofURL)

	r.Post("/student/external-admissions/{id}/confirm-link", h.ConfirmExternalLink)
	r.Post("/student/external-admissions/{id}/dispute", h.DisputeExternalLink)
	r.Get("/student/external-admissions/claims", h.StudentExternalClaims)

	r.Post("/support/queues/external-admissions/{id}/verify", h.VerifyExternalProof)
	r.Post("/support/queues/external-admissions/{id}/proof-url", h.StaffProofURL)

	r.Get("/support/queues/external-disputes", h.ExternalDisputeQueue)
	r.Post("/admin/external-disputes/{id}/resolve", h.ResolveExternalDispute)
	r.Post("/admin/external-admissions/sweep", h.SweepExternalAdmissions)

	r.Get("/guide/legal/agreements", h.LegalAgreements)
	r.Post("/guide/legal/accept", h.AcceptLegalAgreement)
	r.Get("/guide/legal/acceptances", h.LegalAcceptanceHistory)
}

func writeDec31Error(w http.ResponseWriter, err error) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		msg := strings.ToLower(pgErr.Message)
		if strings.Contains(msg, "terms_not_accepted") {
			phttp.Fail(w, http.StatusUnprocessableEntity, phttp.Code("TERMS_NOT_ACCEPTED"),
				"accept the Guide Terms (G09 v1) declaration before submitting")
			return
		}
		if strings.Contains(msg, "student account required") {
			phttp.Fail(w, http.StatusUnprocessableEntity, phttp.CodePreconditionRequired, pgErr.Message)
			return
		}
	}
	writeWorkflowError(w, err)
}

// ── Proof helpers ────────────────────────────────────────────────────────

func validateProofBytes(b []byte) (string, string, error) {
	if len(b) == 0 {
		return "", "", phttp.Coded(http.StatusBadRequest, phttp.CodeProofBadType, "proof file is empty")
	}
	if len(b) > MaxProofBytes {
		return "", "", phttp.Coded(http.StatusRequestEntityTooLarge, phttp.CodeProofTooLarge, "proof must be at most 5 MB")
	}
	mime := http.DetectContentType(b)
	switch mime {
	case "application/pdf":
		return mime, "pdf", nil
	case "image/jpeg":
		return mime, "jpg", nil
	case "image/png":
		return mime, "png", nil
	default:
		return "", "", phttp.Coded(http.StatusBadRequest, phttp.CodeProofBadType, "proof must be PDF, JPG or PNG")
	}
}

// ValidateProofBytes reuses the external-admission proof sniffing (magic bytes,
// PDF/JPG/PNG, 5 MB cap) for other R2-backed proof uploads.
func ValidateProofBytes(b []byte) (string, string, error) { return validateProofBytes(b) }

// RunSLASweep calls system.fn_sla_scan_overdue every interval until ctx ends.
func RunSLASweep(ctx context.Context, pool *pgxpool.Pool, interval time.Duration) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			func() {
				defer func() {
					if rec := recover(); rec != nil {
						slog.Error("v4ops: sla sweep panic", "panic", rec)
					}
				}()
				var scanned int
				if err := pool.QueryRow(ctx, `SELECT system.fn_sla_scan_overdue()`).Scan(&scanned); err != nil {
					slog.Warn("v4ops: sla sweep failed", "error", err)
				}
			}()
		}
	}
}

func proofKey(claimID, ext string) (string, error) {
	var raw [12]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%s/%s.%s", admissionPrefix, claimID, hex.EncodeToString(raw[:]), ext), nil
}

func (h *Handler) storeProof(ctx context.Context, claimID, actor string, proof []byte) (string, string, int, error) {
	if h.store == nil {
		return "", "", 0, errors.New("object storage unavailable")
	}
	mime, ext, err := validateProofBytes(proof)
	if err != nil {
		return "", "", 0, err
	}
	key, err := proofKey(claimID, ext)
	if err != nil {
		return "", "", 0, err
	}
	if err := h.store.Put(ctx, key, bytes.NewReader(proof), mime); err != nil {
		return "", "", 0, err
	}
	status, err := h.repo.AttachExternalProof(ctx, pmw.GetTx(ctx), claimID, actor, key, mime, len(proof))
	if err != nil {
		_ = h.store.Delete(ctx, key)
		return "", "", 0, err
	}
	return status, mime, len(proof), nil
}

// UploadExternalProof handles POST /{guide|college}/external-admissions/{id}/proof.
func (h *Handler) UploadExternalProof(w http.ResponseWriter, r *http.Request) {
	role := pmw.GetRole(r.Context())
	if role != "guide" && role != "college" {
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "guide or college partner role required")
		return
	}
	if !h.require(w, r, role) {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, MaxProofBytes+64*1024)
	if err := r.ParseMultipartForm(MaxProofBytes + 64*1024); err != nil {
		phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, "proof must be a file of at most 5 MB")
		return
	}
	file, _, err := r.FormFile("proof")
	if err != nil {
		file, _, err = r.FormFile("file")
	}
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "proof file is required")
		return
	}
	defer file.Close()
	buf, err := io.ReadAll(io.LimitReader(file, MaxProofBytes+1))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "could not read proof file")
		return
	}
	if len(buf) > MaxProofBytes {
		phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, "proof must be at most 5 MB")
		return
	}
	status, mime, size, err := h.storeProof(r.Context(), id, pmw.GetUserID(r.Context()), buf)
	if err != nil {
		if strings.Contains(err.Error(), "at most 5 MB") {
			phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, err.Error())
			return
		}
		if strings.Contains(err.Error(), "PDF, JPG or PNG") || strings.Contains(err.Error(), "empty") {
			phttp.Error(w, http.StatusBadRequest, err.Error())
			return
		}
		if strings.Contains(err.Error(), "object storage") {
			phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, err.Error())
			return
		}
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "status": status, "proof_mime": mime, "proof_size_bytes": size,
	})
}

// SubmitExternalAdmissionV2 handles POST /{guide|college}/external-admissions/submit.
// Accepts JSON or multipart (fields + optional "proof" file).
func (h *Handler) SubmitExternalAdmissionV2(w http.ResponseWriter, r *http.Request) {
	role := pmw.GetRole(r.Context())
	if role != "guide" && role != "college" {
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "guide or college partner role required")
		return
	}
	if !h.require(w, r, role) {
		return
	}
	var in SubmitInput
	ct := r.Header.Get("Content-Type")
	if strings.HasPrefix(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, MaxProofBytes+256*1024)
		if err := r.ParseMultipartForm(MaxProofBytes + 256*1024); err != nil {
			phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, "upload exceeds 5 MB")
			return
		}
		in.StudentMobile = r.FormValue("student_mobile")
		in.CollegeName = r.FormValue("college_name")
		in.CourseLabel = r.FormValue("course_label")
		in.CollegeID = r.FormValue("college_id")
		in.DeclarationVersion = r.FormValue("declaration_version")
		in.IdempotencyKey = r.FormValue("idempotency_key")
		if file, _, err := r.FormFile("proof"); err == nil {
			defer file.Close()
			buf, rerr := io.ReadAll(io.LimitReader(file, MaxProofBytes+1))
			if rerr != nil {
				phttp.Error(w, http.StatusBadRequest, "could not read proof file")
				return
			}
			if len(buf) > MaxProofBytes {
				phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, "proof must be at most 5 MB")
				return
			}
			in.Proof = buf
		}
	} else {
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&in); err != nil {
			phttp.Error(w, http.StatusBadRequest, "invalid body")
			return
		}
	}
	in.StudentMobile = strings.TrimSpace(in.StudentMobile)
	in.CollegeName = strings.TrimSpace(in.CollegeName)
	in.CourseLabel = strings.TrimSpace(in.CourseLabel)
	in.DeclarationVersion = strings.TrimSpace(in.DeclarationVersion)
	in.IdempotencyKey = strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if in.IdempotencyKey == "" {
		in.IdempotencyKey = strings.TrimSpace(r.FormValue("idempotency_key"))
	}
	if !externalMobileRe.MatchString(in.StudentMobile) || in.CollegeName == "" || in.CourseLabel == "" ||
		len(in.CollegeName) > 200 || len(in.CourseLabel) > 200 {
		phttp.Error(w, http.StatusBadRequest, "mobile must be 10 digits and college/course required")
		return
	}
	if !externalKeyRe.MatchString(in.IdempotencyKey) {
		phttp.Error(w, http.StatusBadRequest, "Idempotency-Key header or idempotency_key field is required")
		return
	}
	if in.DeclarationVersion != "v1" {
		phttp.Fail(w, http.StatusUnprocessableEntity, phttp.Code("TERMS_NOT_ACCEPTED"),
			"the v1 declaration must be accepted (unchecked by default)")
		return
	}
	if len(in.Proof) > 0 {
		if _, _, err := validateProofBytes(in.Proof); err != nil {
			status := http.StatusBadRequest
			if strings.Contains(err.Error(), "5 MB") {
				status = http.StatusRequestEntityTooLarge
			}
			phttp.Error(w, status, err.Error())
			return
		}
	}
	if role == "college" {
		if in.CollegeID == "" {
			in.CollegeID = pmw.GetCollegeID(r.Context())
		}
		if in.CollegeID != "" && !phttp.ValidUUID(in.CollegeID) {
			phttp.Error(w, http.StatusBadRequest, "invalid college_id")
			return
		}
	} else {
		in.CollegeID = ""
	}
	tx := pmw.GetTx(r.Context())
	actor := pmw.GetUserID(r.Context())
	ok, err := h.repo.HasLegalAcceptance(r.Context(), tx, actor, "G09", "v1")
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if !ok {
		phttp.Fail(w, http.StatusUnprocessableEntity, phttp.Code("TERMS_NOT_ACCEPTED"),
			"accept the Guide Terms (G09 v1) declaration before submitting")
		return
	}
	id, err := h.repo.SubmitExternalV2(r.Context(), tx, actor, role, in)
	if err != nil {
		writeDec31Error(w, err)
		return
	}
	status := "needs_proof"
	if len(in.Proof) > 0 {
		st, _, _, uerr := h.storeProof(r.Context(), id, actor, in.Proof)
		if uerr != nil {
			// The claim exists in needs_proof; surface the upload failure.
			writeDec31Error(w, uerr)
			return
		}
		status = st
	}
	claims, _ := h.repo.ListPayerExternalAdmissions(r.Context(), tx, actor)
	out := map[string]any{"id": id, "status": status}
	for _, c := range claims {
		if c.ID == id {
			out["admission"] = c
			break
		}
	}
	phttp.JSON(w, http.StatusCreated, out)
}

func (h *Handler) ListCollegeExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	h.listPayerExternalAdmissions(w, r)
}

func (h *Handler) ListPayerExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide", "college") {
		return
	}
	h.listPayerExternalAdmissions(w, r)
}

func (h *Handler) listPayerExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	rows, err := h.repo.ListPayerExternalAdmissions(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"admissions": rows})
}

func (h *Handler) StudentExternalClaims(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	rows, err := h.repo.ListStudentExternalClaims(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"claims": rows})
}

func (h *Handler) ConfirmExternalLink(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	if err := h.repo.ConfirmExternalLink(r.Context(), pmw.GetTx(r.Context()), id); err != nil {
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "confirmed"})
}

func (h *Handler) DisputeExternalLink(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.DisputeExternalLink(r.Context(), tx, id, strings.TrimSpace(in.Reason)); err != nil {
		writeDec31Error(w, err)
		return
	}
	if err := h.repo.InsertAuditLog(r.Context(), tx, pmw.GetEmail(r.Context()), "student",
		"external_admission.dispute", "external_admission:"+id); err != nil {
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "disputed"})
}

func (h *Handler) VerifyExternalProof(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	if err := h.repo.VerifyExternalProof(r.Context(), pmw.GetTx(r.Context()), id, pmw.GetEmail(r.Context())); err != nil {
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "support_verified"})
}

func (h *Handler) ExternalDisputeQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListOpenExternalDisputes(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"disputes": rows})
}

func (h *Handler) ResolveExternalDispute(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	var in struct {
		Upheld bool   `json:"upheld"`
		Note   string `json:"note"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	status, err := h.repo.ResolveExternalDispute(r.Context(), pmw.GetTx(r.Context()), id, in.Upheld, strings.TrimSpace(in.Note), pmw.GetEmail(r.Context()))
	if err != nil {
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": status})
}

func (h *Handler) SweepExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	tx := pmw.GetTx(r.Context())
	res, err := h.repo.SweepExternalAdmissions(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if h.store != nil {
		expired, err := h.repo.ListExpiredProofs(r.Context(), tx)
		if err == nil {
			for _, e := range expired {
				if derr := h.store.Delete(r.Context(), e.Key); derr == nil {
					_, _ = h.repo.PurgeExternalProof(r.Context(), tx, e.ID)
					res.ProofsPurged++
				}
			}
		}
	}
	phttp.JSON(w, http.StatusOK, res)
}

func (h *Handler) proofURL(w http.ResponseWriter, r *http.Request) {
	if h.store == nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "object storage unavailable")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	key, err := h.repo.ExternalProofKey(r.Context(), pmw.GetTx(r.Context()), id)
	if err != nil {
		writeDec31Error(w, err)
		return
	}
	if key == "" {
		phttp.Error(w, http.StatusNotFound, "no proof uploaded")
		return
	}
	url, err := h.store.PresignGet(r.Context(), key, 10*time.Minute)
	if err != nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "could not sign proof link")
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"url": url, "expires_in_seconds": 600})
}

func (h *Handler) StaffProofURL(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	h.proofURL(w, r)
}

func (h *Handler) PayerProofURL(w http.ResponseWriter, r *http.Request) {
	role := pmw.GetRole(r.Context())
	if role != "guide" && role != "college" {
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "guide or college partner role required")
		return
	}
	if !h.require(w, r, role) {
		return
	}
	h.proofURL(w, r)
}

// ── Guide Terms (G01–G13) ────────────────────────────────────────────────

func (h *Handler) LegalAgreements(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide", "college") {
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"agreements": agreementsWithHash()})
}

func (h *Handler) AcceptLegalAgreement(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide", "college") {
		return
	}
	var in struct {
		AgreementID string `json:"agreement_id"`
		Version     string `json:"version"`
		TextHash    string `json:"text_hash"`
		Action      string `json:"action"`
		RefID       string `json:"ref_id"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	in.AgreementID = strings.TrimSpace(in.AgreementID)
	in.Version = strings.TrimSpace(in.Version)
	in.TextHash = strings.ToLower(strings.TrimSpace(in.TextHash))
	ag, ok := validAgreement(in.AgreementID)
	if !ok {
		phttp.Error(w, http.StatusBadRequest, "unknown agreement id (G01–G13)")
		return
	}
	if in.Version == "" {
		in.Version = ag.Version
	}
	if !externalHashRe.MatchString(in.TextHash) {
		phttp.Error(w, http.StatusBadRequest, "text_hash must be a 64-character sha256 hex digest")
		return
	}
	if in.TextHash != agreementTextHash(ag) {
		phttp.Error(w, http.StatusBadRequest, "text_hash does not match the current agreement text")
		return
	}
	if in.Action == "" {
		in.Action = "accept"
	}
	id, err := h.repo.RecordLegalAcceptance(r.Context(), pmw.GetTx(r.Context()),
		pmw.GetUserID(r.Context()), in.AgreementID, in.Version, in.TextHash, in.Action, strings.TrimSpace(in.RefID))
	if err != nil {
		writeDec31Error(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]string{
		"id": id, "agreement_id": in.AgreementID, "version": in.Version, "status": "recorded",
	})
}

func (h *Handler) LegalAcceptanceHistory(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide", "college") {
		return
	}
	rows, err := h.repo.ListLegalAcceptances(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"acceptances": rows, "agreements": agreementsWithHash()})
}
