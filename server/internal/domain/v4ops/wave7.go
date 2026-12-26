// wave7.go — Wave 7 Learning Hub + Student Benefits + public certificate verify
// on migration 150: provider KYC, versioned moderated courses and offers,
// enrolments with verified access, claim tokens, certificates, enquiries,
// provider refunds with success-fee adjustment.
package v4ops

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

func (h *Handler) RegisterWave7(r chi.Router) {
	r.Route("/learning", func(r chi.Router) {
		r.Get("/profile", h.Wave7PartnerProfile)
		r.Put("/profile", h.Wave7PartnerSubmitKYC)
		r.Get("/courses", h.Wave7PartnerCourses)
		r.Post("/courses", h.Wave7PartnerCreateCourse)
		r.Get("/offers", h.Wave7PartnerOffers)
		r.Post("/offers", h.Wave7PartnerCreateOffer)
		r.Get("/enrolments", h.Wave7PartnerEnrolments)
		r.Post("/enrolments/{id}/verify", h.Wave7PartnerVerifyEnrolment)
		r.Post("/enrolments/{id}/certificate", h.Wave7PartnerIssueCertificate)
		r.Post("/enrolments/{id}/refunds", h.Wave7PartnerRecordRefund)
		r.Get("/enquiries", h.Wave7PartnerEnquiries)
	})
	r.Route("/student/learning", func(r chi.Router) {
		r.Get("/courses", h.Wave7StudentCourses)
		r.Post("/courses/{id}/enrol", h.Wave7StudentEnrol)
		r.Get("/requests", h.Wave7StudentRequests)
		r.Post("/offers/{id}/redeem", h.Wave7StudentRedeemOffer)
		r.Post("/courses/{id}/enquiry", h.Wave7StudentEnquiry)
	})
	r.Route("/student/benefits", func(r chi.Router) {
		r.Get("/", h.Wave7StudentBenefits)
		r.Post("/offers/{id}/claim", h.Wave7StudentClaimBenefit)
	})
	r.Route("/admin/learning", func(r chi.Router) {
		r.Get("/partners", h.Wave7AdminPartners)
		r.Post("/partners/{email}/status", h.Wave7AdminPartnerStatus)
		r.Get("/courses", h.Wave7AdminCourses)
		r.Post("/courses/{id}/moderate", h.Wave7AdminModerateCourse)
		r.Get("/offers", h.Wave7AdminOffers)
		r.Post("/offers/{id}/moderate", h.Wave7AdminModerateOffer)
	})
	r.Get("/verify/certificate/{ref}", h.Wave7PublicVerifyCertificate)
}

func wave7Refuse(w http.ResponseWriter, reason string) {
	switch reason {
	case "not_found", "not_published":
		// Unpublished offers must stay invisible to students, not acknowledged.
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "not found")
	case "not_learning_account", "not_eligible", "consent_required_or_not_found":
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, strings.ReplaceAll(reason, "_", " "))
	case "invalid_required_fields", "invalid_mode", "invalid_fee_arithmetic", "issuer_required",
		"invalid_discount", "invalid_claim_limit", "invalid_expiry", "invalid_amount", "invalid_decision",
		"consent_required", "message_required", "invalid_kind", "payment_ref_required", "invalid_payment_ref",
		"completion_required", "invalid_body":
		phttp.Fail(w, http.StatusBadRequest, phttp.CodeBadRequest, strings.ReplaceAll(reason, "_", " "))
	default:
		phttp.Fail(w, http.StatusConflict, phttp.Code(reason), strings.ReplaceAll(reason, "_", " "))
	}
}

func (h *Handler) wave7ModuleGate(w http.ResponseWriter, r *http.Request, key string) bool {
	on, err := moduleEnabled(r, key)
	if err != nil {
		writeWorkflowError(w, err)
		return false
	}
	if !on {
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "module not released")
		return false
	}
	return true
}

func wave7PartnerOwner(w http.ResponseWriter, r *http.Request) (string, bool) {
	email := strings.TrimSpace(pmw.GetEmail(r.Context()))
	if email == "" {
		wave7Refuse(w, "not_learning_account")
		return "", false
	}
	return email, true
}

func wave7PartnerApproved(tx pgx.Tx, r *http.Request, email string) (string, bool, error) {
	var org, status string
	err := tx.QueryRow(r.Context(), `
		SELECT org_name, status FROM learning.partners WHERE partner_email = $1`, email).Scan(&org, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return org, status == "approved", nil
}

func (h *Handler) Wave7PartnerProfile(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	var org, status, reg, auth, issuer string
	var claims bool
	err := tx.QueryRow(r.Context(), `
		SELECT org_name, status, registration_evidence, authority_evidence, issuer_evidence, claims_issuer
		  FROM learning.partners WHERE partner_email = $1`, email).Scan(&org, &status, &reg, &auth, &issuer, &claims)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.JSON(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"profile": map[string]any{
		"partner_email": email, "org_name": org, "status": status,
		"registration_evidence": reg, "authority_evidence": auth,
		"issuer_evidence": issuer, "claims_issuer": claims,
	}})
}

