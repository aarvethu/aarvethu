// Package v4ops — HTTP routes for the Batch 2 operational surfaces.
//
// Mounted under /api:
//
//	GET  /support/queues/kyc
//	POST /support/queues/kyc/{id}/verify
//	GET  /support/queues/sla
//	GET  /support/queues/refunds
//	POST /support/queues/refunds/{id}/recommend
//	GET  /college/compliance
//	PUT  /college/compliance/{code}
//	GET  /college/refunds
//	GET  /college/waiting-list
//	PUT  /college/waiting-list/{courseId}
//	GET  /college/certificates
//	PUT  /college/certificates/{applicationId}
//	GET  /student/certificates
//	GET  /guide/referrals
//	POST /guide/referrals
//	GET  /guide/invoices
//	GET  /guide/external-admissions
//	POST /guide/external-admissions
//	GET  /student/external-admissions
package v4ops

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var (
	externalMobileRe = regexp.MustCompile(`^[6-9][0-9]{9}$`)
	externalKeyRe    = regexp.MustCompile(`^[A-Za-z0-9._:-]{8,128}$`)
)

// objectStore is the subset of internal/integration/r2.Service used for
// external-admission and grievance attachments.
type objectStore interface {
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Delete(ctx context.Context, key string) error
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
}

// Handler serves the batch-2 operational endpoints.
type Handler struct {
	repo  *Repository
	store objectStore
}

// NewHandler creates the handler.
func NewHandler(repo *Repository) *Handler { return &Handler{repo: repo} }

// SetObjectStore wires private object storage (R2 in production, MinIO locally).
func (h *Handler) SetObjectStore(s objectStore) { h.store = s }

// Routes registers all batch-2 routes on the API router.
func (h *Handler) Routes(r chi.Router) {
	r.Route("/support/queues", func(r chi.Router) {
		r.Get("/kyc", h.KYCQueue)
		r.Post("/kyc/{id}/verify", h.VerifyKYC)
		r.Get("/sla", h.SLAQueue)
		r.Get("/refunds", h.RefundQueue)
		r.Post("/refunds/{id}/recommend", h.RecommendRefund)
	})
	r.Route("/college/compliance", func(r chi.Router) {
		r.Get("/", h.ListCompliance)
		r.Put("/{code}", h.SetCompliance)
	})
	r.Get("/college/refunds", h.CollegeRefunds)
	r.Get("/college/waiting-list", h.ListWaiting)
	r.Put("/college/waiting-list/{courseId}", h.SetWaiting)
	r.Get("/college/certificates", h.CollegeCertificates)
	r.Put("/college/certificates/{applicationId}", h.SetCertificate)
	r.Get("/student/certificates", h.gated("certificates", h.StudentCertificates))
	r.Route("/guide/referrals", func(r chi.Router) {
		r.Get("/", h.ListReferrals)
		r.Post("/", h.CreateReferral)
	})
	r.Get("/guide/invoices", h.ListInvoices)
	r.Route("/guide/external-admissions", func(r chi.Router) {
		r.Get("/", h.ListExternalAdmissions)
		r.Post("/", h.CreateExternalAdmission)
		r.Post("/submit", h.SubmitExternalAdmissionV2)
		r.Post("/{id}/proof", h.UploadExternalProof)
		r.Get("/{id}/proof-url", h.PayerProofURL)
	})
}

func (h *Handler) require(w http.ResponseWriter, r *http.Request, roles ...string) bool {
	if pmw.GetTx(r.Context()) == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return false
	}
	return phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), roles...)
}

// KYCQueue handles GET /support/queues/kyc.
func (h *Handler) KYCQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListKYCQueue(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"documents": rows})
}

// VerifyKYC handles POST /support/queues/kyc/{id}/verify {kind, verified, notes}.
func (h *Handler) VerifyKYC(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid document id")
		return
	}
	var in struct {
		Kind     string `json:"kind"`
		Verified bool   `json:"verified"`
		Notes    string `json:"notes"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	ctx := r.Context()
	tx := pmw.GetTx(ctx)
	reviewerID := pmw.GetUserID(ctx)
	var err error
	switch in.Kind {
	case "student":
		err = h.repo.VerifyStudentKYC(ctx, tx, id, reviewerID, in.Verified)
	case "guide":
		err = h.repo.VerifyGuideKYC(ctx, tx, id, reviewerID, in.Verified, in.Notes)
	default:
		phttp.Error(w, http.StatusBadRequest, "kind must be student or guide")
		return
	}
	if errors.Is(err, ErrKYCDocumentNotFound) {
		phttp.Error(w, http.StatusNotFound, "document not found")
		return
	}
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// SLAQueue handles GET /support/queues/sla.
func (h *Handler) SLAQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListSLAQueue(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"applications": rows})
}

// RefundQueue handles GET /support/queues/refunds.
func (h *Handler) RefundQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListRefundQueue(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"refunds": rows})
}

// RecommendRefund handles POST /support/queues/refunds/{id}/recommend {note}.
func (h *Handler) RecommendRefund(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid refund id")
		return
	}
	var in struct {
		Note string `json:"note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if err := h.repo.RecommendRefund(r.Context(), pmw.GetTx(r.Context()), id,
		strings.TrimSpace(in.Note), pmw.GetEmail(r.Context())); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// ListCompliance handles GET /college/compliance.
