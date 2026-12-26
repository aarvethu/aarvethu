// grievances_triage.go — Slice 6 launch-critical grievance + NILA handoff
// endpoints layered on migration 142 (engagement.grievance_escalations,
// grievance_reopen_requests, grievance_triage_notes, nila_human_requests).
package v4ops

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/aarvethu/server/internal/platform/notify"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

var validEscalationDestinations = map[string]bool{
	"mediation":  true,
	"escalation": true,
	"government": true,
}

func moduleEnabled(r *http.Request, key string) (bool, error) {
	var enabled bool
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		SELECT enabled FROM system.module_releases WHERE module_key = $1`, key).Scan(&enabled)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return enabled, err
}

func escalationGuidance(destination string) string {
	switch destination {
	case "mediation":
		return "AARVETHU support will mediate between you and the college."
	case "escalation":
		return "AARVETHU support will escalate the issue to the college's grievance officer."
	case "government":
		return "Forwarding to the government portal files your complaint with the regulator."
	}
	return ""
}

// EscalationPreview handles GET /student/academic-grievances/{id}/escalation-preview.
func (h *Handler) EscalationPreview(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	destination := strings.TrimSpace(r.URL.Query().Get("destination"))
	if !validEscalationDestinations[destination] {
		phttp.Error(w, http.StatusBadRequest, "destination must be mediation, escalation or government")
		return
	}
	var status string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		SELECT status FROM engagement.academic_grievances
		 WHERE id = $1 AND student_user_id = $2`, id, pmw.GetUserID(r.Context())).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "closed" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "a closed grievance cannot be escalated")
		return
	}
	if destination == "government" {
		enabled, err := moduleEnabled(r, "government_connect")
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
		if !enabled {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict,
				"government forwarding is not enabled; use official guidance or a Support referral instead")
			return
		}
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"grievance_id": id,
		"status":       status,
		"destination":  destination,
		"allowed":      true,
		"guidance":     escalationGuidance(destination),
	})
}

// EscalateGrievance handles POST /student/academic-grievances/{id}/escalate.
func (h *Handler) EscalateGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var in struct {
		Destination string `json:"destination"`
		Note        string `json:"note"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	destination := strings.TrimSpace(in.Destination)
	if !validEscalationDestinations[destination] {
		phttp.Error(w, http.StatusBadRequest, "destination must be mediation, escalation or government")
		return
	}
	note := strings.TrimSpace(in.Note)
	if len([]rune(note)) > 2000 {
		phttp.Error(w, http.StatusBadRequest, "note must be at most 2000 characters")
		return
	}
	tx := pmw.GetTx(r.Context())
	uid := pmw.GetUserID(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		SELECT status FROM engagement.academic_grievances
		 WHERE id = $1 AND student_user_id = $2
		   FOR UPDATE`, id, uid).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "closed" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "a closed grievance cannot be escalated")
		return
	}
	if destination == "government" {
		enabled, err := moduleEnabled(r, "government_connect")
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
		if !enabled {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict,
				"government forwarding is not enabled; use official guidance or a Support referral instead")
			return
		}
	}
	var escalationID string
	already := false
	err = tx.QueryRow(r.Context(), `
		INSERT INTO engagement.grievance_escalations (grievance_id, student_user_id, destination, note)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (grievance_id, destination) WHERE status = 'requested' DO NOTHING
		RETURNING id`, id, uid, destination, note).Scan(&escalationID)
	if errors.Is(err, pgx.ErrNoRows) {
		already = true
		err = tx.QueryRow(r.Context(), `
			SELECT id FROM engagement.grievance_escalations
			 WHERE grievance_id = $1 AND destination = $2 AND status = 'requested'`, id, destination).Scan(&escalationID)
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if already {
		phttp.JSON(w, http.StatusOK, map[string]any{
			"id": escalationID, "destination": destination, "status": "requested", "already_requested": true,
		})
		return
	}
	if _, err := tx.Exec(r.Context(), `
		UPDATE engagement.academic_grievances
		   SET status = 'escalated', updated_at = now()
		 WHERE id = $1 AND status <> 'escalated'`, id); err != nil {
		writeWorkflowError(w, err)
		return
	}
	email := pmw.GetEmail(r.Context())
	if err := h.repo.InsertAuditLog(r.Context(), tx, email, "student", "grievance.escalate",
		"academic_grievance:"+id+"#escalation:"+escalationID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `SELECT engagement.fn_notify_role($1, $2, $3)`,
		"support", string(notify.EventSupportGrievanceEscalated),
		fmt.Sprintf("Grievance %s requested %s escalation (%s).", id, destination, escalationID)); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"id": escalationID, "destination": destination, "status": "requested", "already_requested": false,
	})
}

