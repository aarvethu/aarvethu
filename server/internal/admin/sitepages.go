// sitepages.go — Super-Admin Site Pages console (migrations 083/084).
//
//	GET  /admin/site-pages                list the six publishable pages
//	GET  /admin/site-pages/{key}          current version incl. content
//	GET  /admin/site-pages/{key}/history  recent versions (republish source)
//	POST /admin/site-pages/publish        publish a new version
//	GET  /admin/company-profile           structured contact facts
//	PUT  /admin/company-profile           replace them (Super Admin only)
//
// Reads require admin/support (matching terms_admin RLS); every write requires
// the Super Admin role (requireSuperAdmin), so Support can read but never
// publish. Publishing is versioned and never in place: one transaction flips
// the old is_current row false, inserts the new one, and appends the
// append-only audit row. Content is sanitized server-side before it is stored —
// the browser canvas is never trusted.
package admin

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/aarvethu/server/internal/domain/system"
	"github.com/aarvethu/server/internal/platform/htmlsanitize"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// ListSitePages handles GET /admin/site-pages — the current version metadata
// for every publishable page, with an explicit is_current=false for a type that
// has no published row yet.
func (h *Handler) ListSitePages(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	pages := make([]system.SitePageSummary, 0, len(system.SitePageKeys))
	for _, key := range system.SitePageKeys {
		summary := system.SitePageSummary{
			Key:   key,
			Title: system.SitePageTitles[key],
			Route: system.SitePageRoutes[key],
		}
		doc, err := h.legal.GetCurrentTermsDoc(r.Context(), tx, key)
		if err != nil && !errors.Is(err, system.ErrNotFound) {
			phttp.WriteError(w, err)
			return
		}
		if doc != nil {
			summary.Version = doc.Version
			summary.EffectiveDate = doc.EffectiveDate
			summary.PublishedBy = doc.PublishedBy
			summary.UpdatedAt = doc.LastUpdated
			summary.IsCurrent = true
		}
		pages = append(pages, summary)
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"pages": pages})
}

// GetSitePage handles GET /admin/site-pages/{key} — the current version with
// its full content, so the console can load it into the canvas.
func (h *Handler) GetSitePage(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	key, ok := h.sitePageKey(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	doc, err := h.legal.GetCurrentTermsDoc(r.Context(), tx, key)
	if err != nil {
		if errors.Is(err, system.ErrNotFound) {
			// The contact legal document was retired in migration 085; the
			// console still opens ?tab=site-contact, so answer with a safe
			// empty draft instead of a 404.
			if key == "contact" {
				phttp.JSON(w, http.StatusOK, map[string]interface{}{
					"page":         nil,
					"title":        system.SitePageTitles[key],
					"route":        system.SitePageRoutes[key],
					"content_html": "",
					"draft":        true,
				})
				return
			}
			phttp.Error(w, http.StatusNotFound, "this page has not been published yet")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"page":         doc,
		"title":        system.SitePageTitles[key],
		"route":        system.SitePageRoutes[key],
		"content_html": htmlsanitize.IsHTML(doc.Content),
	})
}

// SitePageHistory handles GET /admin/site-pages/{key}/history — recent versions,
// newest first, as the source for the console's History dropdown.
func (h *Handler) SitePageHistory(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	key, ok := h.sitePageKey(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	history, err := h.legal.GetHistory(r.Context(), tx, key)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"history": history})
}

// PublishSitePageRequest is the wire body for POST /admin/site-pages/publish.
type PublishSitePageRequest struct {
	Key           string `json:"key"`
	ContentHTML   string `json:"content_html"`
	Version       string `json:"version"`
	EffectiveDate string `json:"effective_date"`
}

// PublishSitePage handles POST /admin/site-pages/publish. Super Admin only.
func (h *Handler) PublishSitePage(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var body PublishSitePageRequest
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	key := strings.ToLower(strings.TrimSpace(body.Key))
	version := strings.TrimSpace(body.Version)
	effective := strings.TrimSpace(body.EffectiveDate)

	// Sanitize first, then validate the bounded result; the raw body is checked
	// for active content so an attempted injection fails loudly instead of
	// being silently stripped.
	sanitized := htmlsanitize.Sanitize(body.ContentHTML)
	if err := system.ValidatePublish(key, body.ContentHTML, sanitized, version, effective); err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}

	tx := pmw.GetTx(r.Context())
	doc, err := h.legal.PublishNewVersion(r.Context(), tx, key, version, effective, sanitized, email)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			phttp.Error(w, http.StatusConflict, "That version has already been published; choose a new version number.")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, pmw.GetRole(r.Context()),
		"Site page published: "+key+" v"+version, "system.terms_documents:"+key)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"page": doc})
}

// GetCompanyProfile handles GET /admin/company-profile.
func (h *Handler) GetCompanyProfile(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	profile, err := h.legal.GetCompanyProfile(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"profile": profile})
}

// PutCompanyProfile handles PUT /admin/company-profile. Super Admin only.
func (h *Handler) PutCompanyProfile(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var body struct {
		Profile system.CompanyProfile `json:"profile"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := system.ValidateCompanyProfile(body.Profile); err != nil {
		phttp.Error(w, http.StatusBadRequest, err.Error())
		return
	}
	raw, err := json.Marshal(body.Profile)
	if err != nil {
		phttp.Error(w, http.StatusInternalServerError, "could not encode profile")
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.repo.UpsertAppConfig(r.Context(), tx, "company_profile", raw, email); err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, pmw.GetRole(r.Context()),
		"Company profile updated", "system.app_config:company_profile")
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"profile": body.Profile})
}

// sitePageKey reads and validates the {key} path param against the publishable
// allowlist, writing a 400 and returning false on an unknown key.
func (h *Handler) sitePageKey(w http.ResponseWriter, r *http.Request) (string, bool) {
	key := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "key")))
	if !system.IsSitePageKey(key) {
		phttp.Error(w, http.StatusBadRequest, "unknown site page")
		return "", false
	}
	return key, true
}
