package main

import (
	"fmt"
	"sort"
	"strconv"
	"strings"
)

// indiaStatesAndUTs mirrors INDIA_STATES_AND_UTS in
// client/web/src/lib/india.ts (28 states + 8 union territories, 36 total).
// The importer refuses to guess: a state outside this list is reported as
// unmapped and the row is skipped.
var indiaStatesAndUTs = []string{
	"Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
	"Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
	"Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
	"Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
	"Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
	"Uttarakhand", "West Bengal",
	"Andaman and Nicobar Islands", "Chandigarh",
	"Dadra and Nagar Haveli and Daman and Diu", "Jammu and Kashmir", "Ladakh",
	"Lakshadweep", "Puducherry",
}

var stateByFold = func() map[string]string {
	m := make(map[string]string, len(indiaStatesAndUTs))
	for _, s := range indiaStatesAndUTs {
		m[strings.ToLower(s)] = s
	}
	return m
}()

// stateAliases are the spellings the AISHE export uses that differ from the
// canonical 36-jurisdiction master.
var stateAliases = map[string]string{
	"the dadra and nagar haveli and daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
	"dadra & nagar haveli and daman & diu":         "Dadra and Nagar Haveli and Daman and Diu",
	"daman and diu":                                "Dadra and Nagar Haveli and Daman and Diu",
	"pondicherry":                                  "Puducherry",
	"orissa":                                       "Odisha",
	"uttaranchal":                                  "Uttarakhand",
	"jammu & kashmir":                              "Jammu and Kashmir",
	"andaman & nicobar islands":                    "Andaman and Nicobar Islands",
}

// canonicalState returns the 36-list spelling, or "" when the value is not a
// recognised state/UT.
func canonicalState(raw string) string {
	v := strings.ToLower(collapseSpace(raw))
	if s, ok := stateByFold[v]; ok {
		return s
	}
	if s, ok := stateAliases[v]; ok {
		return s
	}
	return ""
}

// classify fills the derived category + ownership columns.
func (d *dataset) classify() {
	for _, c := range d.colleges {
		c.InstitutionType = institutionCategory(c)
		c.Ownership = ownershipFor(c)
	}
}

// institutionCategory maps the AISHE institution type onto one of the 26
// admin-managed system.college_categories names (migration 074). A generic
// "Affiliated College" is refined by its primary discipline; an unverified
// discipline is never guessed into a specific vertical.
func institutionCategory(c *college) string {
	t := strings.ToLower(c.InstitutionTypeRaw)
	switch {
	case strings.Contains(t, "deemed"):
		return "Deemed University"
	case strings.Contains(t, "open university"):
		return "University"
	case strings.Contains(t, "institute of national importance"):
		return "Other Higher Education Institution"
	case strings.Contains(t, "institutes under ministries"):
		return "Other Higher Education Institution"
	case strings.Contains(t, "state legislature"):
		return "University"
	case strings.Contains(t, "central university"):
		return "University"
	case strings.Contains(t, "state public university"), strings.Contains(t, "state private university"):
		return "University"
	case strings.Contains(t, "pg center"), strings.Contains(t, "off-campus"):
		return "University"
	case strings.Contains(t, "constituent"):
		return "University"
	case strings.Contains(t, "autonomous"):
		return "Autonomous College"
	case strings.Contains(t, "hotel management"), strings.Contains(t, "catering"):
		return "Hotel Management College"
	case strings.Contains(t, "polytechnic"), strings.Contains(t, "technical"):
		return "Polytechnic"
	case strings.Contains(t, "ayurvedic nursing"):
		return "Nursing College"
	case strings.Contains(t, "nursing"):
		return "Nursing College"
	case strings.Contains(t, "teacher training"):
		return "Teacher Education College"
	case strings.Contains(t, "paramedical"):
		return "Paramedical College"
	case strings.Contains(t, "pharmacy"):
		return "Pharmacy College"
	case strings.Contains(t, "rehabilitation council"):
		return "Allied Health Sciences College"
	case strings.Contains(t, "pgdm"):
		return "Management College"
	}
	return disciplineCategory(c.PrimaryDiscipline)
}

