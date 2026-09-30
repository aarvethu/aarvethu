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
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// visibilityCountsSQL is the one definition of the two numbers (verified vs
// publicly visible). It is shared by the boot-time pool check and the
// request-time transaction check so the two can never drift.
const visibilityCountsSQL = `
	SELECT
		count(*) FILTER (WHERE partner_status = 'verified' AND deleted_at IS NULL),
		count(*) FILTER (WHERE partner_status = 'verified' AND deleted_at IS NULL
		                    AND completion_percent = 100)
	FROM catalog.colleges`

// VisibilityCounts returns the number of live verified colleges and how many of
// them clear the 100% completion gate (i.e. are visible in public listings).
// It runs on the runtime app pool: catalog.colleges has a public read policy
// (colleges_public_read, partner_status = 'verified'), so the caller sees the
// same rows the request path does.
func VisibilityCounts(ctx context.Context, pool *pgxpool.Pool) (verified, public int, err error) {
	return scanVisibilityCounts(pool.QueryRow(ctx, visibilityCountsSQL))
}

// CatalogVisibilityCountsTx is the transaction-scoped counterpart to
// VisibilityCounts, used by the catalog service to explain an empty public read
// inside the request's own RLS context (server-architecture.md §5.2).
func CatalogVisibilityCountsTx(ctx context.Context, tx pgx.Tx) (verified, public int, err error) {
	return scanVisibilityCounts(tx.QueryRow(ctx, visibilityCountsSQL))
}

// scanVisibilityCounts scans the shared visibility query from either a pool or
// a transaction row.
func scanVisibilityCounts(row pgx.Row) (verified, public int, err error) {
	if err := row.Scan(&verified, &public); err != nil {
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

// HiddenCollege is one verified-but-invisible college: it exists, it is live,
// but its completion_percent is below the 063 gate (100), so no public listing
// can include it.
type HiddenCollege struct {
	Name              string
	CompletionPercent int
}

// hiddenVerifiedCollegesSQL lists the verified, non-deleted colleges the 063
// gate is hiding, worst completion first so the operator sees what to fix. It
// runs on the runtime app pool like VisibilityCounts, so it sees the same RLS
// view as the request path.
const hiddenVerifiedCollegesSQL = `
	SELECT name, completion_percent
	FROM catalog.colleges
	WHERE partner_status = 'verified'
	  AND deleted_at IS NULL
	  AND completion_percent < 100
	ORDER BY completion_percent, name`

// HiddenVerifiedColleges returns the verified colleges currently excluded from
// public listings by the 063 100%-completion gate. It is the "why is the
// catalog dark?" companion to VisibilityCounts: the counts say the catalog is
// dark, this names exactly which colleges and how far short they are.
func HiddenVerifiedColleges(ctx context.Context, pool *pgxpool.Pool) ([]HiddenCollege, error) {
	rows, err := pool.Query(ctx, hiddenVerifiedCollegesSQL)
	if err != nil {
		return nil, fmt.Errorf("hidden verified colleges: %w", err)
	}
	defer rows.Close()

	var hidden []HiddenCollege
	for rows.Next() {
		var college HiddenCollege
		if err := rows.Scan(&college.Name, &college.CompletionPercent); err != nil {
			return nil, fmt.Errorf("scan hidden verified college: %w", err)
		}
		hidden = append(hidden, college)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate hidden verified colleges: %w", err)
	}
	return hidden, nil
}

// DarkCatalogRemediationHint is the copy-pasteable operator runbook for a dark
// public catalog (verified > 0, public == 0). It mirrors the data-repair hint's
// contract: a triage query naming the hidden colleges, the one-command
// --apply-pending path (067 is what normally heals this), and the smoke checks
// — including the cache caveat so a fix is not mistaken for a failure (Valkey,
// Next Data Cache, ISR and the CDN all hold a short stale read).
func DarkCatalogRemediationHint(verified, public int, hidden []HiddenCollege) string {
	var hint strings.Builder
	fmt.Fprintf(&hint, "\n  public catalog is dark — %d verified college(s) exist but 0 clear the 100%% completion gate:", verified)
	if len(hidden) > 0 {
		hint.WriteString("\n  hidden verified colleges (completion_percent < 100):")
		for _, college := range hidden {
			fmt.Fprintf(&hint, "\n    %3d%%  %s", college.CompletionPercent, college.Name)
		}
	}
	hint.WriteString("\n  triage on the target database (read-only):")
	fmt.Fprint(&hint, "\n    SELECT name, completion_percent FROM catalog.colleges")
	fmt.Fprint(&hint, "\n    WHERE partner_status = 'verified' AND deleted_at IS NULL ORDER BY completion_percent;")
	hint.WriteString("\n  preferred — apply every pending migration and data repair in one ordered, self-verifying run (owner-role DDL DSN):")
	fmt.Fprint(&hint, "\n    cd server")
	fmt.Fprint(&hint, "\n    DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> go run ./cmd/migrate/ --apply-pending --confirm-host=<host-of-that-DSN>")
	hint.WriteString("\n  then smoke-check the live service (the caches below are stale for up to ~5 min, not a failed fix):")
	fmt.Fprint(&hint, "\n    curl -s <api-host>/healthz                       # catalog:{verified:N,public:N,dark:false}")
	fmt.Fprint(&hint, "\n    curl -s <api-host>/api/colleges/stats            # verified_colleges: N")
	fmt.Fprint(&hint, "\n    curl -s '<api-host>/api/colleges?limit=4'        # N items")
	hint.WriteString("\n  cache caveat: Valkey TTL 60s, Next Data Cache 60s, ISR 60s, CDN s-maxage=60 / stale-while-revalidate=300 — hard-reload after ~5 min.")
	return hint.String()
}
