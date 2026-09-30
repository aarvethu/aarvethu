// incident_partitions.go makes the incident log's operational tail loud.
//
// Retention is DROP-based on month partitions, but migrations are manual
// (AGENTS.md §3.10) — a human must add a partition before the newest one is
// exhausted. Without a warning, the write path would silently spill into the
// DEFAULT partition and the "instant DROP" retention guarantee quietly
// degrades. The boot check is log-only, mirroring ShouldWarnPublicCatalog: it
// never blocks boot.
package db

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// partitionWarnHorizon is how close the newest range partition may get to its
// upper bound before boot warns. 30 days leaves ample time to run one manual
// migration.
const partitionWarnHorizon = 30 * 24 * time.Hour

// IncidentPartitionHealth returns the upper bound of the newest range partition
// and the number of rows that have spilled into the DEFAULT partition.
func IncidentPartitionHealth(ctx context.Context, pool *pgxpool.Pool) (newestUpper time.Time, defaultRows int64, err error) {
	err = pool.QueryRow(ctx, `
		SELECT COALESCE(
			max(substring(pg_get_expr(c.relpartbound, c.oid) from 'TO \(''([^'']+)''')::timestamptz),
			now())
		FROM pg_class c
		JOIN pg_inherits i ON i.inhrelid = c.oid
		JOIN pg_class pc ON pc.oid = i.inhparent
		JOIN pg_namespace n ON n.oid = pc.relnamespace
		WHERE n.nspname = 'system'
		  AND pc.relname = 'incident_log'
		  AND c.relname <> 'incident_log_default'`).Scan(&newestUpper)
	if err != nil {
		return time.Time{}, 0, fmt.Errorf("incident partition health: %w", err)
	}
	if err := pool.QueryRow(ctx,
		`SELECT count(*) FROM system.incident_log_default`).Scan(&defaultRows); err != nil {
		return time.Time{}, 0, fmt.Errorf("incident default partition count: %w", err)
	}
	return newestUpper, defaultRows, nil
}

// ShouldWarnIncidentPartitions is the pure predicate: warn when the newest
// partition is within the horizon (or already past), or when rows have spilled
// into DEFAULT. Unit-tested without a database.
func ShouldWarnIncidentPartitions(newestUpper time.Time, defaultRows int64, now time.Time) bool {
	if defaultRows > 0 {
		return true
	}
	return newestUpper.Sub(now) < partitionWarnHorizon
}
