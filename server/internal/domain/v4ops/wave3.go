// wave3.go — Wave 3 partner verification, publication moderation, college
// compliance submissions + consented lead acquisition and guide lead ops
// layered on migration 146.
//
//	GET  /support/partner-kyc                     list KYC cases
//	GET  /support/partner-kyc/{id}                case with evidence
//	POST /support/partner-kyc/{id}/evidence       upload evidence (multipart)
//	POST /support/partner-kyc/{id}/recommend      recommend approve/reject/correction
//	GET  /admin/partner-kyc                       list KYC cases
//	GET  /admin/partner-kyc/{id}                  case with evidence
//	POST /admin/partner-kyc/{id}/decide           final decision (admin only)
//	GET  /admin/partner-publications              list publication versions
//	POST /admin/partner-publications/{id}/decide  approve/reject content version
//	POST /partner-kyc/evidence                    public partner evidence upload
//	POST /partner-publications                    public content version submission
//	GET  /college/lead-requests                   own-institution consented requests
//	POST /college/lead-requests/{id}/acquire      acquire request (charge once)
//	POST /college/compliance-submissions          upload institutional evidence
//	GET  /college/compliance-submissions          own submission history
//	POST /student/college-lead-requests           consent-backed college enquiry
//	GET  /guide/lead-ops                          acquired leads with replies
//	POST /guide/lead-ops/{id}/reply               reply + record contact
//	POST /guide/lead-ops/{id}/conversion          record conversion
package v4ops

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

const wave3MaxUpload = 10 << 20

var wave3AllowedTypes = map[string]string{
	".pdf":  "application/pdf",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
}

var wave3DocumentTypes = map[string]bool{
	"identity": true, "registration": true, "authorisation": true,
	"agreement": true, "selfie": true, "location": true, "other": true,
}

type wave3Upload struct {
	Key         string
	Name        string
	ContentType string
	Size        int64
	Quarantine  bool
	Reason      string
}

// RegisterWave3 mounts the Wave 3 routes. Must be called after SetObjectStore.
func (h *Handler) RegisterWave3(r chi.Router) {
	r.Route("/support/partner-kyc", func(r chi.Router) {
		r.Get("/", h.Wave3ListPartnerKYC)
		r.Get("/{id}", h.Wave3GetPartnerKYC)
		r.Post("/{id}/evidence", h.Wave3UploadPartnerEvidence)
		r.Post("/{id}/recommend", h.Wave3RecommendPartnerKYC)
	})
	r.Route("/admin/partner-kyc", func(r chi.Router) {
		r.Get("/", h.Wave3ListPartnerKYC)
		r.Get("/{id}", h.Wave3GetPartnerKYC)
		r.Post("/{id}/decide", h.Wave3DecidePartnerKYC)
	})
	r.Route("/admin/partner-publications", func(r chi.Router) {
		r.Get("/", h.Wave3ListPublications)
		r.Post("/{id}/decide", h.Wave3DecidePublication)
	})
	r.Post("/partner-kyc/evidence", h.Wave3PublicPartnerEvidence)
	r.Post("/partner-publications", h.Wave3PublicSubmitPublication)
	r.Get("/college/lead-requests", h.Wave3ListCollegeLeadRequests)
	r.Post("/college/lead-requests/{id}/acquire", h.Wave3AcquireCollegeLead)
	r.Get("/college/compliance-submissions", h.Wave3ListComplianceSubmissions)
	r.Post("/college/compliance-submissions", h.Wave3SubmitCompliance)
	r.Post("/student/college-lead-requests", h.Wave3StudentCreateLeadRequest)
	r.Get("/guide/lead-ops", h.Wave3ListGuideLeads)
	r.Post("/guide/lead-ops/{id}/reply", h.Wave3GuideReplyLead)
	r.Post("/guide/lead-ops/{id}/conversion", h.Wave3GuideConvertLead)
}

func wave3ReasonStatus(reason string) (int, string) {
	switch reason {
	case "forbidden":
		return http.StatusForbidden, "not permitted for this account"
	case "not_found":
		return http.StatusNotFound, "not found"
	case "invalid":
		return http.StatusBadRequest, "invalid request"
	case "closed":
		return http.StatusConflict, "already closed"
	case "not_ready":
		return http.StatusConflict, "support review must recommend before a final decision"
	case "already_acquired":
		return http.StatusConflict, "lead already acquired"
	case "not_open":
		return http.StatusConflict, "lead request is not open"
	case "consent_revoked":
		return http.StatusForbidden, "student consent has been revoked"
	case "already_converted":
		return http.StatusConflict, "lead already converted"
	case "verification_required":
		return http.StatusBadRequest, "a verified application or admission reference is required"
	case "suspended":
		return http.StatusConflict, "partner is suspended"
	case "not_verified":
		return http.StatusConflict, "partner verification must be approved first"
	case "duplicate":
		return http.StatusConflict, "this content version is already pending review"
	default:
		return http.StatusBadRequest, "request refused"
	}
}

