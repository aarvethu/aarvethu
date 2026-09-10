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
 // Long-poll exception: long-poll handlers (§5.6) do not acquire a connection
 // during the wait phase — they subscribe to Valkey pub/sub. The middleware
 // detects long-poll routes by the "timeout" query param and defers connection
 // acquisition to the handler's event callback.
 func RLS(pool *pgxpool.Pool) func(http.Handler) http.Handler {
 	return func(next http.Handler) http.Handler {
 		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
 			// Skip for long-poll routes — they manage their own connections.
 			if r.URL.Query().Get("timeout") != "" {
 				next.ServeHTTP(w, r)
 				return
 			}
 
 			ctx := r.Context()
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
 
 			// Set RLS session variables
 			userID := GetUserID(ctx)
 			email := GetEmail(ctx)
 			role := GetRole(ctx)
 			collegeID := GetCollegeID(ctx)
 
 			// Set RLS session variables.
 			// NB: PostgreSQL's SET command does not accept bind parameters, so we
 			// use set_config(name, value, is_local=true) which does. is_local=true
 			// scopes the change to the current transaction, matching SET LOCAL.
 			if userID != "" {
 				if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_id', $1, true)", userID); err != nil {
 					_ = tx.Rollback(ctx)
 					http.Error(w, `{"error":"rls setup failed"}`, http.StatusInternalServerError)
 					return
 				}
 			}
 			if email != "" {
 				if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_email', $1, true)", email); err != nil {
 					_ = tx.Rollback(ctx)
 					http.Error(w, `{"error":"rls setup failed"}`, http.StatusInternalServerError)
 					return
 				}
 			}
 			if role != "" {
 				if _, err := tx.Exec(ctx, "SELECT set_config('app.current_user_role', $1, true)", role); err != nil {
 					_ = tx.Rollback(ctx)
 					http.Error(w, `{"error":"rls setup failed"}`, http.StatusInternalServerError)
 					return
 				}
 			}
 			if collegeID != "" {
 				if _, err := tx.Exec(ctx, "SELECT set_config('app.current_college_id', $1, true)", collegeID); err != nil {
 					_ = tx.Rollback(ctx)
 					http.Error(w, `{"error":"rls setup failed"}`, http.StatusInternalServerError)
 					return
 				}
 			}
 
 			// Inject transaction into context for handlers.
 			// Wrap the writer so we can detect error responses and rollback.
 			ctx = context.WithValue(ctx, txKey{}, tx)
 			sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
 			next.ServeHTTP(sw, r.WithContext(ctx))
 
 			// Commit on success (2xx/3xx), rollback on error (4xx/5xx).
 			if sw.status >= 400 {
 				_ = tx.Rollback(ctx)
 			} else {
 				if err := tx.Commit(ctx); err != nil {
 					_ = tx.Rollback(ctx)
 				}
 			}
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

(End of file - total 108 lines)