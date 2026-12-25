package guide

import (
	"context"
	"errors"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// mapRevealError maps the refusals raised by crm.fn_guide_reveal_contact to
// client errors instead of 500: consent/ownership refusal (42501) is 403 and a
// missing student contact (P0002) is 404.
func mapRevealError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "42501":
			return phttp.NewForbidden(pgErr.Message)
		case "P0002":
			return phttp.NewNotFound(pgErr.Message)
		}
	}
	return err
}

func (s *Service) RevealContact(ctx context.Context, tx pgx.Tx, guideID, leadID, kind string) (string, error) {
	if !phttp.ValidUUID(leadID) {
		return "", phttp.NewBadRequest("invalid lead id")
	}
	if kind != "call" && kind != "share" {
		return "", phttp.NewBadRequest("kind must be call or share")
	}
	if kind == "call" {
		// Consent-governed and free: crm.fn_guide_reveal_contact enforces the
		// student's consent (guidance request or explicit access grant) and
		// charges nothing (V4.0 §13).
		mobile, err := s.repo.RevealContact(ctx, tx, leadID, kind)
		return mobile, mapRevealError(err)
	}
	studentMobile, studentEmail, _, guideName, guideMobile, err := s.repo.ShareGuideContact(ctx, tx, guideID, leadID)
	if err != nil {
		return "", mapRevealError(err)
	}
	message := "Your guide " + guideName + " shared their contact: " + guideMobile
	if err := s.repo.InsertNotification(ctx, tx, studentEmail, message); err != nil {
		return "", err
	}
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(studentEmail), `{"reason":"guide-contact-shared"}`)
	}
	return studentMobile, nil
}
