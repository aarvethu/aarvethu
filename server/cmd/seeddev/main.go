// Package main seeds the five QA/development RBAC accounts.
//
//	go run ./cmd/seeddev                                  (local from server/)
//	go run ./cmd/seeddev --allow-remote-qa --confirm-host=<host> --dsn <neon-dsn>
//	go run ./cmd/seeddev --cleanup --allow-remote-qa --confirm-host=<host> --dsn <neon-dsn>
//	make seed-dev-roles                                   (repo root)
//
// It is idempotent: scripts/seed_dev_roles.sql keys every row on a fixed UUID
// so re-running updates in place. --cleanup instead runs
// scripts/cleanup_qa_accounts.sql, which removes the five accounts and the test
// college. Both files run in one transaction with RLS FORCE temporarily lifted
// (the same Neon-safe window cmd/migrate uses).
//
// Remote safety (user-directed 2026-12-06): a non-local host is refused unless
// --allow-remote-qa is passed AND --confirm-host matches, and ENV=production is
// refused unless --allow-remote-qa is passed. That flag exists only for the
// visual-QA walkthrough against a staging/prod database; drop the accounts with
// --cleanup afterwards and set QA_TEST_ACCOUNTS_ENABLED=false.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aarvethu/server/internal/platform/config"
)

const (
	seedFile    = "scripts/seed_dev_roles.sql"
	cleanupFile = "scripts/cleanup_qa_accounts.sql"
)

var rlsSchemas = []string{"platform", "student", "crm", "catalog", "admissions"}

func main() {
	confirmHost := flag.String("confirm-host", "", "required when the DSN host is not local")
	dsnFlag := flag.String("dsn", "", "database DSN (defaults to $SEEDDEV_DSN, then DB_MAINT_DSN)")
	allowRemote := flag.Bool("allow-remote-qa", false, "intentional visual-QA run against a non-local/Neon or ENV=production database")
	cleanup := flag.Bool("cleanup", false, "delete the five QA test accounts and the test college instead of seeding")
	flag.Parse()

	if err := run(*confirmHost, *dsnFlag, *allowRemote, *cleanup); err != nil {
		fmt.Fprintln(os.Stderr, "seed-dev-roles:", err)
		os.Exit(1)
	}
}

func run(confirmHost, dsnFlag string, allowRemoteQA, cleanup bool) error {
	// server/.env is optional: an exported environment wins.
	if _, err := os.Stat(".env"); err == nil {
		if err := config.LoadEnvFile(".env"); err != nil {
			return fmt.Errorf("load .env: %w", err)
		}
	}
	cfg, err := config.Load()
	if err != nil {
		return fmt.Errorf("load config: %w", err)
	}
	// ENV=production is never seeded by accident: only the explicit
	// --allow-remote-qa flag opens that door (2026-12-06).
	if cfg.IsProduction() && !allowRemoteQA {
		return errors.New("refusing to seed development accounts with ENV=production (pass --allow-remote-qa only for the visual-QA walkthrough)")
	}
	// The DSN order is deliberate: an explicit --dsn (or SEEDDEV_DSN) wins, so a
	// server/.env pointed at Neon can never be seeded by accident.
	dsn := dsnFlag
	if dsn == "" {
		dsn = os.Getenv("SEEDDEV_DSN")
	}
	if dsn == "" {
		dsn = cfg.DB.MaintDSN
	}
	if dsn == "" {
		return errors.New("no database DSN (set --dsn, SEEDDEV_DSN, or DB_MAINT_DSN)")
	}

	srcFile := seedFile
	if cleanup {
		srcFile = cleanupFile
	}
	body, err := os.ReadFile(srcFile)
	if err != nil {
		return fmt.Errorf("read %s (run from server/): %w", srcFile, err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	defer pool.Close()

	host := pool.Config().ConnConfig.Host
	if !isLocalHost(host) {
		if !allowRemoteQA {
			return fmt.Errorf("target host %q is not local; a remote run is QA-only — re-run with --allow-remote-qa --confirm-host=%s", host, host)
		}
		if confirmHost != host {
			return fmt.Errorf("target host %q is not local; re-run with --allow-remote-qa --confirm-host=%s", host, host)
		}
		fmt.Printf("WARNING: remote QA target %s (allow-remote-qa)\n", host)
	}
	verb := "seeding"
	if cleanup {
		verb = "cleaning up"
	}
	fmt.Printf("%s %s on %s/%s\n", verb, srcFile, host, pool.Config().ConnConfig.Database)

	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := setForceRLS(ctx, tx, false); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, string(body)); err != nil {
		return fmt.Errorf("apply seed: %w", err)
	}
	if err := setForceRLS(ctx, tx, true); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit: %w", err)
	}

	if cleanup {
		return reportCleanup(ctx, pool)
	}
	return report(ctx, pool)
}

