// Multi-stage guide-college mapping workflow and unlisted-college requests
// (migration 152). Legacy declared/college_authorised mappings in mappings.go
// keep working unchanged; these endpoints implement the richer request flow:
// guide submits -> support recommends -> admin decides, with a needs_info reply.
package guide

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/v4ops"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

const (
	maxPendingMappings  = 3
	maxMappingProofSize = 5 << 20
)

// proofStore is the R2 object store interface (implemented by the r2 client).
type proofStore interface {
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
}

// SetProofStore wires the object store used by mapping proof uploads.
func (h *Handler) SetProofStore(s proofStore) { h.proofs = s }

type mappingRequestInput struct {
	CollegeID        string   `json:"college_id"`
	ConnectionType   string   `json:"connection_type"`
	Languages        []string `json:"languages"`
	CapacityBucket   string   `json:"capacity_bucket"`
	ReplyTimeBucket  string   `json:"reply_time_bucket"`
	ContextNote      string   `json:"context_note"`
	CourseIDs        []string `json:"course_ids"`
	PledgeAccepted   bool     `json:"pledge_accepted"`
}

type reviewInput struct {
	Recommendation string `json:"recommendation"` // recommend_approve | needs_info | recommend_reject
	Note           string `json:"note"`
}

type decisionInput struct {
	Decision     string `json:"decision"` // approve | reject
	Reason       string `json:"reason"`
	CooldownDays int    `json:"cooldown_days"`
}

type unlistedInput struct {
	CollegeName  string `json:"college_name"`
	CityDistrict string `json:"city_district"`
	CourseStream string `json:"course_stream"`
	WebsiteURL   string `json:"website_url"`
}

func validConnectionType(v string) bool {
	switch v {
	case "alumni_student", "local_counselor", "guided_past_admits", "stream_specialist":
		return true
	}
	return false
}

func validBucket(v string, allowed ...string) bool {
	for _, a := range allowed {
		if v == a {
			return true
		}
	}
	return false
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	dec := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return false
	}
	return true
}

func auditTx(ctx context.Context, tx pgx.Tx, email, role, action, resource string, meta any) error {
	b, _ := json.Marshal(meta)
	_, err := tx.Exec(ctx, `
		INSERT INTO system.audit_log (user_email, role, action, resource, result, metadata)
		VALUES ($1, $2::user_role, $3, $4, 'success', $5::jsonb)`,
		nullableText(email), role, action, resource, string(b))
	return err
}

func nullableText(s string) *string {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return &s
}

func uuidOrEmpty(s string) string {
	if _, err := uuid.Parse(s); err != nil {
		return ""
	}
	return s
}

