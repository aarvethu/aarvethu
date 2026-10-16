// service.go — partner-request business logic (validation + triage).
//
// Single mutation path (§3.5): the handler calls these methods, which validate,
// persist through the repository, and append to the audit trail.
package partnerreq

import (
	"context"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/collegeemail"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

const (
	maxNameLen    = 120
	maxOrgLen     = 160
	maxWebsiteLen = 300
	maxMessageLen = 1000
)

var (
	emailRegex = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)
	phoneRegex = regexp.MustCompile(`^[6-9][0-9]{9}$`)
)

// Service implements the public capture and the admin triage read/write.
type Service struct {
	repo *Repository
}

func NewService(repo *Repository) *Service { return &Service{repo: repo} }

// Capture validates and stores one inbound partner request. A non-empty
// honeypot returns a benign, non-persisting success so a bot never learns it
// was filtered.
func (s *Service) Capture(ctx context.Context, tx pgx.Tx, in CreateInput) (*CreateResult, error) {
	in.Kind = strings.TrimSpace(in.Kind)
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	in.Org = strings.TrimSpace(in.Org)
	in.Website = strings.TrimSpace(in.Website)
	in.Message = strings.TrimSpace(in.Message)

	if strings.TrimSpace(in.Trap) != "" {
		return &CreateResult{Created: false}, nil
	}
	if !Kind(in.Kind).Valid() {
		return nil, phttp.NewBadRequest("select a valid partner type")
	}
	if in.Name == "" || utf8.RuneCountInString(in.Name) > maxNameLen {
		return nil, phttp.NewBadRequest("name is required (120 characters or fewer)")
	}
	if !emailRegex.MatchString(in.Email) {
		return nil, phttp.NewBadRequest("a valid email is required")
	}
	// Institutional-email policy (user-directed 2026-10-16): the learning and
	// career tracks represent an organisation, so their contact email must be on
	// the organisation's own domain. The guide track is a person and stays
	// free-mail friendly.
	if in.Kind == string(KindLearning) || in.Kind == string(KindCareer) {
		if !collegeemail.IsInstitutional(in.Email) {
			return nil, phttp.NewBadRequest(collegeemail.OrganisationMessage)
		}
	}
	if in.Phone != "" && !phoneRegex.MatchString(in.Phone) {
		return nil, phttp.NewBadRequest("enter a valid 10-digit mobile number")
	}
	if utf8.RuneCountInString(in.Org) > maxOrgLen {
		return nil, phttp.NewBadRequest("organisation name is too long")
	}
	if utf8.RuneCountInString(in.Website) > maxWebsiteLen {
		return nil, phttp.NewBadRequest("website is too long")
	}
	if utf8.RuneCountInString(in.Message) > maxMessageLen {
		return nil, phttp.NewBadRequest("message is too long")
	}

	id, err := s.repo.Capture(ctx, tx, in)
	if err != nil {
		return nil, err
	}
	return &CreateResult{ID: id, Created: true}, nil
}

// List returns the admin intake queue, optionally filtered by kind and status.
func (s *Service) List(ctx context.Context, tx pgx.Tx, kind, status string) ([]PartnerRequest, error) {
	kind = strings.TrimSpace(kind)
	status = strings.TrimSpace(status)
	if kind != "" && !Kind(kind).Valid() {
		return nil, phttp.NewBadRequest("invalid kind filter")
	}
	if status != "" && !Status(status).Valid() {
		return nil, phttp.NewBadRequest("invalid status filter")
	}
	return s.repo.List(ctx, tx, kind, status)
}

// Decide advances a request's triage status and appends the audit trail.
func (s *Service) Decide(ctx context.Context, tx pgx.Tx, actorEmail, id string, in DecisionInput) (*PartnerRequest, error) {
	if !phttp.ValidUUID(id) {
		return nil, phttp.NewBadRequest("invalid request id")
	}
	status := strings.TrimSpace(in.Status)
	if !Status(status).Valid() {
		return nil, phttp.NewBadRequest("invalid status")
	}
	if err := s.repo.UpdateStatus(ctx, tx, id, status); err != nil {
		if err == ErrNotFound {
			return nil, phttp.NewNotFound("partner request not found")
		}
		return nil, err
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Partner request "+status, "partner_request:"+id); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetByID(ctx, tx, id)
	if err != nil {
		if err == ErrNotFound {
			return nil, phttp.NewNotFound("partner request not found")
		}
		return nil, err
	}
	return updated, nil
}