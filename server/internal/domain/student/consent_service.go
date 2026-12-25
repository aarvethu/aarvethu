package student

import (
	"context"
	"errors"
	"strings"
	"time"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// ListConsents returns the calling student's consent rows and the scope shown
// before granting.
func (s *Service) ListConsents(ctx context.Context, tx pgx.Tx, studentID string) ([]GuideConsent, ConsentScope, error) {
	rows, err := s.repo.ListConsents(ctx, tx, studentID)
	if err != nil {
		return nil, consentScope, err
	}
	now := time.Now()
	out := make([]GuideConsent, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.toGuideConsent(now))
	}
	return out, consentScope, nil
}

// GrantConsent persists one scoped, timestamped permission and audits it in the
// same transaction. A duplicate grant returns the current row without a second
// audit entry.
func (s *Service) GrantConsent(ctx context.Context, tx pgx.Tx, studentID, email, guideID string) (*ConsentMutation, error) {
	guideID, err := parseConsentGuideID(guideID)
	if err != nil {
		return nil, err
	}
	exists, err := s.repo.GuideExists(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	if !exists {
		return nil, phttp.NewNotFound("guide not found")
	}
	changedID, err := s.repo.GrantConsent(ctx, tx, studentID, guideID)
	if err != nil {
		return nil, err
	}
	row, err := s.repo.GetConsent(ctx, tx, studentID, guideID)
	if err != nil {
		return nil, err
	}
	if changedID != "" {
		if err := s.repo.InsertConsentAudit(ctx, tx, email, "student.consent.grant",
			"crm.access_grants/"+row.id); err != nil {
			return nil, err
		}
	}
	return &ConsentMutation{
		Reference: row.id,
		Changed:   changedID != "",
		Consent:   row.toGuideConsent(time.Now()),
	}, nil
}

// RevokeConsent flips the permission off and records revocation in the same
// transaction. Replaying revoke on an already-revoked row is a no-op.
func (s *Service) RevokeConsent(ctx context.Context, tx pgx.Tx, studentID, email, guideID string) (*ConsentMutation, error) {
	guideID, err := parseConsentGuideID(guideID)
	if err != nil {
		return nil, err
	}
	changedID, err := s.repo.RevokeConsent(ctx, tx, studentID, guideID)
	if err != nil {
		return nil, err
	}
	row, err := s.repo.GetConsent(ctx, tx, studentID, guideID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("consent not found")
	}
	if err != nil {
		return nil, err
	}
	if changedID != "" {
		if err := s.repo.InsertConsentAudit(ctx, tx, email, "student.consent.revoke",
			"crm.access_grants/"+row.id); err != nil {
			return nil, err
		}
	}
	return &ConsentMutation{
		Reference: row.id,
		Changed:   changedID != "",
		Consent:   row.toGuideConsent(time.Now()),
	}, nil
}

func parseConsentGuideID(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", phttp.NewBadRequestField("guide_id", "guide_id is required")
	}
	u, err := uuid.Parse(raw)
	if err != nil {
		return "", phttp.NewBadRequestField("guide_id", "guide_id must be a valid UUID")
	}
	return u.String(), nil
}
