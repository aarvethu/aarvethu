package guide

import (
	"context"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
)

func (s *Service) Wallet(ctx context.Context, tx pgx.Tx, guideID string) (*Wallet, error) {
	return s.repo.Wallet(ctx, tx, guideID)
}

func (s *Service) TopUp(ctx context.Context, tx pgx.Tx, guideID string, credits int) (int, string, error) {
	if credits < 50 || credits > 10000 {
		return 0, "", phttp.NewBadRequest("credits must be between 50 and 10000")
	}
	result, err := s.gw.ProcessPayment(ctx, float64(credits), "Credits")
	if err != nil {
		return 0, "", err
	}
	balance, err := s.repo.CreditWallet(ctx, tx, guideID, credits, "topup", "Internal mock gateway credit top-up", nil)
	return balance, result.TxnID, err
}
