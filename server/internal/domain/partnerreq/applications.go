// applications.go — Wave 2 partner onboarding (migration 145).
//
// Covers the six canonical public flows:
//
//	PUB-APPLY-GUIDE / PUB-APPLY-COLLEGE / PUB-APPLY-LEARNING / PUB-APPLY-CAREER
//	  POST /api/partner-applications
//	PUB-REQ-CORRECT
//	  POST /api/partner-applications/resubmit   (current correction token + email proof)
//	PUB-REQ-ACTIVATE
//	  POST /api/partner-invites/redeem          (current invite token + email proof)
//
// plus the Super-Admin reads and decisions:
//
//	GET   /api/admin/partner-applications
//	GET   /api/admin/partner-applications/{id}
//	POST  /api/admin/partner-applications/{id}/request-correction
//	PATCH /api/admin/partner-applications/{id}
package partnerreq

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/collegeemail"
	"github.com/aarvethu/server/internal/platform/emailverify"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

const (
	correctionTokenTTL = 7 * 24 * time.Hour
	maxPayloadBytes    = 32 << 10
)

// Canonical declaration statements (verbatim from the Wave 2 .feature files).
// Keyed by declaration_version; the version prefix is the track kind.
var canonicalDeclarations = map[string]string{
	"career_v1":   "I am authorised to recruit, will disclose compensation accurately and will charge students no recruitment fees.",
	"college_v1":  "I am authorised to represent this institution and confirm the campus and awarding body are accurate.",
	"guide_v1":    "I am an adult authorised to apply. I will use permitted student details only for requested admission assistance. I will not resell them, charge unauthorised fees or guarantee admission.",
	"learning_v1": "I represent this provider and will describe certification, fees and refund terms accurately.",
}

var websiteRegex = regexp.MustCompile(`^https?://[^\s/$.?#].[^\s]*$`)

// ─── Track payload shapes (unknown keys are rejected) ───────────────────────

type careerPayload struct {
	PartnerType         string   `json:"partner_type"`
	RepresentedEmployer string   `json:"represented_employer"`
	Authority           string   `json:"authority"`
	Industry            string   `json:"industry"`
	IndustryOther       string   `json:"industry_other"`
	Opportunities       []string `json:"opportunities"`
	InternshipMode      string   `json:"internship_mode"`
	JobType             string   `json:"job_type"`
	GraduationYear      *int     `json:"graduation_year"`
	OtherDetails        string   `json:"other_details"`
	WorkMode            string   `json:"work_mode"`
	City                string   `json:"city"`
	State               string   `json:"state"`
	Locations           []string `json:"locations"`
	Functions           []string `json:"functions"`
	FunctionOther       string   `json:"function_other"`
}

type collegePayload struct {
	InstitutionType      string   `json:"institution_type"`
	InstitutionTypeOther string   `json:"institution_type_other"`
	InstitutionName      string   `json:"institution_name"`
	District             string   `json:"district"`
	State                string   `json:"state"`
	CampusName           string   `json:"campus_name"`
	LegalName            string   `json:"legal_name"`
	Website              string   `json:"website"`
	OfficialEmail        string   `json:"official_email"`
	AffiliationType      string   `json:"affiliation_type"`
	AwardingUniversity   string   `json:"awarding_university"`
	AffiliationDetails   string   `json:"affiliation_details"`
	Purpose              []string `json:"purpose"`
	ListingChoice        string   `json:"listing_choice"`
	IntakeYear           *int     `json:"intake_year"`
	ProgrammeAreas       []string `json:"programme_areas"`
	Languages            []string `json:"languages"`
}

type guideLocation struct {
	State    string `json:"state"`
	District string `json:"district"`
}

type guidePayload struct {
	ApplicantType   string          `json:"applicant_type"`
	LegalName       string          `json:"legal_name"`
	WorkEmail       string          `json:"work_email"`
	Role            string          `json:"role"`
	RoleOther       string          `json:"role_other"`
	PersonalEmail   string          `json:"personal_email"`
	Languages       []string        `json:"languages"`
	LocationPairs   []guideLocation `json:"location_pairs"`
	ExperienceYears *json.Number    `json:"experience_years"`
}

type learningPayload struct {
	ProviderType      string   `json:"provider_type"`
	ProviderTypeOther string   `json:"provider_type_other"`
	Categories        []string `json:"categories"`
	CategoryOther     string   `json:"category_other"`
	IssuerType        string   `json:"issuer_type"`
	IssuerName        string   `json:"issuer_name"`
	Subjects          []string `json:"subjects"`
	SubjectOther      string   `json:"subject_other"`
	DeliveryMode      string   `json:"delivery_mode"`
	TrainingState     string   `json:"training_state"`
	TrainingCity      string   `json:"training_city"`
	Venues            []string `json:"venues"`
	FeeModel          string   `json:"fee_model"`
	FeeDetails        string   `json:"fee_details"`
	RefundDetails     string   `json:"refund_details"`
}

// ─── Request / response DTOs ────────────────────────────────────────────────

// ApplicationInput is the POST /api/partner-applications body.
type ApplicationInput struct {
	Kind                   string          `json:"kind"`
	Name                   string          `json:"name"`
	Email                  string          `json:"email"`
	Phone                  string          `json:"phone"`
	Org                    string          `json:"org"`
	Website                string          `json:"website"`
	Payload                json.RawMessage `json:"payload"`
	DeclarationVersion     string          `json:"declaration_version"`
	DeclarationText        string          `json:"declaration_text"`
	DeclarationAccepted    bool            `json:"declaration_accepted"`
	EmailVerificationToken string          `json:"emailVerificationToken,omitempty"`
}

