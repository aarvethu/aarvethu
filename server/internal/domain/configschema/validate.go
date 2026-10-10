package configschema

import (
	"fmt"
	"regexp"
	"sort"
	"strings"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// CollegeCategoryIcons is the allowlist of icon keys an admin-authored category
// may reference (migration 074). The web client maps these to glyphs and
// falls back to a neutral glyph for anything unknown, so an invalid key is a
// ranked error here rather than a broken tile there.
var CollegeCategoryIcons = []string{
	"university", "building", "stethoscope", "scale", "flask", "briefcase",
	"palette", "wrench", "leaf", "heart-pulse", "graduation-cap", "cpu",
	"pen-tool", "hotel", "plane", "book-open", "landmark", "shield", "globe",
	"sparkles",
}

var collegeCategoryIconSet = func() map[string]bool {
	m := map[string]bool{}
	for _, k := range CollegeCategoryIcons {
		m[k] = true
	}
	return m
}()

var collegeCategorySlugRe = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)
var collegeCategoryColorRe = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)

// ValidateCollegeCategory enforces the System.college_categories CHECKs
// server-side first so the admin gets a friendly 4xx instead of a raw 23514.
func ValidateCollegeCategory(c CollegeCategory) error {
	c.Name = strings.TrimSpace(c.Name)
	if len(c.Name) < 2 || len(c.Name) > 60 {
		return phttp.NewBadRequest("Category name must be 2–60 characters.")
	}
	if !collegeCategorySlugRe.MatchString(c.Slug) {
		return phttp.NewBadRequest("Slug must be lowercase letters, numbers and single hyphens (e.g. engineering-college).")
	}
	if !collegeCategoryIconSet[c.Icon] {
		return phttp.NewBadRequest("Pick a valid icon.")
	}
	if c.Color != "" && !collegeCategoryColorRe.MatchString(c.Color) {
		return phttp.NewBadRequest("Color must be a #RRGGBB hex value.")
	}
	return nil
}

// Fee hard caps: the outer wall the DB CHECK constraints enforce (062). An
// admin max is validated ≤ these; raising them is a future migration.
const (
	FeeCapApplication = 750.0
	FeeCapAdmission   = 10000.0
)

// Growth benefit bounds (066): at most 8 benefit chips per tier, each trimmed
// to a non-empty string of at most 160 characters, with no duplicates. These
// are the bounded-magic guardrails on otherwise free-form admin copy.
const (
	growthBenefitsMaxPerLevel = 8
	growthBenefitMaxLen       = 160
)

// inputTypes mirrors the profile_fields CHECK.
var inputTypes = map[string]bool{
	"text": true, "textarea": true, "number": true, "email": true, "url": true,
	"tel": true, "year": true, "date": true, "select": true, "checkbox": true,
}

// GrowthSourceKeys is the code-provided source registry the admin can wire a
// metric to. The honest limit of the builder: admin composes, code computes.
var GrowthSourceKeys = []string{
	"confirmed_admissions", "total_leads", "aarvethu_score", "profile_completion",
	"admission_conversion", "rating", "reviews_count", "courses_count",
}

var growthSourceSet = func() map[string]bool {
	m := map[string]bool{}
	for _, k := range GrowthSourceKeys {
		m[k] = true
	}
	return m
}()

// GrowthSourceNames maps a source key to its human label (for the admin dropdown).
var GrowthSourceNames = map[string]string{
	"confirmed_admissions": "Confirmed admissions",
	"total_leads":          "Total leads (views + applications + questions)",
	"aarvethu_score":       "AARVETHU Score",
	"profile_completion":   "Profile completion %",
	"admission_conversion": "Admission conversion %",
	"rating":               "Average rating",
	"reviews_count":        "Approved reviews",
	"courses_count":        "Published courses",
}