// wave3Call runs a server-owned JSONB transition function and writes the
// response, mapping ok/reason to HTTP semantics.
func (h *Handler) wave3Call(w http.ResponseWriter, r *http.Request, created bool, query string, args ...interface{}) bool {
	var raw []byte
	if err := pmw.GetTx(r.Context()).QueryRow(r.Context(), query, args...).Scan(&raw); err != nil {
		phttp.WriteError(w, err)
		return false
	}
	var res map[string]interface{}
	if err := json.Unmarshal(raw, &res); err != nil {
		phttp.Error(w, http.StatusInternalServerError, "invalid workflow response")
		return false
	}
	if ok, _ := res["ok"].(bool); !ok {
		reason, _ := res["reason"].(string)
		status, msg := wave3ReasonStatus(reason)
		phttp.Error(w, status, msg)
		return false
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	phttp.JSON(w, status, res)
	return true
}

func wave3ReadUpload(w http.ResponseWriter, r *http.Request, store objectStore, folder string) (wave3Upload, bool) {
	var u wave3Upload
	if ct := r.Header.Get("Content-Type"); !strings.HasPrefix(ct, "multipart/form-data") {
		phttp.Error(w, http.StatusBadRequest, "multipart form required")
		return u, false
	}
	r.Body = http.MaxBytesReader(w, r.Body, wave3MaxUpload+1<<20)
	if err := r.ParseMultipartForm(wave3MaxUpload + 1<<20); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
		return u, false
	}
	file, hdr, err := r.FormFile("file")
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "file is required")
		return u, false
	}
	defer file.Close()
	u.Name = hdr.Filename
	if len(u.Name) > 255 {
		u.Name = u.Name[:255]
	}
	ext := strings.ToLower(u.Name)
	if i := strings.LastIndex(ext, "."); i >= 0 {
		ext = ext[i:]
	} else {
		ext = ""
	}
	data, err := io.ReadAll(io.LimitReader(file, wave3MaxUpload+1))
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, "could not read file")
		return u, false
	}
	u.Size = int64(len(data))
	sniffed := http.DetectContentType(data)
	if u.Size == 0 {
		u.Quarantine = true
		u.Reason = "empty file"
	} else if u.Size > wave3MaxUpload {
		u.Quarantine = true
		u.Reason = "file exceeds 10MB limit"
	} else if want, ok := wave3AllowedTypes[ext]; !ok {
		u.Quarantine = true
		u.Reason = "unsupported file type"
	} else if sniffed != want {
		u.Quarantine = true
		u.Reason = "file content does not match its extension"
	}
	if u.Quarantine {
		u.ContentType = sniffed
	} else {
		u.ContentType = wave3AllowedTypes[ext]
	}
	var rnd [16]byte
	_, _ = rand.Read(rnd[:])
	prefix := "partner-evidence"
	if u.Quarantine {
		prefix = "quarantine"
	}
	keyExt := ext
	if keyExt == "" || !strings.HasPrefix(keyExt, ".") || len(keyExt) > 8 {
		keyExt = ".bin"
	}
	u.Key = fmt.Sprintf("%s/%s/%s%s", folder, prefix, hex.EncodeToString(rnd[:]), keyExt)
	if store == nil {
		phttp.Error(w, http.StatusInternalServerError, "object storage is not configured")
		return u, false
	}
	if err := store.Put(r.Context(), u.Key, strings.NewReader(string(data)), u.ContentType); err != nil {
		phttp.Error(w, http.StatusInternalServerError, "could not store file")
		return u, false
	}
	return u, true
}

// ---- Partner KYC ----

