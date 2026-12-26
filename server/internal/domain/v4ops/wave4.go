// wave4.go — Wave 4 college grievance routing/replies and NILA KB versioning
// layered on migration 147.
//
//	POST /student/grievances/{id}/route-college     student consent to route
//	GET  /college/grievances                        own routed grievances
//	GET  /college/grievances/{id}                   detail + visible replies
//	POST /college/grievances/{id}/reply             reply (disclosure guard)
//	GET  /admin/nila/kb/versions                    version history
//	POST /admin/nila/kb/versions                    create/edit draft version
//	POST /admin/nila/kb/versions/{id}/approve       record review + approval
//	POST /admin/nila/kb/versions/{id}/publish       publish if checks pass
package v4ops

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// RegisterWave4 mounts the Wave 4 routes.
func (h *Handler) RegisterWave4(r chi.Router) {
	r.Post("/student/grievances/{id}/route-college", h.Wave4RouteGrievance)
	r.Route("/college/grievances", func(r chi.Router) {
		r.Get("/", h.Wave4ListCollegeGrievances)
		r.Get("/{id}", h.Wave4GetCollegeGrievance)
		r.Post("/{id}/reply", h.Wave4CollegeReplyGrievance)
	})
	r.Route("/admin/nila/kb/versions", func(r chi.Router) {
		r.Get("/", h.Wave4ListNilaVersions)
		r.Post("/", h.Wave4CreateNilaVersion)
		r.Post("/{id}/approve", h.Wave4ApproveNilaVersion)
		r.Post("/{id}/publish", h.Wave4PublishNilaVersion)
	})
}

func wave4Refuse(w http.ResponseWriter, reason string) {
	var status int
	var code phttp.Code
	var msg string
	switch reason {
	case "not_found":
		status, code, msg = http.StatusNotFound, phttp.CodeNotFound, "not found"
	case "not_owner", "wrong_college":
		status, code, msg = http.StatusForbidden, phttp.CodeForbidden, "not permitted for this account"
	case "no_college":
		status, code, msg = http.StatusConflict, phttp.CodeConflict, "grievance has no linked college"
	case "already_routed", "closed":
		status, code, msg = http.StatusConflict, phttp.CodeConflict, "grievance cannot be changed in its current state"
	case "not_consented":
		status, code, msg = http.StatusForbidden, phttp.CodeForbidden, "student has not consented to share this grievance with the college"
	case "private_evidence_disclosure":
		status, code, msg = http.StatusUnprocessableEntity, phttp.CodeBadRequest, "private evidence cannot be disclosed publicly"
	case "invalid_body", "invalid_visibility":
		status, code, msg = http.StatusBadRequest, phttp.CodeBadRequest, "invalid reply"
	default:
		status, code, msg = http.StatusConflict, phttp.CodeConflict, "request refused"
	}
	phttp.Fail(w, status, code, msg)
}

func (h *Handler) Wave4RouteGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var status, reason string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(),
		`SELECT status, reason FROM engagement.fn_route_grievance_to_college($1::uuid)`, id).
		Scan(&status, &reason)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "routed" {
		wave4Refuse(w, reason)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "routed", "routed_to_college": true})
}