// knownColumns is the allowlist of real profile columns per source table. An
// admin field bound to a column must name an existing column; admin-created
// fields use source='custom' instead (no DDL at runtime).
var knownColumns = map[string]map[string]bool{
	"colleges":                     set("name", "short_name", "institution_type", "ownership", "state", "city", "district", "locality", "pin", "address", "website", "official_email", "official_phone", "alt_phone", "established_year", "description", "students_count", "linkedin_url", "twitter_url", "instagram_url", "youtube_url", "facebook_url", "logo_url", "image_url", "scholarships"),
	"college_legal":                set("aishe", "ugc", "aicte", "naac", "nba", "nirf", "affiliation_number", "validity"),
	"college_representative":       set("name", "designation", "email", "mobile", "department"),
	"college_bank_details":         set("account_name", "account_number", "ifsc"),
	"college_admission":            set("eligibility", "entrance_exam", "merit_criteria", "cutoff", "counselling", "required_documents", "application_fee", "selection_process", "interview", "deadline", "refund_cancellation", "admission_cancellation_days", "admission_fee"),
	"college_placement":            set("percentage", "avg_package", "median_package", "highest_package", "lowest_package", "students_placed", "recruiters", "year", "training_mock_interviews", "training_resume_support", "training_aptitude", "training_soft_skills", "training_industry_interaction"),
	"college_infra":                set("campus_area", "buildings", "classrooms", "labs", "library", "hostel_boys", "hostel_girls", "cafeteria", "sports", "gym", "auditorium", "medical", "transport", "wifi", "accessibility", "parking"),
	"college_hostel":               set("boys_available", "boys_capacity", "boys_room_types", "girls_available", "girls_capacity", "girls_room_types", "fee", "deposit", "mess_fee", "electricity", "laundry", "amenities", "visitor_rules", "curfew", "distance_from_academic", "last_updated", "verification_status"),
	"college_food":                 set("options", "last_updated"),
}

func set(vals ...string) map[string]bool {
	m := map[string]bool{}
	for _, v := range vals {
		m[v] = true
	}
	return m
}

// ValidateField enforces the bounded shape of one profile field.
func ValidateField(f Field) error {
	if f.SectionKey == "" || f.Key == "" || f.Label == "" {
		return phttp.NewBadRequest("field: section, key and label are required")
	}
	if !inputTypes[f.InputType] {
		return phttp.NewBadRequest("field input_type is not allowed")
	}
	if f.Source != "column" && f.Source != "custom" {
		return phttp.NewBadRequest("field source must be column or custom")
	}
	if f.Source == "column" {
		if f.SourceTable == "" || f.SourceColumn == "" {
			return phttp.NewBadRequest("field column source requires table and column")
		}
		cols, ok := knownColumns[f.SourceTable]
		if !ok || !cols[f.SourceColumn] {
			return phttp.NewBadRequest("field source_column is not a known column on " + f.SourceTable)
		}
	}
	if f.HasMin && f.MinValue == nil {
		return phttp.NewBadRequest("field: minimum limit is on but no value set")
	}
	if f.HasMax && f.MaxValue == nil {
		return phttp.NewBadRequest("field: maximum limit is on but no value set")
	}
	if f.HasMin && f.HasMax && f.MinValue != nil && f.MaxValue != nil && *f.MinValue > *f.MaxValue {
		return phttp.NewBadRequest("field: minimum cannot exceed maximum")
	}
	if f.Key == "application_fee" {
		if err := validateFee(f, 1, FeeCapApplication, "Application fee"); err != nil {
			return err
		}
	}
	if f.Key == "admission_fee" {
		if err := validateFee(f, 1, FeeCapAdmission, "Admission fee"); err != nil {
			return err
		}
	}
	return nil
}

func validateFee(f Field, min, max float64, name string) error {
	if f.HasMin && f.MinValue != nil && *f.MinValue < min {
		return phttp.NewBadRequest(name + " minimum must be at least ₹1")
	}
	if f.HasMax && f.MaxValue != nil && *f.MaxValue > max {
		return phttp.NewBadRequest(name + " maximum cannot exceed the platform ceiling")
	}
	return nil
}

// ValidateSection enforces the bounded shape of one profile section.
func ValidateSection(s Section) error {
	if s.Key == "" || s.Title == "" {
		return phttp.NewBadRequest("section: key and title are required")
	}
	if s.Kind != "fields" && s.Kind != "custom" {
		return phttp.NewBadRequest("section kind must be fields or custom")
	}
	switch s.CompletionKind {
	case "all_required", "any_required", "custom", "none":
	default:
		return phttp.NewBadRequest("section completion_kind is not allowed")
	}
	return nil
}

