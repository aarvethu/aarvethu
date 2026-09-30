// catalog_visibility.go makes the "verified but invisible" failure loud.
//
// The 063 visibility gate only lists a verified college when
// catalog.colleges.completion_percent = 100. Every gated list endpoint then
// returns HTTP 200 with an empty array when no college qualifies — no 4xx/5xx,
// no browser-console error, nothing in Render. The 2026-09-30b incident was
// exactly this: production was seeded before the gate's matching data fix, so
// four verified colleges sat at <100% and the whole public catalog went dark
// silently.
//
// VisibilityCounts reads the two numbers the server can compare at boot
// (verified vs publicly visible), and ShouldWarnPublicCatalog is the pure
// predicate so the warning condition is unit-tested without a database.
package db

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// VisibilityCounts returns the number of live verified colleges and how many of
// them clear the 100% completion gate (i.e. are visible in public listings).
// It runs on the runtime app pool: catalog.colleges has a public read policy
// (colleges_public_read, partner_status = 'verified'), so the caller sees the
// same rows the request path does.
func VisibilityCounts(ctx context.Context, pool *pgxpool.Pool) (verified, public int, err error) {
	err = pool.QueryRow(ctx, `
		SELECT
			count(*) FILTER (WHERE partner_status = 'verified' AND deleted_at IS NULL),
			count(*) FILTER (WHERE partner_status = 'verified' AND deleted_at IS NULL
			                    AND completion_percent = 100)
		FROM catalog.colleges`).Scan(&verified, &public)
	if err != nil {
		return 0, 0, fmt.Errorf("catalog visibility counts: %w", err)
	}
	return verified, public, nil
}

// ShouldWarnPublicCatalog reports the catastrophic state the 063 gate can hide:
// verified colleges exist but none are publicly visible, so every gated list
// endpoint returns an empty (200) payload. A partial shortfall is not warned —
// a newly onboarded real college may legitimately be incomplete, and the
// college console already surfaces its completion alert.
func ShouldWarnPublicCatalog(verified, public int) bool {
	return verified > 0 && public == 0
}
