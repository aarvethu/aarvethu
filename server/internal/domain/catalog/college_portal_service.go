// college_portal_service.go — college self-service portal API (M3).
//
// Reference rules (aarvethu-app-v8.html):
//
//	collegeCompletion (L436–453) — 12 reference checks, extended to 13:
//	  basic details (name+institutionType+ownership+establishedYear),
//	  legal (any of aishe/ugc/naac/aicte), representative.name,
//	  location (state+city+address), infra (library|wifi|hostelBoys),
//	  courses.length > 0, admission.eligibility, placement.avgPackage,
//	  startup.available && != not_provided, career any true, hostel, food,
//	  logo+cover media (user-directed completion parity, 2026-09-20).
//	missingSections (L455–471) labels (verbatim):
//	  "Basic details","Legal & recognition","Official representative",
//	  "Location","Infrastructure","Courses","Admission process",
//	  "Placement data","Startup & innovation","Career support","Hostel",
//	  "Food & mess".
//
//	computeARV (L478–487):
//	  ratingPts     = ROUND((rating / 5) * 40)   — max 40
//	  completePts   = ROUND((completion / 100) * 30) — max 30
//	  engagementPts = MIN(10, ROUND(reviewsCount / 20)) — max 10
//	  verifiedPts   = verified ? 20 : 0
//	  score = MIN(100, sum); levels Basic 0 / Standard 50 / Premium 70 /
//	  Elite 85. Sponsored NEVER affects the score (trust rule §12.2).
//
//	Submit for verification (L1249–1252):
//	  correction_required → under_verification; else → submitted.
//
//	Course rules (L1278–1335): add requires only name; new course gets
//	  seatStatus 'information_only', admissionOpen true, seatsRemaining =
//	  seatsTotal; archive (not delete) when applications are linked;
//	  restore flips archived back; fees.total = sum of components.
//
//	Analytics (L1264): conversion = ROUND(100 * confirmed/total)%; profile
//	views (30d) and shortlists are REAL counters (migration 021 + timeline),
//	replacing the reference's hardcoded demo values (implementation decision).
package catalog

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/configschema"
	"github.com/aarvethu/server/internal/domain/credits"
	"github.com/aarvethu/server/internal/domain/trustscore"
	"github.com/aarvethu/server/internal/integration/payment"
	"github.com/aarvethu/server/internal/platform/collegeemail"
	"github.com/aarvethu/server/internal/platform/emailverify"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// MissingSectionLabels are the reference MISSING_LABELS (L454), plus the
// user-directed Hero & gallery parity check (2026-09-20). The labels are the
// legacy fallback order; the live list is derived from system.profile_sections
// (see ComputeCompletionWithSchema) so a Super-Admin title/flag edit shows up.
var MissingSectionLabels = []string{
	"Basic details", "Legal & recognition", "Official representative",
	"Location", "Infrastructure", "Courses", "Admission process",
	"Placement data", "Startup & innovation", "Career support", "Hostel",
	"Food & mess", "Hero & gallery",
}

// completionSectionKeys is parallel to MissingSectionLabels: the section key
// each legacy label maps to. It keeps the fallback path and the schema-driven
// path on the same check map.
var completionSectionKeys = []string{
	"basic", "legal", "representative", "location", "infrastructure",
	"courses", "admission", "placement", "startup", "career", "hostel",
	"food", "hero",
}

// ARVLevel is one reference ARV_LEVELS entry (L472–477).
type ARVLevel struct {
	Name     string   `json:"name"`
	Min      int      `json:"min"`
	Benefits []string `json:"benefits"`
}

// arvLevels mirrors the reference ARV_LEVELS, verbatim.
var arvLevels = []ARVLevel{
	{Name: "Basic", Min: 0, Benefits: []string{"Standard platform listing"}},
	{Name: "Standard", Min: 50, Benefits: []string{"Standard listing", "Enhanced search visibility"}},
	{Name: "Premium", Min: 70, Benefits: []string{"Enhanced listing", "Priority placement in search results", "Extended profile promotion"}},
	{Name: "Elite", Min: 85, Benefits: []string{"Top visibility", "Priority support", "Full promotional features"}},
}

// CollegeCompletion is the completion percentage plus missing sections.
type CollegeCompletion struct {
	Percent         int      `json:"percent"`
	MissingSections []string `json:"missing_sections"`
}

// ARVResult mirrors the reference computeARV return.
type ARVResult struct {
	Score        int            `json:"score"`
	Breakdown    map[string]int `json:"breakdown"`
	BreakdownMax map[string]int `json:"breakdown_max,omitempty"`
	Level        ARVLevel       `json:"level"`
	NextLevel    *ARVLevel      `json:"next_level,omitempty"`
}

// PortalAnalytics mirrors the college analytics tab (L1264). All figures are
// REAL counters: profile_views_30d from catalog.college_profile_views,
// shortlists from the applications timeline, conversion = ROUND(100 *
// confirmed/total).
type PortalAnalytics struct {
	ProfileViews30d int `json:"profile_views_30d"`
	Shortlists      int `json:"shortlists"`
	ConversionRate  int `json:"conversion_rate"`
	TotalApps       int `json:"total_applications"`
	ConfirmedApps   int `json:"confirmed_applications"`
}

// AddCourseRequest is the add-course payload.
//
// Since migration 086 a college does NOT type a course. It picks one row of the
// platform-owned taxonomy (CourseDefinitionID) and supplies only the operational
// facts it genuinely owns — how many seats it offers, what it charges, its
// eligibility text and entrance exam. Everything that used to be free identity
// text (name, degree, department, duration) is DERIVED from the definition:
//
//	B.Tech + CSE → "B.Tech CSE", level "ug", duration "4 years"
//
// The legacy fields are still accepted so an older web bundle mid-deploy does
// not 400, but they are IGNORED — identity comes from the definition either way,
// which is what makes "colleges invent courses" impossible rather than merely
// discouraged. Once every deployed bundle has cut over, they can be dropped.
type AddCourseRequest struct {
	// CourseDefinitionID is the chosen catalog.course_definitions row. Required
	// going forward; the only way to add a course.
	CourseDefinitionID string  `json:"course_definition_id"`
	CourseCode         string  `json:"course_code"` // optional; auto-generated when empty
	SeatsTotal         int     `json:"seats_total"`
	Tuition            float64 `json:"tuition"`
	Eligibility        string  `json:"eligibility"`
	Exam               string  `json:"exam"`
	// AdmissionRoute is the image's "Admission mode" select (§6.1m); stored
	// as-is (free TEXT, empty allowed).
	AdmissionRoute string `json:"admission_route"`

	// Deprecated identity text (pre-086 clients). Read, never written — see the
	// type comment. Kept one release so a cached bundle keeps working.
	Name       string `json:"name"`
	Degree     string `json:"degree"`
	Department string `json:"department"`
	Duration   string `json:"duration"`
}

// UpdateCourseRequest carries the editable course fields. The only identity
// change a college may make is re-picking the definition (the "wrong branch"
// fix); the operational fields behave as before.
type UpdateCourseRequest struct {
	// CourseDefinitionID re-picks the identity. Empty means "leave it alone",
	// which is what an operational-only edit sends.
	CourseDefinitionID string  `json:"course_definition_id"`
	Eligibility        string  `json:"eligibility"`
	Exam               string  `json:"exam"`
	Tuition            float64 `json:"tuition"`

	// Deprecated identity text (pre-086 clients) — ignored, see AddCourseRequest.
	Name       string `json:"name"`
	Degree     string `json:"degree"`
	Department string `json:"department"`
	Duration   string `json:"duration"`
}

// PortalService implements the college portal write side.
type PortalService struct {
	repo    *Repository
	r2      ImageStore // presign image URLs + upload college building photos
	cfg     *configschema.Repository
	trust   *trustscore.Service
	gw      *payment.Service
	credits *credits.Service
	// emailSecret is OTP_EMAIL_SECRET — when set, a changed college-owned email
	// (basic official email / representative email / schema email fields) must
	// present a valid proof-only verification token (user-directed 2026-10-13).
	emailSecret string
}

// NewPortalService creates the portal service.
func NewPortalService(repo *Repository, r2 ImageStore) *PortalService {
	return &PortalService{repo: repo, r2: r2, cfg: configschema.NewRepository()}
}

// SetEmailVerifier wires the shared proof-only email-verification secret so the
// portal rejects a changed contact email without a valid token. Empty disables
// enforcement for local/dev setups.
func (s *PortalService) SetEmailVerifier(secret string) { s.emailSecret = secret }

// SetTrustScore wires the AARVETHU Score engine (optional; nil disables the
// live score/penalty/growth sections).
func (s *PortalService) SetTrustScore(t *trustscore.Service) { s.trust = t }

// SetGrowthBilling wires the internal mock gateway used to pay for the next
// growth tier. Nil disables the paid-skip action (earned tiers still work).
func (s *PortalService) SetGrowthBilling(gw *payment.Service, creditsSvc *credits.Service) {
	s.gw = gw
	s.credits = creditsSvc
}

// PartnerStatus returns the college's partner lifecycle status so handlers can
// gate college-role mutations while a partner is suspended.
func (s *PortalService) PartnerStatus(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	var status string
	err := tx.QueryRow(ctx, `SELECT partner_status::text FROM catalog.colleges WHERE id = $1::uuid`, collegeID).Scan(&status)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", phttp.NewNotFound("college not found")
	}
	return status, err
}