func disciplineCategory(discipline string) string {
	switch discipline {
	case "Arts, Science and Commerce", "Sciences", "Arts and Humanities", "Social Sciences",
		"Performing Arts", "Foreign Languages", "Library and Information Science",
		"Journalism and Mass Communication":
		return "Arts & Science College"
	case "Commerce and Management", "Management and Computer Applications":
		return "Management College"
	case "Teacher Education", "Physical Education":
		return "Teacher Education College"
	case "Nursing":
		return "Nursing College"
	case "Pharmacy":
		return "Pharmacy College"
	case "Polytechnic":
		return "Polytechnic"
	case "Engineering and Technology", "Science and Engineering", "Engineering and Multidisciplinary":
		return "Engineering College"
	case "Medicine", "AYUSH", "Medicine and Health Sciences":
		return "Medical College"
	case "Dentistry":
		return "Dental College"
	case "Law":
		return "Law College"
	case "Agriculture, Veterinary and Fisheries":
		return "Agriculture College"
	case "Allied Health and Rehabilitation":
		return "Paramedical College"
	case "Hospitality":
		return "Hotel Management College"
	case "Design, Fashion and Fine Arts":
		return "Design College"
	case "Architecture and Planning":
		return "Architecture College"
	case "Computer Science and Applications":
		return "Computer/IT College"
	default:
		// "Discipline not verified", vocational/open education, maritime and
		// anything new stay honest: no vertical is invented.
		return "Other Higher Education Institution"
	}
}

// ownershipFor maps the reported AISHE ownership onto the ownership_type enum
// ('Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous',
// 'Public', 'Other').
func ownershipFor(c *college) string {
	raw := strings.ToLower(c.OwnershipRaw)
	switch {
	case strings.Contains(raw, "private aided"), strings.Contains(raw, "government aided"):
		return "Government Aided"
	case strings.Contains(raw, "private"):
		return "Private"
	case strings.Contains(raw, "central government"), strings.Contains(raw, "state government"),
		strings.Contains(raw, "local body"), strings.Contains(raw, "government"):
		return "Government"
	case strings.Contains(raw, "deemed"):
		return "Deemed"
	}
	// "University" or blank: infer from the institution type only.
	t := strings.ToLower(c.InstitutionTypeRaw)
	switch {
	case strings.Contains(t, "deemed"):
		return "Deemed"
	case strings.Contains(t, "private"):
		return "Private"
	case strings.Contains(t, "autonomous"):
		return "Autonomous"
	case strings.Contains(t, "central"), strings.Contains(t, "state"),
		strings.Contains(t, "national importance"), strings.Contains(t, "ministries"),
		strings.Contains(t, "legislature"):
		return "Government"
	}
	return "Other"
}

// ═══ Course mapping ═══

// courseDef is one row of catalog.course_definitions.
type courseDef struct {
	ID         string
	Degree     string
	Branch     string
	Shortform  string
	Level      string
	Duration   string
	Discipline string
}

type courseIndex struct {
	byDegree map[string]map[string]courseDef // degree -> normalized branch -> def
}

func buildCourseIndex(defs []courseDef) *courseIndex {
	ix := &courseIndex{byDegree: map[string]map[string]courseDef{}}
	for _, d := range defs {
		if ix.byDegree[d.Degree] == nil {
			ix.byDegree[d.Degree] = map[string]courseDef{}
		}
		ix.byDegree[d.Degree][normalizeBranch(d.Branch)] = d
	}
	return ix
}

func normalizeBranch(s string) string {
	v := strings.ToLower(s)
	v = strings.NewReplacer("&", " ", "/", " ", "-", " ", ".", " ", ",", " ", "(", " ", ")", " ").Replace(v)
	fields := strings.Fields(v)
	out := make([]string, 0, len(fields))
	for _, f := range fields {
		if f == "and" {
			continue
		}
		out = append(out, f)
	}
	// "Engineering" is a suffix qualifier, not part of the subject; dropping it
	// makes "Computer Science and Engineering" equal "Computer Science" while
	// keeping "Biotechnology" intact.
	if len(out) > 1 {
		kept := out[:0]
		for _, f := range out {
			if f == "engineering" {
				continue
			}
			kept = append(kept, f)
		}
		if len(kept) > 0 {
			out = kept
		}
	}
	return strings.Join(out, "")
}

