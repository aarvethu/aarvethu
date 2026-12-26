package admissions

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

func refundReqWithRole(role string) *http.Request {
	req := httptest.NewRequest(http.MethodPost, "/api/admin/refunds/00000000-0000-0000-0000-000000000000/decide", nil)
	ctx := context.WithValue(req.Context(), pmw.CtxKey.UserID, "u-rbac")
	ctx = context.WithValue(ctx, pmw.CtxKey.UserEmail, "user@example.com")
	ctx = context.WithValue(ctx, pmw.CtxKey.Role, role)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", "00000000-0000-0000-0000-000000000000")
	ctx = context.WithValue(ctx, chi.RouteCtxKey, rctx)
	return req.WithContext(ctx)
}

func TestDecideRefundRejectsSupport(t *testing.T) {
	h := &Handler{}
	rec := httptest.NewRecorder()
	h.DecideRefund(rec, refundReqWithRole("support"))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("support got %d, want 403", rec.Code)
	}
}

func TestDecideRefundPassesAdminGate(t *testing.T) {
	h := &Handler{}
	rec := httptest.NewRecorder()
	h.DecideRefund(rec, refundReqWithRole("admin"))
	if rec.Code == http.StatusForbidden || rec.Code == http.StatusUnauthorized {
		t.Fatalf("admin got %d, want past role gate", rec.Code)
	}
}
