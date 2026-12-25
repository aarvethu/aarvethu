// seconddash.go — Student Second Dashboard: Academic Grievance (kept separate
// from engagement.support_tickets) and NILA AI (zero-ML Postgres KB + support
// review queue). Tables and RLS live in migration 135 (§C/§D).
package v4ops

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

const (
	MaxGrievanceAttachmentBytes = MaxProofBytes
	grievancePrefix             = "academic-grievances/"
	nilaMatchThreshold          = 0.22
)

var allowedGrievanceTransitions = map[string]map[string]bool{
	"open":         {"under_review": true, "resolved": true, "closed": true},
	"under_review": {"escalated": true, "resolved": true, "closed": true},
	"escalated":    {"under_review": true, "resolved": true, "closed": true},
	"resolved":     {"closed": true},
}

// RegisterSecondDashboard mounts the Dec 31 Second Dashboard routes.
func (h *Handler) RegisterSecondDashboard(r chi.Router) {
	r.Get("/student/academic-grievances", h.gated("academic_grievance", h.ListMyGrievances))
	r.Post("/student/academic-grievances", h.gated("academic_grievance", h.CreateGrievance))
	r.Post("/student/academic-grievances/{id}/attachment", h.gated("academic_grievance", h.UploadGrievanceAttachment))
	r.Get("/student/academic-grievances/{id}/attachment-url", h.gated("academic_grievance", h.GrievanceAttachmentURL))

	r.Get("/student/academic-grievances/{id}/escalation-preview", h.gated("academic_grievance", h.EscalationPreview))
	r.Post("/student/academic-grievances/{id}/escalate", h.gated("academic_grievance", h.EscalateGrievance))
	r.Post("/student/academic-grievances/{id}/reopen", h.gated("academic_grievance", h.ReopenGrievance))

	r.Get("/support/academic-grievances", h.gated("academic_grievance", h.StaffGrievanceQueue))
	r.Patch("/support/academic-grievances/{id}", h.gated("academic_grievance", h.UpdateGrievance))
	r.Get("/support/academic-grievances/{id}/triage-notes", h.gated("academic_grievance", h.TriageNotes))
	r.Post("/support/academic-grievances/{id}/triage", h.gated("academic_grievance", h.TriageSensitiveGrievance))

	r.Post("/student/nila/ask", h.gated("nila_ai", h.NILAAsk))
	r.Get("/student/nila/unanswered", h.gated("nila_ai", h.MyNILAUnanswered))
	r.Post("/student/nila/unanswered/{id}/request-human", h.gated("nila_ai", h.RequestHumanReview))
	r.Get("/support/nila/unanswered", h.gated("nila_ai", h.StaffNILAQueue))
	r.Get("/support/nila/human-requests", h.gated("nila_ai", h.StaffNILAHumanQueue))
	r.Post("/support/nila/unanswered/{id}/approve", h.gated("nila_ai", h.NILAApprove))
	r.Post("/support/nila/unanswered/{id}/reject", h.gated("nila_ai", h.NILAReject))
	r.Get("/admin/nila/kb", h.gated("nila_ai", h.AdminNILAKB))
	r.Post("/admin/nila/kb", h.gated("nila_ai", h.AdminNILAUpsert))

	r.Get("/student/government-connect", h.gated("government_connect", h.ListGovernmentConnect))
	r.Get("/student/digital-id", h.gated("digital_student_id", h.GetDigitalStudentID))
}

// GovernmentConnectLink is one verified .gov.in destination.
type GovernmentConnectLink struct {
	Reference string `json:"reference"`
	Label     string `json:"label"`
	URL       string `json:"url"`
	Purpose   string `json:"purpose"`
}

