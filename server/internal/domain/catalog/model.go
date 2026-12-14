// Package catalog implements the catalog domain (14 tables: colleges, photos, courses, fees, reviews, and college sub-profiles).
// server-architecture.md §5.2.
package catalog

import "time"

// College mirrors catalog.colleges + extension tables.
type College struct {
	ID              string `json:"id"`
	SEOSlug         string `json:"seo_slug"`
	CollegeCode     string `json:"college_code"`
	Name            string `json:"name"`
	ShortName       string `json:"short_name"`
	City            string `json:"city"`
	State           string `json:"state"`
	Ownership       string `json:"ownership"`
	InstitutionType string `json:"institution_type"`
	PartnerStatus   string `json:"partner_status"`
	// V4.0 §13 (migration 097): verified_partner | information_listing, and the
	// generated public-visibility flag both listing types share.
	ListingType  string   `json:"listing_type"`
	IsPublished  bool     `json:"is_published"`
	Rating       float64  `json:"rating"`
	ReviewsCount int      `json:"reviews_count"`
	Score        int      `json:"score"`
	Sponsored    bool     `json:"sponsored"`
	MinTuition   *float64 `json:"min_tuition,omitempty"`
}

// Course mirrors catalog.courses.
type Course struct {
	ID             string `json:"id"`
	CollegeID      string `json:"college_id"`
	Name           string `json:"name"`
	Degree         string `json:"degree"`
	Duration       int    `json:"duration"`
	AdmissionOpen  bool   `json:"admission_open"`
	SeatsTotal     int    `json:"seats_total"`
	SeatsRemaining int    `json:"seats_remaining"`
	Archived       bool   `json:"archived"`
}

// Review mirrors catalog.reviews.
type Review struct {
	ID              string `json:"id"`
	CollegeID       string `json:"college_id"`
	StudentEmail    string `json:"student_email"`
	Status          string `json:"status"`
	RatingOverall   int    `json:"rating_overall"`
	Text            string `json:"text"`
	CollegeResponse string `json:"college_response,omitempty"`
}

