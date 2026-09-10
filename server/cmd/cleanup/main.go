 // Package main is the AARVETHU cleanup job entry point.
 // db-schema.md §12.5: deletes expired sessions, abandoned drafts, old read notifications.
 // Runs daily as a separate binary (can be scaled/deployed independently).
 package main
 
 import (
 	"context"
 	"log/slog"
 	"os"
 
 	"github.com/aarvethu/server/internal/platform/config"
 	"github.com/aarvethu/server/internal/platform/db"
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
 	slog.Info("cleanup completed")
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

(End of file - total 65 lines)