// ListGovernmentConnect handles GET /student/government-connect.
func (h *Handler) ListGovernmentConnect(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student", "guide", "college", "support", "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT reference, label, url, purpose
		  FROM engagement.government_connect_links
		 WHERE verified
		 ORDER BY sort_order, reference`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []GovernmentConnectLink{}
	for rows.Next() {
		var l GovernmentConnectLink
		if err := rows.Scan(&l.Reference, &l.Label, &l.URL, &l.Purpose); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, l)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"links": out})
}

// DigitalStudentID is the Digital Student ID card projection.
type DigitalStudentID struct {
	StudentName      string `json:"student_name"`
	StudentCode      string `json:"student_code"`
	College          string `json:"college"`
	Course           string `json:"course"`
	AcademicYear     string `json:"academic_year"`
	MembershipStatus string `json:"membership_status"`
	VerifyToken      string `json:"verify_token"`
	QRPayload        string `json:"qr_payload"`
}

// GetDigitalStudentID handles GET /student/digital-id. The token is opaque
// and stable per student; the QR payload carries it for campus verification.
func (h *Handler) GetDigitalStudentID(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)
	uid := pmw.GetUserID(ctx)
	var out DigitalStudentID
	var courseName, appYear string
	if err := tx.QueryRow(ctx, `
		SELECT u.name, COALESCE(u.student_id, ''),
		       COALESCE(m.college_name, c.name, ''),
		       COALESCE(co.name, ''),
		       COALESCE(m.academic_year, ''),
		       CASE WHEN m.id IS NOT NULL THEN 'active' ELSE 'not_member' END
		  FROM platform.users u
		  LEFT JOIN LATERAL (
		      SELECT em.* FROM crm.external_admission_memberships em
		       WHERE em.student_user_id = u.id AND em.status = 'active'
		       ORDER BY em.activated_at DESC LIMIT 1
		  ) m ON true
		  LEFT JOIN catalog.colleges c ON c.id = COALESCE(m.college_id, u.college_id)
		  LEFT JOIN LATERAL (
		      SELECT a.course_id, a.college_id FROM admissions.applications a
		       WHERE a.student_id = u.id ORDER BY a.created_at DESC LIMIT 1
		  ) ap ON true
		  LEFT JOIN catalog.courses co ON co.id = ap.course_id
		 WHERE u.id = $1`, uid).Scan(&out.StudentName, &out.StudentCode, &out.College,
		&courseName, &out.AcademicYear, &out.MembershipStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			phttp.Error(w, http.StatusNotFound, "student profile not found")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	out.Course = courseName
	if out.AcademicYear == "" {
		if err := tx.QueryRow(ctx, `
			SELECT COALESCE(m.academic_year, '')
			  FROM crm.guide_external_admissions e
			  JOIN crm.external_admission_memberships m ON m.submission_id = e.id
			 WHERE m.student_user_id = $1
			 ORDER BY m.activated_at DESC LIMIT 1`, uid).Scan(&appYear); err == nil {
			out.AcademicYear = appYear
		}
	}
	var token string
	if err := tx.QueryRow(ctx, `
		INSERT INTO engagement.student_id_tokens (student_user_id)
		VALUES ($1)
		ON CONFLICT (student_user_id) DO UPDATE SET student_user_id = EXCLUDED.student_user_id
		RETURNING token::text`, uid).Scan(&token); err != nil {
		writeWorkflowError(w, err)
		return
	}
	out.VerifyToken = token
	out.QRPayload = "aarvethu:student-id:" + token
	phttp.JSON(w, http.StatusOK, out)
}

// ── Academic grievances ──────────────────────────────────────────────────

// GrievanceRow is one academic grievance record.
type GrievanceRow struct {
	ID             string `json:"id"`
	StudentUserID  string `json:"student_user_id,omitempty"`
	StudentEmail   string `json:"student_email,omitempty"`
	CollegeID      string `json:"college_id"`
	Subject        string `json:"subject"`
	Body           string `json:"body"`
	Status         string `json:"status"`
	HasAttachment  bool   `json:"has_attachment"`
	AttachmentMime string `json:"attachment_mime,omitempty"`
	AttachmentSize int    `json:"attachment_size_bytes,omitempty"`
	ResolutionNote string `json:"resolution_note"`
	CreatedAt      string `json:"created_at"`
	UpdatedAt      string `json:"updated_at"`
	ResolvedAt     string `json:"resolved_at"`
}

const grievanceCols = `
	g.id::text, COALESCE(g.college_id::text, ''), g.subject, g.body, g.status,
	g.attachment_object_key <> '', g.attachment_mime,
	COALESCE(g.attachment_size_bytes, 0), g.resolution_note,
	to_char(g.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
	to_char(g.updated_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
	COALESCE(to_char(g.resolved_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'), '')`

func scanGrievance(rows pgx.Rows, withOwner bool) ([]GrievanceRow, error) {
	out := []GrievanceRow{}
	for rows.Next() {
		var g GrievanceRow
		dst := []any{&g.ID, &g.CollegeID, &g.Subject, &g.Body, &g.Status,
			&g.HasAttachment, &g.AttachmentMime, &g.AttachmentSize, &g.ResolutionNote,
			&g.CreatedAt, &g.UpdatedAt, &g.ResolvedAt}
		if withOwner {
			dst = append([]any{&g.StudentUserID, &g.StudentEmail}, dst...)
		}
		if err := rows.Scan(dst...); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

// ListMyGrievances handles GET /student/academic-grievances.
func (h *Handler) ListMyGrievances(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT `+grievanceCols+`
		  FROM engagement.academic_grievances g
		 WHERE g.student_user_id = $1
		 ORDER BY g.created_at DESC
		 LIMIT 100`, pmw.GetUserID(r.Context()))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out, err := scanGrievance(rows, false)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": out})
}

// CreateGrievance handles POST /student/academic-grievances.
func (h *Handler) CreateGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	var in struct {
		CollegeID string `json:"college_id"`
		Subject   string `json:"subject"`
		Body      string `json:"body"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	subject := strings.TrimSpace(in.Subject)
	body := strings.TrimSpace(in.Body)
	if len([]rune(subject)) < 3 || len([]rune(subject)) > 200 {
		phttp.Error(w, http.StatusBadRequest, "subject must be 3 to 200 characters")
		return
	}
	if len([]rune(body)) < 10 || len([]rune(body)) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "description must be 10 to 4000 characters")
		return
	}
	collegeID := strings.TrimSpace(in.CollegeID)
	if collegeID != "" && !phttp.ValidUUID(collegeID) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}
	if collegeID == "" {
		collegeID = ""
	}
	var id string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		INSERT INTO engagement.academic_grievances
		       (student_user_id, college_id, subject, body)
		VALUES ($1, NULLIF($2, '')::uuid, $3, $4)
		RETURNING id::text`,
		pmw.GetUserID(r.Context()), collegeID, subject, body).Scan(&id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": "open"})
}

// UploadGrievanceAttachment handles POST /student/academic-grievances/{id}/attachment.
func (h *Handler) UploadGrievanceAttachment(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if h.store == nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "object storage unavailable")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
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
	if status != "open" && status != "under_review" {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "attachments are closed for a "+status+" grievance")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, MaxGrievanceAttachmentBytes+64*1024)
	if err := r.ParseMultipartForm(MaxGrievanceAttachmentBytes + 64*1024); err != nil {
		phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, "attachment must be at most 5 MB")
		return
	}
	file, _, err := r.FormFile("attachment")
	if err != nil {
		file, _, err = r.FormFile("file")
	}
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "attachment file is required")
		return
	}
	defer file.Close()
	buf, err := io.ReadAll(io.LimitReader(file, MaxGrievanceAttachmentBytes+1))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "could not read attachment")
		return
	}
	mime, ext, err := validateProofBytes(buf)
	if err != nil {
		if strings.Contains(err.Error(), "at most 5 MB") {
			phttp.Fail(w, http.StatusRequestEntityTooLarge, phttp.CodePayloadTooLarge, err.Error())
			return
		}
		phttp.Error(w, http.StatusBadRequest, strings.Replace(err.Error(), "proof", "attachment", 1))
		return
	}
	key, err := randomKey(grievancePrefix+id+"/", ext)
	if err != nil {
		phttp.Fail(w, http.StatusInternalServerError, phttp.CodeInternal, "could not allocate storage key")
		return
	}
	if err := h.store.Put(r.Context(), key, bytes.NewReader(buf), mime); err != nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "object storage unavailable")
		return
	}
	oldKey := ""
	_ = pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		SELECT attachment_object_key FROM engagement.academic_grievances
		 WHERE id = $1 AND student_user_id = $2`, id, pmw.GetUserID(r.Context())).Scan(&oldKey)
	tag, err := pmw.GetTx(r.Context()).Exec(r.Context(), `
		UPDATE engagement.academic_grievances
		   SET attachment_object_key = $2, attachment_mime = $3,
		       attachment_size_bytes = $4, updated_at = now()
		 WHERE id = $1 AND student_user_id = $5 AND status IN ('open', 'under_review')`,
		id, key, mime, len(buf), pmw.GetUserID(r.Context()))
	if err != nil || tag.RowsAffected() != 1 {
		_ = h.store.Delete(r.Context(), key)
		if err != nil {
			writeWorkflowError(w, err)
		} else {
			phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "grievance no longer accepts attachments")
		}
		return
	}
	if oldKey != "" && oldKey != key {
		_ = h.store.Delete(r.Context(), oldKey)
	}
	phttp.JSON(w, http.StatusOK, map[string]any{
		"id": id, "attachment_mime": mime, "attachment_size_bytes": len(buf),
	})
}

// GrievanceAttachmentURL handles GET /student/academic-grievances/{id}/attachment-url.
func (h *Handler) GrievanceAttachmentURL(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if h.store == nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "object storage unavailable")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var key string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		SELECT attachment_object_key FROM engagement.academic_grievances
		 WHERE id = $1 AND student_user_id = $2`, id, pmw.GetUserID(r.Context())).Scan(&key)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if key == "" {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "no attachment uploaded")
		return
	}
	url, err := h.store.PresignGet(r.Context(), key, 10*time.Minute)
	if err != nil {
		phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "could not sign attachment link")
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"url": url, "expires_in_seconds": 600})
}

// StaffGrievanceQueue handles GET /support/academic-grievances (?status=).
func (h *Handler) StaffGrievanceQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	if status != "" && status != "open" && status != "under_review" && status != "escalated" &&
		status != "resolved" && status != "closed" {
		phttp.Error(w, http.StatusBadRequest, "invalid status filter")
		return
	}
	restricted := strings.TrimSpace(r.URL.Query().Get("restricted"))
	if restricted != "" && restricted != "0" && restricted != "1" {
		phttp.Error(w, http.StatusBadRequest, "invalid restricted filter")
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT g.student_user_id::text, u.email::text, `+grievanceCols+`
		  FROM engagement.academic_grievances g
		  JOIN platform.users u ON u.id = g.student_user_id
		 WHERE ($1 = '' OR g.status = $1)
		   AND ($2 <> '1' OR EXISTS (
		       SELECT 1 FROM engagement.grievance_triage_notes tn
		        WHERE tn.grievance_id = g.id AND tn.sensitive))
		 ORDER BY CASE g.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1
		                         WHEN 'escalated' THEN 2 ELSE 3 END,
		          g.created_at ASC
		 LIMIT 200`, status, restricted)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out, err := scanGrievance(rows, true)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": out})
}