// ═══════════ College detail (single-college profile) ═══════════
// CollegeDetail is the full read-side profile of one college, assembled from
// catalog.colleges plus every optional extension table. Mirrors the reference's
// read-side CollegeProfile (aarvethu-app-v8.html) and the 15 data tabs.
// Optional 1:1 extension tables may be absent — missing rows yield zero/empty
// values (nil pointers omitted, empty slices/strings returned), never a 404.
type CollegeDetail struct {
	ID              string `json:"id"`
	SEOSlug         string `json:"seo_slug"`
	CollegeCode     string `json:"college_code"`
	Name            string `json:"name"`
	ShortName       string `json:"short_name"`
	InstitutionType string `json:"institution_type"`
	Ownership       string `json:"ownership"`
	State           string `json:"state"`
	City            string `json:"city"`
	District        string `json:"district"`
	Locality        string `json:"locality"`
	Pin             string `json:"pin"`
	Address         string `json:"address"`
	Website         string `json:"website"`
	OfficialEmail   string `json:"official_email"`
	OfficialPhone   string `json:"official_phone"`
	AltPhone        string `json:"alt_phone"`
	EstablishedYear *int   `json:"established_year,omitempty"`
	PartnerStatus   string `json:"partner_status"`
	// V4.0 §13 (migration 097): the profile's listing type and public flag.
	// An information_listing renders guidance only — no online admission CTA.
	ListingType  string   `json:"listing_type"`
	IsPublished  bool     `json:"is_published"`
	Rating       float64  `json:"rating"`
	ReviewsCount int      `json:"reviews_count"`
	Score        int      `json:"score"`
	Sponsored    bool     `json:"sponsored"`
	MinTuition   *float64 `json:"min_tuition,omitempty"`
	// ProfileCompletion is the stored catalog.colleges.completion_percent
	// (migration 063). It is the single source the % bar, the AARVETHU score's
	// completeness component and the 100% visibility gate all read. Kept out of
	// the public JSON: the portal exposes it through the completion payload.
	ProfileCompletion int            `json:"-"`
	StartupFlags      map[string]any `json:"startup_flags"`
	CareerFlags       map[string]any `json:"career_flags"`
	IndustryFlags     map[string]any `json:"industry_flags"`
	PanoramaScenes    []string       `json:"panorama_scenes"`
	Scholarships      string         `json:"scholarships"`
	CorrectionNote    string         `json:"correction_note"`
	// SuspendReason is set by the AARVETHU Score auto-suspension ladder; shown
	// on the college's own suspended banner (migration 052).
	SuspendReason string `json:"suspend_reason,omitempty"`

	// Phase C public social-proof aggregates (migration 023 fn).
	Applications30d int  `json:"applications_30d"`
	Views30d        int  `json:"views_30d"`
	CoursesCount    int  `json:"courses_count"`
	HasOpenDrive    bool `json:"has_open_drive"`

	// Profile content (migration 031 + 032): image-ditto profile-tab rebuild.
	Description   string `json:"description"`
	StudentsCount *int   `json:"students_count,omitempty"`
	LinkedInURL   string `json:"linkedin_url"`
	TwitterURL    string `json:"twitter_url"`
	InstagramURL  string `json:"instagram_url"`
	YouTubeURL    string `json:"youtube_url"`
	FacebookURL   string `json:"facebook_url"`
	// ImageURL is the R2 object key of the uploaded building photo (migration
	// 032). Empty when the college has not uploaded one yet (empty state).
	ImageURL  string         `json:"image_url"`
	LogoURL   string         `json:"logo_url"`
	UpdatedAt time.Time      `json:"updated_at"`
	Photos    []CollegePhoto `json:"photos"`

	// Campus 360° (migration 114). StreetViewEmbedURL is a validated Google
	// Maps Embed URL; the pano id and coordinates are the key-based fallback
	// the client renders with NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY. All optional —
	// when empty the public profile hides the 360° tab.
	StreetViewEmbedURL string   `json:"street_view_embed_url"`
	StreetViewPanoID   string   `json:"street_view_pano_id"`
	StreetViewHeading  int      `json:"street_view_heading"`
	StreetViewPitch    int      `json:"street_view_pitch"`
	CampusLatitude     *float64 `json:"campus_latitude,omitempty"`
	CampusLongitude    *float64 `json:"campus_longitude,omitempty"`

	Legal          *CollegeLegal          `json:"legal,omitempty"`
	Representative *CollegeRepresentative `json:"representative,omitempty"`
	BankDetails    *CollegeBankDetails    `json:"bank_details,omitempty"`
	Infra          *CollegeInfra          `json:"infra,omitempty"`
	Admission      *CollegeAdmission      `json:"admission,omitempty"`
	Placement      *CollegePlacement      `json:"placement,omitempty"`
	Hostel         *CollegeHostel         `json:"hostel,omitempty"`
	Food           *CollegeFood           `json:"food,omitempty"`
	Courses        []CourseDetail         `json:"courses"`
	Reviews        []ReviewDetail         `json:"reviews"`
}

type CollegePhoto struct {
	ID        string `json:"id"`
	ObjectKey string `json:"url"`
	Position  int    `json:"position"`
}

// CollegeLegal mirrors catalog.college_legal.
type CollegeLegal struct {
	Aishe             string `json:"aishe"`
	UGC               string `json:"ugc"`
	AICTE             string `json:"aicte"`
	NAAC              string `json:"naac"`
	NBA               string `json:"nba"`
	NIRF              string `json:"nirf"`
	AffiliationNumber string `json:"affiliation_number"`
	Validity          string `json:"validity"`
}

// CollegeRepresentative mirrors catalog.college_representative.
type CollegeRepresentative struct {
	Name        string `json:"name"`
	Designation string `json:"designation"`
	Email       string `json:"email"`
	Mobile      string `json:"mobile"`
	Department  string `json:"department"`
}

