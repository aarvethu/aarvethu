package guide

import (
	"context"
	"fmt"

	"github.com/aarvethu/server/internal/domain/credits"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
)

// Guide wallet credit purchase bounds (1 Credit = ₹1). The AY 2027–28 College
// Partner Commercial Model sets a ₹2,000 minimum credit purchase / recharge;
// the live floor is pricing_master.min_credit_purchase and these constants
// are the policy fallback.
const (
	MinGuideTopUp = 2000
	MaxGuideTopUp = 10000
)

// Wallet reads the credits ledger. The shared credits package owns the data;
// the guide domain only exposes it to the console/student wallet endpoints.
func (s *Service) Wallet(ctx context.Context, tx pgx.Tx, userID string) (*credits.Wallet, error) {
	return s.credits.Wallet(ctx, tx, userID)
}

// TopUp is consultant-only: charge the internal mock gateway, then credit the
// wallet through the credits package. Student wallets never reach the gateway.
func (s *Service) TopUp(ctx context.Context, tx pgx.Tx, guideID string, creditsAmount int) (int, string, error) {
	minCredits := MinGuideTopUp
	if tx != nil {
		if configured, err := s.repo.MinCreditPurchase(ctx, tx); err == nil && configured > 0 {
			minCredits = configured
		}
	}
	if creditsAmount < minCredits || creditsAmount > MaxGuideTopUp {
		return 0, "", phttp.NewBadRequest(fmt.Sprintf("credits must be between %d and %d", minCredits, MaxGuideTopUp))
	}
	result, err := s.gw.ProcessPayment(ctx, float64(creditsAmount), "Credits")
	if err != nil {
		return 0, "", err
	}
	balance, err := s.credits.Grant(ctx, tx, guideID, creditsAmount, "topup", "Internal mock gateway credit top-up", nil)
	return balance, result.TxnID, err
}
