// wave6.go — Wave 6 Career Hub on migration 149: employer KYC, moderated
// opportunities, consented applications, interviews, offers, joining.
package v4ops

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

func (h *Handler) RegisterWave6(r chi.Router) {
	r.Route("/career", func(r chi.Router) {
		r.Get("/profile", h.Wave6CareerProfile)
		r.Put("/profile", h.Wave6CareerSubmitKYC)
		r.Get("/opportunities", h.Wave6CareerOpportunities)
		r.Post("/opportunities", h.Wave6CareerCreateOpportunity)
		r.Get("/applications", h.Wave6CareerApplications)
		r.Post("/applications/{id}/shortlist", h.Wave6CareerShortlist)
		r.Post("/applications/{id}/interviews", h.Wave6CareerScheduleInterview)
		r.Post("/applications/{id}/offers", h.Wave6CareerSendOffer)
		r.Post("/offers/{id}/joining", h.Wave6CareerVerifyJoining)
	})
	r.Route("/student/career", func(r chi.Router) {
		r.Get("/opportunities", h.Wave6StudentOpportunities)
		r.Post("/opportunities/{id}/apply", h.Wave6StudentApply)
		r.Get("/requests", h.Wave6StudentRequests)
		r.Post("/offers/{id}/respond", h.Wave6StudentRespondOffer)
	})
	r.Route("/admin/career", func(r chi.Router) {
		r.Get("/employers", h.Wave6AdminEmployers)
		r.Post("/employers/{email}/status", h.Wave6AdminEmployerStatus)
		r.Get("/opportunities", h.Wave6AdminOpportunities)
		r.Post("/opportunities/{id}/moderate", h.Wave6AdminModerate)
	})
}

func wave6Refuse(w http.ResponseWriter, reason string) {
	switch reason {
	case "not_found":
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "not found")
	case "not_career_account", "consent_required_or_not_found":
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, strings.ReplaceAll(reason, "_", " "))
	case "evidence_required", "recruitment_fee_not_allowed", "invalid_kind", "required_fields_missing",
		"compensation_status_required", "invalid_mode", "invalid_vacancies", "invalid_deadline",
		"invalid_decision", "valid_time_required", "venue_or_link_required", "offer_fields_required",
		"invalid_start_date", "invalid_expiry", "consent_required", "resume_summary_required", "invalid_body":
		phttp.Fail(w, http.StatusBadRequest, phttp.CodeBadRequest, strings.ReplaceAll(reason, "_", " "))
	default:
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, strings.ReplaceAll(reason, "_", " "))
	}
}

func wave6CareerOwner(w http.ResponseWriter, r *http.Request) (string, bool) {
	email := strings.TrimSpace(pmw.GetEmail(r.Context()))
	if email == "" {
		wave6Refuse(w, "not_career_account")
		return "", false
	}
	return email, true
}

func (h *Handler) Wave6CareerProfile(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	tx := pmw.GetTx(r.Context())
	var id, company, status, mandate, created string
	err := tx.QueryRow(r.Context(), `
		SELECT id::text, company_name, status, mandate_evidence, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		FROM career.employer_profiles WHERE partner_email = $1`, email).Scan(&id, &company, &status, &mandate, &created)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.JSON(w, http.StatusOK, map[string]any{"profile": nil})
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"profile": map[string]any{
		"id": id, "company_name": company, "status": status, "mandate_evidence": mandate,
	}})
}

