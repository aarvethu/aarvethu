package router

import (
	"testing"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/admin"
	"github.com/aarvethu/server/internal/domain/catalog"
	"github.com/aarvethu/server/internal/domain/partners"
)

// newAdminCollegeMux reproduces the production composition of the portal
// editor + admin routes (router.New's /api group) without any middleware or
// database, so the route tree can be matched in isolation. It uses only the
// constructors: registering routes never dereferences the nil services, and
// chi.Mux.Match never executes a handler.
func newAdminCollegeMux() *chi.Mux {
	r := chi.NewRouter()
	r.Route("/api", func(r chi.Router) {
		registerAdminCollegeRoutes(r, admin.NewHandler(nil, nil, nil), catalog.NewPortalHandler(nil))
	})
	return r
}

const uuid = "11111111-1111-1111-1111-111111111111"

// TestAdminCollegeRouteComposition is the regression proof that the admin
// /admin/colleges/{id} family is not shadowed by the portal editor's
// /admin/colleges/{collegeId} mount. Before the fix, the first six cases
// matched no endpoint (chi 404) because the portal's exact param node beat the
// admin subrouter's /admin/* catch-all.
func TestAdminCollegeRouteComposition(t *testing.T) {
	mux := newAdminCollegeMux()

	cases := []struct {
		method, path string
		wantPattern  string
	}{
		{"GET", "/api/admin/colleges/" + uuid, "/api/admin/colleges/{id}"},
		{"DELETE", "/api/admin/colleges/" + uuid, "/api/admin/colleges/{id}"},
		{"POST", "/api/admin/colleges/" + uuid + "/verify", "/api/admin/colleges/{id}/verify"},
		{"POST", "/api/admin/colleges/" + uuid + "/correct", "/api/admin/colleges/{id}/correct"},
		{"POST", "/api/admin/colleges/" + uuid + "/suspend", "/api/admin/colleges/{id}/suspend"},
		{"POST", "/api/admin/colleges/" + uuid + "/reset-password", "/api/admin/colleges/{id}/reset-password"},
		{"GET", "/api/admin/colleges", "/api/admin/colleges"},
		{"GET", "/api/admin/colleges/" + uuid + "/profile", "/api/admin/colleges/{collegeId}/profile"},
		{"PATCH", "/api/admin/colleges/" + uuid + "/legal", "/api/admin/colleges/{collegeId}/legal"},
		{"GET", "/api/admin/overview", "/api/admin/overview"},
	}

	for _, tc := range cases {
		rctx := chi.NewRouteContext()
		if !mux.Match(rctx, tc.method, tc.path) {
			t.Errorf("%s %s: no route matched (production 404)", tc.method, tc.path)
			continue
		}
		if got := rctx.RoutePattern(); got != tc.wantPattern {
			t.Errorf("%s %s: RoutePattern = %q, want %q", tc.method, tc.path, got, tc.wantPattern)
		}
	}
}

// newAdminPartnerMux reproduces the partner route composition (router.New's
// /api group) without middleware or a database, so the tree can be matched in
// isolation. The constructor never dereferences the nil service and
// chi.Mux.Match never executes a handler.
func newAdminPartnerMux() *chi.Mux {
	r := chi.NewRouter()
	r.Route("/api", func(r chi.Router) {
		partners.NewHandler(nil).Routes(r)
	})
	return r
}

// TestAdminPartnerRouteComposition locks the /admin/partners/{id} family against
// the static /admin/partners/order sibling — a PATCH /order must never be
// captured by PATCH /{id} (which would try to parse "order" as a UUID). Mirrors
// TestAdminCollegeRouteComposition for the /admin/colleges shadowing outage.
func TestAdminPartnerRouteComposition(t *testing.T) {
	mux := newAdminPartnerMux()

	cases := []struct {
		method, path string
		wantPattern  string
	}{
		{"GET", "/api/partners", "/api/partners"},
		{"GET", "/api/landing/hero", "/api/landing/hero"},
		{"GET", "/api/admin/partners", "/api/admin/partners"},
		{"POST", "/api/admin/partners", "/api/admin/partners"},
		{"GET", "/api/admin/partners/", "/api/admin/partners"},
		{"POST", "/api/admin/partners/", "/api/admin/partners"},
		{"PATCH", "/api/admin/partners/order", "/api/admin/partners/order"},
		{"PATCH", "/api/admin/partners/" + uuid, "/api/admin/partners/{id}"},
		{"DELETE", "/api/admin/partners/" + uuid, "/api/admin/partners/{id}"},
		{"POST", "/api/admin/partners/" + uuid + "/image", "/api/admin/partners/{id}/image"},
		{"POST", "/api/admin/landing/hero/image", "/api/admin/landing/hero/image"},
		{"DELETE", "/api/admin/landing/hero/image", "/api/admin/landing/hero/image"},
	}

	for _, tc := range cases {
		rctx := chi.NewRouteContext()
		if !mux.Match(rctx, tc.method, tc.path) {
			t.Errorf("%s %s: no route matched (production 404)", tc.method, tc.path)
			continue
		}
		if got := rctx.RoutePattern(); got != tc.wantPattern {
			t.Errorf("%s %s: RoutePattern = %q, want %q", tc.method, tc.path, got, tc.wantPattern)
		}
	}
}
