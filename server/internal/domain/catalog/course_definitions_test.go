package catalog

import (
	"errors"
	"testing"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// TestDisplayNameIsDerived covers the promise the whole taxonomy rests on: a
// course name is never typed, it is produced from degree + shortform. The only
// inputs are the two platform-owned values.
func TestDisplayNameIsDerived(t *testing.T) {
	tests := []struct {
		name string
		def  CourseDefinition
		want string
	}{
		{
			name: "degree + shortform",
			def:  CourseDefinition{Degree: "B.Tech", Shortform: "CSE"},
			want: "B.Tech CSE",
		},
		{
			name: "same shortform under a different degree is a different course",
			def:  CourseDefinition{Degree: "M.Tech", Shortform: "CSE"},
			want: "M.Tech CSE",
		},
		{
			// A definition with no shortform must not render a dangling space —
			// the branch is the honest fallback.
			name: "shortform missing falls back to the branch",
			def:  CourseDefinition{Degree: "BA", Branch: "Media Studies"},
			want: "BA",
		},
		{
			name: "degree missing falls back to the branch",
			def:  CourseDefinition{Branch: "Unclassified"},
			want: "Unclassified",
		},
	}
	for _, tc := range tests {
		if got := tc.def.DisplayName(); got != tc.want {
			t.Errorf("%s: DisplayName() = %q, want %q", tc.name, got, tc.want)
		}
	}
}

// TestValidateCourseDefinition covers the server-side enforcement of the strict
// shape. These are the exact inputs the free-text catalog used to accept and that
// broke search: lowercase shortforms, padded degrees, an unknown level.
func TestValidateCourseDefinition(t *testing.T) {
	valid := CourseDefinition{
		Degree: "B.Tech", Branch: "Computer Science", Shortform: "CSE",
		Level: "ug", Duration: "4 years",
	}
	if err := ValidateCourseDefinition(valid); err != nil {
		t.Fatalf("valid definition rejected: %v", err)
	}

	tests := []struct {
		name string
		def  CourseDefinition
	}{
		{"empty degree", CourseDefinition{Branch: "Computer Science", Shortform: "CSE", Level: "ug", Duration: "4 years"}},
		{"empty branch", CourseDefinition{Degree: "B.Tech", Shortform: "CSE", Level: "ug", Duration: "4 years"}},
		{"missing shortform", CourseDefinition{Degree: "B.Tech", Branch: "Computer Science", Level: "ug", Duration: "4 years"}},
		{"shortform with a space", CourseDefinition{Degree: "B.Tech", Branch: "Computer Science", Shortform: "C S", Level: "ug", Duration: "4 years"}},
		{"over-long shortform", CourseDefinition{Degree: "B.Tech", Branch: "Computer Science", Shortform: "COMPUTERSCIENCE", Level: "ug", Duration: "4 years"}},
		{"unknown level", CourseDefinition{Degree: "B.Tech", Branch: "Computer Science", Shortform: "CSE", Level: "super", Duration: "4 years"}},
		{"missing duration", CourseDefinition{Degree: "B.Tech", Branch: "Computer Science", Shortform: "CSE", Level: "ug"}},
	}
	for _, tc := range tests {
		if err := ValidateCourseDefinition(tc.def); err == nil {
			t.Errorf("%s: expected a validation error, got nil", tc.name)
		} else if !isBadRequest(err) {
			t.Errorf("%s: expected a 400-class error, got %T", tc.name, err)
		}
	}
}

// TestValidateCourseDefinitionAcceptsPaddedInput documents that normalization
// happens in Go rather than only in the UI: a hand-written curl that says
// " b.tech " / " cse " is accepted, because the values are trimmed and
// upper-cased before the shape is judged. This is what stops "b.tech" and
// "B.Tech" from becoming two degrees again — the failure mode that made the
// pre-086 regex classifier unpredictable.
func TestValidateCourseDefinitionAcceptsPaddedInput(t *testing.T) {
	def := CourseDefinition{
		Degree: " b.tech ", Branch: " computer science ", Shortform: " cse ",
		Level: "ug", Duration: " 4 years ",
	}
	if err := ValidateCourseDefinition(def); err != nil {
		t.Fatalf("padded but otherwise valid definition rejected: %v", err)
	}
}

// TestCourseLevelsCoverSearchVocabulary pins the closed level vocabulary to the
// exact four values the search filter and the 086 CHECK accept. A drift here
// would mean a filter no column can satisfy.
func TestCourseLevelsCoverSearchVocabulary(t *testing.T) {
	want := []string{"ug", "pg", "diploma", "phd"}
	if len(CourseLevels) != len(want) {
		t.Fatalf("CourseLevels = %v, want %v", CourseLevels, want)
	}
	for i, level := range want {
		if CourseLevels[i] != level {
			t.Fatalf("CourseLevels[%d] = %q, want %q", i, CourseLevels[i], level)
		}
		if !validCourseLevel(level) {
			t.Errorf("%q rejected by validCourseLevel", level)
		}
		if CourseLevelLabels[level] == "" {
			t.Errorf("%q has no display label", level)
		}
	}
	if validCourseLevel("UG") || validCourseLevel("") || validCourseLevel("btech") {
		t.Error("validCourseLevel accepted a value outside the closed vocabulary")
	}
}

func isBadRequest(err error) bool {
	var apiErr *phttp.APIError
	return errors.As(err, &apiErr) && apiErr.Status == 400
}