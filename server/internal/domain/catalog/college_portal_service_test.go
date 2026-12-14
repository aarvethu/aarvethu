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

// TestNormalizeStreetView pins the Campus 360° input boundary (migration 114):
// only Google Maps Embed URLs are stored, a pasted <iframe> is reduced to its
// src, and out-of-range camera/coordinate values are rejected before the DB
// CHECK fires.
func TestNormalizeStreetView(t *testing.T) {
	tests := []struct {
		name    string
		in      map[string]interface{}
		want    map[string]interface{}
		wantErr bool
	}{
		{
			name: "bare google embed url is canonicalised",
			in:   map[string]interface{}{"street_view_embed_url": "  https://www.google.com/maps/embed?pb=abc#frag  "},
			want: map[string]interface{}{"street_view_embed_url": "https://www.google.com/maps/embed?pb=abc"},
		},
		{
			name: "pasted iframe yields its src",
			in:   map[string]interface{}{"street_view_embed_url": `<iframe src="https://www.google.com/maps/embed?pb=xyz" width="600"></iframe>`},
			want: map[string]interface{}{"street_view_embed_url": "https://www.google.com/maps/embed?pb=xyz"},
		},
		{
			name: "empty clears the URL",
			in:   map[string]interface{}{"street_view_embed_url": "   "},
			want: map[string]interface{}{"street_view_embed_url": nil},
		},
		{
			name:    "non-google host rejected",
			in:      map[string]interface{}{"street_view_embed_url": "https://evil.example/maps/embed?x=1"},
			wantErr: true,
		},
		{
			name:    "http rejected",
			in:      map[string]interface{}{"street_view_embed_url": "http://www.google.com/maps/embed?x=1"},
			wantErr: true,
		},
		{
			name:    "javascript url rejected",
			in:      map[string]interface{}{"street_view_embed_url": "javascript:alert(1)"},
			wantErr: true,
		},
		{
			name:    "script tag rejected",
			in:      map[string]interface{}{"street_view_embed_url": `<script>alert(1)</script>`},
			wantErr: true,
		},
		{
			name:    "wrong google path rejected",
			in:      map[string]interface{}{"street_view_embed_url": "https://www.google.com/maps/place/kerala"},
			wantErr: true,
		},
		{
			name: "pano id accepted",
			in:   map[string]interface{}{"street_view_pano_id": "  CAoSLEFGMVFpcE9abc-123  "},
			want: map[string]interface{}{"street_view_pano_id": "CAoSLEFGMVFpcE9abc-123"},
		},
		{
			name:    "pano id with markup rejected",
			in:      map[string]interface{}{"street_view_pano_id": "abc<script>"},
			wantErr: true,
		},
		{
			name: "camera bounds accepted and coerced",
			in:   map[string]interface{}{"street_view_heading": float64(360), "street_view_pitch": float64(-90)},
			want: map[string]interface{}{"street_view_heading": int16(360), "street_view_pitch": int16(-90)},
		},
		{
			name:    "heading out of range rejected",
			in:      map[string]interface{}{"street_view_heading": float64(361)},
			wantErr: true,
		},
		{
			name:    "pitch out of range rejected",
			in:      map[string]interface{}{"street_view_pitch": float64(91)},
			wantErr: true,
		},
		{
			name: "coordinates accepted",
			in:   map[string]interface{}{"campus_latitude": 11.0168, "campus_longitude": 76.9558},
			want: map[string]interface{}{"campus_latitude": ptrFloat(11.0168), "campus_longitude": ptrFloat(76.9558)},
		},
		{
			name: "blank coordinates clear both",
			in:   map[string]interface{}{"campus_latitude": "", "campus_longitude": nil},
			want: map[string]interface{}{"campus_latitude": (*float64)(nil), "campus_longitude": (*float64)(nil)},
		},
		{
			name:    "lone latitude rejected",
			in:      map[string]interface{}{"campus_latitude": 11.0168},
			wantErr: true,
		},
		{
			name:    "latitude out of range rejected",
			in:      map[string]interface{}{"campus_latitude": 91.0, "campus_longitude": 76.9},
			wantErr: true,
		},
		{
			name:    "non-numeric latitude rejected",
			in:      map[string]interface{}{"campus_latitude": "north", "campus_longitude": 76.9},
			wantErr: true,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			err := normalizeStreetView(test.in)
			if test.wantErr {
				if err == nil {
					t.Fatalf("expected an error, got values %#v", test.in)
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if !reflect.DeepEqual(test.in, test.want) {
				t.Fatalf("values = %#v, want %#v", test.in, test.want)
			}
		})
	}
}

func ptrFloat(v float64) *float64 { return &v }
