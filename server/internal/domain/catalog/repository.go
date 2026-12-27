// Package catalog — repository layer.
// SQL queries for catalog.colleges, courses, and fees.
// Uses the pgx.Tx from the RLS middleware context.
// RLS enforces: only partner_status='verified' colleges are visible publicly (db-schema.md §11.2).
package catalog

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

var ErrNotFound = errors.New("catalog: not found")

// Repository handles all SQL for the catalog domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// CollegeCard is the lightweight DTO returned by the search/list endpoint.
// The Phase C social-proof metrics (applications_30d, views_30d,
// courses_count, has_open_drive) are hydrated from the SECURITY DEFINER
// aggregate platform.fn_public_college_metrics (migration 023).
type CollegeCard struct {
	ID              string `json:"id"`
	SEOSlug         string `json:"seo_slug"`
	Name            string `json:"name"`
	ShortName       string `json:"short_name"`
	City            string `json:"city"`
	District        string `json:"district,omitempty"`
	State           string `json:"state"`
	Ownership       string `json:"ownership"`
	InstitutionType string `json:"institution_type"`
	// V4.0 §13 (migration 097): drives the card CTA variant — a Verified
	// Partner can apply online; an Information Listing offers guidance only.
	ListingType     string    `json:"listing_type"`
	IsPublished     bool      `json:"is_published"`
	Rating          float64   `json:"rating"`
	ReviewsCount    int       `json:"reviews_count"`
	Score           int       `json:"score"`
	Sponsored       bool      `json:"sponsored"`
	MinTuition      *float64  `json:"min_tuition,omitempty"`
	Applications30d int       `json:"applications_30d"`
	Views30d        int       `json:"views_30d"`
	CoursesCount    int       `json:"courses_count"`
	HasOpenDrive    bool      `json:"has_open_drive"`
	Naac            string    `json:"naac,omitempty"`
	ImageURL        string    `json:"image_url,omitempty"`
	LogoURL         string    `json:"logo_url,omitempty"`
	UpdatedAt       time.Time `json:"updated_at"`
}

// SitemapEntry is the minimal, public-only shape used by the web application
// to build the canonical college sitemap. It deliberately carries no profile
// or student data.
type SitemapEntry struct {
	SEOSlug   string    `json:"seo_slug"`
	UpdatedAt time.Time `json:"updated_at"`
}

// PlatformStats mirrors platform.fn_public_platform_stats() — the landing page
// trust-strip aggregates (migrations 028/063, extended by 090). Aggregate counts
// only, never row data. CareerPartners counts system.landing_partners rows with
// kind='career' so the hero figure matches the Career Partners rail (049).
type PlatformStats struct {
	VerifiedColleges int `json:"verified_colleges"`
	Students         int `json:"students"`
	Courses          int `json:"courses"`
	Applications     int `json:"applications"`
	CareerPartners   int `json:"career_partners"`
}

// CategoryCount is one institution-type bucket for the landing page
// "Explore by Category" tiles (real categories present in verified data).
// CategoryCount is one admin-authored category and its verified-college count
// (migration 074). `category` keeps the display NAME for backward compatibility
// with the pre-074 ISR payload; slug/icon/color are additive.
type CategoryCount struct {
	ID       string `json:"id"`
	Category string `json:"category"`
	Slug     string `json:"slug"`
	Icon     string `json:"icon"`
	Color    string `json:"color,omitempty"`
	Count    int    `json:"count"`
}

// CategoryRef is a category reference on the college portal payload (the
// profile editor's Categories card reads it; migration 074).
type CategoryRef struct {
	ID   string `json:"id"`
	Slug string `json:"slug"`
	Name string `json:"name"`
	Icon string `json:"icon"`
}

// SearchFacetCount is one option-count bucket for the search sidebar (redesign
// §6.1f). Real counts over verified colleges only — never fabricated (AGENTS.md
// §3.4 / §3.6).
type SearchFacetCount struct {
	Value string `json:"value"`
	Count int    `json:"count"`
}

// SearchFacets bundles the sidebar option counts (Ownership + Course level)
// from migration 030's SECURITY DEFINER aggregate. Ownership counts are the raw
// DB c.ownership values (Government / Private / …) which the client maps onto
// the image's enum labels; institution-type counts for "Popular streams" come
// from the existing /colleges/categories endpoint. States are the distinct
// verified-college states, so the landing/search location selector no longer
// needs to fetch 100 full college cards just to build its options.
//
// Degree and Branch (migration 086) are the two new groups. They exist because
// the free-text catalog could not support them honestly: there was no single
// spelling of "Computer Science" a filter could match on.
type SearchFacets struct {
	Ownership   []SearchFacetCount `json:"ownership"`
	CourseLevel []SearchFacetCount `json:"course_level"`
	Discipline  []SearchFacetCount `json:"discipline"`
	Degree      []SearchFacetCount `json:"degree"`
	Branch      []SearchFacetCount `json:"branch"`
	States      []SearchFacetCount `json:"states"`
	Districts   []SearchFacetCount `json:"districts"`
}

// SearchFilters holds the query parameters for college search.
// Mirrors the reference SearchPage filters (lines 948–991).
type SearchFilters struct {
	Query     string
	State     string
	District  string
	Ownership string
	Type      string
	Category  string
	Sort      string
	Hostel    bool
	OpenOnly  bool
	AvailOnly bool
	MaxFee    int
	MinFee    int
	// CourseLevel, Degree and Branch are the taxonomy filters (migration 086).
	// All three are exact matches against catalog.course_definitions — a
	// platform-owned value — so a filter and its sidebar count cannot disagree
	// and no typo can silently produce a different result set.
	CourseLevel string
	Discipline  string
	Degree      string
	Branch      string
	Limit       int
	Offset      int
}

// NormalizeSearchFilters clamps limit to 1..100 (default 100) and offset >= 0.
func NormalizeSearchFilters(f SearchFilters) SearchFilters {
	if f.Limit <= 0 || f.Limit > 100 {
		f.Limit = 100
	}
	if f.Offset < 0 {
		f.Offset = 0
	}
	return f
}