// ResubmitInput is the POST /api/partner-applications/resubmit body.
type ResubmitInput struct {
	ApplicationID          string          `json:"application_id"`
	Token                  string          `json:"token"`
	Email                  string          `json:"email"`
	Payload                json.RawMessage `json:"payload"`
	DeclarationVersion     string          `json:"declaration_version"`
	DeclarationText        string          `json:"declaration_text"`
	DeclarationAccepted    bool            `json:"declaration_accepted"`
	EmailVerificationToken string          `json:"emailVerificationToken,omitempty"`
}

// RedeemInput is the POST /api/partner-invites/redeem body.
type RedeemInput struct {
	Token                  string `json:"token"`
	Email                  string `json:"email"`
	Role                   string `json:"role"`
	EmailVerificationToken string `json:"emailVerificationToken,omitempty"`
}

// ApplicationResult is returned when an application is stored or resubmitted.
type ApplicationResult struct {
	ApplicationID string `json:"application_id"`
	RequestID     string `json:"request_id,omitempty"`
	Revision      int    `json:"revision"`
}

// Application is one stored partner application row.
type Application struct {
	ID                    string          `json:"id"`
	RequestID             string          `json:"request_id,omitempty"`
	Kind                  string          `json:"kind"`
	ApplicantEmail        string          `json:"applicant_email"`
	ContactName           string          `json:"contact_name"`
	Status                string          `json:"status"`
	Revision              int             `json:"revision"`
	Payload               json.RawMessage `json:"payload"`
	DeclarationVersion    string          `json:"declaration_version"`
	DeclarationText       string          `json:"declaration_text"`
	CorrectionNote        string          `json:"correction_note,omitempty"`
	CorrectionRequestedAt string          `json:"correction_requested_at,omitempty"`
	CorrectionExpiresAt   string          `json:"correction_expires_at,omitempty"`
	CreatedAt             string          `json:"created_at"`
	UpdatedAt             string          `json:"updated_at"`
}

// ApplicationRevision is one immutable submitted revision.
type ApplicationRevision struct {
	Revision           int             `json:"revision"`
	Payload            json.RawMessage `json:"payload"`
	DeclarationVersion string          `json:"declaration_version"`
	SubmittedAt        string          `json:"submitted_at"`
}

// ApplicationDetail is the admin detail view.
type ApplicationDetail struct {
	Application Application           `json:"application"`
	Revisions   []ApplicationRevision `json:"revisions"`
}

// ApplicationCorrection is the admin correction-link response. Token is
// returned once, mirroring the resend-invite flow.
type ApplicationCorrection struct {
	ApplicationID   string `json:"application_id"`
	CorrectionToken string `json:"correction_token"`
	ExpiresAt       string `json:"expires_at"`
}

// RedeemResult is the activation outcome for a redeemed invitation.
type RedeemResult struct {
	InviteID     string `json:"invite_id"`
	RequestID    string `json:"request_id"`
	Role         string `json:"role"`
	Organisation string `json:"organisation"`
	Email        string `json:"email"`
	Name         string `json:"name"`
}

type applicationDecisionInput struct {
	Status string `json:"status"`
}

// ─── Validation ─────────────────────────────────────────────────────────────

func normalizePayload(raw json.RawMessage, kind Kind) (json.RawMessage, error) {
	if len(bytes.TrimSpace(raw)) == 0 {
		return nil, phttp.NewBadRequest("application details are required")
	}
	if len(raw) > maxPayloadBytes {
		return nil, phttp.NewBadRequest("application details are too large")
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var out []byte
	var err error
	switch kind {
	case KindCareer:
		var p careerPayload
		if err = dec.Decode(&p); err == nil {
			err = validateCareer(&p)
		}
		if err == nil {
			out, err = json.Marshal(p)
		}
	case KindCollege:
		var p collegePayload
		if err = dec.Decode(&p); err == nil {
			err = validateCollege(&p)
		}
		if err == nil {
			out, err = json.Marshal(p)
		}
	case KindGuide:
		var p guidePayload
		if err = dec.Decode(&p); err == nil {
			err = validateGuide(&p)
		}
		if err == nil {
			out, err = json.Marshal(p)
		}
	case KindLearning:
		var p learningPayload
		if err = dec.Decode(&p); err == nil {
			err = validateLearning(&p)
		}
		if err == nil {
			out, err = json.Marshal(p)
		}
	default:
		return nil, phttp.NewBadRequest("select a valid partner type")
	}
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if _, ok := err.(*phttp.APIError); ok {
			return nil, err
		}
		return nil, phttp.NewBadRequest("application details contain an invalid or unknown field")
	}
	return out, nil
}

