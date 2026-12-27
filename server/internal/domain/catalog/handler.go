// Package catalog — HTTP handler.
// Routes: GET /colleges (public read of verified colleges, with filters).
// server-architecture.md §5.2.
package catalog

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/domain/configschema"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// Handler holds the catalog HTTP handler dependencies.
type Handler struct {
	svc *Service
	cfg *configschema.Repository
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc, cfg: configschema.NewRepository()}
}

// Routes registers the catalog routes on the chi router.
func (h *Handler) Routes(r chi.Router) {
	r.Get("/colleges", h.SearchColleges)
	// Register the literal /colleges/cutoffs, /colleges/stats and
	// /colleges/categories before /colleges/{id} so chi matches the literal
	// paths first (Cutoff Predictor, migration 027; home ditto #2, migration 028).
	r.Get("/colleges/cutoffs", h.GetCutoffs)
	r.Get("/colleges/stats", h.GetStats)
	r.Get("/colleges/categories", h.GetCategories)
	r.Get("/colleges/facets", h.GetSearchFacets)
	r.Get("/colleges/sitemap", h.GetSitemap)
	r.Get("/colleges/{id}", h.GetCollegeDetail)
	// Student review submission (reference ReviewForm L1072–1078: eligibility =
	// has an application at the college; sandbox auto-approves).
	r.Post("/colleges/{id}/reviews", h.PostReview)
	// Public profile schema (Super-Admin-authored form definition) so the
	// public college profile renders from the same source as the editor.
	r.Get("/profile-schema", h.GetProfileSchema)
	// Platform-owned course taxonomy (migration 086). Public and cacheable: it
	// is the vocabulary every course picker on every surface must agree with —
	// the college console add-course form, the apply wizard, the student
	// preference cascade and the search filters.
	r.Get("/course-definitions", h.GetCourseDefinitions)
	r.Get("/reference/districts", h.GetReferenceDistricts)
	r.Get("/reference/cities", h.GetReferenceCities)
	r.Get("/reference/listing-types", h.GetReferenceListingTypes)
}

// GetCourseDefinitions handles GET /course-definitions — the active taxonomy
// (degree + branch + shortform + level + duration), plus the per-degree level
// roll-up so no client re-derives it from its own copy of the vocabulary.
//
// Public, identity-free and read-only, so it is served with the shared public
// cache header and memoized server-side (service.ListCourseDefinitions).
func (h *Handler) GetCourseDefinitions(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	defs, err := h.svc.ListCourseDefinitions(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if defs == nil {
		defs = []CourseDefinition{}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"definitions": defs,
		"levels":      CourseLevelLabels,
		"level_order": CourseLevels,
	})
}

// GetProfileSchema handles GET /profile-schema — the public, read-only profile
// definition (sections + fields). Identity-free and cacheable.
func (h *Handler) GetProfileSchema(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	schema, err := h.cfg.LoadSchema(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, schema)
}

// GetStats handles GET /colleges/stats — the landing-page trust aggregates
// (verified colleges / students / courses / applications). Public read-only.
// Real counts from platform.fn_public_platform_stats() (migration 028); no
// fabricated figures.
func (h *Handler) GetStats(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	stats, err := h.svc.GetPlatformStats(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"stats": stats,
	})
}

// GetCategories handles GET /colleges/categories — verified-college counts
// grouped by institution type for the "Explore by Category" tiles. Public
// read-only. Only categories present in verified data are returned (real counts).
func (h *Handler) GetCategories(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	categories, err := h.svc.GetCategoryCounts(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if categories == nil {
		categories = []CategoryCount{}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"categories": categories,
	})
}

// GetSearchFacets handles GET /colleges/facets — the search-sidebar option
// counts (ownership + course level) over verified colleges. Public read-only.
// Real counts from migration 030's SECURITY DEFINER aggregate; no fabricated
// figures (AGENTS.md §3.4).
func (h *Handler) GetSearchFacets(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	facets, err := h.svc.GetSearchFacetsForDegree(
		r.Context(), tx,
		strings.TrimSpace(r.URL.Query().Get("discipline")),
		strings.TrimSpace(r.URL.Query().Get("degree")),
		strings.TrimSpace(r.URL.Query().Get("state")),
	)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if facets.Ownership == nil {
		facets.Ownership = []SearchFacetCount{}
	}
	if facets.CourseLevel == nil {
		facets.CourseLevel = []SearchFacetCount{}
	}
	if facets.States == nil {
		facets.States = []SearchFacetCount{}
	}
	if facets.Districts == nil {
		facets.Districts = []SearchFacetCount{}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"facets": facets,
	})
}

// GetCutoffs handles GET /colleges/cutoffs — every verified college's published
// cutoff/eligibility text. Public read-only endpoint. Backs the Cutoff Predictor
// page with deterministic real data (no fabricated historical statistics).
func (h *Handler) GetCutoffs(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	cutoffs, err := h.svc.GetCutoffs(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"cutoffs": cutoffs,
		"count":   len(cutoffs),
	})
}

