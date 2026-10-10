// Package configschema is the Go-side reader and validator for the
// Super-Admin-authored definition tables created in migration 064:
//
//	system.growth_levels    — 2–6 admissions-gated tiers
//	system.growth_metrics   — metric rows wired to code data sources
//	system.profile_sections — profile cards + completion rules
//	system.profile_fields   — every card field (type/required/bounds/source)
//
// The same definitions drive the admin builder, the college edit/read forms
// and the public college profile. Reads run inside the request transaction
// (the RLS policy grants SELECT to every role); writes are admin-only and
// validated here before they reach the DB.
package configschema

// Field is one row of system.profile_fields.
type Field struct {
	ID           string     `json:"id"`
	SectionKey   string     `json:"section_key"`
	Key          string     `json:"key"`
	Label        string     `json:"label"`
	InputType    string     `json:"input_type"`
	Required     bool       `json:"required"`
	Completion   bool       `json:"completion"`
	HasMin       bool       `json:"has_min"`
	MinValue     *float64   `json:"min_value,omitempty"`
	HasMax       bool       `json:"has_max"`
	MaxValue     *float64   `json:"max_value,omitempty"`
	MaxLength    *int       `json:"max_length,omitempty"`
	Placeholder  string     `json:"placeholder"`
	HelpText     string     `json:"help_text"`
	Options      []string   `json:"options,omitempty"`
	Source       string     `json:"source"`
	SourceTable  string     `json:"source_table,omitempty"`
	SourceColumn string     `json:"source_column,omitempty"`
	Active       bool       `json:"active"`
	SortOrder    int        `json:"sort_order"`
}

// Section is one row of system.profile_sections.
type Section struct {
	ID                  string `json:"id"`
	Key                 string `json:"key"`
	Title               string `json:"title"`
	Subtitle            string `json:"subtitle"`
	Icon                string `json:"icon"`
	Kind                string `json:"kind"`
	CompletionKind      string `json:"completion_kind"`
	IncludeInCompletion bool   `json:"include_in_completion"`
	Active              bool   `json:"active"`
	SortOrder           int    `json:"sort_order"`
}

// Schema is the full profile definition.
type Schema struct {
	Sections []Section `json:"sections"`
	Fields   []Field   `json:"fields"`
}

// CollegeCategory is one row of system.college_categories (migration 074). The
// taxonomy is Super-Admin authored; CollegeCount is the verified-college count
// for the admin console (computed from catalog.college_category_links).
type CollegeCategory struct {
	ID           string `json:"id"`
	Slug         string `json:"slug"`
	Name         string `json:"name"`
	Icon         string `json:"icon"`
	Color        string `json:"color,omitempty"`
	Active       bool   `json:"active"`
	SortOrder    int    `json:"sort_order"`
	CollegeCount int    `json:"college_count"`
}

// GrowthLevel is one row of system.growth_levels.
type GrowthLevel struct {
	ID           string `json:"id"`
	Level        int    `json:"level"`
	Key          string `json:"key"`
	Name         string `json:"name"`
	MinThreshold int      `json:"min_threshold"`
	Credits      int      `json:"credits"`
	PriceINR     int      `json:"price_inr"`
	Benefits     []string `json:"benefits"`
	Active       bool     `json:"active"`
	SortOrder    int      `json:"sort_order"`
}

// GrowthBand is one per-level threshold band on a growth metric.
type GrowthBand struct {
	Level int    `json:"level"`
	Min   int    `json:"min"`
	Label string `json:"label"`
}

// GrowthMetric is one row of system.growth_metrics.
type GrowthMetric struct {
	ID        string       `json:"id"`
	Key       string       `json:"key"`
	Label     string       `json:"label"`
	Hint      string       `json:"hint"`
	SourceKey string       `json:"source_key"`
	Gate      bool         `json:"gate"`
	Unit      string       `json:"unit"`
	OutOf     *int         `json:"out_of,omitempty"`
	Bands     []GrowthBand `json:"bands"`
	Active    bool         `json:"active"`
	SortOrder int          `json:"sort_order"`
}

// SectionByKey returns the section with the given key, or nil.
func (s *Schema) SectionByKey(key string) *Section {
	for i := range s.Sections {
		if s.Sections[i].Key == key {
			return &s.Sections[i]
		}
	}
	return nil
}

// FieldsBySection returns the active fields of a section in display order.
func (s *Schema) FieldsBySection(key string) []Field {
	var out []Field
	for _, f := range s.Fields {
		if f.SectionKey == key && f.Active {
			out = append(out, f)
		}
	}
	return out
}

// RequiredFields returns the active required fields of a section.
func (s *Schema) RequiredFields(key string) []Field {
	var out []Field
	for _, f := range s.FieldsBySection(key) {
		if f.Required {
			out = append(out, f)
		}
	}
	return out
}

// FieldByKey returns an active field in a section, or nil.
func (s *Schema) FieldByKey(section, key string) *Field {
	for i := range s.Fields {
		if s.Fields[i].SectionKey == section && s.Fields[i].Key == key && s.Fields[i].Active {
			return &s.Fields[i]
		}
	}
	return nil
}
