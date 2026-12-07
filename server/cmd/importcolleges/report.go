package main

import (
	"fmt"
	"sort"
	"strings"
)

// printReport writes the human-readable run summary. It is the deliverable of
// --dry-run, so it names every file, the mapping decisions and the exact reason
// a row was skipped.
func (d *dataset) printReport(res *importResult, opt options) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }

	line("AARVETHU college dataset import — %s", map[bool]string{true: "DRY RUN (nothing written)", false: "WRITE RUN"}[opt.dryRun])
	line("dataset: %s", d.dir)
	line("as of:   %s", d.asOf.Format("2006-01-02"))
	line("publish: %v   courses: %v   limit: %d   states: %q", opt.publish, !opt.noCourses, opt.limit, opt.states)
	line("")

	line("Files (%d state CSVs):", len(d.recordCounts))
	total := 0
	for _, rc := range d.recordCounts {
		line("  %-42s %6d rows", rc.path, rc.rows)
		total += rc.rows
	}
	line("  %-42s %6d rows", "TOTAL college records", total)
	line("")

	line("Colleges loaded: %d   course strings: %d   rows with documented courses: %d",
		len(d.colleges), d.courseStrings, d.rowsWithCourses)

	if len(d.stateAliases) > 0 {
		line("")
		line("State normalization:")
		keys := make([]string, 0, len(d.stateAliases))
		for k := range d.stateAliases {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			line("  %-60s %d", k, d.stateAliases[k])
		}
	}
	if len(d.critical) > 0 {
		line("")
		line("UNMAPPED STATES (rows skipped): %d", len(d.critical))
		for i, c := range d.critical {
			if i >= 10 {
				line("  ... and %d more", len(d.critical)-10)
				break
			}
			line("  %s", c)
		}
	}

	// Category / ownership distribution.
	cat := map[string]int{}
	own := map[string]int{}
	for _, c := range d.colleges {
		cat[c.InstitutionType]++
		own[c.Ownership]++
	}
	line("")
	line("Category distribution (system.college_categories.name):")
	for _, k := range sortedKeys(cat) {
		line("  %-36s %6d", k, cat[k])
	}
	line("")
	line("Ownership distribution (ownership_type):")
	for _, k := range sortedKeys(own) {
		line("  %-20s %6d", k, own[k])
	}

	line("")
	line("Course mapping (Discipline -> Degree -> Branch):")
	line("  mapped course rows:     %d", d.coursesMapped)
	line("  no degree in string:    %d strings", d.coursesNoDegree)
	line("  unmapped (degree+branch not in course_definitions): %d distinct", len(d.coursesUnmapped))
	for i, u := range d.coursesUnmapped {
		if i >= 25 {
			line("    ... and %d more (extend the admin Course Catalog to map them)", len(d.coursesUnmapped)-25)
			break
		}
		line("    %s", u)
	}
	if len(d.courseExamples) > 0 {
		line("  examples without a degree: %s", strings.Join(d.courseExamples, " | "))
	}

	if res == nil {
		line("")
		line("No database summary (dry run ran offline or the database was unreachable).")
		return writeOut(b.String())
	}

	line("")
	line("Database decisions:")
	line("  existing colleges in catalog: %d", res.ExistingTotal)
	line("  insert (new information listing): %d", res.Inserted)
	line("  update (same AISHE code, re-run): %d", res.Updated)
	line("  adopt (existing partner, code stamped, listing untouched): %d", res.Adopted)
	line("  course rows written: %d", res.CoursesInserted)
	skippedTotal := 0
	for _, n := range res.Skipped {
		skippedTotal += n
	}
	line("  skipped: %d", skippedTotal)
	reasons := make([]string, 0, len(res.Skipped))
	for k := range res.Skipped {
		reasons = append(reasons, k)
	}
	sort.Strings(reasons)
	for _, r := range reasons {
		line("    %-62s %5d  e.g. %s", r, res.Skipped[r], strings.Join(res.SkippedExamples[r], "; "))
	}
	if len(res.SchemaNotes) > 0 {
		line("")
		line("Schema warnings:")
		for _, n := range res.SchemaNotes {
			line("  - %s", n)
		}
	}

	line("")
	if opt.dryRun {
		line("Dry run only — no rows were written (the transaction was rolled back).")
	} else {
		line("Import committed.")
	}
	return writeOut(b.String())
}

func writeOut(s string) error {
	fmt.Print(s)
	return nil
}

func sortedKeys(m map[string]int) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}