// BuildSearchWhere returns the WHERE clause (leading " WHERE ") and its
// positional args. Shared by the page query and the total-count query so both
// apply identical filters. Defense-in-depth: explicitly filters is_published in
// addition to RLS (colleges_public_read, §11.2; migration 097 makes the
// generated is_published column the single public predicate for both listing
// types). The table owner bypasses RLS unless FORCE ROW LEVEL SECURITY is set,
// so this WHERE clause is the authoritative filter. A verified_partner is
// published at 100% completion; an information_listing when an admin publishes
// the curated record (V4.0 §0.0 §13).
func BuildSearchWhere(f SearchFilters) (string, []interface{}) {
	query := " WHERE c.deleted_at IS NULL AND c.is_published"
	args := []interface{}{}
	argIdx := 1

	// Text search across name, city, district, state.
	if f.Query != "" {
		query += fmt.Sprintf(" AND (name ILIKE $%d OR city ILIKE $%d OR coalesce(district, '') ILIKE $%d OR state ILIKE $%d)", argIdx, argIdx, argIdx, argIdx)
		args = append(args, "%"+f.Query+"%")
		argIdx++
	}
	if f.State != "" {
		query += fmt.Sprintf(" AND state = $%d", argIdx)
		args = append(args, f.State)
		argIdx++
	}
	if f.District != "" {
		query += fmt.Sprintf(" AND (district = $%d OR ((district IS NULL OR district = '') AND city = $%d))", argIdx, argIdx+1)
		args = append(args, f.District, f.District)
		argIdx += 2
	}
	if f.Ownership != "" {
		query += fmt.Sprintf(" AND ownership = $%d", argIdx)
		args = append(args, f.Ownership)
		argIdx++
	}
	if f.Type != "" {
		// Legacy URL filter (?institutionType=) — matches the derived primary
		// category mirror on catalog.colleges.
		query += fmt.Sprintf(" AND institution_type = $%d", argIdx)
		args = append(args, f.Type)
		argIdx++
	}
	if f.Category != "" {
		// Taxonomy filter (?category=<slug>), migration 074 — a semi-join on the
		// membership table so a college matches any of its categories, not only
		// its primary. Text equality cannot express multi-label membership.
		query += fmt.Sprintf(` AND EXISTS (
			SELECT 1 FROM catalog.college_category_links l
			JOIN system.college_categories cc ON cc.id = l.category_id
			WHERE l.college_id = c.id AND cc.slug = $%d)`, argIdx)
		args = append(args, f.Category)
		argIdx++
	}
	if f.MaxFee > 0 {
		query += fmt.Sprintf(" AND (min_tuition IS NULL OR min_tuition <= $%d)", argIdx)
		args = append(args, f.MaxFee)
		argIdx++
	}
	if f.MinFee > 0 {
		query += fmt.Sprintf(" AND (min_tuition IS NULL OR min_tuition >= $%d)", argIdx)
		args = append(args, f.MinFee)
		argIdx++
	}
	// Course level (search redesign §6.1f "Course level" group). Classifies a
	// college by the level of the definitions its offerings point at — a
	// platform-owned value (migration 086), never a regex over college-typed
	// text. The facets endpoint groups the SAME d.level, and because both sides
	// use "offers at least one course at this level", the count badge and the
	// result set cannot disagree. The old four-way CASE over co.degree is gone:
	// "btech"/"B tech"/"BTech" used to split one college across buckets.
	if f.CourseLevel != "" {
		query += fmt.Sprintf(` AND EXISTS (SELECT 1 FROM catalog.courses co_lvl
			JOIN catalog.course_definitions d ON d.id = co_lvl.course_definition_id
			WHERE co_lvl.college_id = c.id AND NOT co_lvl.archived AND d.level = $%d)`, argIdx)
		args = append(args, f.CourseLevel)
		argIdx++
	}
	// Degree + branch (migration 086). Exact equality against the taxonomy — the
	// filters the free-text catalog could never offer honestly. An unknown value
	// simply matches no college (empty result set), never an error: the values
	// come from the client's own facet list, so a stale deep link is a UX edge
	// case, not a server fault.
	if f.Discipline != "" {
		query += fmt.Sprintf(` AND EXISTS (SELECT 1 FROM catalog.courses co_dis
			JOIN catalog.course_definitions d ON d.id = co_dis.course_definition_id
			WHERE co_dis.college_id = c.id AND NOT co_dis.archived AND d.discipline = $%d)`, argIdx)
		args = append(args, f.Discipline)
		argIdx++
	}
	if f.Degree != "" {
		query += fmt.Sprintf(` AND EXISTS (SELECT 1 FROM catalog.courses co_deg
			JOIN catalog.course_definitions d ON d.id = co_deg.course_definition_id
			WHERE co_deg.college_id = c.id AND NOT co_deg.archived AND d.degree = $%d)`, argIdx)
		args = append(args, f.Degree)
		argIdx++
	}
	if f.Branch != "" {
		query += fmt.Sprintf(` AND EXISTS (SELECT 1 FROM catalog.courses co_br
			JOIN catalog.course_definitions d ON d.id = co_br.course_definition_id
			WHERE co_br.college_id = c.id AND NOT co_br.archived AND d.branch = $%d)`, argIdx)
		args = append(args, f.Branch)
		argIdx++
	}
	// Reference search checkboxes (L1002): hostel available / admission open /
	// seats available — implemented as EXISTS subqueries on the 1:1/N:1 tables.
	if f.Hostel {
		query += ` AND EXISTS (SELECT 1 FROM catalog.college_infra ci
			WHERE ci.college_id = c.id AND (ci.hostel_boys OR ci.hostel_girls))`
	}
	if f.OpenOnly {
		query += ` AND EXISTS (SELECT 1 FROM catalog.courses co2
			WHERE co2.college_id = c.id AND NOT co2.archived AND co2.admission_open)`
	}
	if f.AvailOnly {
		query += ` AND EXISTS (SELECT 1 FROM catalog.courses co3
			WHERE co3.college_id = c.id AND NOT co3.archived
			AND co3.seats_remaining > 0)`
	}
	return query, args
}

// SearchOrderBy returns the ORDER BY clause for the requested sort — sponsored
// first as disclosed paid placements (trust rule §12.3), then by the chosen
// sort within sponsored/non-sponsored groups.
func SearchOrderBy(sortKey string) string {
	switch sortKey {
	case "rating":
		return " ORDER BY sponsored DESC, rating DESC, name ASC"
	case "fees_low":
		return " ORDER BY sponsored DESC, min_tuition ASC NULLS LAST, name ASC"
	case "fees_high":
		return " ORDER BY sponsored DESC, min_tuition DESC NULLS LAST, name ASC"
	case "score":
		return " ORDER BY sponsored DESC, score DESC, name ASC"
	case "placement":
		return ` ORDER BY sponsored DESC, (
			SELECT cp.percentage FROM catalog.college_placement cp
			WHERE cp.college_id = c.id) DESC NULLS LAST, name ASC`
	default: // relevance
		return " ORDER BY sponsored DESC, rating DESC, name ASC"
	}
}