func (h *Handler) Wave7PartnerSubmitKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	var in struct {
		OrgName              string `json:"org_name"`
		RegistrationEvidence string `json:"registration_evidence"`
		AuthorityEvidence    string `json:"authority_evidence"`
		IssuerEvidence       string `json:"issuer_evidence"`
		ClaimsIssuer         bool   `json:"claims_issuer"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	in.OrgName = strings.TrimSpace(in.OrgName)
	in.RegistrationEvidence = strings.TrimSpace(in.RegistrationEvidence)
	in.AuthorityEvidence = strings.TrimSpace(in.AuthorityEvidence)
	in.IssuerEvidence = strings.TrimSpace(in.IssuerEvidence)
	if len(in.OrgName) < 2 || len(in.RegistrationEvidence) < 3 || len(in.AuthorityEvidence) < 3 {
		wave7Refuse(w, "invalid_required_fields")
		return
	}
	if in.ClaimsIssuer && len(in.IssuerEvidence) < 3 {
		wave7Refuse(w, "issuer_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		INSERT INTO learning.partners (partner_email, org_name, registration_evidence, authority_evidence,
		                               issuer_evidence, claims_issuer, status)
		VALUES ($1, $2, $3, $4, $5, $6, 'pending_review')
		ON CONFLICT (partner_email) DO UPDATE SET
		    org_name = EXCLUDED.org_name,
		    registration_evidence = EXCLUDED.registration_evidence,
		    authority_evidence = EXCLUDED.authority_evidence,
		    issuer_evidence = EXCLUDED.issuer_evidence,
		    claims_issuer = EXCLUDED.claims_issuer,
		    status = CASE WHEN learning.partners.status = 'approved' THEN 'approved' ELSE 'pending_review' END,
		    updated_at = now()
		RETURNING status`, email, in.OrgName, in.RegistrationEvidence, in.AuthorityEvidence,
		in.IssuerEvidence, in.ClaimsIssuer).Scan(&status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"status": status, "message": "Verification submitted"})
}

func (h *Handler) Wave7PartnerCourses(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, programme, batch, mode, fee_minor, discount_minor, final_fee_minor, version, status,
		       certificate_available, certificate_issuer
		  FROM learning.courses WHERE partner_email = $1 ORDER BY created_at DESC, version DESC LIMIT 100`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, programme, batch, mode, status, issuer string
		var fee, discount, final, version int
		var cert bool
		if err := rows.Scan(&id, &programme, &batch, &mode, &fee, &discount, &final, &version, &status, &cert, &issuer); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "programme": programme, "batch": batch, "mode": mode,
			"fee_minor": fee, "discount_minor": discount, "final_fee_minor": final,
			"version": version, "status": status, "certificate_available": cert,
			"certificate_issuer": issuer,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"courses": out})
}

func (h *Handler) Wave7PartnerCreateCourse(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	var in struct {
		Programme            string `json:"programme"`
		Syllabus             string `json:"syllabus"`
		Batch                string `json:"batch"`
		Eligibility          string `json:"eligibility"`
		Mode                 string `json:"mode"`
		FeeMinor             int    `json:"fee_minor"`
		DiscountMinor        int    `json:"discount_minor"`
		CertificateAvailable bool   `json:"certificate_available"`
		CertificateIssuer    string `json:"certificate_issuer"`
		RefundTerms          string `json:"refund_terms"`
	}
	if !decodeStrict(w, r, &in, 32<<10) {
		return
	}
	in.Programme = strings.TrimSpace(in.Programme)
	in.Syllabus = strings.TrimSpace(in.Syllabus)
	in.Batch = strings.TrimSpace(in.Batch)
	in.Eligibility = strings.TrimSpace(in.Eligibility)
	in.CertificateIssuer = strings.TrimSpace(in.CertificateIssuer)
	in.RefundTerms = strings.TrimSpace(in.RefundTerms)
	in.Mode = strings.TrimSpace(in.Mode)
	if len(in.Programme) < 2 || len(in.Syllabus) < 5 || len(in.Batch) < 2 ||
		len(in.Eligibility) < 2 || len(in.RefundTerms) < 2 {
		wave7Refuse(w, "invalid_required_fields")
		return
	}
	if in.Mode != "classroom" && in.Mode != "online" && in.Mode != "hybrid" {
		wave7Refuse(w, "invalid_mode")
		return
	}
	if in.FeeMinor < 0 || in.DiscountMinor < 0 || in.DiscountMinor > in.FeeMinor {
		wave7Refuse(w, "invalid_fee_arithmetic")
		return
	}
	if in.CertificateAvailable && len(in.CertificateIssuer) < 2 {
		wave7Refuse(w, "issuer_required")
		return
	}
	if !in.CertificateAvailable {
		in.CertificateIssuer = ""
	}
	finalFee := in.FeeMinor - in.DiscountMinor
	tx := pmw.GetTx(r.Context())
	org, approved, err := wave7PartnerApproved(tx, r, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if org == "" {
		wave7Refuse(w, "kyc_required")
		return
	}
	if !approved {
		wave7Refuse(w, "kyc_required")
		return
	}
	var version int
	if err := tx.QueryRow(r.Context(), `
		SELECT COALESCE(MAX(version), 0) + 1 FROM learning.courses
		 WHERE partner_email = $1 AND programme = $2`, email, in.Programme).Scan(&version); err != nil {
		writeWorkflowError(w, err)
		return
	}
	var id, status string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.courses (partner_email, partner_org, programme, syllabus, batch, eligibility, mode,
		                              fee_minor, discount_minor, final_fee_minor, certificate_available,
		                              certificate_issuer, refund_terms, version, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending_moderation')
		RETURNING id::text, status`, email, org, in.Programme, in.Syllabus, in.Batch, in.Eligibility, in.Mode,
		in.FeeMinor, in.DiscountMinor, finalFee, in.CertificateAvailable, in.CertificateIssuer,
		in.RefundTerms, version).Scan(&id, &status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"course_id": id, "version": version, "status": status, "final_fee_minor": finalFee,
	})
}