func (h *Handler) Wave3ListPartnerKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	tx := pmw.GetTx(r.Context())
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	rows, err := tx.Query(r.Context(), `
		SELECT k.id::text, k.partner_kind, k.partner_email::text, k.status,
		       COALESCE(k.application_id::text, ''), COALESCE(k.correction_note, ''),
		       COALESCE(k.support_recommendation, ''), COALESCE(k.support_note, ''), COALESCE(k.decision_note, ''),
		       to_char(k.created_at, 'YYYY-MM-DD HH24:MI'),
		       to_char(k.updated_at, 'YYYY-MM-DD HH24:MI'),
		       (SELECT count(*) FROM system.partner_kyc_evidence e
		         WHERE e.case_id = k.id AND e.is_current AND NOT e.quarantine)
		  FROM system.partner_kyc_cases k
		 WHERE ($1 = '' OR k.status = $1)
		 ORDER BY k.updated_at DESC
		 LIMIT 200`, status)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, kind, email, st, appID, corr, rec, snote, dnote, created, updated string
		var evidence int
		if err := rows.Scan(&id, &kind, &email, &st, &appID, &corr, &rec, &snote, &dnote, &created, &updated, &evidence); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]interface{}{
			"id": id, "partner_kind": kind, "partner_email": email, "status": st,
			"application_id": appID, "correction_note": corr,
			"support_recommendation": rec, "support_note": snote, "decision_note": dnote,
			"created_at": created, "updated_at": updated, "evidence_count": evidence,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"cases": out})
}

func (h *Handler) Wave3GetPartnerKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid case id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var kind, email, st, appID, corr, rec, snote, dnote, created, updated string
	err := tx.QueryRow(r.Context(), `
		SELECT partner_kind, partner_email::text, status, COALESCE(application_id::text, ''),
		       COALESCE(correction_note, ''), COALESCE(support_recommendation, ''),
		       COALESCE(support_note, ''), COALESCE(decision_note, ''),
		       to_char(created_at, 'YYYY-MM-DD HH24:MI'), to_char(updated_at, 'YYYY-MM-DD HH24:MI')
		  FROM system.partner_kyc_cases WHERE id = $1`, id).
		Scan(&kind, &email, &st, &appID, &corr, &rec, &snote, &dnote, &created, &updated)
	if err != nil {
		if err == pgx.ErrNoRows {
			phttp.Error(w, http.StatusNotFound, "case not found")
			return
		}
		writeWorkflowError(w, err)
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT id::text, document_type, file_name, content_type, file_size,
		       is_current, is_verified, quarantine, quarantine_reason,
		       to_char(created_at, 'YYYY-MM-DD HH24:MI')
		  FROM system.partner_kyc_evidence WHERE case_id = $1
		 ORDER BY created_at DESC LIMIT 100`, id)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	evidence := []map[string]interface{}{}
	for rows.Next() {
		var eid, dtype, fname, ctype, reason, at string
		var size int64
		var isCurrent, isVerified, quarantined bool
		if err := rows.Scan(&eid, &dtype, &fname, &ctype, &size, &isCurrent, &isVerified, &quarantined, &reason, &at); err != nil {
			writeWorkflowError(w, err)
			return
		}
		evidence = append(evidence, map[string]interface{}{
			"id": eid, "document_type": dtype, "file_name": fname, "content_type": ctype,
			"file_size": size, "is_current": isCurrent, "is_verified": isVerified,
			"quarantine": quarantined, "quarantine_reason": reason, "created_at": at,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"case": map[string]interface{}{
			"id": id, "partner_kind": kind, "partner_email": email, "status": st,
			"application_id": appID, "correction_note": corr,
			"support_recommendation": rec, "support_note": snote, "decision_note": dnote,
			"created_at": created, "updated_at": updated,
		},
		"evidence": evidence,
	})
}

func (h *Handler) Wave3UploadPartnerEvidence(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid case id")
		return
	}
	tx := pmw.GetTx(r.Context())
	var exists bool
	if err := tx.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM system.partner_kyc_cases WHERE id = $1)`, id).Scan(&exists); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !exists {
		phttp.Error(w, http.StatusNotFound, "case not found")
		return
	}
	u, ok := wave3ReadUpload(w, r, h.store, "partner-kyc/"+id)
	if !ok {
		return
	}
	// ParseMultipartForm already consumed the body; form values stay available.
	dtype := strings.TrimSpace(r.FormValue("document_type"))
	if !wave3DocumentTypes[dtype] {
		phttp.Error(w, http.StatusBadRequest, "invalid document type")
		return
	}
	if !u.Quarantine {
		_, _ = tx.Exec(r.Context(), `
			UPDATE system.partner_kyc_evidence SET is_current = false, updated_at = now()
			 WHERE case_id = $1 AND document_type = $2 AND is_current AND NOT quarantine`, id, dtype)
	}
	var eid string
	err := tx.QueryRow(r.Context(), `
		INSERT INTO system.partner_kyc_evidence
		    (case_id, document_type, object_key, file_name, content_type, file_size,
		     is_current, is_verified, quarantine, quarantine_reason, uploaded_by)
		VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $9, $10::uuid)
		RETURNING id::text`,
		id, dtype, u.Key, u.Name, u.ContentType, u.Size, !u.Quarantine, u.Quarantine, u.Reason,
		pmw.GetUserID(r.Context())).Scan(&eid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"evidence_id": eid, "document_type": dtype, "quarantined": u.Quarantine,
		"quarantine_reason": u.Reason, "is_current": !u.Quarantine,
	})
}

