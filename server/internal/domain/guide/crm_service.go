package guide

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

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

// checkConversionTransition blocks marking a student won unless a confirmed
// application or approved external admission backs the conversion.
func checkConversionTransition(stage string, verified bool) error {
	if stage == "won" && !verified {
		return phttp.NewBadRequest("conversion requires a verified admission")
	}
	return nil
}

func (s *Service) CRM(ctx context.Context, tx pgx.Tx, guideID string) ([]CRMStudent, error) {
	return s.repo.ListCRM(ctx, tx, guideID)
}
func (s *Service) CRMStudent(ctx context.Context, tx pgx.Tx, guideID, id string) (*CRMStudent, []CRMNote, error) {
	return s.repo.CRMStudent(ctx, tx, guideID, id)
}
const crmFollowUpGrace = 24 * time.Hour

func parseFollowUpTime(raw string) (time.Time, error) {
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t, nil
	}
	if t, err := time.Parse("2006-01-02", raw); err == nil {
		return t, nil
	}
	return time.Time{}, errors.New("invalid follow-up date")
}

func normalizeFollowUpAt(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	t, err := parseFollowUpTime(raw)
	if err != nil {
		return "", phttp.NewBadRequest("follow-up date is invalid")
	}
	if t.Before(time.Now().Add(-crmFollowUpGrace)) {
		return "", phttp.NewBadRequest("follow-up date cannot be more than a day in the past")
	}
	return t.UTC().Format(time.RFC3339), nil
}

func normalizeFollowUpReason(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if utf8.RuneCountInString(raw) > 280 {
		return "", phttp.NewBadRequest("follow-up reason must be 280 characters or fewer")
	}
	return raw, nil
}

func defaultFollowUpAt(now time.Time) string {
	return now.Add(48 * time.Hour).UTC().Format(time.RFC3339)
}

func (s *Service) MoveStage(ctx context.Context, tx pgx.Tx, guideID, email, id, stage, followUpAt, reason string) (*CRMStudent, error) {
	current, _, err := s.repo.CRMStudent(ctx, tx, guideID, id)
	if err != nil {
		return nil, err
	}
	if !legalStages[current.Stage][stage] {
		return nil, phttp.NewBadRequest("illegal CRM stage transition")
	}
	if stage == "won" {
		verified, err := s.repo.HasVerifiedConversion(ctx, tx, guideID, id)
		if err != nil {
			return nil, err
		}
		if err := checkConversionTransition(stage, verified); err != nil {
			return nil, err
		}
	}
	reason, err = normalizeFollowUpReason(reason)
	if err != nil {
		return nil, err
	}
	var nextAt string
	if stage == "won" || stage == "lost" {
		nextAt, reason = "", ""
	} else {
		nextAt, err = normalizeFollowUpAt(followUpAt)
		if err != nil {
			return nil, err
		}
		if nextAt == "" {
			nextAt = defaultFollowUpAt(time.Now())
			if reason == "" {
				reason = "Follow up after stage change"
			}
		}
	}
	student, err := s.repo.SetStage(ctx, tx, guideID, id, stage, email, nextAt, reason)
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"stage"}`)
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(current.StudentEmail), `{"reason":"guide-progress"}`)
	}
	return student, err
}
func (s *Service) SetFollowUp(ctx context.Context, tx pgx.Tx, guideID, id, followUpAt, reason string) (*CRMStudent, error) {
	nextAt, err := normalizeFollowUpAt(followUpAt)
	if err != nil {
		return nil, err
	}
	reason, err = normalizeFollowUpReason(reason)
	if err != nil {
		return nil, err
	}
	if nextAt == "" {
		reason = ""
	}
	return s.repo.SetFollowUp(ctx, tx, guideID, id, nextAt, reason)
}
func (s *Service) Timeline(ctx context.Context, tx pgx.Tx, guideID, id string) ([]CRMTimelineEntry, error) {
	return s.repo.Timeline(ctx, tx, guideID, id)
}
func (s *Service) AddNote(ctx context.Context, tx pgx.Tx, guideID, email, id, kind, text string) (*CRMNote, error) {
	text = strings.TrimSpace(text)
	if text == "" || len(text) > 2000 {
		return nil, phttp.NewBadRequest("note must be between 1 and 2000 characters")
	}
	if kind == "" {
		kind = "note"
	}
	if kind != "note" && kind != "call" {
		return nil, phttp.NewBadRequest("note kind must be note or call")
	}
	return s.repo.AddNote(ctx, tx, guideID, id, email, kind, text)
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
	if err == nil && crm.Stage == "forms" {
		_, err = s.repo.SetStage(ctx, tx, guideID, crm.ID, "submitted", crm.StudentEmail, defaultFollowUpAt(time.Now()), "Application submitted")
	}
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
	_, err = s.repo.SetStage(ctx, tx, guideID, crmID, "payment_pending", guideEmail, defaultFollowUpAt(time.Now()), "Payment handover sent")
	if err == nil && s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(email), `{"reason":"payment-needed"}`)
		s.pub.PublishAfterCommit(ctx, realtime.GuideCRMTopic(guideID), `{"reason":"payment-needed"}`)
	}
	return err
}