// CreateMappingRequest handles POST /guide/college-mappings/requests.
func (h *Handler) CreateMappingRequest(w http.ResponseWriter, r *http.Request) {
	tx, guideID, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in mappingRequestInput
	if !decodeJSON(w, r, &in) {
		return
	}
	if uuidOrEmpty(in.CollegeID) == "" {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "college_id is required"))
		return
	}
	if !in.PledgeAccepted {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeDeclarationReq, "fair guidance pledge must be accepted"))
		return
	}
	noteLen := len([]rune(strings.TrimSpace(in.ContextNote)))
	if noteLen < 20 || noteLen > 200 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeNoteRequired, "context_note must be 20-200 characters"))
		return
	}
	if !validConnectionType(in.ConnectionType) ||
		!validBucket(in.CapacityBucket, "one_to_five", "six_to_fifteen", "fifteen_plus") ||
		!validBucket(in.ReplyTimeBucket, "within_24h", "one_to_three_days", "within_a_week") {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "invalid connection_type, capacity_bucket or reply_time_bucket"))
		return
	}
	if len(in.CourseIDs) == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeCourseMismatch, "at least one course is required"))
		return
	}
	for _, cid := range in.CourseIDs {
		if uuidOrEmpty(cid) == "" {
			phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeCourseMismatch, "invalid course id"))
			return
		}
	}
	ctx := r.Context()

	// Serialize concurrent submissions by the same guide, then enforce the
	// max-3-active limit and the duplicate/cooldown guards inside this tx.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtext('guide-mapping:' || $1))`, guideID); err != nil {
		phttp.WriteError(w, err)
		return
	}
	var active int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM crm.guide_college_mappings
		WHERE guide_id = $1 AND status IN ('pending_support','needs_info','recommended_approve','recommended_reject')`,
		guideID).Scan(&active); err != nil {
		phttp.WriteError(w, err)
		return
	}
	if active >= maxPendingMappings {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeMappingLimit, "you already have 3 active mapping requests"))
		return
	}
	var dup int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM crm.guide_college_mappings
		WHERE guide_id = $1 AND college_id = $2
		  AND status IN ('pending_support','needs_info','recommended_approve','recommended_reject')`,
		guideID, in.CollegeID).Scan(&dup); err != nil {
		phttp.WriteError(w, err)
		return
	}
	if dup > 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeDuplicateActive, "an active request for this college already exists"))
		return
	}
	var cooldown bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM crm.guide_college_mappings
			WHERE guide_id = $1 AND college_id = $2 AND cooldown_until > now()
		)`, guideID, in.CollegeID).Scan(&cooldown); err != nil {
		phttp.WriteError(w, err)
		return
	}
	if cooldown {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeCooldownActive, "a cooldown is active for this college"))
		return
	}
	var matched int
	if err := tx.QueryRow(ctx, `
		SELECT count(*) FROM catalog.courses
		WHERE id = ANY($1::uuid[]) AND college_id = $2`,
		in.CourseIDs, in.CollegeID).Scan(&matched); err != nil {
		phttp.WriteError(w, err)
		return
	}
	if matched != len(in.CourseIDs) {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeCourseMismatch, "every course must belong to the selected college"))
		return
	}

	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_college_mappings
			(guide_id, college_id, department, kind, status, connection_type, languages,
			 capacity_bucket, reply_time_bucket, context_note, fair_guidance_pledge_at)
		VALUES ($1, $2, '', 'declared', 'pending_support', $3, $4, $5, $6, $7, now())
		RETURNING id`,
		guideID, in.CollegeID, in.ConnectionType, in.Languages,
		in.CapacityBucket, in.ReplyTimeBucket, in.ContextNote).Scan(&id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	for _, cid := range in.CourseIDs {
		if _, err := tx.Exec(ctx, `
			INSERT INTO crm.guide_mapping_courses (mapping_id, course_id)
			VALUES ($1, $2) ON CONFLICT DO NOTHING`, id, cid); err != nil {
			phttp.WriteError(w, err)
			return
		}
	}
	if err := auditTx(ctx, tx, email, "guide", "guide_mapping.request", "guide_college_mapping:"+id,
		map[string]any{"college_id": in.CollegeID, "connection_type": in.ConnectionType}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": "pending_support"})
}

// UploadMappingProof handles POST /guide/college-mappings/{id}/proof.
func (h *Handler) UploadMappingProof(w http.ResponseWriter, r *http.Request) {
	tx, guideID, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	if uuidOrEmpty(id) == "" {
		phttp.Error(w, http.StatusBadRequest, "invalid mapping id")
		return
	}
	var owner string
	if err := tx.QueryRow(ctx(r), `SELECT guide_id::text FROM crm.guide_college_mappings WHERE id = $1`, id).Scan(&owner); err != nil {
		phttp.WriteError(w, phttp.Coded(http.StatusNotFound, phttp.CodeNotFound, "mapping not found"))
		return
	}
	if owner != guideID {
		phttp.Error(w, http.StatusForbidden, "forbidden")
		return
	}
	if h.proofs == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "proof storage is not configured")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxMappingProofSize+64<<10)
	if err := r.ParseMultipartForm(maxMappingProofSize + 64<<10); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 5MB)")
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "missing file field")
		return
	}
	defer file.Close()
	b, err := io.ReadAll(io.LimitReader(file, maxMappingProofSize+1))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "could not read file")
		return
	}
	mime, ext, err := v4ops.ValidateProofBytes(b)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	key := "guide-mappings/" + id + "/" + uuid.NewString() + "." + ext
	if err := h.proofs.Put(r.Context(), key, strings.NewReader(string(b)), mime); err != nil {
		phttp.Error(w, http.StatusBadGateway, "could not store proof")
		return
	}
	if _, err := tx.Exec(r.Context(), `
		UPDATE crm.guide_college_mappings
		SET proof_ref = $2, proof_mime = $3, proof_size = $4
		WHERE id = $1`, id, key, mime, len(b)); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = header
	_ = email
	phttp.JSON(w, http.StatusOK, map[string]any{"proof_ref": key, "mime": mime, "size": len(b)})
}

