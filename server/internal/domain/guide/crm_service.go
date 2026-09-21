package guide

import (
	"context"
	"encoding/json"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
	"github.com/jackc/pgx/v5"
)

var legalStages = map[string]map[string]bool{
	"new": {"contacted": true, "lost": true}, "contacted": {"profile": true, "lost": true},
	"profile": {"forms": true, "lost": true}, "forms": {"submitted": true, "lost": true},
	"submitted": {"payment_pending": true, "lost": true}, "payment_pending": {"locked": true, "lost": true},
	"locked": {"won": true, "lost": true}, "won": {}, "lost": {},
}

func (s *Service) CRM(ctx context.Context, tx pgx.Tx, guideID string) ([]CRMStudent, error) {
	return s.repo.ListCRM(ctx, tx, guideID)
}
func (s *Service) CRMStudent(ctx context.Context, tx pgx.Tx, guideID, id string) (*CRMStudent, []CRMNote, error) {
	return s.repo.CRMStudent(ctx, tx, guideID, id)
}
func (s *Service) MoveStage(ctx context.Context, tx pgx.Tx, guideID, email, id, stage string) (*CRMStudent, error) {
	current, _, err := s.repo.CRMStudent(ctx, tx, guideID, id)
	if err != nil {
		return nil, err
	}
	if !legalStages[current.Stage][stage] {
		return nil, phttp.NewBadRequest("illegal CRM stage transition")
	}
	student, err := s.repo.SetStage(ctx, tx, guideID, id, stage, email)
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"stage"}`)
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(current.StudentEmail), `{"reason":"guide-progress"}`)
	}
	return student, err
}
func (s *Service) AddNote(ctx context.Context, tx pgx.Tx, guideID, email, id, text string) (*CRMNote, error) {
	text = strings.TrimSpace(text)
	if text == "" || len(text) > 2000 {
		return nil, phttp.NewBadRequest("note must be between 1 and 2000 characters")
	}
	return s.repo.AddNote(ctx, tx, guideID, id, email, text)
}
func (s *Service) StudentDashboard(ctx context.Context, tx pgx.Tx, studentID string) (*StudentGuideDashboard, error) {
	return s.repo.StudentDashboard(ctx, tx, studentID)
}
func (s *Service) SetAccess(ctx context.Context, tx pgx.Tx, studentID, guideID string, grant bool) error {
	if !phttp.ValidUUID(guideID) {
		return phttp.NewBadRequest("invalid guide id")
	}
	return s.repo.SetAccess(ctx, tx, studentID, guideID, grant)
}
func (s *Service) StudentProfile(ctx context.Context, tx pgx.Tx, studentID string) (json.RawMessage, error) {
	return s.repo.GuideProfileJSON(ctx, tx, studentID)
}
func (s *Service) UpdateStudentProfile(ctx context.Context, tx pgx.Tx, studentID string, in ActAsProfileInput) error {
	if in.Section != "personal" && in.Section != "academic" && in.Section != "preferences" {
		return phttp.NewBadRequest("invalid profile section")
	}
	if len(in.Data) == 0 {
		return phttp.NewBadRequest("profile data is required")
	}
	return s.repo.UpdateStudentProfile(ctx, tx, studentID, in.Section, in.Data)
}
func (s *Service) UpsertDraft(ctx context.Context, tx pgx.Tx, studentID string, in ActAsDraftInput) (string, error) {
	if !phttp.ValidUUID(studentID) || !phttp.ValidUUID(in.CollegeID) || !phttp.ValidUUID(in.CourseID) {
		return "", phttp.NewBadRequest("valid student, college and course ids are required")
	}
	if in.Step < 0 || in.Step > 5 {
		return "", phttp.NewBadRequest("step must be between 0 and 5")
	}
	return s.repo.UpsertDraft(ctx, tx, studentID, in)
}
func (s *Service) Draft(ctx context.Context, tx pgx.Tx, studentID, draftID string) (*ActAsDraft, error) {
	if !phttp.ValidUUID(studentID) || !phttp.ValidUUID(draftID) {
		return nil, phttp.NewBadRequest("valid student and application ids are required")
	}
	return s.repo.Draft(ctx, tx, studentID, draftID)
}
func (s *Service) CheckActAsEligibility(ctx context.Context, tx pgx.Tx, studentID string, in EligibilityInput) (any, error) {
	if !phttp.ValidUUID(studentID) || !phttp.ValidUUID(in.CollegeID) || !phttp.ValidUUID(in.CourseID) {
		return nil, phttp.NewBadRequest("valid student, college and course ids are required")
	}
	if s.admissions == nil {
		return nil, phttp.NewBadRequest("admissions eligibility is unavailable")
	}
	// The admissions service is the single eligibility implementation for both
	// the student wizard and grant-checked guide act-as wizard.
	return s.admissions.CheckEligibility(ctx, tx, studentID, in.CollegeID, in.CourseID)
}
func (s *Service) SubmitActAsApplication(ctx context.Context, tx pgx.Tx, guideID, studentID string, in ActAsSubmitInput) (*ActAsSubmission, error) {
	if !phttp.ValidUUID(studentID) || !phttp.ValidUUID(in.DraftID) {
		return nil, phttp.NewBadRequest("valid student and draft ids are required")
	}
	crmRows, err := s.repo.ListCRM(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	var crm *CRMStudent
	for i := range crmRows {
		if crmRows[i].StudentID == studentID {
			crm = &crmRows[i]
			break
		}
	}
	if crm == nil || !crm.AccessGranted {
		return nil, phttp.NewForbidden("active student access grant required")
	}
	if crm.Stage != "forms" && crm.Stage != "submitted" && crm.Stage != "payment_pending" {
		return nil, phttp.NewBadRequest("student must be in forms stage before submission")
	}
	out, err := s.repo.SubmitApplication(ctx, tx, studentID, in)
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"application-submitted"}`)
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(crm.StudentEmail), `{"reason":"application-submitted"}`)
	}
	return out, err
}
func (s *Service) NotifyPayment(ctx context.Context, tx pgx.Tx, guideID, guideEmail, crmID, appID string) error {
	if appID != "" && !phttp.ValidUUID(appID) {
		return phttp.NewBadRequest("invalid application id")
	}
	current, _, err := s.repo.CRMStudent(ctx, tx, guideID, crmID)
	if err != nil {
		return err
	}
	if current.Stage != "submitted" {
		return phttp.NewBadRequest("student must be in submitted stage before payment handback")
	}
	email, err := s.repo.NotifyPayment(ctx, tx, guideID, crmID, appID)
	if err != nil {
		return err
	}
	_, err = s.repo.SetStage(ctx, tx, guideID, crmID, "payment_pending", guideEmail)
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(email), `{"reason":"payment-needed"}`)
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"payment-needed"}`)
	}
	return err
}