func (h *Handler) ListCompliance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "admin", "support") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := h.repo.ListCompliance(r.Context(), pmw.GetTx(r.Context()), collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"items": rows})
}

// SetCompliance handles PUT /college/compliance/{code} {status, evidence_note}.
func (h *Handler) SetCompliance(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	var in struct {
		Status       string `json:"status"`
		EvidenceNote string `json:"evidence_note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	switch in.Status {
	case "pending", "submitted", "verified", "rejected":
	default:
		phttp.Error(w, http.StatusBadRequest, "invalid status")
		return
	}
	if err := h.repo.SetCompliance(r.Context(), pmw.GetTx(r.Context()), collegeID,
		chi.URLParam(r, "code"), in.Status, strings.TrimSpace(in.EvidenceNote),
		pmw.GetEmail(r.Context())); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// CollegeRefunds handles GET /college/refunds.
func (h *Handler) CollegeRefunds(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "admin", "support") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := h.repo.ListCollegeRefunds(r.Context(), pmw.GetTx(r.Context()), collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"refunds": rows})
}

// ListWaiting handles GET /college/waiting-list.
func (h *Handler) ListWaiting(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "admin", "support") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	rows, err := h.repo.ListWaiting(r.Context(), pmw.GetTx(r.Context()), collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"courses": rows})
}

// SetWaiting handles PUT /college/waiting-list/{courseId} {waiting_count}.
func (h *Handler) SetWaiting(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	courseID := chi.URLParam(r, "courseId")
	if !phttp.ValidUUID(courseID) {
		phttp.Error(w, http.StatusBadRequest, "invalid course id")
		return
	}
	var in struct {
		WaitingCount int `json:"waiting_count"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&in); err != nil || in.WaitingCount < 0 {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if err := h.repo.SetWaiting(r.Context(), pmw.GetTx(r.Context()), collegeID, courseID, in.WaitingCount); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// CollegeCertificates handles GET /college/certificates.
func (h *Handler) CollegeCertificates(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college", "admin", "support") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	rows, err := h.repo.ListCertificates(r.Context(), pmw.GetTx(r.Context()), collegeID, "")
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"certificates": rows})
}

