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
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/aarvethu/server/internal/platform/db"
	"github.com/aarvethu/server/internal/platform/observability"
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

// appliedCount/skippedCount tally runFile outcomes so an all-skipped run (the
// signature of a wrong or already-migrated target) is visible in the summary
// rather than hidden behind "all migrations applied successfully".
var appliedCount, skippedCount int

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
	observability.Setup(observability.Config{
		ServiceName: "aarvethu-migrate",
		Environment: cfg.Env,
		Release:     os.Getenv("RENDER_GIT_COMMIT"),
		Level:       cfg.LogLevel,
	})

	// --reset flag drops all schemas/types and re-applies everything from scratch.
	// --migrations-only skips seed SQL so schema upgrades never mutate seed data.
	// --local force-overrides the DB DSNs to the documented Docker endpoints so a
	// local run cannot accidentally target the cloud database.
	// --verify is a read-only preflight (db.VerifySchema + db.MissingDataRepairs)
	// that exits non-zero when the target is behind the binary on schema objects
	// OR on a data-only repair.
	// --plan lists the files that would run without executing anything.
	// --apply-pending is the self-remediating counterpart to --verify: it
	// computes the missing schema objects and data repairs, applies exactly the
	// migrations that create/heal them through the normal per-file routing, then
	// re-verifies.
	// --dsn-env=NAME sources the DDL DSN from an explicit env var instead of
	// server/.env; --confirm-host=HOST refuses a remote DDL run whose DSN host
	// does not match (guards against the silent wrong-target failure).
	reset := false
	migrationsOnly := false
	demoOnly := false
	applyPending := false
	onlyMigration := ""
	useMaintenance := false
	localOnly := false
	verifyOnly := false
	planOnly := false
	dsnEnv := ""
	confirmHost := ""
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
		case "--verify":
			verifyOnly = true
		case "--plan":
			planOnly = true
		case "--apply-pending":
			applyPending = true
		case "--demo", "-demo":
			demoOnly = true
		default:
			switch {
			case strings.HasPrefix(arg, "--only="):
				onlyMigration = filepath.Base(strings.TrimPrefix(arg, "--only="))
				migrationsOnly = true
			case strings.HasPrefix(arg, "--dsn-env="):
				dsnEnv = strings.TrimSpace(strings.TrimPrefix(arg, "--dsn-env="))
			case strings.HasPrefix(arg, "--confirm-host="):
				confirmHost = strings.TrimSpace(strings.TrimPrefix(arg, "--confirm-host="))
			}
		}
	}
	if reset && (migrationsOnly || demoOnly || verifyOnly || planOnly || applyPending) {
		slog.Error("--reset cannot be combined with --migrations-only, --demo, --verify, --plan or --apply-pending")
		os.Exit(1)
	}
	if verifyOnly && planOnly {
		slog.Error("--verify and --plan cannot be combined")
		os.Exit(1)
	}
	// --apply-pending selects its own files from the missing-object set, so it
	// cannot share a run with any other file selector or read-only mode.
	if applyPending && (verifyOnly || planOnly || demoOnly || onlyMigration != "") {
		slog.Error("--apply-pending cannot be combined with --verify, --plan, --demo or --only")
		os.Exit(1)
	}

	// --dsn-env makes the DDL target explicit: the named variable supplies the
	// owner-role DSN for this run while the server's runtime DB_DSN keeps
	// pointing at the non-BYPASSRLS app role.
	if dsnEnv != "" {
		ddlDSN := strings.TrimSpace(os.Getenv(dsnEnv))
		if ddlDSN == "" {
			slog.Error("--dsn-env names an empty environment variable", "var", dsnEnv)
			os.Exit(1)
		}
		cfg.DB.DSN = ddlDSN
		cfg.DB.MaintDSN = ddlDSN
		slog.Info("DDL DSN sourced from explicit env var", "env", dsnEnv)
	}

	if localOnly {
		// The env file is ignored for DB targets under --local, so a bare
		// `go run ./cmd/migrate --local` cannot reach the cloud database even
		// when DB_DSN points at it (Neon safety, AGENTS.md §3.4).
		cfg.DB.DSN = localAppDSN
		cfg.DB.MaintDSN = localMaintDSN
		ownerRoleOverride = localOwnerRole
	}

	targetHost := parseDSNHost(cfg.DB.DSN)
	slog.Info("migration targets",
		"local", localOnly,
		"target_host", targetHost,
		"db_dsn", maskDSN(cfg.DB.DSN),
		"db_maint_dsn", maskDSN(cfg.DB.MaintDSN),
	)

	// A mutating run against a remote database must prove it is aimed where the
	// operator intends. Requiring --confirm-host=<host> to equal the DSN host
	// makes the dangerous silent failure (server/.env pointing somewhere other
	// than the Render service's database) impossible: the run refuses instead
	// of reporting a false "all migrations applied". --verify and --plan are
	// read-only, so they only log the target.
	if !localOnly && !verifyOnly && !planOnly {
		if targetHost == "" {
			slog.Error("could not parse a host from DB_DSN; refusing to run DDL")
			os.Exit(1)
		}
		if confirmHost == "" {
			slog.Error("refusing to run DDL against a non-local database without --confirm-host=<host>",
				"target_host", targetHost)
			os.Exit(1)
		}
		if confirmHost != targetHost {
			slog.Error("target host does not match --confirm-host — refusing to run",
				"target_host", targetHost, "confirm_host", confirmHost)
			os.Exit(1)
		}
	}

	// Resolve the file list up front so --plan works without touching a
	// database and --verify can run alone. --apply-pending derives its files
	// from the missing-object set after connecting, so it skips discovery.
	var allFiles []string
	if !applyPending {
		allFiles = resolveFiles(migrationsOnly, demoOnly, onlyMigration)
	}
	if planOnly {
		slog.Info("plan (no files executed)", "count", len(allFiles))
		for _, file := range allFiles {
			fmt.Println(file)
		}
		return
	}

	// A whole-run deadline. 30s covers the normal migration set; a data seed
	// (e.g. 113) needs minutes, so MIGRATE_TIMEOUT_SECONDS raises it for the
	// one-off manual run that applies it (AGENTS.md §3.10: migrations are
	// manual; nothing at deploy time ever sets this).
	runTimeout := 30 * time.Second
	if v := strings.TrimSpace(os.Getenv("MIGRATE_TIMEOUT_SECONDS")); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			runTimeout = time.Duration(n) * time.Second
		} else {
			slog.Error("MIGRATE_TIMEOUT_SECONDS must be a positive integer", "value", v)
			os.Exit(1)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), runTimeout)
	defer cancel()

	pool, err := db.NewPostgres(ctx, cfg.DB)
	if err != nil {
		slog.Error("postgres init failed", "error", err)
		os.Exit(1)
	}
	defer pool.Close()
	slog.Info("postgres connected")

	// --verify is the read-only release preflight/postflight: connect to the
	// target, prove the binary's required schema is present, exit non-zero when
	// it is not. Run before any deploy and after every migration.
	if verifyOnly {
		var dbName, role string
		if err := pool.QueryRow(ctx, "SELECT current_database(), current_user").Scan(&dbName, &role); err != nil {
			slog.Warn("could not read target identity", "error", err)
		}
		slog.Info("verifying schema", "target_host", targetHost, "database", dbName, "role", role)
		if err := db.VerifySchema(ctx, pool); err != nil {
			slog.Error("schema verification failed", "error", err)
			os.Exit(1)
		}
		// The object guard cannot see a data-only migration (067), so --verify
		// also checks the data-repair registry. Without this it passed green on
		// a dark catalog (2026-09-30b); see db/data_repairs.go.
		pendingRepairs, err := db.MissingDataRepairs(ctx, pool)
		if err != nil {
			slog.Error("data-repair verification failed", "error", err)
			os.Exit(1)
		}
		if len(pendingRepairs) > 0 {
			slog.Error("data verification failed — pending production data repair(s) create no schema object, so the object guard cannot see them",
				"pending_data_repairs", strings.Join(pendingRepairs, ", "))
			fmt.Fprintln(os.Stderr, db.DataRepairRemediationHint(pendingRepairs))
			os.Exit(1)
		}
		// The two guards above cannot express the catastrophic runtime state the
		// 063 gate hides: every schema object and data repair present, yet zero
		// colleges publicly visible. Verified > 0 with public == 0 means every
		// gated list endpoint returns HTTP 200 + empty and the landing catalog
		// is dark (2026-09-30b). Make it a hard preflight failure so --verify
		// can never again report green on a dark catalog.
		verified, public, err := db.VisibilityCounts(ctx, pool)
		if err != nil {
			slog.Error("catalog visibility verification failed", "error", err)
			os.Exit(1)
		}
		if db.ShouldWarnPublicCatalog(verified, public) {
			hidden, hErr := db.HiddenVerifiedColleges(ctx, pool)
			if hErr != nil {
				slog.Warn("could not list hidden verified colleges", "error", hErr)
			}
			slog.Error("catalog verification failed — verified colleges exist but zero are publicly visible, so every gated list endpoint returns an empty payload and the public catalog is dark",
				"verified_colleges", verified, "public_colleges", public)
			fmt.Fprintln(os.Stderr, db.DarkCatalogRemediationHint(verified, public, hidden))
			os.Exit(1)
		}
		slog.Info("schema, data and catalog verification passed — target has every object this binary requires, no pending data repair, and a visible public catalog",
			"verified_colleges", verified, "public_colleges", public)
		return
	}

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

	// --apply-pending is the guard's self-remediation path: read the missing
	// objects, refuse to guess any object with no migration mapping, apply
	// exactly those migrations through the same per-file routing as a manual
	// run, then re-verify. It is mutating, so the --confirm-host gate above
	// already applied.
	if applyPending {
		missing, err := db.MissingSchemaObjects(ctx, pool)
		if err != nil {
			slog.Error("schema preflight failed", "error", err)
			os.Exit(1)
		}
		// Data-only repairs (067) create no guard-tracked object, so they are
		// read from their own registry and merged into the same ordered run.
		pendingRepairs, err := db.MissingDataRepairs(ctx, pool)
		if err != nil {
			slog.Error("data-repair preflight failed", "error", err)
			os.Exit(1)
		}
		if len(missing) == 0 && len(pendingRepairs) == 0 {
			slog.Info("schema and data already current — no pending migrations")
			return
		}
		for _, object := range missing {
			if _, ok := db.RequiredObjectMigration(object); !ok {
				slog.Error("missing schema object has no migration mapping — refusing to guess",
					"object", object)
				os.Exit(1)
			}
		}
		pending := db.MergePendingMigrations(db.PendingMigrations(missing), pendingRepairs)
		files := make([]string, 0, len(pending))
		for _, name := range pending {
			files = append(files, filepath.Join("migrations", name))
		}
		slog.Info("applying pending migrations and data repairs", "count", len(files), "files", strings.Join(pending, ", "))
		if err := runFiles(ctx, pool, seedPool, files, useMaintenance); err != nil {
			slog.Error("apply pending failed", "error", err)
			os.Exit(1)
		}
		if err := db.VerifySchema(ctx, pool); err != nil {
			slog.Error("schema still behind after applying pending migrations", "error", err)
			os.Exit(1)
		}
		if remaining, err := db.MissingDataRepairs(ctx, pool); err != nil {
			slog.Error("data-repair re-verification failed", "error", err)
			os.Exit(1)
		} else if len(remaining) > 0 {
			slog.Error("data repairs still pending after applying",
				"pending_data_repairs", strings.Join(remaining, ", "))
			fmt.Fprintln(os.Stderr, db.DataRepairRemediationHint(remaining))
			os.Exit(1)
		}
		slog.Info("pending migrations and data repairs applied and verified",
			"applied", appliedCount, "skipped", skippedCount)
		return
	}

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

	if err := runFiles(ctx, pool, seedPool, allFiles, useMaintenance); err != nil {
		slog.Error("migration failed", "error", err)
		os.Exit(1)
	}

	slog.Info("run complete", "applied", appliedCount, "skipped", skippedCount)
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
			skippedCount++
			slog.Warn("skipped (already exists)", "file", path, "error", err.Error())
			return nil
		}
		return fmt.Errorf("exec: %w", err)
	}

	appliedCount++
	slog.Info("applied", "file", path)
	return nil
}

