// course_definitions.go — the platform-owned course taxonomy
// (catalog.course_definitions, migration 086).
//
// A college does not design a course any more; it picks a definition and the
// identity is DERIVED. This file owns that vocabulary end to end: the model, the
// validation that stops an admin (or a college) from inventing a broken
// definition, the repository reads every surface shares, and the admin CRUD.
//
// Why the identity must be exactly degree + branch + shortform (nothing else):
//
//	degree    "B.Tech"      — controlled, so "B.Tech"/"BTech"/"b.tech" stop being
//	                           three different things that a regex must guess at.
//	branch    "Computer Science" — the human-readable subject, one per degree.
//	shortform "CSE"         — what is typed inline ("B.Tech CSE") and matched
//	                           exactly by a consultant's specialties.
//
// Nothing else belongs in identity. duration, eligibility, exam, admission route,
// seats and fees are per-course OPERATIONAL facts a college genuinely owns and
// this change deliberately leaves them alone — only the triple is governed.
package catalog

import (
	"context"
	"errors"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// CourseLevels is the closed level vocabulary (migration 086's CHECK). It is the
// value behind every ?courseLevel= filter and every sidebar badge, so it is
// shared rather than restated per query.
var CourseLevels = []string{"ug", "pg", "diploma", "phd"}

// CourseLevelLabels maps a stored level to its display label. The client owns
// presentation, but the admin console renders a raw value otherwise and
// "diploma" in a Super-Admin table reads like a defect.
var CourseLevelLabels = map[string]string{
	"ug":      "Undergraduate",
	"pg":      "Postgraduate",
	"diploma": "Diploma",
	"phd":     "Doctorate",
}

// CourseDefinition is one row of catalog.course_definitions.
//
// OfferingCount is the number of college offerings that point at this
// definition (admin-console only). It is what makes "deactivate rather than
// delete" an informed choice, and what lets the delete path return a real 409
// instead of an opaque FK violation.
type CourseDefinition struct {
	ID            string `json:"id"`
	Discipline    string `json:"discipline"`
	Degree        string `json:"degree"`
	Branch        string `json:"branch"`
	Shortform     string `json:"shortform"`
	Level         string `json:"level"`
	Duration      string `json:"duration"`
	Active        bool   `json:"active"`
	SortOrder     int    `json:"sort_order"`
	OfferingCount int    `json:"offering_count"`
}

// DisplayName is the derived course name — the ONLY way a course name is ever
// produced. "B.Tech" + "CSE" → "B.Tech CSE".
func (d CourseDefinition) DisplayName() string {
	if d.Degree == "" && d.Shortform == "" {
		return d.Branch
	}
	if d.Shortform == "" {
		return d.Degree
	}
	return d.Degree + " " + d.Shortform
}

// courseShortformRe mirrors ck_course_definitions_shortform. Checked in Go so an
// admin gets "Shortform must be uppercase letters, numbers or & + . - (max 12)"
// instead of a raw 23514; the CHECK stays the outer wall.
var courseShortformRe = regexp.MustCompile(`^[A-Z0-9&.+-]{1,12}$`)

// normalizeCourseDefinition canonicalizes the identity values plus duration in
// ONE place, shared by validation and the write path, so the value that passes
// validation is exactly the value persisted.
//
// Degree and branch keep their display case on purpose: a college recognises
// "B.Tech" and forcing Title case would show "B.tech" on every public profile.
// Only surrounding whitespace is removed and the shortform is upper-cased.
// Case/punctuation equivalence itself is enforced at the storage layer by the
// 089 functional unique indexes, never by rewriting the display value.
func normalizeCourseDefinition(d CourseDefinition) CourseDefinition {
	d.Discipline = strings.TrimSpace(d.Discipline)
	if d.Discipline == "" {
		d.Discipline = "General"
	}
	d.Degree = strings.TrimSpace(d.Degree)
	d.Branch = strings.TrimSpace(d.Branch)
	d.Shortform = strings.ToUpper(strings.TrimSpace(d.Shortform))
	d.Duration = strings.TrimSpace(d.Duration)
	return d
}

// ValidateCourseDefinition enforces migration 086's CHECKs and normalizes the
// three identity values (trimmed; shortform upper-cased). Normalizing here
// rather than in the UI is what makes "btech " and "B.Tech" the same degree for
// every consumer, including a hand-written curl call.
func ValidateCourseDefinition(d CourseDefinition) error {
	d = normalizeCourseDefinition(d)

	if len(d.Degree) < 1 || len(d.Degree) > 40 {
		return phttp.NewBadRequest("Degree must be 1–40 characters (e.g. B.Tech).")
	}
	if len(d.Branch) < 1 || len(d.Branch) > 80 {
		return phttp.NewBadRequest("Branch must be 1–80 characters (e.g. Computer Science).")
	}
	if !courseShortformRe.MatchString(d.Shortform) {
		return phttp.NewBadRequest("Shortform must be 1–12 uppercase letters, numbers or & + . - (e.g. CSE).")
	}
	if !validCourseLevel(d.Level) {
		return phttp.NewBadRequest("Level must be one of ug, pg, diploma, phd.")
	}
	if d.Duration == "" {
		return phttp.NewBadRequest("Duration is required (e.g. 4 years).")
	}
	if len(d.Duration) > 40 {
		return phttp.NewBadRequest("Duration must be at most 40 characters.")
	}
	return nil
}

func validCourseLevel(level string) bool {
	for _, l := range CourseLevels {
		if level == l {
			return true
		}
	}
	return false
}

// ListCourseDefinitions returns the taxonomy. activeOnly is what the public
// endpoint and the college picker use; the admin console asks for everything so
// it can show (and re-activate) a retired definition.
func (r *Repository) ListCourseDefinitions(ctx context.Context, tx pgx.Tx, activeOnly bool) ([]CourseDefinition, error) {
	query := `
		SELECT d.id::text, d.discipline, d.degree, d.branch, d.shortform, d.level, d.duration,
		       d.active, d.sort_order, COUNT(co.id) AS offering_count
		FROM catalog.course_definitions d
		LEFT JOIN catalog.courses co ON co.course_definition_id = d.id AND NOT co.archived
		WHERE ($1 = false OR d.active)
		GROUP BY d.id
		ORDER BY d.sort_order, d.degree, d.shortform`
	rows, err := tx.Query(ctx, query, activeOnly)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CourseDefinition{}
	for rows.Next() {
		var d CourseDefinition
		if err := rows.Scan(&d.ID, &d.Discipline, &d.Degree, &d.Branch, &d.Shortform, &d.Level, &d.Duration,
			&d.Active, &d.SortOrder, &d.OfferingCount); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

// GetCourseDefinition returns one definition by id, or ErrNotFound.
func (r *Repository) GetCourseDefinition(ctx context.Context, tx pgx.Tx, id string) (*CourseDefinition, error) {
	var d CourseDefinition
	err := tx.QueryRow(ctx, `
		SELECT d.id::text, d.discipline, d.degree, d.branch, d.shortform, d.level, d.duration,
		       d.active, d.sort_order,
		       (SELECT COUNT(*) FROM catalog.courses co
		        WHERE co.course_definition_id = d.id AND NOT co.archived)
		FROM catalog.course_definitions d
		WHERE d.id = $1::uuid`, id).
		Scan(&d.ID, &d.Discipline, &d.Degree, &d.Branch, &d.Shortform, &d.Level, &d.Duration,
			&d.Active, &d.SortOrder, &d.OfferingCount)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// GetActiveCourseDefinition is the read the course write path uses. It is
// deliberately stricter than GetCourseDefinition: a college may only offer a
// definition the Super Admin has left active, so retiring a definition closes
// the door to new offerings without orphaning the colleges already offering it.
func (r *Repository) GetActiveCourseDefinition(ctx context.Context, tx pgx.Tx, id string) (*CourseDefinition, error) {
	d, err := r.GetCourseDefinition(ctx, tx, id)
	if err != nil {
		return nil, err
	}
	if !d.Active {
		return nil, phttp.NewBadRequest("That course is no longer available to add. Choose another course.")
	}
	return d, nil
}

// CreateCourseDefinition inserts a definition and returns the stored row.
func (r *Repository) CreateCourseDefinition(ctx context.Context, tx pgx.Tx, d CourseDefinition) (*CourseDefinition, error) {
	d = normalizeCourseDefinition(d)
	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO catalog.course_definitions (discipline, degree, branch, shortform, level, duration, active, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
		RETURNING id::text`,
		d.Discipline, d.Degree, d.Branch, d.Shortform, d.Level, d.Duration, d.Active, d.SortOrder).Scan(&id)
	if err != nil {
		return nil, err
	}
	return r.GetCourseDefinition(ctx, tx, id)
}

// UpdateCourseDefinition updates every editable attribute of a definition.
//
// A rename propagates: every course offering it rewrites its own derived
// name/degree/duration mirrors in the same transaction, so a public profile can
// never show the old label beside the new one. That is the whole reason the
// mirrors are derived rather than typed.
func (r *Repository) UpdateCourseDefinition(ctx context.Context, tx pgx.Tx, d CourseDefinition) error {
	d = normalizeCourseDefinition(d)
	tag, err := tx.Exec(ctx, `
		UPDATE catalog.course_definitions
		SET discipline=$2, degree=$3, branch=$4, shortform=$5, level=$6, duration=$7,
		    active=$8, sort_order=$9, updated_at=now()
		WHERE id=$1::uuid`,
		d.ID, d.Discipline, d.Degree, d.Branch, d.Shortform, d.Level,
		d.Duration, d.Active, d.SortOrder)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return r.syncCourseMirrors(ctx, tx, d.ID)
}

// syncCourseMirrors rewrites the deprecated display columns for every offering of
// one definition. Split out because both the update path and the delete path need
// it: deleting a definition soft-archives its courses first, and each archive must
// land with mirrors consistent.
func (r *Repository) syncCourseMirrors(ctx context.Context, tx pgx.Tx, definitionID string) error {
	_, err := tx.Exec(ctx, `
		UPDATE catalog.courses co
		SET name = d.degree || ' ' || d.shortform,
		    degree = d.degree,
		    duration = d.duration,
		    updated_at = now()
		FROM catalog.course_definitions d
		WHERE d.id = co.course_definition_id AND d.id = $1::uuid`, definitionID)
	return err
}

// DeleteCourseDefinition removes a definition that no college offers.
//
// A definition still referenced by any offering (archived ones included — their
// history must stay readable) returns the FK violation, which the handler maps to
// a 409 telling the admin to deactivate instead. Hard delete is offered only
// because the console needs a real delete; the soft path is the safe one.
func (r *Repository) DeleteCourseDefinition(ctx context.Context, tx pgx.Tx, id string) error {
	tag, err := tx.Exec(ctx, `DELETE FROM catalog.course_definitions WHERE id=$1::uuid`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// IsCourseDefinitionInUse reports whether any offering references a definition.
func (r *Repository) IsCourseDefinitionInUse(ctx context.Context, tx pgx.Tx, id string) (bool, error) {
	var n int
	err := tx.QueryRow(ctx,
		`SELECT COUNT(*) FROM catalog.courses WHERE course_definition_id = $1::uuid`, id).Scan(&n)
	return n > 0, err
}

// CourseDefinitionConflict maps the unique indexes onto a message naming the
// exact constraint that was hit, because "B.Tech + CSE already exists" and
// "B.Tech + Computer Science + CSE already exists" are different mistakes an
// admin can make and neither is helped by a generic 409.
//
// Each pair is listed because 086's original case-sensitive constraints
// (uk_*) and 089's case/punctuation-insensitive functional indexes (uq_*_ci)
// can each raise the violation depending on the database's migration state; the
// operator-facing message must be identical either way.
func CourseDefinitionConflict(err error) (message string, ok bool) {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
		return "", false
	}
	switch pgErr.ConstraintName {
	case "uk_course_definitions_shortform", "uq_course_definitions_shortform_ci":
		return "That shortform is already used under this degree. Pick a different one.", true
	case "uk_course_definitions_triple", "uq_course_definitions_triple_ci":
		return "That degree, branch and shortform combination already exists.", true
	default:
		return "A course definition with that identity already exists.", true
	}
}

// CourseDefinitionInUse reports whether err is the FK violation raised by
// deleting a definition a college still offers, so the handler can answer 409
// instead of leaking a 500 (or, worse, reporting success).
func CourseDefinitionInUse(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

// CourseDefinitionLevelsByDegree returns the distinct levels grouped by degree.
// It exists so the client never has to re-derive the level of a degree from its
// own copy of the vocabulary — the same reason it reads the shortforms from the
// taxonomy rather than from a hardcoded list.
func CourseDefinitionLevels(defs []CourseDefinition) map[string][]string {
	seen := map[string]map[string]bool{}
	for _, d := range defs {
		if !d.Active {
			continue
		}
		if seen[d.Degree] == nil {
			seen[d.Degree] = map[string]bool{}
		}
		seen[d.Degree][d.Level] = true
	}
	out := map[string][]string{}
	for degree, levels := range seen {
		list := make([]string, 0, len(levels))
		for _, l := range CourseLevels {
			if levels[l] {
				list = append(list, l)
			}
		}
		out[degree] = list
	}
	return out
}
