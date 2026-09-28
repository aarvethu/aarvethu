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

// TestNormalizeSectionFields covers the numeric/date coercion that fixes the
// former string→numeric 500s (plan 2026-09-28 F1/F2/F4).
func TestNormalizeSectionFields(t *testing.T) {
	t.Run("numeric string within cap is coerced", func(t *testing.T) {
		fields := map[string]interface{}{"application_fee": "750"}
		if err := normalizeSectionFields("admission", fields); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got, ok := fields["application_fee"].(float64); !ok || got != 750 {
			t.Fatalf("application_fee = %#v, want 750", fields["application_fee"])
		}
	})
	t.Run("over cap returns the exact message", func(t *testing.T) {
		fields := map[string]interface{}{"application_fee": "751"}
		err := normalizeSectionFields("admission", fields)
		if err == nil || err.Error() != "Application fee must be between ₹0 and ₹750." {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("admission fee over cap returns the exact message", func(t *testing.T) {
		fields := map[string]interface{}{"admission_fee": "10001"}
		err := normalizeSectionFields("admission", fields)
		if err == nil || err.Error() != "Admission fee must be between ₹0 and ₹10,000." {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("blank numeric clears to nil", func(t *testing.T) {
		fields := map[string]interface{}{"application_fee": ""}
		if err := normalizeSectionFields("admission", fields); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if v, present := fields["application_fee"]; !present || v != nil {
			t.Fatalf("application_fee = %#v, want nil", v)
		}
	})
	t.Run("placement percentage over 100 rejected", func(t *testing.T) {
		fields := map[string]interface{}{"percentage": "101"}
		if err := normalizeSectionFields("placement", fields); err == nil {
			t.Fatal("expected an error")
		}
	})
	t.Run("non-numeric rejected", func(t *testing.T) {
		fields := map[string]interface{}{"avg_package": "abc"}
		err := normalizeSectionFields("placement", fields)
		if err == nil || err.Error() != "avg_package must be a number" {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("blank deadline clears to nil", func(t *testing.T) {
		fields := map[string]interface{}{"deadline": ""}
		if err := normalizeSectionFields("admission", fields); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if v, present := fields["deadline"]; !present || v != nil {
			t.Fatalf("deadline = %#v, want nil", v)
		}
	})
	t.Run("malformed deadline rejected", func(t *testing.T) {
		fields := map[string]interface{}{"deadline": "soon"}
		err := normalizeSectionFields("admission", fields)
		if err == nil || err.Error() != "Deadline must be a date (YYYY-MM-DD)." {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("integer rule accepts whole number", func(t *testing.T) {
		fields := map[string]interface{}{"admission_cancellation_days": "7"}
		if err := normalizeSectionFields("admission", fields); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got, ok := fields["admission_cancellation_days"].(int); !ok || got != 7 {
			t.Fatalf("days = %#v, want 7", fields["admission_cancellation_days"])
		}
	})
}

// TestSubmitCompletionError locks the server-side 100% submit guard.
func TestSubmitCompletionError(t *testing.T) {
	if err := submitCompletionError(99); err == nil {
		t.Fatal("expected an error below 100%")
	}
	if err := submitCompletionError(100); err != nil {
		t.Fatalf("100%% rejected: %v", err)
	}
}
