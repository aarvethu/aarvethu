package guide

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/notify"
)

var ErrNotFound = errors.New("guide: not found")
var ErrConflict = errors.New("guide: conflict")

type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

func (r *Repository) FireLead(ctx context.Context, tx pgx.Tx, studentID, email, name, collegeID, courseID, source string) (*Lead, error) {
	var city, mobile string
	_ = tx.QueryRow(ctx, `SELECT COALESCE(p.city,''),COALESCE(u.mobile,'') FROM platform.users u LEFT JOIN student.student_personal p ON p.user_id=u.id WHERE u.id=$1`, studentID).Scan(&city, &mobile)
	if len(mobile) > 4 {
		mobile = mobile[len(mobile)-4:]
	}
	_, err := tx.Exec(ctx, `INSERT INTO crm.lead_events(student_id,college_id,course_id,source) VALUES($1,$2,NULLIF($3,'')::uuid,$4)`, studentID, collegeID, courseID, source)
	if err != nil {
		return nil, err
	}
	lead := &Lead{}
	err = tx.QueryRow(ctx, `SELECT id::text,student_id::text,student_name,mobile_last4,student_city,student_email,college_id::text,COALESCE(course_id::text,''),source,tier,status::text,price_credits,announced_at::text,expires_at::text FROM crm.leads WHERE student_id=$1 AND college_id=$2 AND source=$3 AND announced_at >= now()-interval '7 days' ORDER BY announced_at DESC LIMIT 1`, studentID, collegeID, source).Scan(&lead.ID, &lead.StudentID, &lead.StudentName, &lead.MaskedMobile, &lead.StudentCity, &lead.StudentEmail, &lead.CollegeID, &lead.CourseID, &lead.Source, &lead.Tier, &lead.Status, &lead.PriceCredits, &lead.AnnouncedAt, &lead.ExpiresAt)
	if err == nil {
		return lead, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	tier, price, err := r.resolveLeadPricing(ctx, tx, source, collegeID, "")
	if err != nil {
		return nil, err
	}
	err = tx.QueryRow(ctx, `INSERT INTO crm.leads(student_id,student_email,student_name,student_city,mobile_last4,college_id,course_id,source,tier,price_credits) VALUES($1,$2,$3,$4,$5,$6,NULLIF($7,'')::uuid,$8,$9,$10) ON CONFLICT(student_id,college_id,source,announced_date) WHERE guidance_request_id IS NULL DO UPDATE SET student_name=EXCLUDED.student_name,student_city=EXCLUDED.student_city,mobile_last4=EXCLUDED.mobile_last4 RETURNING id::text,student_id::text,student_name,mobile_last4,student_city,student_email,college_id::text,COALESCE(course_id::text,''),source,tier,status::text,price_credits,announced_at::text,expires_at::text`, studentID, email, name, city, mobile, collegeID, courseID, source, tier, price).Scan(&lead.ID, &lead.StudentID, &lead.StudentName, &lead.MaskedMobile, &lead.StudentCity, &lead.StudentEmail, &lead.CollegeID, &lead.CourseID, &lead.Source, &lead.Tier, &lead.Status, &lead.PriceCredits, &lead.AnnouncedAt, &lead.ExpiresAt)
	return lead, err
}

// resolveLeadPricing asks the database for the lead's tier and its current
// price (pricing_master.lead_credit_tiers). The tier precedence is
// priority_exclusive (student picked this guide) > exclusive (the college
// authorises college-authorised guides) > high_intent (apply_start) >
// standard. Both helpers are SECURITY DEFINER because pricing_master is an
// admin-only FORCE-RLS config row.
func (r *Repository) resolveLeadPricing(ctx context.Context, tx pgx.Tx, source, collegeID, selectedGuideID string) (string, int, error) {
	var tier string
	if err := tx.QueryRow(ctx, `SELECT crm.fn_resolve_lead_tier($1, NULLIF($2,'')::uuid, NULLIF($3,'')::uuid)`,
		source, collegeID, selectedGuideID).Scan(&tier); err != nil {
		return "", 0, err
	}
	var price int
	if err := tx.QueryRow(ctx, `SELECT crm.fn_lead_tier_price($1)`, tier).Scan(&price); err != nil {
		return "", 0, err
	}
	return tier, price, nil
}

// GuideIsApproved reports whether the selected guide may receive
// student-selected leads. The check is a SECURITY DEFINER helper so a student
// session reads the guide profile without widening its RLS policy.
func (r *Repository) GuideIsApproved(ctx context.Context, tx pgx.Tx, guideID string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `SELECT crm.fn_guide_is_approved($1::uuid)`, guideID).Scan(&ok)
	return ok, err
}

