 // lifecycle_service.go — student-side application lifecycle (M2):
 // withdraw, admission cancellation window, refund requests.
 //
 // Reference rules (aarvethu-app-v8.html):
 //
 //   Withdraw (L893–905):
 //     - visible when status ∉ {confirmed, rejected, withdrawn, offer_unavailable}
 //     - confirm: "Withdraw this application and request a refund of the
 //       application fee (60% per AARVETHU policy)? This cannot be undone."
 //     - status = withdrawn, timeline "Withdrawn by student"
 //     - refund request {application_fee, 60%, ROUND(appFee*0.6),
 //       "Voluntary cancellation by student"} — only if an application_fee
 //       payment exists.
 //
 //   Cancel-admission window (slaCancelWindow, L420–432) — ALL must hold:
 //     - app.status = confirmed
 //     - college.admission_cancellation_days IS NOT NULL
 //     - no existing admission_fee refund request
 //     - an admission_fee payment exists
 //     - (now - paid_at) / 24h <= cancellation_days   (measured from payment
 //       date, inclusive)
 //     Request: {admission_fee, pct NULL, amount = paid admission fee,
 //     "Admission cancellation within window — subject to college refund
 //     policy review"}. Status STAYS confirmed (L906–916 — no transition).
 //
 //   Refund decision (admin, RefundRequestsPanel L1385–1395):
 //     - status ∈ {approved, rejected}, decided_date set
 //     - notify: `Your refund/cancellation request (${type}) has been ${status}.`
 //     - only while currently requested; no other conditions (parity).
 package admissions
 
