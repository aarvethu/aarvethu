// wave1_actions.go — Wave 1 admin actions layered on migration 144:
//   ADM-LEAD-MATCH    GET  /admin/guide-routing/leads
//                     POST /admin/guide-routing/matches
//   ADM-GRV-ESCALATE  GET  /admin/grievance-escalations
//                     POST /admin/grievance-escalations/{id}/review
package v4ops

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// RegisterWave1 mounts the Wave 1 admin action routes (migration 144).
func (h *Handler) RegisterWave1(r chi.Router) {
	// /admin/guide-routing is already mounted in Routes (ListRouting/CreateRouting);
	// adding children directly avoids chi's duplicate-mount panic.
	r.Get("/admin/guide-routing/leads", h.ListConsentedLeads)
	r.Post("/admin/guide-routing/matches", h.MatchLead)
	r.Get("/admin/grievance-escalations", h.ListGrievanceEscalations)
	r.Post("/admin/grievance-escalations/{id}/review", h.ReviewGrievanceEscalation)
}

type consentedLeadRow struct {
	RequestID     string `json:"request_id"`
	StudentName   string `json:"student_name"`
	CollegeID     string `json:"college_id"`
	CollegeName   string `json:"college_name"`
	CourseName    string `json:"course_name,omitempty"`
	Status        string `json:"status"`
	CreatedAt     string `json:"created_at"`
	Matched       bool   `json:"matched"`
	Exclusive     bool   `json:"exclusive"`
	MatchedToKind string `json:"matched_to_kind,omitempty"`
}

func maskName(name string) string {
	r := []rune(strings.TrimSpace(name))
	if len(r) == 0 {
		return "Student"
	}
	if len(r) == 1 {
		return string(r[0]) + "***"
	}
	return string(r[0]) + "***" + string(r[len(r)-1])
}

