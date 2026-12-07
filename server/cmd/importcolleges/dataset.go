package main

import (
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

// dataset is the parsed AARVETHU_India_College_Profiles directory.
type dataset struct {
	dir   string
	asOf  time.Time
	files []string

	colleges        []*college
	courseStrings   int
	rowsWithCourses int
	coursesMapped   int
	coursesNoDegree int
	coursesUnmapped []string
	courseExamples  []string

	recordCounts []recordCount
	stateAliases map[string]int
	critical     []string
}

// college is one row of a state profiles.csv after normalization. The raw
// values are kept so the report can show exactly which mapping was applied.
type college struct {
	AISHE    string
	Name     string
	State    string
	StateRaw string
	District string

	InstitutionTypeRaw string
	InstitutionType    string // primary category name (system.college_categories.name)
	OwnershipRaw       string
	Ownership          string // ownership_type enum label
	PrimaryDiscipline  string

	Website         string
	EstablishedYear int
	Description     string
	OutreachEmail   string
	AboutSourceURL  string

	CourseDocs []string
	Courses    []course

	externalCollegeID string // set when an existing catalog row matched this record
	SkippedReason     string
}

type course struct {
	DefinitionID string
	Degree       string
	Branch       string
	Shortform    string
	Level        string
	Duration     string
	Raw          string
}

type recordCount struct {
	path string
	rows int
}

var requiredProfileHeaders = []string{
	"aishe_code", "college_name", "state_or_ut", "district", "institution_type",
	"ownership_as_reported", "primary_discipline", "official_website",
	"establishment_year_as_reported", "about", "about_source_url",
	"courses_as_documented", "documented_course_count",
}

// load reads README.json for the as-of date, then every India/*/profiles.csv.
func (d *dataset) load(stateFilter string) error {
	readme := filepath.Join(d.dir, "README.json")
	var meta struct {
		AsOf string `json:"as_of"`
	}
	if b, err := os.ReadFile(readme); err == nil {
		_ = json.Unmarshal(b, &meta)
	}
	if meta.AsOf != "" {
		t, err := time.Parse("2006-01-02", meta.AsOf)
		if err != nil {
			return fmt.Errorf("README.json as_of %q: %w", meta.AsOf, err)
		}
		d.asOf = t.UTC()
	}
	if d.asOf.IsZero() {
		d.asOf = time.Now().UTC().Truncate(24 * time.Hour)
	}

	want := map[string]bool{}
	for _, s := range strings.Split(stateFilter, ",") {
		if s = strings.TrimSpace(s); s != "" {
			want[canonicalState(s)] = true
		}
	}

	paths, err := filepath.Glob(filepath.Join(d.dir, "India", "*", "profiles.csv"))
	if err != nil {
		return err
	}
	sort.Strings(paths)
	if len(paths) == 0 {
		return fmt.Errorf("no India/*/profiles.csv under %s", d.dir)
	}

	var counts []recordCount
	for _, path := range paths {
		n, err := d.loadFile(path, want)
		if err != nil {
			return err
		}
		if n > 0 {
			rel, _ := filepath.Rel(d.dir, path)
			d.files = append(d.files, rel)
			counts = append(counts, recordCount{rel, n})
		}
	}
	d.recordCounts = counts
	if len(d.colleges) == 0 {
		return errors.New("dataset produced no colleges (check --states)")
	}
	return nil
}

func (d *dataset) loadFile(path string, want map[string]bool) (int, error) {
	f, err := os.Open(path)
	if err != nil {
		return 0, err
	}
	defer f.Close()

	// utf-8-sig: AISHE exports start with a BOM.
	r := csv.NewReader(f)
	r.FieldsPerRecord = -1
	r.ReuseRecord = true
	header, err := r.Read()
	if err != nil {
		return 0, fmt.Errorf("%s: read header: %w", path, err)
	}
	idx := map[string]int{}
	for i, h := range header {
		idx[strings.TrimSpace(strings.TrimPrefix(h, "\uFEFF"))] = i
	}
	for _, h := range requiredProfileHeaders {
		if _, ok := idx[h]; !ok {
			return 0, fmt.Errorf("%s: missing required column %q", path, h)
		}
	}

	get := func(rec []string, col string) string {
		i := idx[col]
		if i >= len(rec) {
			return ""
		}
		return strings.TrimSpace(rec[i])
	}

	count := 0
	line := 1
	for {
		rec, err := r.Read()
		if err != nil {
			if errors.Is(err, io.EOF) {
				break
			}
			return count, fmt.Errorf("%s line %d: %w", path, line, err)
		}
		line++
		if len(rec) == 0 {
			continue
		}
		stateRaw := get(rec, "state_or_ut")
		state := canonicalState(stateRaw)
		if len(want) > 0 && !want[state] {
			continue
		}
		c := &college{
			AISHE:              strings.ToUpper(get(rec, "aishe_code")),
			Name:               collapseSpace(get(rec, "college_name")),
			State:              state,
			StateRaw:           stateRaw,
			District:           collapseSpace(get(rec, "district")),
			InstitutionTypeRaw: get(rec, "institution_type"),
			OwnershipRaw:       get(rec, "ownership_as_reported"),
			PrimaryDiscipline:  get(rec, "primary_discipline"),
			Website:            cleanWebsite(get(rec, "official_website")),
			Description:        truncateRunes(collapseSpace(get(rec, "about")), 500),
			OutreachEmail:      strings.ToLower(get(rec, "partnership_outreach_email")),
			AboutSourceURL:     get(rec, "about_source_url"),
			CourseDocs:         parseStrings(get(rec, "courses_as_documented")),
		}
		if yr, err := strconv.Atoi(get(rec, "establishment_year_as_reported")); err == nil && yr >= 1800 && yr <= 2026 {
			c.EstablishedYear = yr
		}
		d.courseStrings += len(c.CourseDocs)
		if len(c.CourseDocs) > 0 {
			d.rowsWithCourses++
		}
		if c.StateRaw != "" && c.State == "" {
			d.critical = append(d.critical, fmt.Sprintf("%s: unmapped state %q", c.AISHE, c.StateRaw))
		}
		if c.StateRaw != "" && c.State != c.StateRaw {
			if d.stateAliases == nil {
				d.stateAliases = map[string]int{}
			}
			d.stateAliases[c.StateRaw+" -> "+c.State]++
		}
		d.colleges = append(d.colleges, c)
		count++
	}
	return count, nil
}

func parseStrings(raw string) []string {
	raw = strings.TrimSpace(raw)
	if raw == "" || raw == "[]" {
		return nil
	}
	var out []string
	if err := json.Unmarshal([]byte(raw), &out); err != nil {
		return nil
	}
	return out
}

func collapseSpace(s string) string {
	return strings.TrimSpace(strings.Join(strings.Fields(s), " "))
}

func truncateRunes(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	cut := string(r[:n])
	cut = strings.TrimSpace(cut)
	if i := strings.LastIndexAny(cut, " .,;"); i > n/2 {
		cut = strings.TrimSpace(cut[:i])
	}
	return cut + "…"
}

func cleanWebsite(raw string) string {
	v := strings.TrimSpace(raw)
	if v == "" {
		return ""
	}
	v = strings.TrimSuffix(v, "/")
	if !strings.HasPrefix(strings.ToLower(v), "http://") && !strings.HasPrefix(strings.ToLower(v), "https://") {
		return ""
	}
	if len(v) > 500 {
		return ""
	}
	return v
}

func naturalJoin(items []string) string {
	switch len(items) {
	case 0:
		return ""
	case 1:
		return items[0]
	case 2:
		return items[0] + " and " + items[1]
	}
	return strings.Join(items[:len(items)-1], ", ") + " and " + items[len(items)-1]
}