// UpdateGrievance handles PATCH /support/academic-grievances/{id}.
func (h *Handler) UpdateGrievance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid grievance id")
		return
	}
	var in struct {
		Status         string `json:"status"`
		ResolutionNote string `json:"resolution_note"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	target := strings.TrimSpace(in.Status)
	note := strings.TrimSpace(in.ResolutionNote)
	if len([]rune(note)) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "resolution note must be at most 4000 characters")
		return
	}
	var current, existingNote string
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		SELECT status, resolution_note FROM engagement.academic_grievances
		 WHERE id = $1 FOR UPDATE`, id).Scan(&current, &existingNote)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusNotFound, phttp.CodeNotFound, "grievance not found")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if target == "" {
		target = current
	}
	if target != current && !allowedGrievanceTransitions[current][target] {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict,
			"cannot move a "+current+" grievance to "+target)
		return
	}
	if note == "" {
		note = existingNote
	}
	if (target == "resolved" || target == "closed") && note == "" {
		phttp.Error(w, http.StatusBadRequest, "a resolution note is required to resolve or close")
		return
	}
	var resolvedAt any
	if target == "resolved" || target == "closed" {
		resolvedAt = time.Now()
	}
	_, err = pmw.GetTx(r.Context()).Exec(r.Context(), `
		UPDATE engagement.academic_grievances
		   SET status = $2, resolution_note = $3, updated_at = now(),
		       resolved_at = COALESCE($4::timestamptz, resolved_at)
		 WHERE id = $1`, id, target, note, resolvedAt)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": target})
}

