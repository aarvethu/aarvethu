// keepalive.go keeps a scale-to-zero Postgres compute (Neon) awake while the
// API runs. pgxpool's background health check only removes expired connections;
// it never pings idle ones, so without an explicit ping loop the first request
// after an idle period pays the full cold-wake penalty and can exceed the
// client's request deadline (server-architecture.md §3.2, DEPLOYMENT.md §6).
package db

import (
	"context"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// StartKeepalive starts a goroutine that pings pool every interval until ctx is
// cancelled (or the returned stop function is called). interval <= 0 disables
// the loop and returns a no-op stop. Each ping is bounded by defaultTimeout so a
// hung connection cannot stall the ticker. One round trip per interval is
// negligible cost and keeps Neon from suspending under normal traffic.
func StartKeepalive(ctx context.Context, pool *pgxpool.Pool, interval time.Duration) func() {
	if interval <= 0 {
		return func() {}
	}

	ctx, cancel := context.WithCancel(ctx)
	go func() {
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				pingCtx, pingCancel := context.WithTimeout(ctx, keepalivePingTimeout)
				if err := pool.Ping(pingCtx); err != nil {
					slog.Warn("db keepalive ping failed", "error", err)
				}
				pingCancel()
			}
		}
	}()
	return cancel
}
