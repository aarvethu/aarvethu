package trustscore

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/notify"
)

// RecordParams is one event to append.
type RecordParams struct {
	CollegeID   string
	Type        string
	Weight      int // signed: negative penalty, positive earn-back
	Description string
	RelatedType string
	RelatedID   string
	ExpiresAt   time.Time
}

// Service records score events and computes the final score.
type Service struct {
	repo  *Repository
	store *Store
}

// NewService creates the score service.
func NewService(repo *Repository, store *Store) *Service {
	return &Service{repo: repo, store: store}
}

// Rules returns the current scoring rules.
func (s *Service) Rules() Rules { return s.store.Get() }

// Store exposes the underlying rule store (admin refresh).
func (s *Service) Store() *Store { return s.store }

// ActiveEvents returns the college's unexpired ledger rows.
func (s *Service) ActiveEvents(ctx context.Context, tx pgx.Tx, collegeID string) ([]Event, error) {
	return s.repo.ActiveEvents(ctx, tx, collegeID)
}

// FinalScore applies the balance model: clamp(base + sum(active weights)).
func FinalScore(base int, events []Event) int {
	sum := base
	for _, e := range events {
		sum += e.Weight
	}
	return Clamp(sum)
}

// Health builds the portal score breakdown from the base reward score.
func BuildHealth(base int, events []Event) Health {
	h := Health{Base: base, Score: Clamp(base)}
	for _, e := range events {
		h.Score += e.Weight
		if e.Weight < 0 {
			h.Penalties = append(h.Penalties, e)
		} else {
			h.Bonuses = append(h.Bonuses, e)
		}
	}
	h.Score = Clamp(h.Score)
	h.Zone = Zone(h.Score)
	return h
}

// SeatUpdateHealth reports whether a college's seat data is overdue for a
// refresh. Due is set once the warn window elapses; Deducted once the (longer)
// deduction window elapses and the stale-seat penalty has been applied.
type SeatUpdateHealth struct {
	Due          bool `json:"due"`
	Deducted     bool `json:"deducted"`
	Courses      int  `json:"courses"`
	HoursOverdue int  `json:"hours_overdue"`
	WarnHours    int  `json:"warn_hours"`
	DeductHours  int  `json:"deduct_hours"`
}

// SeatUpdateHealth computes the seat-refresh nudge for the portal banner.
func (s *Service) SeatUpdateHealth(ctx context.Context, tx pgx.Tx, collegeID string) (SeatUpdateHealth, error) {
	rule := s.store.Get().Penalty(EventSeatUpdateStale)
	h := SeatUpdateHealth{WarnHours: rule.WarnHours, DeductHours: rule.DeductHours}
	if rule.Points <= 0 || rule.WarnHours <= 0 {
		return h, nil
	}
	hours, err := s.repo.StaleSeatHours(ctx, tx, collegeID)
	if err != nil {
		return h, err
	}
	if hours < rule.WarnHours {
		return h, nil
	}
	h.Due = true
	h.HoursOverdue = hours
	if rule.DeductHours > 0 && hours >= rule.DeductHours {
		h.Deducted = true
	}
	if n, err := s.repo.CountActiveCourses(ctx, tx, collegeID); err == nil {
		h.Courses = n
	}
	return h, nil
}

// Recompute computes the final score from the reward base, persists it to
// catalog.colleges.score, and returns the health breakdown.
func (s *Service) Recompute(ctx context.Context, tx pgx.Tx, collegeID string, base int) (Health, error) {
	events, err := s.repo.ActiveEvents(ctx, tx, collegeID)
	if err != nil {
		return Health{}, err
	}
	h := BuildHealth(base, events)
	if err := s.repo.PersistScore(ctx, tx, collegeID, h.Score); err != nil {
		return Health{}, err
	}
	return h, nil
}

// RecordPenalty appends a penalty event, honoring the per-related-row dedup and
// the weekly cap. Returns true when a row was written.
func (s *Service) RecordPenalty(ctx context.Context, tx pgx.Tx, collegeID, eventType, relatedType, relatedID, description string) (bool, error) {
	rule, ok := s.store.Get().Penalties[eventType]
	if !ok || rule.Points <= 0 {
		return false, nil
	}
	if relatedID != "" {
		exists, err := s.repo.HasEventForRelated(ctx, tx, collegeID, eventType, relatedID)
		if err != nil {
			return false, err
		}
		if exists {
			return false, nil
		}
	}
	if rule.WeeklyCap > 0 {
		n, err := s.repo.CountSince(ctx, tx, collegeID, eventType, time.Now().Add(-7*24*time.Hour))
		if err != nil {
			return false, err
		}
		if n >= rule.WeeklyCap {
			return false, nil
		}
	}
	expiryDays := rule.ExpiryDays
	if expiryDays <= 0 {
		expiryDays = 90
	}
	_, err := s.repo.RecordEvent(ctx, tx, RecordParams{
		CollegeID:   collegeID,
		Type:        eventType,
		Weight:      -rule.Points,
		Description: description,
		RelatedType: relatedType,
		RelatedID:   relatedID,
		ExpiresAt:   time.Now().AddDate(0, 0, expiryDays),
	})
	if err != nil {
		return false, err
	}
	return true, nil
}

