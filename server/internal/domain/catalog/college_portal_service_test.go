package catalog

import (
	"reflect"
	"testing"
)

func TestComputeCompletion(t *testing.T) {
	year := 2001
	avgPackage := 6.5
	complete := &CollegeDetail{
		Name:              "Example College",
		InstitutionType:   "College",
		Ownership:         "Private",
		EstablishedYear:   &year,
		State:             "Karnataka",
		City:              "Bengaluru",
		Address:           "Example address",
		LogoURL:           "colleges/id/logo/logo.webp",
		ImageURL:          "colleges/id/cover/cover.webp",
		Legal:             &CollegeLegal{Aishe: "C-123"},
		Representative:    &CollegeRepresentative{Name: "Representative"},
		Infra:             &CollegeInfra{Library: true},
		Courses:           []CourseDetail{{Name: "B.Tech"}},
		Admission:         &CollegeAdmission{Eligibility: "10+2"},
		Placement:         &CollegePlacement{AvgPackage: &avgPackage},
		StartupFlags:      map[string]any{"available": "available"},
		CareerFlags:       map[string]any{"placement_cell": true},
		Hostel:            &CollegeHostel{},
		Food:              &CollegeFood{},
		ProfileCompletion: 100,
	}

	tests := []struct {
		name    string
		detail  *CollegeDetail
		percent int
		missing []string
	}{
		{name: "all empty", detail: &CollegeDetail{}, percent: 0, missing: MissingSectionLabels},
		{
			name: "only hero media missing",
			detail: func() *CollegeDetail {
				copy := *complete
				copy.LogoURL = ""
				copy.ImageURL = ""
				copy.ProfileCompletion = 92
				return &copy
			}(),
			percent: 92,
			missing: []string{"Hero & gallery"},
		},
		{name: "complete", detail: complete, percent: 100, missing: []string{}},
	}

	service := &PortalService{}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got := service.ComputeCompletion(test.detail)
			if got.Percent != test.percent {
				t.Fatalf("percent = %d, want %d", got.Percent, test.percent)
			}
			if !reflect.DeepEqual(got.MissingSections, test.missing) {
				t.Fatalf("missing sections = %#v, want %#v", got.MissingSections, test.missing)
			}
		})
	}
}
