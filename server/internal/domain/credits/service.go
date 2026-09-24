package credits

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// Service is the single mutation path for the AARVETHU Credits ledger.
type Service struct {
	repo *Repository
}

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// Wallet returns a user's wallet (balance + ledger + holds).
func (s *Service) Wallet(ctx context.Context, tx pgx.Tx, userID string) (*Wallet, error) {
	return s.repo.Wallet(ctx, tx, userID)
}

// Grant adds credits after a successful consultant top-up.
func (s *Service) Grant(ctx context.Context, tx pgx.Tx, userID string, amount int, kind, note string, refID *string) (int, error) {
	return s.repo.Credit(ctx, tx, userID, amount, kind, note, refID)
}

// GrantSignup applies the idempotent signup opening grant.
func (s *Service) GrantSignup(ctx context.Context, tx pgx.Tx, userID string, amount int) (int, error) {
	return s.repo.GrantSignup(ctx, tx, userID, amount)
}

// Hold places guidance credits in escrow.
func (s *Service) Hold(ctx context.Context, tx pgx.Tx, studentID, requestID string, amount int) error {
	return s.repo.Hold(ctx, tx, studentID, requestID, amount)
}

// Refund releases held escrow back to the student.
func (s *Service) Refund(ctx context.Context, tx pgx.Tx, requestID string) error {
	return s.repo.Refund(ctx, tx, requestID)
}

// Capture settles held escrow to the acquiring consultant.
func (s *Service) Capture(ctx context.Context, tx pgx.Tx, requestID string) error {
	return s.repo.Capture(ctx, tx, requestID)
}