// ── NILA AI ──────────────────────────────────────────────────────────────

// NILAResponse is the answer to a NILA question.
type NILAResponse struct {
	Matched   bool          `json:"matched"`
	Emergency bool          `json:"emergency,omitempty"`
	Answer    string        `json:"answer"`
	KBMatch   *NILAKBEntry  `json:"match,omitempty"`
	Related   []NILAKBEntry `json:"related"`
	Queued    bool          `json:"queued_for_review"`
	Question  string        `json:"question"`
	Language  string        `json:"language"`
}

var nilaEmergencyAnswers = map[string]string{
	"en":       "This sounds like an emergency or a risk to your safety. Please get immediate help: call 112 (emergency services) or 1800-180-5522 (Tele-MANAS mental health helpline, 24x7). If you can, contact a trusted person near you right now.",
	"ta":       "இது அவசரநிலை அல்லது உங்கள் பாதுகாப்புக்கு ஆபத்து என்று தெரிகிறது. உடனடியாக உதவி பெறுங்கள்: 112 (அவசர சேவை) அல்லது 1800-180-5522 (Tele-MANAS மனநல உதவி எண், 24x7) என்ற எண்ணை அழைக்கவும். முடிந்தால் அருகில் உள்ள நம்பகமான ஒருவரை இப்போதே தொடர்பு கொள்ளவும்.",
	"tanglish": "Idhu emergency illa unga safety-ku aapathu madhiri irukku. Udane help vaangunga: 112 (emergency services) illa 1800-180-5522 (Tele-MANAS mental health helpline, 24x7) call pannunga. Mudinja pakkam irukura nambikkai-yana aal kooda ippo join pannunga.",
}

