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

	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, doc)
}

