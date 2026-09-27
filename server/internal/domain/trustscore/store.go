package trustscore

import (
	"context"
	"encoding/json"
	"sync/atomic"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Store is an in-memory, atomically-swappable cache of the scoring rules.
// Reading system.app_config on every request is unnecessary and would trip the
// admin-only config policy for college/student requests; the rules change only
// when Super Admin saves them, so a cached snapshot is loaded through the
// SECURITY DEFINER helper and refreshed after writes.
type Store struct {
	repo *Repository
	cur  atomic.Pointer[Rules]
}

// NewStore creates a Store seeded with the default rules.
func NewStore(repo *Repository) *Store {
	s := &Store{repo: repo}
	def := DefaultRules()
	s.cur.Store(&def)
	return s
}

// Get returns the current scoring rules (never nil).
func (s *Store) Get() Rules {
	if r := s.cur.Load(); r != nil {
		return *r
	}
	return DefaultRules()
}

// Set atomically replaces the cached rules.
func (s *Store) Set(r Rules) { s.cur.Store(&r) }

// Refresh reloads every rule key from system.app_config and caches the result.
func (s *Store) Refresh(ctx context.Context, tx pgx.Tx) error {
	rules := DefaultRules()
	if err := s.loadKey(ctx, tx, "score_penalty_config", &rules.Penalties); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "score_bonus_config", &rules.Bonuses); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "score_cycle_reset", &rules.Cycle); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "support_contact", &rules.Support); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "payout_cycle", &rules.Payout); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "growth_levels", &rules.Growth); err != nil {
		return err
	}
	if err := s.loadKey(ctx, tx, "growth_tiers", &rules.GrowthTiers); err != nil {
		return err
	}
	s.Set(rules)
	return nil
}

// RefreshWithPool loads the rules using a fresh transaction with an explicit
// admin role GUC, so it succeeds regardless of the caller's session context
// (startup, background jobs, or an admin request).
func (s *Store) RefreshWithPool(ctx context.Context, pool *pgxpool.Pool) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return err
	}
	if err := s.Refresh(ctx, tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *Store) loadKey(ctx context.Context, tx pgx.Tx, key string, dst interface{}) error {
	var raw []byte
	err := tx.QueryRow(ctx, `SELECT system.fn_get_app_config($1)`, key).Scan(&raw)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil
		}
		return err
	}
	if len(raw) == 0 {
		return nil
	}
	// Missing keys leave the default in dst untouched.
	return json.Unmarshal(raw, dst)
}
