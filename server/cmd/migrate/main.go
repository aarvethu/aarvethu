// Package main is the AARVETHU migration + seed runner.
// Reads SQL files from server/migrations/*.sql and server/seed/*.sql,
// executes them in order against the local PostgreSQL database.
// Usage: go run ./cmd/migrate --local
// The --local flag force-overrides DB_DSN/DB_MAINT_DSN with the documented
// Docker endpoints regardless of server/.env, so a local schema/seed run can
// never reach the cloud database (AGENTS.md §3.4).
package main

import (
	"bytes"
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

// Local Docker DSNs mirror start-dev.sh. --local force-overrides the env file
// with these so a local schema/seed run can never reach Neon by construction
// (AGENTS.md §3.4). The env file is still read for JWT_SECRET and other
// non-DB settings, but DB_DSN/DB_MAINT_DSN from it are ignored.
const (
	localAppDSN   = "postgres://aarvethu_app:aarvethu@localhost:5432/aarvethu?sslmode=disable"
	localMaintDSN = "postgres://aarvethu:aarvethu@localhost:5432/aarvethu?sslmode=disable"
	// cloudOwnerRole is the SECURITY DEFINER owner hardcoded by the migrations.
	// On Neon it is the owner role (BYPASSRLS). Local Docker has no such
	// privileged role, so --local remaps it to the local maintenance role,
	// which owns objects and bypasses RLS the same way (AGENTS.md §3.4).
	cloudOwnerRole = "neondb_owner"
	localOwnerRole = "aarvethu"
)

// ownerRoleOverride, when non-empty, rewrites cloudOwnerRole in every migration
// file to this role. Set only by --local.
var ownerRoleOverride string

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
	// --local force-overrides the DB DSNs to the documented Docker endpoints so a
	// local run cannot accidentally target the cloud database.
	reset := false
	migrationsOnly := false
	demoOnly := false
	onlyMigration := ""
	useMaintenance := false
	localOnly := false
	for _, arg := range os.Args[1:] {
		switch arg {
		case "--reset":
			reset = true
		case "--migrations-only":
			migrationsOnly = true
		case "--maintenance":
			useMaintenance = true
		case "--local":
			localOnly = true
		case "--demo", "-demo":
			demoOnly = true
		default:
			if strings.HasPrefix(arg, "--only=") {
				onlyMigration = filepath.Base(strings.TrimPrefix(arg, "--only="))
				migrationsOnly = true
			}
		}
	}
	if reset && (migrationsOnly || demoOnly) {
		slog.Error("--reset cannot be combined with --migrations-only or --demo")
		os.Exit(1)
	}

	if localOnly {
		// The env file is ignored for DB targets under --local, so a bare
		// `go run ./cmd/migrate --local` cannot reach the cloud database even
		// when DB_DSN points at it (Neon safety, AGENTS.md §3.4).
		cfg.DB.DSN = localAppDSN
		cfg.DB.MaintDSN = localMaintDSN
		ownerRoleOverride = localOwnerRole
	}
	slog.Info("migration targets",
		"local", localOnly,
		"db_dsn", maskDSN(cfg.DB.DSN),
		"db_maint_dsn", maskDSN(cfg.DB.MaintDSN),
	)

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
		// Dropping schemas requires ownership; on a local reset the app role may
		// not own schemas created by an earlier owner-role run, so reset through
		// the maintenance/owner pool. Migrations then run as the app role and
		// recreate + own the schemas.
		_, err := seedPool.Exec(ctx, `
 			DROP SCHEMA IF EXISTS platform CASCADE;
 			DROP SCHEMA IF EXISTS catalog CASCADE;
 			DROP SCHEMA IF EXISTS student CASCADE;
			DROP SCHEMA IF EXISTS admissions CASCADE;
			DROP SCHEMA IF EXISTS engagement CASCADE;
			DROP SCHEMA IF EXISTS crm CASCADE;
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
			DROP TYPE IF EXISTS crm_lead_status CASCADE;
			DROP TYPE IF EXISTS crm_guidance_status CASCADE;
			DROP TYPE IF EXISTS crm_stage CASCADE;
			DROP TYPE IF EXISTS crm_wallet_kind CASCADE;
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
	filteredFiles := allFiles[:0]
	for _, file := range allFiles {
		if filepath.Base(file) != "demo_guide.sql" && filepath.Base(file) != "demo_guide_account.sql" {
			filteredFiles = append(filteredFiles, file)
		}
	}
	allFiles = filteredFiles
	if migrationsOnly {
		allFiles = migrationFiles
	}
	if demoOnly {
		// Account row first: demo_guide.sql derives every CRM row from the guide
		// user via INSERT ... SELECT, so it would silently no-op on a database
		// that lacks the account (e.g. Neon).
		allFiles = []string{
			filepath.Join("seed", "demo_guide_account.sql"),
			filepath.Join("seed", "demo_guide.sql"),
		}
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
		// Seed files, SECURITY DEFINER migrations, and enum-owner migrations run
		// through the maintenance connection (RLS bypass + object ownership).
		// user_role predates the split app role in some existing installations,
		// so migration 040 cannot reliably ALTER it as the runtime app role.
		// Regular migrations run as the app role so it owns the tables.
		base := filepath.Base(file)
		// Glob returns relative paths ("seed/foo.sql"), so detect seed files by
		// their directory rather than a "/seed/" substring (which never matches
		// a relative path and silently routed demo seeds to the app role).
		isSeed := filepath.Dir(file) == "seed"
		needsSuperuser := isSeed ||
			strings.Contains(base, "security_definer") ||
			// 030 creates a SECURITY DEFINER function then reassigns it to the
			// owner role (neondb_owner); without "security_definer" in the
			// filename it would otherwise run as the app role and fail the
			// ALTER OWNER on local Docker, where the app role is not superuser.
			base == "030_search_facets.sql" ||
			base == "040_guide_role.sql" ||
			base == "041_crm_schema.sql" ||
			base == "044_crm_escrow.sql" ||
			base == "045_crm_reviews.sql" ||
			base == "046_crm_application_binding.sql" ||
			// 050 alters enum types owned by the owner role; 051 defines
			// SECURITY DEFINER functions reassigned to neondb_owner and
			// rebuilds RLS policies on owner-owned tables.
			base == "050_guidance_lead_enums.sql" ||
			base == "051_guidance_lead_marketplace.sql" ||
			// 052/053 create SECURITY DEFINER functions + insert app_config
			// seeds, both owner-role operations.
			base == "052_score_engine.sql" ||
			base == "053_college_earnings.sql" ||
			base == "054_payment_fee_breakdown.sql" ||
			base == "055_college_contact_reveals.sql" ||
			// 056 alters the owner-role enum; 057 defines the SECURITY DEFINER
			// click-billing function reassigned to neondb_owner + seeds config.
			base == "056_sponsor_enums.sql" ||
			base == "057_college_sponsorship.sql" ||
			// 058 defines a SECURITY DEFINER profile function reassigned to
			// neondb_owner.
			base == "058_college_applicant_profile.sql" ||
			// 059 creates the invoice sequence + table and seeds/updates the
			// sponsor_config rate, all owner-role operations.
			base == "059_college_invoices.sql" ||
			// 060 alters the owner-role enum; 061 defines the SECURITY DEFINER
			// growth-unlock function reassigned to neondb_owner + seeds config.
			base == "060_growth_tier_enums.sql" ||
			base == "061_college_growth_tiers.sql"
		target := pool
		if needsSuperuser || useMaintenance {
			target = seedPool
		}

		// Seed files insert into FORCE-RLS tables. On Neon there is no superuser
		// (the Neon owner role has no BYPASSRLS), so FORCE binds even the table
		// owner. Toggle FORCE off around the seed so the owner can insert, then
		// re-apply it. See rls_unforce.go. Idempotent + safe — seed only runs
		// deliberately.
		if isSeed {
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

	if demoOnly {
		slog.Info("additive guide demo data applied successfully")
	} else if migrationsOnly {
		slog.Info("all migrations applied successfully")
	} else {
		slog.Info("all migrations and seed applied successfully")
	}
	// Summarize through the maintenance/owner pool: the runtime app role has no
	// RLS context during a migration run, so its counts are filtered to zero on
	// FORCE-RLS tables and misrepresent what was actually seeded.
	printSummary(ctx, seedPool)
}

// maskDSN strips credentials from a DSN for safe logging.
func maskDSN(dsn string) string {
	at := strings.LastIndex(dsn, "@")
	if at < 0 {
		return dsn
	}
	scheme := strings.Index(dsn, "://")
	if scheme < 0 {
		return "***" + dsn[at:]
	}
	return dsn[:scheme+3] + "***" + dsn[at:]
}

func runFile(ctx context.Context, pool *pgxpool.Pool, path string) error {
	sql, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read file: %w", err)
	}

	if ownerRoleOverride != "" && bytes.Contains(sql, []byte(cloudOwnerRole)) {
		sql = bytes.ReplaceAll(sql, []byte(cloudOwnerRole), []byte(ownerRoleOverride))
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
		"users":            "SELECT count(*) FROM platform.users",
		"colleges":         "SELECT count(*) FROM catalog.colleges",
		"landing_partners": "SELECT count(*) FROM system.landing_partners",
		"courses":          "SELECT count(*) FROM catalog.courses",
		"applications":     "SELECT count(*) FROM admissions.applications",
		"payments":         "SELECT count(*) FROM admissions.payments",
		"timeline":         "SELECT count(*) FROM admissions.application_timeline",
		"reviews":          "SELECT count(*) FROM catalog.reviews",
		"notifications":    "SELECT count(*) FROM engagement.notifications",
		"chats":            "SELECT count(*) FROM engagement.chats",
		"messages":         "SELECT count(*) FROM engagement.chat_messages",
		"audit_log":        "SELECT count(*) FROM system.audit_log",
		"states":           "SELECT count(*) FROM system.reference_states",
		"districts":        "SELECT count(*) FROM system.reference_districts",
		"terms_docs":       "SELECT count(*) FROM system.terms_documents",
		"important_dates":  "SELECT count(*) FROM system.important_dates",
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
