// Package guide implements the Consultant (Student Guide) platform described
// in ARCHITECTURE.md §14 and docs/server-architecture.md §5.12.
package guide

import "encoding/json"

type GuideProfile struct {
	UserID             string        `json:"user_id"`
	DisplayName        string        `json:"display_name"`
	Headline           string        `json:"headline"`
	Specialties        []string      `json:"specialties"`
	Regions            []string      `json:"regions"`
	Languages          []string      `json:"languages"`
	ExperienceYears    int           `json:"experience_years"`
	RatingAvg          float64       `json:"rating_avg"`
	RatingCount        int           `json:"rating_count"`
	Verified           bool          `json:"verified"`
	GuidanceFeeDefault int           `json:"guidance_fee_default"`
	LeadTierPref       string        `json:"lead_tier_pref"`
	Reviews            []GuideReview `json:"reviews,omitempty"`
}

type Lead struct {
	ID                string `json:"id"`
	StudentID         string `json:"student_id,omitempty"`
	StudentName       string `json:"student_name"`
	MaskedMobile      string `json:"masked_mobile"`
	StudentCity       string `json:"student_city"`
	StudentEmail      string `json:"student_email,omitempty"`
	CollegeID         string `json:"college_id"`
	CollegeName       string `json:"college_name"`
	CourseID          string `json:"course_id,omitempty"`
	CourseName        string `json:"course_name,omitempty"`
	Source            string `json:"source"`
	Tier              string `json:"tier"`
	Status            string `json:"status"`
	PriceCredits      int    `json:"price_credits"`
	GuidanceRequestID string `json:"guidance_request_id,omitempty"`
	ContactRevealed   bool   `json:"contact_revealed,omitempty"`
	AnnouncedAt       string `json:"announced_at"`
	ExpiresAt         string `json:"expires_at"`
}

type GuideReview struct {
	ID          string `json:"id"`
	GuideID     string `json:"guide_id"`
	StudentID   string `json:"student_id"`
	StudentName string `json:"student_name"`
	RequestID   string `json:"request_id"`
	Rating      int    `json:"rating"`
	Comment     string `json:"comment"`
	CreatedAt   string `json:"created_at"`
}

type GuidanceRequest struct {
	ID              string `json:"id"`
	StudentID       string `json:"student_id"`
	StudentName     string `json:"student_name"`
	StudentEmail    string `json:"student_email,omitempty"`
	StudentMobile   string `json:"student_mobile,omitempty"`
	GuideID         string `json:"guide_id,omitempty"`
	GuideName       string `json:"guide_name,omitempty"`
	SelectedGuideID string `json:"selected_guide_id,omitempty"`
	CollegeID       string `json:"college_id,omitempty"`
	CollegeName     string `json:"college_name,omitempty"`
	FeeCredits      int    `json:"fee_credits"`
	Status          string `json:"status"`
	StudentNote     string `json:"student_note"`
	GuideNote       string `json:"guide_note"`
	CreatedAt       string `json:"created_at"`
	DecidedAt       string `json:"decided_at,omitempty"`
	ClaimedAt       string `json:"claimed_at,omitempty"`
}

// PilotPolicy is the guide-facing view of the platform Pilot Programme:
// whether the window is open, when it ends, and how many standard leads per
// month are free inside it. No monthly subscription exists.
type PilotPolicy struct {
	Active         bool   `json:"active"`
	EndsAt         string `json:"pilot_ends_at,omitempty"`
	FreeLeadsLimit int    `json:"free_leads_limit"`
}

// LandingCapture is the result of an anonymous landing capture. Created is
// false when an unbound request for the same mobile+college already existed
// (the popup submit is idempotent). LeadID is empty for a honeypot no-op.
type LandingCapture struct {
	RequestID string `json:"request_id"`
	LeadID    string `json:"-"`
	Created   bool   `json:"created"`
}

type CRMStudent struct {
	ID                      string `json:"id"`
	GuideID                 string `json:"guide_id"`
	GuideName               string `json:"guide_name,omitempty"`
	StudentID               string `json:"student_id"`
	StudentName             string `json:"student_name"`
	StudentEmail            string `json:"student_email"`
	RequestID               string `json:"request_id,omitempty"`
	ActiveApplicationID     string `json:"active_application_id,omitempty"`
	ActiveApplicationNumber string `json:"active_application_number,omitempty"`
	Stage                   string `json:"stage"`
	NotesCount              int    `json:"notes_count"`
	AccessGranted           bool   `json:"access_granted"`
	AccessExpiresAt         string `json:"access_expires_at,omitempty"`
	LastActivityAt          string `json:"last_activity_at"`
	NextFollowUpAt          string `json:"next_follow_up_at,omitempty"`
	NextFollowUpReason      string `json:"next_follow_up_reason"`
	Bucket                  string `json:"bucket"`
	LastEvent               string `json:"last_event"`
	LastEventAt             string `json:"last_event_at,omitempty"`
	CreatedAt               string `json:"created_at"`
}

type CRMNote struct {
	ID          string `json:"id"`
	AuthorEmail string `json:"author_email"`
	Kind        string `json:"kind"`
	Text        string `json:"text"`
	CreatedAt   string `json:"created_at"`
}

type CRMTimelineEntry struct {
	ID     string `json:"id"`
	Kind   string `json:"kind"`
	Label  string `json:"label"`
	Detail string `json:"detail,omitempty"`
	At     string `json:"at"`
}

type StudentGuideDashboard struct {
	Enrollment *CRMStudent       `json:"enrollment,omitempty"`
	Requests   []GuidanceRequest `json:"requests"`
}

type ActAsDraft struct {
	ID        string          `json:"id"`
	StudentID string          `json:"student_id"`
	CollegeID string          `json:"college_id"`
	CourseID  string          `json:"course_id"`
	Step      int             `json:"step"`
	Data      json.RawMessage `json:"data"`
}

type ActAsSubmission struct {
	ApplicationID string `json:"application_id"`
	AppNumber     string `json:"app_number"`
}

// AcquireResult is returned after a successful lead acquisition. Email is only
// exposed for guidance leads (the consultant is assigned the request and
// immediately receives the student's email); browsing leads keep email hidden.
type AcquireResult struct {
	Balance           int    `json:"balance"`
	StudentEmail      string `json:"student_email,omitempty"`
	GuidanceRequestID string `json:"guidance_request_id,omitempty"`
}
