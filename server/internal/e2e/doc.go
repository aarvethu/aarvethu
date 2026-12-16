// Package e2e holds the end-to-end test of the AARVETHU College Partner
// Commercial Model 2027–28 through the real HTTP API and a real database.
//
// The tests carry the `e2e` build tag so `go test ./...` (the verify gate)
// stays database-free: they run only from .github/workflows/model-e2e.yml,
// which brings up PostgreSQL + Valkey, applies every migration and the seed,
// then runs:
//
//	go test -tags=e2e ./internal/e2e/... -v
//
// The test builds the real router (internal/router) over the configured pool
// and Valkey client, serves it with httptest, and calls it as the seeded
// student, college and super-admin accounts. It mutates the seeded demo
// college's fees and wallet, so it runs against a disposable CI database,
// never a real one.
package e2e