func (h *Handler) Wave6CareerSubmitKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	var in struct {
		CompanyName        string `json:"company_name"`
		EnterpriseEvidence string `json:"enterprise_evidence"`
		AuthorityEvidence  string `json:"authority_evidence"`
		MandateEvidence    string `json:"mandate_evidence"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	if len(strings.TrimSpace(in.CompanyName)) < 2 || len(strings.TrimSpace(in.EnterpriseEvidence)) < 3 ||
		len(strings.TrimSpace(in.AuthorityEvidence)) < 3 {
		wave6Refuse(w, "evidence_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var id, status string
	err := tx.QueryRow(r.Context(), `
		INSERT INTO career.employer_profiles
		    (partner_email, company_name, enterprise_evidence, authority_evidence, mandate_evidence, status)
		VALUES ($1, $2, $3, $4, $5, 'pending_review')
		ON CONFLICT (partner_email) DO UPDATE SET
		    company_name = EXCLUDED.company_name,
		    enterprise_evidence = EXCLUDED.enterprise_evidence,
		    authority_evidence = EXCLUDED.authority_evidence,
		    mandate_evidence = EXCLUDED.mandate_evidence,
		    status = 'pending_review', updated_at = now()
		RETURNING id::text, status`, email, strings.TrimSpace(in.CompanyName), in.EnterpriseEvidence,
		in.AuthorityEvidence, in.MandateEvidence).Scan(&id, &status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "status": status,
		"review_message": "Your review case has been created and remains pending.",
	})
}

func (h *Handler) Wave6CareerOpportunities(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, title, kind, status, mode, location, vacancies, to_char(application_deadline, 'YYYY-MM-DD')
		  FROM career.opportunities WHERE employer_email = $1 ORDER BY created_at DESC LIMIT 100`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, title, kind, status, mode, location, deadline string
		var vacancies int
		if err := rows.Scan(&id, &title, &kind, &status, &mode, &location, &vacancies, &deadline); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "title": title, "kind": kind, "status": status, "mode": mode,
			"location": location, "vacancies": vacancies, "application_deadline": deadline,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"opportunities": out})
}

type wave6OpportunityInput struct {
	Title               string   `json:"title"`
	Kind                string   `json:"kind"`
	Eligibility         string   `json:"eligibility"`
	CompensationStatus  string   `json:"compensation_status"`
	CompensationDetail  string   `json:"compensation_detail"`
	Vacancies           int      `json:"vacancies"`
	ApplicationDeadline string   `json:"application_deadline"`
	SelectionTerms      string   `json:"selection_terms"`
	RequiresRecruitFee  bool     `json:"requires_recruitment_fee"`
	Mode                string   `json:"mode"`
	Location            string   `json:"location"`
	Skills              []string `json:"skills"`
}

func (h *Handler) Wave6CareerCreateOpportunity(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	var in wave6OpportunityInput
	if !decodeStrict(w, r, &in, 32<<10) {
		return
	}
	if in.RequiresRecruitFee {
		wave6Refuse(w, "recruitment_fee_not_allowed")
		return
	}
	if !map[string]bool{"internship": true, "job": true, "part_time": true, "volunteer": true}[in.Kind] {
		wave6Refuse(w, "invalid_kind")
		return
	}
	if len(strings.TrimSpace(in.Title)) < 2 || len(strings.TrimSpace(in.Eligibility)) < 2 ||
		len(strings.TrimSpace(in.SelectionTerms)) < 2 || len(strings.TrimSpace(in.Location)) < 2 {
		wave6Refuse(w, "required_fields_missing")
		return
	}
	if !map[string]bool{"paid": true, "stipend": true, "unpaid": true}[in.CompensationStatus] {
		wave6Refuse(w, "compensation_status_required")
		return
	}
	if !map[string]bool{"onsite": true, "remote": true, "hybrid": true}[in.Mode] {
		wave6Refuse(w, "invalid_mode")
		return
	}
	if in.Vacancies < 1 || in.Vacancies > 1000 {
		wave6Refuse(w, "invalid_vacancies")
		return
	}
	deadline, err := time.Parse("2006-01-02", in.ApplicationDeadline)
	if err != nil || !deadline.After(time.Now().Truncate(24*time.Hour)) {
		wave6Refuse(w, "invalid_deadline")
		return
	}
	skills := in.Skills
	if skills == nil {
		skills = []string{}
	}
	tx := pmw.GetTx(r.Context())
	var kycStatus string
	var employerID string
	err = tx.QueryRow(r.Context(), `SELECT id::text, status FROM career.employer_profiles WHERE partner_email = $1`, email).
		Scan(&employerID, &kycStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		wave6Refuse(w, "kyc_required")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if kycStatus == "rejected" {
		wave6Refuse(w, "kyc_rejected")
		return
	}
	var id, status string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO career.opportunities
		    (employer_email, employer_id, title, kind, eligibility, compensation_status, compensation_detail,
		     vacancies, application_deadline, selection_terms, requires_recruitment_fee, mode, location, skills, status)
		VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9::date, $10, false, $11, $12, $13, 'pending_moderation')
		RETURNING id::text, status`, email, employerID, strings.TrimSpace(in.Title), in.Kind,
		strings.TrimSpace(in.Eligibility), in.CompensationStatus, strings.TrimSpace(in.CompensationDetail),
		in.Vacancies, in.ApplicationDeadline, strings.TrimSpace(in.SelectionTerms), in.Mode,
		strings.TrimSpace(in.Location), skills).Scan(&id, &status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave6CareerApplications(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT a.id::text, a.stage, a.consent, a.resume_summary, o.title, o.id::text,
		       to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
		       COALESCE(f.id::text, ''), COALESCE(f.status, ''), COALESCE(f.role_title, ''),
		       EXISTS (SELECT 1 FROM career.joining_verifications j WHERE j.offer_id = f.id)
		  FROM career.applications a JOIN career.opportunities o ON o.id = a.opportunity_id
		  LEFT JOIN career.offers f ON f.application_id = a.id
		 WHERE o.employer_email = $1 ORDER BY a.created_at DESC LIMIT 200`, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, stage, resume, title, oppID, created, offerID, offerStatus, offerRole string
		var consent, joined bool
		if err := rows.Scan(&id, &stage, &consent, &resume, &title, &oppID, &created,
			&offerID, &offerStatus, &offerRole, &joined); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "stage": stage, "consent": consent, "resume_summary": resume,
			"opportunity_title": title, "opportunity_id": oppID, "created_at": created,
			"offer_id": offerID, "offer_status": offerStatus, "offer_role_title": offerRole,
			"joined_verified": joined,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"applications": out})
}

