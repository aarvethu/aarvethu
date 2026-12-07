package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCanonicalState(t *testing.T) {
	cases := map[string]string{
		"Tamil Nadu":      "Tamil Nadu",
		"  tamil  nadu ":  "Tamil Nadu",
		"Delhi":           "Delhi",
		"Puducherry":      "Puducherry",
		"Pondicherry":     "Puducherry",
		"Odisha":          "Odisha",
		"Orissa":          "Odisha",
		"Jammu & Kashmir": "Jammu and Kashmir",
		"The Dadra and Nagar Haveli and Daman and Diu": "Dadra and Nagar Haveli and Daman and Diu",
		"Dadra & Nagar Haveli and Daman & Diu":         "Dadra and Nagar Haveli and Daman and Diu",
		"Atlantis":                                     "",
	}
	for in, want := range cases {
		if got := canonicalState(in); got != want {
			t.Errorf("canonicalState(%q) = %q, want %q", in, got, want)
		}
	}
	if len(indiaStatesAndUTs) != 36 {
		t.Fatalf("state master has %d entries, want 36", len(indiaStatesAndUTs))
	}
	for _, s := range indiaStatesAndUTs {
		if got := canonicalState(s); got != s {
			t.Errorf("canonicalState(%q) = %q, want itself", s, got)
		}
	}
}

func TestOwnershipFor(t *testing.T) {
	cases := []struct {
		raw, inst, want string
	}{
		{"Private Un-Aided", "Affiliated College", "Private"},
		{"Private Aided (Government Aided)", "Affiliated College", "Government Aided"},
		{"State Government", "Affiliated College", "Government"},
		{"Central Government", "Affiliated College", "Government"},
		{"Local Body", "Affiliated College", "Government"},
		{"", "Deemed University-Private", "Deemed"},
		{"", "State Private University", "Private"},
		{"", "State Public University", "Government"},
		{"", "Autonomous College", "Autonomous"},
		{"", "Affiliated College", "Other"},
	}
	for _, c := range cases {
		got := ownershipFor(&college{OwnershipRaw: c.raw, InstitutionTypeRaw: c.inst})
		if got != c.want {
			t.Errorf("ownershipFor(%q, %q) = %q, want %q", c.raw, c.inst, got, c.want)
		}
	}
}

func TestInstitutionCategory(t *testing.T) {
	cases := []struct {
		inst, discipline, want string
	}{
		{"Deemed University-Private", "", "Deemed University"},
		{"Central University", "", "University"},
		{"State Public University", "", "University"},
		{"Institute of National Importance", "", "Other Higher Education Institution"},
		{"Technical/Polytechnic", "", "Polytechnic"},
		{"Nursing", "", "Nursing College"},
		{"Teacher Training", "", "Teacher Education College"},
		{"Paramedical", "", "Paramedical College"},
		{"Affiliated College", "Engineering and Technology", "Engineering College"},
		{"Affiliated College", "Nursing", "Nursing College"},
		{"Affiliated College", "Pharmacy", "Pharmacy College"},
		{"Affiliated College", "Arts, Science and Commerce", "Arts & Science College"},
		{"Affiliated College", "Discipline not verified", "Other Higher Education Institution"},
	}
	for _, c := range cases {
		got := institutionCategory(&college{InstitutionTypeRaw: c.inst, PrimaryDiscipline: c.discipline})
		if got != c.want {
			t.Errorf("institutionCategory(%q, %q) = %q, want %q", c.inst, c.discipline, got, c.want)
		}
	}
}

func TestParseCourseDoc(t *testing.T) {
	cases := []struct {
		raw    string
		branch string
		degree string
		ok     bool
	}{
		{"Computer Science and Engineering (4 Years, Bachelor of Technology)", "Computer Science and Engineering", "B.Tech", true},
		{"Civil Engineering (4 Years, Bachelor of Engineering)", "Civil Engineering", "B.E.", true},
		{"Physics (3 Years, Bachelor of Science)", "Physics", "B.Sc", true},
		{"Commerce (3 Years, Bachelor of Commerce)", "Commerce", "B.Com", true},
		{"Computer Science", "", "", false},
		{"Nursing (4 Years, Bachelor of Science in Nursing)", "Nursing", "B.Sc", true},
		{"Mechanical Engineering (Some Course)", "", "", false},
	}
	for _, c := range cases {
		branch, degree, _, ok := parseCourseDoc(c.raw)
		if ok != c.ok || (ok && (branch != c.branch || degree != c.degree)) {
			t.Errorf("parseCourseDoc(%q) = (%q, %q, %v), want (%q, %q, %v)",
				c.raw, branch, degree, ok, c.branch, c.degree, c.ok)
		}
	}
}

