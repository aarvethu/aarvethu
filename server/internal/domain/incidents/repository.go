// Package incidents is the domain layer for the incident console: read/query
// and status mutations against system.incident_log, plus the public client
// report endpoint. Reads run through the request's RLS transaction (the
// admin/support read policy applies); client reports ride the same async
// Recorder as server capture (single write path, §3.5), so an anonymous crash
// never blocks on a database round-trip.
package incidents

import (
	"context"

	"github.com/aarvethu/server/internal/platform/incident"
)

// Repository is the data-access layer over the incident store.
type Repository struct {
	store *incident.Store
}

// NewRepository wraps the platform incident store.
func NewRepository(store *incident.Store) *Repository { return &Repository{store: store} }

// List returns incidents under a filter plus the total count.
func (r *Repository) List(ctx context.Context, q incident.Querier, f incident.Filter) ([]incident.Record, int, error) {
	return r.store.List(ctx, q, f)
}

// Get returns one incident by id.
func (r *Repository) Get(ctx context.Context, q incident.Querier, id string) (*incident.Record, error) {
	return r.store.Get(ctx, q, id)
}

// Metrics returns the console KPI counters.
func (r *Repository) Metrics(ctx context.Context, q incident.Querier) (*incident.Metrics, error) {
	return r.store.Metrics(ctx, q)
}

// Timeseries returns hourly buckets for the trend chart.
func (r *Repository) Timeseries(ctx context.Context, q incident.Querier, hours int) ([]incident.Bucket, error) {
	return r.store.Timeseries(ctx, q, hours)
}

// SetStatus updates one incident's status.
func (r *Repository) SetStatus(ctx context.Context, q incident.Querier, id, status, by string) (*incident.Record, error) {
	return r.store.SetStatus(ctx, q, id, status, by)
}
