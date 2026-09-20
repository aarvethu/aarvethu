// Package main is the AARVETHU migration + seed runner.
// Reads SQL files from server/migrations/*.sql and server/seed/*.sql,
// executes them in order against the local PostgreSQL database.
// Usage: go run ./cmd/migrate/
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	slog.Info("starting aarvethu migration runner")

	if err := config.LoadEnvFile(".env"); err != nil {
		slog.Error("env file load failed", "error", err)
		os.Exit(1)
	}

	cfg, err := config.Load()
	if err != nil {
		slog.Error("config load failed", "error", err)
		os.Exit(1)
	}

	// --reset flag drops all schemas/types and re-applies everything from scratch.
	// --migrations-only skips seed SQL so schema upgrades never mutate seed data.
	reset := false
	migrationsOnly := false
	onlyMigration := ""
	useMaintenance := false
	for _, arg := range os.Args[1:] {
		switch arg {
		case "--reset":
			reset = true
		case "--migrations-only":
			migrationsOnly = true
		case "--maintenance":
			useMaintenance = true
		default:
			if strings.HasPrefix(arg, "--only=") {
				onlyMigration = filepath.Base(strings.TrimPrefix(arg, "--only="))
				migrationsOnly = true
			}
		}
	}
	if reset && migrationsOnly {
		slog.Error("--reset and --migrations-only cannot be combined")
		os.Exit(1)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		slog.Error("postgres init failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()
	slog.Info("postgres connected")

	// Superuser maintenance pool used ONLY for the seed. Seed inserts data into
	// FORCE-RLS tables owned by aarvethu_app, so running as the app role would
	// trip RLS policies. The superuser bypasses RLS for seed/maintenance.
	var seedPool *pgxpool.Pool
	if cfg.DB.MaintDSN != "" {
		seedPool, err = pgxpool.New(ctx, cfg.DB.MaintDSN)
		if err != nil {
			slog.Error("maintenance postgres init failed", "error", err)
			os.Exit(1)
		}
		defer seedPool.Close()
	} else {
		slog.Warn("DB_MAINT_DSN not set — seed will run as the app role (may hit RLS)")
		seedPool = pool
	}
	slog.Info("maintenance postgres connected")

	if reset {
		slog.Info("reset mode — dropping all schemas and types")
		_, err := pool.Exec(ctx, `
 			DROP SCHEMA IF EXISTS platform CASCADE;
 			DROP SCHEMA IF EXISTS catalog CASCADE;
 			DROP SCHEMA IF EXISTS student CASCADE;
 			DROP SCHEMA IF EXISTS admissions CASCADE;
 			DROP SCHEMA IF EXISTS engagement CASCADE;
 			DROP SCHEMA IF EXISTS system CASCADE;
 			DROP TYPE IF EXISTS user_role CASCADE;
 			DROP TYPE IF EXISTS college_status CASCADE;
 			DROP TYPE IF EXISTS ownership_type CASCADE;
 			DROP TYPE IF EXISTS seat_status CASCADE;
 			DROP TYPE IF EXISTS startup_availability CASCADE;
 			DROP TYPE IF EXISTS review_status CASCADE;
 			DROP TYPE IF EXISTS application_status CASCADE;
 			DROP TYPE IF EXISTS payment_type CASCADE;
 			DROP TYPE IF EXISTS payment_method CASCADE;
 			DROP TYPE IF EXISTS payment_status CASCADE;
 			DROP TYPE IF EXISTS document_status CASCADE;
 			DROP TYPE IF EXISTS refund_status CASCADE;
 			DROP TYPE IF EXISTS refund_type CASCADE;
 			DROP TYPE IF EXISTS chat_sender CASCADE;
 			DROP TYPE IF EXISTS ticket_status CASCADE;
 			DROP TYPE IF EXISTS question_status CASCADE;
 			DROP TYPE IF EXISTS audit_result CASCADE;
 			DROP TYPE IF EXISTS legal_doc_type CASCADE;
 		`)
		if err != nil {
			slog.Error("reset failed", "error", err)
			os.Exit(1)
		}
		slog.Info("reset complete")
	}

	// Find migration files
	migrationFiles, err := filepath.Glob("migrations/*.sql")
	if err != nil {
		slog.Error("glob migrations failed", "error", err)
		os.Exit(1)
	}
	sort.Strings(migrationFiles)

	seedFiles, err := filepath.Glob("seed/*.sql")
	if err != nil {
		slog.Error("glob seed failed", "error", err)
		os.Exit(1)
	}
	sort.Strings(seedFiles)

	allFiles := append(migrationFiles, seedFiles...)
	if migrationsOnly {
		allFiles = migrationFiles
	}
	if onlyMigration != "" {
		allFiles = nil
		for _, file := range migrationFiles {
			if filepath.Base(file) == onlyMigration {
				allFiles = append(allFiles, file)
				break
			}
		}
		if len(allFiles) == 0 {
			slog.Error("requested migration not found", "file", onlyMigration)
			os.Exit(1)
		}
	}

	for _, file := range allFiles {
		// Seed files AND SECURITY DEFINER migrations run as the superuser
		// maintenance connection (RLS bypass + role/function ownership).
		// Regular migrations run as the app role so it owns the tables.
		base := filepath.Base(file)
		needsSuperuser := strings.HasPrefix(base, "seed") ||
			strings.Contains(file, "/seed/") ||
			strings.Contains(base, "security_definer")
		target := pool
		if needsSuperuser || useMaintenance {
			target = seedPool
		}

		// Seed files insert into FORCE-RLS tables. On Neon there is no superuser
		// (the Neon owner role has no BYPASSRLS), so FORCE binds even the table
		// owner. Toggle FORCE off around the seed so the owner can insert, then
		// re-apply it. See rls_unforce.go. Idempotent + safe — seed only runs
		// deliberately.
		if strings.HasPrefix(base, "seed") {
			if err := unforceRLS(ctx, seedPool); err != nil {
				slog.Error("unforce RLS failed before seed", "file", file, "error", err)
				os.Exit(1)
			}
			// Re-apply FORCE even if the seed fails, so a failed run never leaves
			// the data tables un-forced (trust rule §3.4).
			seedErr := runFile(ctx, seedPool, file)
			if ferr := reforceRLS(ctx, seedPool); ferr != nil {
				slog.Error("re-force RLS failed after seed", "file", file, "error", ferr)
				os.Exit(1)
			}
			if seedErr != nil {
				slog.Error("migration failed", "file", file, "error", seedErr)
				os.Exit(1)
			}
			continue
		}

		if err := runFile(ctx, target, file); err != nil {
			slog.Error("migration failed", "file", file, "error", err)
			os.Exit(1)
		}
	}

	if migrationsOnly {
		slog.Info("all migrations applied successfully")
	} else {
		slog.Info("all migrations and seed applied successfully")
	}
	printSummary(ctx, pool)
}

func runFile(ctx context.Context, pool *pgxpool.Pool, path string) error {
	sql, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read file: %w", err)
	}

	slog.Info("applying", "file", path, "bytes", len(sql))

	// pgx Exec handles multi-statement SQL, so we send the whole file.
	_, err = pool.Exec(ctx, string(sql))
	if err != nil {
		// Check if it's a "already exists" error (idempotent re-run)
		if strings.Contains(err.Error(), "already exists") {
			slog.Warn("skipping (already exists)", "file", path, "error", err.Error())
			return nil
		}
		return fmt.Errorf("exec: %w", err)
	}

	slog.Info("applied", "file", path)
	return nil
}

