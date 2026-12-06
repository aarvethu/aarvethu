package db

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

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

// TestBuildPostgresConfigNeonColdStartTunables pins the pool settings that
// keep a Neon connection usable across a suspended compute: idle sockets are
// recycled inside the 5 min autosuspend window, dead sockets are noticed every
// 30s, and a stale connect_timeout in the DSN can no longer cap the boot dial
// at 10s.
func TestBuildPostgresConfigNeonColdStartTunables(t *testing.T) {
	cfg := config.DBConfig{
		DSN: "postgres://user:pass@localhost:5432/aarvethu?sslmode=disable&connect_timeout=10",
	}

	pgxConfig, err := buildPostgresConfig(cfg)
	if err != nil {
		t.Fatalf("buildPostgresConfig: %v", err)
	}

	if got := pgxConfig.MaxConnIdleTime; got != maxConnIdleTime {
		t.Errorf("MaxConnIdleTime = %v, want %v", got, maxConnIdleTime)
	}
	if got := pgxConfig.HealthCheckPeriod; got != healthCheckPeriod {
		t.Errorf("HealthCheckPeriod = %v, want %v", got, healthCheckPeriod)
	}
	if got := pgxConfig.ConnConfig.ConnectTimeout; got != defaultConnectTimeout {
		t.Errorf("ConnConfig.ConnectTimeout = %v, want %v (DB_CONNECT_TIMEOUT must win over the DSN)", got, defaultConnectTimeout)
	}

	cfg.ConnectTimeout = 45 * time.Second
	pgxConfig, err = buildPostgresConfig(cfg)
	if err != nil {
		t.Fatalf("buildPostgresConfig with override: %v", err)
	}
	if got := pgxConfig.ConnConfig.ConnectTimeout; got != 45*time.Second {
		t.Errorf("ConnConfig.ConnectTimeout = %v, want 45s", got)
	}
}

// TestPingWithRetryRecoversFromTransientFailure pins the retry loop: a failure
// that clears (Neon pooler resetting a socket during cold start) must not fail
// startup while attempts remain.
func TestPingWithRetryRecoversFromTransientFailure(t *testing.T) {
	calls := 0
	ping := func(context.Context) error {
		calls++
		if calls < 3 {
			return errors.New("dial tcp: i/o timeout")
		}
		return nil
	}

	err := pingWithRetry(context.Background(), ping, testRetryPolicy(5), testLogger())
	if err != nil {
		t.Fatalf("pingWithRetry returned %v, want success on attempt 3", err)
	}
	if calls != 3 {
		t.Fatalf("ping called %d times, want 3", calls)
	}
}

// TestPingWithRetryStopsAtAttemptBudget pins the upper bound: startup fails
// after the configured attempts instead of retrying forever, and the last
// database error is preserved for the caller.
func TestPingWithRetryStopsAtAttemptBudget(t *testing.T) {
	calls := 0
	cause := errors.New("connect: connection refused")
	ping := func(context.Context) error {
		calls++
		return cause
	}

	err := pingWithRetry(context.Background(), ping, testRetryPolicy(4), testLogger())
	if err == nil {
		t.Fatal("pingWithRetry returned nil, want failure after 4 attempts")
	}
	if calls != 4 {
		t.Fatalf("ping called %d times, want 4", calls)
	}
	if !errors.Is(err, cause) {
		t.Fatalf("error %v does not wrap the ping cause", err)
	}
}

// TestPingWithRetryRespectsDeadline pins the DB_CONNECT_TIMEOUT budget: a hung
// cold-start dial is cut at the context deadline rather than sleeping through
// the retry backoff.
func TestPingWithRetryRespectsDeadline(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()

	ping := func(ctx context.Context) error {
		<-ctx.Done()
		return ctx.Err()
	}

	start := time.Now()
	err := pingWithRetry(ctx, ping, retryPolicy{attempts: 5, base: time.Second, max: time.Second}, testLogger())
	if err == nil {
		t.Fatal("pingWithRetry returned nil, want deadline failure")
	}
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("error %v does not wrap context.DeadlineExceeded", err)
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("pingWithRetry blocked %v, want it to return at the 50ms deadline", elapsed)
	}
}

func testRetryPolicy(attempts int) retryPolicy {
	return retryPolicy{attempts: attempts, base: time.Millisecond, max: 2 * time.Millisecond}
}

func testLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}
