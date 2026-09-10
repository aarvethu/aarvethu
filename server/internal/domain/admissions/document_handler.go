 // document_handler.go — HTTP handlers for the application document pipeline.
 //
 // Routes (mounted under /api):
 //
 //	GET  /applications/{id}/documents            list docs for an application
 //	GET  /applications/{id}/documents/checklist  reference checklist for the course
 //	POST /applications/{id}/documents            multipart upload (student, own app)
 //	GET  /documents/{id}/view                   presigned URL (student own /
 //	                                               college own-apps / admin) —
 //	                                               every college/admin view is
 //	                                               audit-logged (trust rule §12.7)
 //
 // There is deliberately NO bulk-export endpoint (reference L1264 footer:
 // "View-only — bulk student document export is not permitted on AARVETHU.").
 package admissions
 
 import (
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 )
 
 // DocumentHandler holds the document HTTP handler dependencies.
 type DocumentHandler struct {
 	svc *DocumentService
 }
 
 // NewDocumentHandler creates the document handler.
 func NewDocumentHandler(svc *DocumentService) *DocumentHandler {
 	return &DocumentHandler{svc: svc}
 }
 
 // Routes registers the document routes (called within the /api group).
 func (h *DocumentHandler) Routes(r chi.Router) {
 	r.Route("/applications/{id}/documents", func(r chi.Router) {
 		r.Get("/", h.ListDocuments)
 		r.Get("/checklist", h.GetChecklist)
 		r.Post("/", h.UploadDocument)
 	})
 	r.Get("/documents/{id}/view", h.ViewDocument)
 }
 
 // ListDocuments handles GET /applications/{id}/documents.
 // Visibility is RLS-scoped: students see own apps' docs, colleges see their
 // apps' docs, admin/support see all.
 func (h *DocumentHandler) ListDocuments(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	email := pmw.GetEmail(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 
 	docs, err := h.svc.ListForApplication(r.Context(), tx, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"application_id": id,
 		"documents":      docs,
 		"count":          len(docs),
 	})
 }
 
 // GetChecklist handles GET /applications/{id}/documents/checklist.
 // Returns the reference DEFAULT_DOCS plus the entrance-exam scorecard iff
 // the application's course requires an exam (L1118–1119).
 func (h *DocumentHandler) GetChecklist(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	email := pmw.GetEmail(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid application id")
 		return
 	}
 	app, err := h.svc.repo.GetApplicationByID(r.Context(), tx, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	if app == nil {
 		phttp.WriteError(w, phttp.NewNotFound("application not found"))
 		return
 	}
 
 	list, err := h.svc.Checklist(r.Context(), tx, app.CourseID)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"application_id": id,
 		"course_id":      app.CourseID,
 		"checklist":      list,
 	})
 }
 
 // UploadDocument handles POST /applications/{id}/documents.
 // Multipart form: file=<binary>, name=<checklist item> (e.g. "10th Marksheet").
 // Student-only; the application must belong to the student.
 func (h *DocumentHandler) UploadDocument(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	email := pmw.GetEmail(r.Context())
 	role := pmw.GetRole(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 	if role != "student" {
 		phttp.Error(w, http.StatusForbidden, "student role required")
 		return
 	}
 
 	id := chi.URLParam(r, "id")
 
 	// 10MB cap mirrors the global body limit and MaxDocSize.
 	if err := r.ParseMultipartForm(MaxDocSize); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid multipart form (max 10MB)")
 		return
 	}
 	file, header, err := r.FormFile("file")
 	if err != nil {
 		phttp.Error(w, http.StatusBadRequest, "missing file field")
 		return
 	}
 	defer file.Close()
 
 	checklistName := r.FormValue("name")
 	if checklistName == "" {
 		checklistName = header.Filename
 	}
 
 	doc, err := h.svc.Upload(r.Context(), tx, email, id, checklistName,
 		header.Filename, header.Header.Get("Content-Type"), file)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusCreated, doc)
 }
 
 // ViewDocument handles GET /documents/{id}/view.
 // Returns {url, expires_in} with a 15-minute presigned GET (server-
 // architecture.md §8.3). Every college/support/admin view appends to the
 // audit log (reference L1264: "Viewed student document: <name>").
 func (h *DocumentHandler) ViewDocument(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	email := pmw.GetEmail(r.Context())
 	role := pmw.GetRole(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return
 	}
 
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid document id")
 		return
 	}
 	url, err := h.svc.ViewURL(r.Context(), tx, email, role, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"url":        url,
 		"expires_in": 900, // seconds (15 min)
 	})
 }

(End of file - total 199 lines)