 // Package admissions — service layer.
 // Business logic for the admissions domain: listing/creating applications,
 // reading timelines, and managing application drafts.
 // Single mutation path: handler → service (validate) → repository (persist).
 package admissions
 
import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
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
 
 // RevealCollegeContact spends 100 AARVETHU Credits to reveal the applicant's
 // phone once (idempotent). Verified college ownership first for a clean 404.
 func (s *Service) RevealCollegeContact(ctx context.Context, tx pgx.Tx, collegeID, applicationID string) (string, error) {
 	app, err := s.repo.LockApplicationForCollege(ctx, tx, applicationID, collegeID)
 	if err != nil {
 		return "", err
 	}
 	if app == nil {
 		return "", phttp.NewNotFound("application not found")
 	}
return s.repo.RevealCollegeAppContact(ctx, tx, applicationID)
}

// CollegeApplicantProfile returns one applicant's full profile for the owning
// college's review popup (058). Breaks with a 404 when the application is not
// the college's or does not exist.
func (s *Service) CollegeApplicantProfile(ctx context.Context, tx pgx.Tx, collegeID, applicationID string) (*ApplicantProfile, error) {
	app, err := s.repo.LockApplicationForCollege(ctx, tx, applicationID, collegeID)
	if err != nil {
		return nil, err
	}
	if app == nil {
		return nil, phttp.NewNotFound("application not found")
	}
	profile, err := s.repo.CollegeApplicantProfile(ctx, tx, applicationID)
	if err != nil {
		return nil, err
	}
	if profile == nil {
		return nil, phttp.NewNotFound("applicant profile not found")
	}
	return profile, nil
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
	app, err := s.repo.CreateApplication(ctx, tx, studentEmail, studentID, collegeID, courseID)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "uq_apps_active" {
			return nil, phttp.NewConflict("You already have an application for this course.")
		}
		return nil, err
	}
	return app, nil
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

// EligibilityCheckResult is the POST /applications/eligibility-check response:
// eligible plus blocking reasons and non-blocking notes. Apply-flow step 1
// (micro-commitment) — a real student-vs-course evaluation, never a checkbox
// decoration.
type EligibilityCheckResult struct {
	Eligible bool     `json:"eligible"`
	Reasons  []string `json:"reasons"`
	Notes    []string `json:"notes"`
}

// CheckEligibility evaluates the student's real academic record against the
// course's published criteria. The reference stores criteria as free text
// ("10+2 PCM, min 60%", seed L162–168); the server parses the minimum-12th
// percentage from it and compares against the student's 12th percentage on
// file. Course availability (open + not archived) is enforced. Subject-stream
// requirements (e.g. PCM) are not tracked per-student, so they surface as
// non-blocking notes rather than hard failures.
func (s *Service) CheckEligibility(ctx context.Context, tx pgx.Tx, userID, collegeID, courseID string) (*EligibilityCheckResult, error) {
	if collegeID == "" || courseID == "" {
		return nil, phttp.NewBadRequest("college_id and course_id are required")
	}

	course, err := s.repo.EligibilityCheckCourse(ctx, tx, collegeID, courseID)
	if err != nil {
		return nil, err
	}
	if course == nil {
		return nil, phttp.NewNotFound("course not found")
	}

	res := &EligibilityCheckResult{Eligible: true, Reasons: []string{}, Notes: []string{}}

	if course.Archived {
		res.Eligible = false
		res.Reasons = append(res.Reasons, "This course is archived and no longer accepting applications.")
	}
	if !course.AdmissionOpen {
		res.Eligible = false
		res.Reasons = append(res.Reasons, "Admissions are currently closed for "+course.Name+".")
	}

	student, err := s.repo.EligibilityCheckStudent(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	if student == nil {
		res.Notes = append(res.Notes,
			"Your 10th/12th marks are not in your profile yet — add them in My Profile so colleges can verify your eligibility.")
	} else {
		if minPct, ok := parseMinPct(course.Eligibility); ok {
			twelfth, pctErr := strconv.ParseFloat(student.TwelfthPct, 64)
			if pctErr != nil {
				res.Notes = append(res.Notes,
					"This course requires at least "+strconv.Itoa(minPct)+"% in 12th — your profile has no 12th percentage on file.")
			} else if twelfth < float64(minPct) {
				res.Eligible = false
				res.Reasons = append(res.Reasons, fmt.Sprintf(
					"This course requires at least %d%% in 12th; your profile has %.0f%%.", minPct, twelfth))
			}
		}
		upper := strings.ToUpper(course.Eligibility)
		if strings.Contains(upper, "PCM") {
			res.Notes = append(res.Notes,
				"This course requires the PCM subject group — confirm your 12th subjects include Physics, Chemistry and Mathematics.")
		}
		if course.Exam != "" && course.Exam != "None" && student.EntranceExam == "" {
			res.Notes = append(res.Notes,
				"This course accepts "+course.Exam+" scores — your profile has no entrance exam recorded yet.")
		}
	}

	return res, nil
}

// parseMinPct extracts a "min NN%" threshold from the free-text eligibility
// (seed format: "10+2 PCM, min 60%"). Returns ok=false when no threshold is
// stated.
func parseMinPct(text string) (int, bool) {
	m := minPctRe.FindStringSubmatch(text)
	if m == nil {
		return 0, false
	}
	n, err := strconv.Atoi(m[1])
	if err != nil || n <= 0 || n > 100 {
		return 0, false
	}
	return n, true
}

var minPctRe = regexp.MustCompile(`(?i)min\s*(\d{1,3})\s*%`)
