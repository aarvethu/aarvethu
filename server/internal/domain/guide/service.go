package guide

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/admissions"
	"github.com/aarvethu/server/internal/integration/payment"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
)

type Service struct {
	repo       *Repository
	gw         *payment.Service
	pub        realtime.Publisher
	admissions *admissions.Service
}

func NewService(repo *Repository, gw *payment.Service, pub realtime.Publisher, admissionsSvc *admissions.Service) *Service {
	return &Service{repo: repo, gw: gw, pub: pub, admissions: admissionsSvc}
}

func (s *Service) FireLead(ctx context.Context, tx pgx.Tx, studentID, email, name string, in LeadEventRequest) (*Lead, error) {
	if !phttp.ValidUUID(in.CollegeID) {
		return nil, phttp.NewBadRequest("valid college_id is required")
	}
	if in.CourseID != "" && !phttp.ValidUUID(in.CourseID) {
		return nil, phttp.NewBadRequest("invalid course_id")
	}
	if in.Source != "college_card" && in.Source != "profile_view" && in.Source != "apply_start" {
		return nil, phttp.NewBadRequest("invalid lead source")
	}
	lead, err := s.repo.FireLead(ctx, tx, studentID, email, name, in.CollegeID, in.CourseID, in.Source)
	if err != nil {
		return nil, err
	}
	if s.pub != nil {
		guideIDs, lookupErr := s.repo.EligibleGuideIDs(ctx, tx, lead.ID)
		if lookupErr != nil {
			return nil, lookupErr
		}
		for _, guideID := range guideIDs {
			s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(guideID), `{"reason":"lead-announced"}`)
		}
	}
	return lead, nil
}

func (s *Service) Leads(ctx context.Context, tx pgx.Tx, guideID string, acquired bool) ([]Lead, error) {
	return s.repo.ListLeads(ctx, tx, guideID, acquired)
}

func (s *Service) AcquireLead(ctx context.Context, tx pgx.Tx, guideID, leadID string) (int, error) {
	if !phttp.ValidUUID(leadID) {
		return 0, phttp.NewBadRequest("invalid lead id")
	}
	balance, err := s.repo.AcquireLead(ctx, tx, guideID, leadID)
	if errors.Is(err, ErrConflict) {
		return 0, phttp.NewConflict("lead is no longer available")
	}
	if err != nil && strings.Contains(err.Error(), "insufficient credits") {
		return 0, phttp.NewConflict("insufficient AARVETHU Credits")
	}
	return balance, err
}

func (s *Service) Profile(ctx context.Context, tx pgx.Tx, guideID string) (*GuideProfile, error) {
	p, err := s.repo.GetGuideProfile(ctx, tx, guideID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("guide profile not found")
	}
	if err != nil {
		return nil, err
	}
	p.Reviews, err = s.repo.ListReviews(ctx, tx, guideID, 5)
	return p, err
}

func (s *Service) UpdateProfile(ctx context.Context, tx pgx.Tx, guideID string, in GuideProfilePatch) (*GuideProfile, error) {
	if err := validateProfilePatch(in); err != nil {
		return nil, err
	}
	if err := s.repo.UpdateGuideProfile(ctx, tx, guideID, in); err != nil {
		return nil, err
	}
	return s.Profile(ctx, tx, guideID)
}

func validateProfilePatch(in GuideProfilePatch) error {
	if in.ExperienceYears != nil && (*in.ExperienceYears < 0 || *in.ExperienceYears > 80) {
		return phttp.NewBadRequest("experience_years must be between 0 and 80")
	}
	if in.GuidanceFeeDefault != nil && (*in.GuidanceFeeDefault < 0 || *in.GuidanceFeeDefault > 100000) {
		return phttp.NewBadRequest("guidance fee is out of range")
	}
	if in.LeadTierPref != nil && *in.LeadTierPref != "standard" && *in.LeadTierPref != "priority" && *in.LeadTierPref != "all" {
		return phttp.NewBadRequest("invalid lead tier preference")
	}
	return nil
}

func (s *Service) PublicGuides(ctx context.Context, tx pgx.Tx) ([]GuideProfile, error) {
	return s.repo.ListGuideProfiles(ctx, tx)
}

func (s *Service) RequestGuidance(ctx context.Context, tx pgx.Tx, studentID, guideID string, in GuidanceRequestInput) (*GuidanceRequest, error) {
	if err := validateGuidanceInput(guideID, in); err != nil {
		return nil, err
	}
	profile, err := s.repo.GetGuideProfile(ctx, tx, guideID)
	if err != nil {
		return nil, phttp.NewNotFound("guide not found")
	}
	name, email, err := s.repo.StudentIdentity(ctx, tx, studentID)
	if err != nil {
		return nil, err
	}
	req, err := s.repo.CreateGuidanceRequest(ctx, tx, studentID, name, email, guideID, in.CollegeID, strings.TrimSpace(in.StudentNote), profile.GuidanceFeeDefault)
	action, _ := escrowDecision("request", "none", profile.GuidanceFeeDefault)
	if err == nil && action == "hold" {
		err = s.repo.CreateHold(ctx, tx, studentID, req.ID, req.FeeCredits)
		if err != nil && strings.Contains(err.Error(), "insufficient AARVETHU Credits") {
			return nil, phttp.NewConflict("insufficient AARVETHU Credits — top up and try again")
		}
	}
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(guideID), `{"reason":"requested"}`)
	}
	return req, err
}

func validateGuidanceInput(guideID string, in GuidanceRequestInput) error {
	if !phttp.ValidUUID(guideID) {
		return phttp.NewBadRequest("invalid guide id")
	}
	if in.CollegeID != "" && !phttp.ValidUUID(in.CollegeID) {
		return phttp.NewBadRequest("invalid college id")
	}
	if len(strings.TrimSpace(in.StudentNote)) > 1000 {
		return phttp.NewBadRequest("student note is too long")
	}
	return nil
}

