// Package main is the AARVETHU cleanup + trustscan job entry point.
// db-schema.md §12.5: deletes expired sessions, abandoned drafts, old read
// notifications. It also runs the hourly trustscan pass (user-directed trust
// score engine 2026-09-24): stale-seat penalties, SLA breaches, score
// recompute and payout-cycle closure. Runs as a separate binary.
package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/aarvethu/server/internal/domain/catalog"
	"github.com/aarvethu/server/internal/domain/trustscore"
	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/platform/observability"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	slog.Info("starting aarvethu cleanup job")

	if err := config.LoadEnvFile(".env"); err != nil {
		slog.Error("env file load failed", "error", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("config load failed", "error", err)
		os.Exit(1)
	}
	observability.Setup(observability.Config{
		ServiceName: "aarvethu-cleanup",
		Environment: cfg.Env,
		Release:     os.Getenv("RENDER_GIT_COMMIT"),
		Level:       cfg.LogLevel,
	})

	ctx := context.Background()
	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		slog.Error("postgres init failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	if err := runCleanup(ctx, pool); err != nil {
		slog.Error("cleanup failed", "error", err)
		os.Exit(1)
	}
	if err := runTrustScan(ctx, pool); err != nil {
		// Trustscan failures are non-fatal: cleanup still completed.
		slog.Warn("trustscan failed", "error", err)
	}
	if err := runIncidentMaintenance(ctx, pool, cfg); err != nil {
		// Incident archival/prune failures are non-fatal but loud.
		slog.Warn("incident maintenance failed", "error", err)
	}
	if err := runCreditExpiry(ctx, pool); err != nil {
		// Expiry failures are non-fatal: the next run sweeps the same lots.
		slog.Warn("credit expiry failed", "error", err)
	}
	slog.Info("cleanup completed")
}

// runCreditExpiry expires purchased-credit lots past their 365-day validity
// (AY 2027–2028 billing model) and debits the wallet with an append-only
// adjustment row. It runs in an admin-context transaction so the FORCE-RLS
// wallet/credit_lots admin policies admit the write (same pattern as
// runTrustScan); the SECURITY DEFINER function needs no app-role grant beyond
// EXECUTE.
func runCreditExpiry(ctx context.Context, pool *pgxpool.Pool) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return err
	}
	var expired int
	if err := tx.QueryRow(ctx, `SELECT crm.fn_expire_credit_lots(NULL)`).Scan(&expired); err != nil {
		return err
	}
	slog.Info("creditexpiry: expired purchased credits", "count", expired)
	return tx.Commit(ctx)
}

func runCleanup(ctx context.Context, pool *pgxpool.Pool) error {
	// 1. Delete expired + revoked sessions
	if _, err := pool.Exec(ctx,
		`DELETE FROM platform.sessions WHERE expires_at < now() AND revoked_at IS NOT NULL`); err != nil {
		slog.Warn("session cleanup error", "error", err)
	}

	// 2. Delete abandoned drafts (>30 days)
	if _, err := pool.Exec(ctx,
		`DELETE FROM admissions.application_drafts WHERE updated_at < now() - INTERVAL '30 days'`); err != nil {
		slog.Warn("draft cleanup error", "error", err)
	}

	// 3. Archive old read notifications (>90 days)
	if _, err := pool.Exec(ctx,
		`DELETE FROM engagement.notifications WHERE created_at < now() - INTERVAL '90 days' AND read = true`); err != nil {
		slog.Warn("notification cleanup error", "error", err)
	}

	return nil
}

// runTrustScan records score events, recomputes every college's score and
// closes payout cycles. It runs inside one admin-context transaction so FORCE
// RLS's admin policies apply.
func runTrustScan(ctx context.Context, pool *pgxpool.Pool) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return err
	}

	trustRepo := trustscore.NewRepository()
	trustStore := trustscore.NewStore(trustRepo)
	if err := trustStore.Refresh(ctx, tx); err != nil {
		return err
	}
	trustSvc := trustscore.NewService(trustRepo, trustStore)

	if n, err := trustSvc.ScanStaleSeats(ctx, tx); err != nil {
		return err
	} else {
		slog.Info("trustscan: stale seat events", "count", n)
	}
	if n, err := trustSvc.ScanSLABreaches(ctx, tx); err != nil {
		return err
	} else {
		slog.Info("trustscan: SLA breach events", "count", n)
	}
	if n, err := trustSvc.ScanSeatStreaks(ctx, tx); err != nil {
		return err
	} else {
		slog.Info("trustscan: seat-streak bonuses", "count", n)
	}

	// Recompute + persist every college's live score from the reward base.
	catalogRepo := catalog.NewRepository()
	portal := catalog.NewPortalService(catalogRepo, nil)
	ids, err := trustSvc.CollegeIDs(ctx, tx)
	if err != nil {
		return err
	}
	scored := 0
	for _, id := range ids {
		detail, err := catalogRepo.GetCollegeByIDAnyStatus(ctx, tx, id)
		if err != nil || detail == nil {
			continue
		}
		completion := portal.ComputeCompletion(detail)
		base := portal.ComputeARV(ctx, tx, detail, completion.Percent)
		if _, err := trustSvc.Recompute(ctx, tx, id, base.Score); err != nil {
			slog.Warn("trustscan: recompute failed", "college", id, "error", err)
			continue
		}
		scored++
	}
	slog.Info("trustscan: colleges scored", "count", scored)

	if n, err := trustSvc.ClosePayoutCycles(ctx, tx); err != nil {
		return err
	} else {
		slog.Info("trustscan: payouts created", "count", n)
	}

	return tx.Commit(ctx)
}
