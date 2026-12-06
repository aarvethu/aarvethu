// Package db establishes real database connections used by all commands.
// server-architecture.md §3.2: config → pool → router → listen.
//
// No mocks are provided here (AGENTS.md §3.2 scope) — NewPostgres and NewValkey
// return live connections or an error.
package db

import (
	"context"
	"crypto/tls"
	"fmt"
	"log/slog"
	"net"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"
)

// defaultTimeout bounds connection health checks that do not receive their own
// deadline from the caller.
const defaultTimeout = 5 * time.Second

const (
	// defaultConnectTimeout mirrors config's DB_CONNECT_TIMEOUT default for
	// callers that build a DBConfig by hand (tests, one-off tools). A suspended
	// Neon compute needs several seconds to wake, so 10s was too tight.
	defaultConnectTimeout = 30 * time.Second
	// defaultConnectAttempts mirrors DB_CONNECT_ATTEMPTS.
	defaultConnectAttempts = 5
	// connectBackoffBase and connectBackoffMax bound the exponential delay
	// between boot attempts: 1s, 2s, 4s, 8s, then capped at 8s.
	connectBackoffBase = 1 * time.Second
	connectBackoffMax  = 8 * time.Second
	// keepalivePingTimeout bounds one keepalive ping. Deliberately longer than
	// defaultTimeout: the ping that wakes a suspended compute is the one that
	// must outlast the wake, and 5s failed at exactly the moment the compute
	// was coming back.
	keepalivePingTimeout = 15 * time.Second

	// maxConnIdleTime matches Neon's default autosuspend window (5 min): an
	// idle pooled socket is recycled before it can straddle a suspend, so the
	// pool never hands out a connection whose backend the compute dropped.
	maxConnIdleTime = 5 * time.Minute
	// healthCheckPeriod is half pgxpool's 1 min default. pgxpool only evicts
	// expired/dead connections on this tick, so a socket left dead by a
	// mid-suspend wake is discarded sooner instead of costing one request.
	healthCheckPeriod = 30 * time.Second
)

func connectTimeout(cfg config.DBConfig) time.Duration {
	if cfg.ConnectTimeout > 0 {
		return cfg.ConnectTimeout
	}
	return defaultConnectTimeout
}

func connectAttempts(cfg config.DBConfig) int {
	if cfg.ConnectAttempts > 0 {
		return cfg.ConnectAttempts
	}
	return defaultConnectAttempts
}

// buildPostgresConfig parses the DSN and applies pool sizing plus the query
// execution mode. Kept separate from NewPostgres so the settings are unit
// testable without a live database.
func buildPostgresConfig(cfg config.DBConfig) (*pgxpool.Config, error) {
	pgxConfig, err := pgxpool.ParseConfig(cfg.DSN)
	if err != nil {
		return nil, fmt.Errorf("parse DSN: %w", err)
	}

	// Use the extended protocol WITHOUT retaining a reusable prepared-statement
	// cache. pgx's default statement cache holds plans on pooled connections;
	// schema evolution (especially result-type changes such as the user_role
	// enum in migrations/040_guide_role.sql) invalidates those plans and makes
	// every request fail with "cached plan must not change result type"
	// (SQLSTATE 0A000) until the pool is recycled. QueryExecModeExec keeps
	// parameterized execution but never reuses a stale cached plan.
	pgxConfig.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec

	// One dial gets the whole boot budget. pgx's own default is longer, but
	// overriding it here keeps DB_CONNECT_TIMEOUT the single control (and beats
	// a stale connect_timeout carried in a Neon DSN from the dashboard).
	pgxConfig.ConnConfig.ConnectTimeout = connectTimeout(cfg)

	// Neon cold starts: never keep a socket past the suspend window, and notice
	// a dead one sooner than pgxpool's 1 min default. The keepalive loop
	// (StartKeepalive) refreshes idle sockets every DB_KEEPALIVE_INTERVAL, so a
	// running API keeps its pool warm well inside maxConnIdleTime.
	pgxConfig.MaxConnIdleTime = maxConnIdleTime
	pgxConfig.HealthCheckPeriod = healthCheckPeriod

	if cfg.MaxConns > 0 {
		pgxConfig.MaxConns = int32(cfg.MaxConns)
	}
	if cfg.MinConns > 0 {
		pgxConfig.MinConns = int32(cfg.MinConns)
	}
	return pgxConfig, nil
}

// retryPolicy is the bounded retry shape around the boot ping. Injectable so
// tests can run in milliseconds instead of the real 1s/2s/4s/8s schedule.
type retryPolicy struct {
	attempts int
	base     time.Duration
	max      time.Duration
}