func escrowDecision(event, holdStatus string, fee int) (string, bool) {
	if fee == 0 {
		return "none", true
	}
	switch event {
	case "request":
		return "hold", holdStatus == "none"
	case "accept":
		return "none", holdStatus == "held"
	case "reject", "cancel":
		return "refund", holdStatus == "held"
	case "complete":
		return "capture", holdStatus == "held"
	default:
		return "none", false
	}
}

func (s *Service) Requests(ctx context.Context, tx pgx.Tx, ownerID string, guide bool) ([]GuidanceRequest, error) {
	return s.repo.ListRequests(ctx, tx, ownerID, guide)
}

func (s *Service) DecideRequest(ctx context.Context, tx pgx.Tx, guideID, requestID, decision, note string) (*GuidanceRequest, error) {
	if decision != "accepted" && decision != "rejected" {
		return nil, phttp.NewBadRequest("invalid request decision")
	}
	req, err := s.repo.DecideRequest(ctx, tx, guideID, requestID, decision, strings.TrimSpace(note))
	if errors.Is(err, ErrConflict) {
		return nil, phttp.NewConflict("request is no longer pending")
	}
	if err != nil {
		return nil, err
	}
	action, _ := escrowDecision(map[bool]string{true: "accept", false: "reject"}[decision == "accepted"], "held", req.FeeCredits)
	if decision == "accepted" {
		if _, err = s.repo.Enroll(ctx, tx, req); err != nil {
			return nil, err
		}
	} else if action == "refund" {
		if err = s.repo.RefundHold(ctx, tx, req.ID); err != nil {
			return nil, err
		}
	}
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(req.StudentEmail), `{"reason":"guide-request-decided"}`)
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"request-decided"}`)
	}
	return req, nil
}

func (s *Service) CancelRequest(ctx context.Context, tx pgx.Tx, studentID, requestID string) (*GuidanceRequest, error) {
	if !phttp.ValidUUID(requestID) {
		return nil, phttp.NewBadRequest("invalid request id")
	}
	req, err := s.repo.CancelRequestByStudent(ctx, tx, studentID, requestID)
	if errors.Is(err, ErrConflict) {
		return nil, phttp.NewConflict("only a pending guidance request can be cancelled")
	}
	if err != nil {
		return nil, err
	}
	action, _ := escrowDecision("cancel", "held", req.FeeCredits)
	if action == "refund" {
		if err := s.repo.RefundHold(ctx, tx, req.ID); err != nil {
			return nil, err
		}
	}
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(req.GuideID), `{"reason":"cancelled"}`)
	}
	return req, nil
}

func (s *Service) CompleteRequest(ctx context.Context, tx pgx.Tx, guideID, crmID string) (*GuidanceRequest, error) {
	if !phttp.ValidUUID(crmID) {
		return nil, phttp.NewBadRequest("invalid CRM student id")
	}
	current, _, err := s.repo.CRMStudent(ctx, tx, guideID, crmID)
	if err != nil {
		return nil, err
	}
	allowed := current.Stage == "submitted" || current.Stage == "payment_pending" || current.Stage == "locked" || current.Stage == "won"
	if !allowed || current.RequestID == "" {
		return nil, phttp.NewConflict("guidance can be completed only after application submission")
	}
	requests, err := s.repo.ListRequests(ctx, tx, guideID, true)
	if err != nil {
		return nil, err
	}
	var fee int
	for _, request := range requests {
		if request.ID == current.RequestID && request.Status == "accepted" {
			fee = request.FeeCredits
			break
		}
	}
	action, _ := escrowDecision("complete", "held", fee)
	if action == "capture" {
		if err := s.repo.CaptureHold(ctx, tx, current.RequestID); err != nil {
			return nil, err
		}
	}
	req, err := s.repo.CompleteRequest(ctx, tx, guideID, crmID)
	if errors.Is(err, ErrConflict) {
		return nil, phttp.NewConflict("guidance request is not accepted or the application is not submitted")
	}
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(req.StudentEmail), `{"reason":"guidance-completed"}`)
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"guidance-completed"}`)
	}
	return req, err
}

func (s *Service) ReviewGuide(ctx context.Context, tx pgx.Tx, studentID, guideID string, in ReviewInput) (*GuideReview, error) {
	if !phttp.ValidUUID(guideID) || !phttp.ValidUUID(in.RequestID) {
		return nil, phttp.NewBadRequest("valid guide and request ids are required")
	}
	if in.Rating < 1 || in.Rating > 5 {
		return nil, phttp.NewBadRequest("rating must be between 1 and 5")
	}
	in.Comment = strings.TrimSpace(in.Comment)
	if len(in.Comment) > 2000 {
		return nil, phttp.NewBadRequest("review comment is too long")
	}
	review, err := s.repo.InsertReview(ctx, tx, studentID, guideID, in)
	if errors.Is(err, ErrConflict) || (err != nil && strings.Contains(err.Error(), "duplicate key")) {
		return nil, phttp.NewConflict("this completed guidance request has already been reviewed or is not eligible")
	}
	if err != nil {
		return nil, err
	}
	if err := s.repo.RecalcRating(ctx, tx, guideID); err != nil {
		return nil, err
	}
	return review, nil
}

func (s *Service) OnPaymentPaid(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) error {
	guideIDs, err := s.repo.LockCRMForPaidApplication(ctx, tx, studentEmail, applicationID)
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(studentEmail), `{"reason":"payment-paid"}`)
		for _, guideID := range guideIDs {
			s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"payment-paid"}`)
		}
	}
	return err
}
