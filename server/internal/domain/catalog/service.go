 // Package catalog — service layer.
 // Business logic for the catalog domain: college search, filtering, sorting.
 // This is the read path — handler calls service, service calls repo.
 // server-architecture.md §5.2, implementation-plan.md §4.4.2.
 package catalog
 
 import (
 	"context"
 
 	"github.com/jackc/pgx/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 )
 
 // Service holds the business logic for catalog reads.
 type Service struct {
 	repo *Repository
 }
 
 func NewService(repo *Repository) *Service {
 	return &Service{repo: repo}
 }
 
 // ListColleges returns verified colleges for the landing page "Popular colleges" section.
 // Mirrors the reference's featured = db.colleges.filter(c => c.partnerStatus === "verified").slice(0, 4).
 // RLS enforces the verified filter server-side (trust rule §12.2).
 func (s *Service) ListColleges(ctx context.Context, tx pgx.Tx, limit int) ([]CollegeCard, error) {
 	return s.repo.ListColleges(ctx, tx, limit)
 }
 
 // SearchColleges returns verified colleges matching the search filters.
 // Mirrors the reference SearchPage (lines 948–991).
 // RLS enforces the verified filter server-side (trust rule §12.2).
 func (s *Service) SearchColleges(ctx context.Context, tx pgx.Tx, f SearchFilters) ([]CollegeCard, error) {
 	return s.repo.SearchColleges(ctx, tx, f)
 }
 
// GetCollegeByID returns the full read-side profile of a single verified college.
// RLS + the repository's verified filter enforce trust rule §12.2.
func (s *Service) GetCollegeByID(ctx context.Context, tx pgx.Tx, id string) (*CollegeDetail, error) {
	return s.repo.GetCollegeByID(ctx, tx, id)
}

// GetCutoffs returns every verified college's published cutoff/eligibility text
// for the Cutoff Predictor page. Deterministic real data from the SECURITY
// DEFINER function platform.fn_public_college_cutoffs() (migration 027) — no
// fabricated historical cutoffs.
func (s *Service) GetCutoffs(ctx context.Context, tx pgx.Tx) ([]CollegeCutoff, error) {
	return s.repo.ListCutoffs(ctx, tx)
}

// GetPlatformStats returns the landing-page trust aggregates (verified colleges
// / students / courses / applications). Single read path: handler → service →
// repo. Real counts from platform.fn_public_platform_stats() (migration 028).
func (s *Service) GetPlatformStats(ctx context.Context, tx pgx.Tx) (PlatformStats, error) {
	return s.repo.ListPlatformStats(ctx, tx)
}

// GetCategoryCounts returns verified-college counts grouped by institution type
// for the landing page "Explore by Category" tiles.
func (s *Service) GetCategoryCounts(ctx context.Context, tx pgx.Tx) ([]CategoryCount, error) {
	return s.repo.ListCategoryCounts(ctx, tx)
}

// GetSearchFacets returns the search-sidebar option counts (institution type +
// course level) over verified colleges. Single read path: handler → service →
// repo (AGENTS.md §3.5). Real counts from migration 030 — no fabricated figures.
func (s *Service) GetSearchFacets(ctx context.Context, tx pgx.Tx) (SearchFacets, error) {
	return s.repo.ListSearchFacets(ctx, tx)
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