// SetCertificate handles PUT /college/certificates/{applicationId}.
func (h *Handler) SetCertificate(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "no college context")
		return
	}
	appID := chi.URLParam(r, "applicationId")
	if !phttp.ValidUUID(appID) {
		phttp.Error(w, http.StatusBadRequest, "invalid application id")
		return
	}
	var in struct {
		Status     string `json:"status"`
		CourierRef string `json:"courier_ref"`
		Note       string `json:"note"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	if in.Status != "held" && in.Status != "dispatched" && in.Status != "received" {
		phttp.Error(w, http.StatusBadRequest, "invalid status")
		return
	}
	if err := h.repo.SetCertificate(r.Context(), pmw.GetTx(r.Context()), collegeID, appID,
		in.Status, strings.TrimSpace(in.CourierRef), strings.TrimSpace(in.Note)); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// StudentCertificates handles GET /student/certificates.
func (h *Handler) StudentCertificates(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	rows, err := h.repo.ListCertificates(r.Context(), pmw.GetTx(r.Context()), "", pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"certificates": rows})
}

// ListReferrals handles GET /guide/referrals.
func (h *Handler) ListReferrals(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	rows, err := h.repo.ListReferrals(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"referrals": rows})
}

// CreateReferral handles POST /guide/referrals.
func (h *Handler) CreateReferral(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	x, err := h.repo.CreateReferral(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, x)
}

// ListInvoices handles GET /guide/invoices.
func (h *Handler) ListInvoices(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	rows, err := h.repo.ListInvoices(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"invoices": rows})
}

// ListExternalAdmissions handles GET /guide/external-admissions.
func (h *Handler) ListExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	page, err := parsePageParams(r)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	rows, next, err := h.repo.ListExternalAdmissions(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()), page.limit, page.cursor)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"admissions": rows, "next_cursor": next})
}

// CreateExternalAdmission handles POST /guide/external-admissions.
func (h *Handler) CreateExternalAdmission(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "guide") {
		return
	}
	var in ExternalAdmission
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return
	}
	in.StudentMobile = strings.TrimSpace(in.StudentMobile)
	in.CollegeName = strings.TrimSpace(in.CollegeName)
	in.CourseLabel = strings.TrimSpace(in.CourseLabel)
	in.EvidenceURL = strings.TrimSpace(in.EvidenceURL)
	bodyKey := strings.TrimSpace(in.IdempotencyKey)
	in.IdempotencyKey = strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if in.IdempotencyKey == "" {
		in.IdempotencyKey = bodyKey
	}
	if !externalMobileRe.MatchString(in.StudentMobile) || in.CollegeName == "" || in.CourseLabel == "" ||
		len(in.CollegeName) > 200 || len(in.CourseLabel) > 200 {
		phttp.Error(w, http.StatusBadRequest, "mobile must be 10 digits and college/course required")
		return
	}
	if in.EvidenceURL != "" && (len(in.EvidenceURL) > 500 ||
		!(strings.HasPrefix(in.EvidenceURL, "http://") || strings.HasPrefix(in.EvidenceURL, "https://"))) {
		phttp.Error(w, http.StatusBadRequest, "evidence_url must be an http(s) URL of at most 500 characters")
		return
	}
	if !externalKeyRe.MatchString(in.IdempotencyKey) {
		phttp.Error(w, http.StatusBadRequest, "Idempotency-Key header or idempotency_key body field is required (8-128 chars: letters, digits, . _ : -)")
		return
	}
	x, err := h.repo.CreateExternalAdmission(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()), in)
	if err != nil {
		writeWorkflowError(w, err)
		return
	}
	if err := h.repo.InsertAuditLog(r.Context(), pmw.GetTx(r.Context()),
		pmw.GetEmail(r.Context()), pmw.GetRole(r.Context()),
		"external_admission_submit", "guide_external_admissions/"+x.ID); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, x)
}

// ── Batch 3 routes ───────────────────────────────────────────────────────

// RegisterBatch3 adds moderation, disputes and routing routes.
func (h *Handler) RegisterBatch3(r chi.Router) {
	r.Get("/student/external-admissions", h.StudentExternalAdmissions)
	r.Get("/support/queues/creatives", h.CreativeQueue)
	r.Post("/support/queues/creatives/{id}/review", h.ReviewCreative)
	r.Get("/support/queues/disputes", h.DisputeQueue)
	r.Post("/support/queues/disputes/{id}/resolve", h.ResolveDispute)
	r.Get("/support/queues/external-admissions", h.ExternalQueue)
	r.Post("/support/queues/external-admissions/{id}/review", h.ReviewExternal)
	r.Route("/admin/guide-routing", func(r chi.Router) {
		r.Get("/", h.ListRouting)
		r.Post("/", h.CreateRouting)
		r.Delete("/{id}", h.DeleteRouting)
	})
	r.Get("/student/digilocker/issuer", h.DigiLockerIssuer)
}

func (h *Handler) decode(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(v); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid body")
		return false
	}
	return true
}

// CreativeQueue handles GET /support/queues/creatives.
func (h *Handler) CreativeQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListCreatives(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"assets": rows})
}

// ReviewCreative handles POST /support/queues/creatives/{id}/review.
func (h *Handler) ReviewCreative(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	var in struct {
		Approved bool   `json:"approved"`
		Note     string `json:"note"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	if err := h.repo.ReviewCreative(r.Context(), pmw.GetTx(r.Context()), chi.URLParam(r, "id"),
		pmw.GetUserID(r.Context()), in.Approved, strings.TrimSpace(in.Note)); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// DisputeQueue handles GET /support/queues/disputes.
func (h *Handler) DisputeQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListDisputes(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"disputes": rows})
}

// ResolveDispute handles POST /support/queues/disputes/{id}/resolve.
func (h *Handler) ResolveDispute(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	var in struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	role := pmw.GetRole(r.Context())
	// Support may only recommend; final resolution is admin-only.
	if in.Status == "resolved" || in.Status == "rejected" {
		if role != "admin" {
			phttp.Error(w, http.StatusForbidden, "admin role required to settle a dispute")
			return
		}
	} else if in.Status != "recommended" {
		phttp.Error(w, http.StatusBadRequest, "invalid status")
		return
	}
	if err := h.repo.ResolveDispute(r.Context(), pmw.GetTx(r.Context()), chi.URLParam(r, "id"),
		in.Status, strings.TrimSpace(in.Note), pmw.GetEmail(r.Context())); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// ExternalQueue handles GET /support/queues/external-admissions.
func (h *Handler) ExternalQueue(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	page, err := parsePageParams(r)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	status := strings.TrimSpace(r.URL.Query().Get("status"))
	switch status {
	case "":
		status = "active"
	case "all", "pending", "needs_proof", "support_verified":
	default:
		phttp.Error(w, http.StatusBadRequest, "status must be pending, needs_proof, support_verified or all")
		return
	}
	rows, next, err := h.repo.ListExternalForSupport(r.Context(), pmw.GetTx(r.Context()), page.limit, page.cursor, status)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"admissions": rows, "next_cursor": next})
}