func nilaEmergencyAnswer(lang string) string {
	if a, ok := nilaEmergencyAnswers[lang]; ok {
		return a
	}
	return nilaEmergencyAnswers["en"]
}

// nilaSafetyKeywords is checked BEFORE any knowledge-base search so a student
// in danger or facing ragging/abuse/threats always gets emergency guidance even
// if the database search fails or returns no matches.
var nilaSafetyKeywords = []string{
	// self-harm / immediate danger (English)
	"suicide", "suicidal", "kill myself", "kill me", "end my life", "self harm", "self-harm",
	"hurt myself", "cut myself", "want to die", "end it all", "overdose",
	"immediate danger", "in danger", "unsafe", "not safe", "fear for my life",
	"life is in danger", "emergency help", "need help now", "help me now",
	// ragging, abuse, harassment, threats (English)
	"ragging", "ragged", "abuse", "abused", "abusing", "abusive",
	"harass", "harassment", "harassed", "bully", "bullied", "bullying",
	"threat", "threaten", "threatened", "threatening", "blackmail", "extort", "extortion",
	"assault", "attack me", "beat me", "beaten", "hit me", "molest", "molested", "molestation",
	"rape", "raped", "sexual harassment", "stalker", "stalking", "following me",
	// Hindi
	"आत्महत्या", "खुदकुशी", "मरना चाहता", "खुद को नुकसान", "रैगिंग", "दुर्व्यवहार", "उत्पीड़न", "धमकी", "हमला",
	// Tamil
	"தற்கொலை", "என்னை கொல்ல", "சாக விரும்புகிறேன்", "ராகிங்", "துன்புறுத்த", "மிரட்ட",
	"தவறான நடத்தை", "பாலியல் தொந்தரவு", "அடித்த", "அடிக்கிற", "தாக்க", "ஆபத்து",
	"அவசர உதவி", "காப்பாற்று", "கொலை",
	// Tanglish
	"saaga", "saaganum", "suicide panna", "koluthukittu", "maranichiduven",
	"ragging panr", "ragging pann", "ragging nadak", "thunpuruth", "miratt",
	"adichut", "adikkur", "adichanga", "aapathu", "aabadha", "avasaram",
	"udhavi venum", "help venum", "molest panr", "seethanam", "kaapaath",
}

