// health.go implements the dependency diagnostics documented in
// server-architecture.md §3.2 and DEPLOYMENT.md §6.
package db

import (
	"context"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/valkey-io/valkey-go"
)

// DependencyProbe is the public health shape for one stateful dependency.
type DependencyProbe struct {
	OK        bool    `json:"ok"`
	LatencyMS float64 `json:"latency_ms"`
}

// HealthProbe reports live Postgres and Valkey round-trip latency. It exposes
// no hostnames or credentials and is safe for the unauthenticated /healthz.
type HealthProbe struct {
	Status   string          `json:"status"`
	Postgres DependencyProbe `json:"postgres"`
	Valkey   DependencyProbe `json:"valkey"`
}

// ProbeDependencies pings Postgres and Valkey concurrently so one slow
// dependency does not hide the other's measured round-trip time.
func ProbeDependencies(ctx context.Context, pool *pgxpool.Pool, client valkey.Client) HealthProbe {
	var probe HealthProbe
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		start := time.Now()
		err := pool.Ping(ctx)
		probe.Postgres = DependencyProbe{OK: err == nil, LatencyMS: milliseconds(time.Since(start))}
	}()
	go func() {
		defer wg.Done()
		start := time.Now()
		err := client.Do(ctx, client.B().Ping().Build()).Error()
		probe.Valkey = DependencyProbe{OK: err == nil, LatencyMS: milliseconds(time.Since(start))}
	}()
	wg.Wait()
	probe.Status = "ok"
	if !probe.Postgres.OK || !probe.Valkey.OK {
		probe.Status = "degraded"
	}
	return probe
}

func milliseconds(d time.Duration) float64 {
	return float64(d.Microseconds()) / 1000
}