func printSummary(ctx context.Context, pool *pgxpool.Pool) {
	queries := map[string]string{
		"users":           "SELECT count(*) FROM platform.users",
		"colleges":        "SELECT count(*) FROM catalog.colleges",
		"courses":         "SELECT count(*) FROM catalog.courses",
		"applications":    "SELECT count(*) FROM admissions.applications",
		"payments":        "SELECT count(*) FROM admissions.payments",
		"timeline":        "SELECT count(*) FROM admissions.application_timeline",
		"reviews":         "SELECT count(*) FROM catalog.reviews",
		"notifications":   "SELECT count(*) FROM engagement.notifications",
		"chats":           "SELECT count(*) FROM engagement.chats",
		"messages":        "SELECT count(*) FROM engagement.chat_messages",
		"audit_log":       "SELECT count(*) FROM system.audit_log",
		"states":          "SELECT count(*) FROM system.reference_states",
		"districts":       "SELECT count(*) FROM system.reference_districts",
		"terms_docs":      "SELECT count(*) FROM system.terms_documents",
		"important_dates": "SELECT count(*) FROM system.important_dates",
	}

	fmt.Println("\n═══════════════════════════════════════════")
	fmt.Println("  Database seed summary")
	fmt.Println("═══════════════════════════════════════════")
	for name, q := range queries {
		var count int
		if err := pool.QueryRow(ctx, q).Scan(&count); err != nil {
			fmt.Printf("  %-16s ERROR: %v\n", name, err)
			continue
		}
		fmt.Printf("  %-16s %d rows\n", name, count)
	}
	fmt.Println("═══════════════════════════════════════════")
}