// ReviewExternal handles POST /support/queues/external-admissions/{id}/review.
func (h *Handler) ReviewExternal(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	var in struct {
		Verified bool   `json:"verified"`
		Approved bool   `json:"approved"`
		Reason   string `json:"reason"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid admission id")
		return
	}
	verified := in.Verified || in.Approved
	if err := h.repo.ReviewExternalAdmission(r.Context(), pmw.GetTx(r.Context()),
		id, verified, strings.TrimSpace(in.Reason),
		pmw.GetEmail(r.Context()), pmw.GetRole(r.Context())); err != nil {
		writeWorkflowError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// StudentExternalAdmissions handles GET /student/external-admissions: the
// decided external-admission rows linked to the signed-in student (A-2 D-3).
func (h *Handler) StudentExternalAdmissions(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	page, err := parsePageParams(r)
	if err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	rows, next, err := h.repo.ListStudentExternalAdmissions(r.Context(), pmw.GetTx(r.Context()), pmw.GetUserID(r.Context()), page.limit, page.cursor)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"admissions": rows, "next_cursor": next})
}

// writeWorkflowError maps the SQLSTATE codes raised by the external-admission
// workflow functions (migration 129) to HTTP responses.
func writeWorkflowError(w http.ResponseWriter, err error) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			switch pgErr.ConstraintName {
			case "uq_guide_external_idempotency":
				phttp.Error(w, http.StatusConflict, "this submission was already sent (idempotent replay)")
			case "uq_guide_external_active":
				phttp.Error(w, http.StatusConflict, "a pending or approved external admission already exists for this student, college and course")
			default:
				phttp.Error(w, http.StatusConflict, "external admission has already been reviewed")
			}
			return
		case "42501":
			phttp.Error(w, http.StatusForbidden, pgErr.Message)
			return
		case "22023":
			phttp.Error(w, http.StatusBadRequest, pgErr.Message)
			return
		case "P0002":
			phttp.Error(w, http.StatusNotFound, "external admission not found")
			return
		}
		if strings.Contains(strings.ToLower(pgErr.Message), "insufficient") {
			phttp.Error(w, http.StatusBadRequest, pgErr.Message)
			return
		}
	}
	phttp.WriteError(w, err)
}

// ListRouting handles GET /admin/guide-routing.
func (h *Handler) ListRouting(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin", "support") {
		return
	}
	rows, err := h.repo.ListRouting(r.Context(), pmw.GetTx(r.Context()))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"rules": rows})
}

// CreateRouting handles POST /admin/guide-routing.
func (h *Handler) CreateRouting(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	var in struct {
		GuideEmail string `json:"guide_email"`
		CollegeID  string `json:"college_id"`
		State      string `json:"state"`
	}
	if !h.decode(w, r, &in) {
		return
	}
	in.GuideEmail = strings.TrimSpace(in.GuideEmail)
	if in.GuideEmail == "" || (in.CollegeID == "" && in.State == "") {
		phttp.Error(w, http.StatusBadRequest, "guide email and a college or state are required")
		return
	}
	if err := h.repo.CreateRouting(r.Context(), pmw.GetTx(r.Context()), in.GuideEmail,
		in.CollegeID, strings.TrimSpace(in.State), pmw.GetEmail(r.Context())); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]string{"status": "ok"})
}

// DeleteRouting handles DELETE /admin/guide-routing/{id}.
func (h *Handler) DeleteRouting(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "admin") {
		return
	}
	if err := h.repo.DeleteRouting(r.Context(), pmw.GetTx(r.Context()), chi.URLParam(r, "id")); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// DigiLockerIssuer is the V4 §02/§03 issuer hook. Manual vault upload ships
// first; this endpoint reports the hook as disabled until an issuer URL is
// configured, so no client can claim DigiLocker verification today.
func (h *Handler) DigiLockerIssuer(w http.ResponseWriter, r *http.Request) {
	if !h.require(w, r, "student") {
		return
	}
	if os.Getenv("DIGILOCKER_ISSUER_URL") == "" {
		phttp.JSON(w, http.StatusOK, map[string]interface{}{
			"enabled": false,
			"mode":    "manual_upload",
			"message": "Upload documents in your vault. DigiLocker is not enabled.",
		})
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"enabled": true})
}