// SearchColleges returns published colleges (both V4 listing types) matching
// the given filters, plus the total count matching the same filters before
// LIMIT/OFFSET. RLS policy colleges_public_read (§11.2) and the explicit
// is_published filter both follow migration 097: a verified_partner is public
// at 100% completion, an information_listing when an admin publishes it.
func (r *Repository) SearchColleges(ctx context.Context, tx pgx.Tx, f SearchFilters) ([]CollegeCard, int, error) {
	f = NormalizeSearchFilters(f)
	where, args := BuildSearchWhere(f)

	var total int
	if err := tx.QueryRow(ctx, "SELECT COUNT(*) FROM catalog.colleges c"+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// min_tuition is a denormalized column maintained by trigger (db-schema.md §12.4).
	// naac is joined from catalog.college_legal (optional 1:1, DISTINCT-safe via
	// LEFT JOIN on the PK) — the home page shows a real NAAC grade pill per card.
	query := `SELECT c.id, coalesce(c.seo_slug, ''), c.name, coalesce(c.short_name, ''), c.city, coalesce(c.district, ''), c.state,
	                c.ownership, c.institution_type, c.listing_type::text, c.is_published,
	                c.rating, c.reviews_count,
	                c.score, c.sponsored, c.min_tuition, coalesce(l.naac, ''),
	                coalesce(c.image_url, ''), coalesce(c.logo_url, ''), c.updated_at
	         FROM catalog.colleges c
	         LEFT JOIN catalog.college_legal l ON l.college_id = c.id` + where + SearchOrderBy(f.Sort)

	argIdx := len(args) + 1
	query += fmt.Sprintf(" LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
	args = append(args, f.Limit, f.Offset)

	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var cards []CollegeCard
	for rows.Next() {
		var c CollegeCard
		if err := rows.Scan(&c.ID, &c.SEOSlug, &c.Name, &c.ShortName, &c.City, &c.District, &c.State,
			&c.Ownership, &c.InstitutionType, &c.ListingType, &c.IsPublished,
			&c.Rating, &c.ReviewsCount,
			&c.Score, &c.Sponsored, &c.MinTuition, &c.Naac, &c.ImageURL, &c.LogoURL, &c.UpdatedAt); err != nil {
			return nil, 0, err
		}
		cards = append(cards, c)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	if err := r.hydrateCardMetrics(ctx, tx, cards); err != nil {
		return nil, 0, err
	}
	return cards, total, nil
}

// hydrateCardMetrics fills the Phase C social-proof aggregates
// (applications_30d, views_30d, courses_count, has_open_drive) from the
// SECURITY DEFINER function platform.fn_public_college_metrics (migration 023).
// The fn bypasses FORCE-RLS on purpose: these are public aggregate counts, not
// row data (db-schema.md §11.2 / AGENTS.md §3.4).
func (r *Repository) hydrateCardMetrics(ctx context.Context, tx pgx.Tx, cards []CollegeCard) error {
	if len(cards) == 0 {
		return nil
	}
	ids := make([]string, len(cards))
	for i, c := range cards {
		ids[i] = c.ID
	}
	rows, err := tx.Query(ctx, `
		SELECT college_id::text, applications_30d, views_30d, courses_count, has_open_drive
		FROM platform.fn_public_college_metrics($1::uuid[])`, ids)
	if err != nil {
		return err
	}
	defer rows.Close()
	byID := make(map[string]*CollegeCard, len(cards))
	for i := range cards {
		byID[cards[i].ID] = &cards[i]
	}
	for rows.Next() {
		var id string
		var apps, views, courses int64
		var openDrive bool
		if err := rows.Scan(&id, &apps, &views, &courses, &openDrive); err != nil {
			return err
		}
		if c, ok := byID[id]; ok {
			c.Applications30d = int(apps)
			c.Views30d = int(views)
			c.CoursesCount = int(courses)
			c.HasOpenDrive = openDrive
		}
	}
	return rows.Err()
}

// ListColleges returns verified colleges for the landing page "Popular colleges" section.
// Mirrors the reference's featured = db.colleges.filter(c => c.partnerStatus === "verified").slice(0, 4).
func (r *Repository) ListColleges(ctx context.Context, tx pgx.Tx, limit int) ([]CollegeCard, error) {
	cards, _, err := r.SearchColleges(ctx, tx, SearchFilters{Limit: limit})
	return cards, err
}

// ListSitemapEntries returns every published public college — both listing
// types. The explicit filter mirrors SearchColleges so unpublished records can
// never enter a crawler-facing sitemap.
func (r *Repository) ListSitemapEntries(ctx context.Context, tx pgx.Tx) ([]SitemapEntry, error) {
	rows, err := tx.Query(ctx, `
		SELECT seo_slug, updated_at
		FROM catalog.colleges
		WHERE deleted_at IS NULL AND is_published
		ORDER BY seo_slug ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	entries := make([]SitemapEntry, 0)
	for rows.Next() {
		var entry SitemapEntry
		if err := rows.Scan(&entry.SEOSlug, &entry.UpdatedAt); err != nil {
			return nil, err
		}
		entries = append(entries, entry)
	}
	return entries, rows.Err()
}

// ListPlatformStats returns the landing-page trust aggregates (verified
// colleges / students / courses / applications / career partners) from the
// SECURITY DEFINER function platform.fn_public_platform_stats() (migrations
// 028/063, extended by 090). The fn bypasses FORCE-RLS to return aggregate
// counts only — never row data (db-schema.md §11.2 / AGENTS.md §3.4).
func (r *Repository) ListPlatformStats(ctx context.Context, tx pgx.Tx) (PlatformStats, error) {
	var s PlatformStats
	err := tx.QueryRow(ctx, `
		SELECT verified_colleges, students, courses, applications, career_partners
		FROM platform.fn_public_platform_stats()`).
		Scan(&s.VerifiedColleges, &s.Students, &s.Courses, &s.Applications, &s.CareerPartners)
	return s, err
}

// ListCategoryCounts returns every active admin-authored category with its
// verified-college count (migration 074). Categories with zero colleges are
// returned too, so pickers can list the full taxonomy; the landing/style rails
// simply render a 0-count tile. The verified + not-deleted + completed filter
// lives in the LEFT JOIN so the trust rules stay enforced (trust rule §12.2).
func (r *Repository) ListCategoryCounts(ctx context.Context, tx pgx.Tx) ([]CategoryCount, error) {
	rows, err := tx.Query(ctx, `
		SELECT cc.id::text, cc.name, cc.slug, cc.icon, COALESCE(cc.color, ''),
		       COUNT(c.id) FILTER (WHERE c.id IS NOT NULL)
		FROM system.college_categories cc
		LEFT JOIN catalog.college_category_links l ON l.category_id = cc.id
		LEFT JOIN catalog.colleges c ON c.id = l.college_id
		  AND c.deleted_at IS NULL AND c.is_published
		WHERE cc.active
		GROUP BY cc.id, cc.name, cc.slug, cc.icon, cc.color, cc.sort_order
		ORDER BY cc.sort_order ASC, cc.name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	cats := make([]CategoryCount, 0)
	for rows.Next() {
		var c CategoryCount
		if err := rows.Scan(&c.ID, &c.Category, &c.Slug, &c.Icon, &c.Color, &c.Count); err != nil {
			return nil, err
		}
		cats = append(cats, c)
	}
	return cats, rows.Err()
}

// ListSearchFacets returns the search-sidebar option counts (redesign §6.1f):
// verified-college counts grouped by raw ownership, course level (ug/pg/
// diploma/phd) and — since migration 086 — by degree and branch. Backed by the
// SECURITY DEFINER aggregate platform.fn_public_search_facets(p_group)
// (migrations 030/086), which bypasses FORCE-RLS to return aggregate counts only
// — never row data (db-schema.md §11.2 / AGENTS.md §3.4).
//
// 086 rewrote that function so each level/degree/branch is counted
// INDEPENDENTLY (COUNT(DISTINCT college) per value) instead of filing each
// college into exactly one bucket. That is what makes a count badge equal the
// length of the result set the matching filter returns: a college offering both
// B.Tech and M.Tech is counted under both "ug" and "pg", and matches both
// filters. Under the old one-bucket-per-college aggregation the badge said 2 and
// the click returned 3 — the search conflict this whole change exists to remove.
// ListSearchBranches returns branch counts scoped to one degree (” = all), the
// department level of the Discipline → Degree → Department cascade (migration
// 106). It counts from the same definition column the filter compares against.
// ListSearchDisciplines counts published colleges per discipline (migration
// 109). The discipline filter in SearchColleges reads the same column, so the
// badge and the click agree.
func (r *Repository) ListSearchDisciplines(ctx context.Context, tx pgx.Tx) ([]SearchFacetCount, error) {
	rows, err := tx.Query(ctx, `SELECT value, count FROM platform.fn_public_search_disciplines()`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SearchFacetCount{}
	for rows.Next() {
		var c SearchFacetCount
		if err := rows.Scan(&c.Value, &c.Count); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// ListSearchDegrees scopes the degree facet to one discipline (” = all).
func (r *Repository) ListSearchDegrees(ctx context.Context, tx pgx.Tx, discipline string) ([]SearchFacetCount, error) {
	rows, err := tx.Query(ctx, `SELECT value, count FROM platform.fn_public_search_degrees($1)`, discipline)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SearchFacetCount{}
	for rows.Next() {
		var c SearchFacetCount
		if err := rows.Scan(&c.Value, &c.Count); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) ListSearchBranches(ctx context.Context, tx pgx.Tx, degree string) ([]SearchFacetCount, error) {
	rows, err := tx.Query(ctx, `SELECT value, count FROM platform.fn_public_search_branches($1)`, degree)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SearchFacetCount{}
	for rows.Next() {
		var c SearchFacetCount
		if err := rows.Scan(&c.Value, &c.Count); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) ListSearchFacets(ctx context.Context, tx pgx.Tx, state string) (SearchFacets, error) {
	var f SearchFacets
	for _, group := range []struct {
		key string
		dst *[]SearchFacetCount
	}{
		{"ownership", &f.Ownership},
		{"course_level", &f.CourseLevel},
		{"degree", &f.Degree},
		{"branch", &f.Branch},
	} {
		rows, err := tx.Query(ctx, `SELECT value, count
			FROM platform.fn_public_search_facets($1)`, group.key)
		if err != nil {
			return f, err
		}
		for rows.Next() {
			var c SearchFacetCount
			if err := rows.Scan(&c.Value, &c.Count); err != nil {
				rows.Close()
				return f, err
			}
			*group.dst = append(*group.dst, c)
		}
		if err := rows.Err(); err != nil {
			rows.Close()
			return f, err
		}
		rows.Close()
	}

	// States are a plain GROUP BY, so they run directly against the published
	// set (same is_published filter as ListCategoryCounts and SearchColleges,
	// migration 097) rather than the SECURITY DEFINER aggregate. Empty states
	// are excluded so the selector never shows a blank option.
	rows, err := tx.Query(ctx, `
		SELECT state, COUNT(*)
		FROM catalog.colleges
		WHERE deleted_at IS NULL AND is_published AND state <> ''
		GROUP BY state
		ORDER BY COUNT(*) DESC, state ASC`)
	if err != nil {
		return f, err
	}
	defer rows.Close()
	for rows.Next() {
		var c SearchFacetCount
		if err := rows.Scan(&c.Value, &c.Count); err != nil {
			return f, err
		}
		f.States = append(f.States, c)
	}
	if err := rows.Err(); err != nil {
		return f, err
	}
	rows.Close()

	// Districts are a plain GROUP BY too, scoped to the selected state when one
	// is passed (the sidebar's cascading district dropdown). Rows with an empty
	// district fall back to their city, matching the search filter's behavior,
	// so a filter and its count badge can never disagree.
	dq := `
		SELECT COALESCE(NULLIF(district, ''), city) AS district, COUNT(*)
		FROM catalog.colleges
		WHERE deleted_at IS NULL AND is_published AND city <> ''`
	dargs := []interface{}{}
	if state != "" {
		dq += " AND state = $1"
		dargs = append(dargs, state)
	}
	dq += " GROUP BY 1 ORDER BY COUNT(*) DESC, district ASC"
	rows, err = tx.Query(ctx, dq, dargs...)
	if err != nil {
		return f, err
	}
	defer rows.Close()
	for rows.Next() {
		var c SearchFacetCount
		if err := rows.Scan(&c.Value, &c.Count); err != nil {
			return f, err
		}
		f.Districts = append(f.Districts, c)
	}
	if err := rows.Err(); err != nil {
		return f, err
	}
	return f, nil
}

// GetCollegeByID returns the full read-side profile of one verified college.
// The identifier can be the legacy UUID or the canonical SEO slug, so existing
// saved links remain valid while crawler-facing URLs stay human-readable.
// It is the backend for GET /colleges/:id. Defense-in-depth: the base query
// filters partner_status='verified' in addition to the RLS colleges_public_read
// policy (trust rule §12.2), so a non-verified or missing id returns ErrNotFound.
// All extension tables are optional 1:1 rows — a missing row yields a nil pointer
// (omitted from JSON) / empty slice, never a hard error. This mirrors the
// reference's read-side CollegeProfile.
func (r *Repository) GetCollegeByID(ctx context.Context, tx pgx.Tx, id string) (*CollegeDetail, error) {
	// ── Base college (authoritative verified filter). ──
	var d CollegeDetail
	var est *int
	var minTuition *float64
	var students *int
	err := tx.QueryRow(ctx, `SELECT id::text, coalesce(seo_slug,''), college_code, name, coalesce(short_name,''),
		institution_type, ownership::text, state, city, coalesce(district,''), coalesce(locality,''),
		coalesce(pin,''), coalesce(address,''), coalesce(website,''), coalesce(official_email,''),
		coalesce(official_phone,''), coalesce(alt_phone,''), established_year, partner_status::text,
		listing_type::text, is_published,
		rating, reviews_count, score, completion_percent, sponsored, min_tuition, startup_flags, career_flags,
		industry_flags, coalesce(panorama_scenes, ARRAY[]::text[]), coalesce(scholarships,''),
		coalesce(correction_note,''),
		coalesce(description,''), students_count, coalesce(image_url,''), coalesce(logo_url,''),
		coalesce(linkedin_url,''), coalesce(twitter_url,''), coalesce(instagram_url,''),
		coalesce(youtube_url,''), coalesce(facebook_url,''), updated_at,
		coalesce(street_view_embed_url,''), coalesce(street_view_pano_id,''),
		street_view_heading, street_view_pitch, campus_latitude, campus_longitude
		FROM catalog.colleges
		WHERE deleted_at IS NULL AND is_published AND (id::text=$1 OR seo_slug=$1)`, id).
		Scan(&d.ID, &d.SEOSlug, &d.CollegeCode, &d.Name, &d.ShortName,
			&d.InstitutionType, &d.Ownership, &d.State, &d.City, &d.District, &d.Locality,
			&d.Pin, &d.Address, &d.Website, &d.OfficialEmail,
			&d.OfficialPhone, &d.AltPhone, &est, &d.PartnerStatus,
			&d.ListingType, &d.IsPublished,
			&d.Rating, &d.ReviewsCount, &d.Score, &d.ProfileCompletion, &d.Sponsored, &minTuition, &d.StartupFlags,
			&d.CareerFlags, &d.IndustryFlags, &d.PanoramaScenes, &d.Scholarships, &d.CorrectionNote,
			&d.Description, &students, &d.ImageURL, &d.LogoURL,
			&d.LinkedInURL, &d.TwitterURL, &d.InstagramURL, &d.YouTubeURL, &d.FacebookURL, &d.UpdatedAt,
			&d.StreetViewEmbedURL, &d.StreetViewPanoID,
			&d.StreetViewHeading, &d.StreetViewPitch, &d.CampusLatitude, &d.CampusLongitude)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	d.EstablishedYear = est
	d.MinTuition = minTuition
	d.StudentsCount = students

	if err := r.loadCollegeExtensions(ctx, tx, d.ID, &d, false); err != nil {
		return nil, err
	}
	if err := r.hydrateDetailMetrics(ctx, tx, &d); err != nil {
		return nil, err
	}

	return &d, nil
}

// hydrateDetailMetrics fills the Phase C public social-proof aggregates on a
// CollegeDetail from platform.fn_public_college_metric (migration 023). The
// fn only returns rows for verified colleges — a non-verified college's own
// portal view simply gets zeros here (its real numbers live in the portal
// analytics endpoint).
func (r *Repository) hydrateDetailMetrics(ctx context.Context, tx pgx.Tx, d *CollegeDetail) error {
	var apps, views, courses int64
	var openDrive bool
	err := tx.QueryRow(ctx, `
		SELECT applications_30d, views_30d, courses_count, has_open_drive
		FROM platform.fn_public_college_metric($1::uuid)`, d.ID).
		Scan(&apps, &views, &courses, &openDrive)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // not verified — leave zeros
		}
		return err
	}
	d.Applications30d = int(apps)
	d.Views30d = int(views)
	d.CoursesCount = int(courses)
	d.HasOpenDrive = openDrive
	return nil
}

// GetCollegeByIDAnyStatus returns the full profile of a single college without
// the partner_status='verified' filter. Used ONLY by the college's own portal
// (college-role, RLS-scoped to app.current_college_id), so a draft/under-review
// college can render its own portal while still being hidden from public search.
// Mirrors GetCollegeByID but drops the verified WHERE clause (db-schema.md §11.2:
// colleges_own scopes reads to the caller's own college).
func (r *Repository) GetCollegeByIDAnyStatus(ctx context.Context, tx pgx.Tx, id string) (*CollegeDetail, error) {
	var d CollegeDetail
	var est *int
	var minTuition *float64
	var students *int
	err := tx.QueryRow(ctx, `SELECT id::text, coalesce(seo_slug,''), college_code, name, coalesce(short_name,''),
		institution_type, ownership::text, state, city, coalesce(district,''), coalesce(locality,''),
		coalesce(pin,''), coalesce(address,''), coalesce(website,''), coalesce(official_email,''),
		coalesce(official_phone,''), coalesce(alt_phone,''), established_year, partner_status::text,
		listing_type::text, is_published,
		rating, reviews_count, score, completion_percent, sponsored, min_tuition, startup_flags, career_flags,
		industry_flags, coalesce(panorama_scenes, ARRAY[]::text[]), coalesce(scholarships,''),
		coalesce(correction_note,''), coalesce(suspend_reason,''),
		coalesce(description,''), students_count, coalesce(image_url,''), coalesce(logo_url,''),
		coalesce(linkedin_url,''), coalesce(twitter_url,''), coalesce(instagram_url,''),
		coalesce(youtube_url,''), coalesce(facebook_url,''), updated_at,
		coalesce(street_view_embed_url,''), coalesce(street_view_pano_id,''),
		street_view_heading, street_view_pitch, campus_latitude, campus_longitude
		FROM catalog.colleges
		WHERE deleted_at IS NULL AND id=$1`, id).
		Scan(&d.ID, &d.SEOSlug, &d.CollegeCode, &d.Name, &d.ShortName,
			&d.InstitutionType, &d.Ownership, &d.State, &d.City, &d.District, &d.Locality,
			&d.Pin, &d.Address, &d.Website, &d.OfficialEmail,
			&d.OfficialPhone, &d.AltPhone, &est, &d.PartnerStatus,
			&d.ListingType, &d.IsPublished,
			&d.Rating, &d.ReviewsCount, &d.Score, &d.ProfileCompletion, &d.Sponsored, &minTuition, &d.StartupFlags,
			&d.CareerFlags, &d.IndustryFlags, &d.PanoramaScenes, &d.Scholarships, &d.CorrectionNote,
			&d.SuspendReason, &d.Description, &students, &d.ImageURL, &d.LogoURL,
			&d.LinkedInURL, &d.TwitterURL, &d.InstagramURL, &d.YouTubeURL, &d.FacebookURL, &d.UpdatedAt,
			&d.StreetViewEmbedURL, &d.StreetViewPanoID,
			&d.StreetViewHeading, &d.StreetViewPitch, &d.CampusLatitude, &d.CampusLongitude)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	d.EstablishedYear = est
	d.MinTuition = minTuition
	d.StudentsCount = students

	if err := r.loadCollegeExtensions(ctx, tx, d.ID, &d, true); err != nil {
		return nil, err
	}
	if err := r.hydrateDetailMetrics(ctx, tx, &d); err != nil {
		return nil, err
	}

	return &d, nil
}

// ListCollegeCompletionDetails bulk-loads only the fields consumed by
// PortalService.ComputeCompletion. It keeps that service as the single owner
// of the 13-check formula while avoiding one full portal graph per admin row.
func (r *Repository) ListCollegeCompletionDetails(ctx context.Context, tx pgx.Tx, ids []string) (map[string]*CollegeDetail, error) {
	out := make(map[string]*CollegeDetail, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := tx.Query(ctx, `
		SELECT c.id::text, c.name, c.institution_type, c.ownership::text,
		       c.established_year, c.state, c.city, COALESCE(c.address,''), c.completion_percent,
		       c.startup_flags, c.career_flags, COALESCE(c.logo_url,''), COALESCE(c.image_url,''),
		       l.college_id IS NOT NULL, COALESCE(l.aishe,''), COALESCE(l.ugc,''),
		       COALESCE(l.naac,''), COALESCE(l.aicte,''),
		       rep.college_id IS NOT NULL, COALESCE(rep.name,''),
		       infra.college_id IS NOT NULL, COALESCE(infra.library,false),
		       COALESCE(infra.wifi,false), COALESCE(infra.hostel_boys,false),
		       EXISTS (SELECT 1 FROM catalog.courses course WHERE course.college_id = c.id),
		       adm.college_id IS NOT NULL, COALESCE(adm.eligibility,''),
		       place.college_id IS NOT NULL, place.avg_package,
		       hostel.college_id IS NOT NULL, food.college_id IS NOT NULL
		FROM catalog.colleges c
		LEFT JOIN catalog.college_legal l ON l.college_id = c.id
		LEFT JOIN catalog.college_representative rep ON rep.college_id = c.id
		LEFT JOIN catalog.college_infra infra ON infra.college_id = c.id
		LEFT JOIN catalog.college_admission adm ON adm.college_id = c.id
		LEFT JOIN catalog.college_placement place ON place.college_id = c.id
		LEFT JOIN catalog.college_hostel hostel ON hostel.college_id = c.id
		LEFT JOIN catalog.college_food food ON food.college_id = c.id
		WHERE c.deleted_at IS NULL AND c.id = ANY($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var (
			d                                      CollegeDetail
			est                                    *int
			legalExists, repExists, infraExists    bool
			admissionExists, placementExists       bool
			hostelExists, foodExists, courseExists bool
			legal                                  CollegeLegal
			representative                         CollegeRepresentative
			infra                                  CollegeInfra
			admission                              CollegeAdmission
			avgPackage                             *float64
		)
		if err := rows.Scan(
			&d.ID, &d.Name, &d.InstitutionType, &d.Ownership, &est,
			&d.State, &d.City, &d.Address, &d.ProfileCompletion, &d.StartupFlags, &d.CareerFlags,
			&d.LogoURL, &d.ImageURL,
			&legalExists, &legal.Aishe, &legal.UGC, &legal.NAAC, &legal.AICTE,
			&repExists, &representative.Name,
			&infraExists, &infra.Library, &infra.Wifi, &infra.HostelBoys,
			&courseExists,
			&admissionExists, &admission.Eligibility,
			&placementExists, &avgPackage,
			&hostelExists, &foodExists,
		); err != nil {
			return nil, err
		}
		d.EstablishedYear = est
		if legalExists {
			d.Legal = &legal
		}
		if repExists {
			d.Representative = &representative
		}
		if infraExists {
			d.Infra = &infra
		}
		if courseExists {
			d.Courses = make([]CourseDetail, 1)
		}
		if admissionExists {
			d.Admission = &admission
		}
		if placementExists {
			d.Placement = &CollegePlacement{AvgPackage: avgPackage}
		}
		if hostelExists {
			d.Hostel = &CollegeHostel{}
		}
		if foodExists {
			d.Food = &CollegeFood{}
		}
		out[d.ID] = &d
	}
	return out, rows.Err()
}

// loadCollegeExtensions populates the optional 1:1 extension tables, courses,
// and reviews for a college detail. Shared by GetCollegeByID (public, verified)
// and GetCollegeByIDAnyStatus (college portal, own college).
func (r *Repository) loadCollegeExtensions(ctx context.Context, tx pgx.Tx, id string, d *CollegeDetail, includePrivate bool) error {
	var err error
	d.Legal, err = r.queryLegal(ctx, tx, id)
	if err != nil {
		return err
	}
	if includePrivate {
		d.Representative, err = r.queryRepresentative(ctx, tx, id)
		if err != nil {
			return err
		}
		d.BankDetails, err = r.queryBankDetails(ctx, tx, id)
		if err != nil {
			return err
		}
	}
	d.Infra, err = r.queryInfra(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Admission, err = r.queryAdmission(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Placement, err = r.queryPlacement(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Hostel, err = r.queryHostel(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Food, err = r.queryFood(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Courses, err = r.queryCourses(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Reviews, err = r.queryReviews(ctx, tx, id)
	if err != nil {
		return err
	}
	d.Photos, err = r.queryCollegePhotos(ctx, tx, id)
	if err != nil {
		return err
	}

	return nil
}

func (r *Repository) queryCollegePhotos(ctx context.Context, tx pgx.Tx, id string) ([]CollegePhoto, error) {
	rows, err := tx.Query(ctx, `SELECT id::text, object_key, position FROM catalog.college_photos
		WHERE college_id=$1::uuid ORDER BY position, created_at, id`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	photos := make([]CollegePhoto, 0)
	for rows.Next() {
		var photo CollegePhoto
		if err := rows.Scan(&photo.ID, &photo.ObjectKey, &photo.Position); err != nil {
			return nil, err
		}
		photos = append(photos, photo)
	}
	return photos, rows.Err()
}

// queryLegal loads catalog.college_legal for a college, or nil when absent.
func (r *Repository) queryLegal(ctx context.Context, tx pgx.Tx, id string) (*CollegeLegal, error) {
	var l CollegeLegal
	err := tx.QueryRow(ctx, `SELECT coalesce(aishe,''), coalesce(ugc,''), coalesce(aicte,''),
 		coalesce(naac,''), coalesce(nba,''), coalesce(nirf,''), coalesce(affiliation_number,''),
 		coalesce(validity,'') FROM catalog.college_legal WHERE college_id=$1`, id).
		Scan(&l.Aishe, &l.UGC, &l.AICTE, &l.NAAC, &l.NBA, &l.NIRF, &l.AffiliationNumber, &l.Validity)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

// queryRepresentative loads catalog.college_representative, or nil when absent.
func (r *Repository) queryRepresentative(ctx context.Context, tx pgx.Tx, id string) (*CollegeRepresentative, error) {
	var v CollegeRepresentative
	err := tx.QueryRow(ctx, `SELECT coalesce(name,''), coalesce(designation,''), coalesce(email,''),
 		coalesce(mobile,''), coalesce(department,'') FROM catalog.college_representative WHERE college_id=$1`, id).
		Scan(&v.Name, &v.Designation, &v.Email, &v.Mobile, &v.Department)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// queryBankDetails loads catalog.college_bank_details, or nil when absent.
func (r *Repository) queryBankDetails(ctx context.Context, tx pgx.Tx, id string) (*CollegeBankDetails, error) {
	var v CollegeBankDetails
	err := tx.QueryRow(ctx, `SELECT coalesce(account_name,''), coalesce(account_number,''),
 		coalesce(ifsc,'') FROM catalog.college_bank_details WHERE college_id=$1`, id).
		Scan(&v.AccountName, &v.AccountNumber, &v.IFSC)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// queryInfra loads catalog.college_infra, or nil when absent.
func (r *Repository) queryInfra(ctx context.Context, tx pgx.Tx, id string) (*CollegeInfra, error) {
	var v CollegeInfra
	var buildings, classrooms, labs *int
	err := tx.QueryRow(ctx, `SELECT coalesce(campus_area,''), buildings, classrooms, labs,
 		library, hostel_boys, hostel_girls, cafeteria, sports, gym, auditorium, medical,
 		transport, wifi, accessibility, parking
 		FROM catalog.college_infra WHERE college_id=$1`, id).
		Scan(&v.CampusArea, &buildings, &classrooms, &labs,
			&v.Library, &v.HostelBoys, &v.HostelGirls, &v.Cafeteria, &v.Sports, &v.Gym,
			&v.Auditorium, &v.Medical, &v.Transport, &v.Wifi, &v.Accessibility, &v.Parking)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	v.Buildings = buildings
	v.Classrooms = classrooms
	v.Labs = labs
	return &v, nil
}

// queryAdmission loads catalog.college_admission, or nil when absent.
func (r *Repository) queryAdmission(ctx context.Context, tx pgx.Tx, id string) (*CollegeAdmission, error) {
	var v CollegeAdmission
	var fee, admissionFee *float64
	var cancellationDays *int
	err := tx.QueryRow(ctx, `SELECT coalesce(eligibility,''), coalesce(entrance_exam,''),
 		coalesce(merit_criteria,''), coalesce(cutoff,''), coalesce(counselling,''),
 		coalesce(required_documents,''), application_fee, admission_fee, coalesce(selection_process,''),
 		coalesce(interview,''), coalesce(deadline::text,''), coalesce(refund_cancellation,''),
 		admission_cancellation_days
 		FROM catalog.college_admission WHERE college_id=$1`, id).
		Scan(&v.Eligibility, &v.EntranceExam, &v.MeritCriteria, &v.Cutoff, &v.Counselling,
			&v.RequiredDocuments, &fee, &admissionFee, &v.SelectionProcess, &v.Interview, &v.Deadline,
			&v.RefundCancellation, &cancellationDays)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	v.ApplicationFee = fee
	v.AdmissionFee = admissionFee
	v.AdmissionCancellationDays = cancellationDays
	return &v, nil
}

// queryPlacement loads catalog.college_placement, or nil when absent.
func (r *Repository) queryPlacement(ctx context.Context, tx pgx.Tx, id string) (*CollegePlacement, error) {
	var v CollegePlacement
	var avg, median, highest, lowest *float64
	var studentsPlaced *int
	err := tx.QueryRow(ctx, `SELECT coalesce(percentage,0), avg_package, median_package,
 		highest_package, lowest_package, students_placed,
 		coalesce(recruiters, ARRAY[]::text[]), coalesce(year,''),
 		training_mock_interviews, training_resume_support, training_aptitude,
 		training_soft_skills, training_industry_interaction
 		FROM catalog.college_placement WHERE college_id=$1`, id).
		Scan(&v.Percentage, &avg, &median, &highest, &lowest, &studentsPlaced,
			&v.Recruiters, &v.Year,
			&v.TrainingMockInterviews, &v.TrainingResumeSupport, &v.TrainingAptitude,
			&v.TrainingSoftSkills, &v.TrainingIndustryInteraction)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	v.AvgPackage = avg
	v.MedianPackage = median
	v.HighestPackage = highest
	v.LowestPackage = lowest
	v.StudentsPlaced = studentsPlaced
	return &v, nil
}

// queryHostel loads catalog.college_hostel, or nil when absent.
func (r *Repository) queryHostel(ctx context.Context, tx pgx.Tx, id string) (*CollegeHostel, error) {
	var v CollegeHostel
	var boysCap, girlsCap *int
	var fee, deposit, messFee *float64
	err := tx.QueryRow(ctx, `SELECT boys_available, boys_capacity, coalesce(boys_room_types, ARRAY[]::text[]),
 		girls_available, girls_capacity, coalesce(girls_room_types, ARRAY[]::text[]),
 		fee, deposit, mess_fee, coalesce(electricity,''), laundry,
 		coalesce(amenities, ARRAY[]::text[]), coalesce(visitor_rules,''), coalesce(curfew,''),
 		coalesce(distance_from_academic,''), coalesce(last_updated::text,''), coalesce(verification_status,'')
 		FROM catalog.college_hostel WHERE college_id=$1`, id).
		Scan(&v.BoysAvailable, &boysCap, &v.BoysRoomTypes,
			&v.GirlsAvailable, &girlsCap, &v.GirlsRoomTypes,
			&fee, &deposit, &messFee, &v.Electricity, &v.Laundry,
			&v.Amenities, &v.VisitorRules, &v.Curfew, &v.DistanceFromAcademic,
			&v.LastUpdated, &v.VerificationStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	v.BoysCapacity = boysCap
	v.GirlsCapacity = girlsCap
	v.Fee = fee
	v.Deposit = deposit
	v.MessFee = messFee
	return &v, nil
}

// queryFood loads catalog.college_food plus its weekly menu rows, or nil when absent.
func (r *Repository) queryFood(ctx context.Context, tx pgx.Tx, id string) (*CollegeFood, error) {
	var f CollegeFood
	var lastUpdated string
	err := tx.QueryRow(ctx, `SELECT coalesce(options, ARRAY[]::text[]), coalesce(last_updated::text,'')
 		FROM catalog.college_food WHERE college_id=$1`, id).
		Scan(&f.Options, &lastUpdated)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	f.LastUpdated = lastUpdated
	f.Menu = make([]CollegeFoodMenu, 0)

	rows, err := tx.Query(ctx, `SELECT day, coalesce(breakfast,''), coalesce(lunch,''),
 		coalesce(snacks,''), coalesce(dinner,'') FROM catalog.college_food_menu
 		WHERE college_id=$1 ORDER BY day`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var m CollegeFoodMenu
		if err := rows.Scan(&m.Day, &m.Breakfast, &m.Lunch, &m.Snacks, &m.Dinner); err != nil {
			return nil, err
		}
		f.Menu = append(f.Menu, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &f, nil
}

// queryCourses loads all non-archived courses for a college, each joined with
// its catalog.course_fees row (LEFT JOIN — fees may be the zero value) and its
// catalog.course_definitions row (the strict identity triple, migration 086).
//
// The definition join is INNER by design: after 087 course_definition_id is
// NOT NULL, so every row has one, and the derived degree/branch/shortform/level
// below are therefore the same values for every reader — there is no second copy
// left to fall back to or disagree with.
func (r *Repository) queryCourses(ctx context.Context, tx pgx.Tx, id string) ([]CourseDetail, error) {
	rows, err := tx.Query(ctx, `SELECT c.id::text, c.college_id::text, c.course_code, c.course_definition_id::text, c.name,
  		c.degree, d.branch, d.shortform, d.level, c.duration,
  		c.study_mode, coalesce(c.eligibility,''), coalesce(c.exam,''), coalesce(c.admission_route,''),
  		coalesce(c.department,''), coalesce(c.specialization,''),
  		c.seats_total, c.seats_remaining, c.seat_status::text, c.admission_open,
  		coalesce(c.app_start::text,''), coalesce(c.app_deadline::text,''), coalesce(c.course_start::text,''), c.archived,
  		coalesce(f.tuition,0), coalesce(f.admission,0), coalesce(f.exam,0), coalesce(f.hostel,0),
  		coalesce(f.mess,0), coalesce(f.other,0), coalesce(f.total,0),
  		coalesce(f.installments,''), coalesce(f.refund_policy,''), coalesce(f.scholarship,'')
		FROM catalog.courses c
		JOIN catalog.course_definitions d ON d.id = c.course_definition_id
		LEFT JOIN catalog.course_fees f ON f.course_id = c.id
		WHERE c.college_id=$1 AND c.archived=false
		ORDER BY c.name`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	courses := make([]CourseDetail, 0)
	for rows.Next() {
		var co CourseDetail
		if err := rows.Scan(&co.ID, &co.CollegeID, &co.CourseCode, &co.CourseDefinitionID, &co.Name,
			&co.Degree, &co.Branch, &co.Shortform, &co.Level, &co.Duration,
			&co.StudyMode, &co.Eligibility, &co.Exam, &co.AdmissionRoute,
			&co.Department, &co.Specialization,
			&co.SeatsTotal, &co.SeatsRemaining, &co.SeatStatus, &co.AdmissionOpen,
			&co.AppStart, &co.AppDeadline, &co.CourseStart, &co.Archived,
			&co.Fees.Tuition, &co.Fees.Admission, &co.Fees.Exam, &co.Fees.Hostel, &co.Fees.Mess,
			&co.Fees.Other, &co.Fees.Total, &co.Fees.Installments, &co.Fees.RefundPolicy,
			&co.Fees.Scholarship); err != nil {
			return nil, err
		}
		courses = append(courses, co)
	}
	return courses, rows.Err()
}

// queryReviews loads approved reviews for a college (mirrors the reference,
// which only shows reviews with status === "approved").
func (r *Repository) queryReviews(ctx context.Context, tx pgx.Tx, id string) ([]ReviewDetail, error) {
	rows, err := tx.Query(ctx, `SELECT id::text, college_id::text, student_email::text, status::text,
 		rating_academics, rating_faculty, rating_infrastructure, rating_hostel, rating_food,
 		rating_placement, rating_campus_life, rating_value,
 		coalesce(text,''), coalesce(college_response,''), date::text
 		FROM catalog.reviews
 		WHERE college_id=$1 AND status='approved'
 		ORDER BY date DESC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	reviews := make([]ReviewDetail, 0)
	for rows.Next() {
		var rv ReviewDetail
		if err := rows.Scan(&rv.ID, &rv.CollegeID, &rv.StudentEmail, &rv.Status,
			&rv.RatingAcademics, &rv.RatingFaculty, &rv.RatingInfrastructure, &rv.RatingHostel,
			&rv.RatingFood, &rv.RatingPlacement, &rv.RatingCampusLife, &rv.RatingValue,
			&rv.Text, &rv.CollegeResponse, &rv.Date); err != nil {
			return nil, err
		}
		reviews = append(reviews, rv)
	}
	return reviews, rows.Err()
}

// StudentHasApplication reports whether the student holds any application at
// the college (reference ReviewForm eligibility, L1076). RLS apps_student
// scopes the rows to the caller.
func (r *Repository) StudentHasApplication(ctx context.Context, tx pgx.Tx, studentEmail, collegeID string) (bool, error) {
	var one int
	err := tx.QueryRow(ctx, `
 		SELECT 1 FROM admissions.applications
 		WHERE student_email = $1 AND college_id = $2::uuid
 		LIMIT 1`, studentEmail, collegeID).Scan(&one)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// InsertReview creates a student review (reference ReviewForm submit, L1077).
// Sandbox parity: status='approved' (auto-approved, matches the reference).
func (r *Repository) InsertReview(ctx context.Context, tx pgx.Tx, studentEmail, collegeID string, ratings map[string]int, text string) (*ReviewDetail, error) {
	var rv ReviewDetail
	err := tx.QueryRow(ctx, `
 		INSERT INTO catalog.reviews (college_id, student_email,
 			rating_academics, rating_faculty, rating_infrastructure, rating_hostel,
 			rating_food, rating_placement, rating_campus_life, rating_value,
 			text, status)
 		VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'approved')
 		RETURNING id::text, college_id::text, student_email, status::text,
 			rating_academics, rating_faculty, rating_infrastructure, rating_hostel,
 			rating_food, rating_placement, rating_campus_life, rating_value,
 			COALESCE(text,''), COALESCE(college_response,''), date::text`,
		collegeID, studentEmail,
		ratings["academics"], ratings["faculty"], ratings["infrastructure"], ratings["hostel"],
		ratings["food"], ratings["placement"], ratings["campusLife"], ratings["value"],
		text,
	).Scan(&rv.ID, &rv.CollegeID, &rv.StudentEmail, &rv.Status,
		&rv.RatingAcademics, &rv.RatingFaculty, &rv.RatingInfrastructure, &rv.RatingHostel,
		&rv.RatingFood, &rv.RatingPlacement, &rv.RatingCampusLife, &rv.RatingValue,
		&rv.Text, &rv.CollegeResponse, &rv.Date)
	if err != nil {
		return nil, err
	}
	return &rv, nil
}

// ARVSignals is the raw 7-factor input for the AARVETHU Score.
type ARVSignals struct {
	SLAOnTimePct     float64
	ConversionPct    float64
	CollegeCancelPct float64
	Applications     int
}

// ARVSignals aggregates the V4.0 score inputs from the college's own
// applications: review SLA, admission conversion, college-caused cancellations
// and application volume (lead engagement).
func (r *Repository) ARVSignals(ctx context.Context, tx pgx.Tx, collegeID string) (ARVSignals, error) {
	var s ARVSignals
	err := tx.QueryRow(ctx, `
		WITH apps AS (
			SELECT a.id, a.status::text AS status, a.created_at, a.cancelled_by,
			       (SELECT min(t.created_at) FROM admissions.application_timeline t
			         WHERE t.application_id = a.id
			           AND t.status IN ('under_review','correction_required','shortlisted','offer','rejected')) AS acted_at
			FROM admissions.applications a
			WHERE a.college_id = $1::uuid
		)
		SELECT
			COALESCE(100.0 * count(*) FILTER (WHERE acted_at IS NOT NULL AND acted_at <= created_at + interval '24 hours')
			         / NULLIF(count(*) FILTER (WHERE acted_at IS NOT NULL), 0), 100),
			COALESCE(100.0 * count(*) FILTER (WHERE status IN ('confirmed','accepted','paid'))
			         / NULLIF(count(*), 0), 0),
			COALESCE(100.0 * count(*) FILTER (WHERE cancelled_by = 'college')
			         / NULLIF(count(*), 0), 0),
			count(*)::int
		FROM apps`, collegeID).Scan(&s.SLAOnTimePct, &s.ConversionPct, &s.CollegeCancelPct, &s.Applications)
	if err != nil {
		return ARVSignals{SLAOnTimePct: 100}, err
	}
	return s, nil
}