func (h *Handler) wave6OwnedApplication(tx pgx.Tx, r *http.Request, id, email string) (studentEmail, stage string, ok bool, err error) {
	err = tx.QueryRow(r.Context(), `
		SELECT a.student_email, a.stage
		  FROM career.applications a JOIN career.opportunities o ON o.id = a.opportunity_id
		 WHERE a.id = $1::uuid AND o.employer_email = $2 AND a.consent = true`, id, email).
		Scan(&studentEmail, &stage)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return studentEmail, stage, true, nil
}

func (h *Handler) Wave6CareerShortlist(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	next := ""
	switch in.Decision {
	case "shortlist":
		next = "shortlisted"
	case "reject":
		next = "rejected"
	default:
		wave6Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	studentEmail, _, ok, err := h.wave6OwnedApplication(tx, r, id, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !ok {
		wave6Refuse(w, "consent_required_or_not_found")
		return
	}
	_, err = tx.Exec(r.Context(), `
		UPDATE career.applications
		   SET stage = $2, updated_at = now(),
		       stage_history = stage_history || jsonb_build_array(
		           jsonb_build_object('stage', $2::text, 'note', $3::text,
		               'at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
		 WHERE id = $1::uuid`, id, next, strings.TrimSpace(in.Note))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	text := "Your application was shortlisted."
	if next == "rejected" {
		text = "Your application was not moved forward."
	}
	_, _ = tx.Exec(r.Context(), `INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`, studentEmail, text)
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "stage": next})
}

