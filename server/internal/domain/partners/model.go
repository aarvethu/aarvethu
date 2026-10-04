// Package partners implements the landing-page partner rails domain.
//
// The landing page's Learning / Career partner tiles are DB-backed platform
// content (system.landing_partners) managed by the Super Admin console. This
// domain owns the public read (GET /api/partners) and the admin mutations
// (create/edit/delete/reorder + logo upload).
//
// Single mutation path (§3.5): handler → service (validate) → repository
// (persist) → audit log. Public data, but writes are admin-only via RLS
// (docs/db-schema.md §11, trust rule §3.4).
package partners

// Kind is the partner rail a row belongs to.
type Kind string

const (
	KindLearning Kind = "learning"
	KindCareer   Kind = "career"
)

// Valid reports whether k is one of the two rail kinds.
func (k Kind) Valid() bool {
	return k == KindLearning || k == KindCareer
}

// Partner is one landing-page partner tile.
//
// ObjectKey is the stored R2 key (empty until a logo is uploaded); ImageURL is
// the display URL — a presigned GET when a logo exists, otherwise the static
// image_path fallback. Width/Height are the parsed real logo dimensions and are
// nil for seeded placeholder rows.
type Partner struct {
	ID         string `json:"id"`
	Kind       string `json:"kind"`
	Title      string `json:"title"`
	WebsiteURL string `json:"website_url"`
	ObjectKey  string `json:"object_key,omitempty"`
	ImagePath  string `json:"image_path,omitempty"`
	ImageURL   string `json:"image_url"`
	Width      *int   `json:"width,omitempty"`
	Height     *int   `json:"height,omitempty"`
	Position   int    `json:"position"`
	Uploaded   bool   `json:"uploaded"`
	UpdatedAt  string `json:"updated_at"`
}

// HeroImage is the single landing hero background (system.landing_assets slot
// 'hero'). ObjectKey is the stored R2 key (empty when no admin upload exists);
// ImageURL is the display URL — a presigned GET when an upload exists, otherwise
// empty so the client falls back to its static default. Width/Height are the
// parsed real dimensions from the upload header (0 when no upload).
type HeroImage struct {
	ObjectKey string `json:"object_key,omitempty"`
	ImageURL  string `json:"image_url"`
	Width     int    `json:"width,omitempty"`
	Height    int    `json:"height,omitempty"`
	Uploaded  bool   `json:"uploaded"`
	UpdatedAt string `json:"updated_at,omitempty"`
}

// CreateRequest is the POST /api/admin/partners body.
type CreateRequest struct {
	Kind       string `json:"kind"`
	Title      string `json:"title"`
	WebsiteURL string `json:"website_url"`
}

// UpdateRequest is the PATCH /api/admin/partners/{id} body.
type UpdateRequest struct {
	Title      string `json:"title"`
	WebsiteURL string `json:"website_url"`
}

// ReorderRequest is the PATCH /api/admin/partners/order body. Positions are
// assigned by slice order (index 0, 1, 2, …) and are scoped to each id's own
// kind, so the panel sends one kind's ordered ids at a time.
type ReorderRequest struct {
	IDs []string `json:"ids"`
}
