// Package catalog — cutoff repository.
// Read-only cutoffs for the Cutoff Predictor page. Because catalog.college_admission
// is FORCE-RLS and invisible to a student-context SELECT, this queries the
// SECURITY DEFINER function platform.fn_public_college_cutoffs() (migration 027),
// which exposes only college-published admission text joined to public identity.
package catalog

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// CollegeCutoff mirrors one row of platform.fn_public_college_cutoffs().
type CollegeCutoff struct {
	CollegeID     string `json:"college_id"`
	Name          string `json:"name"`
	City          string `json:"city"`
	State         string `json:"state"`
	EntranceExam  string `json:"entrance_exam"`
	Eligibility   string `json:"eligibility"`
	MeritCriteria string `json:"merit_criteria"`
	Cutoff        string `json:"cutoff"`
}

// ListCutoffs returns every verified college's published cutoff/eligibility
// text. Deterministic real data — no fabricated historical statistics.
func (r *Repository) ListCutoffs(ctx context.Context, tx pgx.Tx) ([]CollegeCutoff, error) {
	rows, err := tx.Query(ctx, `SELECT college_id, name, city, state,
		coalesce(entrance_exam,''), coalesce(eligibility,''),
		coalesce(merit_criteria,''), coalesce(cutoff,'')
		FROM platform.fn_public_college_cutoffs()
		ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []CollegeCutoff{}
	for rows.Next() {
		var c CollegeCutoff
		if err := rows.Scan(&c.CollegeID, &c.Name, &c.City, &c.State,
			&c.EntranceExam, &c.Eligibility, &c.MeritCriteria, &c.Cutoff); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}
