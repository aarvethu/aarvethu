// Package catalog — service layer.
// Business logic for the catalog domain: college search, filtering, sorting.
// This is the read path — handler calls service, service calls repo.
// server-architecture.md §5.2.
package catalog

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5"

	platformdb "github.com/aarvethu/server/internal/platform/db"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Service holds the business logic for catalog reads.
type Service struct {
	repo  *Repository
	r2    ImageStore
	cache Cache
}

// Cache is the minimal read-through cache surface used to memoize the hot
// public aggregates (landing stats + category counts). Implemented by
// *platform/cache.Valkey; injected as an interface so the catalog domain never
// imports the Valkey client directly (server-architecture.md §3.5).
type Cache interface {
	Get(ctx context.Context, key string) (string, error)
	Set(ctx context.Context, key, value string, ttl time.Duration) error
}

// publicAggCacheTTL bounds how long a landing-page aggregate is cached. 60s
// matches the client staleTime and keeps the hot aggregates at one DB hit per
// minute under any traffic (server-architecture.md §4).
const publicAggCacheTTL = 60 * time.Second

// emptyCatalogWarnInterval bounds how often the "verified but invisible" WARN
// can be emitted. The gate below is atomic, so the check costs zero DB queries
// on the hot path and at most one extra query per window under any traffic.
const emptyCatalogWarnInterval = 5 * time.Minute

// lastEmptyCatalogWarn holds the UnixNano of the last emitted empty-catalog
// WARN. A single process-wide stamp (not per-request or per-endpoint) is
// deliberate: a dark catalog trips every gated endpoint at once and one line
// per five minutes is enough to be unmissable without flooding the log.
var lastEmptyCatalogWarn atomic.Int64

// noteEmptyPublicRead logs a WARN (at most once per window) when a public
// catalog read returned zero rows because the 063 completion gate hides every
// verified college. In that state the endpoint returns HTTP 200 with an empty
// array — invisible on every surface (2026-09-30b) — so this is the
// request-time signal that complements the boot warning and /healthz.
func (s *Service) noteEmptyPublicRead(ctx context.Context, tx pgx.Tx, path string) {
	now := time.Now().UnixNano()
	prev := lastEmptyCatalogWarn.Load()
	if prev != 0 && now-prev < int64(emptyCatalogWarnInterval) {
		return
	}
	if !lastEmptyCatalogWarn.CompareAndSwap(prev, now) {
		return
	}
	verified, public, err := platformdb.CatalogVisibilityCountsTx(ctx, tx)
	if err != nil {
		return
	}
	if !platformdb.ShouldWarnPublicCatalog(verified, public) {
		return
	}
	slog.Warn("public catalog read returned zero rows — verified colleges are hidden by the 100% completion gate",
		"path", path,
		"verified_colleges", verified,
		"public_colleges", public,
		"remediation", "apply 067_public_college_profile_backfill.sql or complete the profiles in the college console")
}

// ImageStore is the minimal R2 surface the catalog domain needs: turn a stored
// image object key into a displayable presigned URL, and store an uploaded
// image. Implemented by *r2.Service. Injected so the catalog domain never
// depends on the R2 package directly (server-architecture.md §3.5 cross-domain
// via interfaces).
type ImageStore interface {
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Delete(ctx context.Context, key string) error
}

func NewService(repo *Repository, r2 ImageStore, cache Cache) *Service {
	return &Service{repo: repo, r2: r2, cache: cache}
}

// presignImageURL converts a stored R2 object key into a presigned GET URL for
// display. An empty key (no uploaded image) stays empty. If the store is absent
// or presigning fails, the raw key is returned so the slot falls back gracefully.
func (s *Service) presignImageURL(ctx context.Context, key string) string {
	if key == "" || s.r2 == nil {
		return key
	}
	u, err := s.r2.PresignGet(ctx, key, time.Hour)
	if err != nil {
		return key
	}
	return u
}

// ListColleges returns verified colleges for the landing page "Popular colleges" section.
// Mirrors the reference's featured = db.colleges.filter(c => c.partnerStatus === "verified").slice(0, 4).
// RLS enforces the verified filter server-side (trust rule §12.2).
func (s *Service) ListColleges(ctx context.Context, tx pgx.Tx, limit int) ([]CollegeCard, error) {
	cards, err := s.repo.ListColleges(ctx, tx, limit)
	if err != nil {
		return nil, err
	}
	for i := range cards {
		cards[i].ImageURL = s.presignImageURL(ctx, cards[i].ImageURL)
		cards[i].LogoURL = s.presignImageURL(ctx, cards[i].LogoURL)
	}
	return cards, nil
}