// GetPortal returns the college's own full portal payload: detail, completion,
// ARV, analytics, verification banner state. userID is diagnostic only — the
// growth milestone grant resolves the wallet owner inside the definer function.
func (s *PortalService) GetPortal(ctx context.Context, tx pgx.Tx, collegeID, userID string) (map[string]interface{}, error) {
	_ = userID
	// Load the college's own profile regardless of verification status (a draft
	// college must be able to render its portal; public GetCollegeByID filters
	// to verified only, which would 404 for a draft partner).
	detail, err := s.repo.GetCollegeByIDAnyStatus(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}
	if detail == nil {
		return nil, phttp.NewNotFound("college not found")
	}
	detail.ImageURL = s.presignImageURL(ctx, detail.ImageURL)
	detail.LogoURL = s.presignImageURL(ctx, detail.LogoURL)
	for i := range detail.Photos {
		detail.Photos[i].ObjectKey = s.presignImageURL(ctx, detail.Photos[i].ObjectKey)
	}

	// The Super-Admin profile definition drives completion labels and rides the
	// portal payload so the editor needs no extra round-trip (Phase 2.3/5).
	schema, err := s.cfg.LoadSchema(ctx, tx)
	if err != nil {
		return nil, err
	}
	completion := s.ComputeCompletionWithSchema(schema, detail)
	arv := s.ComputeARV(ctx, tx, detail, completion.Percent)
	analytics, err := s.repo.PortalAnalytics(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}

	categories, err := s.repo.ListCollegeCategoryRefs(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}

	payload := map[string]interface{}{
		"college":        detail,
		"categories":     categories,
		"completion":     completion,
		"arv":            arv,
		"analytics":      analytics,
		"profile_schema": schema,
	}

	if s.trust != nil {
		// Final score = reward base − active penalties (bounded, rolling).
		health, err := s.trust.Recompute(ctx, tx, collegeID, arv.Score)
		if err != nil {
			return nil, err
		}
		arv.Score = health.Score
		arv.Level, arv.NextLevel = arvLevelFor(health.Score)
		arv.Breakdown["deductions"] = health.Score - health.Base
		payload["arv"] = arv
		payload["score_health"] = health
		payload["scoring_rules"] = s.trust.Rules()

		if seat, err := s.trust.SeatUpdateHealth(ctx, tx, collegeID); err == nil {
			payload["seat_update_health"] = seat
		}

		if earnings, err := s.repo.PortalEarnings(ctx, tx, collegeID, s.trust.Rules().Payout.Days); err != nil {
			return nil, err
		} else {
			payload["earnings"] = earnings
		}

		leads, err := s.repo.PortalLeads(ctx, tx, collegeID)
		if err != nil {
			return nil, err
		}
		levels, err := s.cfg.LoadGrowthLevels(ctx, tx)
		if err != nil {
			return nil, err
		}
		metrics, err := s.cfg.LoadGrowthMetrics(ctx, tx)
		if err != nil {
			return nil, err
		}
		growth, err := s.buildGrowthTiers(ctx, tx, collegeID, detail, leads, analytics,
			completion.Percent, arv.Score, levels, metrics)
		if err != nil {
			return nil, err
		}
		payload["growth"] = growth
	}
	return payload, nil
}

// UpdateCategories replaces the college's category membership (PUT
// /college/categories). ≥1 and ≤8, all existing and active, deduplicated; the
// SECURITY DEFINER fn's wall is the outer authority for creation, but the
// editor path validates here first for a friendly 4xx.
func (s *PortalService) UpdateCategories(ctx context.Context, tx pgx.Tx, collegeID string, ids []string) error {
	seen := map[string]bool{}
	clean := make([]string, 0, len(ids))
	for _, id := range ids {
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		clean = append(clean, id)
	}
	if len(clean) == 0 {
		return phttp.NewBadRequest("Pick at least one category.")
	}
	if len(clean) > 8 {
		return phttp.NewBadRequest("Pick at most 8 categories.")
	}
	n, err := s.repo.CountActiveCategories(ctx, tx, clean)
	if err != nil {
		return err
	}
	if n != len(clean) {
		return phttp.NewBadRequest("One or more categories are no longer available.")
	}
	return s.repo.ReplaceCollegeCategories(ctx, tx, collegeID, clean)
}

// arvLevelFor selects the reference level + next level for a score.
func arvLevelFor(score int) (ARVLevel, *ARVLevel) {
	level := arvLevels[0]
	for i := len(arvLevels) - 1; i >= 0; i-- {
		if score >= arvLevels[i].Min {
			level = arvLevels[i]
			break
		}
	}
	var next *ARVLevel
	for i := range arvLevels {
		if arvLevels[i].Min > score {
			n := arvLevels[i]
			next = &n
			break
		}
	}
	return level, next
}

// GrowthTierView is one configured growth tier with its unlock state.
type GrowthTierView struct {
	Level    int      `json:"level"`
	Key      string   `json:"key"`
	Name     string   `json:"name"`
	Min      int      `json:"min"`
	Range    string   `json:"range"`
	Credits  int      `json:"credits"`
	PriceInr int      `json:"price_inr"`
	Benefits []string `json:"benefits"`
	Unlocked bool     `json:"unlocked"`
	Source   string   `json:"source,omitempty"`
}

// GrowthMetricCell is one tier column of a metric row.
type GrowthMetricCell struct {
	Range    string `json:"range"`
	Achieved bool   `json:"achieved"`
	Hint     string `json:"hint,omitempty"`
}

// GrowthMetric is one row of the horizontal tier matrix.
type GrowthMetric struct {
	Key      string             `json:"key"`
	Label    string             `json:"label"`
	Hint     string             `json:"hint"`
	Display  string             `json:"display"`
	Raw      float64            `json:"raw"`
	Gate     bool               `json:"gate,omitempty"`
	Cells    []GrowthMetricCell `json:"cells"`
	Achieved int                `json:"achieved"` // highest achieved column index (0..n-1)
}

// GrowthNext is the next purchasable tier.
type GrowthNext struct {
	Level            int      `json:"level"`
	Name             string   `json:"name"`
	AdmissionsNeeded int      `json:"admissions_needed"`
	PriceInr         int      `json:"price_inr"`
	Benefits         []string `json:"benefits"`
}

// GrowthSummary is the Growth tab payload: the tier ladder + the metric matrix.
type GrowthSummary struct {
	Tiers           []GrowthTierView `json:"tiers"`
	Metrics         []GrowthMetric   `json:"metrics"`
	CurrentTier     int              `json:"current_tier"`
	AdmissionsTotal int              `json:"admissions_total"`
	LeadsTotal      int              `json:"leads_total"`
	CreditsEarned   int              `json:"credits_earned"`
	Next            *GrowthNext      `json:"next,omitempty"`
}

// growthBand is one column's lower bound + display label.
type growthBand struct {
	Min   int
	Label string
}

// buildCells derives one metric row's cells + highest achieved column from a
// raw value. hintFn (optional) supplies a per-column hint (e.g. "+100 cr").
func buildCells(bands []growthBand, raw int, hintFn func(i int) string) ([]GrowthMetricCell, int) {
	cells := make([]GrowthMetricCell, len(bands))
	achieved := 0
	for i, b := range bands {
		cells[i] = GrowthMetricCell{Range: b.Label, Achieved: raw >= b.Min}
		if raw >= b.Min {
			achieved = i
		}
		if hintFn != nil {
			cells[i].Hint = hintFn(i)
		}
	}
	return cells, achieved
}

// safeBenefits guarantees the portal JSON never emits null for a benefits
// list, so the college client can always read an array (version-skew safe).
func safeBenefits(in []string) []string {
	if in == nil {
		return []string{}
	}
	return in
}

// growthValues carries every addressable data-source value for one college. The
// metric rows may only wire to keys in configschema.GrowthSourceKeys.
type growthValues struct {
	admissions int
	leads      int
	score      int
	completion int
	conversion int
	rating     int
	reviews    int
	courses    int
}

// raw resolves a source key to its integer value.
func (v growthValues) raw(source string) int {
	switch source {
	case "confirmed_admissions":
		return v.admissions
	case "total_leads":
		return v.leads
	case "aarvethu_score":
		return v.score
	case "profile_completion":
		return v.completion
	case "admission_conversion":
		return v.conversion
	case "rating":
		return v.rating
	case "reviews_count":
		return v.reviews
	case "courses_count":
		return v.courses
	}
	return 0
}

// display renders a metric value for the given unit.
func display(value int, unit string, outOf *int) string {
	switch unit {
	case "percent":
		return fmt.Sprintf("%d%%", value)
	case "inr":
		return fmt.Sprintf("₹%d", value)
	case "points":
		if outOf != nil {
			return fmt.Sprintf("%d / %d", value, *outOf)
		}
		return fmt.Sprint(value)
	default:
		return fmt.Sprint(value)
	}
}