// ReopenGrievance handles POST /student/academic-grievances/{id}/reopen.
func (h *Handler) ReopenGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	reason := strings.TrimSpace(in.Reason)
	if n := len([]rune(reason)); n < 10 || n > 2000 {
		phttp.Error(w, http.StatusBadRequest, "reason must be 10 to 2000 characters")
		return
	}
	tx := pmw.GetTx(r.Context())
	uid := pmw.GetUserID(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `
		SELECT status FROM engagement.academic_grievances
		 WHERE id = $1 AND student_user_id = $2`, id, uid).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "resolved" && status != "closed" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "grievance can be reopened only after it is resolved or closed")
		return
	}
	// The student UPDATE policy hides resolved rows, so the resolved ->
	// under_review transition runs through the server-owned definer function.
	var transitioned int
	if err := tx.QueryRow(r.Context(), `
		SELECT engagement.fn_student_transition_grievance($1::uuid, $2::uuid,
		              ARRAY['resolved','closed'], 'under_review', true)`,
		id, uid).Scan(&transitioned); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if transitioned != 1 {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "grievance can be reopened only after it is resolved or closed")
		return
	}
	var reopenID string
	if err := tx.QueryRow(r.Context(), `
		INSERT INTO engagement.grievance_reopen_requests (grievance_id, student_user_id, reason)
		VALUES ($1, $2, $3) RETURNING id`, id, uid, reason).Scan(&reopenID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if err := h.repo.InsertAuditLog(r.Context(), tx, pmw.GetEmail(r.Context()), "student", "grievance.reopen",
		"academic_grievance:"+id+"#reopen:"+reopenID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `SELECT engagement.fn_notify_role($1, $2, $3)`,
		"support", string(notify.EventSupportGrievanceReopened),
		fmt.Sprintf("Grievance %s reopened by the student (%s).", id, reopenID)); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": reopenID, "grievance_id": id, "status": "under_review"})
}

