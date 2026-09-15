 package middleware
 
 import (
 	"context"
 	"net/http"
 
 	"github.com/jackc/pgx/v5"
 	"github.com/jackc/pgx/v5/pgxpool"
 )
 
// RLS acquires a pgx connection and sets transaction-scoped session variables
// so PostgreSQL RLS policies see the correct user context.
// server-architecture.md §4.2.
//
// Bypass routes (they must acquire ZERO DB connections while idle):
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
func RLS(pool *pgxpool.Pool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := r.Context()

			// Attach the after-commit callback slice to the request context so
			// services can register post-commit side effects (realtime publish).
			fns := &[]func(){}
			ctx = context.WithValue(ctx, afterCommitKey{}, fns)

			// Bypass routes: realtime WS upgrade + legacy ?timeout= long-poll.
			if r.URL.Path == "/api/ws" || r.URL.Query().Get("timeout") != "" {
				next.ServeHTTP(w, r.WithContext(ctx))
				runAfterCommit(ctx)
				return
			}

			conn, err := pool.Acquire(ctx)
			if err != nil {
				http.Error(w, `{"error":"database unavailable"}`, http.StatusServiceUnavailable)
				return
			}
			defer conn.Release()

			tx, err := conn.BeginTx(ctx, pgx.TxOptions{})
			if err != nil {
				conn.Release()
				http.Error(w, `{"error":"database unavailable"}`, http.StatusServiceUnavailable)
				return
			}

			if err := SetRLSConfig(ctx, tx); err != nil {
				_ = tx.Rollback(ctx)
				http.Error(w, `{"error":"rls setup failed"}`, http.StatusInternalServerError)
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
func SetRLSConfig(ctx context.Context, tx pgx.Tx) error {
	userID := GetUserID(ctx)
	email := GetEmail(ctx)
	role := GetRole(ctx)
	collegeID := GetCollegeID(ctx)

	if userID != "" {
		if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_id', $1, true)", userID); err != nil {
			return err
		}
	}
	if email != "" {
		if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_email', $1, true)", email); err != nil {
			return err
		}
	}
	if role != "" {
		if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_role', $1, true)", role); err != nil {
			return err
		}
	}
	if collegeID != "" {
		if _, err := tx.Exec(ctx, "SELECT set_config('app.current_college_id', $1, true)", collegeID); err != nil {
			return err
		}
	}
	return nil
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