// ValidateGrowthLevels enforces 2–6 active levels with contiguous numbering and
// strictly ascending thresholds.
func ValidateGrowthLevels(levels []GrowthLevel) error {
	active := make([]GrowthLevel, 0, len(levels))
	for _, l := range levels {
		if l.Active {
			active = append(active, l)
		}
	}
	if len(active) < 2 || len(active) > 6 {
		return phttp.NewBadRequest("growth levels: 2 to 6 active levels are required")
	}
	sort.Slice(active, func(i, j int) bool { return active[i].Level < active[j].Level })
	prevMin := -1
	for i, l := range active {
		if l.Key == "" || l.Name == "" {
			return phttp.NewBadRequest("growth levels: key and name are required")
		}
		if l.Level != i+1 {
			return phttp.NewBadRequest("growth levels: levels must be numbered 1..N contiguously")
		}
		if l.MinThreshold <= prevMin {
			return phttp.NewBadRequest("growth levels: thresholds must be strictly ascending")
		}
		if l.Credits < 0 || l.PriceINR < 0 {
			return phttp.NewBadRequest("growth levels: credits and price must be non-negative")
		}
		if err := validateGrowthBenefits(l); err != nil {
			return err
		}
		prevMin = l.MinThreshold
	}
	return nil
}

// validateGrowthBenefits enforces the bounded shape of one level's benefit
// list. Every error names the offending level so the admin can find it.
func validateGrowthBenefits(l GrowthLevel) error {
	label := fmt.Sprintf("growth level %d (%s)", l.Level, l.Key)
	if len(l.Benefits) > growthBenefitsMaxPerLevel {
		return phttp.NewBadRequest(fmt.Sprintf("%s: at most %d benefits are allowed", label, growthBenefitsMaxPerLevel))
	}
	seen := map[string]bool{}
	for _, raw := range l.Benefits {
		text := strings.TrimSpace(raw)
		if text == "" {
			return phttp.NewBadRequest(label + ": benefit text cannot be empty")
		}
		if len([]rune(text)) > growthBenefitMaxLen {
			return phttp.NewBadRequest(fmt.Sprintf("%s: a benefit cannot exceed %d characters", label, growthBenefitMaxLen))
		}
		key := strings.ToLower(text)
		if seen[key] {
			return phttp.NewBadRequest(label + ": duplicate benefit " + text)
		}
		seen[key] = true
	}
	return nil
}

// ValidateGrowthMetrics enforces the source registry, band coverage per active
// level and strictly ascending band minimums.
func ValidateGrowthMetrics(metrics []GrowthMetric, activeLevels []int) error {
	// Canonical level set (1..N), independent of ordering.
	levelSet := map[int]bool{}
	for _, lv := range activeLevels {
		levelSet[lv] = true
	}
	for _, m := range metrics {
		if !m.Active {
			continue
		}
		if m.Key == "" || m.Label == "" {
			return phttp.NewBadRequest("growth metric: key and label are required")
		}
		if !growthSourceSet[m.SourceKey] {
			return phttp.NewBadRequest("growth metric " + m.Key + ": unknown data source")
		}
		switch m.Unit {
		case "count", "percent", "points", "inr":
		default:
			return phttp.NewBadRequest("growth metric " + m.Key + ": unit is not allowed")
		}
		if m.OutOf != nil && *m.OutOf <= 0 {
			return phttp.NewBadRequest("growth metric " + m.Key + ": out-of must be positive")
		}
		seen := map[int]bool{}
		prevMin := -1
		bands := append([]GrowthBand(nil), m.Bands...)
		sort.Slice(bands, func(i, j int) bool { return bands[i].Level < bands[j].Level })
		for _, b := range bands {
			if !levelSet[b.Level] {
				return phttp.NewBadRequest("growth metric " + m.Key + ": band for an unknown level")
			}
			if seen[b.Level] {
				return phttp.NewBadRequest("growth metric " + m.Key + ": duplicate band")
			}
			seen[b.Level] = true
			if b.Min < prevMin {
				return phttp.NewBadRequest("growth metric " + m.Key + ": band minimums must be ascending")
			}
			prevMin = b.Min
		}
		for lv := range levelSet {
			if !seen[lv] {
				return phttp.NewBadRequest("growth metric " + m.Key + ": every active level needs a band")
			}
		}
	}
	return nil
}
