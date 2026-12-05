// Package main seeds the five local-development RBAC accounts.
//
//	go run ./cmd/seeddev            (from server/)
//	make seed-dev-roles             (repo root)
//
// It is idempotent: scripts/seed_dev_roles.sql keys every row on a fixed UUID
// so re-running updates in place. The whole file runs in one transaction with
// RLS FORCE temporarily lifted (the same Neon-safe window cmd/migrate uses),
// and it refuses to run against a production ENV or a non-local host.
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

const seedFile = "scripts/seed_dev_roles.sql"

var rlsSchemas = []string{"platform", "student", "crm", "catalog", "admissions"}

func main() {
	confirmHost := flag.String("confirm-host", "", "required when the DSN host is not local")
	dsnFlag := flag.String("dsn", "", "database DSN (defaults to $SEEDDEV_DSN, then DB_MAINT_DSN)")
	flag.Parse()

	if err := run(*confirmHost, *dsnFlag); err != nil {
		fmt.Fprintln(os.Stderr, "seed-dev-roles:", err)
		os.Exit(1)
	}
}

func run(confirmHost, dsnFlag string) error {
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
	if cfg.IsProduction() {
		return errors.New("refusing to seed development accounts with ENV=production")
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

	body, err := os.ReadFile(seedFile)
	if err != nil {
		return fmt.Errorf("read %s (run from server/): %w", seedFile, err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return fmt.Errorf("connect: %w", err)
	}
	defer pool.Close()

	host := pool.Config().ConnConfig.Host
	if !isLocalHost(host) && confirmHost != host {
		return fmt.Errorf("target host %q is not local; re-run with --confirm-host=%s", host, host)
	}
	fmt.Printf("seeding %s into %s/%s\n", seedFile, host, pool.Config().ConnConfig.Database)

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

	return report(ctx, pool)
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