// buildGrowthTiers assembles the horizontal tier matrix from the Super-Admin
// growth definition tables (migration 064). Confirmed admissions is the gate
// metric; every other row resolves its own data source. Every tier whose
// admissions threshold is already met is auto-completed (idempotent grant, same
// write-on-read precedent as trust.Recompute).
func (s *PortalService) buildGrowthTiers(
	ctx context.Context, tx pgx.Tx, collegeID string,
	detail *CollegeDetail, leads int, analytics *PortalAnalytics, completionPct, score int,
	levels []configschema.GrowthLevel, metrics []configschema.GrowthMetric,
) (*GrowthSummary, error) {
	active := make([]configschema.GrowthLevel, 0, len(levels))
	for _, l := range levels {
		if l.Active {
			active = append(active, l)
		}
	}
	admissions := analytics.ConfirmedApps
	state, err := s.repo.GrowthUnlockState(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}
	for _, t := range active {
		if t.MinThreshold > admissions {
			continue
		}
		if _, ok := state[t.Level]; ok {
			continue
		}
		// Best-effort: a grant failure must not blank the read path; the tier
		// simply stays locked until the next successful load.
		if granted, credits, _, err := s.repo.RecordGrowthUnlock(ctx, tx, collegeID, t.Level, "earned", ""); err == nil && granted {
			state[t.Level] = GrowthUnlockRow{Level: t.Level, Source: "earned", CreditsGranted: credits}
		}
	}

	rangeLabel := func(i int) string {
		if i >= len(active)-1 {
			return fmt.Sprintf("%d+", active[i].MinThreshold)
		}
		return fmt.Sprintf("%d to %d", active[i].MinThreshold, active[i+1].MinThreshold-1)
	}

	views := make([]GrowthTierView, 0, len(active))
	countBands := make([]growthBand, len(active))
	currentTier := 0
	creditsEarned := 0
	for i, t := range active {
		countBands[i] = growthBand{Min: t.MinThreshold, Label: rangeLabel(i)}
		view := GrowthTierView{
			Level: t.Level, Key: t.Key, Name: t.Name, Min: t.MinThreshold,
			Range: rangeLabel(i), Credits: t.Credits, PriceInr: t.PriceINR,
			Benefits: safeBenefits(t.Benefits),
		}
		if u, ok := state[t.Level]; ok {
			view.Unlocked = true
			view.Source = u.Source
			creditsEarned += u.CreditsGranted
			if t.Level > currentTier {
				currentTier = t.Level
			}
		}
		views = append(views, view)
	}

	var next *GrowthNext
	for _, t := range active {
		if t.Level <= currentTier {
			continue
		}
		if t.PriceINR > 0 {
			needed := t.MinThreshold - admissions
			if needed < 0 {
				needed = 0
			}
			next = &GrowthNext{
				Level: t.Level, Name: t.Name, AdmissionsNeeded: needed, PriceInr: t.PriceINR,
				Benefits: safeBenefits(t.Benefits),
			}
		}
		break
	}

	values := growthValues{
		admissions: admissions, leads: leads, score: score, completion: completionPct,
		conversion: analytics.ConversionRate, rating: round(detail.Rating),
		reviews: detail.ReviewsCount, courses: len(detail.Courses),
	}

	rows := make([]GrowthMetric, 0, len(metrics))
	for _, m := range metrics {
		if !m.Active {
			continue
		}
		raw := values.raw(m.SourceKey)
		// Bands are keyed by level; map them onto the tier columns in order.
		byLevel := map[int]configschema.GrowthBand{}
		for _, b := range m.Bands {
			byLevel[b.Level] = b
		}
		bands := make([]growthBand, len(active))
		for i, t := range active {
			if b, ok := byLevel[t.Level]; ok {
				bands[i] = growthBand{Min: b.Min, Label: b.Label}
			} else {
				bands[i] = growthBand{Min: t.MinThreshold, Label: rangeLabel(i)}
			}
		}
		var hintFn func(int) string
		if m.Gate {
			hintFn = func(i int) string { return fmt.Sprintf("+%d cr", active[i].Credits) }
		}
		cells, achieved := buildCells(bands, raw, hintFn)
		rows = append(rows, GrowthMetric{
			Key: m.Key, Label: m.Label, Hint: m.Hint,
			Display: display(raw, m.Unit, m.OutOf), Raw: float64(raw),
			Gate: m.Gate, Cells: cells, Achieved: achieved,
		})
	}

	return &GrowthSummary{
		Tiers:           views,
		CurrentTier:     currentTier,
		AdmissionsTotal: admissions,
		LeadsTotal:      leads,
		CreditsEarned:   creditsEarned,
		Next:            next,
		Metrics:         rows,
	}, nil
}

// GrowthUnlockResult is returned by the paid skip-to-next-tier action.
type GrowthUnlockResult struct {
	Level          int    `json:"level"`
	Name           string `json:"name"`
	CreditsGranted int    `json:"credits_granted"`
	Balance        int    `json:"balance"`
	TxnID          string `json:"txn_id"`
}

// UnlockNextLevel charges the internal mock gateway for the next growth tier and
// grants its credits immediately. Organically earned tiers are completed first so
// a college is never charged for a tier it already qualifies for. Growth tiers
// never affect the AARVETHU Score (trust rule §12.2).
func (s *PortalService) UnlockNextLevel(ctx context.Context, tx pgx.Tx, collegeID, userID string) (*GrowthUnlockResult, error) {
	_ = userID
	if s.gw == nil {
		return nil, phttp.NewBadRequest("growth billing is not configured")
	}
	if s.trust == nil {
		return nil, phttp.NewBadRequest("growth tiers are unavailable")
	}
	levels, err := s.cfg.LoadGrowthLevels(ctx, tx)
	if err != nil {
		return nil, err
	}
	tiers := make([]configschema.GrowthLevel, 0, len(levels))
	for _, l := range levels {
		if l.Active {
			tiers = append(tiers, l)
		}
	}
	if len(tiers) == 0 {
		return nil, phttp.NewBadRequest("no growth tiers are configured")
	}
	analytics, err := s.repo.PortalAnalytics(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}
	state, err := s.repo.GrowthUnlockState(ctx, tx, collegeID)
	if err != nil {
		return nil, err
	}
	for _, t := range tiers {
		if t.MinThreshold > analytics.ConfirmedApps {
			continue
		}
		if _, ok := state[t.Level]; ok {
			continue
		}
		if granted, credits, _, err := s.repo.RecordGrowthUnlock(ctx, tx, collegeID, t.Level, "earned", ""); err == nil && granted {
			state[t.Level] = GrowthUnlockRow{Level: t.Level, Source: "earned", CreditsGranted: credits}
		}
	}
	current := 0
	for level := range state {
		if level > current {
			current = level
		}
	}
	var next *configschema.GrowthLevel
	for i := range tiers {
		if tiers[i].Level > current {
			next = &tiers[i]
			break
		}
	}
	if next == nil {
		return nil, phttp.NewBadRequest("your college is already at the highest growth tier")
	}
	if _, ok := state[next.Level]; ok {
		return nil, phttp.NewBadRequest("this growth tier is already unlocked")
	}
	if next.PriceINR <= 0 {
		return nil, phttp.NewBadRequest("this growth tier cannot be purchased")
	}
	result, err := s.gw.ProcessPayment(ctx, float64(next.PriceINR), "Growth level: "+next.Name)
	if err != nil {
		return nil, err
	}
	granted, credits, balance, err := s.repo.RecordGrowthUnlock(ctx, tx, collegeID, next.Level, "paid", result.TxnID)
	if err != nil {
		return nil, err
	}
	if !granted {
		return nil, phttp.NewBadRequest("this growth tier is already unlocked")
	}
	return &GrowthUnlockResult{
		Level: next.Level, Name: next.Name,
		CreditsGranted: credits, Balance: balance, TxnID: result.TxnID,
	}, nil
}

// presignImageURL turns a stored R2 object key into a displayable presigned GET
// URL. Empty key (no upload) stays empty; a missing store or presign failure
// returns the raw key so the slot degrades gracefully.
func (s *PortalService) presignImageURL(ctx context.Context, key string) string {
	if key == "" || s.r2 == nil {
		return key
	}
	u, err := s.r2.PresignGet(ctx, key, time.Hour)
	if err != nil {
		return key
	}
	return u
}

// ComputeCompletion returns the stored completion percent plus the missing
// section labels derived from the loaded detail. The percent is the single
// stored number (catalog.colleges.completion_percent, migration 063) so the %
// bar, the AARVETHU score's completeness component and the 100% visibility gate
// can never disagree.
func (s *PortalService) ComputeCompletion(d *CollegeDetail) CollegeCompletion {
	checks := completionChecks(d)
	missing := []string{}
	for i, label := range MissingSectionLabels {
		if i < len(completionSectionKeys) && !checks[completionSectionKeys[i]] {
			missing = append(missing, label)
		}
	}
	return CollegeCompletion{
		Percent:         d.ProfileCompletion,
		MissingSections: missing,
	}
}

// ComputeCompletionWithSchema is the schema-driven form of ComputeCompletion:
// the missing labels are the active include_in_completion section titles, in
// the Super-Admin's order, filtered by the same code-computed check map the SQL
// completion function uses (fn_profile_completion_row). Percent stays the one
// stored number. Unknown admin-added sections are not reported (code computes).
func (s *PortalService) ComputeCompletionWithSchema(schema *configschema.Schema, d *CollegeDetail) CollegeCompletion {
	if schema == nil {
		return s.ComputeCompletion(d)
	}
	checks := completionChecks(d)
	missing := []string{}
	for _, sec := range schema.Sections {
		if !sec.Active || !sec.IncludeInCompletion {
			continue
		}
		if ok, known := checks[sec.Key]; known && !ok {
			missing = append(missing, sec.Title)
		}
	}
	return CollegeCompletion{
		Percent:         d.ProfileCompletion,
		MissingSections: missing,
	}
}

