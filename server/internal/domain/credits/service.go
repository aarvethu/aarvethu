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

// Wallet returns a user's wallet (balance + ledger + legacy hold history).
func (s *Service) Wallet(ctx context.Context, tx pgx.Tx, userID string) (*Wallet, error) {
	return s.repo.Wallet(ctx, tx, userID)
}

// Grant adds credits after a successful partner top-up.
func (s *Service) Grant(ctx context.Context, tx pgx.Tx, userID string, amount int, kind, note string, refID *string) (int, error) {
	return s.repo.Credit(ctx, tx, userID, amount, kind, note, refID)
}
