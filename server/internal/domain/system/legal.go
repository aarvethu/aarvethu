// Package system — legal document HTTP handler.
// Routes: GET /legal/terms?type=<doc_type>
// Serves the current published version from system.terms_documents
// (RLS policy terms_public — public read of is_current = true).
package system

import (
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"

	pmw "github.com/aarvethu/server/internal/platform/middleware"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// legalDocTypes is the whitelist of publishable document types. It is the read
// half of the `legal_doc_type` enum (002_enums.sql, widened by 081): terms and
// refund_policy existed from the start, and 081 added the three statutory
// surfaces a marketplace must publish as their own URLs rather than as a
// section of another document — privacy (DPDP Act §5), fee_schedule (what you
// pay and to whom) and service_levels (the timelines we commit to).
//
// It is deliberately an allowlist rather than a pass-through to the database: the
// parameter reaches SQL, and an unrecognised value must be a 400 rather than an
// arbitrary enum read. Keep it in step with the enum — a type the database can
// hold but this list omits is simply unreachable over HTTP, and one in this list
// that the database lacks is rejected here before SQL is reached.
var legalDocTypes = map[string]bool{
	"terms":          true,
	"refund_policy":  true,
	"privacy":        true,
	"fee_schedule":   true,
	"service_levels": true,
}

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


// GetTermsDoc handles GET /legal/terms?type=<doc_type>.
// Public endpoint — returns the current published legal document.
// The route name predates the extra document types; it is kept so the public
// read contract (and its rate-limit class, /api/legal/*, AGENTS.md §3.9) is
// unchanged.
func (h *Handler) GetTermsDoc(w http.ResponseWriter, r *http.Request) {
	docType := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("type")))
	if docType == "" {
		docType = "terms"
	}
	if !legalDocTypes[docType] {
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

