// status_service.go — the application status machine (M2).
//
// Reference transitions (aarvethu-app-v8.html L1259–1260, changeStatus L1232–1241):
//
//	submitted            → under_review          "Start review"        "Moved to review"
//	under_review         → shortlisted             "Shortlist"             "Shortlisted"
//	under_review         → correction_required    "Request correction"    "Document correction requested"
//	correction_required  → under_review            "Mark corrected"        "Corrections received — back in review"
//	shortlisted          → offer                  "Issue offer"          "Offer issued"
//	any ≠ confirmed|rejected → rejected           "Reject application"  "Application rejected"
//
// Every transition: update status, append a timeline entry with the reference
// note, and notify the student:
//
//	`${college.name}: your application is now "${STATUS_LABEL[newStatus]}".`
//
// Illegal transitions are rejected server-side (never trust the client).
//
// SLA (L412–419): 24h from created_at, applies ONLY while status = submitted.
// Display: overdue → "⚠ SLA overdue (Xh)" (red #c0553f); else "(24−X)h left to
// review" (copper). College portal display only — no automated escalation.
package admissions

import (
	"time"

	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/trustscore"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/notify"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// SLAHours is the reference review SLA (const SLA_HOURS = 24, L412).
const SLAHours = 24

// statusTransitions is the reference state machine: current status → allowed
// next statuses (L1259–1260).
var statusTransitions = map[string]map[string]bool{
	"submitted": {
		"under_review": true, "rejected": true,
	},
	"under_review": {
		"shortlisted": true, "correction_required": true, "rejected": true,
	},
	"correction_required": {
		"under_review": true, "rejected": true,
	},
	"shortlisted": {
		"offer": true, "rejected": true,
	},
	"offer": {
		"rejected": true, // reference: reject allowed while not confirmed/rejected
	},
}

// transitionNotes carries the reference timeline note per target status
// (L1259–1260). Reject is allowed from any non-terminal status; its note is
// fixed: "Application rejected".
var transitionNotes = map[string]string{
	"shortlisted":         "Shortlisted",
	"correction_required": "Correction requested",
	"under_review":        "Moved to review",
	"offer":               "Offer issued",
	"rejected":            "Application rejected",
}

// StatusService implements college-side status transitions.
type StatusService struct {
	repo  *Repository
	pub   realtime.Publisher
	trust *trustscore.Service
}

// NewStatusService creates the status service. pub may be nil to disable
// realtime push (tests, degraded mode).
func NewStatusService(repo *Repository, pub realtime.Publisher) *StatusService {
	return &StatusService{repo: repo, pub: pub}
}

// SetTrustScore wires the AARVETHU Score engine (SLA breach / rejection
// penalties and the fast-response earn-back).
func (s *StatusService) SetTrustScore(t *trustscore.Service) { s.trust = t }

// ChangeStatus moves an application to newStatus on behalf of a college user.
// Reference changeStatus (L1232–1241): update, timeline entry with note,
// student notification. The college must own the application (RLS enforces;
// explicit check gives a clean 404).
func (s *StatusService) ChangeStatus(ctx context.Context, tx pgx.Tx, collegeID, collegeName, applicationID, newStatus, actorEmail, requestedNote string) (*Application, error) {
	// Validate the target status is known.
	if _, ok := transitionNotes[newStatus]; !ok {
		return nil, phttp.NewBadRequest("unknown status: " + newStatus)
	}

	// Lock the application row (FOR UPDATE) for the transition.
	app, err := s.repo.LockApplicationForCollege(ctx, tx, applicationID, collegeID)
	if err != nil {
		return nil, err
	}
	if app == nil {
		return nil, phttp.NewNotFound("application not found")
	}

	// Enforce the transition table. The reference allows reject from any
	// status except confirmed/rejected (L1260: !["confirmed","rejected"]).
	if newStatus == "rejected" {
		if app.Status == "confirmed" || app.Status == "rejected" {
			return nil, phttp.NewBadRequest("cannot reject an application in status " + app.Status)
		}
	} else if !statusTransitions[app.Status][newStatus] {
		return nil, phttp.NewBadRequest(fmt.Sprintf(
			"illegal transition %s → %s", app.Status, newStatus))
	}

	note := transitionNotes[newStatus]
	requestedNote = strings.TrimSpace(requestedNote)
	if newStatus == "correction_required" {
		if requestedNote == "" {
			return nil, phttp.NewBadRequest("a correction reason is required")
		}
		note = "Correction required: " + requestedNote
	} else if requestedNote != "" {
		note = requestedNote
	}

	if err := s.repo.UpdateApplicationStatus(ctx, tx, applicationID, newStatus); err != nil {
		return nil, err
	}
	if err := s.repo.InsertTimeline(ctx, tx, applicationID, newStatus, note, actorEmail, "college"); err != nil {
		return nil, err
	}

	// AARVETHU Score events (best-effort side effects; never block the
	// transition). SLA is judged on the status the application was leaving.
	if s.trust != nil {
		if app.Status == "submitted" {
			if sla := SLAStatus(app.Status, app.CreatedAt); sla != nil {
				if sla.Overdue {
					_, _ = s.trust.RecordPenalty(ctx, tx, collegeID, trustscore.EventSLABreach,
						"application", applicationID, "Application exceeded the 24h review SLA")
				} else {
					_, _ = s.trust.RecordBonus(ctx, tx, collegeID, trustscore.EventSLAFastResponse,
						"application", applicationID, "Application reviewed within SLA",
						s.trust.Rules().Bonuses.SLAFastResponse)
				}
			}
		}
		if newStatus == "rejected" {
			if paid, err := s.repo.HasPaidPayment(ctx, tx, applicationID, "application_fee"); err == nil && paid {
				_, _ = s.trust.RecordPenalty(ctx, tx, collegeID, trustscore.EventPaidApplicationRejected,
					"application", applicationID, "Rejected an application the student had paid for")
			}
		}
	}

	// Student notification (reference template, L1237).
	notifText := fmt.Sprintf("%s: your application is now \"%s\".", collegeName, StatusLabel(newStatus))
	if newStatus == "correction_required" {
		notifText = fmt.Sprintf("%s needs changes to your application.", collegeName)
	}
	if err := s.repo.InsertNotification(ctx, tx, app.StudentEmail, notify.EventAdmissionsStatusChanged, notifText); err != nil {
		return nil, err
	}
	// Push a notif hint so the student's badge/list refresh in realtime.
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(app.StudentEmail), `{"reason":"changed"}`)
	}

	app.Status = newStatus
	return app, nil
}