func (h *Handler) Wave4ListCollegeGrievances(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT g.id::text, g.subject, g.status, g.routed_to_college,
		       COALESCE(u.name, ''), COALESCE(u.email::text, ''),
		       to_char(g.routed_at, 'YYYY-MM-DD HH24:MI'),
		       COALESCE(to_char(g.sla_due_at, 'YYYY-MM-DD HH24:MI'), ''),
		       CASE WHEN g.sla_due_at IS NOT NULL AND g.sla_due_at < now()
		             AND g.status NOT IN ('resolved','closed') THEN true ELSE false END AS overdue,
		       (SELECT count(*) FROM engagement.college_grievance_replies cr
		         WHERE cr.grievance_id = g.id) AS reply_count
		  FROM engagement.academic_grievances g
		  JOIN platform.users u ON u.id = g.student_user_id
		 WHERE g.routed_to_college AND g.college_id = $1::uuid
		 ORDER BY CASE WHEN g.status IN ('resolved','closed') THEN 1 ELSE 0 END,
		          g.sla_due_at NULLS LAST, g.created_at DESC
		 LIMIT 200`, collegeID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, subject, status, student, email, routedAt, slaDue string
		var routed, overdue bool
		var replyCount int
		if err := rows.Scan(&id, &subject, &status, &routed, &student, &email, &routedAt, &slaDue, &overdue, &replyCount); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "subject": subject, "status": status, "routed_to_college": routed,
			"student_name": student, "student_email": email, "routed_at": routedAt,
			"sla_due_at": slaDue, "sla_overdue": overdue, "reply_count": replyCount,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"grievances": out})
}

func (h *Handler) Wave4GetCollegeGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var subject, body, status, student, email, routedAt, slaDue, resolution string
	var routed, overdue bool
	var privateEvidence bool
	err := tx.QueryRow(r.Context(), `
		SELECT g.subject, g.body, g.status, g.routed_to_college,
		       COALESCE(u.name, ''), COALESCE(u.email::text, ''),
		       to_char(g.routed_at, 'YYYY-MM-DD HH24:MI'),
		       COALESCE(to_char(g.sla_due_at, 'YYYY-MM-DD HH24:MI'), ''),
		       g.resolution_note,
		       (g.private_evidence_key <> '' OR g.attachment_object_key <> ''),
		       CASE WHEN g.sla_due_at IS NOT NULL AND g.sla_due_at < now()
		             AND g.status NOT IN ('resolved','closed') THEN true ELSE false END
		  FROM engagement.academic_grievances g
		  JOIN platform.users u ON u.id = g.student_user_id
		 WHERE g.id = $1::uuid AND g.college_id = $2::uuid AND g.routed_to_college`, id, collegeID).
		Scan(&subject, &body, &status, &routed, &student, &email, &routedAt, &slaDue, &resolution, &privateEvidence, &overdue)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			wave4Refuse(w, "not_consented")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, author_role, body, visibility,
		       to_char(created_at, 'YYYY-MM-DD HH24:MI')
		  FROM engagement.college_grievance_replies
		 WHERE grievance_id = $1::uuid
		 ORDER BY created_at ASC LIMIT 200`, id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	replies := []map[string]any{}
	for rows.Next() {
		var rid, role, rbody, vis, at string
		if err := rows.Scan(&rid, &role, &rbody, &vis, &at); err != nil {
			writeWorkflowError(w, err)
			return
		}
		replies = append(replies, map[string]any{
			"id": rid, "author_role": role, "body": rbody, "visibility": vis, "created_at": at,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"grievance": map[string]any{
			"id": id, "subject": subject, "body": body, "status": status,
			"routed_to_college": routed, "student_name": student, "student_email": email,
			"routed_at": routedAt, "sla_due_at": slaDue, "sla_overdue": overdue,
			"resolution_note": resolution, "has_private_evidence": privateEvidence,
		},
		"replies": replies,
	})
}

func (h *Handler) Wave4CollegeReplyGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var in struct {
		Body       string `json:"body"`
		Visibility string `json:"visibility"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	tx := pmw.GetTx(r.Context())
	var replyID, status, reason string
	var due *time.Time
	err := tx.QueryRow(r.Context(),
		`SELECT COALESCE(reply_id::text, ''), status, reason, sla_due_at
		   FROM engagement.fn_post_college_grievance_reply($1::uuid, $2, $3)`,
		id, in.Body, in.Visibility).Scan(&replyID, &status, &reason, &due)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "replied" {
		wave4Refuse(w, reason)
		return
	}
	dueText := ""
	if due != nil {
		dueText = due.UTC().Format("2006-01-02 15:04")
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{
		"id": replyID, "grievance_id": id, "status": "under_review", "sla_due_at": dueText,
	})
}

// ---- NILA KB versioning ----

func (h *Handler) Wave4ListNilaVersions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, COALESCE(kb_id, 0), question, answer, category, language, tab,
		       official_source_required, official_source_url,
		       COALESCE(to_char(source_checked_at, 'YYYY-MM-DD'), ''),
		       safety_reviewed, safety_note, status, version_no, block_reason,
		       COALESCE(created_by::text, ''), COALESCE(reviewed_by::text, ''),
		       COALESCE(to_char(published_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), ''),
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM engagement.nila_kb_versions
		 ORDER BY created_at DESC LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]any{}
	for rows.Next() {
		var id, kbID, ver int64
		var question, answer, category, language, tab, sourceURL, checked, safetyNote, status, blockReason, createdBy, reviewedBy, publishedAt, createdAt string
		var sourceRequired, safetyReviewed bool
		if err := rows.Scan(&id, &kbID, &question, &answer, &category, &language, &tab,
			&sourceRequired, &sourceURL, &checked, &safetyReviewed, &safetyNote, &status, &ver,
			&blockReason, &createdBy, &reviewedBy, &publishedAt, &createdAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]any{
			"id": id, "kb_id": kbID, "question": question, "answer": answer, "category": category,
			"language": language, "tab": tab, "official_source_required": sourceRequired,
			"official_source_url": sourceURL, "source_checked_at": checked,
			"safety_reviewed": safetyReviewed, "safety_note": safetyNote, "status": status,
			"version_no": ver, "block_reason": blockReason, "created_by": createdBy,
			"reviewed_by": reviewedBy, "published_at": publishedAt, "created_at": createdAt,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"versions": out})
}

func (h *Handler) Wave4CreateNilaVersion(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	var in struct {
		ID                     int64  `json:"id"`
		KBID                   int64  `json:"kb_id"`
		Question               string `json:"question"`
		Answer                 string `json:"answer"`
		Category               string `json:"category"`
		Language               string `json:"language"`
		Tab                    string `json:"tab"`
		OfficialSourceRequired bool   `json:"official_source_required"`
		OfficialSourceURL      string `json:"official_source_url"`
		SourceCheckedAt        string `json:"source_checked_at"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	q := strings.TrimSpace(in.Question)
	a := strings.TrimSpace(in.Answer)
	if len([]rune(q)) < 3 || len([]rune(q)) > 500 || len([]rune(a)) < 5 || len([]rune(a)) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "question (3-500 chars) and answer (5-4000 chars) are required")
		return
	}
	lang := strings.ToLower(strings.TrimSpace(in.Language))
	if lang == "" {
		lang = "en"
	}
	if lang != "en" && lang != "ta" && lang != "tanglish" {
		phttp.Error(w, http.StatusBadRequest, "invalid language")
		return
	}
	tab := strings.ToLower(strings.TrimSpace(in.Tab))
	if tab == "" {
		tab = "general"
	}
	switch tab {
	case "general", "admissions", "fees", "scholarships", "colleges", "courses", "support":
	default:
		phttp.Error(w, http.StatusBadRequest, "invalid tab")
		return
	}
	var checked any
	if s := strings.TrimSpace(in.SourceCheckedAt); s != "" {
		t, err := time.Parse("2006-01-02", s)
		if err != nil {
			phttp.Error(w, http.StatusBadRequest, "source_checked_at must be YYYY-MM-DD")
			return
		}
		checked = t
	}
	tx := pmw.GetTx(r.Context())
	// Editing an existing draft updates it in place; published/superseded
	// versions are immutable and a new draft row is created instead.
	if in.ID > 0 {
		var status string
		err := tx.QueryRow(r.Context(), `SELECT status FROM engagement.nila_kb_versions WHERE id = $1 FOR UPDATE`, in.ID).Scan(&status)
		if errors.Is(err, pgx.ErrNoRows) {
			phttp.Error(w, http.StatusNotFound, "version not found")
			return
		}
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
		if status == "draft" {
			_, err = tx.Exec(r.Context(), `
				UPDATE engagement.nila_kb_versions
				   SET question = $2, answer = $3, category = $4, language = $5, tab = $6,
				       official_source_required = $7, official_source_url = $8,
				       source_checked_at = $9, safety_reviewed = false, safety_note = '',
				       status = 'draft', block_reason = '', updated_at = now()
				 WHERE id = $1`, in.ID, q, a, strings.TrimSpace(in.Category), lang, tab,
				in.OfficialSourceRequired, strings.TrimSpace(in.OfficialSourceURL), checked)
			if err != nil {
				writeWorkflowError(w, err)
				return
			}
			phttp.JSON(w, http.StatusOK, map[string]any{"id": in.ID, "status": "draft"})
			return
		}
	}
	var id int64
	err := tx.QueryRow(r.Context(), `
		INSERT INTO engagement.nila_kb_versions
		    (kb_id, question, answer, category, language, tab, official_source_required,
		     official_source_url, source_checked_at, status, created_by)
		VALUES (NULLIF($1, 0), $2, $3, $4, $5, $6, $7, $8, $9, 'draft',
		        (SELECT email::text FROM platform.users WHERE id = $10::uuid))
		RETURNING id`, in.KBID, q, a, strings.TrimSpace(in.Category), lang, tab,
		in.OfficialSourceRequired, strings.TrimSpace(in.OfficialSourceURL), checked,
		pmw.GetUserID(r.Context())).Scan(&id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": "draft"})
}

