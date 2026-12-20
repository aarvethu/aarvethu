package middleware

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// RLS acquires a pgx connection and sets transaction-scoped session variables
// so PostgreSQL RLS policies see the correct user context.
// server-architecture.md §4.2.
//
// Bypass routes (they must acquire ZERO DB connections while idle):
//   - /healthz            performs its own explicit, timed dependency probes.
//   - /api/ws?ticket=…  the realtime WebSocket upgrade (server-architecture §5.6a).
//     The handshake performs no DB work; per-topic authorization later runs a
//     short RLS-scoped transaction on demand.
//   - ?timeout=…         legacy long-poll routes. DEPRECATED — the realtime
//     WebSocket replaced long-polling; the param is kept only for compat.
//
// After-commit callbacks: services register side effects (e.g. realtime publish)
// via AfterCommit(ctx, fn). They run after a successful tx.Commit so subscribers
// never refetch before the row is visible (the commit-race fix, §5.6a). On
// bypass/no-tx routes the callbacks run immediately.
func RLS(pool *pgxpool.Pool, statementTimeout time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := r.Context()

			// Attach the after-commit callback slice to the request context so
			// services can register post-commit side effects (realtime publish).
			fns := &[]func(){}
			ctx = context.WithValue(ctx, afterCommitKey{}, fns)

			// Bypass routes: health probe + realtime WS upgrade + legacy long-poll.
			if r.URL.Path == "/healthz" || r.URL.Path == "/api/ws" || r.URL.Query().Get("timeout") != "" {
				next.ServeHTTP(w, r.WithContext(ctx))
				runAfterCommit(ctx)
				return
			}

			conn, err := pool.Acquire(ctx)
			if err != nil {
				phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "database unavailable")
				return
			}
			defer conn.Release()

			tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
			if err != nil {
				phttp.Fail(w, http.StatusServiceUnavailable, phttp.CodeServiceUnavailable, "database unavailable")
				return
			}

			if err := SetRLSConfig(ctx, tx, statementTimeout); err != nil {
				_ = tx.Rollback(ctx)
				phttp.Fail(w, http.StatusInternalServerError, phttp.CodeInternal, "rls setup failed")
				return
			}

			// Inject transaction into context for handlers.
			// Wrap the writer so we can detect error responses and rollback.
			ctx = context.WithValue(ctx, txKey{}, tx)
			sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(sw, r.WithContext(ctx))

			// Commit on success (2xx/3xx), rollback on error (4xx/5xx).
			if sw.status >= 400 {
				_ = tx.Rollback(ctx)
				// No after-commit side effects on error.
				return
			}
			if err := tx.Commit(ctx); err != nil {
				_ = tx.Rollback(ctx)
				return
			}
			// Publish side effects only after the data is committed & visible.
			runAfterCommit(ctx)
		})
	}
}

type txKey struct{}

// WithTx attaches tx to ctx as the request transaction, the same key the RLS
// middleware writes. Exported so handler tests can inject a stub transaction
// without opening a database connection.
func WithTx(ctx context.Context, tx pgx.Tx) context.Context {
	return context.WithValue(ctx, txKey{}, tx)
}

// GetTx retrieves the pgx transaction from context (set by RLS middleware).
func GetTx(ctx context.Context) pgx.Tx {
	if v, ok := ctx.Value(txKey{}).(pgx.Tx); ok {
		return v
	}
	return nil
}

// SetRLSConfig sets the transaction-scoped session variables from the auth
// context on the given transaction. Shared by the RLS middleware and the
// realtime authorizer (§5.6a) so the RLS SQL lives in one place.
//
// NB: PostgreSQL's SET command does not accept bind parameters, so we use
// set_config(name, value, is_local=true) which does. is_local=true scopes the
// change to the current transaction, matching SET LOCAL.
func SetRLSConfig(ctx context.Context, tx pgx.Tx, statementTimeout time.Duration) error {
	userID := GetUserID(ctx)
	email := GetEmail(ctx)
	role := GetRole(ctx)
	collegeID := GetCollegeID(ctx)

	query, args := buildRLSConfigStatement(statementTimeout, [][2]string{
		{"app.current_user_id", userID},
		{"app.current_user_email", email},
		{"app.current_user_role", role},
		{"app.current_college_id", collegeID},
	})
	_, err := tx.Exec(ctx, query, args...)
	return err
}

// buildRLSConfigStatement combines statement_timeout, OLTP-safe JIT disabling,
// and every present auth value into one SELECT, reducing RLS setup from
// multiple database roundtrips to one. RLS OR policies can inflate planner row
// estimates enough to trigger seconds of JIT compilation for tiny requests;
// transaction-local jit=off avoids that cliff. The setting names are fixed
// constants; only values are parameterized.
func buildRLSConfigStatement(statementTimeout time.Duration, values [][2]string) (string, []any) {
	if statementTimeout <= 0 {
		statementTimeout = 8 * time.Second
	}
	parts := []string{
		"set_config('statement_timeout', $1, true)",
		"set_config('jit', 'off', true)",
	}
	args := []any{statementTimeout.String()}
	for _, item := range values {
		if item[1] == "" {
			continue
		}
		args = append(args, item[1])
		parts = append(parts, fmt.Sprintf("set_config('%s', $%d, true)", item[0], len(args)))
	}
	return "SELECT " + strings.Join(parts, ", "), args
}

// afterCommitKey carries the slice of post-commit callbacks in the request ctx.
type afterCommitKey struct{}

// AfterCommit registers fn to run after the RLS transaction commits. If there
// is no active transaction (bypass route), fn runs immediately. Errors inside
// fn are best-effort: a failed publish never fails the request.
func AfterCommit(ctx context.Context, fn func()) {
	if ctx == nil || fn == nil {
		return
	}
	if v, ok := ctx.Value(afterCommitKey{}).(*[]func()); ok && v != nil {
		*v = append(*v, fn)
	}
}

// runAfterCommit executes all registered post-commit callbacks (once).
func runAfterCommit(ctx context.Context) {
	if v, ok := ctx.Value(afterCommitKey{}).(*[]func()); ok && v != nil {
		fns := *v
		*v = nil
		for _, fn := range fns {
			if fn != nil {
				fn()
			}
		}
	}
}