// nilaResolveLanguage maps the request language to auto/en/ta/tanglish.
// "auto" picks Tamil when the question contains Tamil script, else English.
func nilaResolveLanguage(raw, question string) (string, bool) {
	lang := strings.ToLower(strings.TrimSpace(raw))
	if lang == "" || lang == "auto" {
		for _, r := range question {
			if r >= 0x0B80 && r <= 0x0BFF {
				return "ta", true
			}
		}
		return "en", true
	}
	switch lang {
	case "en", "ta", "tanglish":
		return lang, true
	}
	return "", false
}

// NILAKBEntry is one NILA knowledge-base row.
type NILAKBEntry struct {
	ID       int64   `json:"id"`
	Question string  `json:"question"`
	Answer   string  `json:"answer"`
	Category string  `json:"category"`
	Language string  `json:"language"`
	Score    float64 `json:"score,omitempty"`
}

var (
	nilaEmailRe  = regexp.MustCompile(`(?i)[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}`)
	nilaPhoneRe  = regexp.MustCompile(`(?:\+?91[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}`)
	nilaDigitsRe = regexp.MustCompile(`\d{6,}`)
)

// ScrubNILAQuestion removes identity-bearing tokens before storage.
func ScrubNILAQuestion(q string) string {
	q = strings.Join(strings.Fields(q), " ")
	q = nilaEmailRe.ReplaceAllString(q, "[redacted]")
	q = nilaPhoneRe.ReplaceAllString(q, "[redacted]")
	q = nilaDigitsRe.ReplaceAllString(q, "[redacted]")
	if r := []rune(q); len(r) > 500 {
		q = string(r[:500])
	}
	return q
}

func searchNILA(r *http.Request, q string) ([]NILAKBEntry, error) {
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, question, answer, category, language,
		       GREATEST(similarity(search_text, $1),
		                ts_rank(search, websearch_to_tsquery('simple', $1)))::float8 AS score
		  FROM engagement.nila_kb
		 WHERE search @@ websearch_to_tsquery('simple', $1)
		    OR similarity(search_text, $1) >= 0.20
		 ORDER BY score DESC, id ASC
		 LIMIT 4`, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []NILAKBEntry{}
	for rows.Next() {
		var e NILAKBEntry
		if err := rows.Scan(&e.ID, &e.Question, &e.Answer, &e.Category, &e.Language, &e.Score); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func nilaIsEmergency(q string) bool {
	lower := strings.ToLower(q)
	for _, kw := range nilaSafetyKeywords {
		if strings.Contains(lower, kw) {
			return true
		}
	}
	return false
}

// NILAAsk handles POST /student/nila/ask.
func (h *Handler) NILAAsk(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	var in struct {
		Question string `json:"question"`
		Language string `json:"language"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	rawLang := strings.TrimSpace(in.Language)
	if rawLang == "" {
		rawLang = strings.TrimSpace(r.URL.Query().Get("language"))
	}
	q := strings.Join(strings.Fields(in.Question), " ")
	lang, ok := nilaResolveLanguage(rawLang, q)
	if !ok {
		phttp.Error(w, http.StatusBadRequest, "language must be auto, en, ta or tanglish")
		return
	}
	if len([]rune(q)) < 3 || len([]rune(q)) > 500 {
		phttp.Error(w, http.StatusBadRequest, "question must be 3 to 500 characters")
		return
	}
	// Safety-first: deterministic check BEFORE any DB search so emergency
	// guidance is returned even if the search fails or has zero matches.
	if nilaIsEmergency(q) {
		phttp.JSON(w, http.StatusOK, NILAResponse{
			Matched: false, Emergency: true, Answer: nilaEmergencyAnswer(lang),
			Related: []NILAKBEntry{}, Question: q, Language: lang,
			KBMatch: nil, Queued: false,
		})
		return
	}
	hits, err := searchNILA(r, q)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	resp := NILAResponse{Question: q, Related: []NILAKBEntry{}, Language: lang}
	if len(hits) > 0 && hits[0].Score >= nilaMatchThreshold {
		best := hits[0]
		resp.Matched = true
		resp.Answer = best.Answer
		resp.KBMatch = &best
		if len(hits) > 1 {
			resp.Related = hits[1:]
		}
		phttp.JSON(w, http.StatusOK, resp)
		return
	}
	scrubbed := ScrubNILAQuestion(q)
	_, err = pmw.GetTx(r.Context()).Exec(r.Context(), `
		INSERT INTO engagement.nila_unanswered_queries (student_user_id, question, scrubbed_question)
		VALUES (NULLIF($1, '')::uuid, $2, $3)
		ON CONFLICT (lower(scrubbed_question)) WHERE status = 'pending' DO NOTHING`,
		pmw.GetUserID(r.Context()), q, scrubbed)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	resp.Queued = true
	resp.Answer = "I don't have a verified answer for that yet. Your question has been sent to the support team for review."
	if len(hits) > 0 {
		resp.Related = hits
	}
	phttp.JSON(w, http.StatusOK, resp)
}

