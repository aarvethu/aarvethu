// wave5.go — Wave 5 SLA engine on migration 148: versioned policies,
// application/guide clocks with pause/resume, breach review, findings and
// admin remedy decisions.
package v4ops

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
)

func (h *Handler) RegisterWave5(r chi.Router) {
	r.Route("/admin/sla", func(r chi.Router) {
		r.Get("/policies", h.Wave5ListPolicies)
		r.Post("/policies", h.Wave5CreatePolicy)
		r.Put("/policies/{id}", h.Wave5UpdatePolicy)
		r.Post("/policies/{id}/activate", h.Wave5ActivatePolicy)
		r.Get("/remedy-policies", h.Wave5ListRemedyPolicies)
		r.Put("/remedy-policies", h.Wave5UpsertRemedyPolicy)
		r.Get("/breaches", h.Wave5AdminBreaches)
		r.Post("/breaches/{id}/remedy", h.Wave5DecideRemedy)
	})
	r.Route("/support/sla", func(r chi.Router) {
		r.Get("/breaches", h.Wave5SupportBreaches)
		r.Post("/breaches/{id}/verify", h.Wave5VerifyBreach)
		r.Post("/breaches/{id}/reject", h.Wave5RejectBreach)
		r.Post("/breaches/{id}/finding", h.Wave5SubmitFinding)
	})
	r.Route("/guide/sla", func(r chi.Router) {
		r.Get("/tasks", h.Wave5GuideTasks)
		r.Post("/tasks/{id}/acknowledge", h.Wave5GuideAck)
	})
	r.Route("/college/sla", func(r chi.Router) {
		r.Get("/tasks", h.Wave5CollegeTasks)
		r.Post("/tasks/{id}/pause", h.Wave5PauseTask)
		r.Post("/tasks/{id}/resume", h.Wave5ResumeTask)
	})
	r.Get("/student/applications/sla", h.Wave5StudentSLA)
}

// decodeStrict rejects unknown fields so attempts to pass compensation,
// amounts or other unapproved fields are refused at the boundary.
func decodeStrict(w http.ResponseWriter, r *http.Request, dst any, limit int64) bool {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return false
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		phttp.Error(w, http.StatusBadRequest, "unexpected or invalid field: "+err.Error())
		return false
	}
	return true
}

func wave5Refuse(w http.ResponseWriter, reason string) {
	switch reason {
	case "not_found":
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "not found")
	case "not_admin", "not_allowed", "wrong_college", "not_assignee", "not_owner":
		phttp.Fail(w, http.StatusForbidden, phttp.CodeForbidden, "not permitted for this account")
	case "reason_required", "finding_required", "invalid_action", "empty_acknowledgement":
		phttp.Fail(w, http.StatusBadRequest, phttp.CodeBadRequest, strings.ReplaceAll(reason, "_", " "))
	default:
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, strings.ReplaceAll(reason, "_", " "))
	}
}

// ---- Admin SLA policies ----