func (h *Handler) Wave7PartnerOffers(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT o.id::text, o.course_id::text, c.programme, o.price_minor, o.discount_minor, o.final_price_minor,
		       o.claim_limit, o.claimed_count, o.expires_at, o.status
		  FROM learning.offers o JOIN learning.courses c ON c.id = o.course_id
		 WHERE o.partner_email = $1 ORDER BY o.created_at DESC LIMIT 100`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, courseID, programme, status string
		var price, discount, final, limit, claimed int
		var expires time.Time
		if err := rows.Scan(&id, &courseID, &programme, &price, &discount, &final, &limit, &claimed, &expires, &status); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "course_id": courseID, "programme": programme, "price_minor": price,
			"discount_minor": discount, "final_price_minor": final, "claim_limit": limit,
			"claimed_count": claimed, "expires_at": expires.UTC().Format(time.RFC3339), "status": status,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"offers": out})
}

func (h *Handler) Wave7PartnerCreateOffer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	var in struct {
		CourseID        string `json:"course_id"`
		Eligibility     string `json:"eligibility"`
		PriceMinor      int    `json:"price_minor"`
		DiscountMinor   int    `json:"discount_minor"`
		FinalPriceMinor int    `json:"final_price_minor"`
		ClaimLimit      int    `json:"claim_limit"`
		ExpiresAt       string `json:"expires_at"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	in.Eligibility = strings.TrimSpace(in.Eligibility)
	if !phttp.ValidUUID(strings.TrimSpace(in.CourseID)) || len(in.Eligibility) < 2 {
		wave7Refuse(w, "invalid_required_fields")
		return
	}
	if in.PriceMinor < 0 || in.DiscountMinor < 0 || in.DiscountMinor > in.PriceMinor ||
		in.FinalPriceMinor != in.PriceMinor-in.DiscountMinor {
		wave7Refuse(w, "invalid_fee_arithmetic")
		return
	}
	if in.ClaimLimit < 1 || in.ClaimLimit > 100000 {
		wave7Refuse(w, "invalid_claim_limit")
		return
	}
	expires, err := time.Parse(time.RFC3339, strings.TrimSpace(in.ExpiresAt))
	if err != nil || !expires.After(time.Now()) {
		wave7Refuse(w, "invalid_expiry")
		return
	}
	tx := pmw.GetTx(r.Context())
	var courseStatus string
	err = tx.QueryRow(r.Context(), `
		SELECT status FROM learning.courses WHERE id = $1::uuid AND partner_email = $2`,
		in.CourseID, email).Scan(&courseStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	var id, status string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.offers (partner_email, course_id, eligibility, price_minor, discount_minor,
		                             final_price_minor, claim_limit, expires_at, status)
		VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, 'pending_moderation')
		RETURNING id::text, status`, email, in.CourseID, in.Eligibility, in.PriceMinor, in.DiscountMinor,
		in.FinalPriceMinor, in.ClaimLimit, expires).Scan(&id, &status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"offer_id": id, "status": status})
}

func (h *Handler) Wave7PartnerEnrolments(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT e.id::text, e.course_id::text, c.programme, e.student_email, e.kind, e.payment_ref, e.status,
		       e.payment_verified, e.access_info, (e.invoice_event_at IS NOT NULL),
		       COALESCE(ce.verification_ref, ''),
		       to_char(e.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM learning.enrolments e
		  JOIN learning.courses c ON c.id = e.course_id
		  LEFT JOIN learning.certificates ce ON ce.enrolment_id = e.id
		 WHERE e.partner_email = $1 ORDER BY e.created_at DESC LIMIT 200`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, courseID, programme, studentEmail, kind, payRef, status, access, certRef, created string
		var payVerified, invoiced bool
		if err := rows.Scan(&id, &courseID, &programme, &studentEmail, &kind, &payRef, &status,
			&payVerified, &access, &invoiced, &certRef, &created); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "course_id": courseID, "programme": programme, "student_email": studentEmail,
			"kind": kind, "payment_ref": payRef, "status": status, "payment_verified": payVerified,
			"access_info": access, "invoice_event": invoiced, "certificate_ref": certRef, "created_at": created,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"enrolments": out})
}