// ReplyMapping handles POST /guide/college-mappings/{id}/reply.
func (h *Handler) ReplyMapping(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	_, guideID, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	var in struct {
		Note string `json:"note"`
	}
	if !decodeJSON(w, r, &in) {
		return
	}
	if n := len([]rune(strings.TrimSpace(in.Note))); n < 20 || n > 200 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeNoteRequired, "note must be 20-200 characters"))
		return
	}
	tag, err := tx.Exec(r.Context(), `
		UPDATE crm.guide_college_mappings
		SET status = 'pending_support', context_note = $3
		WHERE id = $1 AND guide_id = $2 AND status = 'needs_info'`, id, guideID, in.Note)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeInvalidTrans, "only needs_info requests can be replied to"))
		return
	}
	if err := auditTx(r.Context(), tx, email, "guide", "guide_mapping.reply", "guide_college_mapping:"+id, map[string]any{"note": in.Note}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": "pending_support"})
}

// SupportReviewMapping handles POST /support/guide-mappings/{id}/review.
func (h *Handler) SupportReviewMapping(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	_, _, email, _, ok := identity(w, r, "support")
	if !ok {
		if _, _, email, _, ok = identity(w, r, "admin"); !ok {
			return
		}
	}
	id := chi.URLParam(r, "id")
	var in reviewInput
	if !decodeJSON(w, r, &in) {
		return
	}
	next := map[string]string{
		"recommend_approve": "recommended_approve",
		"needs_info":        "needs_info",
		"recommend_reject":  "recommended_reject",
	}[in.Recommendation]
	if next == "" {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "recommendation must be recommend_approve, needs_info or recommend_reject"))
		return
	}
	if in.Recommendation != "recommend_approve" && len([]rune(strings.TrimSpace(in.Note))) < 10 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeNoteRequired, "a note is required"))
		return
	}
	tag, err := tx.Exec(r.Context(), `
		UPDATE crm.guide_college_mappings
		SET status = $2, support_note = $3, support_recommendation = $4
		WHERE id = $1 AND status IN ('pending_support','needs_info')`, id, next, in.Note, in.Recommendation)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeInvalidTrans, "mapping is not awaiting support review"))
		return
	}
	if err := auditTx(r.Context(), tx, email, "support", "guide_mapping.review", "guide_college_mapping:"+id, map[string]any{"recommendation": in.Recommendation}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": next})
}

// AdminDecideMapping handles POST /admin/guide-mappings/{id}/decide.
func (h *Handler) AdminDecideMapping(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	_, _, email, _, ok := identity(w, r, "admin")
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	var in decisionInput
	if !decodeJSON(w, r, &in) {
		return
	}
	var status string
	var cooldownUntil *time.Time
	switch in.Decision {
	case "approve":
		status = "approved"
	case "reject":
		status = "rejected"
		if in.CooldownDays > 0 {
			t := time.Now().UTC().Add(time.Duration(in.CooldownDays) * 24 * time.Hour)
			cooldownUntil = &t
		}
	default:
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "decision must be approve or reject"))
		return
	}
	tag, err := tx.Exec(r.Context(), `
		UPDATE crm.guide_college_mappings
		SET status = $2, admin_reason = $3, cooldown_until = COALESCE($4, cooldown_until),
		    decided_by = $5, decided_at = now()
		WHERE id = $1 AND status IN ('pending_support','recommended_approve','recommended_reject')`,
		id, status, in.Reason, cooldownUntil, email)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeInvalidTrans, "mapping is not awaiting admin decision"))
		return
	}
	if err := auditTx(r.Context(), tx, email, "admin", "guide_mapping.decide", "guide_college_mapping:"+id, map[string]any{"decision": in.Decision, "cooldown_days": in.CooldownDays}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": status})
}

// CreateUnlistedRequest handles POST /guide/unlisted-college-requests.
func (h *Handler) CreateUnlistedRequest(w http.ResponseWriter, r *http.Request) {
	tx, guideID, email, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in unlistedInput
	if !decodeJSON(w, r, &in) {
		return
	}
	in.CollegeName = strings.TrimSpace(in.CollegeName)
	in.CityDistrict = strings.TrimSpace(in.CityDistrict)
	if len([]rune(in.CollegeName)) < 2 || len([]rune(in.CollegeName)) > 160 ||
		len([]rune(in.CityDistrict)) < 2 || len([]rune(in.CityDistrict)) > 120 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeUnlistedReq, "college_name and city_district are required"))
		return
	}
	var id string
	err := tx.QueryRow(r.Context(), `
		INSERT INTO crm.unlisted_college_requests
			(guide_id, college_name, city_district, course_stream, website_url)
		VALUES ($1, $2, $3, $4, $5) RETURNING id`,
		guideID, in.CollegeName, in.CityDistrict, in.CourseStream, in.WebsiteURL).Scan(&id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if err := auditTx(r.Context(), tx, email, "guide", "unlisted_college.request", "unlisted_college_request:"+id, map[string]any{"college_name": in.CollegeName}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]any{"id": id, "status": "pending_support"})
}