// completionChecks is the single code-side completion predicate per section
// key, mirroring catalog.fn_profile_completion_row (migration 064).
func completionChecks(d *CollegeDetail) map[string]bool {
	anyFlag := func(m map[string]any) bool {
		for _, v := range m {
			if b, ok := v.(bool); ok && b {
				return true
			}
		}
		return false
	}
	startupAvailable := ""
	if d.StartupFlags != nil {
		if v, ok := d.StartupFlags["available"].(string); ok {
			startupAvailable = v
		}
	}
	return map[string]bool{
		"hero":           d.LogoURL != "" && d.ImageURL != "",
		"basic":          d.Name != "" && d.InstitutionType != "" && d.Ownership != "" && d.EstablishedYear != nil && *d.EstablishedYear > 0,
		"legal":          d.Legal != nil && (d.Legal.Aishe != "" || d.Legal.UGC != "" || d.Legal.NAAC != "" || d.Legal.AICTE != ""),
		"representative": d.Representative != nil && d.Representative.Name != "",
		"location":       d.State != "" && d.City != "" && d.Address != "",
		"courses":        len(d.Courses) > 0,
		"admission":      d.Admission != nil && d.Admission.Eligibility != "",
		"placement":      d.Placement != nil && d.Placement.AvgPackage != nil && *d.Placement.AvgPackage > 0,
		"startup":        startupAvailable != "" && startupAvailable != "not_provided",
		"career":         anyFlag(d.CareerFlags),
		"infrastructure": d.Infra != nil && (d.Infra.Library || d.Infra.Wifi || d.Infra.HostelBoys),
		"hostel":         d.Hostel != nil,
		"food":           d.Food != nil,
	}
}

// ComputeARV applies the V4.0 seven-factor AARVETHU Score. Weights are read
// from the Super-Admin score_bonus_config and always sum to 100. Sponsored
// placement never affects the score (trust rule §12.2).
func (s *PortalService) ComputeARV(ctx context.Context, tx pgx.Tx, d *CollegeDetail, completionPct int) ARVResult {
	w := trustscore.DefaultRules().Bonuses
	if s.trust != nil {
		w = s.trust.Rules().Bonuses
	}
	sig := ARVSignals{SLAOnTimePct: 100}
	if s.repo != nil && d.ID != "" {
		if got, err := s.repo.ARVSignals(ctx, tx, d.ID); err == nil {
			sig = got
		}
	}
	pct := func(v float64) float64 {
		if v < 0 {
			return 0
		}
		if v > 100 {
			return 100
		}
		return v
	}
	leadPct := pct(float64(sig.Applications) / 50.0 * 100.0)
	profilePct := pct(float64(d.ReviewsCount) / 200.0 * 100.0)
	feedbackPct := pct(float64(d.Rating) / 5.0 * 100.0)
	lowCancelPct := pct(100.0 - sig.CollegeCancelPct)

	points := map[string]int{
		"sla_compliance":       round(pct(sig.SLAOnTimePct) / 100.0 * float64(w.SLAComplianceWeight)),
		"admission_conversion": round(pct(sig.ConversionPct) / 100.0 * float64(w.AdmissionConversionWeight)),
		"lead_engagement":      round(leadPct / 100.0 * float64(w.LeadEngagementWeight)),
		"low_cancellations":    round(lowCancelPct / 100.0 * float64(w.LowCancellationsWeight)),
		"profile_engagement":   round(profilePct / 100.0 * float64(w.ProfileEngagementWeight)),
		"student_feedback":     round(feedbackPct / 100.0 * float64(w.StudentFeedbackWeight)),
		"profile_completeness": round(float64(completionPct) / 100.0 * float64(w.ProfileCompletenessWeight)),
	}
	maxima := map[string]int{
		"sla_compliance":       w.SLAComplianceWeight,
		"admission_conversion": w.AdmissionConversionWeight,
		"lead_engagement":      w.LeadEngagementWeight,
		"low_cancellations":    w.LowCancellationsWeight,
		"profile_engagement":   w.ProfileEngagementWeight,
		"student_feedback":     w.StudentFeedbackWeight,
		"profile_completeness": w.ProfileCompletenessWeight,
	}
	score := 0
	for _, v := range points {
		score += v
	}
	score = min(100, score)
	level, next := arvLevelFor(score)

	return ARVResult{
		Score:        score,
		Breakdown:    points,
		BreakdownMax: maxima,
		Level:        level,
		NextLevel:    next,
	}
}

// GetMotivation returns the honest loss-aversion banner aggregates (Phase F):
// the college's own 30-day views vs its total applications, plus the
// platform-wide weekly application count.
func (s *PortalService) GetMotivation(ctx context.Context, tx pgx.Tx, collegeID string) (*MotivationBanner, error) {
	return s.repo.PortalMotivation(ctx, tx, collegeID)
}

// SubmitForVerification applies the reference status rule (L1249–1252):
// correction_required → under_verification; otherwise → submitted.
// Reference guard (L1254): the submit button only renders when the college is
// NOT already verified — enforce the same server-side.
func (s *PortalService) SubmitForVerification(ctx context.Context, tx pgx.Tx, collegeID string) (string, error) {
	current, err := s.repo.GetPartnerStatus(ctx, tx, collegeID)
	if err != nil {
		return "", err
	}
	if current == "verified" {
		return "", phttp.NewBadRequest("college is already verified")
	}
	pct, err := s.repo.GetCompletionPercent(ctx, tx, collegeID)
	if err != nil {
		return "", err
	}
	if err := submitCompletionError(pct); err != nil {
		return "", err
	}
	next := "submitted"
	if current == "correction_required" {
		next = "under_verification"
	}
	if err := s.repo.SetPartnerStatus(ctx, tx, collegeID, next); err != nil {
		return "", err
	}
	return next, nil
}

// submitCompletionError enforces the server-side 100% rule for
// SubmitForVerification (mirrors the client gate at college-area.tsx).
func submitCompletionError(pct int) error {
	if pct < 100 {
		return phttp.NewBadRequest("Complete your profile to 100% before submitting for verification.")
	}
	return nil
}

// validOwnershipTypes mirrors the public.ownership_type enum (migration 002)
// and the client's PARTNER_OWNERSHIP_TYPES. Ownership is a verified identity
// attribute, so only a Super Admin may correct it (user-directed 2026-10-20f).
var validOwnershipTypes = map[string]bool{
	"Government": true, "Government Aided": true, "Private": true,
	"Deemed": true, "Autonomous": true, "Public": true, "Other": true,
}

// UpdateBasicDetails patches the college's own basic fields (profile editor,
// reference CollegeProfileEditor L1270–1277).
//
// emailTokens carries the per-field proof-only OTP tokens; enforceEmails is true
// only for the college's own role (staff-typed edits are blur-only by design,
// Option A) — a changed official_email then requires a valid token.
//
// allowOwnership is true only for the Super-Admin scoped editor: ownership is a
// verified identity attribute, so colleges and Support keep the read-only path
// (the key is dropped from the whitelist for them, never merely hidden in the
// UI). Institution type stays a server-derived mirror of the category
// membership, so it is changed by PUT /college/categories rather than here.
func (s *PortalService) UpdateBasicDetails(ctx context.Context, tx pgx.Tx, collegeID string, fields map[string]interface{}, emailTokens map[string]string, enforceEmails, allowOwnership bool) error {
	allowed := map[string]bool{
		"name": true, "short_name": true, "established_year": true,
		"website": true, "official_email": true, "official_phone": true, "alt_phone": true,
		"state": true, "district": true, "city": true, "locality": true, "pin": true, "address": true,
		// Profile content (migration 031/032) — image-ditto profile-tab rebuild.
		"description": true, "students_count": true,
		"linkedin_url": true, "twitter_url": true, "instagram_url": true,
		"youtube_url": true, "facebook_url": true,
		// Campus 360° (migration 114) — validated by normalizeStreetView below.
		"street_view_embed_url": true, "street_view_pano_id": true,
		"street_view_heading": true, "street_view_pitch": true,
		"campus_latitude": true, "campus_longitude": true,
	}
	if allowOwnership {
		allowed["ownership"] = true
	}
	// Server-side trust rules (§3.4), mirroring the UI counters: description ≤
	// 500, students_count ≥ 0, social URLs must be empty or http(s). The DB
	// CHECK constraints enforce the same limits as defense-in-depth.
	for k, v := range fields {
		switch k {
		case "ownership":
			if !allowOwnership {
				continue
			}
			s, ok := v.(string)
			if !ok || !validOwnershipTypes[s] {
				return phttp.NewBadRequest("Select a valid ownership type.")
			}
		case "description":
			s, ok := v.(string)
			if !ok {
				return phttp.NewBadRequest(k + " must be a string")
			}
			if len([]rune(s)) > 500 {
				return phttp.NewBadRequest("description must be 500 characters or fewer")
			}
		case "students_count":
			if v == nil {
				fields[k] = nil
				continue
			}
			n, ok := toInt(v)
			if !ok || n < 0 {
				return phttp.NewBadRequest("students_count must be a non-negative integer")
			}
			fields[k] = n
		case "linkedin_url", "twitter_url", "instagram_url", "youtube_url", "facebook_url":
			s, ok := v.(string)
			if !ok {
				return phttp.NewBadRequest(k + " must be a string")
			}
			if s != "" && !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "https://") {
				return phttp.NewBadRequest(k + " must be a valid http(s) URL")
			}
			if len([]rune(s)) > 300 {
				return phttp.NewBadRequest(k + " must be 300 characters or fewer")
			}
		}
	}
	// Proof-only email change (user-directed 2026-10-13, trust rule §3.4). A
	// changed official email must carry a token minted after the OTP proved the
	// new mailbox; staff-typed edits skip it (enforceEmails=false) because the
	// typist does not own the mailbox (Option A).
	if enforceEmails {
		if v, ok := fields["official_email"].(string); ok {
			if err := s.requireEmailProof(ctx, tx, collegeID, "", "official_email", v, emailTokens["official_email"], true); err != nil {
				return err
			}
		}
	}
	// Format rules (present keys only) + scheme normalization for website and
	// IFSC. Mirrored by fieldError() in features/college/profile/required-fields.ts.
	if err := normalizeStreetView(fields); err != nil {
		return err
	}
	if err := validateProfileFormats(fields); err != nil {
		return err
	}
	// Mandatory gate (user-directed 2026-09-28). Basic and Location share this
	// endpoint but are separate cards, so the rule is card-scoped: the card is
	// identified by which of its keys the patch carries, and the patch is merged
	// over the stored row before the check. A union rule would make saving one
	// card impossible until the other is complete. The required sets come from
	// the Super-Admin profile schema (Phase 2c).
	schema, err := s.cfg.LoadSchema(ctx, tx)
	if err != nil {
		return err
	}
	for _, card := range []struct {
		name     string
		required []string
	}{
		{"basic", requiredKeys(schema, "basic")},
		{"location", requiredKeys(schema, "location")},
	} {
		if len(card.required) == 0 || !containsAnyKey(fields, card.required) {
			continue
		}
		current, err := s.repo.GetCollegeColumns(ctx, tx, collegeID, card.required)
		if err != nil {
			return err
		}
		if missing := mergedMissingRequired(card.required, current, fields); len(missing) > 0 {
			return phttp.NewBadRequest("missing required field: " + card.name + "." + missing[0])
		}
	}
	if err := s.repo.UpdateCollegeFields(ctx, tx, collegeID, fields, allowed); err != nil {
		return err
	}
	// Admin-created basic/location fields persist as colleges.custom_fields.
	custom := map[string]interface{}{}
	for _, key := range []string{"basic", "location"} {
		for k, v := range customFieldsFor(schema, key, fields) {
			custom[k] = v
		}
	}
	return s.repo.MergeCustomFields(ctx, tx, collegeID, "basic", custom)
}