func trimAll(in []string) []string {
	out := make([]string, 0, len(in))
	for _, v := range in {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

func has(list []string, v string) bool {
	for _, x := range list {
		if x == v {
			return true
		}
	}
	return false
}

func allIn(list, allowed []string) bool {
	for _, x := range list {
		if !has(allowed, x) {
			return false
		}
	}
	return true
}

func validYear(y *int) bool { return y != nil && *y >= 1950 && *y <= 2100 }

func validateDeclaration(kind Kind, version, text string, accepted bool) error {
	want, ok := canonicalDeclarations[version]
	if !ok || !strings.HasPrefix(version, string(kind)+"_") {
		return phttp.NewBadRequest("declaration_version is not current")
	}
	if !accepted {
		return phttp.NewBadRequest("accept the declaration before submitting")
	}
	if strings.TrimSpace(text) == "" || !strings.Contains(normalizeSpace(text), normalizeSpace(want)) {
		return phttp.NewBadRequest("the declaration statement is out of date; reload the form")
	}
	return nil
}

func normalizeSpace(s string) string { return strings.Join(strings.Fields(s), " ") }

func validateCareer(p *careerPayload) error {
	allowedPT := []string{"direct_employer", "authorised_recruiter"}
	if !has(allowedPT, p.PartnerType) {
		return phttp.NewBadRequest("choose Direct employer or Authorised recruiter")
	}
	if p.PartnerType == "authorised_recruiter" {
		if strings.TrimSpace(p.RepresentedEmployer) == "" {
			return phttp.NewBadRequest("enter the represented employer")
		}
		if strings.TrimSpace(p.Authority) == "" {
			return phttp.NewBadRequest("enter your authority to recruit for this employer")
		}
	}
	industries := []string{"Technology", "Manufacturing", "Education", "Healthcare", "Finance", "Retail", "Agriculture", "Food processing", "Services", "Other"}
	if !has(industries, p.Industry) {
		return phttp.NewBadRequest("choose an industry")
	}
	if p.Industry == "Other" && strings.TrimSpace(p.IndustryOther) == "" {
		return phttp.NewBadRequest("enter the industry details")
	}
	p.Opportunities = trimAll(p.Opportunities)
	allowedOpp := []string{"internship", "job", "campus_hiring", "other"}
	if len(p.Opportunities) == 0 || !allIn(p.Opportunities, allowedOpp) {
		return phttp.NewBadRequest("choose at least one opportunity type")
	}
	if has(p.Opportunities, "internship") && !has([]string{"paid", "unpaid", "both"}, p.InternshipMode) {
		return phttp.NewBadRequest("choose Paid, Unpaid or Both for internships")
	}
	if has(p.Opportunities, "job") && !has([]string{"full_time", "part_time", "contract"}, p.JobType) {
		return phttp.NewBadRequest("choose Full-time, Part-time or Contract for jobs")
	}
	if has(p.Opportunities, "campus_hiring") && !validYear(p.GraduationYear) {
		return phttp.NewBadRequest("enter the graduation year for campus hiring")
	}
	if has(p.Opportunities, "other") && strings.TrimSpace(p.OtherDetails) == "" {
		return phttp.NewBadRequest("enter details for the other opportunity")
	}
	if !has([]string{"remote", "onsite", "hybrid"}, p.WorkMode) {
		return phttp.NewBadRequest("choose a work mode")
	}
	if p.WorkMode == "remote" {
		p.City, p.State, p.Locations = "", "", nil
	} else {
		if strings.TrimSpace(p.City) == "" || strings.TrimSpace(p.State) == "" {
			return phttp.NewBadRequest("enter the work city and state")
		}
		p.Locations = trimAll(p.Locations)
	}
	p.Functions = trimAll(p.Functions)
	allowedFn := []string{"Engineering", "Operations", "Sales", "Marketing", "Finance", "HR", "Research", "Other"}
	if len(p.Functions) == 0 || !allIn(p.Functions, allowedFn) {
		return phttp.NewBadRequest("select at least one hiring function")
	}
	if has(p.Functions, "Other") && strings.TrimSpace(p.FunctionOther) == "" {
		return phttp.NewBadRequest("enter the function details")
	}
	return nil
}

func validateCollege(p *collegePayload) error {
	types := []string{"College", "University", "Polytechnic", "Other"}
	if !has(types, p.InstitutionType) {
		return phttp.NewBadRequest("choose College, University, Polytechnic or Other")
	}
	if p.InstitutionType == "Other" && strings.TrimSpace(p.InstitutionTypeOther) == "" {
		return phttp.NewBadRequest("enter the institution type details")
	}
	if strings.TrimSpace(p.InstitutionName) == "" || strings.TrimSpace(p.District) == "" {
		return phttp.NewBadRequest("enter the institution name and district")
	}
	if strings.TrimSpace(p.CampusName) == "" && strings.TrimSpace(p.LegalName) == "" {
		return phttp.NewBadRequest("select the campus or enter the legal name and campus")
	}
	if !websiteRegex.MatchString(strings.TrimSpace(p.Website)) {
		return phttp.NewBadRequest("enter a valid institution website")
	}
	if !emailRegex.MatchString(strings.TrimSpace(p.OfficialEmail)) {
		return phttp.NewBadRequest("enter a valid institutional email")
	}
	if !collegeemail.IsInstitutional(p.OfficialEmail) {
		return phttp.NewBadRequest(collegeemail.OrganisationMessage)
	}
	if !has([]string{"affiliated", "self_awarding", "other"}, p.AffiliationType) {
		return phttp.NewBadRequest("choose the affiliation type")
	}
	switch p.AffiliationType {
	case "affiliated":
		if strings.TrimSpace(p.AwardingUniversity) == "" {
			return phttp.NewBadRequest("enter the awarding university")
		}
	case "self_awarding":
		p.AwardingUniversity = strings.TrimSpace(p.InstitutionName)
	case "other":
		if strings.TrimSpace(p.AffiliationDetails) == "" {
			return phttp.NewBadRequest("enter the awarding body details")
		}
	}
	p.Purpose = trimAll(p.Purpose)
	if len(p.Purpose) == 0 || !allIn(p.Purpose, []string{"listing", "admissions", "counselling"}) {
		return phttp.NewBadRequest("choose what you want to do on AARVETHU")
	}
	if has(p.Purpose, "listing") && !has([]string{"new", "update"}, p.ListingChoice) {
		return phttp.NewBadRequest("choose New or Update for the listing")
	}
	if has(p.Purpose, "admissions") {
		if !validYear(p.IntakeYear) {
			return phttp.NewBadRequest("enter the intake year")
		}
		p.ProgrammeAreas = trimAll(p.ProgrammeAreas)
		if len(p.ProgrammeAreas) == 0 {
			return phttp.NewBadRequest("enter the programme areas")
		}
	}
	if has(p.Purpose, "counselling") {
		p.Languages = trimAll(p.Languages)
		if len(p.Languages) == 0 {
			return phttp.NewBadRequest("select the counselling languages")
		}
	}
	return nil
}

func validateGuide(p *guidePayload) error {
	if !has([]string{"individual", "consultancy"}, p.ApplicantType) {
		return phttp.NewBadRequest("choose Individual or Consultancy")
	}
	p.PersonalEmail = strings.TrimSpace(p.PersonalEmail)
	if p.ApplicantType == "consultancy" {
		if strings.TrimSpace(p.LegalName) == "" {
			return phttp.NewBadRequest("enter the consultancy legal name")
		}
		if !emailRegex.MatchString(strings.TrimSpace(p.WorkEmail)) || !collegeemail.IsInstitutional(p.WorkEmail) {
			return phttp.NewBadRequest("enter a valid consultancy work email")
		}
		if !has([]string{"Owner", "Partner", "Authorised representative", "Other"}, p.Role) {
			return phttp.NewBadRequest("choose your role in the consultancy")
		}
		if p.Role == "Other" && strings.TrimSpace(p.RoleOther) == "" {
			return phttp.NewBadRequest("enter your role details")
		}
	} else {
		// Individual permits a personal email and is listed as Independent Guide.
		p.Role, p.RoleOther = "Independent Guide", ""
	}
	languages := []string{"Tamil", "English", "Hindi", "Telugu", "Malayalam", "Kannada", "Other"}
	p.Languages = trimAll(p.Languages)
	if len(p.Languages) == 0 || !allIn(p.Languages, languages) {
		return phttp.NewBadRequest("select at least one language")
	}
	districts := make([]guideLocation, 0, len(p.LocationPairs))
	for _, pair := range p.LocationPairs {
		s, d := strings.TrimSpace(pair.State), strings.TrimSpace(pair.District)
		if s == "" || d == "" {
			return phttp.NewBadRequest("select a state and district pair")
		}
		districts = append(districts, guideLocation{State: s, District: d})
	}
	if len(districts) == 0 {
		return phttp.NewBadRequest("select at least one state and district")
	}
	p.LocationPairs = districts
	if p.ExperienceYears != nil {
		raw := strings.TrimSpace(p.ExperienceYears.String())
		if raw == "" {
			p.ExperienceYears = nil
		} else {
			var years int
			if _, err := fmt.Sscanf(raw, "%d", &years); err != nil || fmt.Sprintf("%d", years) != raw || years < 0 {
				return phttp.NewBadRequest("experience must be a whole number of years, zero or more")
			}
		}
	}
	return nil
}

func validateLearning(p *learningPayload) error {
	providers := []string{"Training institute", "Coaching centre", "Online learning provider", "Corporate academy", "Other"}
	if !has(providers, p.ProviderType) {
		return phttp.NewBadRequest("choose the provider type")
	}
	if p.ProviderType == "Other" && strings.TrimSpace(p.ProviderTypeOther) == "" {
		return phttp.NewBadRequest("enter the provider type details")
	}
	p.Categories = trimAll(p.Categories)
	cats := []string{"Coaching", "Skills training", "Certification", "Other"}
	if len(p.Categories) == 0 || !allIn(p.Categories, cats) {
		return phttp.NewBadRequest("select at least one offering category")
	}
	if has(p.Categories, "Other") && strings.TrimSpace(p.CategoryOther) == "" {
		return phttp.NewBadRequest("enter the category details")
	}
	if has(p.Categories, "Certification") {
		if !has([]string{"own_organisation", "external"}, p.IssuerType) {
			return phttp.NewBadRequest("choose Own organisation or a named External issuer")
		}
		if p.IssuerType == "external" && strings.TrimSpace(p.IssuerName) == "" {
			return phttp.NewBadRequest("enter the external issuer name")
		}
	}
	p.Subjects = trimAll(p.Subjects)
	subjects := []string{"Technology", "Business", "Languages", "Exam preparation", "Design", "Vocational skills", "Other"}
	if len(p.Subjects) == 0 || !allIn(p.Subjects, subjects) {
		return phttp.NewBadRequest("select at least one subject")
	}
	if has(p.Subjects, "Other") && strings.TrimSpace(p.SubjectOther) == "" {
		return phttp.NewBadRequest("enter the subject details")
	}
	if !has([]string{"online", "in_person", "hybrid"}, p.DeliveryMode) {
		return phttp.NewBadRequest("choose the delivery mode")
	}
	if p.DeliveryMode == "online" {
		p.TrainingState, p.TrainingCity, p.Venues = "", "", nil
	} else {
		if strings.TrimSpace(p.TrainingState) == "" || strings.TrimSpace(p.TrainingCity) == "" {
			return phttp.NewBadRequest("enter the training state and city")
		}
	}
	if !has([]string{"free", "paid", "both"}, p.FeeModel) {
		return phttp.NewBadRequest("choose Free, Paid or Both")
	}
	if p.FeeModel == "paid" || p.FeeModel == "both" {
		if strings.TrimSpace(p.FeeDetails) == "" || strings.TrimSpace(p.RefundDetails) == "" {
			return phttp.NewBadRequest("enter the fee and refund details")
		}
	}
	return nil
}

// ─── Service ────────────────────────────────────────────────────────────────

// SubmitApplication validates and stores one full track application.
func (s *Service) SubmitApplication(ctx context.Context, tx pgx.Tx, in ApplicationInput) (*ApplicationResult, error) {
	in.Kind = strings.TrimSpace(in.Kind)
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	in.Org = strings.TrimSpace(in.Org)
	in.Website = strings.TrimSpace(in.Website)

	if !Kind(in.Kind).Valid() {
		return nil, phttp.NewBadRequest("select a valid partner type")
	}
	if in.Name == "" || utf8.RuneCountInString(in.Name) > maxNameLen {
		return nil, phttp.NewBadRequest("name is required (120 characters or fewer)")
	}
	if !emailRegex.MatchString(in.Email) {
		return nil, phttp.NewBadRequest("a valid email is required")
	}
	kind := Kind(in.Kind)
	if kind == KindLearning || kind == KindCareer {
		if !collegeemail.IsInstitutional(in.Email) {
			return nil, phttp.NewBadRequest(collegeemail.OrganisationMessage)
		}
	}
	if kind == KindCollege && !collegeemail.IsInstitutional(in.Email) {
		return nil, phttp.NewBadRequest("an official institutional email is required")
	}
	if in.Phone != "" && !phoneRegex.MatchString(in.Phone) {
		return nil, phttp.NewBadRequest("enter a valid 10-digit mobile number")
	}
	if utf8.RuneCountInString(in.Org) > maxOrgLen {
		return nil, phttp.NewBadRequest("organisation name is too long")
	}
	if utf8.RuneCountInString(in.Website) > maxWebsiteLen {
		return nil, phttp.NewBadRequest("website is too long")
	}
	if err := validateDeclaration(kind, strings.TrimSpace(in.DeclarationVersion), in.DeclarationText, in.DeclarationAccepted); err != nil {
		return nil, err
	}
	payload, err := normalizePayload(in.Payload, kind)
	if err != nil {
		return nil, err
	}
	return s.repo.SubmitApplication(ctx, tx, in, payload)
}

// ResubmitApplication validates a correction resubmission and stores the new
// revision through the token-guarded definer function.
func (s *Service) ResubmitApplication(ctx context.Context, tx pgx.Tx, in ResubmitInput) (*ApplicationResult, error) {
	in.ApplicationID = strings.TrimSpace(in.ApplicationID)
	in.Token = strings.TrimSpace(in.Token)
	in.Email = strings.TrimSpace(in.Email)
	if !phttp.ValidUUID(in.ApplicationID) || !phttp.ValidUUID(in.Token) {
		return nil, phttp.NewBadRequest("invalid correction link")
	}
	if !emailRegex.MatchString(in.Email) {
		return nil, phttp.NewBadRequest("a valid email is required")
	}
	kind := kindFromVersion(strings.TrimSpace(in.DeclarationVersion))
	if kind == "" {
		return nil, phttp.NewBadRequest("declaration_version is not current")
	}
	if err := validateDeclaration(kind, strings.TrimSpace(in.DeclarationVersion), in.DeclarationText, in.DeclarationAccepted); err != nil {
		return nil, err
	}
	payload, err := normalizePayload(in.Payload, kind)
	if err != nil {
		return nil, err
	}
	return s.repo.ResubmitApplication(ctx, tx, in, payload)
}

func kindFromVersion(version string) Kind {
	want, ok := canonicalDeclarations[version]
	if !ok || want == "" {
		return ""
	}
	i := strings.IndexByte(version, '_')
	if i <= 0 {
		return ""
	}
	k := Kind(version[:i])
	if !k.Valid() {
		return ""
	}
	return k
}

// RedeemInvite redeems a current invitation for the approved role once.
func (s *Service) RedeemInvite(ctx context.Context, tx pgx.Tx, in RedeemInput) (*RedeemResult, error) {
	in.Token = strings.TrimSpace(in.Token)
	in.Email = strings.TrimSpace(in.Email)
	in.Role = strings.TrimSpace(in.Role)
	if !phttp.ValidUUID(in.Token) {
		return nil, phttp.NewBadRequest("invalid invitation link")
	}
	if !Kind(in.Role).Valid() {
		return nil, phttp.NewBadRequest("invalid role")
	}
	if !emailRegex.MatchString(in.Email) {
		return nil, phttp.NewBadRequest("a valid email is required")
	}
	return s.repo.RedeemInvite(ctx, tx, in)
}

// ListApplications returns applications for the admin console, newest first.
func (s *Service) ListApplications(ctx context.Context, tx pgx.Tx, kind, status string) ([]Application, error) {
	kind, status = strings.TrimSpace(kind), strings.TrimSpace(status)
	if kind != "" && !Kind(kind).Valid() {
		return nil, phttp.NewBadRequest("invalid kind filter")
	}
	return s.repo.ListApplications(ctx, tx, kind, status)
}

// GetApplication loads one application with its revision history.
func (s *Service) GetApplication(ctx context.Context, tx pgx.Tx, id string) (*ApplicationDetail, error) {
	if !phttp.ValidUUID(id) {
		return nil, phttp.NewBadRequest("invalid application id")
	}
	detail, err := s.repo.GetApplication(ctx, tx, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, phttp.NewNotFound("partner application not found")
		}
		return nil, err
	}
	return detail, nil
}

// RequestApplicationCorrection issues a one-time correction token for an open
// application and records the audit trail.
func (s *Service) RequestApplicationCorrection(ctx context.Context, tx pgx.Tx, actorEmail, id string, in CorrectionInput) (*ApplicationCorrection, error) {
	if !phttp.ValidUUID(id) {
		return nil, phttp.NewBadRequest("invalid application id")
	}
	note := strings.TrimSpace(in.Note)
	if note == "" {
		return nil, phttp.NewBadRequest("correction note is required")
	}
	if utf8.RuneCountInString(note) > maxMessageLen {
		return nil, phttp.NewBadRequest("correction note is too long")
	}
	res, err := s.repo.RequestApplicationCorrection(ctx, tx, id, note, correctionTokenTTL)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, phttp.NewNotFound("partner application not found")
		}
		if errors.Is(err, ErrClosed) {
			return nil, phttp.NewConflict("application is closed and cannot be sent for correction")
		}
		return nil, err
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Partner application correction requested", "partner_application:"+id); err != nil {
		return nil, err
	}
	return res, nil
}

