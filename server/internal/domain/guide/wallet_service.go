package guide

import (
	"context"

	"github.com/aarvethu/server/internal/domain/credits"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
)

// Wallet reads the credits ledger. The shared credits package owns the data;
// the guide domain only exposes it to the console/student wallet endpoints.
func (s *Service) Wallet(ctx context.Context, tx pgx.Tx, userID string) (*credits.Wallet, error) {
	return s.credits.Wallet(ctx, tx, userID)
}

// TopUp is consultant-only: charge the internal mock gateway, then credit the
// wallet through the credits package. Student wallets never reach the gateway.
func (s *Service) TopUp(ctx context.Context, tx pgx.Tx, guideID string, creditsAmount int) (int, string, error) {
	if creditsAmount < 50 || creditsAmount > 10000 {
		return 0, "", phttp.NewBadRequest("credits must be between 50 and 10000")
	}
	result, err := s.gw.ProcessPayment(ctx, float64(creditsAmount), "Credits")
	if err != nil {
		return 0, "", err
	}
	balance, err := s.credits.Grant(ctx, tx, guideID, creditsAmount, "topup", "Internal mock gateway credit top-up", nil)
	return balance, result.TxnID, err
}
