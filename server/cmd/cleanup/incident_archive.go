// incident_archive.go — incident retention job (server-architecture §5.18).
//
// Runs in the existing cleanup binary on the existing schedule. Two effects:
//  1. every month partition older than INCIDENT_ARCHIVE_AFTER_DAYS is dumped as
//     gzip JSONL to R2 (incidents/YYYY/MM/…), uploaded, verified by re-read,
//     and skipped on later runs because the object already exists (idempotent);
//  2. every incident older than INCIDENT_RETENTION_DAYS is removed via the
//     SECURITY DEFINER prune (whole expired partitions DROPped).
//
// The dump reads through an admin-scoped transaction because the incident table
// is policy-bound for the runtime app role. When R2 is unconfigured (dev), the
// archive step is skipped with a warning and pruning still runs.
package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/integration/r2"
	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/incident"
)

type incidentPartition struct {
	Name  string
	Upper time.Time
}

// listIncidentPartitions returns every range partition and its upper bound.
func listIncidentPartitions(ctx context.Context, q incident.Querier) ([]incidentPartition, error) {
	rows, err := q.Query(ctx, `
		SELECT c.relname,
		       substring(pg_get_expr(c.relpartbound, c.oid) from 'TO \(''([^'']+)''')::timestamptz
		FROM pg_class c
		JOIN pg_inherits i ON i.inhrelid = c.oid
		JOIN pg_class pc ON pc.oid = i.inhparent
		JOIN pg_namespace n ON n.oid = pc.relnamespace
		WHERE n.nspname = 'system' AND pc.relname = 'incident_log'
		  AND c.relname <> 'incident_log_default'
		ORDER BY 2`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []incidentPartition{}
	for rows.Next() {
		var p incidentPartition
		var upper *time.Time
		if err := rows.Scan(&p.Name, &upper); err != nil {
			return nil, err
		}
		if upper != nil {
			p.Upper = *upper
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// dumpPartition gzips every row of one partition as JSONL.
func dumpPartition(ctx context.Context, q incident.Querier, name string) ([]byte, error) {
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	rows, err := q.Query(ctx, fmt.Sprintf(`SELECT to_jsonb(t) FROM system.%s t`, pgx.Identifier{name}.Sanitize()))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var line []byte
		if err := rows.Scan(&line); err != nil {
			return nil, err
		}
		if _, err := gz.Write(line); err != nil {
			return nil, err
		}
		if _, err := gz.Write([]byte("\n")); err != nil {
			return nil, err
		}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if err := gz.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// runIncidentMaintenance archives and prunes the incident log.
func runIncidentMaintenance(ctx context.Context, pool *pgxpool.Pool, cfg *config.Config) error {
	if !cfg.Incidents.Enabled {
		return nil
	}
	now := time.Now().UTC()
	archiveBefore := now.AddDate(0, 0, -cfg.Incidents.ArchiveAfterDays)
	retainBefore := now.AddDate(0, 0, -cfg.Incidents.RetentionDays)

	r2Svc := r2.New(cfg.R2.AccountID, cfg.R2.Bucket, cfg.R2.AccessKey, cfg.R2.SecretKey, cfg.R2.Endpoint)

	// Admin-scoped transaction: the incident table's RLS policy only exposes
	// rows to an admin/support session, and the cleanup pool has no user.
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return err
	}

	parts, err := listIncidentPartitions(ctx, tx)
	if err != nil {
		return err
	}

	archived := 0
	for _, p := range parts {
		if p.Upper.IsZero() || p.Upper.After(archiveBefore) {
			continue
		}
		key := fmt.Sprintf("incidents/%s/incidents-%s.jsonl.gz", p.Upper.Format("2006/01"), p.Name)
		if r2Svc.IsMock() {
			slog.Warn("incident archive skipped — R2 credentials not configured",
				"partition", p.Name, "object_key", key)
			continue
		}
		// Idempotent: if the object already exists, a previous run archived it.
		if data, _, err := r2Svc.Get(ctx, key); err == nil && len(data) > 0 {
			continue
		}
		body, err := dumpPartition(ctx, tx, p.Name)
		if err != nil {
			return fmt.Errorf("dump %s: %w", p.Name, err)
		}
		if err := r2Svc.Put(ctx, key, bytes.NewReader(body), "application/gzip"); err != nil {
			return fmt.Errorf("archive %s: %w", p.Name, err)
		}
		// Verify before the partition can ever be dropped.
		got, _, err := r2Svc.Get(ctx, key)
		if err != nil || len(got) == 0 {
			return fmt.Errorf("archive verify %s failed: %v", p.Name, err)
		}
		archived++
		slog.Info("incident partition archived", "partition", p.Name, "object_key", key, "bytes", len(body))
	}

	store := incident.NewStore(pool)
	res, err := store.Prune(ctx, retainBefore, false)
	if err != nil {
		return err
	}
	slog.Info("incident maintenance complete",
		"archived_partitions", archived,
		"pruned_rows", res.FunctionDeleted,
		"retention_before", retainBefore.Format(time.RFC3339),
	)

	// The dump/archive used the admin tx; commit so any read-views stay clean.
	return tx.Commit(ctx)
}