// ListUnlistedRequests handles GET /guide/unlisted-college-requests.
func (h *Handler) ListUnlistedRequests(w http.ResponseWriter, r *http.Request) {
	tx, guideID, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT id, college_name, city_district, course_stream, website_url, status,
		       support_note, admin_reason, created_at
		FROM crm.unlisted_college_requests
		WHERE guide_id = $1 ORDER BY created_at DESC`, guideID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	defer rows.Close()
	items := []map[string]any{}
	for rows.Next() {
		var id, name, district, stream, url, status, supportNote, reason string
		var created time.Time
		if err := rows.Scan(&id, &name, &district, &stream, &url, &status, &supportNote, &reason, &created); err != nil {
			phttp.WriteError(w, err)
			return
		}
		items = append(items, map[string]any{
			"id": id, "college_name": name, "city_district": district, "course_stream": stream,
			"website_url": url, "status": status, "support_note": supportNote,
			"admin_reason": reason, "created_at": created,
		})
	}
	if err := rows.Err(); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"requests": items})
}

// SupportReviewUnlisted handles POST /support/unlisted-college-requests/{id}/review.
func (h *Handler) SupportReviewUnlisted(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	_, _, email, actorRole, ok := identity(w, r, "support")
	if !ok {
		if _, _, email, actorRole, ok = identity(w, r, "admin"); !ok {
			return
		}
	}
	id := chi.URLParam(r, "id")
	var in reviewInput
	if !decodeJSON(w, r, &in) {
		return
	}
	next := map[string]string{
		"recommend_approve": "recommended_approve",
		"needs_info":        "needs_info",
		"recommend_reject":  "recommended_reject",
	}[in.Recommendation]
	if next == "" {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "recommendation must be recommend_approve, needs_info or recommend_reject"))
		return
	}
	if in.Recommendation != "recommend_approve" && len([]rune(strings.TrimSpace(in.Note))) < 10 {
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeNoteRequired, "a note is required"))
		return
	}
	tag, err := tx.Exec(r.Context(), `
		UPDATE crm.unlisted_college_requests
		SET status = $2, support_note = $3, support_recommendation = $4
		WHERE id = $1 AND status IN ('pending_support','needs_info')`, id, next, in.Note, in.Recommendation)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeInvalidTrans, "request is not awaiting support review"))
		return
	}
	if err := auditTx(r.Context(), tx, email, actorRole, "unlisted_college.review", "unlisted_college_request:"+id, map[string]any{"recommendation": in.Recommendation}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": next})
}

// AdminDecideUnlisted handles POST /admin/unlisted-college-requests/{id}/decide.
func (h *Handler) AdminDecideUnlisted(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	_, adminID, email, _, ok := identity(w, r, "admin")
	if !ok {
		return
	}
	id := chi.URLParam(r, "id")
	var in decisionInput
	if !decodeJSON(w, r, &in) {
		return
	}
	var next string
	switch in.Decision {
	case "approve":
		next = "approved"
	case "reject":
		if len([]rune(strings.TrimSpace(in.Reason))) < 3 {
			phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeNoteRequired, "a reason is required"))
			return
		}
		next = "rejected"
	default:
		phttp.WriteError(w, phttp.Coded(http.StatusBadRequest, phttp.CodeMappingInvalid, "decision must be approve or reject"))
		return
	}
	tag, err := tx.Exec(r.Context(), `
		UPDATE crm.unlisted_college_requests
		SET status = $2, admin_reason = $3, decided_by = $4, decided_at = now()
		WHERE id = $1 AND status IN ('recommended_approve','recommended_reject','pending_support')`,
		id, next, strings.TrimSpace(in.Reason), adminID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if tag.RowsAffected() == 0 {
		phttp.WriteError(w, phttp.Coded(http.StatusConflict, phttp.CodeInvalidTrans, "request is not awaiting admin decision"))
		return
	}
	if err := auditTx(r.Context(), tx, email, "admin", "unlisted_college.decide", "unlisted_college_request:"+id, map[string]any{"decision": in.Decision}); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"id": id, "status": next})
}

func ctx(r *http.Request) context.Context { return r.Context() }
