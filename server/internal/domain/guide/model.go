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
	ExperienceYears    int           `json:"experience_years"`
	RatingAvg          float64       `json:"rating_avg"`
	RatingCount        int           `json:"rating_count"`
	Verified           bool          `json:"verified"`
	GuidanceFeeDefault int           `json:"guidance_fee_default"`
	LeadTierPref       string        `json:"lead_tier_pref"`
	Reviews            []GuideReview `json:"reviews,omitempty"`
}

type Lead struct {
	ID              string `json:"id"`
	StudentID       string `json:"student_id,omitempty"`
	StudentName     string `json:"student_name"`
	MaskedMobile    string `json:"masked_mobile"`
	StudentCity     string `json:"student_city"`
	StudentEmail    string `json:"student_email,omitempty"`
	CollegeID       string `json:"college_id"`
	CollegeName     string `json:"college_name"`
	CourseID        string `json:"course_id,omitempty"`
	CourseName      string `json:"course_name,omitempty"`
	Source          string `json:"source"`
	Tier            string `json:"tier"`
	Status          string `json:"status"`
	PriceCredits    int    `json:"price_credits"`
	ContactRevealed bool   `json:"contact_revealed,omitempty"`
	AnnouncedAt     string `json:"announced_at"`
	ExpiresAt       string `json:"expires_at"`
}

type WalletTxn struct {
	ID           string `json:"id"`
	Kind         string `json:"kind"`
	Amount       int    `json:"amount"`
	BalanceAfter int    `json:"balance_after"`
	RefType      string `json:"ref_type"`
	RefID        string `json:"ref_id,omitempty"`
	Note         string `json:"note"`
	CreatedAt    string `json:"created_at"`
}

type Wallet struct {
	Balance int          `json:"balance"`
	Txns    []WalletTxn  `json:"txns"`
	Holds   []CreditHold `json:"holds"`
}

type CreditHold struct {
	ID        string `json:"id"`
	StudentID string `json:"student_id"`
	GuideID   string `json:"guide_id"`
	RequestID string `json:"request_id"`
	Amount    int    `json:"amount"`
	Status    string `json:"status"`
	CreatedAt string `json:"created_at"`
	SettledAt string `json:"settled_at,omitempty"`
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
	ID           string `json:"id"`
	StudentID    string `json:"student_id"`
	StudentName  string `json:"student_name"`
	StudentEmail string `json:"student_email,omitempty"`
	GuideID      string `json:"guide_id"`
	GuideName    string `json:"guide_name"`
	CollegeID    string `json:"college_id,omitempty"`
	CollegeName  string `json:"college_name,omitempty"`
	FeeCredits   int    `json:"fee_credits"`
	Status       string `json:"status"`
	StudentNote  string `json:"student_note"`
	GuideNote    string `json:"guide_note"`
	CreatedAt    string `json:"created_at"`
	DecidedAt    string `json:"decided_at,omitempty"`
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
	LastActivityAt          string `json:"last_activity_at"`
	CreatedAt               string `json:"created_at"`
}

type CRMNote struct {
	ID          string `json:"id"`
	AuthorEmail string `json:"author_email"`
	Text        string `json:"text"`
	CreatedAt   string `json:"created_at"`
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
