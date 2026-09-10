 // Package admissions — service layer.
 // Business logic for the admissions domain: listing/creating applications,
 // reading timelines, and managing application drafts.
 // Single mutation path: handler → service (validate) → repository (persist).
 package admissions
 
 import (
 	"context"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	"github.com/jackc/pgx/v5"
 )
 
 // Service holds the business logic for the admissions domain.
 type Service struct {
 	repo *Repository
 }
 
 func NewService(repo *Repository) *Service {
 	return &Service{repo: repo}
 }
 
 // ListApplications returns the current student's applications.
 func (s *Service) ListApplications(ctx context.Context, tx pgx.Tx, studentEmail string) ([]ApplicationListItem, error) {
 	return s.repo.ListApplications(ctx, tx, studentEmail)
 }
 
 // ListApplicationsForCollege returns the college's applications with SLA info
 // (college portal review tab — reference L1255–1260).
 func (s *Service) ListApplicationsForCollege(ctx context.Context, tx pgx.Tx, collegeID string) ([]CollegeAppWithSLA, error) {
 	items, err := s.repo.ListApplicationsForCollege(ctx, tx, collegeID)
 	if err != nil {
 		return nil, err
 	}
 	out := make([]CollegeAppWithSLA, 0, len(items))
 	for _, it := range items {
 		out = append(out, CollegeAppWithSLA{
 			ApplicationListItem: it,
 			SLA:                 SLAStatus(it.Status, it.CreatedAt),
 		})
 	}
 	return out, nil
 }
 
 // CreateApplication validates that the course belongs to the college and creates
 // the application with an initial 'submitted' status.
 // Reference guards (ApplyFlow L1111–1131): college/course must exist and be
 // active (archived courses are "no longer available"), and the student must not
 // already hold a non-terminal application for the same college+course.
 func (s *Service) CreateApplication(ctx context.Context, tx pgx.Tx, studentEmail, studentID, collegeID, courseID string) (*Application, error) {
 	if collegeID == "" || courseID == "" {
 		return nil, phttp.NewBadRequest("college_id and course_id are required")
 	}
 	valid, err := s.repo.CourseBelongsToCollege(ctx, tx, collegeID, courseID)
 	if err != nil {
 		return nil, err
 	}
 	if !valid {
 		return nil, phttp.NewBadRequest("This course is no longer available")
 	}
 	existing, err := s.repo.FindActiveApplication(ctx, tx, studentEmail, collegeID, courseID)
 	if err != nil {
 		return nil, err
 	}
 	if existing != nil {
 		// Reference message (L1127): "You already have an application for this course."
 		return nil, phttp.NewConflict("You already have an application for this course.")
 	}
 	return s.repo.CreateApplication(ctx, tx, studentEmail, studentID, collegeID, courseID)
 }
 
 // GetDraft returns the current user's draft, optionally filtered by college+course.
 // Returns nil (with a 404 by the handler) when not found.
 func (s *Service) GetDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string) (*ApplicationDraft, error) {
 	if collegeID == "" && courseID == "" {
 		drafts, err := s.repo.ListDrafts(ctx, tx, studentEmail)
 		if err != nil {
 			return nil, err
 		}
 		if len(drafts) == 0 {
 			return nil, phttp.NewNotFound("no draft found")
 		}
 		return &drafts[0], nil
 	}
 	d, err := s.repo.GetDraft(ctx, tx, studentEmail, collegeID, courseID)
 	if err != nil {
 		return nil, err
 	}
 	if d == nil {
 		return nil, phttp.NewNotFound("no draft found")
 	}
 	return d, nil
 }
 
 // UpsertDraft validates college/course presence and upserts the draft.
 func (s *Service) UpsertDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string, step int, formData []byte) (*ApplicationDraft, error) {
 	if collegeID == "" || courseID == "" {
 		return nil, phttp.NewBadRequest("college_id and course_id are required")
 	}
 	if step < 0 || step > 5 {
 		return nil, phttp.NewBadRequest("step must be between 0 and 5")
 	}
 	if formData == nil {
 		formData = []byte("{}")
 	}
 	return s.repo.UpsertDraft(ctx, tx, studentEmail, collegeID, courseID, step, formData)
 }
 
 // DeleteDraft clears the current user's draft for a college+course (reference
 // submit(): delete d.drafts[draftKey]).
 func (s *Service) DeleteDraft(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, courseID string) error {
 	if collegeID == "" || courseID == "" {
 		return phttp.NewBadRequest("college_id and course_id are required")
 	}
 	return s.repo.DeleteDraft(ctx, tx, studentEmail, collegeID, courseID)
 }
 
 // GetTimeline returns the timeline for an application owned by the current student.
 func (s *Service) GetTimeline(ctx context.Context, tx pgx.Tx, applicationID, studentEmail string) ([]TimelineEntry, error) {
 	if applicationID == "" {
 		return nil, phttp.NewBadRequest("application id is required")
 	}
 	owned, err := s.repo.ApplicationOwnedBy(ctx, tx, applicationID, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	if !owned {
 		return nil, phttp.NewNotFound("application not found")
 	}
 	return s.repo.ListTimeline(ctx, tx, applicationID)
 }

(End of file - total 131 lines)