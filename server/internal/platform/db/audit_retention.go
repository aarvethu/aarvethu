// audit_retention.go is the audit_log retention scheduler (V4.0 §13 supersedes
// the 7-day purge of 2026-10-01; migration 096). The audit trail is
// append-only for UPDATE — rows are never edited — and the only DELETE path is
// the nightly wall-clock job defined here, which calls system.fn_prune_audit_log.
// That function deletes NON-SENSITIVE operational rows only: financial,
// consent, credit, moderation and authentication rows are retained permanently
// by the guard's classification (system.fn_audit_row_is_permanent).
//
// Design (confirmed with the user):
//   - Pure wall-clock timer. No DB polling, no "is it midnight?" query, no
//     _last_run marker row. Boot computes the next run and sleeps until it.
//   - Cutoff is computed from the SCHEDULED instant, not time.Now(), so a
//     process that was down at midnight self-heals on the next run (it clears
//     the whole window and re-establishes it immediately).
//   - Fixed IST zone: deterministic, no LoadLocation error path, India has no
//     DST.
//   - Errors are log-only. A missing 096 function or a transient DB error must
//     never take the API down (the deploy may legitimately precede the manual
//     migration, §3.10).
package db

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ist is the scheduler's fixed timezone (UTC+05:30). India observes no DST, so a
// fixed zone is exact and avoids a tzdata lookup at runtime.
var ist = time.FixedZone("IST", 5*60*60+30*60)

// RetentionPolicy is the resolved audit_log prune schedule.
type RetentionPolicy struct {
	// Enabled turns the loop on/off.
	Enabled bool
	// RetentionDays is the row age at which a row is removed.
	RetentionDays int
	// At is the daily run time "HH:MM" in Loc.
	At string
	// Loc is the wall-clock location. nil defaults to IST.
	Loc *time.Location
}

// IST returns the scheduler's fixed IST location.
func IST() *time.Location { return ist }

// NextPruneRun returns the next instant at hh:mm in loc strictly after now. It
// is pure (the only time arithmetic in the feature) so the timezone/rollover
// logic is unit-tested. An invalid hh:mm is an error — config.validate rejects
// it before boot, so this never panics the scheduler. A nil loc defaults to IST.
func NextPruneRun(now time.Time, hhmm string, loc *time.Location) (time.Time, error) {
	if loc == nil {
		loc = ist
	}
	parts := strings.Split(hhmm, ":")
	if len(parts) != 2 || len(parts[0]) != 2 || len(parts[1]) != 2 {
		return time.Time{}, fmt.Errorf("audit prune time must be HH:MM, got %q", hhmm)
	}
	h, err := strconv.Atoi(parts[0])
	if err != nil || h < 0 || h > 23 {
		return time.Time{}, fmt.Errorf("audit prune hour must be 00-23, got %q", parts[0])
	}
	m, err := strconv.Atoi(parts[1])
	if err != nil || m < 0 || m > 59 {
		return time.Time{}, fmt.Errorf("audit prune minute must be 00-59, got %q", parts[1])
	}

	n := now.In(loc)
	candidate := time.Date(n.Year(), n.Month(), n.Day(), h, m, 0, 0, loc)
	if !candidate.After(now) {
		candidate = candidate.AddDate(0, 0, 1)
	}
	return candidate, nil
}

// PruneAuditLog deletes audit rows older than cutoff via the SECURITY DEFINER
// function. The table has no ordinary DELETE path (the RLS policy is GUC-gated),
// so a raw DELETE would silently affect 0 rows. Returns rows removed.
func PruneAuditLog(ctx context.Context, pool *pgxpool.Pool, cutoff time.Time) (int, error) {
	var deleted int
	if err := pool.QueryRow(ctx,
		`SELECT system.fn_prune_audit_log($1)`, cutoff).Scan(&deleted); err != nil {
		return 0, err
	}
	return deleted, nil
}

// StartAuditRetention starts a goroutine that sleeps until each scheduled
// wall-clock run, then prunes rows older than the retention window. It returns a
// stop function (the StartKeepalive convention). Disabled policy or a bad
// schedule returns a no-op stop after logging.
func StartAuditRetention(ctx context.Context, pool *pgxpool.Pool, p RetentionPolicy) func() {
	if !p.Enabled {
		return func() {}
	}
	loc := p.Loc
	if loc == nil {
		loc = ist
	}
	// Validate once up front; config.validate also rejects it, but this keeps
	// the loop from hot-spinning on a malformed value.
	if _, err := NextPruneRun(time.Now(), p.At, loc); err != nil {
		slog.Warn("audit retention disabled: invalid schedule", "at", p.At, "error", err)
		return func() {}
	}

	ctx, cancel := context.WithCancel(ctx)
	go func() {
		for {
			next, err := NextPruneRun(time.Now(), p.At, loc)
			if err != nil {
				return
			}
			timer := time.NewTimer(time.Until(next))
			select {
			case <-ctx.Done():
				timer.Stop()
				return
			case <-timer.C:
				// Cutoff derives from the SCHEDULED instant, not time.Now(), so
				// a missed run self-heals (it clears every full day since).
				cutoff := next.AddDate(0, 0, -p.RetentionDays)
				pruneCtx, pruneCancel := context.WithTimeout(ctx, defaultTimeout)
				n, err := PruneAuditLog(pruneCtx, pool, cutoff)
				pruneCancel()
				if err != nil {
					// Log-only: a missing 071 function (deploy preceded the
					// manual migration) or a transient DB error must not crash.
					slog.Warn("audit retention prune failed",
						"error", err, "cutoff", cutoff.Format(time.RFC3339))
				} else {
					slog.Info("audit retention prune",
						"rows", n, "cutoff", cutoff.Format(time.RFC3339))
				}
			}
		}
	}()
	return cancel
}