func (h *Handler) Wave3RecommendPartnerKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid case id")
		return
	}
	var in struct {
		Recommendation string `json:"recommendation"`
		Note           string `json:"note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	h.wave3Call(w, r, false,
		`SELECT system.fn_partner_kyc_support_recommend($1, $2, $3, $4)`,
		id, in.Recommendation, in.Note, pmw.GetUserID(r.Context()))
}

func (h *Handler) Wave3DecidePartnerKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid case id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	h.wave3Call(w, r, false,
		`SELECT system.fn_partner_kyc_decide($1, $2, $3, $4)`,
		id, in.Decision, in.Note, pmw.GetUserID(r.Context()))
}

// ---- Partner publications ----

func (h *Handler) Wave3ListPublications(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id::text, partner_kind, partner_email::text, content_version,
		       content::text, status, is_public, review_note,
		       to_char(COALESCE(reviewed_at, created_at), 'YYYY-MM-DD HH24:MI')
		  FROM system.partner_publications
		 ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
		 LIMIT 200`)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, kind, email, version, content, status, note, at string
		var public bool
		if err := rows.Scan(&id, &kind, &email, &version, &content, &status, &public, &note, &at); err != nil {
			writeWorkflowError(w, err)
			return
		}
		var parsed interface{}
		_ = json.Unmarshal([]byte(content), &parsed)
		out = append(out, map[string]interface{}{
			"id": id, "partner_kind": kind, "partner_email": email,
			"content_version": version, "content": parsed, "status": status,
			"is_public": public, "review_note": note, "reviewed_at": at,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"publications": out})
}

func (h *Handler) Wave3DecidePublication(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid publication id")
		return
	}
	var in struct {
		Decision string `json:"decision"`
		Note     string `json:"note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	h.wave3Call(w, r, false,
		`SELECT system.fn_partner_publication_decide($1, $2, $3, $4)`,
		id, in.Decision, in.Note, pmw.GetUserID(r.Context()))
}

func (h *Handler) Wave3PublicPartnerEvidence(w http.ResponseWriter, r *http.Request) {
	u, ok := wave3ReadUpload(w, r, h.store, "partner-public")
	if !ok {
		return
	}
	kind := strings.TrimSpace(r.FormValue("kind"))
	email := strings.TrimSpace(strings.ToLower(r.FormValue("email")))
	dtype := strings.TrimSpace(r.FormValue("document_type"))
	h.wave3Call(w, r, true, `
		SELECT system.fn_partner_submit_evidence($1, $2::public.citext, $3, $4, $5, $6, $7, $8, $9)`,
		kind, email, dtype, u.Key, u.Name, u.ContentType, u.Size, u.Quarantine, u.Reason)
}

func (h *Handler) Wave3PublicSubmitPublication(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kind           string          `json:"kind"`
		Email          string          `json:"email"`
		ContentVersion string          `json:"content_version"`
		Content        json.RawMessage `json:"content"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if len(in.Content) == 0 {
		in.Content = json.RawMessage(`{}`)
	}
	h.wave3Call(w, r, true,
		`SELECT system.fn_partner_publication_submit($1, $2::public.citext, $3, $4::jsonb)`,
		strings.TrimSpace(in.Kind), strings.TrimSpace(strings.ToLower(in.Email)),
		in.ContentVersion, string(in.Content))
}

// ---- College compliance ----

