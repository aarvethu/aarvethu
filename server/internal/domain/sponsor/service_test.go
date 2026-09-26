package sponsor

import (
	"context"
	"testing"
)

// TestTopUpBounds verifies the client-facing top-up bounds are enforced before
// the gateway/credits services are touched (nil deps would panic otherwise).
func TestTopUpBounds(t *testing.T) {
	svc := NewService(NewRepository(), nil, nil, nil)
	for _, amount := range []int{MinTopUp - 1, MaxTopUp + 1, 0, -10} {
		if _, err := svc.TopUp(context.Background(), nil, "user", "college", amount); err == nil {
			t.Fatalf("expected amount %d to be rejected", amount)
		}
	}
}

func TestTopUpBoundaryConstants(t *testing.T) {
	if MinTopUp != 50 || MaxTopUp != 10000 {
		t.Fatalf("unexpected top-up bounds: %d..%d (must match sponsor_config defaults)", MinTopUp, MaxTopUp)
	}
}