// requiredKeys lists the active required field keys of a section from the
// Super-Admin profile schema.
func requiredKeys(schema *configschema.Schema, section string) []string {
	fields := schema.RequiredFields(section)
	out := make([]string, 0, len(fields))
	for _, f := range fields {
		out = append(out, f.Key)
	}
	return out
}

// basicRequiredFields and locationRequiredFields are the mandatory keys of the
// two cards that ride PATCH /college/profile. They mirror REQUIRED_FIELDS in the
// client (features/college/profile/required-fields.ts) — keep both in sync (§3.4).
var basicRequiredFields = []string{
	"name", "short_name", "established_year", "website", "official_email",
	"official_phone", "alt_phone", "students_count", "linkedin_url",
	"twitter_url", "instagram_url", "youtube_url", "facebook_url", "description",
}

var locationRequiredFields = []string{"state", "district", "city", "locality", "pin", "address"}

var (
	emailFormatRe   = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
	pinFormatRe     = regexp.MustCompile(`^\d{6}$`)
	ifscFormatRe    = regexp.MustCompile(`^[A-Z]{4}0[A-Z0-9]{6}$`)
	accountFormatRe = regexp.MustCompile(`^\d{9,18}$`)
)

// validateProfileFormats validates the present basic/location keys and
// normalizes website (adds a missing scheme) and IFSC (uppercase). It is
// deliberately present-only: a patch that only touches one card never fails
// because of pre-existing format debt in the other.
func validateProfileFormats(fields map[string]interface{}) error {
	for k, v := range fields {
		switch k {
		case "established_year":
			var year int
			switch t := v.(type) {
			case string:
				n, err := strconv.Atoi(strings.TrimSpace(t))
				if err != nil {
					return phttp.NewBadRequest(fmt.Sprintf("Enter a year between 1800 and %d.", time.Now().Year()))
				}
				year = n
			default:
				n, ok := toInt(v)
				if !ok {
					return phttp.NewBadRequest(fmt.Sprintf("Enter a year between 1800 and %d.", time.Now().Year()))
				}
				year = n
			}
			if year < 1800 || year > time.Now().Year() {
				return phttp.NewBadRequest(fmt.Sprintf("Enter a year between 1800 and %d.", time.Now().Year()))
			}
			fields[k] = year
		case "official_email":
			s, _ := v.(string)
			if strings.TrimSpace(s) != "" && !emailFormatRe.MatchString(strings.TrimSpace(s)) {
				return phttp.NewBadRequest("Enter a valid email address.")
			}
		case "website":
			s, _ := v.(string)
			if s != "" && !strings.HasPrefix(s, "http://") && !strings.HasPrefix(s, "https://") {
				fields[k] = "https://" + s
			}
		case "pin":
			s, _ := v.(string)
			if strings.TrimSpace(s) != "" && !pinFormatRe.MatchString(strings.TrimSpace(s)) {
				return phttp.NewBadRequest("PIN code must be 6 digits.")
			}
		case "ifsc":
			s := strings.ToUpper(strings.TrimSpace(toStr(v)))
			if s != "" && !ifscFormatRe.MatchString(s) {
				return phttp.NewBadRequest("Enter a valid IFSC code (e.g. ABCD0123456).")
			}
			fields[k] = s
		case "account_number":
			s, _ := v.(string)
			if strings.TrimSpace(s) != "" && !accountFormatRe.MatchString(strings.TrimSpace(s)) {
				return phttp.NewBadRequest("Account number must be 9–18 digits.")
			}
		}
	}
	return nil
}

func toStr(v interface{}) string {
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

// containsAnyKey reports whether the patch carries any of the card's keys.
func containsAnyKey(fields map[string]interface{}, keys []string) bool {
	for _, k := range keys {
		if _, ok := fields[k]; ok {
			return true
		}
	}
	return false
}

// mergedMissingRequired overlays a patch over the stored row and returns the
// required keys still blank. Pure and DB-free so it is unit-testable.
func mergedMissingRequired(required []string, current, patch map[string]interface{}) []string {
	var missing []string
	for _, key := range required {
		v, ok := patch[key]
		if !ok {
			v = current[key]
		}
		if isEmptyFieldValue(v) {
			missing = append(missing, key)
		}
	}
	return missing
}

// UpdateScholarships updates only the public scholarship description. The
// dedicated endpoint keeps this field out of the broader profile patch path.
func (s *PortalService) UpdateScholarships(ctx context.Context, tx pgx.Tx, collegeID, scholarships string) error {
	if len([]rune(scholarships)) > 4000 {
		return phttp.NewBadRequest("scholarships must be 4000 characters or fewer")
	}
	return s.repo.UpdateCollegeFields(ctx, tx, collegeID,
		map[string]interface{}{"scholarships": scholarships},
		map[string]bool{"scholarships": true})
}

// allowedImageExt maps an allowed image extension to its HTTP content type.
var allowedImageExt = map[string]string{
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
	".svg":  "image/svg+xml",
}

// MaxCollegeImageSize caps the uploaded building photo at 5MB.
const MaxCollegeImageSize = 5 << 20
const MaxCollegeLogoSize = 2 << 20

// UploadCollegeImage stores the college's building photo in R2 and records its
// object key in catalog.colleges.image_url. Single mutation path (§3.5) with
// server-side validation (§3.4): only jpg/png/webp under 5MB are accepted.
func (s *PortalService) UploadCollegeImage(ctx context.Context, tx pgx.Tx, collegeID, filename, contentType string, body io.Reader) (string, error) {
	if s.r2 == nil {
		return "", phttp.NewBadRequest("image storage is not configured")
	}
	ext := strings.ToLower(filepath.Ext(filename))
	ct, ok := allowedImageExt[ext]
	if !ok {
		return "", phttp.NewBadRequest("only JPG, PNG or WEBP images are allowed")
	}
	if contentType != "" && contentType != ct {
		return "", phttp.NewBadRequest("image content type does not match its extension")
	}
	limited := io.LimitReader(body, MaxCollegeImageSize+1)
	data, err := io.ReadAll(limited)
	if err != nil {
		return "", err
	}
	if len(data) > MaxCollegeImageSize {
		return "", phttp.NewBadRequest("image must be 5MB or smaller")
	}
	if len(data) == 0 {
		return "", phttp.NewBadRequest("empty image file")
	}
	key := "colleges/" + collegeID + "/cover/cover" + ext
	if err := s.r2.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return "", err
	}
	if err := s.repo.SetCollegeImageURL(ctx, tx, collegeID, key); err != nil {
		return "", err
	}
	return s.presignImageURL(ctx, key), nil
}

