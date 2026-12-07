package main

import (
	"context"
	"fmt"
	"log/slog"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
)

// importResult is the decision ledger a run (or a dry run) produced.
type importResult struct {
	Inserted        int
	Updated         int
	Adopted         int // existing partner matched by AISHE code or name: code stamped, data untouched
	Skipped         map[string]int
	SkippedExamples map[string][]string
	CoursesInserted int
	CoursesSkipped  int
	ExistingTotal   int
	SchemaNotes     []string
}

func newResult() *importResult {
	return &importResult{
		Skipped:         map[string]int{},
		SkippedExamples: map[string][]string{},
	}
}

func (r *importResult) skip(reason, id string) {
	r.Skipped[reason]++
	if len(r.SkippedExamples[reason]) < 5 {
		r.SkippedExamples[reason] = append(r.SkippedExamples[reason], id)
	}
}

// supportedColumns reports which optional columns this database has. A dry run
// needs to name pending migrations instead of failing on a missing column; a
// real run refuses before writing a single row.
func supportedColumns(ctx context.Context, tx pgx.Tx) (map[string]bool, error) {
	rows, err := tx.Query(ctx, `
		SELECT table_name || '.' || column_name
		  FROM information_schema.columns
		 WHERE table_schema = 'catalog'
		   AND table_name IN ('colleges', 'course_definitions')`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]bool{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		out[name] = true
	}
	return out, rows.Err()
}

// openImportWindow relaxes only the FORCE flag on the tables the importer
// writes, inside the caller's transaction. Policies themselves are untouched
// and the flag is restored by closeImportWindow, mirroring cmd/migrate.
func openImportWindow(ctx context.Context, tx pgx.Tx) error {
	for _, tbl := range []string{
		"catalog.colleges",
		"catalog.college_legal",
		"catalog.courses",
		"catalog.college_category_links",
	} {
		if _, err := tx.Exec(ctx, "ALTER TABLE "+tbl+" NO FORCE ROW LEVEL SECURITY"); err != nil {
			return fmt.Errorf("open import window on %s (the owner DSN, e.g. DB_MAINT_DSN, is required): %w", tbl, err)
		}
	}
	return nil
}

func closeImportWindow(ctx context.Context, tx pgx.Tx) error {
	for _, tbl := range []string{
		"catalog.colleges",
		"catalog.college_legal",
		"catalog.courses",
		"catalog.college_category_links",
	} {
		if _, err := tx.Exec(ctx, "ALTER TABLE "+tbl+" FORCE ROW LEVEL SECURITY"); err != nil {
			return fmt.Errorf("restore FORCE RLS on %s: %w", tbl, err)
		}
	}
	return nil
}

