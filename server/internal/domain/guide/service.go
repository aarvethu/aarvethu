package guide

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/admissions"
	"github.com/aarvethu/server/internal/domain/credits"
	"github.com/aarvethu/server/internal/integration/payment"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// guidanceFeeCredits is the price a student pays for guidance. V4.0 §13:
// student guidance is 100% free — there is no escrow hold, no acquisition
// charge and no phone-reveal charge (AGENTS.md §0.0).
const guidanceFeeCredits = 0

// Landing capture validation mirrors identity's student-mobile and email rules.
var (
	landingMobileRegex = regexp.MustCompile(`^[6-9]\d{9}$`)
	landingEmailRegex  = regexp.MustCompile(`^[^@]+@[^@]+\.[^@]+$`)
)

type Service struct {
	repo       *Repository
	credits    *credits.Service
	gw         *payment.Service
	pub        realtime.Publisher
	admissions *admissions.Service
	biller     ClickBiller
	kyc        KYCStore
}

// ClickBiller records the sponsored-placement click that a card interaction
// represents. It is satisfied by the sponsor domain and called inside the same
// transaction as the lead event, so charging shares the single mutation path
// (§3.5) and needs no extra client call. Optional (nil in tests/other callers).
type ClickBiller interface {
	RecordCardClick(ctx context.Context, tx pgx.Tx, studentID, collegeID, courseID, source string) error
}