func (h *Handler) Wave7PartnerVerifyEnrolment(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid enrolment id")
		return
	}
	var in struct {
		Kind       string `json:"kind"`
		PaymentRef string `json:"payment_ref"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	in.Kind = strings.TrimSpace(in.Kind)
	in.PaymentRef = strings.TrimSpace(in.PaymentRef)
	if in.Kind != "free" && in.Kind != "paid" {
		wave7Refuse(w, "invalid_kind")
		return
	}
	if in.Kind == "paid" {
		if len(in.PaymentRef) < 4 {
			wave7Refuse(w, "payment_ref_required")
			return
		}
		upper := strings.ToUpper(in.PaymentRef)
		if strings.Contains(upper, "MOCK") || strings.Contains(upper, "SANDBOX") || strings.Contains(upper, "FAKE") {
			wave7Refuse(w, "invalid_payment_ref")
			return
		}
	}
	tx := pmw.GetTx(r.Context())
	var status, programme, batch string
	var invoice bool
	err := tx.QueryRow(r.Context(), `
		SELECT e.status, c.programme, c.batch, (e.invoice_event_at IS NOT NULL)
		  FROM learning.enrolments e JOIN learning.courses c ON c.id = e.course_id
		 WHERE e.id = $1::uuid AND e.partner_email = $2`, id, email).Scan(&status, &programme, &batch, &invoice)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "active" || status == "refunded" {
		wave7Refuse(w, "already_verified")
		return
	}
	access := "Access granted for " + programme + " (batch " + batch + "). Joining instructions were sent to the student's registered email."
	var payRef string
	var payVerified bool
	if in.Kind == "paid" {
		payRef = in.PaymentRef
		payVerified = true
	}
	var invoiceAt string
	err = tx.QueryRow(r.Context(), `
		UPDATE learning.enrolments
		   SET status = 'active', kind = $3, payment_ref = $4, payment_verified = $5,
		       access_info = $6, invoice_event_at = COALESCE(invoice_event_at, now()), updated_at = now()
		 WHERE id = $1::uuid AND partner_email = $2 AND status = 'pending'
		RETURNING to_char(invoice_event_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')`,
		id, email, in.Kind, payRef, payVerified, access).Scan(&invoiceAt)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "already_verified")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"status": "active", "kind": in.Kind, "access_info": access, "invoice_event_at": invoiceAt,
		"message": "Enrolment verified and access granted.",
	})
}

func (h *Handler) Wave7PartnerIssueCertificate(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid enrolment id")
		return
	}
	var in struct {
		CompletionNote string `json:"completion_note"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	in.CompletionNote = strings.TrimSpace(in.CompletionNote)
	if len(in.CompletionNote) < 5 {
		wave7Refuse(w, "completion_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status, programme, issuer string
	var certAvail bool
	var studentID, studentEmail string
	err := tx.QueryRow(r.Context(), `
		SELECT e.status, c.programme, c.certificate_available, c.certificate_issuer, e.student_id::text, e.student_email
		  FROM learning.enrolments e JOIN learning.courses c ON c.id = e.course_id
		 WHERE e.id = $1::uuid AND e.partner_email = $2`, id, email).
		Scan(&status, &programme, &certAvail, &issuer, &studentID, &studentEmail)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "active" {
		wave7Refuse(w, "not_active")
		return
	}
	if !certAvail || len(strings.TrimSpace(issuer)) < 2 {
		wave7Refuse(w, "certificate_unavailable")
		return
	}
	var ref, issuedAt string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.certificates (enrolment_id, partner_email, course_id, student_id, student_email,
		                                   issuer, verification_ref, status, completion_note)
		SELECT e.id, $2, e.course_id, $3::uuid, $4, $5,
		       'ARV-CERT-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16)),
		       'issued', $6
		  FROM learning.enrolments e WHERE e.id = $1::uuid
		RETURNING verification_ref, to_char(issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')`,
		id, email, studentID, studentEmail, issuer, in.CompletionNote).Scan(&ref, &issuedAt)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			wave7Refuse(w, "already_issued")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"verification_ref": ref, "status": "issued", "issuer": issuer, "programme": programme, "issued_at": issuedAt,
	})
}