func importColleges(ctx context.Context, tx pgx.Tx, ds *dataset, opt options) (*importResult, error) {
	res := newResult()
	cols, err := supportedColumns(ctx, tx)
	if err != nil {
		return nil, err
	}
	for col, name := range map[string]string{
		"colleges.external_source":   "112_v4_college_dataset_import.sql",
		"colleges.external_code":     "112_v4_college_dataset_import.sql",
		"colleges.source_provenance": "103_v4_batch1_ui_completion.sql",
		"colleges.last_checked_at":   "103_v4_batch1_ui_completion.sql",
	} {
		if !cols[col] {
			res.SchemaNotes = append(res.SchemaNotes, fmt.Sprintf("missing catalog.%s (apply %s)", col, name))
		}
	}
	sort.Strings(res.SchemaNotes)
	if len(res.SchemaNotes) > 0 && !opt.dryRun {
		return nil, fmt.Errorf("database schema is behind: %s — run: go run ./cmd/migrate/ --apply-pending --confirm-host=<host>", strings.Join(res.SchemaNotes, "; "))
	}

	defs, err := loadCourseDefs(ctx, tx, cols["course_definitions.discipline"])
	if err != nil {
		return nil, err
	}
	if !opt.noCourses {
		ds.resolveCourses(defs)
	}

	existing, err := loadExisting(ctx, tx, cols)
	if err != nil {
		return nil, err
	}
	res.ExistingTotal = existing.Total()
	slog.Info("existing catalog", "colleges", existing.Total(), "with_external_code", len(existing.byCode), "with_aishe", len(existing.byAISHE))

	// Decide per row before touching the database so the report and the write
	// always agree.
	var toInsert []*college
	var toAdopt []*college
	seenName := map[string]string{}
	for _, c := range ds.colleges {
		switch {
		case c.AISHE == "" || c.Name == "" || c.State == "" || c.District == "":
			res.skip("missing required field", c.AISHE+" "+c.Name)
		case existing.byCode[batchTag+"|"+c.AISHE] != "":
			// A college this importer created earlier: update it in place.
			toInsert = append(toInsert, c)
		case existing.byAISHE[c.AISHE] != "":
			// A partner already recorded this AISHE code in college_legal:
			// stamp the external code, never change its listing.
			c.externalCollegeID = existing.byAISHE[c.AISHE]
			toAdopt = append(toAdopt, c)
		case existing.byNormName[normKey(c.Name, c.District)] != "":
			c.externalCollegeID = existing.byNormName[normKey(c.Name, c.District)]
			toAdopt = append(toAdopt, c)
		default:
			key := normKey(c.Name, c.District)
			if prior, ok := seenName[key]; ok {
				res.skip("duplicate name+district in dataset (kept "+prior+")", c.AISHE+" "+c.Name)
				continue
			}
			seenName[key] = c.AISHE
			toInsert = append(toInsert, c)
		}
	}
	// Stable order makes a --limit smoke test reproducible.
	sort.Slice(toInsert, func(i, j int) bool { return toInsert[i].AISHE < toInsert[j].AISHE })
	sort.Slice(toAdopt, func(i, j int) bool { return toAdopt[i].AISHE < toAdopt[j].AISHE })

	for _, c := range toInsert {
		if existing.byCode[batchTag+"|"+c.AISHE] != "" {
			res.Updated++
		} else {
			res.Inserted++
		}
	}

	if opt.verbose {
		for _, c := range toInsert {
			slog.Info("insert", "aishe", c.AISHE, "name", c.Name, "state", c.State, "category", c.InstitutionType, "courses", len(c.Courses))
		}
	}

	if opt.dryRun && len(res.SchemaNotes) > 0 {
		// The write path needs columns this database does not have yet. The
		// decisions above are still the answer a run would produce; report them
		// and name the migrations instead of failing on a missing column.
		res.Adopted = len(toAdopt)
		return res, nil
	}

	if err := adoptColleges(ctx, tx, toAdopt, ds, res); err != nil {
		return nil, err
	}
	if err := upsertColleges(ctx, tx, toInsert, ds, opt, res); err != nil {
		return nil, err
	}
	if !opt.noCourses {
		if err := upsertCourses(ctx, tx, toInsert, res); err != nil {
			return nil, err
		}
	}
	return res, nil
}

func loadCourseDefs(ctx context.Context, tx pgx.Tx, hasDiscipline bool) ([]courseDef, error) {
	discipline := "''"
	if hasDiscipline {
		discipline = "coalesce(discipline, '')"
	}
	q := `SELECT id::text, degree, branch, shortform, level, duration, ` + discipline + `
	        FROM catalog.course_definitions
	       WHERE active`
	rows, err := tx.Query(ctx, q)
	if err != nil {
		return nil, fmt.Errorf("load course definitions: %w", err)
	}
	defer rows.Close()
	var defs []courseDef
	for rows.Next() {
		var d courseDef
		if err := rows.Scan(&d.ID, &d.Degree, &d.Branch, &d.Shortform, &d.Level, &d.Duration, &d.Discipline); err != nil {
			return nil, err
		}
		defs = append(defs, d)
	}
	return defs, rows.Err()
}

type existingCatalog struct {
	total      int
	byCode     map[string]string // "source|code" -> college id
	byAISHE    map[string]string // uppercase AISHE -> college id (from college_legal)
	byNormName map[string]string // normalized name+district -> college id
}

func (e existingCatalog) Total() int { return e.total }

