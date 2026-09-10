 // Package system — legal document HTTP handler.
 // Routes: GET /legal/terms?type=terms|refund_policy
 // Serves the current published version from system.terms_documents
 // (RLS policy terms_public — public read of is_current = true).
 package system
 
 import (
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 	phttp "github.com/aarvethu/server/internal/platform/http"
 )
 
 // Handler holds the system domain HTTP handler dependencies.
 type Handler struct {
 	repo *Repository
 }
 
 func NewHandler(repo *Repository) *Handler {
 	return &Handler{repo: repo}
 }
 
 // Routes registers the system routes on the chi router.
 func (h *Handler) Routes(r chi.Router) {
 	r.Route("/legal", func(r chi.Router) {
 		r.Get("/terms", h.GetTermsDoc)
 	})
 	// Public platform trust-strip numbers (Phase C): GET /api/platform/stats.
 	r.Get("/platform/stats", h.GetPlatformStats)
 }
 
 // GetTermsDoc handles GET /legal/terms?type=terms|refund_policy.
 // Public endpoint — returns the current published legal document.
 func (h *Handler) GetTermsDoc(w http.ResponseWriter, r *http.Request) {
 	docType := r.URL.Query().Get("type")
 	if docType == "" {
 		docType = "terms"
 	}
 	if docType != "terms" && docType != "refund_policy" {
 		phttp.Error(w, http.StatusBadRequest, "unsupported document type")
 		return
 	}
 
 	// Optional auth context (admin edit identity is not required for read).
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 
 	doc, err := h.repo.GetCurrentTermsDoc(r.Context(), tx, docType)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 
 	phttp.JSON(w, http.StatusOK, doc)
 }
 
 // GetPlatformStats handles GET /platform/stats (mounted at /api/platform/stats).
 // Public endpoint — returns real platform-wide trust-strip numbers from the
 // SECURITY DEFINER aggregate (migration 024): verified colleges and total
 // applications processed.
 func (h *Handler) GetPlatformStats(w http.ResponseWriter, r *http.Request) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return
 	}
 	stats, err := h.repo.PlatformStats(r.Context(), tx)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, stats)
 }

(End of file - total 78 lines)