func (h *Handler) Wave7PartnerRecordRefund(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid enrolment id")
		return
	}
	var in struct {
		AmountMinor       int    `json:"amount_minor"`
		ProviderRefundRef string `json:"provider_refund_ref"`
		Reason            string `json:"reason"`
		VerifiedRefund    bool   `json:"verified_refund"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	in.ProviderRefundRef = strings.TrimSpace(in.ProviderRefundRef)
	in.Reason = strings.TrimSpace(in.Reason)
	if in.AmountMinor <= 0 {
		wave7Refuse(w, "invalid_amount")
		return
	}
	if !in.VerifiedRefund || len(in.ProviderRefundRef) < 3 {
		wave7Refuse(w, "verified_refund_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		SELECT status FROM learning.enrolments WHERE id = $1::uuid AND partner_email = $2`, id, email).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refunded" {
		wave7Refuse(w, "refund_already_recorded")
		return
	}
	adjustment := (in.AmountMinor * 10) / 100
	var refundID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.refunds (enrolment_id, partner_email, amount_minor, provider_refund_ref, reason,
		                              success_fee_adjustment_minor, recorded_by)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7)
		RETURNING id::text`, id, email, in.AmountMinor, in.ProviderRefundRef, in.Reason, adjustment, email).Scan(&refundID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			wave7Refuse(w, "refund_already_recorded")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `
		UPDATE learning.enrolments SET status = 'refunded', updated_at = now()
		 WHERE id = $1::uuid AND partner_email = $2`, id, email); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"refund_id": refundID, "status": "refunded", "amount_minor": in.AmountMinor,
		"success_fee_adjustment_minor": adjustment,
	})
}

func (h *Handler) Wave7PartnerEnquiries(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "learning") {
		return
	}
	email, ok := wave7PartnerOwner(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT q.id::text, q.reference, c.programme, q.student_email, q.message, q.status,
		       to_char(q.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM learning.enquiries q JOIN learning.courses c ON c.id = q.course_id
		 WHERE q.partner_email = $1 ORDER BY q.created_at DESC LIMIT 100`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, ref, programme, studentEmail, message, status, created string
		if err := rows.Scan(&id, &ref, &programme, &studentEmail, &message, &status, &created); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "reference": ref, "programme": programme, "student_email": studentEmail,
			"message": message, "status": status, "created_at": created,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"enquiries": out})
}