// GetCollegeDetail handles GET /colleges/{id}.
// Public endpoint — no auth required. RLS policy colleges_public_read (§11.2)
// plus the repository's verified filter ensure only verified colleges resolve
// (trust rule §12.2). Returns 404 when no verified college has that id.
func (h *Handler) GetCollegeDetail(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	id := chi.URLParam(r, "id")
	detail, err := h.svc.GetCollegeByID(r.Context(), tx, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			phttp.Error(w, http.StatusNotFound, "college not found")
			return
		}
		phttp.WriteError(w, err)
		return
	}

	// Record a real profile view for the analytics counter (anonymous-safe).
	// Never blocks the render on a tracking failure.
	h.svc.RecordCollegeView(r.Context(), tx, detail.ID, pmw.GetEmail(r.Context()))

	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"college": detail,
	})
}

// SearchColleges handles GET /colleges with query params.
// Public endpoint — no auth required. RLS policy colleges_public_read (§11.2)
// ensures only verified colleges are returned (trust rule §12.2).
// Query params:
//
//	query, state, district, ownership, institutionType, category, sort,
//	courseLevel, degree, branch, hostel, openOnly, availOnly, maxFee, minFee, limit
//
// courseLevel/degree/branch (migration 086) are exact matches against the
// platform-owned taxonomy. An unknown value matches nothing and returns an empty
// set — never a 500 — so a stale deep link degrades to "no results".
func (h *Handler) SearchColleges(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}

	q := r.URL.Query()
	f := SearchFilters{
		Query:       q.Get("query"),
		State:       q.Get("state"),
		District:    strings.TrimSpace(q.Get("district")),
		Ownership:   normalizeOwnership(q.Get("ownership")),
		Type:        q.Get("institutionType"),
		Category:    q.Get("category"),
		Sort:        q.Get("sort"),
		CourseLevel: strings.ToLower(strings.TrimSpace(q.Get("courseLevel"))),
		Discipline:  strings.TrimSpace(q.Get("discipline")),
		Degree:      strings.TrimSpace(q.Get("degree")),
		Branch:      strings.TrimSpace(q.Get("branch")),
	}
	// Reference search checkboxes (L1002): hostel / admission open / seats available.
	f.Hostel = q.Get("hostel") == "1" || q.Get("hostel") == "true"
	f.OpenOnly = q.Get("openOnly") == "1" || q.Get("openOnly") == "true"
	f.AvailOnly = q.Get("availOnly") == "1" || q.Get("availOnly") == "true"

	if v := q.Get("maxFee"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.MaxFee = n
		}
	}
	if v := q.Get("minFee"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.MinFee = n
		}
	}
	if v := q.Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.Limit = n
		}
	}
	if v := q.Get("offset"); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			f.Offset = n
		}
	}
	// Limit clamps to 1..100 (default 100), offset >= 0.
	f = NormalizeSearchFilters(f)

	cards, total, err := h.svc.SearchColleges(r.Context(), tx, f)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}

	if cards == nil {
		cards = []CollegeCard{}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, SearchCollegesResponse{
		Colleges: cards,
		Count:    len(cards),
		Total:    total,
		Limit:    f.Limit,
		Offset:   f.Offset,
	})
}

// SearchCollegesResponse is the GET /colleges JSON envelope. total counts every
// college matching the filters before limit/offset, for pagination.
type SearchCollegesResponse struct {
	Colleges []CollegeCard `json:"colleges"`
	Count    int           `json:"count"`
	Total    int           `json:"total"`
	Limit    int           `json:"limit"`
	Offset   int           `json:"offset"`
}

// normalizeOwnership maps the search-sidebar "Ownership" labels (lib/india.ts
// OWNERSHIP_TYPES: Government / Private / Deemed University / Autonomous) to the
// values actually stored in catalog.colleges.ownership, so the enum label
// matches real data ("Deemed University" → "Deemed", "Autonomous" →
// "Autonomous College"). Unknown values pass through unchanged.
func normalizeOwnership(v string) string {
	switch v {
	case "Deemed University":
		return "Deemed"
	case "Autonomous":
		return "Autonomous College"
	default:
		return v
	}
}

// GetSitemap returns the verified public college URLs and their update time.
// It intentionally omits all profile and applicant data.
func (h *Handler) GetSitemap(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	entries, err := h.svc.ListSitemapEntries(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if entries == nil {
		entries = []SitemapEntry{}
	}
	phttp.PublicCache(w)
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"colleges": entries})
}

// PostReview handles POST /colleges/{id}/reviews — a student's review of a
// college (reference ReviewForm L1072–1078). Eligibility: the student must
// hold an application at the college. Sandbox parity: auto-approved.
func (h *Handler) PostReview(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	email := pmw.GetEmail(r.Context())
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "student") {
		return
	}

	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid college id")
		return
	}

	var body struct {
		Ratings map[string]int `json:"ratings"`
		Text    string         `json:"text"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}

	review, err := h.svc.PostReview(r.Context(), tx, email, id, body.Ratings, body.Text)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, review)
}
