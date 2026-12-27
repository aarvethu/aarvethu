//go:build integration

package colleges_test

import (
	"context"
	"strings"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/integration/harness"
)

// TestAdmissionPublicReadFollowsIsPublished pins migration 133: the public
// read policy adm_public_read on catalog.college_admission gates on the
// college's is_published flag (not partner_status = 'verified'), so a published
// information_listing exposes its admission row while an unpublished
// verified_partner does not. Runs under the real non-BYPASSRLS app role.
func TestAdmissionPublicReadFollowsIsPublished(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	uniq := harness.Unique(t)

	insertCollege := func(name, code string, published bool) string {
		t.Helper()
		var id string
		if published {
			err := s.Pool.QueryRow(ctx, `
				INSERT INTO catalog.colleges
					(name, college_code, institution_type, ownership, state, city,
					 listing_type, listing_published, source_provenance, last_checked_at)
				VALUES ($1, $2, 'Engineering', 'Private', 'Kerala', 'Kochi',
				        'information_listing', true, 'AISHE', now())
				RETURNING id::text`, name, code).Scan(&id)
			if err != nil {
				t.Fatalf("insert published information_listing college: %v", err)
			}
			return id
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO catalog.colleges
				(name, college_code, institution_type, ownership, state, city,
				 listing_type, partner_status, completion_percent)
			VALUES ($1, $2, 'Engineering', 'Private', 'Kerala', 'Kochi',
			        'verified_partner', 'verified', 0)
			RETURNING id::text`, name, code).Scan(&id)
		if err != nil {
			t.Fatalf("insert unpublished verified_partner college: %v", err)
		}
		return id
	}

	pubID := insertCollege("RLS Published Listing "+uniq, "RLSPUB-"+uniq, true)
	unpubID := insertCollege("RLS Unpublished Partner "+uniq, "RLSUNPUB-"+uniq, false)
	t.Cleanup(func() {
		_, _ = s.Pool.Exec(context.Background(),
			`DELETE FROM catalog.colleges WHERE id = ANY($1::uuid[])`,
			[]string{pubID, unpubID})
	})

	if got := s.Count(t, `SELECT is_published::int FROM catalog.colleges WHERE id = $1`, pubID); got != 1 {
		t.Fatalf("published fixture is_published = %d, want 1", got)
	}
	if got := s.Count(t, `SELECT coalesce(is_published::int, 0) FROM catalog.colleges WHERE id = $1`, unpubID); got != 0 {
		t.Fatalf("unpublished fixture is_published = %d, want 0", got)
	}

	for _, id := range []string{pubID, unpubID} {
		if _, err := s.Pool.Exec(ctx,
			`INSERT INTO catalog.college_admission (college_id, eligibility) VALUES ($1, $2)`,
			id, "10+2 with PCM"); err != nil {
			t.Fatalf("insert admission fixture: %v", err)
		}
	}

	appDSN := os.Getenv("INTEGRATION_DB_DSN")
	if appDSN == "" {
		t.Fatal("INTEGRATION_DB_DSN is unset (run `make db-verify`)")
	}
	appPool, err := pgxpool.New(ctx, appDSN)
	if err != nil {
		t.Fatalf("app pool: %v", err)
	}
	defer appPool.Close()

	var pubVisible, unpubVisible int
	if err := appPool.QueryRow(ctx,
		`SELECT COUNT(*) FROM catalog.college_admission WHERE college_id = $1`, pubID).Scan(&pubVisible); err != nil {
		t.Fatalf("query admission as app role (published): %v", err)
	}
	if err := appPool.QueryRow(ctx,
		`SELECT COUNT(*) FROM catalog.college_admission WHERE college_id = $1`, unpubID).Scan(&unpubVisible); err != nil {
		t.Fatalf("query admission as app role (unpublished): %v", err)
	}
	if pubVisible != 1 {
		t.Errorf("published information_listing admission visible rows = %d, want 1", pubVisible)
	}
	if unpubVisible != 0 {
		t.Errorf("unpublished verified_partner admission visible rows = %d, want 0", unpubVisible)
	}
}

// TestReferenceCatalogEndpoints pins the Slice-0 public reference reads:
// GET /api/reference/districts and /api/reference/cities return the canonical
// districts/cities seeded by migration 154, and /api/reference/listing-types
// returns the college_listing_type enum values read from the live DB.
func TestReferenceCatalogEndpoints(t *testing.T) {
	s := harness.Start(t)

	districts := s.Do(t, "GET", "/api/reference/districts", nil)
	if districts.Status != 200 {
		t.Fatalf("GET /api/reference/districts want 200, got %d %s", districts.Status, districts.Body)
	}
	if !strings.Contains(string(districts.Body), `"items":[{`) || !strings.Contains(string(districts.Body), `"state":"Karnataka"`) {
		t.Fatalf("districts body missing canonical seed rows: %s", trunc(t, string(districts.Body), 300))
	}

	cities := s.Do(t, "GET", "/api/reference/cities?district=Bengaluru%20Urban", nil)
	if cities.Status != 200 {
		t.Fatalf("GET /api/reference/cities want 200, got %d %s", cities.Status, cities.Body)
	}
	if !strings.Contains(string(cities.Body), `"district":"Bengaluru Urban"`) {
		t.Fatalf("cities body missing Bengaluru Urban rows: %s", trunc(t, string(cities.Body), 300))
	}

	listing := s.Do(t, "GET", "/api/reference/listing-types", nil)
	if listing.Status != 200 {
		t.Fatalf("GET /api/reference/listing-types want 200, got %d %s", listing.Status, listing.Body)
	}
	if !strings.Contains(string(listing.Body), "verified_partner") || !strings.Contains(string(listing.Body), "information_listing") {
		t.Fatalf("listing-types body missing enum values: %s", listing.Body)
	}
}

func trunc(t *testing.T, s string, n int) string {
	t.Helper()
	if len(s) <= n {
		return s
	}
	return s[:n]
}