// DecideApplication records an admin approve/reject decision on an application.
func (s *Service) DecideApplication(ctx context.Context, tx pgx.Tx, actorEmail, id, status string) error {
	if !phttp.ValidUUID(id) {
		return phttp.NewBadRequest("invalid application id")
	}
	status = strings.TrimSpace(status)
	if status != "approved" && status != "rejected" {
		return phttp.NewBadRequest("status must be approved or rejected")
	}
	if err := s.repo.DecideApplication(ctx, tx, id, status); err != nil {
		if errors.Is(err, ErrNotFound) {
			return phttp.NewNotFound("partner application not found")
		}
		if errors.Is(err, ErrClosed) {
			return phttp.NewConflict("application is already decided")
		}
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Partner application "+status, "partner_application:"+id)
}

// ─── Repository ─────────────────────────────────────────────────────────────

type submitRow struct {
	ApplicationID string `json:"application_id"`
	RequestID     string `json:"request_id"`
	Revision      int    `json:"revision"`
}

// SubmitApplication calls the anonymous submission function.
func (r *Repository) SubmitApplication(ctx context.Context, tx pgx.Tx, in ApplicationInput, payload json.RawMessage) (*ApplicationResult, error) {
	var raw []byte
	err := tx.QueryRow(ctx, `
		SELECT system.fn_submit_partner_application($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)::text`,
		in.Kind, in.Name, in.Email, in.Phone, in.Org, in.Website, string(payload),
		strings.TrimSpace(in.DeclarationVersion), strings.TrimSpace(in.DeclarationText)).Scan(&raw)
	if err != nil {
		return nil, mapFnError(err)
	}
	var row submitRow
	if err := json.Unmarshal(raw, &row); err != nil {
		return nil, err
	}
	return &ApplicationResult{ApplicationID: row.ApplicationID, RequestID: row.RequestID, Revision: row.Revision}, nil
}

type fnJSON struct {
	OK            bool   `json:"ok"`
	Reason        string `json:"reason"`
	ApplicationID string `json:"application_id"`
	RequestID     string `json:"request_id"`
	Revision      int    `json:"revision"`
	InviteID      string `json:"invite_id"`
	Role          string `json:"role"`
	Organisation  string `json:"organisation"`
	Email         string `json:"email"`
	Name          string `json:"name"`
}

// ResubmitApplication calls the token-guarded resubmission function.
func (r *Repository) ResubmitApplication(ctx context.Context, tx pgx.Tx, in ResubmitInput, payload json.RawMessage) (*ApplicationResult, error) {
	var raw []byte
	err := tx.QueryRow(ctx, `
		SELECT system.fn_resubmit_partner_application($1::uuid, $2::uuid, $3, $4::jsonb, $5, $6)::text`,
		in.ApplicationID, in.Token, in.Email, string(payload),
		strings.TrimSpace(in.DeclarationVersion), strings.TrimSpace(in.DeclarationText)).Scan(&raw)
	if err != nil {
		return nil, err
	}
	var res fnJSON
	if err := json.Unmarshal(raw, &res); err != nil {
		return nil, err
	}
	if !res.OK {
		return nil, correctionReasonError(res.Reason)
	}
	return &ApplicationResult{ApplicationID: res.ApplicationID, RequestID: res.RequestID, Revision: res.Revision}, nil
}

func correctionReasonError(reason string) error {
	switch reason {
	case "not_found":
		return phttp.NewNotFound("correction link not found")
	case "used":
		return phttp.NewConflict("this correction link has already been used")
	case "expired":
		return phttp.NewConflict("this correction link has expired; request a replacement")
	case "mismatch":
		return phttp.NewForbidden("this correction link belongs to another applicant")
	default:
		return phttp.NewBadRequest("application details are invalid")
	}
}

// RedeemInvite calls the one-time invitation redemption function.
func (r *Repository) RedeemInvite(ctx context.Context, tx pgx.Tx, in RedeemInput) (*RedeemResult, error) {
	var raw []byte
	err := tx.QueryRow(ctx, `
		SELECT system.fn_redeem_partner_invite($1::uuid, $2, $3)::text`,
		in.Token, in.Email, in.Role).Scan(&raw)
	if err != nil {
		return nil, err
	}
	var res fnJSON
	if err := json.Unmarshal(raw, &res); err != nil {
		return nil, err
	}
	if !res.OK {
		switch res.Reason {
		case "replaced":
			return nil, phttp.NewConflict("this invitation was replaced by a newer one; open the latest email")
		case "used":
			return nil, phttp.NewConflict("this invitation has already been used")
		case "expired":
			return nil, phttp.NewConflict("this invitation has expired; ask for a new invitation")
		case "mismatch":
			return nil, phttp.NewForbidden("this invitation does not match the approved role or email")
		default:
			return nil, phttp.NewNotFound("invitation link not found")
		}
	}
	return &RedeemResult{
		InviteID: res.InviteID, RequestID: res.RequestID, Role: res.Role,
		Organisation: res.Organisation, Email: res.Email, Name: res.Name,
	}, nil
}

const applicationColumns = `
	id::text, coalesce(request_id::text, ''), kind, applicant_email, contact_name,
	status, revision, payload, declaration_version, declaration_text,
	coalesce(correction_note, ''), coalesce(correction_requested_at::text, ''),
	coalesce(correction_expires_at::text, ''), created_at::text, updated_at::text`

// ListApplications returns applications for the admin console.
func (r *Repository) ListApplications(ctx context.Context, tx pgx.Tx, kind, status string) ([]Application, error) {
	rows, err := tx.Query(ctx, `
		SELECT `+applicationColumns+`
		FROM system.partner_applications
		WHERE ($1 = '' OR kind = $1)
		  AND ($2 = '' OR status = $2)
		ORDER BY created_at DESC`, kind, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Application{}
	for rows.Next() {
		app, err := scanApplication(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, app)
	}
	return out, rows.Err()
}

func scanApplication(row rowScanner) (Application, error) {
	var app Application
	err := row.Scan(&app.ID, &app.RequestID, &app.Kind, &app.ApplicantEmail, &app.ContactName,
		&app.Status, &app.Revision, &app.Payload, &app.DeclarationVersion, &app.DeclarationText,
		&app.CorrectionNote, &app.CorrectionRequestedAt, &app.CorrectionExpiresAt,
		&app.CreatedAt, &app.UpdatedAt)
	return app, err
}

// GetApplication loads one application and its revision history.
func (r *Repository) GetApplication(ctx context.Context, tx pgx.Tx, id string) (*ApplicationDetail, error) {
	row := tx.QueryRow(ctx, `SELECT `+applicationColumns+` FROM system.partner_applications WHERE id = $1::uuid`, id)
	app, err := scanApplication(row)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	rows, err := tx.Query(ctx, `
		SELECT revision, payload, declaration_version, submitted_at::text
		FROM system.partner_application_revisions
		WHERE application_id = $1::uuid ORDER BY revision DESC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	revisions := []ApplicationRevision{}
	for rows.Next() {
		var rev ApplicationRevision
		if err := rows.Scan(&rev.Revision, &rev.Payload, &rev.DeclarationVersion, &rev.SubmittedAt); err != nil {
			return nil, err
		}
		revisions = append(revisions, rev)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return &ApplicationDetail{Application: app, Revisions: revisions}, nil
}

// RequestApplicationCorrection sets a fresh correction token on an open
// application. Decided applications are refused.
func (r *Repository) RequestApplicationCorrection(ctx context.Context, tx pgx.Tx, id, note string, ttl time.Duration) (*ApplicationCorrection, error) {
	// A partial unique index does not exist for redemptions of correction
	// tokens; the token column is replaced, so any earlier token stops matching.
	var token, expires string
	err := tx.QueryRow(ctx, `
		UPDATE system.partner_applications
		   SET status = 'correction_requested',
		       correction_note = $2,
		       correction_token = gen_random_uuid(),
		       correction_requested_at = now(),
		       correction_expires_at = now() + $3::interval,
		       updated_at = now()
		 WHERE id = $1::uuid AND status IN ('pending_review', 'correction_requested')
		RETURNING correction_token::text, correction_expires_at::text`,
		id, note, fmt.Sprintf("%d seconds", int(ttl.Seconds()))).Scan(&token, &expires)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if e := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM system.partner_applications WHERE id = $1::uuid)`, id).Scan(&exists); e != nil {
				return nil, e
			}
			if !exists {
				return nil, ErrNotFound
			}
			return nil, ErrClosed
		}
		return nil, err
	}
	return &ApplicationCorrection{ApplicationID: id, CorrectionToken: token, ExpiresAt: expires}, nil
}

