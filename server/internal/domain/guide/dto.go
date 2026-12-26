package guide

import "encoding/json"

type LeadEventRequest struct {
	CollegeID string `json:"college_id"`
	CourseID  string `json:"course_id"`
	Source    string `json:"source"`
}
type ContactRequest struct {
	Kind string `json:"kind"`
}
type TopUpRequest struct {
	Credits int `json:"credits"`
}
type GuideProfilePatch struct {
	Headline           *string   `json:"headline,omitempty"`
	Specialties        *[]string `json:"specialties,omitempty"`
	Regions            *[]string `json:"regions,omitempty"`
	Languages          *[]string `json:"languages,omitempty"`
	ExperienceYears    *int      `json:"experience_years,omitempty"`
	GuidanceFeeDefault *int      `json:"guidance_fee_default,omitempty"`
	LeadTierPref       *string   `json:"lead_tier_pref,omitempty"`
}
type GuidanceRequestInput struct {
	CollegeID   string `json:"college_id"`
	StudentNote string `json:"student_note"`
	// GuideID is the optional student-selected guide (Priority Exclusive
	// tier, ₹2,000). Empty broadcasts the request to every eligible guide
	// (Standard tier, ₹500).
	GuideID string `json:"guide_id,omitempty"`
	// Consent confirms the student agrees their free request is shared with
	// the named recipient (STU-EXPLORE-HELP). Required to create a request.
	Consent bool `json:"consent"`
}
type DecisionInput struct {
	GuideNote string `json:"guide_note"`
}
type StageInput struct {
	Stage          string `json:"stage"`
	NextFollowUpAt string `json:"next_follow_up_at,omitempty"`
	Reason         string `json:"reason,omitempty"`
}
type FollowUpInput struct {
	NextFollowUpAt string `json:"next_follow_up_at"`
	Reason         string `json:"reason"`
}
type NoteInput struct {
	Text string `json:"text"`
	Kind string `json:"kind,omitempty"`
}
type AccessInput struct {
	Grant bool `json:"grant"`
}
type ActAsProfileInput struct {
	Section string          `json:"section"`
	Data    json.RawMessage `json:"data"`
}
type ActAsDraftInput struct {
	CollegeID string          `json:"college_id"`
	CourseID  string          `json:"course_id"`
	Step      int             `json:"step"`
	Data      json.RawMessage `json:"data"`
}
type NotifyPaymentInput struct {
	ApplicationID string `json:"application_id"`
}
type ActAsSubmitInput struct {
	DraftID  string          `json:"draft_id"`
	FormData json.RawMessage `json:"form_data"`
}
type EligibilityInput struct {
	CollegeID string `json:"college_id"`
	CourseID  string `json:"course_id"`
}
type ReviewInput struct {
	RequestID string `json:"request_id"`
	Rating    int    `json:"rating"`
	Comment   string `json:"comment"`
}

// LandingRequestInput is the anonymous "Ask a Guide" landing capture payload.
// Website is a hidden honeypot: any non-empty value means a bot and is treated
// as a success without persisting anything. CollegeID is optional (the landing
// band has no college context).
type LandingRequestInput struct {
	Mobile    string `json:"mobile"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Message   string `json:"message"`
	CollegeID string `json:"college_id"`
	Website   string `json:"website"`
	// EmailVerificationToken is the short-lived, HMAC-signed proof that the
	// visitor proved the email via /api/auth/email/verify/* (user-directed
	// 2026-10-13). Verified server-side in the handler; never trusted as a
	// client-side boolean.
	EmailVerificationToken string `json:"emailVerificationToken,omitempty"`
}