// TriageSensitiveGrievance handles POST /support/academic-grievances/{id}/triage.
func (h *Handler) TriageSensitiveGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var in struct {
		Action    string `json:"action"`
		Note      string `json:"note"`
		Sensitive bool   `json:"sensitive"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	action := strings.TrimSpace(in.Action)
	if action != "flag_sensitive" && action != "safe_next_step" && action != "block_evidence_share" {
		phttp.Error(w, http.StatusBadRequest, "action must be flag_sensitive, safe_next_step or block_evidence_share")
		return
	}
	note := strings.TrimSpace(in.Note)
	if n := len([]rune(note)); n < 3 || n > 2000 {
		phttp.Error(w, http.StatusBadRequest, "note must be 3 to 2000 characters")
		return
	}
	tx := pmw.GetTx(r.Context())
	var ownerEmail, status string
	err := tx.QueryRow(r.Context(), `
		SELECT u.email::text, g.status
		  FROM engagement.academic_grievances g
		  JOIN platform.users u ON u.id = g.student_user_id
		 WHERE g.id = $1
		   FOR UPDATE OF g`, id).Scan(&ownerEmail, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	sensitive := in.Sensitive || action == "flag_sensitive"
	var noteID string
	if err := tx.QueryRow(r.Context(), `
		INSERT INTO engagement.grievance_triage_notes (grievance_id, author_user_id, action, note, sensitive)
		VALUES ($1, $2, $3, $4, $5) RETURNING id`,
		id, pmw.GetUserID(r.Context()), action, note, sensitive).Scan(&noteID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "open" {
		if _, err := tx.Exec(r.Context(), `
			UPDATE engagement.academic_grievances SET status = 'under_review', updated_at = now()
			 WHERE id = $1`, id); err != nil {
			writeWorkflowError(w, err)
			return
		}
	}
	if err := h.repo.InsertAuditLog(r.Context(), tx, pmw.GetEmail(r.Context()), pmw.GetRole(r.Context()),
		"grievance.triage."+action, "academic_grievance:"+id+"#triage:"+noteID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	// Safe notice to the student: never includes the internal triage note.
	if err := h.repo.Notify(r.Context(), tx, ownerEmail, string(notify.EventSupportGrievanceTriaged),
		"Support is reviewing your academic grievance and will share a safer next step."); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": noteID, "action": action, "sensitive": sensitive})
}

// TriageNotes handles GET /support/academic-grievances/{id}/triage-notes.
func (h *Handler) TriageNotes(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var exists bool
	if err := tx.QueryRow(r.Context(), `
		SELECT EXISTS (SELECT 1 FROM engagement.academic_grievances WHERE id = $1)`, id).Scan(&exists); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !exists {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT id, action, note, sensitive,
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM engagement.grievance_triage_notes
		 WHERE grievance_id = $1
		 ORDER BY created_at DESC
		 LIMIT 100`, id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	type item struct {
		ID        string `json:"id"`
		Action    string `json:"action"`
		Note      string `json:"note"`
		Sensitive bool   `json:"sensitive"`
		CreatedAt string `json:"created_at"`
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Action, &it.Note, &it.Sensitive, &it.CreatedAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// RequestHumanReview handles POST /student/nila/unanswered/{id}/request-human.
func (h *Handler) RequestHumanReview(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	unansweredID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || unansweredID <= 0 {
		phttp.Error(w, http.StatusBadRequest, "invalid unanswered question id")
		return
	}
	var in struct {
		Consent bool `json:"consent"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	if !in.Consent {
		phttp.Error(w, http.StatusBadRequest, "consent is required before sending your question for human review")
		return
	}
	tx := pmw.GetTx(r.Context())
	uid := pmw.GetUserID(r.Context())
	var scrubbed string
	err = tx.QueryRow(r.Context(), `
		SELECT scrubbed_question FROM engagement.nila_unanswered_queries
		 WHERE id = $1 AND student_user_id = $2 AND status = 'pending'`, unansweredID, uid).Scan(&scrubbed)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "unanswered question not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	var requestID int64
	already := false
	err = tx.QueryRow(r.Context(), `
		INSERT INTO engagement.nila_human_requests (student_user_id, unanswered_id, scrubbed_question, consent)
		VALUES ($1, $2, $3, true)
		ON CONFLICT (student_user_id, lower(scrubbed_question)) WHERE status = 'pending' DO NOTHING
		RETURNING id`, uid, unansweredID, scrubbed).Scan(&requestID)
	if errors.Is(err, pgx.ErrNoRows) {
		already = true
		err = tx.QueryRow(r.Context(), `
			SELECT id FROM engagement.nila_human_requests
			 WHERE student_user_id = $1 AND lower(scrubbed_question) = lower($2) AND status = 'pending'`,
			uid, scrubbed).Scan(&requestID)
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	ref := fmt.Sprintf("NILA-HR-%d", requestID)
	if already {
		phttp.JSON(w, http.StatusOK, map[string]any{"id": requestID, "reference": ref, "already_requested": true})
		return
	}
	if err := h.repo.InsertAuditLog(r.Context(), tx, pmw.GetEmail(r.Context()), "student",
		"nila.request_human", "nila_human_request:"+ref); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `SELECT engagement.fn_notify_role($1, $2, $3)`,
		"support", string(notify.EventSupportNilaHumanRequested),
		"NILA human review requested: "+ref); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": requestID, "reference": ref, "already_requested": false})
}

// StaffNILAHumanQueue handles GET /support/nila/human-requests.
func (h *Handler) StaffNILAHumanQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, scrubbed_question, status,
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM engagement.nila_human_requests
		 WHERE status IN ('pending', 'in_review')
		 ORDER BY created_at ASC
		 LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	type item struct {
		ID        int64  `json:"id"`
		Reference string `json:"reference"`
		Question  string `json:"question"`
		Status    string `json:"status"`
		CreatedAt string `json:"created_at"`
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Question, &it.Status, &it.CreatedAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		it.Reference = fmt.Sprintf("NILA-HR-%d", it.ID)
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": items})
}