func (h *Handler) Wave4ApproveNilaVersion(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if _, err := strconv.ParseInt(id, 10, 64); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid version id")
		return
	}
	var in struct {
		SafetyReviewed    bool   `json:"safety_reviewed"`
		SafetyNote        string `json:"safety_note"`
		Answer            string `json:"answer"`
		OfficialSourceURL string `json:"official_source_url"`
		SourceCheckedAt   string `json:"source_checked_at"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if !in.SafetyReviewed || len([]rune(strings.TrimSpace(in.SafetyNote))) < 3 {
		phttp.Error(w, http.StatusBadRequest, "safety_reviewed and a safety note (3+ chars) are required to approve")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status, answer, sourceURL string
	var checked any
	err := tx.QueryRow(r.Context(), `
		SELECT status, answer, official_source_url, source_checked_at
		  FROM engagement.nila_kb_versions WHERE id = $1::bigint FOR UPDATE`, id).
		Scan(&status, &answer, &sourceURL, &checked)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Error(w, http.StatusNotFound, "version not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if status != "draft" && status != "blocked" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "only draft or blocked versions can be approved")
		return
	}
	if a := strings.TrimSpace(in.Answer); a != "" {
		if len([]rune(a)) < 5 || len([]rune(a)) > 4000 {
			phttp.Error(w, http.StatusBadRequest, "answer must be 5 to 4000 characters")
			return
		}
		answer = a
	}
	if s := strings.TrimSpace(in.OfficialSourceURL); s != "" {
		sourceURL = s
	}
	if s := strings.TrimSpace(in.SourceCheckedAt); s != "" {
		t, err := time.Parse("2006-01-02", s)
		if err != nil {
			phttp.Error(w, http.StatusBadRequest, "source_checked_at must be YYYY-MM-DD")
			return
		}
		checked = t
	}
	_, err = tx.Exec(r.Context(), `
		UPDATE engagement.nila_kb_versions
		   SET answer = $2, official_source_url = $3, source_checked_at = $4,
		       safety_reviewed = true, safety_note = $5, status = 'approved',
		       block_reason = '',
		       reviewed_by = (SELECT email::text FROM platform.users WHERE id = $6::uuid),
		       reviewed_at = now(), updated_at = now()
		 WHERE id = $1::bigint`, id, answer, sourceURL, checked, strings.TrimSpace(in.SafetyNote), pmw.GetUserID(r.Context()))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "approved"})
}

func (h *Handler) Wave4PublishNilaVersion(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if _, err := strconv.ParseInt(id, 10, 64); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid version id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var status, reason string
	var kbID int64
	var verNo int
	err := tx.QueryRow(r.Context(), `
		SELECT out_status, out_reason, COALESCE(out_kb_id, 0), COALESCE(out_version_no, 0)
		  FROM engagement.fn_publish_nila_kb_version($1::bigint,
		       (SELECT email::text FROM platform.users WHERE id = $2::uuid))`,
		id, pmw.GetUserID(r.Context())).Scan(&status, &reason, &kbID, &verNo)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) {
			writeWorkflowError(w, err)
			return
		}
		writeWorkflowError(w, err)
		return
	}
	if status == "refused" {
		wave4Refuse(w, reason)
		return
	}
	if status == "blocked" {
		phttp.JSON(w, http.StatusConflict, map[string]any{
			"status": status, "reason": reason, "code": "NILA_KB_BLOCKED",
			"message": "publication blocked: " + strings.ReplaceAll(reason, "_", " "),
		})
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "status": "published", "kb_id": kbID, "version_no": verNo,
	})
}
