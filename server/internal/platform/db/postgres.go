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

	if cfg.MaxConns > 0 {
		pgxConfig.MaxConns = int32(cfg.MaxConns)
	}
	if cfg.MinConns > 0 {
		pgxConfig.MinConns = int32(cfg.MinConns)
	}
	return pgxConfig, nil
}

// NewPostgres creates a pgx connection pool from cfg. It parses the max/min
// connection counts and pings the database to confirm connectivity.
func NewPostgres(ctx context.Context, cfg config.DBConfig) (*pgxpool.Pool, error) {
	pgxConfig, err := buildPostgresConfig(cfg)
	if err != nil {
		return nil, err
	}

	pool, err := pgxpool.NewWithConfig(ctx, pgxConfig)
	if err != nil {
		return nil, fmt.Errorf("create pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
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