// runFiles executes files in order through the correct pool. Seed files,
// SECURITY DEFINER migrations, and enum-owner migrations run through the
// maintenance connection (RLS bypass + object ownership); regular migrations run
// as the app role so it owns the tables. It returns the first error instead of
// exiting so --apply-pending can re-verify before choosing its exit code. It is
// shared by the normal run, --only, --migrations-only and --apply-pending so
// every path preserves the same needsSuperuser / owner-pool rules.
func runFiles(ctx context.Context, pool, seedPool *pgxpool.Pool, files []string, forceMaintenance bool) error {
	for _, file := range files {
		base := filepath.Base(file)
		// Glob returns relative paths ("seed/foo.sql"), so detect seed files by
		// their directory rather than a "/seed/" substring (which never matches
		// a relative path and silently routed demo seeds to the app role).
		isSeed := filepath.Dir(file) == "seed"
		target := pool
		if needsSuperuser(base) || forceMaintenance {
			target = seedPool
		}

		// Seed files insert into FORCE-RLS tables. On Neon there is no superuser
		// (the Neon owner role has no BYPASSRLS), so FORCE binds even the table
		// owner. Toggle FORCE off around the seed so the owner can insert, then
		// re-apply it. See rls_unforce.go. Idempotent + safe — seed only runs
		// deliberately.
		if isSeed {
			if err := unforceRLS(ctx, seedPool); err != nil {
				return fmt.Errorf("unforce RLS before seed %s: %w", file, err)
			}
			// Re-apply FORCE even if the seed fails, so a failed run never leaves
			// the data tables un-forced (trust rule §3.4).
			seedErr := runFile(ctx, seedPool, file)
			if ferr := reforceRLS(ctx, seedPool); ferr != nil {
				return fmt.Errorf("re-force RLS after seed %s: %w", file, ferr)
			}
			if seedErr != nil {
				return fmt.Errorf("seed %s: %w", file, seedErr)
			}
			continue
		}

		if err := runFile(ctx, target, file); err != nil {
			return fmt.Errorf("migration %s: %w", file, err)
		}
	}
	return nil
}