func NewService(repo *Repository, creditsSvc *credits.Service, gw *payment.Service, pub realtime.Publisher, admissionsSvc *admissions.Service, biller ClickBiller) *Service {
	return &Service{repo: repo, credits: creditsSvc, gw: gw, pub: pub, admissions: admissionsSvc, biller: biller}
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
	// Sponsored placement billing shares this transaction: the first click of
	// the day bills the college (or is recorded as organic); repeats are no-ops.
	if s.biller != nil {
		if err := s.biller.RecordCardClick(ctx, tx, studentID, in.CollegeID, in.CourseID, in.Source); err != nil {
			return nil, err
		}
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

func (s *Service) AcquireLead(ctx context.Context, tx pgx.Tx, guideID, leadID string) (*AcquireResult, error) {
	if !phttp.ValidUUID(leadID) {
		return nil, phttp.NewBadRequest("invalid lead id")
	}
	result, err := s.repo.AcquireLead(ctx, tx, guideID, leadID)
	if err != nil && strings.Contains(err.Error(), "no longer available") {
		return nil, phttp.NewConflict("lead is no longer available")
	}
	if err != nil && strings.Contains(err.Error(), "reserved for the selected guide") {
		return nil, phttp.NewConflict("lead is reserved for the selected guide")
	}
	if err != nil && strings.Contains(err.Error(), "routed to college-authorised guides") {
		return nil, phttp.NewConflict("lead is routed to college-authorised guides")
	}
	if err != nil && strings.Contains(err.Error(), "insufficient AARVETHU Credits") {
		return nil, phttp.NewConflict("insufficient AARVETHU Credits")
	}
	if err != nil {
		return nil, err
	}
	if result.GuidanceRequestID != "" {
		// Guidance lead acquired: the consultant is assigned + enrolled. Hide the
		// email from browsing leads; expose it only for guidance acquisitions.
		if s.pub != nil {
			s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"request-acquired"}`)
			s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(result.StudentEmail), `{"reason":"guidance-acquired"}`)
		}
	} else {
		result.StudentEmail = ""
	}
	return result, nil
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

// RequestGuidanceForStudent creates a guidance request and announces it as an
// open lead. Free to students: no escrow hold is placed (V4.0 §13). A request
// with a selected guide is Priority Exclusive (₹2,000) and dedicated to that
// guide; without one it is broadcast (Standard ₹500, or Exclusive ₹1,500 when
// the college authorises guides).
func (s *Service) RequestGuidanceForStudent(ctx context.Context, tx pgx.Tx, studentID string, in GuidanceRequestInput) (*GuidanceRequest, error) {
	if err := validateGuidanceInput(in); err != nil {
		return nil, err
	}
	if !in.Consent {
		return nil, phttp.NewBadRequest("consent is required to share your request with a recipient")
	}
	selectedGuide := strings.TrimSpace(in.GuideID)
	if selectedGuide != "" {
		approved, err := s.repo.GuideIsApproved(ctx, tx, selectedGuide)
		if err != nil {
			return nil, err
		}
		if !approved {
			return nil, phttp.NewBadRequest("the selected guide is not available")
		}
	}
	name, email, err := s.repo.StudentIdentity(ctx, tx, studentID)
	if err != nil {
		return nil, err
	}
	req, err := s.repo.CreateGuidanceRequest(ctx, tx, studentID, name, email, "", selectedGuide, in.CollegeID, strings.TrimSpace(in.StudentNote), guidanceFeeCredits)
	if err != nil {
		return nil, err
	}
	lead, err := s.repo.CreateGuidanceLead(ctx, tx, req)
	if err != nil {
		return nil, err
	}
	if s.pub != nil {
		guideIDs, lookupErr := s.repo.EligibleGuideIDs(ctx, tx, lead.ID)
		if lookupErr == nil {
			for _, guideID := range guideIDs {
				s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(guideID), `{"reason":"guidance-requested"}`)
			}
		}
	}
	return req, nil
}

func validateGuidanceInput(in GuidanceRequestInput) error {
	if in.CollegeID == "" || !phttp.ValidUUID(in.CollegeID) {
		return phttp.NewBadRequest("a valid college is required")
	}
	if in.GuideID != "" && !phttp.ValidUUID(in.GuideID) {
		return phttp.NewBadRequest("invalid guide_id")
	}
	if len(strings.TrimSpace(in.StudentNote)) > 1000 {
		return phttp.NewBadRequest("student note is too long")
	}
	return nil
}

// PilotPolicy returns the platform-wide Pilot Programme window and the
// monthly free standard-lead limit for the guide console.
func (s *Service) PilotPolicy(ctx context.Context, tx pgx.Tx) (*PilotPolicy, error) {
	return s.repo.PilotPolicy(ctx, tx)
}

// CaptureLandingRequest records an anonymous "Ask a Guide" landing enquiry as an
// unbound guidance request + open marketplace lead. It never charges the
// visitor (no escrow) and never echoes student PII. A non-empty honeypot returns
// a benign success without persisting anything.
func (s *Service) CaptureLandingRequest(ctx context.Context, tx pgx.Tx, in LandingRequestInput) (*LandingCapture, error) {
	in.Mobile = strings.TrimSpace(in.Mobile)
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Message = strings.TrimSpace(in.Message)
	in.CollegeID = strings.TrimSpace(in.CollegeID)

	if strings.TrimSpace(in.Website) != "" {
		return &LandingCapture{}, nil
	}
	if !landingMobileRegex.MatchString(in.Mobile) {
		return nil, phttp.NewBadRequest("a valid 10-digit mobile number is required")
	}
	if in.Name == "" || len(in.Name) > 120 {
		return nil, phttp.NewBadRequest("name is required")
	}
	if !landingEmailRegex.MatchString(in.Email) {
		return nil, phttp.NewBadRequest("a valid email is required")
	}
	if len(in.Message) > 1000 {
		return nil, phttp.NewBadRequest("message is too long")
	}
	if in.CollegeID != "" && !phttp.ValidUUID(in.CollegeID) {
		return nil, phttp.NewBadRequest("invalid college_id")
	}

	capture, err := s.repo.CaptureLandingRequest(ctx, tx, in, guidanceFeeCredits)
	if err != nil {
		return nil, err
	}
	// Broadcast the new open lead to every consultant (a landing lead is
	// guide-agnostic, so that is all of them). GuideIDs reads crm.guide_profiles
	// directly because the capture transaction carries no RLS user context.
	if capture.Created && s.pub != nil && capture.LeadID != "" {
		if guideIDs, lookupErr := s.repo.GuideIDs(ctx, tx); lookupErr == nil {
			for _, guideID := range guideIDs {
				s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(guideID), `{"reason":"landing-request"}`)
			}
		}
	}
	return capture, nil
}

// ClaimLandingRequests binds anonymous landing requests to a newly identified
// user by mobile and enrols them with any consultant who already acquired the
// request. It implements the narrow identity.Claimer interface so identity never
// imports crm (mirrors the optional ClickBiller pattern).
func (s *Service) ClaimLandingRequests(ctx context.Context, tx pgx.Tx, userID, mobile string) error {
	_, err := s.repo.ClaimRequestsForUser(ctx, tx, userID, mobile)
	return err
}

func (s *Service) Requests(ctx context.Context, tx pgx.Tx, ownerID string, guide bool) ([]GuidanceRequest, error) {
	return s.repo.ListRequests(ctx, tx, ownerID, guide)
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
	// V4.0: guidance holds no escrow, so cancellation refunds nothing.
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(req.StudentEmail), `{"reason":"guidance-cancelled"}`)
	}
	return req, nil
}

// SwitchGuide releases an acquired request back to the marketplace and
// re-announces it, so the student can choose another guide.
func (s *Service) SwitchGuide(ctx context.Context, tx pgx.Tx, studentID, requestID string) (*GuidanceRequest, error) {
	if !phttp.ValidUUID(requestID) {
		return nil, phttp.NewBadRequest("invalid request id")
	}
	req, err := s.repo.ReleaseRequestByStudent(ctx, tx, studentID, requestID)
	if errors.Is(err, ErrConflict) {
		return nil, phttp.NewConflict("guidance can be switched only before an application is submitted")
	}
	if err != nil {
		return nil, err
	}
	lead, err := s.repo.CreateGuidanceLead(ctx, tx, req)
	if err != nil {
		return nil, err
	}
	if s.pub != nil {
		if guideIDs, lookupErr := s.repo.EligibleGuideIDs(ctx, tx, lead.ID); lookupErr == nil {
			for _, guideID := range guideIDs {
				s.pub.PublishAfterCommit(ctx, realtime.GuideRequestsTopic(guideID), `{"reason":"guidance-requested"}`)
			}
		}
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
	// V4.0: completion settles no payout — AARVETHU pays no guide commission
	// and guidance holds no escrow (AGENTS.md §0.0).
	req, err := s.repo.CompleteRequest(ctx, tx, guideID, crmID)
	if errors.Is(err, ErrConflict) {
		return nil, phttp.NewConflict("guidance request is not acquired or the application is not submitted")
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