// reportCleanup asserts that none of the five QA accounts remain.
func reportCleanup(ctx context.Context, pool *pgxpool.Pool) error {
	var n int
	err := pool.QueryRow(ctx, `
		SELECT count(*)
		  FROM platform.users u
		 WHERE u.email IN ('student.test@aarvethu.local','guide.test@aarvethu.local',
		                   'registrar@testcollege.edu.in','support.test@aarvethu.local',
		                   'admin.test@aarvethu.local')`).Scan(&n)
	if err != nil {
		return fmt.Errorf("verify cleanup: %w", err)
	}
	if n != 0 {
		return fmt.Errorf("cleanup left %d QA account(s) behind", n)
	}
	fmt.Println("cleanup complete: 0 of 5 QA accounts remain")
	return nil
}

// setForceRLS toggles FORCE ROW LEVEL SECURITY on every forced table in the
// schemas this seed touches. DDL is transactional, so a failed seed rolls the
// flags back with the data.
func setForceRLS(ctx context.Context, tx pgx.Tx, force bool) error {
	if force {
		// Restore only the tables that were forced before this run.
		rows, err := tx.Query(ctx, `
			SELECT schema_name, table_name FROM pg_temp._seeddev_forced_rls`)
		if err != nil {
			return fmt.Errorf("read restore list: %w", err)
		}
		var stmts []string
		for rows.Next() {
			var schema, table string
			if err := rows.Scan(&schema, &table); err != nil {
				rows.Close()
				return err
			}
			stmts = append(stmts, fmt.Sprintf(`ALTER TABLE %q.%q FORCE ROW LEVEL SECURITY`, schema, table))
		}
		rows.Close()
		for _, stmt := range stmts {
			if _, err := tx.Exec(ctx, stmt); err != nil {
				return fmt.Errorf("re-force RLS: %w", err)
			}
		}
		return nil
	}

	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE IF NOT EXISTS _seeddev_forced_rls AS
		SELECT n.nspname AS schema_name, c.relname AS table_name
		  FROM pg_class c
		  JOIN pg_namespace n ON n.oid = c.relnamespace
		 WHERE c.relkind = 'r' AND c.relforcerowsecurity
		   AND n.nspname = ANY($1)`, rlsSchemas); err != nil {
		return fmt.Errorf("capture forced tables: %w", err)
	}

	rows, err := tx.Query(ctx, `SELECT schema_name, table_name FROM pg_temp._seeddev_forced_rls`)
	if err != nil {
		return fmt.Errorf("read forced tables: %w", err)
	}
	var stmts []string
	for rows.Next() {
		var schema, table string
		if err := rows.Scan(&schema, &table); err != nil {
			rows.Close()
			return err
		}
		stmts = append(stmts, fmt.Sprintf(`ALTER TABLE %q.%q NO FORCE ROW LEVEL SECURITY`, schema, table))
	}
	rows.Close()
	for _, stmt := range stmts {
		if _, err := tx.Exec(ctx, stmt); err != nil {
			return fmt.Errorf("unforce RLS: %w", err)
		}
	}
	return nil
}

// report prints the seeded rows so a run is self-evidencing.
func report(ctx context.Context, pool *pgxpool.Pool) error {
	rows, err := pool.Query(ctx, `
		SELECT u.role::text, u.email::text, coalesce(u.mobile, '-'),
		       coalesce(u.student_id, '-'), u.email_verified_at IS NOT NULL,
		       u.mobile_verified_at IS NOT NULL
		  FROM platform.users u
		 WHERE u.email IN ('student.test@aarvethu.local','guide.test@aarvethu.local',
		                   'registrar@testcollege.edu.in','support.test@aarvethu.local',
		                   'admin.test@aarvethu.local')
		 ORDER BY u.role::text`)
	if err != nil {
		return fmt.Errorf("verify: %w", err)
	}
	defer rows.Close()

	fmt.Printf("%-9s %-32s %-12s %-16s %-7s %s\n", "ROLE", "EMAIL", "MOBILE", "STUDENT_ID", "EMAILV", "MOBILEV")
	n := 0
	for rows.Next() {
		var role, email, mobile, studentID string
		var emailV, mobileV bool
		if err := rows.Scan(&role, &email, &mobile, &studentID, &emailV, &mobileV); err != nil {
			return err
		}
		fmt.Printf("%-9s %-32s %-12s %-16s %-7t %t\n", role, email, mobile, studentID, emailV, mobileV)
		n++
	}
	if err := rows.Err(); err != nil {
		return err
	}
	if n != 5 {
		return fmt.Errorf("expected 5 seeded accounts, found %d", n)
	}
	return nil
}

func isLocalHost(host string) bool {
	h := strings.ToLower(host)
	return h == "" || h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "host.docker.internal"
}
