package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

func reqWithRole(role, method, target string) *http.Request {
	req := httptest.NewRequest(method, target, nil)
	ctx := context.WithValue(req.Context(), pmw.CtxKey.UserID, "u-rbac")
	ctx = context.WithValue(ctx, pmw.CtxKey.UserEmail, "user@example.com")
	ctx = context.WithValue(ctx, pmw.CtxKey.Role, role)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "00000000-0000-0000-0000-000000000000")
	ctx = context.WithValue(ctx, chi.RouteCtxKey, rctx)
	return req.WithContext(ctx)
}

func TestAdminOnlyHandlersRejectSupport(t *testing.T) {
	h := &Handler{}
	cases := []struct {
		name string
		fn   func(http.ResponseWriter, *http.Request)
	}{
		{"DeleteCollege", h.DeleteCollege},
		{"VerifyCollege", h.VerifyCollege},
		{"PublishCollege", h.PublishCollege},
		{"CorrectCollege", h.CorrectCollege},
		{"SuspendCollege", h.SuspendCollege},
		{"SuspendStudent", h.SuspendStudent},
		{"ApprovePayout", h.ApprovePayout},
		{"SettlePayout", h.SettlePayout},
	}
	for _, tc := range cases {
		rec := httptest.NewRecorder()
		tc.fn(rec, reqWithRole("support", http.MethodPost, "/api/admin/test"))
		if rec.Code != http.StatusForbidden {
			t.Errorf("%s: support got %d, want 403", tc.name, rec.Code)
		}
	}
}

func TestAdminOnlyHandlersPassAdminGate(t *testing.T) {
	h := &Handler{}
	cases := []struct {
		name string
		fn   func(http.ResponseWriter, *http.Request)
	}{
		{"DeleteCollege", h.DeleteCollege},
		{"VerifyCollege", h.VerifyCollege},
		{"PublishCollege", h.PublishCollege},
		{"CorrectCollege", h.CorrectCollege},
		{"SuspendCollege", h.SuspendCollege},
		{"SuspendStudent", h.SuspendStudent},
		{"ApprovePayout", h.ApprovePayout},
		{"SettlePayout", h.SettlePayout},
	}
	for _, tc := range cases {
		rec := httptest.NewRecorder()
		tc.fn(rec, reqWithRole("admin", http.MethodPost, "/api/admin/test"))
		if rec.Code == http.StatusForbidden || rec.Code == http.StatusUnauthorized {
			t.Errorf("%s: admin got %d, want past role gate", tc.name, rec.Code)
		}
	}
}