func loadExisting(ctx context.Context, tx pgx.Tx, cols map[string]bool) (existingCatalog, error) {
	e := existingCatalog{
		byCode:     map[string]string{},
		byAISHE:    map[string]string{},
		byNormName: map[string]string{},
	}
	if _, err := tx.Exec(ctx, "SET LOCAL search_path TO catalog, public"); err != nil {
		return e, err
	}
	srcExpr, codeExpr := "''", "''"
	if cols["colleges.external_source"] {
		srcExpr = "coalesce(external_source, '')"
	}
	if cols["colleges.external_code"] {
		codeExpr = "coalesce(external_code, '')"
	}
	rows, err := tx.Query(ctx, `
		SELECT id::text,
		       `+srcExpr+`,
		       `+codeExpr+`,
		       lower(btrim(name)),
		       lower(btrim(coalesce(district, '')))
		  FROM catalog.colleges
		 WHERE deleted_at IS NULL`)
	if err != nil {
		return e, fmt.Errorf("load existing colleges: %w", err)
	}
	for rows.Next() {
		var id, src, code, name, district string
		if err := rows.Scan(&id, &src, &code, &name, &district); err != nil {
			rows.Close()
			return e, err
		}
		if code != "" {
			e.byCode[src+"|"+code] = id
		}
		e.byNormName[normKey(name, district)] = id
		e.total++
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return e, err
	}

	rows, err = tx.Query(ctx, `
		SELECT college_id::text, upper(btrim(coalesce(aishe, '')))
		  FROM catalog.college_legal
		 WHERE btrim(coalesce(aishe, '')) <> ''`)
	if err != nil {
		return e, fmt.Errorf("load existing AISHE codes: %w", err)
	}
	for rows.Next() {
		var id, code string
		if err := rows.Scan(&id, &code); err != nil {
			rows.Close()
			return e, err
		}
		if _, dup := e.byAISHE[code]; !dup {
			e.byAISHE[code] = id
		}
	}
	rows.Close()
	return e, rows.Err()
}

func normKey(name, district string) string {
	clean := func(s string) string {
		v := strings.ToLower(s)
		v = strings.NewReplacer("&", "and", "'", "", "\"", "", ".", "", ",", "", "-", " ").Replace(v)
		return strings.Join(strings.Fields(v), " ")
	}
	return clean(name) + "|" + clean(district)
}

func provenance(ds *dataset) string {
	return fmt.Sprintf("AISHE institutional directory (%s, as of %s); curated by AARVETHU from public data",
		strings.TrimPrefix(defaultDataset, "aarvethu-changes/"), ds.asOf.Format("2006-01-02"))
}

func collegeCode(aishe string) string {
	return "ARV-AISHE-" + strings.ToUpper(aishe)
}

// adoptColleges stamps the external code on an existing (partner) college that
// the directory matches, and records only the listing's last-checked date.
// Listing type, category, contact details and courses are never changed.
func adoptColleges(ctx context.Context, tx pgx.Tx, rows []*college, ds *dataset, res *importResult) error {
	for _, c := range rows {
		if _, err := tx.Exec(ctx, `
			UPDATE catalog.colleges
			   SET external_source = $2,
			       external_code   = $3,
			       last_checked_at = $4,
			       updated_at      = now()
			 WHERE id = $1`,
			c.externalCollegeID, batchTag, c.AISHE, ds.asOf); err != nil {
			return fmt.Errorf("adopt college %s: %w", c.AISHE, err)
		}
		if _, err := tx.Exec(ctx, `
			UPDATE catalog.college_legal
			   SET aishe = $2
			 WHERE college_id = $1 AND btrim(coalesce(aishe, '')) = ''`,
			c.externalCollegeID, c.AISHE); err != nil {
			return fmt.Errorf("adopt college_legal %s: %w", c.AISHE, err)
		}
		res.Adopted++
	}
	return nil
}