func (h *Handler) Wave3SubmitCompliance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	u, ok := wave3ReadUpload(w, r, h.store, "college-compliance/"+collegeID)
	if !ok {
		return
	}
	itemCode := strings.TrimSpace(r.FormValue("item_code"))
	agreementVersion := strings.TrimSpace(r.FormValue("agreement_version"))
	agreementAccepted := strings.EqualFold(strings.TrimSpace(r.FormValue("agreement_accepted")), "true") || r.FormValue("agreement_accepted") == "1"
	if itemCode == "" || len(itemCode) > 64 {
		phttp.Error(w, http.StatusBadRequest, "item_code is required")
		return
	}
	if !agreementAccepted || agreementVersion == "" || len(agreementVersion) > 64 {
		phttp.Error(w, http.StatusBadRequest, "agreement acceptance and version are required")
		return
	}
	tx := pmw.GetTx(r.Context())
	var itemExists bool
	if err := tx.QueryRow(r.Context(), `SELECT EXISTS(SELECT 1 FROM catalog.college_compliance_items WHERE code = $1)`, itemCode).Scan(&itemExists); err != nil {
		writeWorkflowError(w, err)
		return
	}
	if !itemExists {
		phttp.Error(w, http.StatusBadRequest, "unknown compliance item")
		return
	}
	status := "submitted"
	if u.Quarantine {
		status = "quarantined"
	}
	var sid string
	err := tx.QueryRow(r.Context(), `
		INSERT INTO catalog.college_compliance_submissions
		    (college_id, item_code, object_key, file_name, content_type, file_size,
		     agreement_accepted, agreement_version, status, quarantine_reason, submitted_by)
		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::uuid)
		RETURNING id::text`,
		collegeID, itemCode, u.Key, u.Name, u.ContentType, u.Size,
		agreementAccepted, agreementVersion, status, u.Reason, pmw.GetUserID(r.Context())).Scan(&sid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	// Quarantined files never advance the college's compliance or publish gates.
	if !u.Quarantine {
		_, err = tx.Exec(r.Context(), `
			INSERT INTO catalog.college_compliance_status
			    (college_id, item_code, status, evidence_note, updated_by, updated_at,
			     evidence_object_key, evidence_file_name, evidence_content_type, evidence_file_size,
			     agreement_accepted, agreement_version, submitted_at)
			VALUES ($1::uuid, $2, 'submitted', $3, $4::public.citext, now(), $5, $6, $7, $8, true, $9, now())
			ON CONFLICT (college_id, item_code) DO UPDATE SET
			    status = 'submitted', evidence_note = EXCLUDED.evidence_note,
			    updated_by = EXCLUDED.updated_by, updated_at = now(),
			    evidence_object_key = EXCLUDED.evidence_object_key,
			    evidence_file_name = EXCLUDED.evidence_file_name,
			    evidence_content_type = EXCLUDED.evidence_content_type,
			    evidence_file_size = EXCLUDED.evidence_file_size,
			    agreement_accepted = true, agreement_version = EXCLUDED.agreement_version,
			    submitted_at = now()`,
			collegeID, itemCode, "Submitted: "+u.Name, pmw.GetEmail(r.Context()),
			u.Key, u.Name, u.ContentType, u.Size, agreementVersion)
		if err != nil {
			writeWorkflowError(w, err)
			return
		}
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"submission_id": sid, "item_code": itemCode, "quarantined": u.Quarantine,
		"quarantine_reason": u.Reason, "status": status,
	})
}

func (h *Handler) Wave3ListComplianceSubmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT id::text, item_code, file_name, status, quarantine_reason, agreement_version,
		       to_char(created_at, 'YYYY-MM-DD HH24:MI')
		  FROM catalog.college_compliance_submissions
		 WHERE college_id = $1::uuid
		 ORDER BY created_at DESC LIMIT 100`, collegeID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, code, name, status, reason, version, at string
		if err := rows.Scan(&id, &code, &name, &status, &reason, &version, &at); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]interface{}{
			"id": id, "item_code": code, "file_name": name, "status": status,
			"quarantine_reason": reason, "agreement_version": version, "submitted_at": at,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"submissions": out})
}

// ---- College consented lead requests ----

func (h *Handler) Wave3ListCollegeLeadRequests(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT q.id::text, q.message, q.status,
		       to_char(q.created_at, 'YYYY-MM-DD HH24:MI'),
		       CASE WHEN a.id IS NOT NULL THEN COALESCE(u.email::text, '') ELSE '' END AS student_email,
		       CASE WHEN a.id IS NOT NULL THEN split_part(COALESCE(u.email::text, ''), '@', 1) ELSE 'Student enquiry' END AS student_name,
		       COALESCE(a.charge_credits, 0),
		       COALESCE(to_char(a.created_at, 'YYYY-MM-DD HH24:MI'), '')
		  FROM catalog.college_lead_requests q
		  LEFT JOIN platform.users u ON u.id = q.student_id
		  LEFT JOIN catalog.college_lead_acquisitions a ON a.request_id = q.id
		 WHERE q.college_id = $1::uuid
		 ORDER BY CASE q.status WHEN 'open' THEN 0 ELSE 1 END, q.created_at DESC
		 LIMIT 200`, collegeID)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, msg, status, created, email, name, acquiredAt string
		var charge int
		if err := rows.Scan(&id, &msg, &status, &created, &email, &name, &charge, &acquiredAt); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]interface{}{
			"id": id, "message": msg, "status": status, "created_at": created,
			"student_name": name, "student_email": email,
			"charge_credits": charge, "acquired_at": acquiredAt,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"requests": out})
}

