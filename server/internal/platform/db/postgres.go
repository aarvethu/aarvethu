// Package db establishes real database connections used by all commands.
// server-architecture.md §3.2: config → pool → router → listen.
//
// No mocks are provided here (AGENTS.md §3.2 scope) — NewPostgres and NewValkey
// return live connections or an error.
package db

import (
	"context"
	"fmt"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"
)

// defaultTimeout bounds connection health checks that do not receive their own
// deadline from the caller.
const defaultTimeout = 5 * time.Second

// NewPostgres creates a pgx connection pool from cfg. It parses the max/min
// connection counts and pings the database to confirm connectivity.
func NewPostgres(ctx context.Context, cfg config.DBConfig) (*pgxpool.Pool, error) {
	pgxConfig, err := pgxpool.ParseConfig(cfg.DSN)
	if err != nil {
		return nil, fmt.Errorf("parse DSN: %w", err)
	}
	if cfg.MaxConns > 0 {
		pgxConfig.MaxConns = int32(cfg.MaxConns)
	}
	if cfg.MinConns > 0 {
		pgxConfig.MinConns = int32(cfg.MinConns)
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
func NewValkey(ctx context.Context, cfg config.ValkeyConfig) (valkey.Client, error) {
	client, err := valkey.NewClient(valkey.ClientOption{
		InitAddress: []string{cfg.Addr},
		Password:    cfg.Password,
		SelectDB:    cfg.DB,
	})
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