// MyNILAUnanswered handles GET /student/nila/unanswered.
func (h *Handler) MyNILAUnanswered(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT q.id, q.scrubbed_question, q.status,
		       to_char(q.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'),
		       hr.id
		  FROM engagement.nila_unanswered_queries q
		  LEFT JOIN engagement.nila_human_requests hr
		         ON hr.unanswered_id = q.id AND hr.status = 'pending'
		 WHERE q.student_user_id = $1
		 ORDER BY q.created_at DESC
		 LIMIT 50`, pmw.GetUserID(r.Context()))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	type item struct {
		ID              int64  `json:"id"`
		Question        string `json:"question"`
		Status          string `json:"status"`
		CreatedAt       string `json:"created_at"`
		HumanRequestID  *int64 `json:"human_request_id,omitempty"`
		HumanReference  string `json:"human_reference,omitempty"`
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Question, &it.Status, &it.CreatedAt, &it.HumanRequestID); err != nil {
			writeWorkflowError(w, err)
			return
		}
		if it.HumanRequestID != nil {
			it.HumanReference = fmt.Sprintf("NILA-HR-%d", *it.HumanRequestID)
		}
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// StaffNILAQueue handles GET /support/nila/unanswered.
func (h *Handler) StaffNILAQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, scrubbed_question, status,
		       to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI')
		  FROM engagement.nila_unanswered_queries
		 WHERE status = 'pending'
		 ORDER BY created_at ASC
		 LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	type item struct {
		ID        int64  `json:"id"`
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
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// NILAApprove handles POST /support/nila/unanswered/{id}/approve.
func (h *Handler) NILAApprove(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	var in struct {
		Question string `json:"question"`
		Answer   string `json:"answer"`
		Category string `json:"category"`
		Language string `json:"language"`
		Aliases  string `json:"aliases"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	answer := strings.TrimSpace(in.Answer)
	if len([]rune(answer)) < 5 || len([]rune(answer)) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "answer must be 5 to 4000 characters")
		return
	}
	tx := pmw.GetTx(r.Context())
	var queued string
	err := tx.QueryRow(r.Context(), `
		SELECT scrubbed_question FROM engagement.nila_unanswered_queries
		 WHERE id = $1 AND status = 'pending' FOR UPDATE`, id).Scan(&queued)
	if errors.Is(err, pgx.ErrNoRows) {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "question is not pending")
		return
	}
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	q := strings.TrimSpace(in.Question)
	if q == "" {
		q = queued
	}
	if len([]rune(q)) < 3 || len([]rune(q)) > 500 {
		phttp.Error(w, http.StatusBadRequest, "question must be 3 to 500 characters")
		return
	}
	lang := strings.TrimSpace(in.Language)
	if lang == "" {
		lang = "en"
	}
	var kbID int64
	err = tx.QueryRow(r.Context(), `
		INSERT INTO engagement.nila_kb (question, answer, category, language, aliases)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (lower(question)) DO UPDATE
		   SET answer = EXCLUDED.answer, category = EXCLUDED.category,
		       language = EXCLUDED.language, aliases = EXCLUDED.aliases,
		       updated_at = now()
		RETURNING id`,
		q, answer, strings.TrimSpace(in.Category), lang, strings.TrimSpace(in.Aliases)).Scan(&kbID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	_, err = tx.Exec(r.Context(), `
		UPDATE engagement.nila_unanswered_queries
		   SET status = 'approved', approved_kb_id = $2,
		       reviewed_by = (SELECT email::text FROM platform.users WHERE id = $3),
		       reviewed_at = now()
		 WHERE id = $1 AND status = 'pending'`, id, kbID, pmw.GetUserID(r.Context()))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "approved", "kb_id": kbID})
}

