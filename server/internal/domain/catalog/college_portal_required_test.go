package catalog

import "testing"

// TestMergedMissingRequired verifies the card-scoped merged-row rule that backs
// PATCH /college/profile (user-directed 2026-09-28): a patch is overlaid on the
// stored row and the required set is checked against the result.
func TestMergedMissingRequired(t *testing.T) {
	tests := []struct {
		name     string
		required []string
		current  map[string]interface{}
		patch    map[string]interface{}
		want     []string
	}{
		{
			name:     "patch fills the only gap",
			required: []string{"name", "city"},
			current:  map[string]interface{}{"name": nil, "city": "Pune"},
			patch:    map[string]interface{}{"name": "Example"},
			want:     nil,
		},
		{
			name:     "stored row satisfies the rule",
			required: []string{"name", "city"},
			current:  map[string]interface{}{"name": "Example", "city": "Pune"},
			patch:    map[string]interface{}{"city": "Mumbai"},
			want:     nil,
		},
		{
			name:     "blank patch value over an existing value is rejected",
			required: []string{"name", "city"},
			current:  map[string]interface{}{"name": "Example", "city": "Pune"},
			patch:    map[string]interface{}{"city": "   "},
			want:     []string{"city"},
		},
		{
			name:     "stored row gaps are reported",
			required: []string{"name", "short_name"},
			current:  map[string]interface{}{"name": "Example", "short_name": nil},
			patch:    map[string]interface{}{"name": "Renamed"},
			want:     []string{"short_name"},
		},
		{
			name:     "empty required set never fails",
			required: nil,
			current:  map[string]interface{}{},
			patch:    map[string]interface{}{},
			want:     nil,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got := mergedMissingRequired(test.required, test.current, test.patch)
			if len(got) != len(test.want) {
				t.Fatalf("missing = %#v, want %#v", got, test.want)
			}
			for i := range got {
				if got[i] != test.want[i] {
					t.Fatalf("missing = %#v, want %#v", got, test.want)
				}
			}
		})
	}
}

// TestRequiredSectionFields locks the mandatory sets for the cards in scope
// (basic → bank). Later cards keep their existing logic.
func TestRequiredSectionFields(t *testing.T) {
	cases := []struct {
		section string
		fields  map[string]interface{}
		wantErr bool
	}{
		{
			section: "legal",
			fields: map[string]interface{}{
				"aishe": "C-1", "ugc": "2f", "aicte": "1-2", "naac": "A",
				"nba": "Yes", "nirf": "101", "affiliation_number": "AFF-1", "validity": "2027",
			},
			wantErr: false,
		},
		{
			section: "legal",
			fields:  map[string]interface{}{"aishe": "C-1"},
			wantErr: true,
		},
		{
			section: "representative",
			fields: map[string]interface{}{
				"name": "Rep", "designation": "Registrar", "email": "rep@example.edu",
				"mobile": "9876543210", "department": "Admissions",
			},
			wantErr: false,
		},
		{
			section: "representative",
			fields: map[string]interface{}{
				"name": "Rep", "designation": "Registrar", "email": "rep@example.edu",
				"mobile": "9876543210", "department": "  ",
			},
			wantErr: true,
		},
	}
	for _, test := range cases {
		err := validateRequiredSectionFields(test.section, test.fields)
		if (err != nil) != test.wantErr {
			t.Fatalf("section %s: err = %v, wantErr %v", test.section, err, test.wantErr)
		}
	}
}

// TestValidateProfileFormats covers the present-only format rules.
func TestValidateProfileFormats(t *testing.T) {
	if err := validateProfileFormats(map[string]interface{}{
		"established_year": "2001",
		"official_email":   "office@example.edu",
		"pin":              "560001",
		"ifsc":             "abcd0123456",
		"account_number":   "123456789012",
		"website":          "example.edu",
	}); err != nil {
		t.Fatalf("valid payload rejected: %v", err)
	}
	cases := []struct {
		name   string
		fields map[string]interface{}
	}{
		{"year below range", map[string]interface{}{"established_year": "1799"}},
		{"year above range", map[string]interface{}{"established_year": "3000"}},
		{"bad email", map[string]interface{}{"official_email": "not-an-email"}},
		{"bad pin", map[string]interface{}{"pin": "5600"}},
		{"bad ifsc", map[string]interface{}{"ifsc": "ABCD123456"}},
		{"bad account", map[string]interface{}{"account_number": "12ab"}},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			if err := validateProfileFormats(test.fields); err == nil {
				t.Fatalf("expected error for %#v", test.fields)
			}
		})
	}
}