// needsSuperuser reports whether a migration must run through the owner/
// maintenance pool. user_role predates the split app role in some existing
// installations, so 040 cannot reliably ALTER it as the runtime app role.
func needsSuperuser(base string) bool {
	return strings.Contains(base, "security_definer") ||
		// 030 creates a SECURITY DEFINER function then reassigns it to the
		// owner role (neondb_owner); without "security_definer" in the filename
		// it would otherwise run as the app role and fail the ALTER OWNER on
		// local Docker, where the app role is not superuser.
		base == "030_search_facets.sql" ||
		base == "040_guide_role.sql" ||
		base == "041_crm_schema.sql" ||
		base == "044_crm_escrow.sql" ||
		base == "045_crm_reviews.sql" ||
		base == "046_crm_application_binding.sql" ||
		// 050 alters enum types owned by the owner role; 051 defines
		// SECURITY DEFINER functions reassigned to neondb_owner and rebuilds
		// RLS policies on owner-owned tables.
		base == "050_guidance_lead_enums.sql" ||
		base == "051_guidance_lead_marketplace.sql" ||
		// 052/053 create SECURITY DEFINER functions + insert app_config seeds,
		// both owner-role operations.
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
		base == "061_college_growth_tiers.sql" ||
		// 062 is column-only DDL on owner-owned catalog.college_admission;
		// route it to the owner pool like 054 so a manual --only run cannot fail
		// the ALTER as the non-owner app role.
		base == "062_college_admission_fee.sql" ||
		// 063 re-creates owner-owned SECURITY DEFINER public aggregate functions
		// (027/028/030) with the completion gate.
		base == "063_profile_completion_gate.sql" ||
		// 064 creates the admin config definition tables, reassigns the
		// SECURITY DEFINER growth-unlock fn to the owner and seeds FORCE-RLS
		// tables.
		base == "064_admin_config_tables.sql" ||
		// 066 alters the owner-owned system.growth_levels table (adds the
		// benefits column, toggles FORCE for the backfill, drops unlock_text).
		base == "066_growth_level_benefits.sql" ||
		// 067 toggles FORCE on owner-owned FORCE-RLS catalog tables and writes
		// them (colleges + four profile extension tables) to backfill the public
		// profile data the 063 visibility gate requires.
		base == "067_public_college_profile_backfill.sql" ||
		// 068 creates the incident enums/partitioned table, policies and the
		// SECURITY DEFINER prune/split functions reassigned to neondb_owner.
		base == "068_incident_log.sql" ||
		// 069 toggles FORCE on owner-owned catalog.colleges and recomputes its
		// stored completion_percent (the correct FORCE window 067 §9 lacked).
		base == "069_recompute_profile_completion.sql" ||
		// 070 toggles FORCE on owner-owned catalog.colleges/college_placement
		// and repairs SASC's placeholder placement row (067 §6's insert-only
		// blind spot).
		base == "070_repair_sasc_placement.sql" ||
		// 071 creates the SECURITY DEFINER retention prune reassigned to
		// neondb_owner, swaps the audit_log DELETE trigger's function, and adds
		// the GUC-gated DELETE policy (all owner-role operations).
		base == "071_audit_log_retention.sql" ||
		// 073 replaces the guidance_requests unique constraint with partial
		// indexes, alters owner-owned crm tables (nullable bindings + columns),
		// and (re)defines SECURITY DEFINER marketplace functions reassigned to
		// neondb_owner.
		base == "073_landing_guidance_request.sql" ||
		// 074 creates the admin-authored category taxonomy, seeds FORCE-RLS
		// tables, adds the membership guard trigger, and reassigns the
		// SECURITY DEFINER fn_create_college to the owner.
		base == "074_college_categories.sql" ||
		// 075 creates the FORCE-RLS email OTP store + login-attempt feed and
		// reassigns their SECURITY DEFINER writers to neondb_owner.
		base == "075_auth_otp_and_attempts.sql" ||
		// 076 is column + unique-index DDL on the owner-owned platform.users
		// table; route it to the owner pool like 062 so a manual --only run
		// cannot fail the ALTER as the non-owner app role.
		base == "076_clerk_student_identity.sql" ||
		// 077 alters the owner-owned platform.email_otps CHECK and reassigns
		// its SECURITY DEFINER OTP writers to neondb_owner (widening the role
		// allowlist to admin/support for OTP-only staff login).
		base == "077_staff_email_otp.sql" ||
		// 078 adds platform.users.google_sub (+ partial unique index) and drops
		// the retired clerk_id column/index — column + index DDL on the
		// owner-owned platform.users table, so it must use the owner pool like
		// 062/076.
		base == "078_google_student_identity.sql" ||
		// 080 creates the partner-request intake table/RLS and (re)defines the
		// SECURITY DEFINER anonymous capture function reassigned to neondb_owner.
		base == "080_partner_requests.sql" ||
		// 081 ALTERs legal_doc_type, which 002_enums.sql created under the owner
		// role — the runtime app role cannot alter it (same reason as 050/060).
		base == "081_legal_document_types.sql" ||
		// 082 writes system.terms_documents, a FORCE-RLS table; it toggles FORCE
		// off around its own inserts and back on before the file ends, so it must
		// run through the owner pool (same reason as 074/067).
		base == "082_legal_document_publication.sql" ||
		// 083 ALTERs legal_doc_type, owner-owned since 002_enums.sql, so the
		// runtime app role cannot alter it (same reason as 081).
		base == "083_site_page_contact_type.sql" ||
		// 084 writes system.terms_documents + system.app_config, both FORCE-RLS
		// tables; it toggles FORCE off around its own writes and back on before
		// the file ends (same reason as 082).
		base == "084_site_page_contact_publish.sql" ||
		// 085 deletes the retired `contact` rows from system.terms_documents, a
		// FORCE-RLS table; it toggles FORCE off around the delete and back on
		// before the file ends (same reason as 084).
		base == "085_remove_contact_legal_document.sql" ||
		// 086 creates the FORCE-RLS catalog.course_definitions taxonomy, writes
		// catalog.courses (also FORCE-RLS) for the backfill, and reassigns the
		// rewritten SECURITY DEFINER facets function to neondb_owner — so it needs
		// the owner pool on every path (same reason as 074/084).
		base == "086_course_taxonomy.sql" ||
		// 087 is column DDL (SET NOT NULL) on the owner-written catalog.courses
		// table, so it must run through the owner pool like 062/076/078.
		base == "087_course_strict_cutover.sql" ||
		// 088 defines the SECURITY DEFINER pre-session identity writers
		// reassigned to neondb_owner and re-asserts NO FORCE RLS on the
		// owner-owned platform.users table.
		base == "088_identity_user_writes.sql" ||
		// 089 builds functional unique indexes on the owner-created
		// catalog.course_definitions table; only the table owner may create an
		// index on it, so it must run through the owner pool like 062/086/087.
		base == "089_course_definition_case_insensitive_unique.sql" ||
		// 090 drops and re-creates the owner-owned SECURITY DEFINER
		// platform.fn_public_platform_stats() to add the career_partners
		// aggregate; only the owner may drop/re-own it (same reason as 063).
		base == "090_career_partners_stats.sql" ||
		// 091 creates student.student_kyc_documents with foreign keys to the
		// owner-owned platform.users table; the non-owner app role is refused
		// REFERENCES on platform.users (SQLSTATE 42501), so it must run through
		// the owner pool and then grant the runtime app role explicitly.
		base == "091_student_kyc_documents.sql" ||
		// 092 narrows the document_type CHECK constraint on that same table,
		// which 091 created as the owner role; only the table owner may ALTER
		// it (same reason as 091).
		base == "092_student_kyc_documents_simplified.sql" ||
		// 093 broadens the same document_type CHECK constraint; only the owner
		// of the 091-created table may ALTER it (same reason as 091/092).
		base == "093_student_kyc_documents_expanded.sql" ||
		// 095 relaxes CHECK constraints and refunds escrow on the owner-owned
		// crm.leads / lead_acquisitions / credit_holds / wallets tables (041/044
		// created them under the owner pool); only the owner may ALTER them.
		base == "095_v4_remove_legacy_guidance_escrow.sql" ||
		// 096 replaces the owner-owned audit retention/classification functions
		// and their SECURITY DEFINER prune (071 created/reassigned them to the
		// owner); only the owner may replace them (same reason as 071).
		base == "096_v4_audit_log_retention.sql" ||
		// 097 creates the public.college_listing_type enum, alters owner-owned
		// catalog.colleges and replaces its owner-owned SECURITY DEFINER facets
		// function (030/063/086); only the owner may create the type, ALTER the
		// table/policies or replace/own the function (same reason as 063/086).
		base == "097_v4_college_listing_types.sql" ||
		// 098 creates the crm guide-verification enum and FORCE-RLS crm tables
		// with foreign keys to owner-owned platform.users, then grants the app
		// role — only the owner may create them (same reason as 091).
		base == "098_v4_guide_kyc_and_review.sql" ||
		// 099 creates the crm offer/decision enums and FORCE-RLS tables with
		// foreign keys to owner-owned platform.users/catalog.colleges; only the
		// owner may create objects in the owner-owned crm schema (same reason as
		// 098).
		base == "099_v4_guide_concessions.sql" ||
		// 100 adds columns/constraints on the owner-owned crm.guide_profiles and
		// re-creates the CHECK on the owner-created crm.guide_kyc_documents; only
		// the owner may ALTER them (same reason as 092/093).
		base == "100_v4_guide_kyc_gps.sql" ||
		// 101 ALTERs the owner-owned legal_doc_type enum and the owner-created
		// crm.guide_agreements table (legacy FK + index); only the owner may do
		// either (same reason as 081/083).
		base == "101_v4_guide_agreement_doc_type.sql" ||
		// 102 toggles FORCE off the owner-owned FORCE-RLS system.terms_documents,
		// crm.guide_agreements and crm.guide_profiles tables around its
		// publication/alias writes (same reason as 082/084/085).
		base == "102_v4_guide_agreement_publication.sql" ||
		// 103–111 (V4.0) all touch objects the owner role created and owns —
		// catalog.colleges, crm.* FORCE-RLS tables and their SECURITY DEFINER
		// functions, catalog.course_definitions, student.student_preferences —
		// so they run through the owner pool like 062/086/097. 111 re-creates
		// crm.fn_public_guide_offers and ALTERs crm.guide_profiles.
		base == "103_v4_batch1_ui_completion.sql" ||
		base == "104_v4_batch1_reads_grants.sql" ||
		base == "105_v4_public_guide_offer_profile.sql" ||
		base == "106_v4_search_branch_cascade.sql" ||
		base == "107_v4_batch2_ops_tables.sql" ||
		base == "108_v4_batch3_moderation_and_routing.sql" ||
		base == "109_v4_discipline_cascade.sql" ||
		base == "110_v4_student_preference_questionnaire.sql" ||
		base == "111_v4_guide_offer_languages_savings_order.sql" ||
		// 112 adds external-source columns/indexes to owner-owned catalog.colleges
		// and toggles FORCE RLS around its AISHE backfill; only the owner may
		// ALTER the table (same reason as 097/103).
		base == "112_v4_college_dataset_import.sql" ||
		// 113 writes catalog.colleges / courses / college_category_links /
		// system.audit_log and toggles FORCE RLS around the seed (same reason
		// as 067/082/112); only the owner may ALTER the FORCE flag.
		base == "113_v4_college_directory_seed.sql" ||
		// 114 adds the Campus 360° columns + CHECK constraints to the
		// owner-created catalog.colleges table; only the owner may ALTER it
		// (same reason as 062/097/103/112).
		base == "114_v4_college_street_view_360.sql" ||
		// 115 (AY 2027–2028 guide billing model) alters owner-owned crm.leads
		// and crm.guidance_requests, creates the FORCE-RLS crm.credit_lots
		// table with a FK to platform.users, (re)defines the SECURITY DEFINER
		// pricing/tier/expiry functions reassigned to neondb_owner, and seeds
		// system.app_config pricing_master; only the owner may do any of it.
		base == "115_v4_guide_billing_model.sql" ||
		// 116 alters the owner-role crm_wallet_kind enum; 117 creates the
		// FORCE-RLS sponsor campaign tables with FKs to owner-owned
		// platform.users and catalog.colleges and (re)defines SECURITY DEFINER
		// campaign/billing functions reassigned to neondb_owner, so both route
		// through the owner pool (same reason as 056/057/115).
		base == "116_sponsor_campaign_enums.sql" ||
		base == "117_sponsor_campaigns.sql" ||
		// 118 (College Partner Commercial Model 2027–28) alters owner-owned
		// system.app_config and catalog.sponsor_campaigns, creates/redefines
		// SECURITY DEFINER money readers and campaign create reassigned to
		// neondb_owner, so it routes through the owner pool (same reason as
		// 115/117).
		base == "118_v4_college_partner_commercial_model.sql" ||
		// 119 creates the FORCE-RLS catalog.college_contract_terms table with
		// a FK to owner-owned catalog.colleges, redefines SECURITY DEFINER
		// money readers reassigned to neondb_owner and the campaign create
		// function, so it routes through the owner pool (same reason as
		// 115/118).
		base == "119_v4_partner_contract_terms.sql" ||
		// 121 grants INSERT on catalog.college_earnings to the runtime app
		// role; only the owner of the 053-created table may grant on it, so
		// it routes through the owner pool (same reason as 059/098).
		base == "121_v4_college_earnings_insert_grant.sql" ||
		// 122 creates SECURITY DEFINER readers reassigned to neondb_owner and
		// grants them to the app role; only the owner may do both.
		base == "122_v4_college_fee_readers.sql" ||
		// 123 grants SELECT, INSERT on the owner-created
		// catalog.college_score_events table; only its owner may grant.
		base == "123_v4_college_score_events_grants.sql" ||
		// 124 rewrites the RLS policy and FORCE flag on the owner-created
		// crm.guide_external_admissions table (107 ran through the owner
		// pool and reassigned it to neondb_owner); only the owner may ALTER
		// its policies or FORCE flag (SQLSTATE 42501 otherwise).
		base == "124_v4_external_admission_rls_hardening.sql" ||
		// 125 replaces the guide INSERT policy of that same owner-created
		// table, so it needs the owner pool for the same reason as 124.
		base == "125_v4_external_admission_insert_guard.sql" ||
		// 126 adds columns to that table and creates its guard trigger
		// function; only the owner may ALTER the table or create objects in
		// the owner-owned crm schema (same reason as 124/125).
		base == "126_v4_external_admission_review_trail.sql" ||
		// 127 adds review_reason and replaces the guard trigger function;
		// owner-only for the same reason as 126.
		base == "127_v4_external_admission_review_reason.sql" ||
		// 128 alters the owner-role crm_wallet_kind enum (same reason as 050/056).
		base == "128_v4_external_admission_credit_kinds.sql" ||
		// 129 alters the owner-created crm.guide_external_admissions table,
		// creates FORCE-RLS tables with FKs to owner-owned platform.users, and
		// creates SECURITY DEFINER functions reassigned to neondb_owner.
		base == "129_v4_external_admission_workflow.sql" ||
		// 130 creates indexes on that same owner-created table; only its
		// owner may create an index on it (same reason as 124/126).
		base == "130_v4_external_admission_pagination_indexes.sql" ||
		// 131 alters the guide_id foreign keys on that table and creates a
		// trigger function in the owner-owned crm schema; owner-only for the
		// same reason as 124/126/130.
		base == "131_v4_external_admission_cr9_cr11.sql" ||
		// 132 alters the owner-owned crm tables and creates an index on
		// crm.crm_students; only the table owner may run those statements.
		base == "132_guide_crm_followups.sql" ||
		// 135 creates FORCE-RLS tables with FKs to owner-owned platform.users
		// and reassigns the new SECURITY DEFINER functions to neondb_owner
		// (same reason as 129).
		base == "135_v4_dec31_external_admission_workflow.sql" ||
		// 136 (re)creates a policy and FORCE flag on the owner-created
		// engagement.academic_grievances table; only its owner may do so.
		base == "136_v4_second_dashboard_policies.sql" ||
		// 137 creates and seeds tables in the owner-owned engagement schema.
		base == "137_v4_second_dashboard_gov_and_digital_id.sql" ||
		// 138 (re)creates UPDATE policies on the owner-created KYC document
		// tables (091/098); only their owner may DROP/CREATE a policy.
		base == "138_v4_kyc_review_update_policies.sql" ||
		// 139 replaces the owner-owned SECURITY DEFINER functions 135 created
		// and reassigns crm.fn_notify_external_claim to neondb_owner.
		base == "139_v4_typed_notification_fanout.sql" ||
		// 140 creates a FORCE-RLS table with a FK in the owner-owned system
		// schema, writes and reassigns it to neondb_owner (same reason as 137).
		base == "140_v4_module_releases.sql" ||
		// 142 creates four FORCE-RLS tables with FKs in the owner-owned
		// engagement schema (same reason as 137).
		base == "142_v4_grievance_triage_and_nila_handoff.sql" ||
		// 141 replaces the owner-owned SECURITY DEFINER function
		// crm.fn_guide_reveal_contact (defined in 095); only its owner may
		// replace it.
		base == "141_v4_revoke_blocks_guidance_reveal.sql" ||
		// 143 replaces the same owner-owned SECURITY DEFINER function
		// crm.fn_guide_reveal_contact to enforce consent expiry.
		base == "143_v4_enforce_consent_expiry.sql" ||
		// 144 alters owner-owned FORCE-RLS tables (partner_requests,
		// guide_profiles, colleges, grievance_escalations, guidance_requests)
		// and creates FORCE-RLS tables; only their owner may do so.
		base == "144_v4_wave1_ops_actions.sql" ||
		// 145 creates FORCE-RLS tables in the owner-owned system schema with
		// SECURITY DEFINER functions reassigned to neondb_owner.
		base == "145_v4_wave2_partner_onboarding.sql" ||
		// 146 creates FORCE-RLS tables in the owner-owned system/catalog/crm
		// schemas with SECURITY DEFINER functions; only their owner may do so.
		base == "146_v4_wave3_partner_kyc_and_ops.sql" ||
		// 147 creates FORCE-RLS tables in the owner-owned engagement schema
		// with SECURITY DEFINER functions; only their owner may do so.
		base == "147_v4_wave4_college_grievances_and_nila_kb_versions.sql" ||
		// 148 creates FORCE-RLS tables in the owner-owned system schema with
		// SECURITY DEFINER functions; only their owner may do so.
		base == "148_v4_wave5_sla_engine.sql" ||
		base == "149_v4_wave6_career_hub.sql" ||
		base == "150_v4_wave7_learning_hub_and_benefits.sql" ||
		// 151 creates FORCE-RLS tables in the owner-owned payments schema with
		// SECURITY DEFINER functions reassigned to neondb_owner, and adds a
		// unique index on the owner-owned crm.wallet_txns table.
		base == "151_razorpay_gateway.sql"
}

