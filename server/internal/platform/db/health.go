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
	// Pool exposes pgxpool saturation so a slow /healthz can be attributed to a
	// cold dependency rather than pool starvation without log archaeology.
	Pool *PoolStats `json:"pool,omitempty"`
	// Catalog is an additive, non-fatal public-catalog visibility signal so a
	// dark catalog (verified colleges exist but the 063 gate hides them all) is
	// observable on the health surface without log archaeology. It never changes
	// Status: /healthz must never read as unhealthy (AGENTS §3.9), so an uptime
	// monitor keyword-checks catalog.dark instead and Render never pulls the
	// service. Memoized for catalogVisibilityMemoTTL to keep Render's frequent
	// health pings off Neon.
	Catalog *CatalogVisibility `json:"catalog,omitempty"`
}

// CatalogVisibility is the /healthz dark-catalog summary: how many colleges are
// verified and how many clear the 100% completion gate.
type CatalogVisibility struct {
	Verified int  `json:"verified"`
	Public   int  `json:"public"`
	Dark     bool `json:"dark"`
}

// catalogVisibilityMemoTTL bounds how often /healthz recomputes the counts.
const catalogVisibilityMemoTTL = 60 * time.Second

var (
	catalogVisibilityMu  sync.Mutex
	catalogVisibilityVal *CatalogVisibility
	catalogVisibilityAt  time.Time
)

// catalogVisibilityCached returns the visibility summary, recomputing at most
// once per TTL. On a query error it returns the last known value (possibly nil)
// rather than failing: the health signal is advisory and must never turn a
// blip into a 503.
func catalogVisibilityCached(ctx context.Context, pool *pgxpool.Pool) *CatalogVisibility {
	catalogVisibilityMu.Lock()
	defer catalogVisibilityMu.Unlock()
	if catalogVisibilityVal != nil && time.Since(catalogVisibilityAt) < catalogVisibilityMemoTTL {
		return catalogVisibilityVal
	}
	verified, public, err := VisibilityCounts(ctx, pool)
	if err != nil {
		return catalogVisibilityVal
	}
	catalogVisibilityVal = &CatalogVisibility{
		Verified: verified,
		Public:   public,
		Dark:     ShouldWarnPublicCatalog(verified, public),
	}
	catalogVisibilityAt = time.Now()
	return catalogVisibilityVal
}

// PoolStats is a credential-free snapshot of pgxpool state.
type PoolStats struct {
	MaxConns          int32   `json:"max_conns"`
	TotalConns        int32   `json:"total_conns"`
	IdleConns         int32   `json:"idle_conns"`
	AcquiredConns     int32   `json:"acquired_conns"`
	AcquireCount      int64   `json:"acquire_count"`
	AcquireDurationMS float64 `json:"acquire_duration_ms"`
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

	stat := pool.Stat()
	probe.Pool = &PoolStats{
		MaxConns:          stat.MaxConns(),
		TotalConns:        stat.TotalConns(),
		IdleConns:         stat.IdleConns(),
		AcquiredConns:     stat.AcquiredConns(),
		AcquireCount:      stat.AcquireCount(),
		AcquireDurationMS: milliseconds(stat.AcquireDuration()),
	}

	// Additive, memoized, non-fatal: a dark catalog is visible here but never
	// degrades Status.
	probe.Catalog = catalogVisibilityCached(ctx, pool)

	probe.Status = "ok"
	if !probe.Postgres.OK || !probe.Valkey.OK {
		probe.Status = "degraded"
	}
	return probe
}

func milliseconds(d time.Duration) float64 {
	return float64(d.Microseconds()) / 1000
}
