// Package cache provides a tiny key/value cache abstraction backed by Valkey.
// It exists so domain services can cache hot public aggregates without
// importing the Valkey client directly (AGENTS.md §3.5: cross-domain via
// interfaces). A nil *Valkey is a valid no-op cache — every Get is a miss and
// every Set is a no-op — so callers can degrade gracefully during a cache
// outage.
package cache

import (
	"context"
	"errors"
	"time"

	"github.com/valkey-io/valkey-go"
)

// ErrMiss is returned by Get when the key is absent or the cache is disabled.
var ErrMiss = errors.New("cache: miss")

// Cache is the minimal read-through cache surface used by services.
type Cache interface {
	Get(ctx context.Context, key string) (string, error)
	Set(ctx context.Context, key, value string, ttl time.Duration) error
}

// Valkey implements Cache over a shared Valkey client.
type Valkey struct {
	client valkey.Client
}

// New wraps a Valkey client. A nil client yields a no-op cache.
func New(client valkey.Client) *Valkey { return &Valkey{client: client} }

// Get returns the cached value or ErrMiss. Any Valkey error is treated as a
// miss so a cache outage can never fail a request.
func (v *Valkey) Get(ctx context.Context, key string) (string, error) {
	if v == nil || v.client == nil {
		return "", ErrMiss
	}
	s, err := v.client.Do(ctx, v.client.B().Get().Key(key).Build()).ToString()
	if err != nil {
		return "", ErrMiss
	}
	return s, nil
}

// Set stores a value with a TTL. Errors are non-fatal for the caller.
func (v *Valkey) Set(ctx context.Context, key, value string, ttl time.Duration) error {
	if v == nil || v.client == nil {
		return nil
	}
	return v.client.Do(ctx, v.client.B().Set().Key(key).Value(value).Ex(ttl).Build()).Error()
}

// Ensure *Valkey satisfies the interface at compile time.
var _ Cache = (*Valkey)(nil)
