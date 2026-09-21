package db

import (
	"testing"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/jackc/pgx/v5"
)

// TestBuildPostgresConfigUsesExecMode pins the query execution mode. pgx's
// default prepared-statement cache retains plans on pooled connections, which
// schema/result-type changes invalidate ("cached plan must not change result
// type", SQLSTATE 0A000). QueryExecModeExec avoids that class of failure while
// keeping parameterized execution. This guard prevents the setting from being
// silently removed.
func TestBuildPostgresConfigUsesExecMode(t *testing.T) {
	cfg := config.DBConfig{
		DSN:      "postgres://user:pass@localhost:5432/aarvethu?sslmode=disable",
		MaxConns: 10,
		MinConns: 2,
	}

	pgxConfig, err := buildPostgresConfig(cfg)
	if err != nil {
		t.Fatalf("buildPostgresConfig: %v", err)
	}

	if got, want := pgxConfig.ConnConfig.DefaultQueryExecMode, pgx.QueryExecModeExec; got != want {
		t.Fatalf("DefaultQueryExecMode = %v, want %v", got, want)
	}
	if pgxConfig.MaxConns != 10 {
		t.Errorf("MaxConns = %d, want 10", pgxConfig.MaxConns)
	}
	if pgxConfig.MinConns != 2 {
		t.Errorf("MinConns = %d, want 2", pgxConfig.MinConns)
	}
}

// TestBuildPostgresConfigBadDSN ensures a malformed DSN errors rather than
// silently producing a zero-value config.
func TestBuildPostgresConfigBadDSN(t *testing.T) {
	if _, err := buildPostgresConfig(config.DBConfig{DSN: "://not a dsn"}); err == nil {
		t.Fatal("expected error for malformed DSN, got nil")
	}
}