// CollegeBankDetails mirrors catalog.college_bank_details.
type CollegeBankDetails struct {
	AccountName   string `json:"account_name"`
	AccountNumber string `json:"account_number"`
	IFSC          string `json:"ifsc"`
}

// CollegeInfra mirrors catalog.college_infra.
type CollegeInfra struct {
	CampusArea    string `json:"campus_area"`
	Buildings     *int   `json:"buildings,omitempty"`
	Classrooms    *int   `json:"classrooms,omitempty"`
	Labs          *int   `json:"labs,omitempty"`
	Library       bool   `json:"library"`
	HostelBoys    bool   `json:"hostel_boys"`
	HostelGirls   bool   `json:"hostel_girls"`
	Cafeteria     bool   `json:"cafeteria"`
	Sports        bool   `json:"sports"`
	Gym           bool   `json:"gym"`
	Auditorium    bool   `json:"auditorium"`
	Medical       bool   `json:"medical"`
	Transport     bool   `json:"transport"`
	Wifi          bool   `json:"wifi"`
	Accessibility bool   `json:"accessibility"`
	Parking       bool   `json:"parking"`
}

// CollegeAdmission mirrors catalog.college_admission.
type CollegeAdmission struct {
	Eligibility               string   `json:"eligibility"`
	EntranceExam              string   `json:"entrance_exam"`
	MeritCriteria             string   `json:"merit_criteria"`
	Cutoff                    string   `json:"cutoff"`
	Counselling               string   `json:"counselling"`
	RequiredDocuments         string   `json:"required_documents"`
	ApplicationFee            *float64 `json:"application_fee,omitempty"`
	AdmissionFee              *float64 `json:"admission_fee,omitempty"`
	SelectionProcess          string   `json:"selection_process"`
	Interview                 string   `json:"interview"`
	Deadline                  string   `json:"deadline"`
	RefundCancellation        string   `json:"refund_cancellation"`
	AdmissionCancellationDays *int     `json:"admission_cancellation_days,omitempty"`
}

// CollegePlacement mirrors catalog.college_placement.
type CollegePlacement struct {
	Percentage                  float64  `json:"percentage"`
	AvgPackage                  *float64 `json:"avg_package,omitempty"`
	MedianPackage               *float64 `json:"median_package,omitempty"`
	HighestPackage              *float64 `json:"highest_package,omitempty"`
	LowestPackage               *float64 `json:"lowest_package,omitempty"`
	StudentsPlaced              *int     `json:"students_placed,omitempty"`
	Recruiters                  []string `json:"recruiters"`
	Year                        string   `json:"year"`
	TrainingMockInterviews      bool     `json:"training_mock_interviews"`
	TrainingResumeSupport       bool     `json:"training_resume_support"`
	TrainingAptitude            bool     `json:"training_aptitude"`
	TrainingSoftSkills          bool     `json:"training_soft_skills"`
	TrainingIndustryInteraction bool     `json:"training_industry_interaction"`
}

// CollegeHostel mirrors catalog.college_hostel.
type CollegeHostel struct {
	BoysAvailable        bool     `json:"boys_available"`
	BoysCapacity         *int     `json:"boys_capacity,omitempty"`
	BoysRoomTypes        []string `json:"boys_room_types"`
	GirlsAvailable       bool     `json:"girls_available"`
	GirlsCapacity        *int     `json:"girls_capacity,omitempty"`
	GirlsRoomTypes       []string `json:"girls_room_types"`
	Fee                  *float64 `json:"fee,omitempty"`
	Deposit              *float64 `json:"deposit,omitempty"`
	MessFee              *float64 `json:"mess_fee,omitempty"`
	Electricity          string   `json:"electricity"`
	Laundry              bool     `json:"laundry"`
	Amenities            []string `json:"amenities"`
	VisitorRules         string   `json:"visitor_rules"`
	Curfew               string   `json:"curfew"`
	DistanceFromAcademic string   `json:"distance_from_academic"`
	LastUpdated          string   `json:"last_updated"`
	VerificationStatus   string   `json:"verification_status"`
}