func (h *Handler) Wave7StudentCourses(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "learning_hub") {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	mode := strings.TrimSpace(r.URL.Query().Get("mode"))
	maxFee := strings.TrimSpace(r.URL.Query().Get("max_fee_minor"))
	if maxFee != "" {
		n := 0
		for _, ch := range maxFee {
			if ch < '0' || ch > '9' {
				phttp.Error(w, http.StatusBadRequest, "max_fee_minor must be a non-negative integer")
				return
			}
			n = n*10 + int(ch-'0')
		}
		maxFee = itoa(n)
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT DISTINCT ON (c.partner_email, c.programme)
		       c.id::text, c.partner_org, c.programme, c.syllabus, c.batch, c.eligibility, c.mode,
		       c.fee_minor, c.discount_minor, c.final_fee_minor, c.certificate_available, c.certificate_issuer,
		       c.refund_terms, c.version
		  FROM learning.courses c JOIN learning.partners p ON p.partner_email = c.partner_email AND p.status = 'approved'
		 WHERE c.status = 'published'
		   AND ($1 = '' OR c.programme ILIKE '%' || $1 || '%' OR c.syllabus ILIKE '%' || $1 || '%' OR c.partner_org ILIKE '%' || $1 || '%')
		   AND ($2 = '' OR c.mode = $2)
		   AND ($3 = '' OR c.final_fee_minor <= $3::int)
		 ORDER BY c.partner_email, c.programme, c.version DESC, c.created_at DESC LIMIT 200`,
		q, mode, maxFee)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, org, programme, syllabus, batch, eligibility, mode, issuer, refund string
		var fee, discount, final, version int
		var cert bool
		if err := rows.Scan(&id, &org, &programme, &syllabus, &batch, &eligibility, &mode,
			&fee, &discount, &final, &cert, &issuer, &refund, &version); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "partner_org": org, "programme": programme, "syllabus": syllabus,
			"batch": batch, "eligibility": eligibility, "mode": mode, "fee_minor": fee,
			"discount_minor": discount, "final_fee_minor": final, "certificate_available": cert,
			"certificate_issuer": issuer, "refund_terms": refund, "version": version,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"courses": out})
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	neg := n < 0
	if neg {
		n = -n
	}
	var b [20]byte
	i := len(b)
	for n > 0 {
		i--
		b[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		b[i] = '-'
	}
	return string(b[i:])
}

func (h *Handler) Wave7StudentEnrol(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "learning_hub") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	studentEmail := strings.TrimSpace(pmw.GetEmail(r.Context()))
	courseID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(courseID) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var in struct {
		Kind    string `json:"kind"`
		OfferID string `json:"offer_id"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	in.Kind = strings.TrimSpace(in.Kind)
	in.OfferID = strings.TrimSpace(in.OfferID)
	if in.Kind == "" {
		in.Kind = "free"
	}
	if in.Kind != "free" && in.Kind != "paid" {
		wave7Refuse(w, "invalid_kind")
		return
	}
	if in.OfferID != "" && !phttp.ValidUUID(in.OfferID) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var partnerEmail, status string
	err := tx.QueryRow(r.Context(), `
		SELECT partner_email, status FROM learning.courses WHERE id = $1::uuid`, courseID).Scan(&partnerEmail, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "published" {
		wave7Refuse(w, "course_not_published")
		return
	}
	var offerID *string
	if in.OfferID != "" {
		var oStatus string
		var expires time.Time
		err := tx.QueryRow(r.Context(), `
			SELECT status, expires_at FROM learning.offers WHERE id = $1::uuid AND course_id = $2::uuid`,
			in.OfferID, courseID).Scan(&oStatus, &expires)
		if errors.Is(err, pgx.ErrNoRows) {
			wave7Refuse(w, "not_found")
			return
		}
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
		if oStatus != "published" || !expires.After(time.Now()) {
			wave7Refuse(w, "offer_expired")
			return
		}
		offerID = &in.OfferID
	}
	var id, enrolStatus string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.enrolments (course_id, offer_id, partner_email, student_id, student_email, kind, status)
		VALUES ($1::uuid, $2, $3, $4::uuid, $5, $6, 'pending')
		RETURNING id::text, status`, courseID, offerID, partnerEmail, uid, studentEmail, in.Kind).Scan(&id, &enrolStatus)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			wave7Refuse(w, "already_enrolled")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"enrolment_id": id, "status": enrolStatus, "kind": in.Kind,
		"message": "Enrolment requested. The partner verifies access next.",
	})
}

func (h *Handler) Wave7StudentRequests(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "learning_hub") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT e.id::text, e.course_id::text, c.programme, c.partner_org, c.batch, c.mode,
		       e.kind, e.status, e.access_info, (e.invoice_event_at IS NOT NULL),
		       COALESCE(ce.verification_ref, ''),
		       to_char(e.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM learning.enrolments e JOIN learning.courses c ON c.id = e.course_id
		  LEFT JOIN learning.certificates ce ON ce.enrolment_id = e.id
		 WHERE e.student_id = $1::uuid ORDER BY e.created_at DESC LIMIT 100`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	enrolments := []map[string]any{}
	for rows.Next() {
		var id, courseID, programme, org, batch, mode, kind, status, access, certRef, created string
		var invoiced bool
		if err := rows.Scan(&id, &courseID, &programme, &org, &batch, &mode, &kind, &status,
			&access, &invoiced, &certRef, &created); err != nil {
			writeWorkflowError(w, err)
			return
		}
		enrolments = append(enrolments, map[string]any{
			"id": id, "course_id": courseID, "programme": programme, "partner_org": org,
			"batch": batch, "mode": mode, "kind": kind, "status": status, "access_info": access,
			"invoice_event": invoiced, "certificate_ref": certRef, "created_at": created,
		})
	}
	crows, err := tx.Query(r.Context(), `
		SELECT k.id::text, k.claim_token, k.offer_id::text, c.programme, k.expires_at, k.terms
		  FROM learning.offer_claims k JOIN learning.courses c ON c.id = k.course_id
		 WHERE k.student_id = $1::uuid ORDER BY k.created_at DESC LIMIT 100`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer crows.Close()
	claims := []map[string]any{}
	for crows.Next() {
		var id, token, offerID, programme string
		var expires time.Time
		var terms []byte
		if err := crows.Scan(&id, &token, &offerID, &programme, &expires, &terms); err != nil {
			writeWorkflowError(w, err)
			return
		}
		claims = append(claims, map[string]any{
			"id": id, "claim_token": token, "offer_id": offerID, "programme": programme,
			"expires_at": expires.UTC().Format(time.RFC3339), "terms": string(terms),
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"enrolments": enrolments, "claims": claims})
}

func wave7VerifiedMember(tx pgx.Tx, r *http.Request, uid string) (bool, error) {
	var role string
	var suspended bool
	err := tx.QueryRow(r.Context(), `
		SELECT role::text, suspended FROM platform.users WHERE id = $1::uuid AND deleted_at IS NULL`, uid).
		Scan(&role, &suspended)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return role == "student" && !suspended, nil
}

func wave7RedeemOffer(tx pgx.Tx, r *http.Request, uid, studentEmail, offerID string) (map[string]any, string, error) {
	var claimID, token, courseID, programme, org, refuse *string
	var finalPrice, claimLimit *int
	var expires *time.Time
	err := tx.QueryRow(r.Context(), `
		SELECT claim_id::text, claim_token, course_id::text, programme, partner_org,
		       final_price_minor, claim_limit, expires_at, refuse
		  FROM learning.fn_redeem_offer($1::uuid, $2::uuid, $3)`, offerID, uid, studentEmail).
		Scan(&claimID, &token, &courseID, &programme, &org, &finalPrice, &claimLimit, &expires, &refuse)
	if err != nil {
		return nil, "", err
	}
	if refuse != nil && *refuse != "" {
		return nil, *refuse, nil
	}
	return map[string]any{
		"claim_id": *claimID, "claim_token": *token, "offer_id": offerID, "course_id": *courseID,
		"programme": *programme, "partner_org": *org, "final_price_minor": *finalPrice,
		"claim_limit": *claimLimit, "expires_at": expires.UTC().Format(time.RFC3339),
	}, "", nil
}

func (h *Handler) Wave7StudentRedeemOffer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "learning_hub") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	studentEmail := strings.TrimSpace(pmw.GetEmail(r.Context()))
	offerID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(offerID) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	tx := pmw.GetTx(r.Context())
	res, reason, err := wave7RedeemOffer(tx, r, uid, studentEmail, offerID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if reason != "" {
		wave7Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusCreated, res)
}

func (h *Handler) Wave7StudentEnquiry(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "learning_hub") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	studentEmail := strings.TrimSpace(pmw.GetEmail(r.Context()))
	courseID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(courseID) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var in struct {
		Message string `json:"message"`
		Consent bool   `json:"consent"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	in.Message = strings.TrimSpace(in.Message)
	if !in.Consent {
		wave7Refuse(w, "consent_required")
		return
	}
	if len(in.Message) < 5 || len(in.Message) > 2000 {
		wave7Refuse(w, "message_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var partnerEmail, status string
	err := tx.QueryRow(r.Context(), `
		SELECT partner_email, status FROM learning.courses WHERE id = $1::uuid`, courseID).Scan(&partnerEmail, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "published" {
		wave7Refuse(w, "course_not_published")
		return
	}
	var id, ref string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO learning.enquiries (course_id, partner_email, student_id, student_email, message, consent, reference)
		VALUES ($1::uuid, $2, $3::uuid, $4, $5, true,
		        'ARV-ENQ-' || upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16)))
		RETURNING id::text, reference`, courseID, partnerEmail, uid, studentEmail, in.Message).Scan(&id, &ref)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"enquiry_id": id, "reference": ref, "status": "open"})
}