// RecordSeatStale appends a rolling stale-seat penalty (deduped while active).
func (s *Service) RecordSeatStale(ctx context.Context, tx pgx.Tx, collegeID, courseID, description string) (bool, error) {
	rule, ok := s.store.Get().Penalties[EventSeatUpdateStale]
	if !ok || rule.Points <= 0 {
		return false, nil
	}
	active, err := s.repo.HasActiveEventType(ctx, tx, collegeID, EventSeatUpdateStale, courseID)
	if err != nil {
		return false, err
	}
	if active {
		return false, nil
	}
	expiryDays := rule.RepeatDays
	if expiryDays <= 0 {
		expiryDays = 7
	}
	_, err = s.repo.RecordEvent(ctx, tx, RecordParams{
		CollegeID:   collegeID,
		Type:        EventSeatUpdateStale,
		Weight:      -rule.Points,
		Description: description,
		RelatedType: "course",
		RelatedID:   courseID,
		ExpiresAt:   time.Now().AddDate(0, 0, expiryDays),
	})
	if err != nil {
		return false, err
	}
	return true, nil
}

// RecordBonus appends an earn-back event, honoring the monthly cap and the
// per-related-row dedup. Returns true when a row was written.
func (s *Service) RecordBonus(ctx context.Context, tx pgx.Tx, collegeID, eventType, relatedType, relatedID, description string, rule EarnRule) (bool, error) {
	if rule.Points <= 0 {
		return false, nil
	}
	if relatedID != "" {
		exists, err := s.repo.HasEventForRelated(ctx, tx, collegeID, eventType, relatedID)
		if err != nil {
			return false, err
		}
		if exists {
			return false, nil
		}
	}
	if rule.Cap > 0 {
		// Cap is a monthly points budget (e.g. +1 × 5, cap +5), not an event
		// count, so the reward can never exceed the configured ceiling.
		sum, err := s.repo.SumWeightsSince(ctx, tx, collegeID, eventType, time.Now().AddDate(0, -1, 0))
		if err != nil {
			return false, err
		}
		if sum+rule.Points > rule.Cap {
			return false, nil
		}
	}
	expiryDays := rule.ExpiryDays
	if expiryDays <= 0 {
		expiryDays = 90
	}
	_, err := s.repo.RecordEvent(ctx, tx, RecordParams{
		CollegeID:   collegeID,
		Type:        eventType,
		Weight:      rule.Points,
		Description: description,
		RelatedType: relatedType,
		RelatedID:   relatedID,
		ExpiresAt:   time.Now().AddDate(0, 0, expiryDays),
	})
	if err != nil {
		return false, err
	}
	return true, nil
}

// ScanStaleSeats records seat_update_stale events for every stale course and
// returns how many events were written.
func (s *Service) ScanStaleSeats(ctx context.Context, tx pgx.Tx) (int, error) {
	rule := s.store.Get().Penalty(EventSeatUpdateStale)
	if rule.Points <= 0 || rule.DeductHours <= 0 {
		return 0, nil
	}
	courses, err := s.repo.StaleSeatCourses(ctx, tx, rule.DeductHours)
	if err != nil {
		return 0, err
	}
	written := 0
	for _, sc := range courses {
		ok, err := s.RecordSeatStale(ctx, tx, sc.CollegeID, sc.CourseID,
			"Seat data not refreshed within "+strconv.Itoa(rule.DeductHours)+" hours")
		if err != nil {
			return written, err
		}
		if ok {
			written++
		}
	}
	return written, nil
}

// ScanSeatStreaks awards the monthly seat-update-streak earn-back to every
// college whose seat data is currently fresh. One event per college per calendar
// month (related_id = "YYYY-MM"), so leaving stale data simply forgoes the
// reward rather than accumulating it retroactively.
func (s *Service) ScanSeatStreaks(ctx context.Context, tx pgx.Tx) (int, error) {
	rule := s.store.Get().Bonuses.SeatUpdateStreak
	if rule.Points <= 0 {
		return 0, nil
	}
	warn := s.store.Get().Penalties[EventSeatUpdateStale].WarnHours
	if warn <= 0 {
		warn = 48
	}
	ids, err := s.repo.ListCollegeIDs(ctx, tx)
	if err != nil {
		return 0, err
	}
	monthKey := time.Now().UTC().Format("2006-01")
	written := 0
	for _, id := range ids {
		hours, err := s.repo.StaleSeatHours(ctx, tx, id)
		if err != nil || hours < 0 || hours >= warn {
			continue
		}
		ok, err := s.RecordBonus(ctx, tx, id, EventSeatUpdateStreak, "college", monthKey,
			"Seat data kept current this month", rule)
		if err != nil {
			return written, err
		}
		if ok {
			written++
		}
	}
	return written, nil
}