// DecideApplication sets an approved/rejected decision on an open application
// and mirrors it onto the linked partner request.
func (r *Repository) DecideApplication(ctx context.Context, tx pgx.Tx, id, status string) error {
	var requestID *string
	err := tx.QueryRow(ctx, `
		UPDATE system.partner_applications
		   SET status = $2, correction_token = NULL, correction_expires_at = NULL, updated_at = now()
		 WHERE id = $1::uuid AND status IN ('pending_review', 'correction_requested')
		RETURNING request_id::text`,
		id, status).Scan(&requestID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			var exists bool
			if e := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM system.partner_applications WHERE id = $1::uuid)`, id).Scan(&exists); e != nil {
				return e
			}
			if !exists {
				return ErrNotFound
			}
			return ErrClosed
		}
		return err
	}
	if requestID != nil && *requestID != "" {
		if _, err := tx.Exec(ctx, `
			UPDATE system.partner_requests SET status = $2, updated_at = now() WHERE id = $1::uuid`,
			*requestID, status); err != nil {
			return err
		}
	}
	return nil
}

func mapFnError(err error) error {
	msg := err.Error()
	switch {
	case strings.Contains(msg, "invalid kind"):
		return phttp.NewBadRequest("select a valid partner type")
	case strings.Contains(msg, "invalid name"):
		return phttp.NewBadRequest("name is required (120 characters or fewer)")
	case strings.Contains(msg, "invalid email"):
		return phttp.NewBadRequest("a valid email is required")
	case strings.Contains(msg, "invalid phone"):
		return phttp.NewBadRequest("enter a valid 10-digit mobile number")
	case strings.Contains(msg, "org too long"):
		return phttp.NewBadRequest("organisation name is too long")
	case strings.Contains(msg, "website too long"):
		return phttp.NewBadRequest("website is too long")
	case strings.Contains(msg, "invalid payload"):
		return phttp.NewBadRequest("application details are invalid")
	case strings.Contains(msg, "invalid declaration version"):
		return phttp.NewBadRequest("declaration_version is not current")
	case strings.Contains(msg, "invalid declaration"):
		return phttp.NewBadRequest("the declaration statement is out of date")
	default:
		return err
	}
}

// ─── Handlers ───────────────────────────────────────────────────────────────

// Apply handles POST /api/partner-applications (public, email-proof required).
func (h *Handler) Apply(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 40<<10)
	var in ApplicationInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.verifyEmailProof(in.Email, in.EmailVerificationToken); err != nil {
		phttp.Error(w, http.StatusBadRequest, "email verification is required")
		return
	}
	res, err := h.svc.SubmitApplication(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, map[string]interface{}{
		"application": res,
		"message":     "Application received. Our partnerships team will review it.",
	})
}

// Resubmit handles POST /api/partner-applications/resubmit (public, email-proof).
func (h *Handler) Resubmit(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 40<<10)
	var in ResubmitInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	// Identity proof: the correction token from the email link AND a fresh
	// mailbox proof on the applicant email. Either failing shows no details.
	if err := h.verifyEmailProof(in.Email, in.EmailVerificationToken); err != nil {
		phttp.Error(w, http.StatusBadRequest, "email verification is required")
		return
	}
	res, err := h.svc.ResubmitApplication(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"application": res,
		"message":     "Your corrected application is back in review.",
	})
}

// Redeem handles POST /api/partner-invites/redeem (public, email-proof).
func (h *Handler) Redeem(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	var in RedeemInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.verifyEmailProof(in.Email, in.EmailVerificationToken); err != nil {
		phttp.Error(w, http.StatusBadRequest, "email verification is required")
		return
	}
	res, err := h.svc.RedeemInvite(r.Context(), tx, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"activation": res,
		"message":    "Invitation activated. Continue to sign in.",
	})
}

func (h *Handler) verifyEmailProof(email, token string) error {
	if h.otpEmailSecret == "" {
		return nil
	}
	return emailverify.Verify(h.otpEmailSecret, token, strings.TrimSpace(email), emailverify.PurposePartnerRequest)
}

// AdminListApplications handles GET /api/admin/partner-applications.
func (h *Handler) AdminListApplications(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	apps, err := h.svc.ListApplications(r.Context(), pmw.GetTx(r.Context()),
		r.URL.Query().Get("kind"), r.URL.Query().Get("status"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"applications": apps, "count": len(apps)})
}

// AdminGetApplication handles GET /api/admin/partner-applications/{id}.
func (h *Handler) AdminGetApplication(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	detail, err := h.svc.GetApplication(r.Context(), pmw.GetTx(r.Context()), chi.URLParam(r, "id"))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, detail)
}

// AdminRequestApplicationCorrection handles POST /api/admin/partner-applications/{id}/request-correction.
func (h *Handler) AdminRequestApplicationCorrection(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var in CorrectionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	res, err := h.svc.RequestApplicationCorrection(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"correction": res, "message": "Correction requested."})
}

// AdminDecideApplication handles PATCH /api/admin/partner-applications/{id}.
func (h *Handler) AdminDecideApplication(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireAdmin(w, r)
	if !ok {
		return
	}
	var in applicationDecisionInput
	if err := phttp.Decode(r, &in); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := h.svc.DecideApplication(r.Context(), pmw.GetTx(r.Context()), email, chi.URLParam(r, "id"), in.Status); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"message": "Partner application updated."})
}