// SearchColleges returns verified colleges matching the search filters plus
// the total count matching the same filters (before LIMIT/OFFSET).
// Mirrors the reference SearchPage (lines 948–991).
// RLS enforces the verified filter server-side (trust rule §12.2).
func (s *Service) SearchColleges(ctx context.Context, tx pgx.Tx, f SearchFilters) ([]CollegeCard, int, error) {
	cards, total, err := s.repo.SearchColleges(ctx, tx, f)
	if err != nil {
		return nil, 0, err
	}
	for i := range cards {
		cards[i].ImageURL = s.presignImageURL(ctx, cards[i].ImageURL)
		cards[i].LogoURL = s.presignImageURL(ctx, cards[i].LogoURL)
	}
	if len(cards) == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges")
	}
	return cards, total, nil
}

// GetCollegeByID returns the full read-side profile of a single verified college.
// RLS + the repository's verified filter enforce trust rule §12.2.
func (s *Service) GetCollegeByID(ctx context.Context, tx pgx.Tx, id string) (*CollegeDetail, error) {
	d, err := s.repo.GetCollegeByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	d.ImageURL = s.presignImageURL(ctx, d.ImageURL)
	d.LogoURL = s.presignImageURL(ctx, d.LogoURL)
	for i := range d.Photos {
		d.Photos[i].ObjectKey = s.presignImageURL(ctx, d.Photos[i].ObjectKey)
	}
	return d, nil
}

// ListSitemapEntries exposes only canonical URL data for the Next.js sitemap.
func (s *Service) ListSitemapEntries(ctx context.Context, tx pgx.Tx) ([]SitemapEntry, error) {
	entries, err := s.repo.ListSitemapEntries(ctx, tx)
	if err != nil {
		return nil, err
	}
	if len(entries) == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges/sitemap")
	}
	return entries, nil
}

// GetCutoffs returns every verified college's published cutoff/eligibility text
// for the Cutoff Predictor page. Deterministic real data from the SECURITY
// DEFINER function platform.fn_public_college_cutoffs() (migration 027) — no
// fabricated historical cutoffs.
func (s *Service) GetCutoffs(ctx context.Context, tx pgx.Tx) ([]CollegeCutoff, error) {
	cutoffs, err := s.repo.ListCutoffs(ctx, tx)
	if err != nil {
		return nil, err
	}
	if len(cutoffs) == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges/cutoffs")
	}
	return cutoffs, nil
}

// GetPlatformStats returns the landing-page trust aggregates (verified colleges
// / students / courses / applications). Single read path: handler → service →
// repo. Real counts from platform.fn_public_platform_stats() (migration 028).
// Result is memoized in Valkey for publicAggCacheTTL so the aggregate costs at
// most one DB hit per minute regardless of traffic.
func (s *Service) GetPlatformStats(ctx context.Context, tx pgx.Tx) (PlatformStats, error) {
	const key = "catalog:public:platform-stats"
	if cached, ok := s.cacheGet(ctx, key); ok {
		var stats PlatformStats
		if json.Unmarshal([]byte(cached), &stats) == nil {
			return stats, nil
		}
	}
	stats, err := s.repo.ListPlatformStats(ctx, tx)
	if err != nil {
		return stats, err
	}
	if stats.VerifiedColleges == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges/stats")
	}
	s.cacheSet(ctx, key, stats)
	return stats, nil
}

// GetCategoryCounts returns verified-college counts grouped by institution type
// for the landing page "Explore by Category" tiles. Memoized in Valkey for
// publicAggCacheTTL (same rationale as GetPlatformStats).
func (s *Service) GetCategoryCounts(ctx context.Context, tx pgx.Tx) ([]CategoryCount, error) {
	const key = "catalog:public:category-counts"
	if cached, ok := s.cacheGet(ctx, key); ok {
		var cats []CategoryCount
		if json.Unmarshal([]byte(cached), &cats) == nil {
			return cats, nil
		}
	}
	cats, err := s.repo.ListCategoryCounts(ctx, tx)
	if err != nil {
		return cats, err
	}
	if len(cats) == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges/categories")
	}
	s.cacheSet(ctx, key, cats)
	return cats, nil
}

// cacheGet returns the raw cached value, or ok=false on a miss / decode-safe
// failure. Every cache error is swallowed — the cache is an optimization, never
// a correctness dependency.
func (s *Service) cacheGet(ctx context.Context, key string) (string, bool) {
	if s.cache == nil {
		return "", false
	}
	v, err := s.cache.Get(ctx, key)
	if err != nil {
		return "", false
	}
	return v, true
}

