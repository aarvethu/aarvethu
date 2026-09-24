package guide

import (
	"context"
	"strings"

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
		mobile, err := s.repo.RevealContact(ctx, tx, leadID, kind)
		if err != nil && strings.Contains(err.Error(), "insufficient AARVETHU Credits") {
			return "", phttp.NewConflict("insufficient AARVETHU Credits")
		}
		return mobile, err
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