// resolveFiles expands the migration/seed globs and applies the same filters
// the runner uses (demo seeds excluded by default; --migrations-only,
// --demo and --only narrow the set). It is pure file discovery so --plan can
// print the run without connecting to a database.
func resolveFiles(migrationsOnly, demoOnly bool, onlyMigration string) []string {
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
	return allFiles
}

// parseDSNHost extracts the host from a Postgres DSN for target logging and the
// --confirm-host assertion. Credentials and query parameters are discarded.
func parseDSNHost(dsn string) string {
	if dsn == "" {
		return ""
	}
	u, err := url.Parse(dsn)
	if err != nil || u.Hostname() == "" {
		// Fall back to manual extraction: user:pass@host:port/db.
		if at := strings.LastIndex(dsn, "@"); at >= 0 {
			rest := dsn[at+1:]
			if slash := strings.IndexAny(rest, "/?"); slash >= 0 {
				rest = rest[:slash]
			}
			if colon := strings.LastIndex(rest, ":"); colon >= 0 {
				rest = rest[:colon]
			}
			return rest
		}
		return ""
	}
	return u.Hostname()
}

func printSummary(ctx context.Context, pool *pgxpool.Pool) {
	queries := map[string]string{
		"users":    "SELECT count(*) FROM platform.users",
		"colleges": "SELECT count(*) FROM catalog.colleges",
		// Distinct from "colleges": a verified college below 100% completion is
		// hidden by the 063 visibility gate, so the operator sees the catalog is
		// dark (verified_colleges > 0, public_colleges 0) right after a run.
		"verified_colleges": "SELECT count(*) FROM catalog.colleges WHERE partner_status = 'verified' AND deleted_at IS NULL",
		"public_colleges":   "SELECT count(*) FROM catalog.colleges WHERE partner_status = 'verified' AND deleted_at IS NULL AND completion_percent = 100",
		"landing_partners":  "SELECT count(*) FROM system.landing_partners",
		"courses":           "SELECT count(*) FROM catalog.courses",
		"applications":      "SELECT count(*) FROM admissions.applications",
		"payments":          "SELECT count(*) FROM admissions.payments",
		"timeline":          "SELECT count(*) FROM admissions.application_timeline",
		"reviews":           "SELECT count(*) FROM catalog.reviews",
		"notifications":     "SELECT count(*) FROM engagement.notifications",
		"chats":             "SELECT count(*) FROM engagement.chats",
		"messages":          "SELECT count(*) FROM engagement.chat_messages",
		"audit_log":         "SELECT count(*) FROM system.audit_log",
		"states":            "SELECT count(*) FROM system.reference_states",
		"districts":         "SELECT count(*) FROM system.reference_districts",
		"terms_docs":        "SELECT count(*) FROM system.terms_documents",
		"important_dates":   "SELECT count(*) FROM system.important_dates",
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