func TestCourseLookup(t *testing.T) {
	defs := []courseDef{
		{ID: "1", Degree: "B.Tech", Branch: "Computer Science", Shortform: "CSE", Level: "ug", Duration: "4 years"},
		{ID: "2", Degree: "B.Tech", Branch: "Electronics & Communication", Shortform: "ECE", Level: "ug", Duration: "4 years"},
		{ID: "3", Degree: "B.Tech", Branch: "Electrical Engineering", Shortform: "EEE", Level: "ug", Duration: "4 years"},
		{ID: "4", Degree: "Diploma", Branch: "Electronics", Shortform: "ET", Level: "diploma", Duration: "3 years"},
		{ID: "5", Degree: "B.Sc", Branch: "Physics, Chemistry & Mathematics", Shortform: "PCM", Level: "ug", Duration: "3 years"},
	}
	ix := buildCourseIndex(defs)
	cases := []struct {
		degree, branch, wantID string
	}{
		{"B.Tech", "Computer Science and Engineering", "1"},
		{"B.Tech", "Electronics and Communication Engineering", "2"},
		{"B.Tech", "Electrical and Electronics Engineering", "3"},
		{"Diploma", "Electronics", "4"},
		{"B.Sc", "Physics, Chemistry and Mathematics", "5"},
	}
	for _, c := range cases {
		got, ok := lookupDef(ix, c.degree, c.branch)
		if !ok || got.ID != c.wantID {
			t.Errorf("lookupDef(%q, %q) = (%q, %v), want id %s", c.degree, c.branch, got.ID, ok, c.wantID)
		}
	}
	// No fuzzy matching: a different subject must not collapse onto Computer Science.
	if _, ok := lookupDef(ix, "B.Tech", "Computer Science and Business Systems"); ok {
		t.Error("lookupDef matched a distinct course to Computer Science")
	}
	if _, ok := lookupDef(ix, "B.Tech", "Mechanical Engineering"); ok {
		t.Error("lookupDef matched an unseeded branch")
	}
}

func TestTruncateRunesKeepsDescriptionUnderCheck(t *testing.T) {
	long := strings.Repeat("word ", 200)
	got := truncateRunes(long, 500)
	if n := len([]rune(got)); n > 501 {
		t.Fatalf("truncated description has %d runes, want <= 501 (incl. ellipsis)", n)
	}
	if !strings.HasSuffix(got, "…") {
		t.Fatalf("expected an ellipsis marker, got %q", got[max(0, len(got)-10):])
	}
	if truncateRunes("short", 500) != "short" {
		t.Fatal("short text must pass through unchanged")
	}
}

// TestLoadRealDataset validates the shipped directory end-to-end: header
// mapping, BOM handling, the 36 state files and the 71,465-row total. It is
// skipped when the directory is not present (a clone without the dataset).
func TestLoadRealDataset(t *testing.T) {
	dir := filepath.Join("..", "..", "..", defaultDataset)
	if st, err := os.Stat(dir); err != nil || !st.IsDir() {
		t.Skipf("dataset not present at %s", dir)
	}
	ds := &dataset{dir: dir}
	if err := ds.load(""); err != nil {
		t.Fatalf("load: %v", err)
	}
	if len(ds.files) != 36 {
		t.Errorf("loaded %d state files, want 36", len(ds.files))
	}
	if len(ds.colleges) != 71465 {
		t.Errorf("loaded %d colleges, want 71465", len(ds.colleges))
	}
	ds.classify()
	ds.resolveCourses([]courseDef{
		{ID: "1", Degree: "B.Tech", Branch: "Computer Science", Shortform: "CSE", Level: "ug", Duration: "4 years"},
	})
	for _, c := range ds.colleges {
		if c.State == "" {
			t.Fatalf("%s has an unmapped state %q", c.AISHE, c.StateRaw)
		}
		if c.Ownership == "" || c.InstitutionType == "" {
			t.Fatalf("%s classification is empty", c.AISHE)
		}
	}
	if ds.stateAliases["The Dadra and Nagar Haveli and Daman and Diu -> Dadra and Nagar Haveli and Daman and Diu"] != 2 {
		t.Errorf("expected 2 rows normalized for the DNH/DD alias, got %v", ds.stateAliases)
	}
}
