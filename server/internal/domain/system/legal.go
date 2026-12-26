// Package system — legal document HTTP handler.
// Routes: GET /legal/terms?type=<doc_type>
// Serves the current published version from system.terms_documents
// (RLS policy terms_public — public read of is_current = true).
package system

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// legalDocTypes is the whitelist of publishable document types. It is the read
// half of the `legal_doc_type` enum (002_enums.sql, widened by 081 and 083):
// terms and refund_policy existed from the start; 081 added the three statutory
// surfaces a marketplace must publish as their own URLs rather than as a
// section of another document — privacy (DPDP Act §5), fee_schedule (what you
// pay and to whom) and service_levels (the timelines we commit to); 083 added
// contact, the operator + Grievance Officer page that was previously code-only;
// 101 added guide_partner_agreement, the guide onboarding agreement that used to
// be an in-code constant (no public page — it is read by the guide portal).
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
	"contact":        true,
	// 101: the guide partner agreement, read by the guide portal and published
	// through the Site Pages console (no public URL of its own).
	"guide_partner_agreement": true,
}

// Handler holds the system domain HTTP handler dependencies.
type Handler struct {
	repo *Repository
	// getTx reads the request transaction the RLS middleware installed. It is a
	// field, defaulting to pmw.GetTx, so the handler test can exercise the
	// unpublished-document path without a database: the middleware's context key
	// is unexported, so a package-external transaction cannot be injected
	// directly. Production never overrides it.
	getTx func(context.Context) pgx.Tx
}

func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo, getTx: pmw.GetTx}
}

// Routes registers the system routes on the chi router.
func (h *Handler) Routes(r chi.Router) {
	r.Route("/legal", func(r chi.Router) {
		r.Get("/terms", h.GetTermsDoc)
		// The structured company profile (operator identity + support/grievance
		// contacts) that /contact renders above the editable body. Served under
		// the /legal prefix so it stays in the public rate-limit class and the
		// public cache path (AGENTS.md §3.9).
		r.Get("/company-profile", h.GetCompanyProfile)
		// Public partner commercial rates (from the admin pricing master).
		r.Get("/pricing", h.GetPublicPricing)
	})
}

// GetPublicPricing handles GET /legal/pricing — the public, non-sensitive
// commercial rates from system.app_config 'pricing_master'.
func (h *Handler) GetPublicPricing(w http.ResponseWriter, r *http.Request) {
	tx := h.getTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	out := map[string]any{
		"cancellation_refund_pct":    60,
		"credit_validity_days":       365,
		"min_credit_purchase":        2000,
		"application_service_charge": 250,
		"confirmed_admission_charge": 750,
		"guide_free_leads_per_month": 10,
		"settlement_days":            map[string]int{"application": 5, "admission": 3},
		"ad_click_prices": map[string]int{
			"sponsored_search": 25, "course_promotion": 40, "regional_promotion": 50,
			"homepage_featured": 75, "premium_homepage_banner": 100,
		},
		"lead_credit_tiers": map[string]int{
			"standard": 500, "high_intent": 1000, "exclusive": 1500, "priority_exclusive": 2000,
		},
	}
	var raw []byte
	if err := tx.QueryRow(r.Context(), `SELECT value FROM system.app_config WHERE key = $1`, "pricing_master").Scan(&raw); err == nil && len(raw) > 0 {
		stored := map[string]any{}
		if json.Unmarshal(raw, &stored) == nil {
			for k := range out {
				if v, ok := stored[k]; ok {
					out[k] = v
				}
			}
		}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]any{"pricing": out})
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
	tx := h.getTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	doc, err := h.repo.GetCurrentTermsDoc(r.Context(), tx, docType)
	if err != nil {
		// An absent current row is a publication state, not a server fault: a
		// document type the enum admits but nobody has published yet (e.g. a
		// database where 081 ran before 082) must degrade to 404, not 500. A 500
		// here minted an incident row and a TanStack retry storm on exactly the
		// pages that simply had no content. Real failures still reach
		// WriteError and remain 500s.
		if errors.Is(err, ErrNotFound) {
			phttp.Error(w, http.StatusNotFound, "document not published")
			return
		}
		phttp.WriteError(w, err)
		return
	}

	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, doc)
}

// GetCompanyProfile handles GET /legal/company-profile.
// Public endpoint — returns the structured operator identity and contact facts
// stored under system.app_config 'company_profile' (migration 084). An absent
// key returns an empty object; client/web/src/lib/company.ts is the documented
// fallback so the page never renders blank.
func (h *Handler) GetCompanyProfile(w http.ResponseWriter, r *http.Request) {
	tx := h.getTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	profile, err := h.repo.GetCompanyProfile(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"profile": profile})
}