// degreeAliases maps the degree phrase used by AISHE onto the taxonomy degree.
var degreeAliases = map[string]string{
	"bachelor of technology":                       "B.Tech",
	"bachelor of engineering":                      "B.E.",
	"bachelor of science":                          "B.Sc",
	"bachelor of commerce":                         "B.Com",
	"bachelor of arts":                             "BA",
	"bachelor of business administration":          "BBA",
	"bachelor of education":                        "B.Ed",
	"bachelor of law":                              "LLB",
	"bachelor of laws":                             "LLB",
	"bachelor of pharmacy":                         "B.Pharm",
	"bachelor of architecture":                     "B.Arch",
	"bachelor of design":                           "B.Des",
	"bachelor of physiotherapy":                    "BPT",
	"bachelor of dental surgery":                   "BDS",
	"bachelor of ayurvedic medicine and surgery":   "BAMS",
	"bachelor of homeopathic medicine and surgery": "BHMS",
	"bachelor of computer applications":            "BCA",
	"master of technology":                         "M.Tech",
	"master of engineering":                        "M.E.",
	"master of science":                            "M.Sc",
	"master of commerce":                           "M.Com",
	"master of arts":                               "MA",
	"master of business administration":            "MBA",
	"master of law":                                "LLM",
	"master of laws":                               "LLM",
	"master of pharmacy":                           "M.Pharm",
	"master of computer applications":              "MCA",
	"master of surgery":                            "MS",
	"master of dental surgery":                     "MDS",
	"doctor of medicine":                           "MD",
	"doctor of pharmacy":                           "Pharm.D",
	"doctor of philosophy":                         "Ph.D",
	"integrated master of technology":              "M.Tech",
	"integrated bachelor and master of technology": "M.Tech",
	"bachelor and master of technology":            "M.Tech",
	"bachelor and master of science":               "M.Sc",
	"b.tech":                                       "B.Tech",
	"be":                                           "B.E.",
	"b.e":                                          "B.E.",
	"bsc":                                          "B.Sc",
	"b.sc":                                         "B.Sc",
	"bcom":                                         "B.Com",
	"b.com":                                        "B.Com",
	"ba":                                           "BA",
	"bba":                                          "BBA",
	"bca":                                          "BCA",
	"bpharm":                                       "B.Pharm",
	"b.pharm":                                      "B.Pharm",
	"barch":                                        "B.Arch",
	"b.arch":                                       "B.Arch",
	"bed":                                          "B.Ed",
	"b.ed":                                         "B.Ed",
	"llb":                                          "LLB",
	"llm":                                          "LLM",
	"mbbs":                                         "MBBS",
	"md":                                           "MD",
	"ms":                                           "MS",
	"mds":                                          "MDS",
	"mba":                                          "MBA",
	"mca":                                          "MCA",
	"mcom":                                         "M.Com",
	"m.com":                                        "M.Com",
	"msc":                                          "M.Sc",
	"m.sc":                                         "M.Sc",
	"ma":                                           "MA",
	"m.tech":                                       "M.Tech",
	"mtech":                                        "M.Tech",
	"pharm.d":                                      "Pharm.D",
	"pharmd":                                       "Pharm.D",
	"ph.d":                                         "Ph.D",
	"phd":                                          "Ph.D",
	"d.e1.ed":                                      "D.El.Ed",
	"d.el.ed":                                      "D.El.Ed",
	"d.ed":                                         "D.Ed",
	"d.pharm":                                      "D.Pharm",
	"diploma":                                      "Diploma",
	"iti":                                          "ITI",
}

// branchAliases resolve common AISHE spellings onto a seeded branch. They are
// applied only when the direct (degree, branch) lookup misses, and only when
// the target exists for that degree.
var branchAliases = map[string]string{
	"computerscienceandapplication":   "Computer Science",
	"computerscienceandapplications":  "Computer Science",
	"computerengineering":             "Computer Science",
	"softwareengineering":             "Computer Science",
	"informationtechnology":           "Information Technology",
	"electronicscommunication":        "Electronics & Communication",
	"electronicsandcommunication":     "Electronics & Communication",
	"electronicsandtelecommunication": "Electronics & Communication",
	"electronics":                     "Electronics & Communication",
	"electricalelectronics":           "Electrical Engineering",
	"electrical":                      "Electrical Engineering",
	"civil":                           "Civil Engineering",
	"mechanical":                      "Mechanical Engineering",
	"english":                         "English Literature",
	"englishlanguage":                 "English Literature",
	"englishlanguageandliterature":    "English Literature",
	"masscommunicationandjournalism":  "Mass Communication",
	"journalism":                      "Media Studies",
	"politicalsciences":               "Political Science",
	"management":                      "Post Graduate Management",
	"businessadministration":          "Business Administration",
	"generalmedicine":                 "General Medicine",
	"medicine":                        "General Medicine",
	"pcm":                             "Physics, Chemistry & Mathematics",
	"physicschemistrymathematics":     "Physics, Chemistry & Mathematics",
	"accountingandfinance":            "Accounting & Finance",
}