func defaultRetryPolicy(attempts int) retryPolicy {
	if attempts < 1 {
		attempts = 1
	}
	return retryPolicy{attempts: attempts, base: connectBackoffBase, max: connectBackoffMax}
}

// pingWithRetry pings until it succeeds, the attempt budget runs out, or ctx
// expires. Every failed attempt is logged with the attempt number and the
// delay before the next one — never with the DSN: pgx reports host/user/
// database only, and the password cannot reach the log through this path.
func pingWithRetry(ctx context.Context, ping func(context.Context) error, policy retryPolicy, logger *slog.Logger) error {
	attempts := policy.attempts
	if attempts < 1 {
		attempts = 1
	}
	if logger == nil {
		logger = slog.Default()
	}

	var lastErr error
	delay := policy.base
	for attempt := 1; attempt <= attempts; attempt++ {
		if err := ping(ctx); err == nil {
			if attempt > 1 {
				logger.Info("postgres connected after retry", "attempt", attempt, "max_attempts", attempts)
			}
			return nil
		} else {
			lastErr = err
		}

		if attempt == attempts {
			break
		}
		if err := ctx.Err(); err != nil {
			logger.Error("postgres connect deadline exceeded",
				"attempt", attempt, "max_attempts", attempts, "error", lastErr)
			return fmt.Errorf("connect deadline exceeded after %d attempt(s): %w", attempt, lastErr)
		}

		logger.Warn("postgres ping failed, retrying",
			"attempt", attempt, "max_attempts", attempts, "retry_in", delay, "error", lastErr)

		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			logger.Error("postgres connect deadline exceeded",
				"attempt", attempt, "max_attempts", attempts, "error", lastErr)
			return fmt.Errorf("connect deadline exceeded after %d attempt(s): %w", attempt, lastErr)
		case <-timer.C:
		}
		if delay < policy.max {
			delay *= 2
			if delay > policy.max {
				delay = policy.max
			}
		}
	}

	logger.Error("postgres ping failed, attempts exhausted",
		"attempts", attempts, "error", lastErr)
	return fmt.Errorf("ping failed after %d attempt(s): %w", attempts, lastErr)
}

// NewPostgres creates a pgx connection pool from cfg. It parses the max/min
// connection counts and pings the database to confirm connectivity, retrying
// with exponential backoff inside the DB_CONNECT_TIMEOUT budget so a suspended
// Neon compute can cold-start instead of failing the first deploy.
func NewPostgres(ctx context.Context, cfg config.DBConfig) (*pgxpool.Pool, error) {
	pgxConfig, err := buildPostgresConfig(cfg)
	if err != nil {
		return nil, err
	}

	connectCtx, cancel := context.WithTimeout(ctx, connectTimeout(cfg))
	defer cancel()

	pool, err := pgxpool.NewWithConfig(connectCtx, pgxConfig)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	// pool.Ping is the injectable seam tests use through pingWithRetry; the
	// attempt budget stays bounded by connectCtx, so a slow cold start gets the
	// full timeout and a fast failure retries immediately.
	if err := pingWithRetry(connectCtx, pool.Ping, defaultRetryPolicy(connectAttempts(cfg)), slog.Default()); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping postgres: %w", err)
	}
	return pool, nil
}

// NewValkey creates a Valkey client from cfg and verifies connectivity with a
// PING round trip. The returned client must be closed by the caller.
//
// TLS is opt-in via cfg.TLS: managed Valkey providers (Aiven) require a TLS
// handshake (rediss://) while local Docker Valkey is plaintext. When TLS is
// enabled the ServerName is set to the host so the provider's certificate
// verifies against the full chain.
func NewValkey(ctx context.Context, cfg config.ValkeyConfig) (valkey.Client, error) {
	opt := valkey.ClientOption{
		InitAddress: []string{cfg.Addr},
		Password:    cfg.Password,
		SelectDB:    cfg.DB,
	}
	if cfg.TLS {
		opt.TLSConfig = &tls.Config{ServerName: hostOf(cfg.Addr)}
	}

	client, err := valkey.NewClient(opt)
	if err != nil {
		return nil, fmt.Errorf("create valkey client: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(ctx, defaultTimeout)
	defer cancel()
	if err := client.Do(pingCtx, client.B().Ping().Build()).Error(); err != nil {
		client.Close()
		return nil, fmt.Errorf("ping valkey: %w", err)
	}
	return client, nil
}

// hostOf strips the :port suffix from an addr so it can be used as the TLS
// ServerName (e.g. "valkey-abc.aivencloud.com:25061" → "valkey-abc.aivencloud.com").
func hostOf(addr string) string {
	if host, _, err := net.SplitHostPort(addr); err == nil {
		return host
	}
	return addr
}
