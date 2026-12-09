// Command importcolleges is the AARVETHU college-directory bulk importer.
//
// It reads the AISHE-derived directory shipped under
// aarvethu-changes/AARVETHU_India_College_Profiles (1)/ (36 state CSVs, 71k
// institutions) and imports every record as a public AARVETHU Information
// Listing (listing_type = 'information_listing'), never as a verified partner.
//
// The import is idempotent: catalog.colleges.external_source/external_code
// (migration 112) carries the AISHE code and a partial unique index makes a
// re-run update the same row instead of inserting a duplicate. Verified
// partners are never downgraded: a partner college that already holds the AISHE
// code is adopted (code stamped) and left untouched otherwise.
//
// Run from server/:
//
//	go run ./cmd/importcolleges --dry-run
//	go run ./cmd/importcolleges --confirm-host=<host> [--publish=false]
//
// Migrations are manual (AGENTS.md §3.10). The write path requires the owner
// DSN (DB_MAINT_DSN) because catalog.colleges runs with FORCE ROW LEVEL
// SECURITY; the importer briefly relaxes only FORCE inside its transaction,
// exactly like cmd/migrate.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/config"
)

const (
	defaultDataset = "aarvethu-changes/AARVETHU_India_College_Profiles (1)"
	batchTag       = "aishe-directory"
)

type options struct {
	dataset   string
	dsn       string
	confirm   string
	dryRun    bool
	publish   bool
	limit     int
	states    string
	verbose   bool
	noCourses bool
	emitSQL   string
}

func main() {
	if err := run(); err != nil {
		slog.Error("importcolleges failed", "error", err)
		os.Exit(1)
	}
}

func run() error {
	var opt options
	flag.StringVar(&opt.dataset, "dataset", "", "dataset directory (default: search upward for "+defaultDataset+")")
	flag.StringVar(&opt.dsn, "dsn", "", "database DSN (default: DB_MAINT_DSN, else DB_DSN from server/.env)")
	flag.StringVar(&opt.confirm, "confirm-host", "", "required for a non-local database: must equal the DSN host")
	flag.BoolVar(&opt.dryRun, "dry-run", false, "read the dataset, resolve mapping and deduplicate, write nothing")
	flag.BoolVar(&opt.publish, "publish", true, "publish imported Information Listings (listing_published)")
	flag.IntVar(&opt.limit, "limit", 0, "import at most N colleges (0 = all; useful for a smoke test)")
	flag.StringVar(&opt.states, "states", "", "comma-separated state names/aliases to restrict the import (empty = all)")
	flag.BoolVar(&opt.verbose, "verbose", false, "log one line per college")
	flag.BoolVar(&opt.noCourses, "no-courses", false, "skip course rows entirely")
	flag.StringVar(&opt.emitSQL, "emit-sql", "", "write the seed migration for this dataset to this path (read-only; no database writes)")
	flag.Parse()

	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelInfo})))

	if err := config.LoadEnvFile(".env"); err != nil {
		return fmt.Errorf("load server/.env: %w", err)
	}

	dir := opt.dataset
	if dir == "" {
		found, err := findDataset()
		if err != nil {
			return err
		}
		dir = found
	}

	ds := &dataset{dir: dir}
	if err := ds.load(opt.states); err != nil {
		return err
	}
	slog.Info("dataset loaded",
		"dir", ds.dir, "as_of", ds.asOf.Format("2006-01-02"),
		"files", len(ds.files), "colleges", len(ds.colleges),
		"course_strings", ds.courseStrings, "rows_with_courses", ds.rowsWithCourses)

	ds.classify()
	if opt.limit > 0 && opt.limit < len(ds.colleges) {
		ds.colleges = ds.colleges[:opt.limit]
	}

	// --emit-sql renders the same classified set the live importer would stage
	// into a committed seed migration; it reads the course vocabulary only and
	// never writes to the database.
	if opt.emitSQL != "" {
		return ds.emit(opt)
	}

	// A dry run still opens the database when one is configured: duplicate
	// detection against the live catalog is the point of the report. Without a
	// reachable database it degrades to the offline numbers.
	dsn := firstNonEmpty(opt.dsn, os.Getenv("DB_MAINT_DSN"), os.Getenv("DB_DSN"))
	if dsn == "" {
		if !opt.dryRun {
			return errors.New("no DSN: pass --dsn or set DB_MAINT_DSN / DB_DSN in server/.env")
		}
		slog.Warn("no DSN configured; dry run continues without duplicate detection")
		return ds.printReport(nil, opt)
	}

	host, err := dsnHost(dsn)
	if err != nil {
		return err
	}
	slog.Info("database target", "host", host, "dry_run", opt.dryRun, "publish", opt.publish)
	if !isLocalHost(host) {
		if opt.confirm == "" {
			return fmt.Errorf("refusing to write to a non-local database %q without --confirm-host=%s", host, host)
		}
		if !strings.EqualFold(opt.confirm, host) {
			return fmt.Errorf("--confirm-host=%q does not match the DSN host %q", opt.confirm, host)
		}
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		if opt.dryRun {
			slog.Warn("database unreachable; dry run continues offline", "error", err)
			return ds.printReport(nil, opt)
		}
		return fmt.Errorf("connect database: %w", err)
	}
	defer conn.Close(context.Background())

	// A dry run executes the same SQL inside a transaction that is always
	// rolled back, so the report reflects exactly what a write would do (and
	// proves the statements are valid) without changing a row.
	tx, err := conn.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(context.Background()) //nolint:errcheck // dry run or after commit

	if err := openImportWindow(ctx, tx); err != nil {
		return err
	}
	start := time.Now()
	res, err := importColleges(ctx, tx, ds, opt)
	if err != nil {
		return err
	}
	if opt.dryRun {
		return ds.printReport(res, opt)
	}
	if err := closeImportWindow(ctx, tx); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit import: %w", err)
	}
	slog.Info("import committed", "took", time.Since(start).Round(time.Millisecond))
	return ds.printReport(res, opt)
}

// findDataset walks up from the working directory looking for the shipped
// directory. The importer normally runs from server/, so the repo root is one
// level up; the walk keeps `go run` working from any subdirectory.
func findDataset() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for i := 0; i < 8; i++ {
		cand := filepath.Join(dir, defaultDataset)
		if st, statErr := os.Stat(cand); statErr == nil && st.IsDir() {
			return cand, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return "", fmt.Errorf("dataset directory not found; pass --dataset=<path to %q>", defaultDataset)
}

func dsnHost(dsn string) (string, error) {
	u, err := url.Parse(dsn)
	if err != nil {
		return "", fmt.Errorf("parse DSN: %w", err)
	}
	if u.Hostname() == "" {
		return "", errors.New("DSN has no host")
	}
	return u.Hostname(), nil
}

func isLocalHost(host string) bool {
	switch strings.ToLower(host) {
	case "localhost", "127.0.0.1", "::1", "host.docker.internal":
		return true
	}
	return strings.HasSuffix(strings.ToLower(host), ".local")
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