import (
	"context"
	"fmt"
	"math"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/trustscore"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/notify"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// LifecycleService implements student-side lifecycle actions.
type LifecycleService struct {
	repo  *Repository
	pub   realtime.Publisher
	trust *trustscore.Service
}

// NewLifecycleService creates the lifecycle service. pub may be nil to disable
// realtime push (tests, degraded mode).
func NewLifecycleService(repo *Repository, pub realtime.Publisher) *LifecycleService {
	return &LifecycleService{repo: repo, pub: pub}
}

// SetTrustScore wires the AARVETHU Score engine (admission-cancellation penalty
// + suspension ladder).
func (s *LifecycleService) SetTrustScore(t *trustscore.Service) { s.trust = t }
 
 // Withdraw retracts the student's application with the reference 50% refund
 // request (L893–905).
 func (s *LifecycleService) Withdraw(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) (*Application, error) {
 	app, err := s.repo.LockApplicationForStudent(ctx, tx, applicationID, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	if app == nil {
 		return nil, phttp.NewNotFound("application not found")
 	}
 
 	// Reference visibility rule (L893): hidden for terminal statuses.
 	switch app.Status {
 	case "confirmed", "rejected", "withdrawn", "offer_unavailable":
 		return nil, phttp.NewBadRequest("cannot withdraw an application in status " + app.Status)
 	}
 
 	if err := s.repo.UpdateApplicationStatus(ctx, tx, applicationID, "withdrawn"); err != nil {
 		return nil, err
 	}
 	if err := s.repo.InsertTimeline(ctx, tx, applicationID, "withdrawn",
 		"Withdrawn by student", studentEmail, "student"); err != nil {
 		return nil, err
 	}
 
 	// 60% refund request iff an application_fee payment exists (L900–904).
 	appFeePay, err := s.repo.FindPayment(ctx, tx, applicationID, "application_fee")
 	if err != nil {
 		return nil, err
 	}
 	if appFeePay != nil {
 		hasRefund, err := s.repo.HasRefundOfType(ctx, tx, applicationID, "application_fee")
 		if err != nil {
 			return nil, err
 		}
 		if !hasRefund {
 			pct := 60
 			if _, err := s.repo.InsertRefundRequest(ctx, tx, applicationID, "application_fee",
 				"Voluntary cancellation by student", &pct, math.Round(appFeePay.Amount*0.6)); err != nil {
 				return nil, err
 			}
 		}
 	}
 
 	app.Status = "withdrawn"
 	return app, nil
 }
 
 // CancelAdmissionEligibility reports whether the admission cancellation window
 // is open (reference slaCancelWindow L420–432).
 type CancelAdmissionEligibility struct {
 	Eligible        bool   `json:"eligible"`
 	Reason          string `json:"reason,omitempty"`
 	CancellationDays *int  `json:"cancellation_days,omitempty"`
 }
 
 // CheckCancelAdmission evaluates the window WITHOUT creating anything.
 func (s *LifecycleService) CheckCancelAdmission(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) (*CancelAdmissionEligibility, error) {
 	app, err := s.repo.LockApplicationForStudent(ctx, tx, applicationID, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	if app == nil {
 		return nil, phttp.NewNotFound("application not found")
 	}
 	return s.evaluateCancelWindow(ctx, tx, app)
 }
 
 func (s *LifecycleService) evaluateCancelWindow(ctx context.Context, tx pgx.Tx, app *Application) (*CancelAdmissionEligibility, error) {
 	if app.Status != "confirmed" {
 		return &CancelAdmissionEligibility{Eligible: false, Reason: "application is not confirmed"}, nil
 	}
 	days, err := s.repo.GetCancellationDays(ctx, tx, app.CollegeID)
 	if err != nil {
 		return nil, err
 	}
 	if days == nil || *days == 0 {
 		return &CancelAdmissionEligibility{Eligible: false,
 			Reason: "Not specified by this college — check Refund Policy for default terms."}, nil
 	}
 	hasRefund, err := s.repo.HasRefundOfType(ctx, tx, app.ID, "admission_fee")
 	if err != nil {
 		return nil, err
 	}
 	if hasRefund {
 		return &CancelAdmissionEligibility{Eligible: false,
 			Reason: "a cancellation request already exists"}, nil
 	}
 	admPay, err := s.repo.FindPayment(ctx, tx, app.ID, "admission_fee")
 	if err != nil {
 		return nil, err
 	}
 	if admPay == nil {
 		return &CancelAdmissionEligibility{Eligible: false, Reason: "no admission fee payment found"}, nil
 	}
 	paidAt, err := parsePGTimestamp(admPay.CreatedAt)
 	if err != nil {
 		return nil, err
 	}
 	daysElapsed := sinceHours(paidAt) / 24
 	if daysElapsed > float64(*days) {
 		return &CancelAdmissionEligibility{Eligible: false,
 			Reason: fmt.Sprintf("cancellation window closed (%d days)", *days)}, nil
 	}
 	return &CancelAdmissionEligibility{Eligible: true, CancellationDays: days}, nil
 }
 
 // RequestCancelAdmission creates the admission_fee refund request within the
 // window (L906–916). Status STAYS confirmed — no transition (parity).
 func (s *LifecycleService) RequestCancelAdmission(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) (*RefundRequest, error) {
 	app, err := s.repo.LockApplicationForStudent(ctx, tx, applicationID, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	if app == nil {
 		return nil, phttp.NewNotFound("application not found")
 	}
 
 	elig, err := s.evaluateCancelWindow(ctx, tx, app)
 	if err != nil {
 		return nil, err
 	}
 	if !elig.Eligible {
 		return nil, phttp.NewBadRequest(elig.Reason)
 	}
 
 	admPay, err := s.repo.FindPayment(ctx, tx, app.ID, "admission_fee")
 	if err != nil {
 		return nil, err
 	}
 	if admPay == nil {
 		return nil, phttp.NewBadRequest("no admission fee payment found")
 	}
 
 	// Reference shape (L913): pct NULL — percentage decided by college policy.
 	rr, err := s.repo.InsertRefundRequest(ctx, tx, app.ID, "admission_fee",
 		"Admission cancellation within window — subject to college refund policy review",
 		nil, admPay.Amount)
 	if err != nil {
 		return nil, err
 	}
 	return rr, nil
 }
 
 // ListRefunds returns the refund requests for the student's applications
 // (student view — RLS scopes reads).
 func (s *LifecycleService) ListRefunds(ctx context.Context, tx pgx.Tx, studentEmail string) ([]RefundRequest, error) {
 	return s.repo.ListRefundsForStudent(ctx, tx, studentEmail)
 }
 
 // DecideRefund is the admin decision path (reference L1385–1395): only when
 // currently requested; sets decided fields and notifies the student.
 func (s *LifecycleService) DecideRefund(ctx context.Context, tx pgx.Tx, refundID, decision, adminEmail, studentEmail string) (*RefundRequest, error) {
 	if decision != "approved" && decision != "rejected" {
 		return nil, phttp.NewBadRequest("decision must be approved or rejected")
 	}
 	rr, err := s.repo.GetRefundByID(ctx, tx, refundID)
 	if err != nil {
 		return nil, err
 	}
 	if rr == nil {
 		return nil, phttp.NewNotFound("refund request not found")
 	}
 	if rr.Status != "requested" {
 		return nil, phttp.NewBadRequest("refund request already decided")
 	}
	if err := s.repo.SetRefundDecision(ctx, tx, refundID, decision, adminEmail); err != nil {
		return nil, err
	}

	// An approved admission-fee cancellation ends the admission; record the
	// trust-score event (best-effort) so the college's cycle ladder can run.
	if s.trust != nil && rr.Type == "admission_fee" && decision == "approved" {
		if app, err := s.repo.GetApplicationByID(ctx, tx, rr.ApplicationID); err == nil && app != nil {
			_, _ = s.trust.RecordAdmissionCancelled(ctx, tx, app.CollegeID, app.ID,
				"Admission cancelled and refunded")
		}
	}

	// Notification (reference L1391, exact template).
 	typeLabel := "application fee refund"
 	if rr.Type == "admission_fee" {
 		typeLabel = "admission cancellation"
 	}
	notifText := fmt.Sprintf("Your refund/cancellation request (%s) has been %s.", typeLabel, decision)
	if err := s.repo.InsertNotification(ctx, tx, rr.StudentEmail, notify.EventAdmissionsRefundDecided, notifText); err != nil {
		return nil, err
	}
	// Push a notif hint so the student's badge/list refresh in realtime.
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(rr.StudentEmail), `{"reason":"changed"}`)
	}
	_ = studentEmail // notification goes to the applicant, not the admin
 
 	rr.Status = decision
 	return rr, nil
 }
