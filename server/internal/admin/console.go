// admin console — the Super Admin read/query side (M5).
//
// Reference logic (aarvethu-app-v8.html AdminArea L1476–1497):
//
//	Applications tab (L1471–1478): rows of student.name → college.name with the
//	  course name and a status pill.
//	Payments tab (L1479): flat payments txnId · college · method + amount.
//	  (Refund decisions are already handled by admissions LifecycleService —
//	  GET/PATCH /admin/refunds — and are NOT duplicated here.)
//	College detail modal (L1491–1497): status pill + ARV level/score + %
//	  profile complete, an identity/legal/contact summary, course count, and
//	  confidential bank details (Super Admin only). Completion/ARV come from
//	  the PortalProvider, which delegates to the catalog PortalService — the
//	  single source of truth for the reference formulas (no duplication).
//	Raise question (L1436–1445): subject "AARVETHU Admin question", a
//	  notification to the target student with the exact reference text, and an
//	  audit-log entry (trust rule §12.7).
//
// Scope decision (documented): GET /questions/{id} + POST /questions/{id}/responses
// are DEFERRED — the reference UI and this client have no consumer for them
// (AGENTS.md §3.6 traceability: "if you can't answer why, don't write it").
package admin

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// CompletionSummary is the admin-facing profile-completion summary: the
// percent plus the reference missing-section labels.
type CompletionSummary struct {
	Percent int      `json:"percent"`
	Missing []string `json:"missing"`
}

// PortalProvider supplies the admin console's portal-derived views
// (completion + ARV + flattened college profile). It is implemented by the
// router's portalAdapter, which delegates to catalog.PortalService.
// ComputeCompletion/ComputeARV so the reference formulas live in one place.
type PortalProvider interface {
	CollegeDetail(ctx context.Context, tx pgx.Tx, collegeID string) (*CollegeDetailView, error)
	// CollegeCompletion returns the completion percent + missing-section
	// labels for one college (any status) — used by the admin colleges tab
	// (reference L1469 "% complete") and the data-quality overview panel.
	CollegeCompletion(ctx context.Context, tx pgx.Tx, collegeID string) (*CompletionSummary, error)
	// CollegeCompletions computes the same canonical result for a list in one
	// bulk read, avoiding the admin table's former N+1 portal loads.
	CollegeCompletions(ctx context.Context, tx pgx.Tx, collegeIDs []string) (map[string]int, error)
	// CollegeCompletionSummaries returns the full completion summary (percent
	// + missing-section labels) for a list in one bulk read — used by the
	// data-quality overview panel so it no longer loads the portal graph once
	// per verified college.
	CollegeCompletionSummaries(ctx context.Context, tx pgx.Tx, collegeIDs []string) (map[string]*CompletionSummary, error)
}

// ARVView is the admin-facing ARV summary (reference L1492 pill).
type ARVView struct {
	Score int    `json:"score"`
	Level string `json:"level"`
}

// CompletionView is the admin-facing profile-completion summary.
type CompletionView struct {
	Percent int `json:"percent"`
}

// CollegeDetailView is the full college-detail modal payload (L1491–1497).
// College is a flattened map with the exact field names admin-area.tsx renders.
type CollegeDetailView struct {
	College    map[string]interface{} `json:"college"`
	ARV        ARVView                `json:"arv"`
	Completion CompletionView         `json:"completion"`
}

// ConsoleService implements the Super Admin console query side.
type ConsoleService struct {
	repo   *Repository
	portal PortalProvider
	pub    realtime.Publisher
}

// NewConsoleService wires the console service to its repository and the
// portal provider (composition root — server-architecture.md §3.5). pub may be
// nil to disable realtime push (tests, degraded mode).
func NewConsoleService(repo *Repository, portal PortalProvider, pub realtime.Publisher) *ConsoleService {
	return &ConsoleService{repo: repo, portal: portal, pub: pub}
}