func (h *Handler) Wave5ListPolicies(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support", "college", "guide", "student") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, policy_key, version, due_hours,
		       array_to_string(working_days, ','), to_char(workday_start, 'HH24:MI'),
		       to_char(workday_end, 'HH24:MI'), timezone, to_char(effective_from, 'YYYY-MM-DD'),
		       status, created_by, activated_by,
		       COALESCE(to_char(activated_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM system.sla_policies ORDER BY policy_key, version DESC, id DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id int64
		var key, days, ws, we, tz, eff, status, cb, ab, actAt, createdAt string
		var ver, hours int
		if err := rows.Scan(&id, &key, &ver, &hours, &days, &ws, &we, &tz, &eff, &status, &cb, &ab, &actAt, &createdAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "policy_key": key, "version": ver, "due_hours": hours,
			"working_days": days, "workday_start": ws, "workday_end": we, "timezone": tz,
			"effective_from": eff, "status": status, "created_by": cb, "activated_by": ab,
			"activated_at": actAt, "created_at": createdAt,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"policies": out})
}

var wave5PolicyKeys = map[string]bool{
	"college_decision": true, "college_confirmation": true,
	"guide_ack": true, "guide_counselling": true, "college_grievance_reply": true,
}

func wave5ParsePolicyInput(in map[string]any, partial bool) (map[string]any, error) {
	allowed := map[string]bool{
		"policy_key": true, "due_hours": true, "working_days": true,
		"workday_start": true, "workday_end": true, "timezone": true, "effective_from": true,
	}
	for k := range in {
		if !allowed[k] {
			return nil, fmt.Errorf("unexpected field %q", k)
		}
	}
	out := map[string]any{}
	if v, ok := in["policy_key"]; ok || !partial {
		key, _ := v.(string)
		if !wave5PolicyKeys[key] {
			return nil, errors.New("invalid policy_key")
		}
		out["policy_key"] = key
	}
	if v, ok := in["due_hours"]; ok || !partial {
		f, ok2 := v.(float64)
		if !ok2 || f < 1 || f > 2160 || f != float64(int(f)) {
			return nil, errors.New("due_hours must be between 1 and 2160")
		}
		out["due_hours"] = int(f)
	}
	if v, ok := in["working_days"]; ok {
		arr, ok2 := v.([]any)
		if !ok2 {
			return nil, errors.New("working_days must be an array of ISO weekday numbers")
		}
		var days []int
		for _, x := range arr {
			f, ok3 := x.(float64)
			if !ok3 || f < 1 || f > 7 || f != float64(int(f)) {
				return nil, errors.New("working_days must be 1-7")
			}
			days = append(days, int(f))
		}
		out["working_days"] = days
	}
	for _, k := range []string{"workday_start", "workday_end"} {
		if v, ok := in[k]; ok {
			s, _ := v.(string)
			if _, err := time.Parse("15:04", s); err != nil {
				return nil, fmt.Errorf("%s must be HH:MM", k)
			}
			out[k] = s
		}
	}
	if v, ok := in["timezone"]; ok {
		s, _ := v.(string)
		if s == "" {
			return nil, errors.New("timezone is required")
		}
		out["timezone"] = s
	}
	if v, ok := in["effective_from"]; ok {
		s, _ := v.(string)
		if _, err := time.Parse("2006-01-02", s); err != nil {
			return nil, errors.New("effective_from must be YYYY-MM-DD")
		}
		out["effective_from"] = s
	}
	return out, nil
}

func (h *Handler) Wave5CreatePolicy(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	var in map[string]any
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	vals, err := wave5ParsePolicyInput(in, false)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	tx := pmw.GetTx(r.Context())
	key := vals["policy_key"].(string)
	hours := vals["due_hours"].(int)
	days, _ := vals["working_days"].([]int)
	if len(days) == 0 {
		days = []int{1, 2, 3, 4, 5}
	}
	ws, _ := vals["workday_start"].(string)
	if ws == "" {
		ws = "09:00"
	}
	we, _ := vals["workday_end"].(string)
	if we == "" {
		we = "18:00"
	}
	tz, _ := vals["timezone"].(string)
	if tz == "" {
		tz = "Asia/Kolkata"
	}
	eff, _ := vals["effective_from"].(string)
	var id int64
	err = tx.QueryRow(r.Context(), `
		INSERT INTO system.sla_policies
		    (policy_key, version, due_hours, working_days, workday_start, workday_end,
		     timezone, effective_from, status, created_by)
		VALUES ($1, (SELECT COALESCE(MAX(version), 0) + 1 FROM system.sla_policies WHERE policy_key = $1),
		        $2, $3, $4::time, $5::time, $6, COALESCE(NULLIF($7, '')::date, CURRENT_DATE), 'draft',
		        (SELECT email::text FROM platform.users WHERE id = $8::uuid))
		RETURNING id`, key, hours, days, ws, we, tz, eff, pmw.GetUserID(r.Context())).Scan(&id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": "draft"})
}

func (h *Handler) Wave5UpdatePolicy(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if _, err := strconv.ParseInt(id, 10, 64); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid policy id")
		return
	}
	var in map[string]any
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	tx := pmw.GetTx(r.Context())
	var status string
	err := tx.QueryRow(r.Context(), `SELECT status FROM system.sla_policies WHERE id = $1::bigint FOR UPDATE`, id).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Error(w, http.StatusNotFound, "policy not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "draft" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "an active or superseded policy cannot be changed; create a new version")
		return
	}
	delete(in, "policy_key")
	vals, err := wave5ParsePolicyInput(in, true)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	if len(vals) == 0 {
		phttp.Error(w, http.StatusBadRequest, "no fields to update")
		return
	}
	sets := []string{}
	args := []any{id}
	for k, v := range vals {
		args = append(args, v)
		switch k {
		case "workday_start", "workday_end":
			sets = append(sets, fmt.Sprintf("%s = $%d::time", k, len(args)))
		case "effective_from":
			sets = append(sets, fmt.Sprintf("%s = $%d::date", k, len(args)))
		default:
			sets = append(sets, fmt.Sprintf("%s = $%d", k, len(args)))
		}
	}
	_, err = tx.Exec(r.Context(), `UPDATE system.sla_policies SET `+strings.Join(sets, ", ")+`, updated_at = now() WHERE id = $1::bigint`, args...)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "draft"})
}