func (h *Handler) Wave7StudentBenefits(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "student_benefits") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	tx := pmw.GetTx(r.Context())
	member, err := wave7VerifiedMember(tx, r, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !member {
		wave7Refuse(w, "not_eligible")
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT o.id::text, o.course_id::text, c.programme, c.partner_org, o.eligibility,
		       o.final_price_minor, o.claim_limit - o.claimed_count, o.expires_at,
		       EXISTS (SELECT 1 FROM learning.offer_claims k WHERE k.offer_id = o.id AND k.student_id = $1::uuid)
		  FROM learning.offers o JOIN learning.courses c ON c.id = o.course_id
		 WHERE o.status = 'published' AND o.expires_at > now() AND o.claimed_count < o.claim_limit
		   AND c.status = 'published'
		 ORDER BY o.expires_at ASC LIMIT 100`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	benefits := []map[string]any{}
	for rows.Next() {
		var id, courseID, programme, org, eligibility string
		var price, remaining int
		var expires time.Time
		var claimed bool
		if err := rows.Scan(&id, &courseID, &programme, &org, &eligibility, &price, &remaining, &expires, &claimed); err != nil {
			writeWorkflowError(w, err)
			return
		}
		benefits = append(benefits, map[string]any{
			"offer_id": id, "course_id": courseID, "programme": programme, "partner_org": org,
			"eligibility": eligibility, "final_price_minor": price, "remaining": remaining,
			"expires_at": expires.UTC().Format(time.RFC3339), "already_claimed": claimed,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"benefits": benefits})
}

func (h *Handler) Wave7StudentClaimBenefit(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.wave7ModuleGate(w, r, "student_benefits") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	studentEmail := strings.TrimSpace(pmw.GetEmail(r.Context()))
	offerID := chi.URLParam(r, "id")
	if !phttp.ValidUUID(offerID) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	tx := pmw.GetTx(r.Context())
	member, err := wave7VerifiedMember(tx, r, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !member {
		wave7Refuse(w, "not_eligible")
		return
	}
	res, reason, err := wave7RedeemOffer(tx, r, uid, studentEmail, offerID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if reason != "" {
		wave7Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusCreated, res)
}

func (h *Handler) Wave7AdminPartners(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT partner_email, org_name, status, claims_issuer,
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM learning.partners ORDER BY created_at DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var email, org, status, created string
		var claims bool
		if err := rows.Scan(&email, &org, &status, &claims, &created); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"partner_email": email, "org_name": org, "status": status,
			"claims_issuer": claims, "created_at": created,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"partners": out})
}

func (h *Handler) Wave7AdminPartnerStatus(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	email := strings.TrimSpace(chi.URLParam(r, "email"))
	if email == "" {
		phttp.Error(w, http.StatusBadRequest, "invalid partner email")
		return
	}
	var in struct {
		Decision string `json:"decision"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	next := ""
	switch strings.TrimSpace(in.Decision) {
	case "approve":
		next = "approved"
	case "reject":
		next = "rejected"
	default:
		wave7Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		UPDATE learning.partners SET status = $2, updated_at = now()
		 WHERE partner_email = $1 AND status = 'pending_review' RETURNING status`, email, next).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "already_moderated")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"partner_email": email, "status": status})
}

func (h *Handler) Wave7AdminCourses(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, partner_email, partner_org, programme, batch, mode, final_fee_minor, version, status
		  FROM learning.courses ORDER BY created_at DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, email, org, programme, batch, mode, status string
		var fee, version int
		if err := rows.Scan(&id, &email, &org, &programme, &batch, &mode, &fee, &version, &status); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "partner_email": email, "partner_org": org, "programme": programme,
			"batch": batch, "mode": mode, "final_fee_minor": fee, "version": version, "status": status,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"courses": out})
}

func (h *Handler) Wave7AdminModerateCourse(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	next := ""
	switch strings.TrimSpace(in.Decision) {
	case "approve":
		next = "published"
	case "reject":
		next = "rejected"
	default:
		wave7Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		UPDATE learning.courses SET status = $2, moderation_note = $3, updated_at = now()
		 WHERE id = $1::uuid AND status = 'pending_moderation' RETURNING status`,
		id, next, strings.TrimSpace(in.Note)).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "already_moderated")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave7AdminOffers(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT o.id::text, o.partner_email, c.programme, o.price_minor, o.discount_minor, o.final_price_minor,
		       o.claim_limit, o.claimed_count, o.status
		  FROM learning.offers o JOIN learning.courses c ON c.id = o.course_id
		 ORDER BY o.created_at DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, email, programme, status string
		var price, discount, final, limit, claimed int
		if err := rows.Scan(&id, &email, &programme, &price, &discount, &final, &limit, &claimed, &status); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "partner_email": email, "programme": programme, "price_minor": price,
			"discount_minor": discount, "final_price_minor": final, "claim_limit": limit,
			"claimed_count": claimed, "status": status,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"offers": out})
}