// cacheSet writes a JSON-serialized value with the public aggregate TTL.
func (s *Service) cacheSet(ctx context.Context, key string, value any) {
	if s.cache == nil {
		return
	}
	b, err := json.Marshal(value)
	if err != nil {
		return
	}
	_ = s.cache.Set(ctx, key, string(b), publicAggCacheTTL)
}

// GetSearchFacets returns the search-sidebar option counts (institution type,
// course level, degree, branch) over verified colleges. Single read path: handler
// → service → repo (AGENTS.md §3.5). Real counts from migrations 030/086 — no
// fabricated figures.
// GetSearchFacetsForDegree scopes the department (branch) facet to one degree
// and the degree facet to one discipline (migration 109). Empty values leave a
// group unscoped, so a plain /colleges/facets call still fills every group.
func (s *Service) GetSearchFacetsForDegree(ctx context.Context, tx pgx.Tx, discipline, degree, state string) (SearchFacets, error) {
	f, err := s.GetSearchFacets(ctx, tx, state)
	if err != nil {
		return f, err
	}
	disciplines, err := s.repo.ListSearchDisciplines(ctx, tx)
	if err != nil {
		return f, err
	}
	f.Discipline = disciplines
	degrees, err := s.repo.ListSearchDegrees(ctx, tx, discipline)
	if err != nil {
		return f, err
	}
	f.Degree = degrees
	if degree != "" {
		branches, err := s.repo.ListSearchBranches(ctx, tx, degree)
		if err != nil {
			return f, err
		}
		f.Branch = branches
	}
	return f, nil
}

func (s *Service) GetSearchFacets(ctx context.Context, tx pgx.Tx, state string) (SearchFacets, error) {
	facets, err := s.repo.ListSearchFacets(ctx, tx, state)
	if err != nil {
		return facets, err
	}
	if len(facets.Ownership) == 0 && len(facets.CourseLevel) == 0 && len(facets.States) == 0 {
		s.noteEmptyPublicRead(ctx, tx, "/api/colleges/facets")
	}
	return facets, nil
}

// ListCourseDefinitions returns the active platform-owned course taxonomy
// (migration 086). This is the single vocabulary every course picker reads — the
// college console's add-course form, the apply wizard's labels, the student
// preference cascade and the search filters — so none of them can drift from each
// other or invent a spelling.
//
// Cached in Valkey for publicAggCacheTTL: it is a reference list that changes
// only when a Super Admin edits the catalog, and it is read on nearly every
// public page load. The cache key is version-free on purpose — a taxonomy edit
// invalidates within one minute, which is the same staleness the client already
// accepts for every other cached aggregate, and it is a server-trusted
// configuration list rather than anything consent- or money-bearing.
func (s *Service) ListCourseDefinitions(ctx context.Context, tx pgx.Tx) ([]CourseDefinition, error) {
	const key = "catalog:public:course-definitions"
	if cached, ok := s.cacheGet(ctx, key); ok {
		var defs []CourseDefinition
		if json.Unmarshal([]byte(cached), &defs) == nil {
			return defs, nil
		}
	}
	defs, err := s.repo.ListCourseDefinitions(ctx, tx, true)
	if err != nil {
		return defs, err
	}
	s.cacheSet(ctx, key, defs)
	return defs, nil
}

// RecordCollegeView records one profile view for the analytics counter. The
// helper is a no-op if it fails (view tracking must never block the public
// profile render). A viewer counts once per college per day.
func (s *Service) RecordCollegeView(ctx context.Context, tx pgx.Tx, collegeID, viewerEmail string) {
	_ = s.repo.RecordCollegeView(ctx, tx, collegeID, viewerEmail)
}

// PostReview creates a student review of a college (reference ReviewForm
// L1072–1078). Eligibility: the student must hold at least one application at
// the college (any status). Sandbox parity: the review is auto-approved
// (documented gap vs. a moderation-first flow — matches the reference).
func (s *Service) PostReview(ctx context.Context, tx pgx.Tx, studentEmail, collegeID string, ratings map[string]int, text string) (*ReviewDetail, error) {
	keys := []string{"academics", "faculty", "infrastructure", "hostel", "food", "placement", "campusLife", "value"}
	for _, k := range keys {
		v, ok := ratings[k]
		if !ok || v < 1 || v > 5 {
			return nil, phttp.NewBadRequest("ratings must include " + k + " between 1 and 5")
		}
	}
	eligible, err := s.repo.StudentHasApplication(ctx, tx, studentEmail, collegeID)
	if err != nil {
		return nil, err
	}
	if !eligible {
		return nil, phttp.NewForbidden("only students with an application at this college can review it")
	}
	return s.repo.InsertReview(ctx, tx, studentEmail, collegeID, ratings, text)
}
