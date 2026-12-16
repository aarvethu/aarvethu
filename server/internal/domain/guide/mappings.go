// Guide college mappings (migration 103, V4.0 §05/§08).
//
// A guide declares which colleges/courses they work with. A declared mapping is
// self-attested and active immediately; a college_authorised mapping is a
// request the college must approve. Approved offers and authorised mappings are
// what a college profile shows under "Student Guides".
package guide

import (
	"context"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// GuideMappingInput is what a guide submits to declare a college relationship.
type GuideMappingInput struct {
	CollegeID  string `json:"college_id"`
	Department string `json:"department"`
	Kind       string `json:"kind"` // declared | college_authorised
}

// GuideMappingVerdictInput is the college decision on an authorised mapping.
type GuideMappingVerdictInput struct {
	Decision string `json:"decision"` // approve | reject
	Note     string `json:"note"`
}

// GuideMapping is one mapping row as its guide or college reads it.
type GuideMapping struct {
	ID          string `json:"id"`
	GuideID     string `json:"guide_id"`
	GuideName   string `json:"guide_name"`
	GuideCode   string `json:"guide_code,omitempty"`
	CollegeID   string `json:"college_id"`
	CollegeName string `json:"college_name"`
	Department  string `json:"department"`
	Kind        string `json:"kind"`
	Status      string `json:"status"`
	Note        string `json:"note,omitempty"`
	DecidedAt   string `json:"decided_at,omitempty"`
	CreatedAt   string `json:"created_at"`
}

// PublicGuideOffer is one approved concession as the public profile shows it.
// The guide's own remuneration is never selected here.
type PublicGuideOffer struct {
	ID                string   `json:"id"`
	GuideID           string   `json:"guide_id"`
	GuideName         string   `json:"guide_name"`
	GuideCode         string   `json:"guide_code,omitempty"`
	RatingAvg         float64  `json:"rating_avg"`
	RatingCount       int      `json:"rating_count"`
	ExperienceYears   int      `json:"experience_years"`
	Specialties       []string `json:"specialties"`
	Languages         []string `json:"languages"`
	Sponsored         bool     `json:"sponsored"`
	CourseLabel       string   `json:"course_label"`
	Department        string   `json:"department"`
	OfficialFee       float64  `json:"official_fee"`
	ConcessionAmount  float64  `json:"concession_amount"`
	StudentPayableFee float64  `json:"student_payable_fee"`
	ValidityTo        string   `json:"validity_to"`
	Terms             string   `json:"terms"`
}

const mappingColumns = `
	id, guide_id, guide_name, guide_code, college_id, college_name,
	department, kind, status, note, decided_at, created_at`

const mappingFrom = ` FROM crm.fn_guide_mappings($1::uuid)`

func scanMapping(row pgx.Row) (*GuideMapping, error) {
	var m GuideMapping
	if err := row.Scan(&m.ID, &m.GuideID, &m.GuideName, &m.GuideCode,
		&m.CollegeID, &m.CollegeName, &m.Department, &m.Kind, &m.Status,
		&m.Note, &m.DecidedAt, &m.CreatedAt); err != nil {
		return nil, err
	}
	return &m, nil
}

// ListGuideMappings returns the guide's own mappings, newest first.
func (r *Repository) ListGuideMappings(ctx context.Context, tx pgx.Tx, guideID string) ([]GuideMapping, error) {
	rows, err := tx.Query(ctx, `SELECT `+mappingColumns+mappingFrom, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideMapping{}
	for rows.Next() {
		m, err := scanMapping(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *m)
	}
	return out, rows.Err()
}

// CreateMapping inserts a mapping request. A duplicate is a conflict, not a
// silent overwrite: the guide can see the existing row and ask the college.
func (r *Repository) CreateMapping(ctx context.Context, tx pgx.Tx, guideID string, in GuideMappingInput) (*GuideMapping, error) {
	status := "approved"
	if in.Kind == "college_authorised" {
		status = "pending"
	}
	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO crm.guide_college_mappings
			(guide_id, college_id, department, kind, status, decided_at)
		VALUES ($1::uuid, $2::uuid, $3, $4, $5,
		        CASE WHEN $5 = 'approved' THEN now() END)
		ON CONFLICT (guide_id, college_id, department) DO NOTHING
		RETURNING id::text`,
		guideID, in.CollegeID, in.Department, in.Kind, status).Scan(&id)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrConflict
		}
		return nil, err
	}
	return scanMapping(tx.QueryRow(ctx, `SELECT `+mappingColumns+mappingFrom+
		` WHERE id = $2::text`, guideID, id))
}

// ListCollegeMappings returns mappings addressed to the caller's college.
func (r *Repository) ListCollegeMappings(ctx context.Context, tx pgx.Tx, collegeID string) ([]GuideMapping, error) {
	rows, err := tx.Query(ctx, `SELECT `+mappingColumns+` FROM crm.fn_college_mappings($1::uuid)`,
		collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideMapping{}
	for rows.Next() {
		m, err := scanMapping(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *m)
	}
	return out, rows.Err()
}

// DecideMapping records the college's approve/reject on a pending authorised
// mapping. Only a pending college_authorised row can move, so a replayed
// decision cannot reopen a settled one.
func (r *Repository) DecideMapping(ctx context.Context, tx pgx.Tx, collegeID, actorEmail, mappingID string, in GuideMappingVerdictInput) (*GuideMapping, error) {
	status := "approved"
	if in.Decision == "reject" {
		status = "rejected"
	}
	tag, err := tx.Exec(ctx, `
		UPDATE crm.guide_college_mappings
		   SET status = $3, note = $4, decided_by = $5, decided_at = now()
		 WHERE id = $1::uuid AND college_id = $2::uuid
		   AND kind = 'college_authorised' AND status = 'pending'`,
		mappingID, collegeID, status, in.Note, actorEmail)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrNotFound
	}
	return scanMapping(tx.QueryRow(ctx, `SELECT `+mappingColumns+mappingFrom+
		` WHERE id = $2::text`, collegeID, mappingID))
}

// PublicGuideOffers returns approved, unexpired concessions for one college.
// It runs outside a user session, so it relies on the public-read policy only.
func (r *Repository) PublicGuideOffers(ctx context.Context, tx pgx.Tx, collegeID string) ([]PublicGuideOffer, error) {
	rows, err := tx.Query(ctx, `
		SELECT id, guide_id, guide_name, guide_code, rating_avg::float8, rating_count,
		       experience_years, specialties, languages, sponsored,
		       course_label, department,
		       official_fee::float8, concession_amount::float8,
		       student_payable_fee::float8, validity_to, terms
		FROM crm.fn_public_guide_offers($1::uuid)`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PublicGuideOffer{}
	for rows.Next() {
		var o PublicGuideOffer
		if err := rows.Scan(&o.ID, &o.GuideID, &o.GuideName, &o.GuideCode, &o.RatingAvg,
			&o.RatingCount, &o.ExperienceYears, &o.Specialties, &o.Languages,
			&o.Sponsored, &o.CourseLabel, &o.Department, &o.OfficialFee,
			&o.ConcessionAmount, &o.StudentPayableFee, &o.ValidityTo,
			&o.Terms); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

// FreeLeadsUsed is the guide's standard leads acquired free this month.
func (r *Repository) FreeLeadsUsed(ctx context.Context, tx pgx.Tx, guideID string) (int, error) {
	var n int
	err := tx.QueryRow(ctx, `SELECT crm.fn_guide_free_leads_used($1::uuid)`, guideID).Scan(&n)
	return n, err
}

// ── service (single mutation path, §3.5) ────────────────────────────────────

func (s *Service) ListGuideMappings(ctx context.Context, tx pgx.Tx, guideID string) ([]GuideMapping, error) {
	return s.repo.ListGuideMappings(ctx, tx, guideID)
}

func (s *Service) CreateMapping(ctx context.Context, tx pgx.Tx, guideID string, in GuideMappingInput) (*GuideMapping, error) {
	return s.repo.CreateMapping(ctx, tx, guideID, in)
}

func (s *Service) ListCollegeMappings(ctx context.Context, tx pgx.Tx, collegeID string) ([]GuideMapping, error) {
	return s.repo.ListCollegeMappings(ctx, tx, collegeID)
}

func (s *Service) DecideMapping(ctx context.Context, tx pgx.Tx, collegeID, actorEmail, mappingID string, in GuideMappingVerdictInput) (*GuideMapping, error) {
	return s.repo.DecideMapping(ctx, tx, collegeID, actorEmail, mappingID, in)
}

func (s *Service) PublicGuideOffers(ctx context.Context, tx pgx.Tx, collegeID string) ([]PublicGuideOffer, error) {
	return s.repo.PublicGuideOffers(ctx, tx, collegeID)
}

func (s *Service) FreeLeadsUsed(ctx context.Context, tx pgx.Tx, guideID string) (int, error) {
	return s.repo.FreeLeadsUsed(ctx, tx, guideID)
}

// ── handlers ────────────────────────────────────────────────────────────────

// GetGuideMappings handles GET /guide/college-mappings.
func (h *Handler) GetGuideMappings(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	rows, err := h.svc.ListGuideMappings(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"mappings": rows})
}

// CreateGuideMapping handles POST /guide/college-mappings.
func (h *Handler) CreateGuideMapping(w http.ResponseWriter, r *http.Request) {
	tx, id, _, _, ok := identity(w, r, "guide")
	if !ok {
		return
	}
	var in GuideMappingInput
	if !decode(w, r, &in) {
		return
	}
	in.CollegeID = strings.TrimSpace(in.CollegeID)
	in.Department = strings.TrimSpace(in.Department)
	if in.Kind == "" {
		in.Kind = "declared"
	}
	if in.CollegeID == "" || (in.Kind != "declared" && in.Kind != "college_authorised") {
		phttp.Error(w, http.StatusBadRequest, "college_id and kind (declared|college_authorised) are required")
		return
	}
	m, err := h.svc.CreateMapping(r.Context(), tx, id, in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusCreated, m)
}

// GetCollegeGuideMappings handles GET /college/guide-mappings.
func (h *Handler) GetCollegeGuideMappings(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	if !phttp.RequireRole(w, pmw.GetUserID(r.Context()), pmw.GetRole(r.Context()), "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return
	}
	rows, err := h.svc.ListCollegeMappings(r.Context(), tx, collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"mappings": rows})
}

// CollegeGuideMappingVerdict handles POST /college/guide-mappings/{id}/verdict.
func (h *Handler) CollegeGuideMappingVerdict(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	userID, role := pmw.GetUserID(r.Context()), pmw.GetRole(r.Context())
	if !phttp.RequireRole(w, userID, role, "college") {
		return
	}
	collegeID := pmw.GetCollegeID(r.Context())
	email := pmw.GetEmail(r.Context())
	if collegeID == "" {
		phttp.Error(w, http.StatusForbidden, "college scope required")
		return
	}
	var in GuideMappingVerdictInput
	if !decode(w, r, &in) {
		return
	}
	if in.Decision != "approve" && in.Decision != "reject" {
		phttp.Error(w, http.StatusBadRequest, "decision must be approve or reject")
		return
	}
	m, err := h.svc.DecideMapping(r.Context(), tx, collegeID, email, chi.URLParam(r, "id"), in)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, m)
}

// PublicGuideOffers handles GET /guide-offers?college_id=… — the approved
// concession table on a public college profile.
func (h *Handler) PublicGuideOffers(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	collegeID := strings.TrimSpace(r.URL.Query().Get("college_id"))
	if collegeID == "" {
		phttp.Error(w, http.StatusBadRequest, "college_id is required")
		return
	}
	offers, err := h.svc.PublicGuideOffers(r.Context(), tx, collegeID)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"offers": offers})
}