func (s *PortalService) UploadCollegeLogo(ctx context.Context, tx pgx.Tx, collegeID, filename, contentType string, body io.Reader) (string, error) {
	if s.r2 == nil {
		return "", phttp.NewBadRequest("image storage is not configured")
	}
	ext := strings.ToLower(filepath.Ext(filename))
	ct, ok := allowedImageExt[ext]
	if !ok {
		return "", phttp.NewBadRequest("only JPG, PNG, WEBP or SVG logos are allowed")
	}
	if contentType != "" && contentType != ct {
		return "", phttp.NewBadRequest("image content type does not match its extension")
	}
	data, err := readMedia(body, MaxCollegeLogoSize)
	if err != nil {
		return "", err
	}
	key := "colleges/" + collegeID + "/logo/logo" + ext
	if err := s.r2.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return "", err
	}
	if err := s.repo.SetCollegeLogoURL(ctx, tx, collegeID, key); err != nil {
		return "", err
	}
	return s.presignImageURL(ctx, key), nil
}

func (s *PortalService) UploadCollegePhoto(ctx context.Context, tx pgx.Tx, collegeID, filename, contentType string, body io.Reader) (CollegePhoto, error) {
	var photo CollegePhoto
	if s.r2 == nil {
		return photo, phttp.NewBadRequest("image storage is not configured")
	}
	count, err := s.repo.CountCollegePhotos(ctx, tx, collegeID)
	if err != nil {
		return photo, err
	}
	if count >= 20 {
		return photo, phttp.NewBadRequest("a gallery can contain at most 20 photos")
	}
	ext := strings.ToLower(filepath.Ext(filename))
	if ext == ".svg" {
		return photo, phttp.NewBadRequest("gallery photos must be JPG, PNG or WEBP")
	}
	ct, ok := allowedImageExt[ext]
	if !ok {
		return photo, phttp.NewBadRequest("only JPG, PNG or WEBP images are allowed")
	}
	if contentType != "" && contentType != ct {
		return photo, phttp.NewBadRequest("image content type does not match its extension")
	}
	data, err := readMedia(body, MaxCollegeImageSize)
	if err != nil {
		return photo, err
	}
	key := "colleges/" + collegeID + "/gallery/" + time.Now().UTC().Format("20060102T150405.000000000") + "-" + fmt.Sprint(count+1) + ext
	if err := s.r2.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return photo, err
	}
	photo, err = s.repo.InsertCollegePhoto(ctx, tx, collegeID, key, count)
	if err != nil {
		return CollegePhoto{}, err
	}
	photo.ObjectKey = s.presignImageURL(ctx, photo.ObjectKey)
	return photo, nil
}

func readMedia(body io.Reader, max int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(body, max+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, phttp.NewBadRequest("empty image file")
	}
	if int64(len(data)) > max {
		return nil, phttp.NewBadRequest("image is too large")
	}
	return data, nil
}

func (s *PortalService) DeleteCollegePhoto(ctx context.Context, tx pgx.Tx, collegeID, photoID string) error {
	key, err := s.repo.DeleteCollegePhoto(ctx, tx, collegeID, photoID)
	if err != nil {
		return err
	}
	if s.r2 != nil {
		_ = s.r2.Delete(ctx, key)
	}
	return nil
}

func (s *PortalService) ReorderCollegePhotos(ctx context.Context, tx pgx.Tx, collegeID string, photoIDs []string) error {
	if len(photoIDs) > 20 {
		return phttp.NewBadRequest("a gallery can contain at most 20 photos")
	}
	seen := make(map[string]bool, len(photoIDs))
	for position, photoID := range photoIDs {
		if seen[photoID] {
			return phttp.NewBadRequest("photo ids must be unique")
		}
		seen[photoID] = true
		if err := s.repo.SetCollegePhotoPosition(ctx, tx, collegeID, photoID, position); err != nil {
			return err
		}
	}
	return nil
}

// UpdateSection upserts a 1:1 extension table (legal, representative, bank,
// infra, admission, placement, hostel, food) or the JSONB flag sets (startup,
// career). Mirrors the reference CollegeProfileEditor section editors
// (aarvethu-app-v8.html L1270–1374).
//
// Every section first passes through normalizeSectionFields, which coerces
// numeric strings to numbers (or NULL) and rejects out-of-range values with a
// field-level 400 — fixing the former 500 when a numeric field arrived as a
// string ("") or the date column received "".
func (s *PortalService) UpdateSection(ctx context.Context, tx pgx.Tx, collegeID, section string, fields map[string]interface{}, emailTokens map[string]string, enforceEmails bool) error {
	// Schema-driven enforcement (Phase 2c): required/min/max/type come from the
	// Super-Admin profile definition, never from a code map. If the schema
	// cannot be read the request fails closed rather than skipping validation.
	schema, err := s.cfg.LoadSchema(ctx, tx)
	if err != nil {
		return err
	}
	// Proof-only email change (user-directed 2026-10-13): every schema-defined
	// email field must carry a valid token when its value changes.
	if enforceEmails {
		for key := range schemaEmailKeys(schema, section) {
			v, present := fields[key]
			if !present {
				continue
			}
			sv, _ := v.(string)
			// Institutional-email policy (user-directed 2026-10-16): a changed
			// official/contact email must be on the institution's own domain.
			// The representative email is exempt — it names a person and real
			// colleges use a personal mailbox for it.
			institutional := !(section == "representative" && key == "email")
			if err := s.requireEmailProof(ctx, tx, collegeID, section, key, sv, emailTokens[key], institutional); err != nil {
				return err
			}
		}
	}
	required, numeric, dates := schemaSectionRules(schema, section)
	if err := normalizeSectionFieldsWith(section, fields, numeric, dates); err != nil {
		return err
	}
	switch section {
	case "legal", "representative", "bank", "infra", "admission", "placement", "hostel", "food":
		// Mandatory fields are enforced server-side too (trust rule §3.4),
		// mirroring the client edit-mode gate.
		if err := validateRequiredFieldsWith(section, fields, required); err != nil {
			return err
		}
		if err := s.repo.UpsertSection(ctx, tx, collegeID, section, fields); err != nil {
			return err
		}
		return s.repo.MergeCustomFields(ctx, tx, collegeID, section, customFieldsFor(schema, section, fields))
	case "startup":
		return s.repo.UpdateFlags(ctx, tx, collegeID, "startup_flags", fields, startupFlagKeys)
	case "career":
		return s.repo.UpdateFlags(ctx, tx, collegeID, "career_flags", fields, careerFlagKeys)
	default:
		return phttp.NewBadRequest("unknown section: " + section)
	}
}

// schemaSectionRules derives the required keys and numeric/date coercion rules
// for one section from the Super-Admin profile schema.
func schemaSectionRules(schema *configschema.Schema, section string) ([]string, map[string]numericFieldRule, map[string]string) {
	var required []string
	numeric := map[string]numericFieldRule{}
	dates := map[string]string{}
	for _, f := range schema.FieldsBySection(schemaSectionKey(section)) {
		if f.Required {
			required = append(required, f.Key)
		}
		switch f.InputType {
		case "number", "year":
			rule := numericFieldRule{integer: f.InputType == "year", min: 0, max: -1}
			if f.HasMin && f.MinValue != nil {
				rule.min = *f.MinValue
			}
			if f.HasMax && f.MaxValue != nil {
				rule.max = *f.MaxValue
			}
			rule.message = fmt.Sprintf("%s is out of range.", f.Label)
			numeric[f.Key] = rule
		case "date":
			dates[f.Key] = f.Label + " must be a date (YYYY-MM-DD)."
		}
	}
	return required, numeric, dates
}

// schemaSectionKey maps the API section slug to its system.profile_sections
// key (the one place the two vocabularies differ is infrastructure/infra).
func schemaSectionKey(section string) string {
	if section == "infra" {
		return "infrastructure"
	}
	return section
}

// schemaEmailKeys returns the keys of the section's active email-typed fields.
func schemaEmailKeys(schema *configschema.Schema, section string) map[string]bool {
	out := map[string]bool{}
	for _, f := range schema.FieldsBySection(schemaSectionKey(section)) {
		if f.InputType == "email" {
			out[f.Key] = true
		}
	}
	return out
}

// requireEmailProof rejects a changed college-owned email that does not present
// a valid proof-only token (user-directed 2026-10-13, trust rule §3.4). An
// unchanged value or an empty (cleared) value needs no proof. `section` is ""
// for catalog.colleges columns (basic) or the 1:1 section table slug otherwise.
//
// When institutional is true the changed value must additionally be on a
// non-free-mail domain (user-directed 2026-10-16). This check is unconditional
// — it runs even when the OTP_EMAIL_SECRET is unset (local/dev), so it can
// never be disabled by the proof-token toggle.
func (s *PortalService) requireEmailProof(ctx context.Context, tx pgx.Tx, collegeID, section, key, value, token string, institutional bool) error {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return nil
	}
	var stored string
	if section == "" {
		cols, err := s.repo.GetCollegeColumns(ctx, tx, collegeID, []string{key})
		if err != nil {
			return err
		}
		stored = toStr(cols[key])
	} else {
		v, err := s.repo.GetSectionColumn(ctx, tx, collegeID, section, key)
		if err != nil {
			return err
		}
		stored = v
	}
	if strings.EqualFold(trimmed, strings.TrimSpace(stored)) {
		return nil
	}
	if institutional && !collegeemail.IsInstitutional(trimmed) {
		return phttp.NewBadRequest(collegeemail.Message)
	}
	if s.emailSecret == "" {
		return nil
	}
	if err := emailverify.Verify(s.emailSecret, token, trimmed, emailverify.PurposeCollegeProfileEdit); err != nil {
		return phttp.NewBadRequest("please verify the new email before saving")
	}
	return nil
}