func (h *Handler) Wave5ActivatePolicy(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	var status, reason string
	var ver int
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason, COALESCE(version_no, 0) FROM system.fn_activate_sla_policy($1::bigint)`, id).
		Scan(&status, &reason, &ver)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "active" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "active", "version": ver})
}

// ---- Admin remedy policies + decisions ----

func (h *Handler) Wave5ListRemedyPolicies(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, breach_code, remedy_type, amount_credits, amount_inr::float8,
		       financial_authorisation_ref, status, updated_by,
		       to_char(updated_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM system.sla_remedy_policies ORDER BY breach_code LIMIT 100`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id int64
		var code, rtype, authRef, status, by, at string
		var credits int
		var inr float64
		if err := rows.Scan(&id, &code, &rtype, &credits, &inr, &authRef, &status, &by, &at); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "breach_code": code, "remedy_type": rtype, "amount_credits": credits,
			"amount_inr": inr, "financial_authorisation_ref": authRef, "status": status,
			"updated_by": by, "updated_at": at,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"remedy_policies": out})
}

func (h *Handler) Wave5UpsertRemedyPolicy(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	var in struct {
		BreachCode                string  `json:"breach_code"`
		RemedyType                string  `json:"remedy_type"`
		AmountCredits             int     `json:"amount_credits"`
		AmountINR                 float64 `json:"amount_inr"`
		FinancialAuthorisationRef string  `json:"financial_authorisation_ref"`
		Status                    string  `json:"status"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	code := strings.TrimSpace(in.BreachCode)
	if code == "" {
		code = "default"
	}
	switch in.RemedyType {
	case "credit_compensation", "refund", "waiver", "apology":
	default:
		phttp.Error(w, http.StatusBadRequest, "invalid remedy_type")
		return
	}
	status := in.Status
	if status == "" {
		status = "draft"
	}
	if status != "draft" && status != "active" {
		phttp.Error(w, http.StatusBadRequest, "invalid status")
		return
	}
	if in.AmountCredits < 0 || in.AmountINR < 0 {
		phttp.Error(w, http.StatusBadRequest, "amounts cannot be negative")
		return
	}
	var id int64
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		INSERT INTO system.sla_remedy_policies
		    (breach_code, remedy_type, amount_credits, amount_inr, financial_authorisation_ref, status, updated_by)
		VALUES ($1, $2, $3, $4, $5, $6, (SELECT email::text FROM platform.users WHERE id = $7::uuid))
		ON CONFLICT (breach_code) DO UPDATE
		   SET remedy_type = EXCLUDED.remedy_type, amount_credits = EXCLUDED.amount_credits,
		       amount_inr = EXCLUDED.amount_inr, financial_authorisation_ref = EXCLUDED.financial_authorisation_ref,
		       status = EXCLUDED.status, updated_by = EXCLUDED.updated_by, updated_at = now()
		RETURNING id`, code, in.RemedyType, in.AmountCredits, in.AmountINR,
		strings.TrimSpace(in.FinancialAuthorisationRef), status, pmw.GetUserID(r.Context())).Scan(&id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave5AdminBreaches(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	h.wave5ListBreaches(w, r, false)
}

func (h *Handler) wave5ListBreaches(w http.ResponseWriter, r *http.Request, openOnly bool) {
	where := "1=1"
	if openOnly {
		where = "b.status IN ('open','verified','finding_submitted')"
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT b.id::text, b.status, t.task_type, b.claim_note, b.support_note,
		       b.verified_by, b.finding, b.finding_evidence, b.finding_by, b.reject_reason,
		       t.policy_version, to_char(t.due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
		       CASE WHEN t.due_at < now() THEN true ELSE false END,
		       to_char(b.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
		       COALESCE(rd.action, ''), COALESCE(rd.note, ''), rd.amount_credits, COALESCE(rd.authorisation_ref, '')
		  FROM system.sla_breaches b
		  JOIN system.sla_tasks t ON t.id = b.task_id
		  LEFT JOIN system.sla_remedy_decisions rd ON rd.breach_id = b.id
		 WHERE `+where+`
		 ORDER BY b.created_at DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, status, taskType, claimNote, supportNote, verifiedBy, finding, evidence, findingBy, rejectReason, dueAt, createdAt, rdAction, rdNote, rdRef string
		var overdue bool
		var ver int
		var rdCredits *int
		if err := rows.Scan(&id, &status, &taskType, &claimNote, &supportNote, &verifiedBy,
			&finding, &evidence, &findingBy, &rejectReason, &ver, &dueAt, &overdue, &createdAt,
			&rdAction, &rdNote, &rdCredits, &rdRef); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "status": status, "task_type": taskType, "claim_note": claimNote,
			"support_note": supportNote, "verified_by": verifiedBy, "finding": finding,
			"finding_evidence": evidence, "finding_by": findingBy, "reject_reason": rejectReason,
			"policy_version": ver, "due_at": dueAt, "overdue": overdue, "created_at": createdAt,
			"remedy_action": rdAction, "remedy_note": rdNote, "remedy_credits": rdCredits,
			"authorisation_ref": rdRef,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"breaches": out})
}

func (h *Handler) Wave5DecideRemedy(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid breach id")
		return
	}
	var in struct {
		Action string `json:"action"`
		Note   string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	var status, reason, rtype string
	var credits int
	var inr pgtype.Numeric
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason, remedy_type, amount_credits, amount_inr
		   FROM system.fn_sla_decide_remedy($1::uuid, $2, $3)`, id, in.Action, in.Note).
		Scan(&status, &reason, &rtype, &credits, &inr)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "status": status, "remedy_type": rtype, "amount_credits": credits,
	})
}

// ---- Support breach review ----

func (h *Handler) Wave5SupportBreaches(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	var scanned int
	if err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `SELECT system.fn_sla_scan_overdue()`).Scan(&scanned); err != nil {
		writeWorkflowError(w, err)
		return
	}
	h.wave5ListBreaches(w, r, true)
}

func (h *Handler) wave5SupportDecide(w http.ResponseWriter, r *http.Request, action string) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid breach id")
		return
	}
	var in struct {
		Note string `json:"note"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	var status, reason string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason FROM system.fn_sla_support_decide($1::uuid, $2, $3)`, id, action, in.Note).
		Scan(&status, &reason)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave5VerifyBreach(w http.ResponseWriter, r *http.Request) {
	h.wave5SupportDecide(w, r, "verify")
}

func (h *Handler) Wave5RejectBreach(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid breach id")
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if !decodeStrict(w, r, &in, 8<<10) {
		return
	}
	var status, reason string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason FROM system.fn_sla_support_decide($1::uuid, 'reject', $2)`, id, in.Reason).
		Scan(&status, &reason)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

func (h *Handler) Wave5SubmitFinding(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid breach id")
		return
	}
	var in struct {
		Finding      string `json:"finding"`
		EvidenceNote string `json:"evidence_note"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	var status, reason string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason FROM system.fn_sla_submit_finding($1::uuid, $2, $3)`, id, in.Finding, in.EvidenceNote).
		Scan(&status, &reason)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

// ---- Guide tasks ----

func (h *Handler) Wave5GuideTasks(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	tx := pmw.GetTx(r.Context())
	if _, err := tx.Exec(r.Context(), `
		SELECT system.fn_sla_ensure_task('guide_ack', 'lead', la.lead_id, la.guide_id, l.college_id, la.guide_id)
		  FROM crm.lead_acquisitions la
		  JOIN crm.leads l ON l.id = la.lead_id
		 WHERE la.guide_id = $1::uuid AND la.acquired_at > now() - interval '30 days'
		 LIMIT 50`, uid); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `
		SELECT system.fn_sla_ensure_task('guide_counselling', 'lead', gr.id, gr.guide_id, gr.college_id, gr.guide_id)
		  FROM crm.guidance_requests gr
		 WHERE gr.guide_id = $1::uuid AND gr.status = 'accepted' AND gr.created_at > now() - interval '30 days'
		 LIMIT 50`, uid); err != nil {
		writeWorkflowError(w, err)
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT t.id::text, t.task_type, t.state, t.policy_version,
		       to_char(t.due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
		       CASE WHEN t.due_at < now() AND t.state NOT IN ('completed') THEN true ELSE false END,
		       COALESCE(to_char(t.acknowledged_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(b.status, '')
		  FROM system.sla_tasks t
		  LEFT JOIN system.sla_breaches b ON b.task_id = t.id
		 WHERE t.guide_id = $1::uuid
		 ORDER BY CASE WHEN t.state IN ('completed') THEN 1 ELSE 0 END, t.due_at ASC LIMIT 200`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, ttype, state, dueAt, ackAt, breach string
		var ver int
		var overdue bool
		if err := rows.Scan(&id, &ttype, &state, &ver, &dueAt, &overdue, &ackAt, &breach); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "task_type": ttype, "state": state, "policy_version": ver,
			"due_at": dueAt, "overdue": overdue, "acknowledged_at": ackAt, "breach_status": breach,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"tasks": out})
}

func (h *Handler) Wave5GuideAck(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid task id")
		return
	}
	var in struct {
		Message string `json:"message"`
	}
	if !decodeStrict(w, r, &in, 16<<10) {
		return
	}
	var status, reason string
	var due *time.Time
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason, due_at FROM system.fn_sla_guide_ack($1::uuid, $2)`, id, in.Message).
		Scan(&status, &reason, &due)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "acknowledged", "due_at": due})
}

// ---- College clocks ----

func (h *Handler) Wave5CollegeTasks(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	tx := pmw.GetTx(r.Context())
	if _, err := tx.Exec(r.Context(), `
		SELECT system.fn_sla_ensure_task('college_decision', 'application', a.id, NULL, a.college_id, NULL)
		  FROM admissions.applications a
		 WHERE a.college_id = $1::uuid
		   AND a.status IN ('submitted', 'under_review', 'document_verification')
		 LIMIT 200`, collegeID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if _, err := tx.Exec(r.Context(), `
		SELECT system.fn_sla_ensure_task('college_confirmation', 'application', a.id, NULL, a.college_id, NULL)
		  FROM admissions.applications a
		 WHERE a.college_id = $1::uuid
		   AND a.status IN ('offer', 'fee_pending')
		 LIMIT 200`, collegeID); err != nil {
		writeWorkflowError(w, err)
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT a.id::text, a.app_number, a.status::text, COALESCE(d.id::text, ''), COALESCE(c.id::text, ''),
		       COALESCE(d.state, ''), COALESCE(to_char(d.due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(CASE WHEN d.due_at < now() AND d.state NOT IN ('completed') THEN true ELSE false END, false),
		       COALESCE(c.state, ''), COALESCE(to_char(c.due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(CASE WHEN c.due_at < now() AND c.state NOT IN ('completed') THEN true ELSE false END, false),
		       d.pause_reason,
		       CASE WHEN d.state = 'paused' THEN (d.paused_remaining_seconds / 60)::int ELSE NULL END
		  FROM admissions.applications a
		  LEFT JOIN system.sla_tasks d ON d.task_type = 'college_decision' AND d.subject_id = a.id
		  LEFT JOIN system.sla_tasks c ON c.task_type = 'college_confirmation' AND c.subject_id = a.id
		 WHERE a.college_id = $1::uuid
		   AND a.status IN ('submitted', 'under_review', 'document_verification', 'correction_required', 'offer', 'fee_pending')
		 ORDER BY COALESCE(d.due_at, c.due_at) ASC NULLS LAST LIMIT 200`, collegeID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var appID, appNo, appStatus, decTaskID, confTaskID, decState, decDue, confState, confDue, pauseReason string
		var decOverdue, confOverdue bool
		var pauseRemaining *int
		if err := rows.Scan(&appID, &appNo, &appStatus, &decTaskID, &confTaskID, &decState, &decDue, &decOverdue,
			&confState, &confDue, &confOverdue, &pauseReason, &pauseRemaining); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"application_id": appID, "app_number": appNo, "application_status": appStatus,
			"decision_task_id": decTaskID, "confirmation_task_id": confTaskID,
			"decision_state": decState, "decision_due_at": decDue, "decision_overdue": decOverdue,
			"confirmation_state": confState, "confirmation_due_at": confDue,
			"confirmation_overdue": confOverdue, "paused": decState == "paused",
			"pause_reason": pauseReason, "paused_remaining_minutes": pauseRemaining,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"tasks": out})
}

func (h *Handler) Wave5PauseTask(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid task id")
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if !decodeStrict(w, r, &in, 4<<10) {
		return
	}
	var status, reason string
	var remaining *int64
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason, remaining_seconds FROM system.fn_sla_pause_task($1::uuid, $2)`, id, in.Reason).
		Scan(&status, &reason, &remaining)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "paused", "remaining_seconds": remaining})
}

func (h *Handler) Wave5ResumeTask(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid task id")
		return
	}
	var status, reason string
	var due *time.Time
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason, due_at FROM system.fn_sla_resume_task($1::uuid)`, id).
		Scan(&status, &reason, &due)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave5Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "resumed", "due_at": due})
}

// ---- Student SLA status ----

func (h *Handler) Wave5StudentSLA(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	tx := pmw.GetTx(r.Context())
	if _, err := tx.Exec(r.Context(), `
		SELECT system.fn_sla_ensure_task('college_decision', 'application', a.id, NULL, a.college_id, NULL)
		  FROM admissions.applications a
		 WHERE a.student_id = $1::uuid
		   AND a.status IN ('submitted', 'under_review', 'document_verification')
		 LIMIT 100`, uid); err != nil {
		writeWorkflowError(w, err)
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT a.id::text, a.app_number, c.name, a.status::text,
		       COALESCE(d.state, 'awaiting_policy'),
		       COALESCE(to_char(d.due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(CASE WHEN d.due_at < now() AND d.state NOT IN ('completed') THEN true ELSE false END, false),
		       COALESCE(to_char(d.acknowledged_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       COALESCE(b.status, '')
		  FROM admissions.applications a
		  JOIN catalog.colleges c ON c.id = a.college_id
		  LEFT JOIN system.sla_tasks d ON d.task_type = 'college_decision' AND d.subject_id = a.id
		  LEFT JOIN system.sla_breaches b ON b.task_id = d.id
		 WHERE a.student_id = $1::uuid
		   AND a.status IN ('submitted', 'under_review', 'document_verification', 'correction_required', 'shortlisted', 'offer', 'fee_pending')
		 ORDER BY a.created_at DESC LIMIT 100`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var appID, appNo, college, appStatus, taskState, dueAt, ackAt, breach string
		var overdue bool
		if err := rows.Scan(&appID, &appNo, &college, &appStatus, &taskState, &dueAt, &overdue, &ackAt, &breach); err != nil {
			writeWorkflowError(w, err)
			return
		}
		escalation := ""
		if overdue || breach != "" {
			escalation = "Your expected response time has passed. Raise a support ticket for help; no automatic admission, charge or refund is made."
		}
		out = append(out, map[string]any{
			"application_id": appID, "app_number": appNo, "college_name": college,
			"application_status": appStatus, "task_state": taskState, "due_at": dueAt,
			"overdue": overdue, "acknowledged_at": ackAt, "breach_status": breach,
			"escalation_help": escalation,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"applications": out})
}