// ScanSLABreaches records sla_breach events for overdue submitted applications
// and returns how many were written.
func (s *Service) ScanSLABreaches(ctx context.Context, tx pgx.Tx) (int, error) {
	rule := s.store.Get().Penalty(EventSLABreach)
	if rule.Points <= 0 || rule.SLAHours <= 0 {
		return 0, nil
	}
	apps, err := s.repo.SLABreachApplications(ctx, tx, rule.SLAHours)
	if err != nil {
		return 0, err
	}
	written := 0
	for _, a := range apps {
		ok, err := s.RecordPenalty(ctx, tx, a.CollegeID, EventSLABreach, "application", a.AppID,
			"Application exceeded the review SLA")
		if err != nil {
			return written, err
		}
		if ok {
			written++
		}
	}
	return written, nil
}

// ClosePayoutCycles creates pending payouts for closed cycles.
func (s *Service) ClosePayoutCycles(ctx context.Context, tx pgx.Tx) (int, error) {
	days := s.store.Get().Payout.Days
	if days <= 0 {
		days = 7
	}
	return s.repo.ClosePayoutCycles(ctx, tx, days)
}

// CollegeIDs lists colleges for a score recompute pass.
func (s *Service) CollegeIDs(ctx context.Context, tx pgx.Tx) ([]string, error) {
	return s.repo.ListCollegeIDs(ctx, tx)
}

// LadderResult reports the cancellation escalation state.
type LadderResult struct {
	Count            int  `json:"count"`
	WarnThreshold    int  `json:"warn_threshold"`
	SuspendThreshold int  `json:"suspend_threshold"`
	Warned           bool `json:"warned"`
	Suspended        bool `json:"suspended"`
}

// RecordAdmissionCancelled records an admission-cancellation penalty and runs
// the escalation ladder (warn → auto-suspend). Returns true when the event was
// written.
func (s *Service) RecordAdmissionCancelled(ctx context.Context, tx pgx.Tx, collegeID, relatedID, description string) (bool, error) {
	recorded, err := s.RecordPenalty(ctx, tx, collegeID, EventAdmissionCancelled, "application", relatedID, description)
	if err != nil || !recorded {
		return recorded, err
	}
	_, err = s.EvaluateCancellationLadder(ctx, tx, collegeID)
	return true, err
}

// EvaluateCancellationLadder applies the escalation rules for the current cycle:
// a warning at the warn threshold and auto-suspension beyond the suspend
// threshold (system.audit_log entry + admin alerts).
func (s *Service) EvaluateCancellationLadder(ctx context.Context, tx pgx.Tx, collegeID string) (LadderResult, error) {
	rule := s.store.Get().Penalty(EventAdmissionCancelled)
	res := LadderResult{WarnThreshold: rule.WarnThreshold, SuspendThreshold: rule.SuspendThreshold}
	start := s.CancellationCycleStart()
	count, err := s.repo.CountSince(ctx, tx, collegeID, EventAdmissionCancelled, start)
	if err != nil {
		return res, err
	}
	res.Count = count

	if rule.WarnThreshold > 0 && count == rule.WarnThreshold {
		if email, err := s.repo.CollegeUserEmail(ctx, tx, collegeID); err == nil && email != "" {
			_ = s.repo.InsertNotification(ctx, tx, email, notify.EventTrustscoreCollegeWarning,
				"1 more cancellation this cycle triggers suspension review.")
		}
		res.Warned = true
	}

	if rule.SuspendThreshold > 0 && count > rule.SuspendThreshold {
		reason := "Automatically suspended: " + itoa(count) +
			" admission cancellations in the current cycle (threshold " + itoa(rule.SuspendThreshold) + ")."
		if err := s.repo.SuspendCollege(ctx, tx, collegeID, reason); err != nil {
			return res, err
		}
		_ = s.repo.InsertAudit(ctx, tx, "system@trustscore", "admin",
			"Auto-suspend: college", "college:"+collegeID)
		if admins, err := s.repo.AdminEmails(ctx, tx); err == nil {
			for _, a := range admins {
				_ = s.repo.InsertNotification(ctx, tx, a, notify.EventTrustscoreCollegeAutoSuspended,
					"College auto-suspended by the trust score engine: "+reason)
			}
		}
		res.Suspended = true
	}
	return res, nil
}

func itoa(n int) string { return strconv.Itoa(n) }

// CancellationCycleStart returns the start of the current yearly cycle
// (most recent configured month/day on or before today).
func (s *Service) CancellationCycleStart() time.Time {
	c := s.store.Get().Cycle
	now := time.Now().UTC()
	month, day := c.Month, c.Day
	if month < 1 || month > 12 {
		month = 1
	}
	if day < 1 || day > 28 {
		day = 1
	}
	start := time.Date(now.Year(), time.Month(month), day, 0, 0, 0, 0, time.UTC)
	if start.After(now) {
		start = time.Date(now.Year()-1, time.Month(month), day, 0, 0, 0, 0, time.UTC)
	}
	return start
}