// SLAStatus computes the review SLA for an application (reference slaStatus,
// L412–419). Returns nil when SLA does not apply (only while submitted).
type SLAInfo struct {
	Overdue        bool `json:"overdue"`
	HoursElapsed   int  `json:"hours_elapsed"`
	HoursRemaining int  `json:"hours_remaining"`
}

// SLAStatus applies the reference rule: only status=submitted, 24h from
// created_at (wall clock), overdue = elapsed > 24.
func SLAStatus(status, createdAt string) *SLAInfo {
	if status != "submitted" {
		return nil
	}
	created, err := parsePGTimestamp(createdAt)
	if err != nil {
		return nil
	}
	hours := int(sinceHours(created))
	return &SLAInfo{
		Overdue:        hours > SLAHours,
		HoursElapsed:   hours,
		HoursRemaining: SLAHours - hours,
	}
}

// StatusLabel mirrors the reference STATUS_LABEL (L104–114).
func StatusLabel(status string) string {
	switch status {
	case "submitted":
		return "Submitted"
	case "under_review":
		return "Under Review"
	case "correction_required":
		return "Correction Required"
	case "shortlisted":
		return "Shortlisted"
	case "offer":
		return "Offer Issued"
	case "fee_pending":
		return "Fee Pending"
	case "confirmed":
		return "Admission Confirmed"
	case "rejected":
		return "Rejected"
	case "withdrawn":
		return "Withdrawn"
	case "offer_unavailable":
		return "Admission Not Available — Another Admission Secured"
	}
	return status
}

// parsePGTimestamp parses the text timestamps returned by ::text casts
// (e.g. "2026-07-08 00:00:00+00").
func parsePGTimestamp(s string) (time.Time, error) {
	formats := []string{
		"2006-01-02 15:04:05.999999999-07",
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05-07",
		"2006-01-02 15:04:05-07:00",
		time.RFC3339Nano,
		time.RFC3339,
	}
	for _, f := range formats {
		if t, err := time.Parse(f, s); err == nil {
			return t, nil
		}
	}
	return time.Time{}, fmt.Errorf("cannot parse timestamp %q", s)
}

// sinceHours returns whole hours elapsed since t (floor, min 0 — reference
// Math.max(0, Math.round(hoursElapsed))).
func sinceHours(t time.Time) float64 {
	h := time.Since(t).Hours()
	if h < 0 {
		return 0
	}
	return h
}