// customFieldsFor selects the admin-created (source='custom') values out of a
// section patch so they can be persisted as JSONB on the owning table.
func customFieldsFor(schema *configschema.Schema, section string, fields map[string]interface{}) map[string]interface{} {
	out := map[string]interface{}{}
	for _, f := range schema.FieldsBySection(schemaSectionKey(section)) {
		if f.Source != "custom" {
			continue
		}
		if v, ok := fields[f.Key]; ok {
			out[f.Key] = v
		}
	}
	return out
}

// normalizeSectionFieldsWith is the schema-fed form of normalizeSectionFields.
func normalizeSectionFieldsWith(section string, fields map[string]interface{}, numeric map[string]numericFieldRule, dates map[string]string) error {
	for key, rule := range numeric {
		v, present := fields[key]
		if !present {
			continue
		}
		if v == nil || isEmptyString(v) {
			fields[key] = nil
			continue
		}
		if rule.integer {
			n, ok := toIntStrict(v)
			if !ok {
				return phttp.NewBadRequest(key + " must be a number")
			}
			if float64(n) < rule.min || (rule.max >= 0 && float64(n) > rule.max) {
				return phttp.NewBadRequest(rule.message)
			}
			fields[key] = n
			continue
		}
		f, ok := toFloatStrict(v)
		if !ok {
			return phttp.NewBadRequest(key + " must be a number")
		}
		if f < rule.min || (rule.max >= 0 && f > rule.max) {
			return phttp.NewBadRequest(rule.message)
		}
		fields[key] = f
	}
	for key, message := range dates {
		v, present := fields[key]
		if !present {
			continue
		}
		s := strings.TrimSpace(toStr(v))
		if s == "" {
			fields[key] = nil
			continue
		}
		if !dateFieldRe.MatchString(s) {
			return phttp.NewBadRequest(message)
		}
		fields[key] = s
	}
	return nil
}

// validateRequiredFieldsWith is the schema-fed form of
// validateRequiredSectionFields.
func validateRequiredFieldsWith(section string, fields map[string]interface{}, required []string) error {
	for _, key := range required {
		v, present := fields[key]
		if !present || isEmptyFieldValue(v) {
			return phttp.NewBadRequest("missing required field: " + section + "." + key)
		}
	}
	return nil
}

// College fee caps. The application fee mirrors admissions.MaxCollegeApplicationFee
// (the platform adds a flat ₹15 on top); the admission fee is a display-only
// profile field. Both mirror the 062 CHECK constraints.
const (
	maxCollegeApplicationFee = 750.0
	maxCollegeAdmissionFee   = 10000.0
)

// numericFieldRule bounds one numeric section field. max < 0 means unbounded.
type numericFieldRule struct {
	integer bool
	min     float64
	max     float64
	message string
}

// sectionNumericFields is the numeric-key table for each section. Every key that
// arrives here is normalized to a number / nil before the write; a value that
// cannot be coerced or is out of range yields a 400 with the rule's message.
// Mirrored by FEE_LIMITS / fieldError in
// client/web/src/features/college/profile/required-fields.ts.
var sectionNumericFields = map[string]map[string]numericFieldRule{
	"admission": {
		"application_fee":             {min: 0, max: maxCollegeApplicationFee, message: "Application fee must be between ₹0 and ₹750."},
		"admission_fee":               {min: 0, max: maxCollegeAdmissionFee, message: "Admission fee must be between ₹0 and ₹10,000."},
		"admission_cancellation_days": {integer: true, min: 0, max: 365, message: "Admission cancellation window must be between 0 and 365 days."},
	},
	"placement": {
		"percentage":      {min: 0, max: 100, message: "Placement percentage must be between 0 and 100."},
		"avg_package":     {min: 0, max: -1, message: "Average package must be a non-negative number."},
		"median_package":  {min: 0, max: -1, message: "Median package must be a non-negative number."},
		"highest_package": {min: 0, max: -1, message: "Highest package must be a non-negative number."},
		"lowest_package":  {min: 0, max: -1, message: "Lowest package must be a non-negative number."},
		"students_placed": {integer: true, min: 0, max: -1, message: "Students placed must be a non-negative integer."},
	},
	"hostel": {
		"boys_capacity":  {integer: true, min: 0, max: -1, message: "Boys capacity must be a non-negative integer."},
		"girls_capacity": {integer: true, min: 0, max: -1, message: "Girls capacity must be a non-negative integer."},
		"fee":            {min: 0, max: -1, message: "Hostel fee must be a non-negative number."},
		"deposit":        {min: 0, max: -1, message: "Deposit must be a non-negative number."},
		"mess_fee":       {min: 0, max: -1, message: "Mess fee must be a non-negative number."},
	},
	"infra": {
		"buildings":  {integer: true, min: 0, max: -1, message: "Buildings must be a non-negative integer."},
		"classrooms": {integer: true, min: 0, max: -1, message: "Classrooms must be a non-negative integer."},
		"labs":       {integer: true, min: 0, max: -1, message: "Labs must be a non-negative integer."},
	},
}

// dateSectionFields validates present date columns: blank clears to NULL, a
// non-blank value must be ISO YYYY-MM-DD (the DB DATE cast would otherwise 500).
var dateSectionFields = map[string]map[string]string{
	"admission": {"deadline": "Deadline must be a date (YYYY-MM-DD)."},
}

var dateFieldRe = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

// normalizeSectionFields coerces each present numeric/date field in place. It is
// pure and DB-free so it is unit-testable.
func normalizeSectionFields(section string, fields map[string]interface{}) error {
	for key, rule := range sectionNumericFields[section] {
		v, present := fields[key]
		if !present {
			continue
		}
		if v == nil || isEmptyString(v) {
			fields[key] = nil
			continue
		}
		if rule.integer {
			n, ok := toIntStrict(v)
			if !ok {
				return phttp.NewBadRequest(key + " must be a number")
			}
			if float64(n) < rule.min || (rule.max >= 0 && float64(n) > rule.max) {
				return phttp.NewBadRequest(rule.message)
			}
			fields[key] = n
			continue
		}
		f, ok := toFloatStrict(v)
		if !ok {
			return phttp.NewBadRequest(key + " must be a number")
		}
		if f < rule.min || (rule.max >= 0 && f > rule.max) {
			return phttp.NewBadRequest(rule.message)
		}
		fields[key] = f
	}
	for key, message := range dateSectionFields[section] {
		v, present := fields[key]
		if !present {
			continue
		}
		s := strings.TrimSpace(toStr(v))
		if s == "" {
			fields[key] = nil
			continue
		}
		if !dateFieldRe.MatchString(s) {
			return phttp.NewBadRequest(message)
		}
		fields[key] = s
	}
	return nil
}

// toFloatStrict is toFloat plus numeric strings.
func toFloatStrict(v interface{}) (float64, bool) {
	if s, ok := v.(string); ok {
		s = strings.TrimSpace(s)
		if s == "" {
			return 0, false
		}
		f, err := strconv.ParseFloat(s, 64)
		return f, err == nil
	}
	return toFloat(v)
}

// toIntStrict is toInt plus integer strings.
func toIntStrict(v interface{}) (int, bool) {
	if s, ok := v.(string); ok {
		s = strings.TrimSpace(s)
		if s == "" {
			return 0, false
		}
		n, err := strconv.Atoi(s)
		return n, err == nil
	}
	return toInt(v)
}

// requiredSectionFields lists the mandatory columns per section; a section that
// is being saved must carry all of them (empty values are rejected). Mirrors
// the client edit-mode gate (WS9).
var requiredSectionFields = map[string][]string{
	"legal":          {"aishe", "ugc", "aicte", "naac", "nba", "nirf", "affiliation_number", "validity"},
	"representative": {"name", "designation", "email", "mobile", "department"},
	"bank":           {"account_name", "account_number", "ifsc"},
	"infra":          {"campus_area"},
	"admission":      {"eligibility", "required_documents"},
	"placement":      {"percentage", "avg_package"},
	"hostel":         {"amenities"},
	"food":           {"options"},
}

// validateRequiredSectionFields rejects a section save missing a mandatory
// field with a field-level error the client can map back.
func validateRequiredSectionFields(section string, fields map[string]interface{}) error {
	for _, key := range requiredSectionFields[section] {
		v, present := fields[key]
		if !present || isEmptyFieldValue(v) {
			return phttp.NewBadRequest("missing required field: " + section + "." + key)
		}
	}
	return nil
}

// isEmptyFieldValue reports whether a required field value is blank.
func isEmptyFieldValue(v interface{}) bool {
	switch t := v.(type) {
	case nil:
		return true
	case string:
		return strings.TrimSpace(t) == ""
	case []interface{}:
		return len(t) == 0
	case []string:
		return len(t) == 0
	case map[string]interface{}:
		return len(t) == 0
	default:
		return false
	}
}

// isEmptyString reports whether a value is a blank string.
func isEmptyString(v interface{}) bool {
	s, ok := v.(string)
	return ok && strings.TrimSpace(s) == ""
}

// startupFlagKeys are the reference CollegeStartupEditor fields (L1346–1350).
// "available" is the only non-boolean key (not_provided/available/not_available).
var startupFlagKeys = map[string]bool{
	"available": true, "incubation": true, "lab": true, "eCell": true,
	"mentorship": true, "funding": true, "hackathons": true, "programs": true,
	"collaboration": true,
}