func (h *Handler) Wave7AdminModerateOffer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	next := ""
	switch strings.TrimSpace(in.Decision) {
	case "approve":
		next = "published"
	case "reject":
		next = "rejected"
	default:
		wave7Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		UPDATE learning.offers SET status = $2, moderation_note = $3, updated_at = now()
		 WHERE id = $1::uuid AND status = 'pending_moderation' RETURNING status`,
		id, next, strings.TrimSpace(in.Note)).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		wave7Refuse(w, "already_moderated")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave7PublicVerifyCertificate(w http.ResponseWriter, r *http.Request) {
	ref := strings.TrimSpace(chi.URLParam(r, "ref"))
	if len(ref) < 8 || len(ref) > 64 {
		phttp.Error(w, http.StatusBadRequest, "invalid verification reference")
		return
	}
	for _, ch := range ref {
		if !(ch >= 'A' && ch <= 'Z') && !(ch >= 'a' && ch <= 'z') && !(ch >= '0' && ch <= '9') && ch != '-' {
			phttp.Error(w, http.StatusBadRequest, "invalid verification reference")
			return
		}
	}
	tx := pmw.GetTx(r.Context())
	var storedRef, issuer, programme, batch, issuedAt string
	err := tx.QueryRow(r.Context(), `
		SELECT ce.verification_ref, ce.issuer, c.programme, c.batch,
		       to_char(ce.issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
		  FROM learning.certificates ce JOIN learning.courses c ON c.id = ce.course_id
		 WHERE ce.verification_ref = $1 AND ce.status = 'issued'`, ref).
		Scan(&storedRef, &issuer, &programme, &batch, &issuedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "certificate not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"valid": true, "verification_ref": storedRef, "issuer": issuer,
		"programme": programme, "batch": batch, "issued_on": issuedAt,
	})
}
