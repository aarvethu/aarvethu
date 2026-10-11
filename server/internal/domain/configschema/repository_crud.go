package configschema

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/pgjson"
)

// ReplaceGrowthLevels replaces the whole growth-level set in one transaction.
// The admin screen saves levels as a reorderable list; rewriting the set is
// atomic and sidesteps unique(level)/unique(key) collisions while renumbering
// levels 1..N. Unlock history references the numeric level, which is preserved
// by order.
func (r *Repository) ReplaceGrowthLevels(ctx context.Context, tx pgx.Tx, levels []GrowthLevel) error {
	if _, err := tx.Exec(ctx, `DELETE FROM system.growth_levels`); err != nil {
		return err
	}
	for i, l := range levels {
		benefits, err := pgjson.Marshal(l.Benefits)
		if err != nil {
			return err
		}
		if l.Benefits == nil {
			benefits = "[]"
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO system.growth_levels
				(level, key, name, min_threshold, credits, price_inr, benefits, active, sort_order)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
			i+1, l.Key, l.Name, l.MinThreshold, l.Credits, l.PriceINR, benefits, true, i+1); err != nil {
			return err
		}
	}
	return nil
}

// ReplaceGrowthMetrics replaces the whole metric set in one transaction.
func (r *Repository) ReplaceGrowthMetrics(ctx context.Context, tx pgx.Tx, metrics []GrowthMetric) error {
	if _, err := tx.Exec(ctx, `DELETE FROM system.growth_metrics`); err != nil {
		return err
	}
	for i, m := range metrics {
		bands, err := pgjson.Marshal(m.Bands)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO system.growth_metrics
				(key, label, hint, source_key, gate, unit, out_of, bands, active, sort_order)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
			m.Key, m.Label, m.Hint, m.SourceKey, m.Gate, m.Unit, m.OutOf, bands, true, i+1); err != nil {
			return err
		}
	}
	return nil
}

// CreateSection inserts a profile section and returns it.
func (r *Repository) CreateSection(ctx context.Context, tx pgx.Tx, s Section) (*Section, error) {
	err := tx.QueryRow(ctx, `
		INSERT INTO system.profile_sections
			(key, title, subtitle, icon, kind, completion_kind, include_in_completion, active, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
		RETURNING id::text`,
		s.Key, s.Title, s.Subtitle, s.Icon, s.Kind, s.CompletionKind,
		s.IncludeInCompletion, true, s.SortOrder).Scan(&s.ID)
	if err != nil {
		return nil, err
	}
	s.Active = true
	return &s, nil
}

// UpdateSection updates a section's editable attributes.
func (r *Repository) UpdateSection(ctx context.Context, tx pgx.Tx, s Section) error {
	_, err := tx.Exec(ctx, `
		UPDATE system.profile_sections
		SET title=$2, subtitle=$3, icon=$4, completion_kind=$5,
		    include_in_completion=$6, active=$7, sort_order=$8, updated_at=now()
		WHERE id=$1::uuid`,
		s.ID, s.Title, s.Subtitle, s.Icon, s.CompletionKind,
		s.IncludeInCompletion, s.Active, s.SortOrder)
	return err
}

// SoftDeleteSection marks a section inactive (its column data is retained).
func (r *Repository) SoftDeleteSection(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx,
		`UPDATE system.profile_sections SET active=false, updated_at=now() WHERE id=$1::uuid`, id)
	return err
}

// CreateField inserts a profile field.
func (r *Repository) CreateField(ctx context.Context, tx pgx.Tx, f Field) (*Field, error) {
	var options any
	if f.Options != nil {
		s, err := pgjson.Marshal(f.Options)
		if err != nil {
			return nil, err
		}
		options = s
	}
	err := tx.QueryRow(ctx, `
		INSERT INTO system.profile_fields
			(section_key, key, label, input_type, required, completion, has_min, min_value,
			 has_max, max_value, max_length, placeholder, help_text, options, source,
			 source_table, source_column, active, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
		RETURNING id::text`,
		f.SectionKey, f.Key, f.Label, f.InputType, f.Required, f.Completion, f.HasMin, f.MinValue,
		f.HasMax, f.MaxValue, f.MaxLength, f.Placeholder, f.HelpText, options, f.Source,
		nullIfEmpty(f.SourceTable), nullIfEmpty(f.SourceColumn), true, f.SortOrder).Scan(&f.ID)
	if err != nil {
		return nil, err
	}
	f.Active = true
	return &f, nil
}

// UpdateField updates a profile field's editable attributes.
func (r *Repository) UpdateField(ctx context.Context, tx pgx.Tx, f Field) error {
	var options any
	if f.Options != nil {
		s, err := pgjson.Marshal(f.Options)
		if err != nil {
			return err
		}
		options = s
	}
	_, err := tx.Exec(ctx, `
		UPDATE system.profile_fields
		SET label=$2, input_type=$3, required=$4, completion=$5, has_min=$6, min_value=$7,
		    has_max=$8, max_value=$9, max_length=$10, placeholder=$11, help_text=$12,
		    options=$13, source=$14, source_table=$15, source_column=$16, active=$17,
		    sort_order=$18, updated_at=now()
		WHERE id=$1::uuid`,
		f.ID, f.Label, f.InputType, f.Required, f.Completion, f.HasMin, f.MinValue,
		f.HasMax, f.MaxValue, f.MaxLength, f.Placeholder, f.HelpText, options, f.Source,
		nullIfEmpty(f.SourceTable), nullIfEmpty(f.SourceColumn), f.Active, f.SortOrder)
	return err
}

// SoftDeleteField marks a field inactive (data is retained).
func (r *Repository) SoftDeleteField(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx,
		`UPDATE system.profile_fields SET active=false, updated_at=now() WHERE id=$1::uuid`, id)
	return err
}

// CreateCollegeCategory inserts a category and returns it.
func (r *Repository) CreateCollegeCategory(ctx context.Context, tx pgx.Tx, c CollegeCategory) (*CollegeCategory, error) {
	err := tx.QueryRow(ctx, `
		INSERT INTO system.college_categories (slug, name, icon, color, active, sort_order)
		VALUES ($1,$2,$3,$4,$5,$6)
		RETURNING id::text`,
		c.Slug, c.Name, c.Icon, nullIfEmpty(c.Color), c.Active, c.SortOrder).Scan(&c.ID)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// UpdateCollegeCategory updates a category's editable attributes.
func (r *Repository) UpdateCollegeCategory(ctx context.Context, tx pgx.Tx, c CollegeCategory) error {
	_, err := tx.Exec(ctx, `
		UPDATE system.college_categories
		SET slug=$2, name=$3, icon=$4, color=$5, active=$6, sort_order=$7, updated_at=now()
		WHERE id=$1::uuid`,
		c.ID, c.Slug, c.Name, c.Icon, nullIfEmpty(c.Color), c.Active, c.SortOrder)
	return err
}

// DeleteCollegeCategory hard-deletes a category. A category still linked to any
// college cannot be deleted (FK ON DELETE RESTRICT → 23503); the handler maps
// that to a 409 telling the admin to deactivate instead so no college is
// orphaned.
func (r *Repository) DeleteCollegeCategory(ctx context.Context, tx pgx.Tx, id string) error {
	tag, err := tx.Exec(ctx, `DELETE FROM system.college_categories WHERE id=$1::uuid`, id)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func nullIfEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