// NILAReject handles POST /support/nila/unanswered/{id}/reject.
func (h *Handler) NILAReject(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support", "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	tag, err := pmw.GetTx(r.Context()).Exec(r.Context(), `
		UPDATE engagement.nila_unanswered_queries
		   SET status = 'rejected',
		       reviewed_by = (SELECT email::text FROM platform.users WHERE id = $2),
		       reviewed_at = now()
		 WHERE id = $1 AND status = 'pending'`, id, pmw.GetUserID(r.Context()))
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if tag.RowsAffected() != 1 {
		phttp.Fail(w, http.StatusConflict, phttp.CodeConflict, "question is not pending")
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "rejected"})
}

// AdminNILAKB handles GET /admin/nila/kb (?q=).
func (h *Handler) AdminNILAKB(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id, question, answer, category, language
		  FROM engagement.nila_kb
		 WHERE $1 = '' OR search @@ websearch_to_tsquery('simple', $1)
		    OR question ILIKE '%' || $1 || '%'
		 ORDER BY id
		 LIMIT 500`, q)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	items := []NILAKBEntry{}
	for rows.Next() {
		var e NILAKBEntry
		if err := rows.Scan(&e.ID, &e.Question, &e.Answer, &e.Category, &e.Language); err != nil {
			writeWorkflowError(w, err)
			return
		}
		items = append(items, e)
	}
	if err := rows.Err(); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// AdminNILAUpsert handles POST /admin/nila/kb (create or replace by question).
func (h *Handler) AdminNILAUpsert(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	var in struct {
		Question string `json:"question"`
		Answer   string `json:"answer"`
		Category string `json:"category"`
		Language string `json:"language"`
		Aliases  string `json:"aliases"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	q := strings.TrimSpace(in.Question)
	a := strings.TrimSpace(in.Answer)
	if len([]rune(q)) < 3 || len([]rune(q)) > 500 {
		phttp.Error(w, http.StatusBadRequest, "question must be 3 to 500 characters")
		return
	}
	if len([]rune(a)) < 5 || len([]rune(a)) > 4000 {
		phttp.Error(w, http.StatusBadRequest, "answer must be 5 to 4000 characters")
		return
	}
	lang := strings.TrimSpace(in.Language)
	if lang == "" {
		lang = "en"
	}
	var id int64
	err := pmw.GetTx(r.Context()).QueryRow(r.Context(), `
		INSERT INTO engagement.nila_kb (question, answer, category, language, aliases)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (lower(question)) DO UPDATE
		   SET answer = EXCLUDED.answer, category = EXCLUDED.category,
		       language = EXCLUDED.language, aliases = EXCLUDED.aliases,
		       updated_at = now()
		RETURNING id`,
		q, a, strings.TrimSpace(in.Category), lang, strings.TrimSpace(in.Aliases)).Scan(&id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id})
}

func randomKey(prefix, ext string) (string, error) {
	var raw [12]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", err
	}
	return fmt.Sprintf("%s%s.%s", prefix, hex.EncodeToString(raw[:]), ext), nil
}