// PilotPolicy reads the platform-wide Pilot Programme window: whether it is
// active, when it ends, and the monthly free standard-lead limit.
func (r *Repository) PilotPolicy(ctx context.Context, tx pgx.Tx) (*PilotPolicy, error) {
	var p PilotPolicy
	err := tx.QueryRow(ctx, `
		SELECT active,
		       COALESCE(to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
		       crm.fn_lead_free_limit()
		FROM crm.fn_pilot_window()`).Scan(&p.Active, &p.EndsAt, &p.FreeLeadsLimit)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// MinCreditPurchase reads the platform minimum credit purchase / recharge
// (pricing_master.min_credit_purchase, ₹2,000 in the AY 2027–28 College
// Partner Commercial Model). The SQL reader is SECURITY DEFINER because
// pricing_master is an admin-only FORCE-RLS config row.
func (r *Repository) MinCreditPurchase(ctx context.Context, tx pgx.Tx) (int, error) {
	var min int
	err := tx.QueryRow(ctx, `SELECT crm.fn_min_credit_purchase()`).Scan(&min)
	return min, err
}

func scanLead(row pgx.Row) (*Lead, error) {
	var l Lead
	var last4 string
	err := row.Scan(&l.ID, &l.StudentID, &l.StudentName, &last4, &l.StudentCity, &l.CollegeID, &l.CollegeName, &l.CourseID, &l.CourseName, &l.Source, &l.Tier, &l.Status, &l.PriceCredits, &l.GuidanceRequestID, &l.StudentEmail, &l.ContactRevealed, &l.AnnouncedAt, &l.ExpiresAt)
	if last4 != "" {
		l.MaskedMobile = "••••••" + last4
	}
	return &l, err
}

// ListLeads returns open leads for a consultant. Guidance-request leads are
// broadcast to EVERY consultant (no region/specialty filter); browsing leads
// keep their region/specialty matching.
//
// Specialty matching is EXACT against the platform-owned course taxonomy
// (migration 086) — previously it was
// `co.name ILIKE '%'||specialty||'%' OR co.degree ILIKE … OR co.department ILIKE …`,
// so a college that renamed "Computer Science" to "CSE Dept" silently stopped
// matching a consultant whose specialty was "Computer Science". A consultant's
// specialty now has to equal a shortform, a branch or a degree of the offered
// definition.
//
// Fail-open in the safe direction: an unrecognized specialty matches NOTHING
// (that consultant simply sees fewer browsing leads), never everything. Silently
// widening the match to all colleges would hand a consultant leads for fields
// they did not claim to advise.
func (r *Repository) ListLeads(ctx context.Context, tx pgx.Tx, guideID string, acquired bool) ([]Lead, error) {
	// AY 2027–2028 routing precedence:
	//   * a lead dedicated to the student-selected guide (priority_exclusive)
	//     is visible only to that guide;
	//   * an exclusive lead (the college authorises guides) is visible only to
	//     approved college-authorised guides for that college;
	//   * every other open lead (broadcast guidance request, browsing lead)
	//     is visible to the matching guide pool.
	where := `l.status='open' AND l.expires_at>now() AND (
		l.dedicated_guide_id = $1
		OR (
			l.dedicated_guide_id IS NULL AND l.tier = 'exclusive' AND EXISTS (
				SELECT 1 FROM crm.guide_college_mappings m
				WHERE m.guide_id=$1 AND m.college_id=l.college_id
				  AND m.kind='college_authorised' AND m.status='approved'
			)
		)
		OR (
			l.dedicated_guide_id IS NULL AND l.tier <> 'exclusive' AND (
				l.guidance_request_id IS NOT NULL OR EXISTS (
					SELECT 1 FROM crm.guide_profiles gp WHERE gp.user_id=$1
					AND (cardinality(gp.regions)=0 OR c.state=ANY(gp.regions) OR c.city=ANY(gp.regions))
					AND (l.course_id IS NULL OR cardinality(gp.specialties)=0 OR EXISTS (
						SELECT 1 FROM catalog.course_definitions d
						WHERE d.id = co.course_definition_id
						AND EXISTS (SELECT 1 FROM unnest(gp.specialties) specialty
						            WHERE specialty = d.shortform OR specialty = d.branch OR specialty = d.degree)
					))
				)
			)
		)
	)`
	if acquired {
		where = `a.guide_id=$1`
	}
	q := `SELECT l.id::text,COALESCE(l.student_id::text,''),l.student_name,l.mobile_last4,l.student_city,COALESCE(l.college_id::text,''),COALESCE(c.name,''),COALESCE(l.course_id::text,''),COALESCE(co.name,''),l.source,l.tier,l.status::text,l.price_credits,COALESCE(l.guidance_request_id::text,''),CASE WHEN l.guidance_request_id IS NOT NULL THEN l.student_email::text ELSE '' END,COALESCE(a.contact_revealed,false),l.announced_at::text,l.expires_at::text FROM crm.leads l LEFT JOIN catalog.colleges c ON c.id=l.college_id LEFT JOIN catalog.courses co ON co.id=l.course_id LEFT JOIN crm.lead_acquisitions a ON a.lead_id=l.id WHERE ` + where + ` ORDER BY l.announced_at DESC`
	var rows pgx.Rows
	var err error
	rows, err = tx.Query(ctx, q, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Lead{}
	for rows.Next() {
		l, e := scanLead(rows)
		if e != nil {
			return nil, e
		}
		out = append(out, *l)
	}
	return out, rows.Err()
}

// GuideIDs returns every consultant user id. A landing lead is guide-agnostic,
// so the broadcast target is all guides; this reads crm.guide_profiles directly
// (its public-read RLS policy admits the anonymous capture transaction, unlike
// EligibleGuideIDs which joins the RLS-gated crm.leads).
func (r *Repository) GuideIDs(ctx context.Context, tx pgx.Tx) ([]string, error) {
	rows, err := tx.Query(ctx, `SELECT user_id::text FROM crm.guide_profiles`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func (r *Repository) EligibleGuideIDs(ctx context.Context, tx pgx.Tx, leadID string) ([]string, error) {
	// Same exact taxonomy match as ListLeads — see that function's comment for
	// why this is no longer an ILIKE over free-text course names. Kept in two
	// places (the buyer list and the notification fan-out) because they query
	// different lead states; both read the same catalog.course_definitions join.
	// Routing mirrors ListLeads: dedicated lead → the selected guide only;
	// exclusive lead → approved college-authorised guides only; otherwise the
	// broadcast/matching pool.
	rows, err := tx.Query(ctx, `
		SELECT DISTINCT gp.user_id::text
		FROM crm.guide_profiles gp
		JOIN crm.leads l ON l.id=$1
		LEFT JOIN catalog.colleges c ON c.id=l.college_id
		LEFT JOIN catalog.courses co ON co.id=l.course_id
		WHERE (
			l.dedicated_guide_id IS NOT NULL AND gp.user_id = l.dedicated_guide_id
		) OR (
			l.dedicated_guide_id IS NULL AND l.tier = 'exclusive' AND EXISTS (
				SELECT 1 FROM crm.guide_college_mappings m
				WHERE m.guide_id=gp.user_id AND m.college_id=l.college_id
				  AND m.kind='college_authorised' AND m.status='approved'
			)
		) OR (
			l.dedicated_guide_id IS NULL AND l.tier <> 'exclusive' AND (
				l.guidance_request_id IS NOT NULL OR (
					(cardinality(gp.regions)=0 OR c.state=ANY(gp.regions) OR c.city=ANY(gp.regions))
					AND (l.course_id IS NULL OR cardinality(gp.specialties)=0 OR EXISTS (
						SELECT 1 FROM catalog.course_definitions d
						WHERE d.id=co.course_definition_id
						AND EXISTS (SELECT 1 FROM unnest(gp.specialties) specialty
						            WHERE specialty=d.shortform OR specialty=d.branch OR specialty=d.degree)
					))
				)
			)
		)`, leadID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// AcquireLead atomically debit-and-claim: see crm.fn_acquire_lead. For guidance
// leads it also assigns the request, enrolls the student into the consultant's
// CRM and hands back the student email.
func (r *Repository) AcquireLead(ctx context.Context, tx pgx.Tx, guideID, leadID string) (*AcquireResult, error) {
	var out AcquireResult
	var reqID *string
	err := tx.QueryRow(ctx, `SELECT balance,student_email,guidance_request_id::text FROM crm.fn_acquire_lead($1,$2)`, guideID, leadID).Scan(&out.Balance, &out.StudentEmail, &reqID)
	if reqID != nil {
		out.GuidanceRequestID = *reqID
	}
	return &out, err
}

func (r *Repository) GetGuideProfile(ctx context.Context, tx pgx.Tx, id string) (*GuideProfile, error) {
	var p GuideProfile
	err := tx.QueryRow(ctx, `SELECT user_id::text,display_name,headline,specialties,regions,languages,experience_years,rating_avg,rating_count,verified,guidance_fee_default,lead_tier_pref FROM crm.guide_profiles WHERE user_id=$1`, id).Scan(&p.UserID, &p.DisplayName, &p.Headline, &p.Specialties, &p.Regions, &p.Languages, &p.ExperienceYears, &p.RatingAvg, &p.RatingCount, &p.Verified, &p.GuidanceFeeDefault, &p.LeadTierPref)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return &p, err
}
func (r *Repository) ListGuideProfiles(ctx context.Context, tx pgx.Tx) ([]GuideProfile, error) {
	rows, err := tx.Query(ctx, `SELECT user_id::text,display_name,headline,specialties,regions,languages,experience_years,rating_avg,rating_count,verified,guidance_fee_default,lead_tier_pref FROM crm.guide_profiles ORDER BY verified DESC,rating_avg DESC,display_name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideProfile{}
	for rows.Next() {
		var p GuideProfile
		if err := rows.Scan(&p.UserID, &p.DisplayName, &p.Headline, &p.Specialties, &p.Regions, &p.Languages, &p.ExperienceYears, &p.RatingAvg, &p.RatingCount, &p.Verified, &p.GuidanceFeeDefault, &p.LeadTierPref); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
func (r *Repository) UpdateGuideProfile(ctx context.Context, tx pgx.Tx, id string, p GuideProfilePatch) error {
	_, err := tx.Exec(ctx, `UPDATE crm.guide_profiles SET headline=COALESCE($2,headline),specialties=COALESCE($3,specialties),regions=COALESCE($4,regions),languages=COALESCE($5,languages),experience_years=COALESCE($6,experience_years),guidance_fee_default=COALESCE($7,guidance_fee_default),lead_tier_pref=COALESCE($8,lead_tier_pref) WHERE user_id=$1`, id, p.Headline, p.Specialties, p.Regions, p.Languages, p.ExperienceYears, p.GuidanceFeeDefault, p.LeadTierPref)
	return err
}

func (r *Repository) RevealContact(ctx context.Context, tx pgx.Tx, leadID, kind string) (string, error) {
	var mobile string
	err := tx.QueryRow(ctx, `SELECT crm.fn_guide_reveal_contact($1,$2)`, leadID, kind).Scan(&mobile)
	return mobile, err
}
func (r *Repository) ShareGuideContact(ctx context.Context, tx pgx.Tx, guideID, leadID string) (studentMobile, studentEmail, studentName, guideName, guideMobile string, err error) {
	err = tx.QueryRow(ctx, `SELECT crm.fn_guide_reveal_contact($1,'share')`, leadID).Scan(&studentMobile)
	if err != nil {
		return
	}
	err = tx.QueryRow(ctx, `SELECT l.student_email,l.student_name,gp.display_name,COALESCE(u.mobile,'') FROM crm.leads l JOIN crm.lead_acquisitions a ON a.lead_id=l.id AND a.guide_id=$1 JOIN crm.guide_profiles gp ON gp.user_id=a.guide_id JOIN platform.users u ON u.id=a.guide_id WHERE l.id=$2`, guideID, leadID).Scan(&studentEmail, &studentName, &guideName, &guideMobile)
	return
}
func (r *Repository) InsertNotification(ctx context.Context, tx pgx.Tx, email, message string) error {
	return notify.Insert(ctx, tx, email, notify.EventGuideContactShared, message)
}
func (r *Repository) StudentIdentity(ctx context.Context, tx pgx.Tx, id string) (name, email string, err error) {
	err = tx.QueryRow(ctx, `SELECT name,email FROM platform.users WHERE id=$1 AND role='student'`, id).Scan(&name, &email)
	return
}
func (r *Repository) CreateGuidanceRequest(ctx context.Context, tx pgx.Tx, studentID, name, email, guideID, selectedGuideID, collegeID, note string, fee int) (*GuidanceRequest, error) {
	var g GuidanceRequest
	err := tx.QueryRow(ctx, `INSERT INTO crm.guidance_requests(student_id,student_name,student_email,guide_id,selected_guide_id,college_id,fee_credits,student_note,consent_recipient,consent_recorded_at) VALUES($1,$2,$3,NULLIF($4,'')::uuid,NULLIF($5,'')::uuid,NULLIF($6,'')::uuid,$7,$8,true,now()) ON CONFLICT(student_id,guide_id,college_id) WHERE student_id IS NOT NULL DO UPDATE SET student_note=EXCLUDED.student_note,fee_credits=EXCLUDED.fee_credits,selected_guide_id=EXCLUDED.selected_guide_id,consent_recipient=true,consent_recorded_at=now(),status='requested',created_at=now(),decided_at=NULL RETURNING id::text,student_id::text,student_name,student_email,COALESCE(guide_id::text,''),COALESCE(selected_guide_id::text,''),COALESCE(college_id::text,''),fee_credits,status::text,student_note,guide_note,created_at::text,COALESCE(decided_at::text,'')`, studentID, name, email, guideID, selectedGuideID, collegeID, fee, note).Scan(&g.ID, &g.StudentID, &g.StudentName, &g.StudentEmail, &g.GuideID, &g.SelectedGuideID, &g.CollegeID, &g.FeeCredits, &g.Status, &g.StudentNote, &g.GuideNote, &g.CreatedAt, &g.DecidedAt)
	return &g, err
}

// CaptureLandingRequest creates (or returns the existing unbound) guidance
// request + open lead + lead event through crm.fn_capture_landing_request. The
// route is unauthenticated, so the SECURITY DEFINER function is the single
// privileged write path (mirrors platform.fn_create_student_profile, 019).
func (r *Repository) CaptureLandingRequest(ctx context.Context, tx pgx.Tx, in LandingRequestInput, price int) (*LandingCapture, error) {
	var out LandingCapture
	err := tx.QueryRow(ctx, `SELECT request_id::text, COALESCE(lead_id::text,''), created FROM crm.fn_capture_landing_request($1,$2,$3,$4,NULLIF($5,'')::uuid,$6)`,
		in.Mobile, in.Name, in.Email, in.Message, in.CollegeID, price).Scan(&out.RequestID, &out.LeadID, &out.Created)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ClaimRequestsForUser binds every unbound landing request for a mobile to the
// user, backfills the leads and creates the consultant enrolment if the request
// was already acquired. Idempotent; called from identity Register/VerifyOTP.
func (r *Repository) ClaimRequestsForUser(ctx context.Context, tx pgx.Tx, userID, mobile string) (int, error) {
	var count int
	err := tx.QueryRow(ctx, `SELECT crm.fn_claim_landing_requests($1,$2)`, userID, mobile).Scan(&count)
	return count, err
}

// CreateGuidanceLead announces a guide-agnostic request (or a request whose
// student picked a specific guide) as an open marketplace lead. The tier and
// its pricing_master price are resolved here: a student-selected guide lead is
// priority_exclusive and dedicated to that guide, a request for a college with
// approved college-authorised guides is exclusive, and every other guidance
// request is standard. Unique per request (idx_leads_guidance_unique).
func (r *Repository) CreateGuidanceLead(ctx context.Context, tx pgx.Tx, req *GuidanceRequest) (*Lead, error) {
	var courseID string
	_ = tx.QueryRow(ctx, `SELECT COALESCE((SELECT id::text FROM catalog.courses WHERE college_id=$1 AND NOT archived ORDER BY created_at LIMIT 1),'')`, req.CollegeID).Scan(&courseID)
	var city, mobile string
	_ = tx.QueryRow(ctx, `SELECT COALESCE(p.city,''),COALESCE(u.mobile,'') FROM platform.users u LEFT JOIN student.student_personal p ON p.user_id=u.id WHERE u.id=$1`, req.StudentID).Scan(&city, &mobile)
	if len(mobile) > 4 {
		mobile = mobile[len(mobile)-4:]
	}
	tier, price, err := r.resolveLeadPricing(ctx, tx, "guidance_request", req.CollegeID, req.SelectedGuideID)
	if err != nil {
		return nil, err
	}
	var lead Lead
	err = tx.QueryRow(ctx, `INSERT INTO crm.leads(student_id,student_email,student_name,student_city,mobile_last4,college_id,course_id,source,tier,price_credits,guidance_request_id,dedicated_guide_id) VALUES($1,$2,$3,$4,$5,$6,NULLIF($7,'')::uuid,'guidance_request',$8,$9,$10,NULLIF($11,'')::uuid) RETURNING id::text,student_id::text,student_name,mobile_last4,student_city,student_email,college_id::text,COALESCE(course_id::text,''),source,tier,status::text,price_credits,guidance_request_id::text,announced_at::text,expires_at::text`,
		req.StudentID, req.StudentEmail, req.StudentName, city, mobile, req.CollegeID, courseID, tier, price, req.ID, req.SelectedGuideID).
		Scan(&lead.ID, &lead.StudentID, &lead.StudentName, &lead.MaskedMobile, &lead.StudentCity, &lead.StudentEmail, &lead.CollegeID, &lead.CourseID, &lead.Source, &lead.Tier, &lead.Status, &lead.PriceCredits, &lead.GuidanceRequestID, &lead.AnnouncedAt, &lead.ExpiresAt)
	return &lead, err
}
func (r *Repository) ListRequests(ctx context.Context, tx pgx.Tx, ownerID string, guide bool) ([]GuidanceRequest, error) {
	field := "student_id"
	if guide {
		field = "guide_id"
	}
	rows, err := tx.Query(ctx, `SELECT r.id::text,r.student_id::text,r.student_name,r.student_email,COALESCE(r.guide_id::text,''),COALESCE(g.display_name,''),COALESCE(r.selected_guide_id::text,''),COALESCE(r.college_id::text,''),COALESCE(c.name,''),r.fee_credits,r.status::text,r.student_note,r.guide_note,r.created_at::text,COALESCE(r.decided_at::text,'') FROM crm.guidance_requests r LEFT JOIN crm.guide_profiles g ON g.user_id=r.guide_id LEFT JOIN catalog.colleges c ON c.id=r.college_id WHERE r.`+field+`=$1 ORDER BY r.created_at DESC`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuidanceRequest{}
	for rows.Next() {
		var v GuidanceRequest
		if err := rows.Scan(&v.ID, &v.StudentID, &v.StudentName, &v.StudentEmail, &v.GuideID, &v.GuideName, &v.SelectedGuideID, &v.CollegeID, &v.CollegeName, &v.FeeCredits, &v.Status, &v.StudentNote, &v.GuideNote, &v.CreatedAt, &v.DecidedAt); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}
func (r *Repository) CancelRequestByStudent(ctx context.Context, tx pgx.Tx, studentID, id string) (*GuidanceRequest, error) {
	var g GuidanceRequest
	err := tx.QueryRow(ctx, `UPDATE crm.guidance_requests SET status='cancelled',decided_at=now() WHERE id=$1 AND student_id=$2 AND status='requested' AND guide_id IS NULL RETURNING id::text,student_id::text,student_name,student_email,COALESCE(guide_id::text,''),COALESCE(college_id::text,''),fee_credits,status::text,student_note,guide_note,created_at::text,decided_at::text`, id, studentID).Scan(&g.ID, &g.StudentID, &g.StudentName, &g.StudentEmail, &g.GuideID, &g.CollegeID, &g.FeeCredits, &g.Status, &g.StudentNote, &g.GuideNote, &g.CreatedAt, &g.DecidedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrConflict
	}
	if err == nil {
		_, _ = tx.Exec(ctx, `UPDATE crm.leads SET status='expired' WHERE guidance_request_id=$1 AND status='open'`, id)
	}
	return &g, err
}

// ReleaseRequestByStudent returns an acquired guidance request to the open
// marketplace so the student can pick a different guide. It refuses once an
// application has been submitted — the work is already in flight.
func (r *Repository) ReleaseRequestByStudent(ctx context.Context, tx pgx.Tx, studentID, id string) (*GuidanceRequest, error) {
	var submitted bool
	_ = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM crm.crm_students WHERE request_id=$1 AND stage IN ('submitted','payment_pending','locked','won'))`, id).Scan(&submitted)
	if submitted {
		return nil, ErrConflict
	}
	var g GuidanceRequest
	// Releasing for another guide clears the student's pick: the re-announced
	// lead is broadcast (Standard) again, not reserved for the old guide.
	err := tx.QueryRow(ctx, `UPDATE crm.guidance_requests SET status='requested',guide_id=NULL,selected_guide_id=NULL,claimed_at=NULL,decided_at=NULL WHERE id=$1 AND student_id=$2 AND status='acquired' RETURNING id::text,student_id::text,student_name,student_email,'',COALESCE(college_id::text,''),fee_credits,status::text,student_note,guide_note,created_at::text,''`, id, studentID).Scan(&g.ID, &g.StudentID, &g.StudentName, &g.StudentEmail, &g.GuideID, &g.CollegeID, &g.FeeCredits, &g.Status, &g.StudentNote, &g.GuideNote, &g.CreatedAt, &g.DecidedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrConflict
	}
	if err != nil {
		return nil, err
	}
	_, _ = tx.Exec(ctx, `UPDATE crm.leads SET status='expired' WHERE guidance_request_id=$1 AND status IN ('open','acquired')`, id)
	return &g, nil
}
func (r *Repository) CompleteRequest(ctx context.Context, tx pgx.Tx, guideID, crmID string) (*GuidanceRequest, error) {
	var g GuidanceRequest
	err := tx.QueryRow(ctx, `UPDATE crm.guidance_requests r SET status='completed',decided_at=now() FROM crm.crm_students cs WHERE cs.id=$1 AND cs.guide_id=$2 AND cs.request_id=r.id AND r.status='acquired' AND cs.stage IN ('submitted','payment_pending','locked','won') RETURNING r.id::text,r.student_id::text,r.student_name,r.student_email,COALESCE(r.guide_id::text,''),COALESCE(r.college_id::text,''),r.fee_credits,r.status::text,r.student_note,r.guide_note,r.created_at::text,COALESCE(r.decided_at::text,'')`, crmID, guideID).Scan(&g.ID, &g.StudentID, &g.StudentName, &g.StudentEmail, &g.GuideID, &g.CollegeID, &g.FeeCredits, &g.Status, &g.StudentNote, &g.GuideNote, &g.CreatedAt, &g.DecidedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrConflict
	}
	return &g, err
}

const crmStudentSelect = `SELECT cs.id::text,cs.guide_id::text,cs.student_id::text,cs.student_name,cs.student_email,COALESCE(cs.request_id::text,''),COALESCE(cs.active_application_id::text,''),COALESCE(a.app_number,''),cs.stage::text,cs.notes_count,COALESCE(ag.granted AND (ag.expires_at IS NULL OR ag.expires_at > now()),false),COALESCE(ag.expires_at::text,''),cs.last_activity_at::text,COALESCE(cs.next_follow_up_at::text,''),cs.next_follow_up_reason,CASE WHEN cs.next_follow_up_at IS NULL THEN 'none' WHEN (cs.next_follow_up_at AT TIME ZONE 'Asia/Kolkata')::date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'overdue' WHEN (cs.next_follow_up_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'today' ELSE 'upcoming' END,COALESCE(ev.label,''),COALESCE(ev.at::text,''),cs.created_at::text FROM crm.crm_students cs LEFT JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id LEFT JOIN admissions.applications a ON a.id=cs.active_application_id LEFT JOIN LATERAL (SELECT e.label,e.at FROM (SELECT CASE WHEN s.to_stage IN ('won','lost') THEN 'Marked '||s.to_stage::text ELSE 'Moved to '||replace(s.to_stage::text,'_',' ') END AS label,s.created_at AS at FROM crm.crm_stage_log s WHERE s.crm_student_id=cs.id UNION ALL SELECT CASE WHEN n.kind='call' THEN 'Call logged' ELSE 'Note added' END,n.created_at FROM crm.crm_notes n WHERE n.crm_student_id=cs.id UNION ALL SELECT CASE WHEN ap.updated_at > ap.created_at + interval '1 second' THEN 'Application '||replace(ap.status::text,'_',' ') ELSE 'Application started' END,GREATEST(ap.created_at,ap.updated_at) FROM admissions.applications ap WHERE ap.id=cs.active_application_id) e ORDER BY e.at DESC LIMIT 1) ev ON true`

func scanCRMStudent(row interface{ Scan(...any) error }) (CRMStudent, error) {
	var c CRMStudent
	err := row.Scan(&c.ID, &c.GuideID, &c.StudentID, &c.StudentName, &c.StudentEmail, &c.RequestID, &c.ActiveApplicationID, &c.ActiveApplicationNumber, &c.Stage, &c.NotesCount, &c.AccessGranted, &c.AccessExpiresAt, &c.LastActivityAt, &c.NextFollowUpAt, &c.NextFollowUpReason, &c.Bucket, &c.LastEvent, &c.LastEventAt, &c.CreatedAt)
	return c, err
}

func (r *Repository) ListCRM(ctx context.Context, tx pgx.Tx, guideID string) ([]CRMStudent, error) {
	rows, err := tx.Query(ctx, crmStudentSelect+` WHERE cs.guide_id=$1 ORDER BY cs.last_activity_at DESC`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CRMStudent{}
	for rows.Next() {
		c, err := scanCRMStudent(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}
func (r *Repository) CRMStudent(ctx context.Context, tx pgx.Tx, guideID, id string) (*CRMStudent, []CRMNote, error) {
	c, err := scanCRMStudent(tx.QueryRow(ctx, crmStudentSelect+` WHERE cs.id=$1 AND cs.guide_id=$2`, id, guideID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, ErrNotFound
	}
	if err != nil {
		return nil, nil, err
	}
	rows, err := tx.Query(ctx, `SELECT id::text,author_email,kind,text,created_at::text FROM crm.crm_notes WHERE crm_student_id=$1 ORDER BY created_at DESC`, id)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	notes := []CRMNote{}
	for rows.Next() {
		var n CRMNote
		if err := rows.Scan(&n.ID, &n.AuthorEmail, &n.Kind, &n.Text, &n.CreatedAt); err != nil {
			return nil, nil, err
		}
		notes = append(notes, n)
	}
	return &c, notes, rows.Err()
}
// HasVerifiedConversion reports whether the CRM student is backed by a
// confirmed assigned application or an approved (verified) external admission.
func (r *Repository) HasVerifiedConversion(ctx context.Context, tx pgx.Tx, guideID, id string) (bool, error) {
	var ok bool
	err := tx.QueryRow(ctx, `SELECT
		EXISTS (
			SELECT 1 FROM crm.crm_students cs
			JOIN admissions.applications a ON a.id = cs.active_application_id
			WHERE cs.id = $1 AND cs.guide_id = $2 AND a.status::text = 'confirmed'
		) OR EXISTS (
			SELECT 1 FROM crm.crm_students cs
			JOIN platform.users u ON u.id = cs.student_id
			JOIN crm.guide_external_admissions gea ON gea.guide_id = cs.guide_id
			WHERE cs.id = $1 AND cs.guide_id = $2
			  AND gea.status = 'verified' AND gea.student_mobile = u.mobile
		)`, id, guideID).Scan(&ok)
	if err != nil {
		return false, err
	}
	return ok, nil
}

func (r *Repository) SetStage(ctx context.Context, tx pgx.Tx, guideID, id, stage, email, followUpAt, followUpReason string) (*CRMStudent, error) {
	var old string
	if err := tx.QueryRow(ctx, `SELECT stage::text FROM crm.crm_students WHERE id=$1 AND guide_id=$2 FOR UPDATE`, id, guideID).Scan(&old); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	if _, err := tx.Exec(ctx, `UPDATE crm.crm_students SET stage=$3,next_follow_up_at=NULLIF($4::text,'')::timestamptz,next_follow_up_reason=CASE WHEN $4::text='' THEN '' ELSE $5::text END,last_activity_at=now() WHERE id=$1 AND guide_id=$2`, id, guideID, stage, followUpAt, followUpReason); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `INSERT INTO crm.crm_stage_log(crm_student_id,from_stage,to_stage,changed_by) VALUES($1,$2,$3,$4)`, id, old, stage, email); err != nil {
		return nil, err
	}
	c, _, err := r.CRMStudent(ctx, tx, guideID, id)
	return c, err
}
func (r *Repository) SetFollowUp(ctx context.Context, tx pgx.Tx, guideID, id, followUpAt, reason string) (*CRMStudent, error) {
	tag, err := tx.Exec(ctx, `UPDATE crm.crm_students SET next_follow_up_at=NULLIF($3::text,'')::timestamptz,next_follow_up_reason=CASE WHEN $3::text='' THEN '' ELSE $4::text END WHERE id=$1 AND guide_id=$2`, id, guideID, followUpAt, reason)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrNotFound
	}
	c, _, err := r.CRMStudent(ctx, tx, guideID, id)
	return c, err
}
func (r *Repository) AddNote(ctx context.Context, tx pgx.Tx, guideID, id, email, kind, text string) (*CRMNote, error) {
	var n CRMNote
	err := tx.QueryRow(ctx, `INSERT INTO crm.crm_notes(crm_student_id,author_email,kind,text) SELECT id,$3,$4,$5 FROM crm.crm_students WHERE id=$1 AND guide_id=$2 RETURNING id::text,author_email,kind,text,created_at::text`, id, guideID, email, kind, text).Scan(&n.ID, &n.AuthorEmail, &n.Kind, &n.Text, &n.CreatedAt)
	if err != nil {
		return nil, err
	}
	_, err = tx.Exec(ctx, `UPDATE crm.crm_students SET notes_count=notes_count+1,last_activity_at=now() WHERE id=$1 AND guide_id=$2`, id, guideID)
	return &n, err
}
func (r *Repository) Timeline(ctx context.Context, tx pgx.Tx, guideID, id string) ([]CRMTimelineEntry, error) {
	var one int
	if err := tx.QueryRow(ctx, `SELECT 1 FROM crm.crm_students WHERE id=$1 AND guide_id=$2`, id, guideID).Scan(&one); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	rows, err := tx.Query(ctx, `SELECT t.id,t.kind,t.label,t.detail,t.at::text FROM (SELECT n.id::text AS id,n.kind AS kind,CASE WHEN n.kind='call' THEN 'Call logged' ELSE 'Note added' END AS label,n.text AS detail,n.created_at AS at FROM crm.crm_notes n WHERE n.crm_student_id=$1 UNION ALL SELECT s.id::text,'stage',CASE WHEN s.to_stage IN ('won','lost') THEN 'Marked '||s.to_stage::text ELSE 'Moved to '||replace(s.to_stage::text,'_',' ') END,CASE WHEN s.from_stage IS NULL THEN '' ELSE 'From '||replace(s.from_stage::text,'_',' ') END,s.created_at FROM crm.crm_stage_log s WHERE s.crm_student_id=$1 UNION ALL SELECT a.id::text||'-created','application','Application started',COALESCE(a.app_number,''),a.created_at FROM admissions.applications a JOIN crm.crm_students cs ON cs.active_application_id=a.id WHERE cs.id=$1 AND cs.guide_id=$2 UNION ALL SELECT a.id::text||'-updated','application','Application '||replace(a.status::text,'_',' '),COALESCE(a.app_number,''),a.updated_at FROM admissions.applications a JOIN crm.crm_students cs ON cs.active_application_id=a.id WHERE cs.id=$1 AND cs.guide_id=$2 AND a.updated_at > a.created_at + interval '1 second') t ORDER BY t.at DESC LIMIT 100`, id, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CRMTimelineEntry{}
	for rows.Next() {
		var e CRMTimelineEntry
		if err := rows.Scan(&e.ID, &e.Kind, &e.Label, &e.Detail, &e.At); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (r *Repository) StudentDashboard(ctx context.Context, tx pgx.Tx, studentID string) (*StudentGuideDashboard, error) {
	reqs, err := r.ListRequests(ctx, tx, studentID, false)
	if err != nil {
		return nil, err
	}
	d := &StudentGuideDashboard{Requests: reqs}
	var c CRMStudent
	err = tx.QueryRow(ctx, `SELECT cs.id::text,cs.guide_id::text,g.display_name,cs.student_id::text,cs.student_name,cs.student_email,COALESCE(cs.request_id::text,''),COALESCE(cs.active_application_id::text,''),COALESCE(a.app_number,''),cs.stage::text,cs.notes_count,COALESCE(ag.granted AND (ag.expires_at IS NULL OR ag.expires_at > now()),false),COALESCE(ag.expires_at::text,''),cs.last_activity_at::text,cs.created_at::text FROM crm.crm_students cs JOIN crm.guide_profiles g ON g.user_id=cs.guide_id LEFT JOIN crm.access_grants ag ON ag.student_id=cs.student_id AND ag.guide_id=cs.guide_id LEFT JOIN admissions.applications a ON a.id=cs.active_application_id WHERE cs.student_id=$1 ORDER BY cs.created_at DESC LIMIT 1`, studentID).Scan(&c.ID, &c.GuideID, &c.GuideName, &c.StudentID, &c.StudentName, &c.StudentEmail, &c.RequestID, &c.ActiveApplicationID, &c.ActiveApplicationNumber, &c.Stage, &c.NotesCount, &c.AccessGranted, &c.AccessExpiresAt, &c.LastActivityAt, &c.CreatedAt)
	if err == nil {
		d.Enrollment = &c
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	return d, nil
}

// accessWindow is the Assist Access lifetime (V4.0 §05): a student grant lets a
// guide work the case for seven days, then the grant lapses on its own.
const accessWindow = "7 days"

func (r *Repository) SetAccess(ctx context.Context, tx pgx.Tx, studentID, guideID string, grant bool) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO crm.access_grants(student_id,guide_id,granted,granted_at,expires_at,revoked_at)
		VALUES($1,$2,$3,now(),
		       CASE WHEN $3 THEN now() + $4::interval ELSE NULL END,
		       CASE WHEN $3 THEN NULL ELSE now() END)
		ON CONFLICT(student_id,guide_id) DO UPDATE SET
			granted = EXCLUDED.granted,
			granted_at = CASE WHEN EXCLUDED.granted THEN now() ELSE crm.access_grants.granted_at END,
			expires_at = CASE WHEN EXCLUDED.granted THEN now() + $4::interval ELSE crm.access_grants.expires_at END,
			revoked_at = CASE WHEN EXCLUDED.granted THEN NULL ELSE now() END`,
		studentID, guideID, grant, accessWindow)
	return err
}
func (r *Repository) GuideProfileJSON(ctx context.Context, tx pgx.Tx, studentID string) (json.RawMessage, error) {
	var b []byte
	err := tx.QueryRow(ctx, `SELECT crm.fn_guide_student_profile($1)`, studentID).Scan(&b)
	return b, err
}
func (r *Repository) UpdateStudentProfile(ctx context.Context, tx pgx.Tx, studentID, section string, data json.RawMessage) error {
	// string, never []byte: QueryExecModeExec encodes []byte as bytea and
	// $3::jsonb rejects it (SQLSTATE 22P02). See docs/server-architecture.md §5.19.
	_, err := tx.Exec(ctx, `SELECT crm.fn_guide_update_student_profile($1,$2,$3::jsonb)`, studentID, section, string(data))
	return err
}
func (r *Repository) UpsertDraft(ctx context.Context, tx pgx.Tx, studentID string, in ActAsDraftInput) (string, error) {
	var id string
	data := in.Data
	if len(data) == 0 {
		data = json.RawMessage(`{}`)
	}
	// string, never []byte — see UpdateStudentProfile above.
	err := tx.QueryRow(ctx, `SELECT crm.fn_guide_upsert_application_draft($1,$2,$3,$4,$5::jsonb)::text`, studentID, in.CollegeID, in.CourseID, in.Step, string(data)).Scan(&id)
	return id, err
}
func (r *Repository) Draft(ctx context.Context, tx pgx.Tx, studentID, draftID string) (*ActAsDraft, error) {
	var d ActAsDraft
	var data []byte
	err := tx.QueryRow(ctx, `SELECT id::text,student_id::text,college_id::text,course_id::text,step,data FROM crm.fn_guide_application_draft($1,$2)`, studentID, draftID).Scan(&d.ID, &d.StudentID, &d.CollegeID, &d.CourseID, &d.Step, &data)
	d.Data = data
	return &d, err
}
func (r *Repository) NotifyPayment(ctx context.Context, tx pgx.Tx, guideID, crmID, appID string) (string, error) {
	var email, number, college, resolvedID string
	err := tx.QueryRow(ctx, `SELECT cs.student_email,a.id::text,a.app_number,c.name FROM crm.crm_students cs JOIN admissions.applications a ON a.id=COALESCE(NULLIF($3,'')::uuid,cs.active_application_id) AND a.student_id=cs.student_id JOIN catalog.colleges c ON c.id=a.college_id WHERE cs.id=$1 AND cs.guide_id=$2`, crmID, guideID, appID).Scan(&email, &resolvedID, &number, &college)
	if err != nil {
		return "", err
	}
	if _, err = tx.Exec(ctx, `UPDATE crm.crm_students SET active_application_id=$3 WHERE id=$1 AND guide_id=$2`, crmID, guideID, resolvedID); err != nil {
		return "", err
	}
	text := fmt.Sprintf("Your guide completed application %s for %s — review and pay to lock your seat.", number, college)
	if err = notify.Insert(ctx, tx, email, notify.EventGuidePaymentRequested, text); err != nil {
		return "", err
	}
	return email, nil
}
func (r *Repository) LockCRMForPaidApplication(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) ([]string, error) {
	rows, err := tx.Query(ctx, `SELECT guide_id::text FROM crm.fn_payment_lock_application($1,$2)`, studentEmail, applicationID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	guideIDs := []string{}
	for rows.Next() {
		var guideID string
		if err := rows.Scan(&guideID); err != nil {
			return nil, err
		}
		guideIDs = append(guideIDs, guideID)
	}
	return guideIDs, rows.Err()
}

func (r *Repository) SubmitApplication(ctx context.Context, tx pgx.Tx, studentID string, in ActAsSubmitInput) (*ActAsSubmission, error) {
	var out ActAsSubmission
	data := in.FormData
	if len(data) == 0 {
		data = json.RawMessage(`{}`)
	}
	// string, never []byte — see UpdateStudentProfile above.
	err := tx.QueryRow(ctx, `SELECT application_id::text,app_number FROM crm.fn_guide_submit_application($1,$2,$3::jsonb)`, studentID, in.DraftID, string(data)).Scan(&out.ApplicationID, &out.AppNumber)
	return &out, err
}

func (r *Repository) InsertReview(ctx context.Context, tx pgx.Tx, studentID, guideID string, in ReviewInput) (*GuideReview, error) {
	var review GuideReview
	err := tx.QueryRow(ctx, `INSERT INTO crm.guide_reviews(guide_id,student_id,request_id,rating,comment) SELECT $2,$1,r.id,$4,$5 FROM crm.guidance_requests r WHERE r.id=$3 AND r.student_id=$1 AND r.guide_id=$2 AND r.status='completed' RETURNING id::text,guide_id::text,student_id::text,request_id::text,rating,comment,created_at::text`, studentID, guideID, in.RequestID, in.Rating, in.Comment).Scan(&review.ID, &review.GuideID, &review.StudentID, &review.RequestID, &review.Rating, &review.Comment, &review.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrConflict
	}
	return &review, err
}
func (r *Repository) RecalcRating(ctx context.Context, tx pgx.Tx, guideID string) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_recalc_guide_rating($1)`, guideID)
	return err
}
func (r *Repository) ListReviews(ctx context.Context, tx pgx.Tx, guideID string, limit int) ([]GuideReview, error) {
	rows, err := tx.Query(ctx, `SELECT r.id::text,r.guide_id::text,r.student_id::text,COALESCE(u.name,'Student'),r.request_id::text,r.rating,r.comment,r.created_at::text FROM crm.guide_reviews r LEFT JOIN platform.users u ON u.id=r.student_id WHERE r.guide_id=$1 ORDER BY r.created_at DESC LIMIT $2`, guideID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	reviews := []GuideReview{}
	for rows.Next() {
		var review GuideReview
		if err := rows.Scan(&review.ID, &review.GuideID, &review.StudentID, &review.StudentName, &review.RequestID, &review.Rating, &review.Comment, &review.CreatedAt); err != nil {
			return nil, err
		}
		reviews = append(reviews, review)
	}
	return reviews, rows.Err()
}