// parseCourseDoc splits "Computer Science and Engineering (4 Years, Bachelor of
// Technology)" into branch + degree + duration. A string with no parenthesised
// degree is not classifiable and is reported as unmapped.
func parseCourseDoc(s string) (branch, degree string, years int, ok bool) {
	s = collapseSpace(s)
	open := strings.LastIndex(s, "(")
	if open < 0 || !strings.HasSuffix(s, ")") {
		return "", "", 0, false
	}
	inner := s[open+1 : len(s)-1]
	parts := strings.Split(inner, ",")
	if len(parts) < 2 {
		return "", "", 0, false
	}
	dur := strings.TrimSpace(parts[0])
	dur = strings.ToLower(dur)
	dur = strings.ReplaceAll(dur, "years", "")
	dur = strings.ReplaceAll(dur, "year", "")
	if n, err := strconv.Atoi(strings.TrimSpace(dur)); err == nil {
		years = n
	}
	degreeRaw := strings.Join(parts[1:], ",")
	degreeRaw = strings.ToLower(collapseSpace(degreeRaw))
	degreeRaw = strings.NewReplacer("&", " and ", ".", "", ",", "", "  ", " ").Replace(degreeRaw)
	degreeRaw = collapseSpace(degreeRaw)
	if d, ok := degreeAliases[degreeRaw]; ok {
		return strings.TrimSpace(s[:open]), d, years, true
	}
	// "Bachelor of Science in Nursing" — keep the trailing subject as branch.
	if i := strings.Index(degreeRaw, " in "); i > 0 {
		if d, ok := degreeAliases[strings.TrimSpace(degreeRaw[:i])]; ok {
			subject := strings.TrimSpace(degreeRaw[i+4:])
			br := strings.TrimSpace(s[:open])
			if br == "" {
				br = subject
			}
			return br, d, years, true
		}
	}
	return strings.TrimSpace(s[:open]), "", years, false
}

// resolveCourses fills c.Courses for every documented course string that maps
// cleanly to an active (degree, branch) taxonomy definition, and records the
// rest for the report.
func (d *dataset) resolveCourses(defs []courseDef) {
	ix := buildCourseIndex(defs)
	seen := map[string]map[string]bool{}
	unmapped := map[string]int{}
	noDegree := 0
	var examples []string
	for _, c := range d.colleges {
		if len(c.CourseDocs) == 0 {
			continue
		}
		if seen[c.AISHE] == nil {
			seen[c.AISHE] = map[string]bool{}
		}
		for _, raw := range c.CourseDocs {
			branch, degree, _, ok := parseCourseDoc(raw)
			if !ok || degree == "" {
				noDegree++
				if len(examples) < 8 {
					examples = append(examples, raw)
				}
				continue
			}
			def, found := lookupDef(ix, degree, branch)
			if !found {
				unmapped[degree+" | "+collapseSpace(branch)]++
				continue
			}
			if seen[c.AISHE][def.ID] {
				continue
			}
			seen[c.AISHE][def.ID] = true
			c.Courses = append(c.Courses, course{
				DefinitionID: def.ID,
				Degree:       def.Degree,
				Branch:       def.Branch,
				Shortform:    def.Shortform,
				Level:        def.Level,
				Duration:     def.Duration,
				Raw:          raw,
			})
			d.coursesMapped++
		}
	}
	d.coursesNoDegree = noDegree
	d.courseExamples = examples
	d.coursesUnmapped = make([]string, 0, len(unmapped))
	type kv struct {
		k string
		v int
	}
	var list []kv
	for k, v := range unmapped {
		list = append(list, kv{k, v})
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].v != list[j].v {
			return list[i].v > list[j].v
		}
		return list[i].k < list[j].k
	})
	for _, e := range list {
		d.coursesUnmapped = append(d.coursesUnmapped, fmt.Sprintf("%s (%d)", e.k, e.v))
	}
}

func lookupDef(ix *courseIndex, degree, branch string) (courseDef, bool) {
	byBranch := ix.byDegree[degree]
	if byBranch == nil {
		return courseDef{}, false
	}
	key := normalizeBranch(branch)
	if def, ok := byBranch[key]; ok {
		return def, true
	}
	if alias, ok := branchAliases[key]; ok {
		if def, ok := byBranch[normalizeBranch(alias)]; ok {
			return def, true
		}
	}
	// No fuzzy matching: "Computer Science and Business Systems" must not
	// silently become "Computer Science". An unmapped course is reported so the
	// admin course catalog can be extended deliberately.
	return courseDef{}, false
}