// ListConsentedLeads handles GET /admin/guide-routing/leads.
func (h *Handler) ListConsentedLeads(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)
	rows, err := tx.Query(ctx, `
		SELECT gr.id::text, gr.student_name, COALESCE(gr.college_id::text, ''), COALESCE(c.name, ''),
		       gr.status::text, to_char(gr.created_at, 'YYYY-MM-DD HH24:MI'),
		       m.id IS NOT NULL, COALESCE(m.exclusive, false), COALESCE(m.recipient_kind, '')
		  FROM crm.guidance_requests gr
		  LEFT JOIN catalog.colleges c ON c.id = gr.college_id
		  LEFT JOIN LATERAL (
		      SELECT id, exclusive, recipient_kind FROM crm.lead_matches
		       WHERE guidance_request_id = gr.id AND status = 'matched'
		       ORDER BY matched_at DESC LIMIT 1
		  ) m ON true
		 WHERE gr.consent_recipient = true
		 ORDER BY gr.created_at DESC
		 LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []consentedLeadRow{}
	for rows.Next() {
		var l consentedLeadRow
		if err := rows.Scan(&l.RequestID, &l.StudentName, &l.CollegeID, &l.CollegeName,
			&l.Status, &l.CreatedAt, &l.Matched, &l.Exclusive, &l.MatchedToKind); err != nil {
			writeWorkflowError(w, err)
			return
		}
		l.StudentName = maskName(l.StudentName)
		out = append(out, l)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"leads": out})
}

// MatchLead handles POST /admin/guide-routing/matches.
func (h *Handler) MatchLead(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	var in struct {
		RequestID   string `json:"request_id"`
		RecipientKind string `json:"recipient_kind"`
		RecipientID string `json:"recipient_id"`
		Exclusive   bool   `json:"exclusive"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	if !phttp.ValidUUID(in.RequestID) || !phttp.ValidUUID(in.RecipientID) {
		phttp.Error(w, http.StatusBadRequest, "request_id and recipient_id must be valid ids")
		return
	}
	if in.RecipientKind != "guide" && in.RecipientKind != "college" {
		phttp.Error(w, http.StatusBadRequest, "recipient_kind must be guide or college")
		return
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)

	var studentName, collegeID, status string
	var consent bool
	err := tx.QueryRow(ctx, `
		SELECT student_name, COALESCE(college_id::text, ''), status::text, consent_recipient
		  FROM crm.guidance_requests WHERE id = $1::uuid FOR UPDATE`, in.RequestID).
		Scan(&studentName, &collegeID, &status, &consent)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Error(w, http.StatusNotFound, "guidance request not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !consent {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "student consent has not been recorded for this request")
		return
	}
	if status != "requested" && status != "accepted" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "this request is closed and cannot be matched")
		return
	}

	// Recipient eligibility + capacity.
	var capacity, active int
	switch in.RecipientKind {
	case "guide":
		var approved bool
		err = tx.QueryRow(ctx, `
			SELECT verification_status = 'approved', lead_capacity
			  FROM crm.guide_profiles WHERE user_id = $1::uuid`, in.RecipientID).
			Scan(&approved, &capacity)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && !approved) {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "recipient guide is not approved")
			return
		}
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
	case "college":
		var slug string
		err = tx.QueryRow(ctx, `
			SELECT COALESCE(slug, ''), lead_capacity FROM catalog.colleges WHERE id = $1::uuid`, in.RecipientID).
			Scan(&slug, &capacity)
		if errors.Is(err, pgx.ErrNoRows) {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "recipient college not found")
			return
		}
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
		if collegeID != "" && collegeID != in.RecipientID {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "recipient college does not match the consented request")
			return
		}
	}
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM crm.lead_matches
		 WHERE recipient_kind = $1 AND recipient_id = $2::uuid AND status = 'matched'`,
		in.RecipientKind, in.RecipientID).Scan(&active); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if active >= capacity {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "recipient is at lead capacity")
		return
	}

	rawPreview, _ := json.Marshal(map[string]any{"student_name": maskName(studentName), "college_id": collegeID})
	var matchID string
	var matchedAt string
	err = tx.QueryRow(ctx, `
		INSERT INTO crm.lead_matches (guidance_request_id, recipient_kind, recipient_id, preview, exclusive, matched_by, matched_at)
		VALUES ($1::uuid, $2, $3::uuid, $4::jsonb, $5, $6, now())
		RETURNING id::text, to_char(matched_at, 'YYYY-MM-DD HH24:MI')`,
		in.RequestID, in.RecipientKind, in.RecipientID, rawPreview, in.Exclusive, pmw.GetEmail(ctx)).
		Scan(&matchID, &matchedAt)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "this lead is already matched exclusively")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	email := pmw.GetEmail(ctx)
	if err := h.repo.InsertAuditLog(ctx, tx, email, "admin", "Lead matched",
		"guidance_request:"+in.RequestID+"#match:"+matchID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"match": map[string]any{
			"id": matchID, "request_id": in.RequestID, "recipient_kind": in.RecipientKind,
			"recipient_id": in.RecipientID, "exclusive": in.Exclusive, "matched_at": matchedAt,
			"preview": map[string]any{"student_name": maskName(studentName)},
		},
		"message": "Lead matched.",
	})
}

type grievanceEscalationRow struct {
	ID              string `json:"id"`
	GrievanceID     string `json:"grievance_id"`
	Destination     string `json:"destination"`
	Note            string `json:"note"`
	Status          string `json:"status"`
	Owner           string `json:"owner,omitempty"`
	DueAt           string `json:"due_at,omitempty"`
	Decision        string `json:"decision,omitempty"`
	ReviewNote      string `json:"review_note,omitempty"`
	ReviewedBy      string `json:"reviewed_by,omitempty"`
	ReviewedAt      string `json:"reviewed_at,omitempty"`
	ExternalAuth    string `json:"external_authority,omitempty"`
	DeliveryClaimed bool   `json:"external_delivery_claimed"`
	CreatedAt       string `json:"created_at"`
}

// ListGrievanceEscalations handles GET /admin/grievance-escalations.
func (h *Handler) ListGrievanceEscalations(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id::text, grievance_id::text, destination, note, status,
		       COALESCE(owner::text, ''), COALESCE(to_char(due_at, 'YYYY-MM-DD'), ''),
		       COALESCE(decision, ''), COALESCE(review_note, ''), COALESCE(reviewed_by::text, ''),
		       COALESCE(to_char(reviewed_at, 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(external_authority, ''), external_delivery_claimed,
		       to_char(created_at, 'YYYY-MM-DD HH24:MI')
		  FROM engagement.grievance_escalations
		 ORDER BY created_at DESC
		 LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []grievanceEscalationRow{}
	for rows.Next() {
		var e grievanceEscalationRow
		if err := rows.Scan(&e.ID, &e.GrievanceID, &e.Destination, &e.Note, &e.Status,
			&e.Owner, &e.DueAt, &e.Decision, &e.ReviewNote, &e.ReviewedBy, &e.ReviewedAt,
			&e.ExternalAuth, &e.DeliveryClaimed, &e.CreatedAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, e)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"escalations": out})
}

// ReviewGrievanceEscalation handles POST /admin/grievance-escalations/{id}/review.
func (h *Handler) ReviewGrievanceEscalation(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid escalation id")
		return
	}
	var in struct {
		Decision        string `json:"decision"`
		Owner           string `json:"owner"`
		DueAt           string `json:"due_at"`
		Note            string `json:"note"`
		ExternalAuth    string `json:"external_authority"`
		DeliveryClaimed bool   `json:"external_delivery_claimed"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	decision := strings.TrimSpace(in.Decision)
	if decision != "upheld" && decision != "declined" && decision != "forwarded_external" {
		phttp.Error(w, http.StatusBadRequest, "decision must be upheld, declined or forwarded_external")
		return
	}
	owner := strings.TrimSpace(in.Owner)
	note := strings.TrimSpace(in.Note)
	auth := strings.TrimSpace(in.ExternalAuth)
	if len([]rune(note)) > 2000 {
		phttp.Error(w, http.StatusBadRequest, "note must be at most 2000 characters")
		return
	}
	var dueAt *time.Time
	if strings.TrimSpace(in.DueAt) != "" {
		t, err := time.Parse("2006-01-02", strings.TrimSpace(in.DueAt))
		if err != nil {
			phttp.Error(w, http.StatusBadRequest, "due_at must be YYYY-MM-DD")
			return
		}
		u := t.UTC().Add(23*time.Hour + 59*time.Minute)
		dueAt = &u
	}
	switch decision {
	case "upheld":
		if owner == "" || dueAt == nil {
			phttp.Error(w, http.StatusBadRequest, "owner and due_at are required when upholding an escalation")
			return
		}
	case "forwarded_external":
		if auth == "" {
			phttp.Error(w, http.StatusBadRequest, "external_authority is required when forwarding externally")
			return
		}
		if !in.DeliveryClaimed {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "external delivery must be confirmed before marking it forwarded")
			return
		}
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)
	var status string
	err := tx.QueryRow(ctx, `
		SELECT status FROM engagement.grievance_escalations WHERE id = $1::uuid FOR UPDATE`, id).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Error(w, http.StatusNotFound, "escalation not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "declined" || status == "resolved" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "this escalation is already reviewed")
		return
	}
	newStatus := "escalated"
	if decision == "declined" {
		newStatus = "declined"
	} else if dueAt == nil || !dueAt.After(time.Now()) {
		newStatus = "resolved"
	}
	email := pmw.GetEmail(ctx)
	var reviewedBy *string
	if email != "" {
		reviewedBy = &email
	}
	var ownerVal *string
	if owner != "" {
		ownerVal = &owner
	}
	var authVal *string
	if auth != "" {
		authVal = &auth
	}
	_, err = tx.Exec(ctx, `
		UPDATE engagement.grievance_escalations
		   SET status = $2, owner = $3, due_at = $4, decision = $5, review_note = $6,
		       reviewed_by = $7, reviewed_at = now(), external_authority = $8,
		       external_delivery_claimed = $9, handled_at = now(), handled_by = $7
		 WHERE id = $1::uuid`,
		id, newStatus, ownerVal, dueAt, decision, note, reviewedBy, authVal, in.DeliveryClaimed)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if err := h.repo.InsertAuditLog(ctx, tx, email, "admin", "Grievance escalation reviewed",
		"grievance_escalation:"+id+"#"+decision); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "status": newStatus, "decision": decision,
		"owner": owner, "external_authority": auth,
		"external_delivery_claimed": in.DeliveryClaimed,
		"message": "Escalation reviewed.",
	})
}
