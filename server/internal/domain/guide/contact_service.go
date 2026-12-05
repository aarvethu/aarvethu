package guide

import (
	"context"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
	"github.com/jackc/pgx/v5"
)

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
		return s.repo.RevealContact(ctx, tx, leadID, kind)
	}
	studentMobile, studentEmail, _, guideName, guideMobile, err := s.repo.ShareGuideContact(ctx, tx, guideID, leadID)
	if err != nil {
		return "", err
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