// careerFlagKeys are the reference CollegeCareerEditor fields (L1351–1355).
var careerFlagKeys = map[string]bool{
	"counselling": true, "higherStudies": true, "examSupport": true,
	"internshipAssistance": true, "industryProjects": true, "alumniNetwork": true,
}

// UpdateFoodMenu upserts one day's menu (reference CollegeFoodEditor L1363–1369,
// stamps last_updated).
func (s *PortalService) UpdateFoodMenu(ctx context.Context, tx pgx.Tx, collegeID, day string, meals map[string]interface{}) error {
	switch day {
	case "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday":
	default:
		return phttp.NewBadRequest("invalid day")
	}
	return s.repo.UpsertFoodMenu(ctx, tx, collegeID, day, meals)
}

// AddCourse creates a course from a platform-owned definition.
//
// This is the write side of the strict course shape (migration 086): the college
// picks a definition, and the service — not the college — derives the display
// name, the duration and (through the definition) the search level. The
// reference's defaults are preserved exactly: seatStatus 'information_only',
// admissionOpen true, seatsRemaining = seatsTotal, fees.total = tuition, and the
// subject "Name is required" becomes "Pick a course".
func (s *PortalService) AddCourse(ctx context.Context, tx pgx.Tx, collegeID string, req AddCourseRequest) (*CourseDetail, error) {
	def, err := s.resolveCourseDefinition(ctx, tx, req.CourseDefinitionID, req.Degree, req.Department, req.Name, req.Duration)
	if err != nil {
		return nil, err
	}
	seatsTotal := req.SeatsTotal
	if seatsTotal < 0 {
		seatsTotal = 0
	}
	course := &CourseDetail{
		CourseCode:         req.CourseCode,
		CourseDefinitionID: def.ID,
		Name:               def.DisplayName(),
		Degree:             def.Degree,
		Branch:             def.Branch,
		Shortform:          def.Shortform,
		Level:              def.Level,
		Duration:           def.Duration,
		// department keeps the branch as its mirror for the readers that have not
		// cut over; it is no longer an independent value.
		Department:     def.Branch,
		Eligibility:    req.Eligibility,
		Exam:           orDefault(req.Exam, "None"),
		SeatsTotal:     seatsTotal,
		SeatsRemaining: seatsTotal,
		SeatStatus:     "information_only",
		AdmissionOpen:  true,
		AdmissionRoute: req.AdmissionRoute,
	}
	if err := s.repo.InsertCourse(ctx, tx, collegeID, course, req.Tuition); err != nil {
		return nil, err
	}
	return course, nil
}

// resolveCourseDefinition turns a request into the definition the college is
// offering. The happy path is a single active definition id.
//
// The fallback exists only for a pre-cutover web bundle that still sends the old
// free-text form: an unknown id plus a recognizable degree/branch pair is
// resolved against the taxonomy by exact match, so such a bundle keeps adding
// the course it meant to instead of failing. It is a compatibility bridge, not a
// second way to invent a course — the match is exact, so "btech " still resolves
// to nothing. A request with neither an id nor a resolvable pair gets the plain
// "pick a course" error, which is the correct answer for a genuinely empty form.
func (s *PortalService) resolveCourseDefinition(ctx context.Context, tx pgx.Tx, id, degree, branch, name, duration string) (*CourseDefinition, error) {
	id = strings.TrimSpace(id)
	if id != "" {
		return s.repo.GetActiveCourseDefinition(ctx, tx, id)
	}
	if match := s.matchDefinitionByText(ctx, tx, degree, branch, name, duration); match != nil {
		return match, nil
	}
	return nil, phttp.NewBadRequest("Pick a course from the list.")
}

// matchDefinitionByText resolves a legacy free-text identity to an active
// definition, or nil. Used only by resolveCourseDefinition's compatibility
// bridge.
func (s *PortalService) matchDefinitionByText(ctx context.Context, tx pgx.Tx, degree, branch, name, duration string) *CourseDefinition {
	degree, branch = strings.TrimSpace(degree), strings.TrimSpace(branch)
	name, duration = strings.TrimSpace(name), strings.TrimSpace(duration)
	if degree == "" || branch == "" {
		// Without a branch the text cannot identify a definition: "B.Tech" alone
		// matches five of them, and picking the first alphabetically would be a
		// guess dressed as a success. Fall through to the "pick a course" error.
		return nil
	}
	defs, err := s.repo.ListCourseDefinitions(ctx, tx, true)
	if err != nil {
		return nil
	}
	for i := range defs {
		if strings.EqualFold(defs[i].Degree, degree) && strings.EqualFold(defs[i].Branch, branch) {
			return &defs[i]
		}
	}
	// Last resort: the legacy form's `name` was usually "<degree> <shortform>".
	// Matching a shortform inside a degree is exact enough to be safe — the
	// taxonomy guarantees shortform is unique per degree.
	if name != "" {
		fields := strings.Fields(name)
		if len(fields) > 1 {
			shortform := strings.ToUpper(fields[len(fields)-1])
			for i := range defs {
				if strings.EqualFold(defs[i].Degree, degree) && defs[i].Shortform == shortform {
					return &defs[i]
				}
			}
		}
	}
	_ = duration
	return nil
}

// UpdateCourse edits a course. Operational fields behave as the reference's
// saveEdit; the identity may only be re-pointed at another active definition, in
// which case the derived name/degree/duration follow it (fees.total is still
// recomputed as the sum of its components).
func (s *PortalService) UpdateCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string, req UpdateCourseRequest) error {
	if defID := strings.TrimSpace(req.CourseDefinitionID); defID != "" {
		def, err := s.repo.GetActiveCourseDefinition(ctx, tx, defID)
		if err != nil {
			return err
		}
		req.CourseDefinitionID = def.ID
	} else if match := s.matchDefinitionByText(ctx, tx, req.Degree, req.Department, req.Name, req.Duration); match != nil {
		// Pre-cutover bundle: honour the re-point it asked for, by taxonomy match.
		req.CourseDefinitionID = match.ID
	} else {
		req.CourseDefinitionID = ""
	}
	return s.repo.UpdateCourse(ctx, tx, collegeID, courseID, req)
}

// RemoveCourse archives or deletes (reference removeCourse L1314–1328):
// if any application references the course → archive; else hard delete.
func (s *PortalService) RemoveCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string) (string, error) {
	linked, err := s.repo.CourseHasApplications(ctx, tx, courseID)
	if err != nil {
		return "", err
	}
	if linked {
		if err := s.repo.ArchiveCourse(ctx, tx, collegeID, courseID, true); err != nil {
			return "", err
		}
		return "archived", nil
	}
	if err := s.repo.DeleteCourse(ctx, tx, collegeID, courseID); err != nil {
		return "", err
	}
	return "deleted", nil
}

// RestoreCourse un-archives (reference restoreCourse L1329–1332).
func (s *PortalService) RestoreCourse(ctx context.Context, tx pgx.Tx, collegeID, courseID string) error {
	return s.repo.ArchiveCourse(ctx, tx, collegeID, courseID, false)
}

// UpdateSeats edits seatsTotal/seatsRemaining/seatStatus (reference seats
// editor L1261 — fields persist on change).
func (s *PortalService) UpdateSeats(ctx context.Context, tx pgx.Tx, collegeID, courseID string, seatsTotal, seatsRemaining *int, seatStatus *string) error {
	if seatStatus != nil {
		switch *seatStatus {
		case "live_verified", "recently_verified", "information_only":
		default:
			return phttp.NewBadRequest("invalid seat status")
		}
	}
	if seatsTotal == nil && seatsRemaining == nil && seatStatus == nil {
		return nil
	}
	if err := s.repo.UpdateSeats(ctx, tx, collegeID, courseID, seatsTotal, seatsRemaining, seatStatus); err != nil {
		return err
	}
	// Stamp freshness so the trustscan worker can flag stale seat data.
	return s.repo.TouchSeatsUpdated(ctx, tx, collegeID)
}

// ReplyReview appends the college response (reference L1266–1269 — no length
// validation; response shown as "College response: <text>").
func (s *PortalService) ReplyReview(ctx context.Context, tx pgx.Tx, collegeID, reviewID, response string) error {
	if response == "" {
		return phttp.NewBadRequest("response text is required")
	}
	return s.repo.SetReviewResponse(ctx, tx, collegeID, reviewID, response)
}

// round mirrors Math.round (half away from zero for positives).
func round(f float64) int {
	i := int(f)
	if f-float64(i) >= 0.5 {
		return i + 1
	}
	return i
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}

func orDefault(v, d string) string {
	if v == "" {
		return d
	}
	return v
}

// toFloat coerces a JSON-decoded value to float64.
func toFloat(v interface{}) (float64, bool) {
	switch n := v.(type) {
	case json.Number:
		f, err := n.Float64()
		return f, err == nil
	case float64:
		return n, true
	case int:
		return float64(n), true
	case int64:
		return float64(n), true
	default:
		return 0, false
	}
}

// toInt coerces a JSON-decoded value to int. Accepts json.Number, float64
// (whole), and int forms — used to normalize students_count before the write.
func toInt(v interface{}) (int, bool) {
	switch n := v.(type) {
	case json.Number:
		i, err := n.Int64()
		if err != nil {
			return 0, false
		}
		return int(i), true
	case float64:
		if n != float64(int64(n)) {
			return 0, false
		}
		return int(n), true
	case int:
		return n, true
	case int64:
		return int(n), true
	default:
		return 0, false
	}
}