// CollegeFood mirrors catalog.college_food plus its 7-college_food_menu rows.
type CollegeFood struct {
	Options     []string          `json:"options"`
	LastUpdated string            `json:"last_updated"`
	Menu        []CollegeFoodMenu `json:"menu"`
}

// CollegeFoodMenu mirrors one catalog.college_food_menu row.
type CollegeFoodMenu struct {
	Day       string `json:"day"`
	Breakfast string `json:"breakfast"`
	Lunch     string `json:"lunch"`
	Snacks    string `json:"snacks"`
	Dinner    string `json:"dinner"`
}

// CourseDetail is a catalog.courses row joined with its catalog.course_fees row
// and its catalog.course_definitions row (migration 086).
//
// The identity triple (Degree + Branch + Shortform) is platform-owned: it comes
// from the definition the college picked, never from college-typed text. Name and
// Duration are derived mirrors kept for readers that have not cut over, and
// Department/Specialization are the retired free-text columns — all three are
// deprecated and the next release drops them.
type CourseDetail struct {
	ID                 string `json:"id"`
	CollegeID          string `json:"college_id"`
	CourseCode         string `json:"course_code"`
	CourseDefinitionID string `json:"course_definition_id"`
	Name               string `json:"name"`
	Degree             string `json:"degree"`
	Branch             string `json:"branch"`
	Shortform          string `json:"shortform"`
	Level              string `json:"level"`
	Duration           string `json:"duration"`
	StudyMode          string `json:"study_mode"`
	Eligibility        string `json:"eligibility"`
	Exam               string `json:"exam"`
	AdmissionRoute     string `json:"admission_route"`
	// Department and Specialization are the pre-086 free-text identity columns.
	// Deprecated: read Branch instead. Kept one release so a cached pre-cutover
	// bundle keeps rendering instead of showing a blank line.
	Department     string `json:"department,omitempty"`
	Specialization string `json:"specialization,omitempty"`
	SeatsTotal     int    `json:"seats_total"`
	SeatsRemaining int    `json:"seats_remaining"`
	SeatStatus     string `json:"seat_status"`
	AdmissionOpen  bool   `json:"admission_open"`
	AppStart       string `json:"app_start"`
	AppDeadline    string `json:"app_deadline"`
	CourseStart    string `json:"course_start"`
	Archived       bool   `json:"archived"`
	// Fees is the joined course_fees row (may be the zero value if absent).
	Fees CourseFees `json:"fees"`
}

// CourseFees mirrors catalog.course_fees.
type CourseFees struct {
	Tuition      float64 `json:"tuition"`
	Admission    float64 `json:"admission"`
	Exam         float64 `json:"exam"`
	Hostel       float64 `json:"hostel"`
	Mess         float64 `json:"mess"`
	Other        float64 `json:"other"`
	Total        float64 `json:"total"`
	Installments string  `json:"installments"`
	RefundPolicy string  `json:"refund_policy"`
	Scholarship  string  `json:"scholarship"`
}

// ReviewDetail is a catalog.reviews row with its 8 sub-ratings.
type ReviewDetail struct {
	ID                   string `json:"id"`
	CollegeID            string `json:"college_id"`
	StudentEmail         string `json:"student_email"`
	Status               string `json:"status"`
	RatingAcademics      int    `json:"rating_academics"`
	RatingFaculty        int    `json:"rating_faculty"`
	RatingInfrastructure int    `json:"rating_infrastructure"`
	RatingHostel         int    `json:"rating_hostel"`
	RatingFood           int    `json:"rating_food"`
	RatingPlacement      int    `json:"rating_placement"`
	RatingCampusLife     int    `json:"rating_campus_life"`
	RatingValue          int    `json:"rating_value"`
	Text                 string `json:"text"`
	CollegeResponse      string `json:"college_response,omitempty"`
	Date                 string `json:"date"`
}