// ListApplications returns every application as student → college → course rows.
func (s *ConsoleService) ListApplications(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	return s.repo.ListApplicationsForAdmin(ctx, tx)
}

// ListPayments returns every payment as txnId · college · method rows.
func (s *ConsoleService) ListPayments(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	return s.repo.ListPaymentsForAdmin(ctx, tx)
}

// CollegeDetail returns the college-detail modal payload via the portal provider.
func (s *ConsoleService) CollegeDetail(ctx context.Context, tx pgx.Tx, collegeID string) (*CollegeDetailView, error) {
	return s.portal.CollegeDetail(ctx, tx, collegeID)
}

// RaiseQuestionRequest is the raise-question payload (reference L1436–1445).
type RaiseQuestionRequest struct {
	ToUserEmail string `json:"to_user_email"`
	Message     string `json:"message"`
}

// RaiseQuestion inserts an admin question addressed to a student, notifies the
// student with the reference text, and records an audit entry.
func (s *ConsoleService) RaiseQuestion(ctx context.Context, tx pgx.Tx, adminEmail string, req RaiseQuestionRequest) error {
	if req.ToUserEmail == "" {
		return phttp.NewBadRequest("to_user_email is required")
	}
	if req.Message == "" {
		return phttp.NewBadRequest("message is required")
	}

	if err := s.repo.InsertQuestion(ctx, tx, adminEmail, req.ToUserEmail, "AARVETHU Admin question", req.Message); err != nil {
		return err
	}
	// Reference L1440 — exact template.
	notifText := fmt.Sprintf("AARVETHU Admin has a question for you: %s", req.Message)
	if err := s.repo.InsertNotification(ctx, tx, req.ToUserEmail, notifText); err != nil {
		return err
	}
	// Push a notif hint so the student's badge/list refresh in realtime.
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(req.ToUserEmail), `{"reason":"changed"}`)
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Raise question", "user:"+req.ToUserEmail)
}

// ListQuestions returns all admin/support questions, newest first.
func (s *ConsoleService) ListQuestions(ctx context.Context, tx pgx.Tx) ([]map[string]interface{}, error) {
	return s.repo.ListQuestions(ctx, tx)
}

// DataQualityCollege is one verified college with its missing profile
// sections (reference AdminArea overview panel L1460/L1465).
type DataQualityCollege struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Missing []string `json:"missing"`
}

// DataQuality returns every verified college that still has missing profile
// sections, with the reference section labels (via the portal provider — the
// single source of truth for the 12 completion checks).
func (s *ConsoleService) DataQuality(ctx context.Context, tx pgx.Tx) ([]DataQualityCollege, error) {
	summaries, err := s.repo.ListVerifiedCollegeSummaries(ctx, tx)
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(summaries))
	for _, cs := range summaries {
		ids = append(ids, cs.ID)
	}
	completions, err := s.portal.CollegeCompletionSummaries(ctx, tx, ids)
	if err != nil {
		return nil, err
	}
	out := []DataQualityCollege{}
	for _, cs := range summaries {
		completion := completions[cs.ID]
		if completion != nil && len(completion.Missing) > 0 {
			out = append(out, DataQualityCollege{ID: cs.ID, Name: cs.Name, Missing: completion.Missing})
		}
	}
	return out, nil
}

// CollegeCompletion returns the completion summary for one college (admin
// colleges tab "% complete", reference L1469).
func (s *ConsoleService) CollegeCompletion(ctx context.Context, tx pgx.Tx, collegeID string) (*CompletionSummary, error) {
	return s.portal.CollegeCompletion(ctx, tx, collegeID)
}

func (s *ConsoleService) CollegeCompletions(ctx context.Context, tx pgx.Tx, collegeIDs []string) (map[string]int, error) {
	return s.portal.CollegeCompletions(ctx, tx, collegeIDs)
}

// VerifiedCollegeSummary is a {id, name} pair of a verified college.
type VerifiedCollegeSummary struct {
	ID   string
	Name string
}