func (h *Handler) Wave6CareerScheduleInterview(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	var in struct {
		ScheduledAt string `json:"scheduled_at"`
		Mode        string `json:"mode"`
		VenueOrLink string `json:"venue_or_link"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	when, err := time.Parse(time.RFC3339, in.ScheduledAt)
	if err != nil {
		wave6Refuse(w, "valid_time_required")
		return
	}
	if !map[string]bool{"video": true, "phone": true, "onsite": true}[in.Mode] {
		wave6Refuse(w, "invalid_mode")
		return
	}
	if len(strings.TrimSpace(in.VenueOrLink)) < 3 {
		wave6Refuse(w, "venue_or_link_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	studentEmail, _, ok, err := h.wave6OwnedApplication(tx, r, id, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !ok {
		wave6Refuse(w, "consent_required_or_not_found")
		return
	}
	var interviewID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO career.interviews (application_id, scheduled_at, mode, venue_or_link, created_by)
		VALUES ($1::uuid, $2, $3, $4, $5) RETURNING id::text`,
		id, when, in.Mode, strings.TrimSpace(in.VenueOrLink), email).Scan(&interviewID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	_, _ = tx.Exec(r.Context(), `UPDATE career.applications SET stage = 'interview', updated_at = now() WHERE id = $1::uuid`, id)
	text := "Interview scheduled for " + when.UTC().Format(time.RFC3339) + " (" + in.Mode + ") at " + strings.TrimSpace(in.VenueOrLink)
	_, _ = tx.Exec(r.Context(), `INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`, studentEmail, text)
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": interviewID, "scheduled_at": when.UTC().Format(time.RFC3339)})
}

func (h *Handler) Wave6CareerSendOffer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	var in struct {
		RoleTitle    string `json:"role_title"`
		Compensation string `json:"compensation"`
		StartDate    string `json:"start_date"`
		ExpiresAt    string `json:"expires_at"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	if len(strings.TrimSpace(in.RoleTitle)) < 2 || len(strings.TrimSpace(in.Compensation)) < 1 {
		wave6Refuse(w, "offer_fields_required")
		return
	}
	if _, err := time.Parse("2006-01-02", in.StartDate); err != nil {
		wave6Refuse(w, "invalid_start_date")
		return
	}
	expires, err := time.Parse(time.RFC3339, in.ExpiresAt)
	if err != nil || !expires.After(time.Now()) {
		wave6Refuse(w, "invalid_expiry")
		return
	}
	tx := pmw.GetTx(r.Context())
	studentEmail, stage, ok, err := h.wave6OwnedApplication(tx, r, id, email)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !ok {
		wave6Refuse(w, "consent_required_or_not_found")
		return
	}
	if stage == "rejected" || stage == "hired" {
		wave6Refuse(w, "invalid_stage")
		return
	}
	var offerID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO career.offers (application_id, role_title, compensation, start_date, expires_at, created_by)
		VALUES ($1::uuid, $2, $3, $4::date, $5, $6) RETURNING id::text`,
		id, strings.TrimSpace(in.RoleTitle), strings.TrimSpace(in.Compensation), in.StartDate, expires, email).Scan(&offerID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.ConstraintName == "career_offers_application_id_key" {
			wave6Refuse(w, "offer_already_sent")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	_, _ = tx.Exec(r.Context(), `UPDATE career.applications SET stage = 'offer', updated_at = now() WHERE id = $1::uuid`, id)
	_, _ = tx.Exec(r.Context(), `INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`,
		studentEmail, "Offer received for "+strings.TrimSpace(in.RoleTitle)+"; expires "+expires.UTC().Format(time.RFC3339))
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": offerID, "status": "pending"})
}

func (h *Handler) Wave6CareerVerifyJoining(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "career") {
		return
	}
	email, _ := wave6CareerOwner(w, r)
	if email == "" {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	var in struct {
		Evidence string `json:"evidence"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	if len(strings.TrimSpace(in.Evidence)) < 5 {
		wave6Refuse(w, "evidence_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var offerStatus, appID, studentEmail string
	err := tx.QueryRow(r.Context(), `
		SELECT f.status, f.application_id::text, a.student_email
		  FROM career.offers f
		  JOIN career.applications a ON a.id = f.application_id
		  JOIN career.opportunities o ON o.id = a.opportunity_id
		 WHERE f.id = $1::uuid AND o.employer_email = $2 AND a.consent = true`, id, email).
		Scan(&offerStatus, &appID, &studentEmail)
	if errors.Is(err, pgx.ErrNoRows) {
		wave6Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if offerStatus != "accepted" {
		wave6Refuse(w, "offer_not_accepted")
		return
	}
	var verifyID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO career.joining_verifications (offer_id, evidence, verified_by)
		VALUES ($1::uuid, $2, $3) RETURNING id::text`, id, strings.TrimSpace(in.Evidence), email).Scan(&verifyID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.ConstraintName == "career_joining_verifications_offer_id_key" {
			wave6Refuse(w, "already_verified")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	_, _ = tx.Exec(r.Context(), `UPDATE career.applications SET stage = 'hired', updated_at = now() WHERE id = $1::uuid`, appID)
	_, _ = tx.Exec(r.Context(), `INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`,
		studentEmail, "Your joining was verified by the employer.")
	phttp.JSON(w, http.StatusOK, map[string]any{"id": verifyID, "verified": true})
}

func (h *Handler) Wave6ModuleGate(w http.ResponseWriter, r *http.Request) bool {
	on, err := moduleEnabled(r, "career_hub")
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

func (h *Handler) Wave6StudentOpportunities(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.Wave6ModuleGate(w, r) {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	kind := strings.TrimSpace(r.URL.Query().Get("kind"))
	mode := strings.TrimSpace(r.URL.Query().Get("mode"))
	skill := strings.TrimSpace(r.URL.Query().Get("skill"))
	limit := 50
	if v, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && v >= 1 && v <= 100 {
		limit = v
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, title, kind, eligibility, compensation_status, compensation_detail,
		       vacancies, to_char(application_deadline, 'YYYY-MM-DD'), selection_terms, mode, location, skills
		  FROM career.opportunities
		 WHERE status = 'published' AND application_deadline >= current_date
		   AND ($1 = '' OR title ILIKE '%' || $1 || '%' OR location ILIKE '%' || $1 || '%')
		   AND ($2 = '' OR kind = $2)
		   AND ($3 = '' OR mode = $3)
		   AND ($4 = '' OR $4 = ANY(skills))
		 ORDER BY published_at DESC NULLS LAST, created_at DESC
		 LIMIT $5`, q, kind, mode, skill, limit)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, title, kind, elig, compStatus, compDetail, deadline, terms, mode, location string
		var skills []string
		var vacancies int
		if err := rows.Scan(&id, &title, &kind, &elig, &compStatus, &compDetail, &vacancies, &deadline,
			&terms, &mode, &location, &skills); err != nil {
			writeWorkflowError(w, err)
			return
		}
		if skills == nil {
			skills = []string{}
		}
		out = append(out, map[string]any{
			"id": id, "title": title, "kind": kind, "eligibility": elig,
			"compensation_status": compStatus, "compensation_detail": compDetail,
			"vacancies": vacancies, "application_deadline": deadline, "selection_terms": terms,
			"mode": mode, "location": location, "skills": skills,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"opportunities": out})
}

func (h *Handler) Wave6StudentApply(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.Wave6ModuleGate(w, r) {
		return
	}
	uid := pmw.GetUserID(r.Context())
	email := pmw.GetEmail(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid opportunity id")
		return
	}
	var in struct {
		ResumeSummary string `json:"resume_summary"`
		Consent       bool   `json:"consent"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	if !in.Consent {
		wave6Refuse(w, "consent_required")
		return
	}
	if len(strings.TrimSpace(in.ResumeSummary)) < 10 {
		wave6Refuse(w, "resume_summary_required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status, deadline string
	err := tx.QueryRow(r.Context(), `SELECT status, to_char(application_deadline, 'YYYY-MM-DD') FROM career.opportunities WHERE id = $1::uuid`, id).
		Scan(&status, &deadline)
	if errors.Is(err, pgx.ErrNoRows) {
		wave6Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "published" {
		wave6Refuse(w, "not_published")
		return
	}
	today := time.Now().Format("2006-01-02")
	if deadline < today {
		wave6Refuse(w, "deadline_passed")
		return
	}
	var appID string
	err = tx.QueryRow(r.Context(), `
		INSERT INTO career.applications (opportunity_id, student_id, student_email, resume_summary, consent)
		VALUES ($1::uuid, $2::uuid, $3, $4, true) RETURNING id::text`,
		id, uid, strings.ToLower(email), strings.TrimSpace(in.ResumeSummary)).Scan(&appID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.ConstraintName == "career_applications_opportunity_id_student_id_key" {
			wave6Refuse(w, "already_applied")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"application_id": appID, "stage": "submitted",
		"message": "Application submitted and shared with the employer under your consent.",
	})
}

func (h *Handler) Wave6StudentRequests(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.Wave6ModuleGate(w, r) {
		return
	}
	uid := pmw.GetUserID(r.Context())
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT a.id::text, a.stage, o.title, o.location, o.mode,
		       COALESCE(f.status, ''), COALESCE(f.role_title, ''), COALESCE(f.compensation, ''),
		       COALESCE(to_char(f.expires_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(f.id::text, ''),
		       COALESCE((SELECT string_agg(i.mode || ' ' || to_char(i.scheduled_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') || ' ' || i.venue_or_link, '; ')
		                   FROM career.interviews i WHERE i.application_id = a.id AND i.status = 'scheduled'), ''),
		       EXISTS (SELECT 1 FROM career.joining_verifications j JOIN career.offers f2 ON f2.id = j.offer_id WHERE f2.application_id = a.id)
		  FROM career.applications a JOIN career.opportunities o ON o.id = a.opportunity_id
		  LEFT JOIN career.offers f ON f.application_id = a.id
		 WHERE a.student_id = $1::uuid ORDER BY a.created_at DESC LIMIT 100`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, stage, title, location, mode, offerStatus, roleTitle, comp, expires, offerID, interviews string
		var joined bool
		if err := rows.Scan(&id, &stage, &title, &location, &mode, &offerStatus, &roleTitle, &comp, &expires, &offerID, &interviews, &joined); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"application_id": id, "stage": stage, "opportunity_title": title, "location": location, "mode": mode,
			"offer_status": offerStatus, "offer_id": offerID, "role_title": roleTitle, "compensation": comp,
			"offer_expires_at": expires, "interviews": interviews, "joined_verified": joined,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"requests": out})
}

func (h *Handler) Wave6StudentRespondOffer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if !h.Wave6ModuleGate(w, r) {
		return
	}
	uid := pmw.GetUserID(r.Context())
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid offer id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	if in.Decision != "accept" && in.Decision != "decline" {
		wave6Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status, appID, employerEmail string
	var expires time.Time
	err := tx.QueryRow(r.Context(), `
		SELECT f.status, f.application_id::text, o.employer_email, f.expires_at
		  FROM career.offers f
		  JOIN career.applications a ON a.id = f.application_id
		  JOIN career.opportunities o ON o.id = a.opportunity_id
		 WHERE f.id = $1::uuid AND a.student_id = $2::uuid`, id, uid).
		Scan(&status, &appID, &employerEmail, &expires)
	if errors.Is(err, pgx.ErrNoRows) {
		wave6Refuse(w, "not_found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "pending" {
		wave6Refuse(w, "offer_already_answered")
		return
	}
	if !expires.After(time.Now()) {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "offer_expired: this offer has expired and cannot be accepted")
		return
	}
	nextStatus := "accepted"
	stage := "hired"
	note := "Offer accepted by the student."
	if in.Decision == "decline" {
		nextStatus = "declined"
		stage = "rejected"
		note = "Offer declined by the student."
	}
	if _, err := tx.Exec(r.Context(), `UPDATE career.offers SET status = $2, responded_at = now() WHERE id = $1::uuid`, id, nextStatus); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `UPDATE career.applications SET stage = $2, updated_at = now() WHERE id = $1::uuid`, appID, stage); err != nil {
		writeWorkflowError(w, err)
		return
	}
	_, _ = tx.Exec(r.Context(), `INSERT INTO engagement.notifications (user_email, text) VALUES ($1, $2)`, employerEmail, note)
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": nextStatus, "stage": stage})
}

func (h *Handler) Wave6AdminEmployers(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT partner_email, company_name, status, to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM career.employer_profiles ORDER BY created_at DESC LIMIT 100`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var email, company, status, created string
		if err := rows.Scan(&email, &company, &status, &created); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{"partner_email": email, "company_name": company, "status": status, "created_at": created})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"employers": out})
}

func (h *Handler) Wave6AdminEmployerStatus(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	email := chi.URLParam(r, "email")
	var in struct {
		Decision string `json:"decision"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	next := ""
	switch in.Decision {
	case "approve":
		next = "approved"
	case "reject":
		next = "rejected"
	default:
		wave6Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	tag, err := tx.Exec(r.Context(), `UPDATE career.employer_profiles SET status = $2, updated_at = now() WHERE partner_email = $1`, email, next)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		wave6Refuse(w, "not_found")
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"partner_email": email, "status": next})
}

func (h *Handler) Wave6AdminOpportunities(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, employer_email, title, kind, status, mode, location, vacancies,
		       to_char(application_deadline, 'YYYY-MM-DD')
		  FROM career.opportunities ORDER BY created_at DESC LIMIT 100`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, email, title, kind, status, mode, location, deadline string
		var vacancies int
		if err := rows.Scan(&id, &email, &title, &kind, &status, &mode, &location, &vacancies, &deadline); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "employer_email": email, "title": title, "kind": kind, "status": status,
			"mode": mode, "location": location, "vacancies": vacancies, "application_deadline": deadline,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"opportunities": out})
}

func (h *Handler) Wave6AdminModerate(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid opportunity id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	next := ""
	switch in.Decision {
	case "approve":
		next = "published"
	case "reject":
		next = "rejected"
	default:
		wave6Refuse(w, "invalid_decision")
		return
	}
	tx := pmw.GetTx(r.Context())
	var cur string
	if err := tx.QueryRow(r.Context(), `SELECT status FROM career.opportunities WHERE id = $1::uuid FOR UPDATE`, id).Scan(&cur); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			wave6Refuse(w, "not_found")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	if cur != "pending_moderation" {
		wave6Refuse(w, "already_moderated")
		return
	}
	if _, err := tx.Exec(r.Context(), `
		UPDATE career.opportunities
		   SET status = $2, moderation_note = $3, updated_at = now(),
		       published_at = CASE WHEN $2 = 'published' THEN now() ELSE published_at END
		 WHERE id = $1::uuid`, id, next, strings.TrimSpace(in.Note)); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": next})
}