func (h *Handler) Wave3AcquireCollegeLead(w http.ResponseWriter, r *http.Request) {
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
		phttp.Error(w, http.StatusBadRequest, "invalid request id")
		return
	}
	h.wave3Call(w, r, false,
		`SELECT catalog.fn_college_acquire_lead($1, $2::uuid, $3)`,
		id, collegeID, pmw.GetUserID(r.Context()))
}

func (h *Handler) Wave3StudentCreateLeadRequest(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	var in struct {
		CollegeID string `json:"college_id"`
		Message   string `json:"message"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if !phttp.ValidUUID(in.CollegeID) {
		phttp.Error(w, http.StatusBadRequest, "college_id is required")
		return
	}
	h.wave3Call(w, r, true,
		`SELECT catalog.fn_student_create_lead_request($1::uuid, $2, $3)`,
		in.CollegeID, in.Message, pmw.GetUserID(r.Context()))
}

// ---- Guide lead operations ----

func (h *Handler) Wave3ListGuideLeads(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	uid := pmw.GetUserID(r.Context())
	rows, err := pmw.GetTx(r.Context()).Query(r.Context(), `
		SELECT l.id::text, l.student_name, l.student_city, l.stage, l.status::text,
		       COALESCE(c.name, ''), COALESCE(a.id::text, ''),
		       to_char(a.acquired_at, 'YYYY-MM-DD HH24:MI'),
		       COALESCE((SELECT message FROM crm.guide_lead_replies rp
		                  WHERE rp.lead_id = l.id AND rp.guide_id = $1::uuid
		                  ORDER BY created_at DESC LIMIT 1), ''),
		       COALESCE(cv.outcome, ''), COALESCE(cv.reference, ''),
		       (SELECT count(*) FROM crm.guide_lead_replies rp
		         WHERE rp.lead_id = l.id AND rp.guide_id = $1::uuid)
		  FROM crm.lead_acquisitions a
		  JOIN crm.leads l ON l.id = a.lead_id
		  LEFT JOIN catalog.colleges c ON c.id = l.college_id
		  LEFT JOIN crm.guide_lead_conversions cv ON cv.lead_id = l.id AND cv.guide_id = $1::uuid
		 WHERE a.guide_id = $1::uuid
		 ORDER BY a.acquired_at DESC
		 LIMIT 200`, uid)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, name, city, stage, status, college, acq, at, reply, outcome, ref string
		var replies int
		if err := rows.Scan(&id, &name, &city, &stage, &status, &college, &acq, &at, &reply, &outcome, &ref, &replies); err != nil {
			writeWorkflowError(w, err)
			return
		}
		out = append(out, map[string]interface{}{
			"lead_id": id, "student_name": name, "student_city": city,
			"stage": stage, "status": status, "college_name": college,
			"acquisition_id": acq, "acquired_at": at, "last_reply": reply,
			"conversion_outcome": outcome, "conversion_reference": ref, "reply_count": replies,
		})
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"leads": out})
}

func (h *Handler) Wave3GuideReplyLead(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid lead id")
		return
	}
	var in struct {
		Message string `json:"message"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	uid := pmw.GetUserID(r.Context())
	h.wave3Call(w, r, false,
		`SELECT crm.fn_guide_reply_lead($1, $2, $3, $4)`, id, uid, in.Message, uid)
}

func (h *Handler) Wave3GuideConvertLead(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid lead id")
		return
	}
	var in struct {
		Outcome   string `json:"outcome"`
		Reference string `json:"reference"`
		Notes     string `json:"notes"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	uid := pmw.GetUserID(r.Context())
	h.wave3Call(w, r, false,
		`SELECT crm.fn_guide_convert_lead($1, $2, $3, $4, $5, $6)`,
		id, uid, in.Outcome, in.Reference, in.Notes, uid)
}
