package configschema

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
)

// Repository reads and writes the definition tables. All methods take the
// caller's request transaction so RLS applies (reads are open; writes need the
// admin role GUC + the admin policy).
type Repository struct{}

// NewRepository creates a config-schema repository.
func NewRepository() *Repository { return &Repository{} }

// LoadSchema reads every section and field (active and inactive) in display
// order. The admin builder needs inactive rows too; callers that render the
// profile filter on Active.
func (r *Repository) LoadSchema(ctx context.Context, tx pgx.Tx) (*Schema, error) {
	out := &Schema{Sections: []Section{}, Fields: []Field{}}

	rows, err := tx.Query(ctx, `
		SELECT id::text, key, title, subtitle, icon, kind, completion_kind,
		       include_in_completion, active, sort_order
		FROM system.profile_sections
		ORDER BY sort_order, key`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var s Section
		if err := rows.Scan(&s.ID, &s.Key, &s.Title, &s.Subtitle, &s.Icon, &s.Kind,
			&s.CompletionKind, &s.IncludeInCompletion, &s.Active, &s.SortOrder); err != nil {
			rows.Close()
			return nil, err
		}
		out.Sections = append(out.Sections, s)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}

	frows, err := tx.Query(ctx, `
		SELECT id::text, section_key, key, label, input_type, required, completion,
		       has_min, min_value, has_max, max_value, max_length, placeholder, help_text,
		       COALESCE(options, '[]'::jsonb), source, COALESCE(source_table,''),
		       COALESCE(source_column,''), active, sort_order
		FROM system.profile_fields
		ORDER BY section_key, sort_order, key`)
	if err != nil {
		return nil, err
	}
	defer frows.Close()
	for frows.Next() {
		var f Field
		var options []byte
		if err := frows.Scan(&f.ID, &f.SectionKey, &f.Key, &f.Label, &f.InputType,
			&f.Required, &f.Completion, &f.HasMin, &f.MinValue, &f.HasMax, &f.MaxValue,
			&f.MaxLength, &f.Placeholder, &f.HelpText, &options, &f.Source, &f.SourceTable,
			&f.SourceColumn, &f.Active, &f.SortOrder); err != nil {
			return nil, err
		}
		if len(options) > 0 {
			_ = json.Unmarshal(options, &f.Options)
		}
		out.Fields = append(out.Fields, f)
	}
	return out, frows.Err()
}

// LoadGrowthLevels reads the growth levels in display order.
func (r *Repository) LoadGrowthLevels(ctx context.Context, tx pgx.Tx) ([]GrowthLevel, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, level, key, name, min_threshold, credits, price_inr,
		       COALESCE(benefits, '[]'::jsonb), active, sort_order
		FROM system.growth_levels
		ORDER BY sort_order, level`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GrowthLevel{}
	for rows.Next() {
		var l GrowthLevel
		var benefits []byte
		if err := rows.Scan(&l.ID, &l.Level, &l.Key, &l.Name, &l.MinThreshold,
			&l.Credits, &l.PriceINR, &benefits, &l.Active, &l.SortOrder); err != nil {
			return nil, err
		}
		if len(benefits) > 0 {
			_ = json.Unmarshal(benefits, &l.Benefits)
		}
		if l.Benefits == nil {
			l.Benefits = []string{}
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// LoadGrowthMetrics reads the growth metrics in display order.
func (r *Repository) LoadGrowthMetrics(ctx context.Context, tx pgx.Tx) ([]GrowthMetric, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, key, label, hint, source_key, gate, unit, out_of, bands, active, sort_order
		FROM system.growth_metrics
		ORDER BY sort_order, key`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GrowthMetric{}
	for rows.Next() {
		var m GrowthMetric
		var bands []byte
		if err := rows.Scan(&m.ID, &m.Key, &m.Label, &m.Hint, &m.SourceKey, &m.Gate,
			&m.Unit, &m.OutOf, &bands, &m.Active, &m.SortOrder); err != nil {
			return nil, err
		}
		if len(bands) > 0 {
			_ = json.Unmarshal(bands, &m.Bands)
		}
		if m.Bands == nil {
			m.Bands = []GrowthBand{}
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

// LoadCollegeCategories reads every category (active and inactive) with its
// verified-college count, ordered for the admin console. The count is computed
// live so a deactivation never changes a historical number silently.
func (r *Repository) LoadCollegeCategories(ctx context.Context, tx pgx.Tx) ([]CollegeCategory, error) {
	rows, err := tx.Query(ctx, `
		SELECT cc.id::text, cc.slug, cc.name, cc.icon, COALESCE(cc.color, ''),
		       cc.active, cc.sort_order,
		       COUNT(c.id) FILTER (WHERE c.id IS NOT NULL)
		FROM system.college_categories cc
		LEFT JOIN catalog.college_category_links l ON l.category_id = cc.id
		LEFT JOIN catalog.colleges c ON c.id = l.college_id
		  AND c.deleted_at IS NULL AND c.partner_status = 'verified'
		GROUP BY cc.id, cc.slug, cc.name, cc.icon, cc.color, cc.active, cc.sort_order
		ORDER BY cc.sort_order ASC, cc.name ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []CollegeCategory{}
	for rows.Next() {
		var c CollegeCategory
		if err := rows.Scan(&c.ID, &c.Slug, &c.Name, &c.Icon, &c.Color,
			&c.Active, &c.SortOrder, &c.CollegeCount); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}