func upsertColleges(ctx context.Context, tx pgx.Tx, rows []*college, ds *dataset, opt options, res *importResult) error {
	if len(rows) == 0 {
		return nil
	}
	if _, err := tx.Exec(ctx, `
		CREATE TEMP TABLE IF NOT EXISTS tmp_import_colleges (
			external_code    TEXT PRIMARY KEY,
			name             TEXT NOT NULL,
			college_code     TEXT NOT NULL,
			institution_type TEXT NOT NULL,
			ownership        TEXT NOT NULL,
			state            TEXT NOT NULL,
			city             TEXT NOT NULL,
			district         TEXT NOT NULL,
			website          TEXT,
			established_year INT,
			description      TEXT,
			source_provenance TEXT,
			published        BOOLEAN NOT NULL,
			publish_at       TIMESTAMPTZ,
			last_checked_at  TIMESTAMPTZ
		) ON COMMIT DROP`); err != nil {
		return fmt.Errorf("create staging table: %w", err)
	}

	// published_at is only meaningful for a published listing.
	var publishAt any
	if opt.publish {
		publishAt = ds.asOf
	}
	copyRows := make([][]any, 0, len(rows))
	for _, c := range rows {
		copyRows = append(copyRows, []any{
			c.AISHE, c.Name, collegeCode(c.AISHE), c.InstitutionType, c.Ownership,
			c.State, c.District, c.District, nullString(c.Website), nullInt(c.EstablishedYear),
			nullString(c.Description), provenance(ds), opt.publish, publishAt, ds.asOf,
		})
	}
	if _, err := tx.CopyFrom(ctx, pgx.Identifier{"tmp_import_colleges"},
		[]string{"external_code", "name", "college_code", "institution_type", "ownership",
			"state", "city", "district", "website", "established_year", "description",
			"source_provenance", "published", "publish_at", "last_checked_at"},
		pgx.CopyFromRows(copyRows)); err != nil {
		return fmt.Errorf("stage colleges: %w", err)
	}

	// Inserted/Updated counts were decided from the pre-write catalog snapshot,
	// so this statement only has to be correct, not to report.
	if _, err := tx.Exec(ctx, `
		INSERT INTO catalog.colleges
			(name, college_code, institution_type, ownership, state, city, district,
			 website, established_year, description, listing_type, listing_published,
			 published_at, source_provenance, last_checked_at,
			 external_source, external_code)
		SELECT name, college_code, institution_type, ownership::ownership_type,
		       state, city, district, website, established_year, description,
		       'information_listing', published, publish_at, source_provenance,
		       last_checked_at, '`+batchTag+`', external_code
		  FROM tmp_import_colleges
		ON CONFLICT (external_source, external_code)
			WHERE external_code IS NOT NULL AND external_code <> ''
		DO UPDATE SET
			name             = excluded.name,
			institution_type = excluded.institution_type,
			ownership        = excluded.ownership,
			state            = excluded.state,
			city             = excluded.city,
			district         = excluded.district,
			website          = excluded.website,
			established_year = excluded.established_year,
			description      = excluded.description,
			source_provenance = excluded.source_provenance,
			last_checked_at  = excluded.last_checked_at,
			listing_published = CASE WHEN catalog.colleges.listing_type = 'information_listing'
			                         THEN excluded.listing_published
			                         ELSE catalog.colleges.listing_published END,
			published_at     = CASE WHEN catalog.colleges.listing_type = 'information_listing'
			                         THEN excluded.published_at
			                         ELSE catalog.colleges.published_at END,
			updated_at       = now()
		WHERE catalog.colleges.listing_type = 'information_listing'`); err != nil {
		return fmt.Errorf("upsert colleges: %w", err)
	}
	return nil
}

// upsertCourses replaces the dataset-derived course rows of every information
// listing this run touched. Courses are wholly derived, so delete+insert inside
// the import transaction is idempotent. Verified partners are never listed here.
func upsertCourses(ctx context.Context, tx pgx.Tx, rows []*college, res *importResult) error {
	for _, c := range rows {
		if len(c.Courses) == 0 {
			continue
		}
		if _, err := tx.Exec(ctx, `
			DELETE FROM catalog.courses co
			 USING catalog.colleges c
			 WHERE co.college_id = c.id
			   AND c.external_source = $1
			   AND c.external_code = $2`, batchTag, c.AISHE); err != nil {
			return fmt.Errorf("clear courses for %s: %w", c.AISHE, err)
		}
		for _, cr := range c.Courses {
			tag, err := tx.Exec(ctx, `
				INSERT INTO catalog.courses
					(college_id, course_code, name, degree, department, duration,
					 seat_status, course_definition_id)
				SELECT c.id, $3, $4, $5, $6, $7, 'information_only', $8
				  FROM catalog.colleges c
				 WHERE c.external_source = $1 AND c.external_code = $2`,
				batchTag, c.AISHE,
				fmt.Sprintf("AISHE-%s", cr.Shortform),
				cr.Degree+" "+cr.Shortform,
				cr.Degree, cr.Branch, cr.Duration, cr.DefinitionID)
			if err != nil {
				return fmt.Errorf("insert course %s for %s: %w", cr.Raw, c.AISHE, err)
			}
			res.CoursesInserted += int(tag.RowsAffected())
		}
	}
	return nil
}

func nullString(s string) any {
	if strings.TrimSpace(s) == "" {
		return nil
	}
	return s
}

func nullInt(n int) any {
	if n == 0 {
		return nil
	}
	return n
}
