// admin service — verification/suspend business rules (M5).
// Reference logic (L1417–1436, L1470–1471):
//
//	Approve: only when partner_status ∈ {submitted, under_verification} →
//	         verified. Audit "College status → verified".
//	Correct: only when submitted/under_verification → correction_required +
//	         correction_note. Audit (the reference inline path doesn't audit;
//	         we DO, per trust-rule §12.7 — documented).
//	Suspend/restore: toggle verified ↔ suspended + required reason.
//	         Audit "Suspend/restore: <type>".
package admin

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strings"

	"github.com/aarvethu/server/internal/domain/identity"
	"github.com/aarvethu/server/internal/platform/collegeemail"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

var adminEmailRegex = regexp.MustCompile(`^[^@]+@[^@]+\.[^@]+$`)

type CreateCollegeAccountRequest struct {
	Name            string   `json:"name"`
	ShortName       string   `json:"short_name"`
	CategoryIds     []string `json:"category_ids"`
	Ownership       string   `json:"ownership"`
	State           string `json:"state"`
	City            string `json:"city"`
	District        string `json:"district"`
	Locality        string `json:"locality"`
	Pin             string `json:"pin"`
	Address         string `json:"address"`
	Website         string `json:"website"`
	OfficialEmail   string `json:"official_email"`
	OfficialPhone   string `json:"official_phone"`
	AltPhone        string `json:"alt_phone"`
	EstablishedYear *int   `json:"established_year"`
	RepName         string `json:"rep_name"`
	RepDesignation  string `json:"rep_designation"`
	RepEmail        string `json:"rep_email"`
	RepMobile       string `json:"rep_mobile"`

	// Listing provenance (V4.0 §13, migrations 097/103). An Information Listing
	// is an AARVETHU-curated record: it names its source and the date it was
	// last checked, and it publishes only when the admin publishes it.
	ListingType      string `json:"listing_type"`
	SourceProvenance string `json:"source_provenance"`
	LastCheckedAt    string `json:"last_checked_at"`
	Publish          bool   `json:"publish"`
}

type CollegeCredentials struct {
	CollegeID string `json:"college_id"`
	Email     string `json:"email"`
	Password  string `json:"password"`
}

// Service holds admin business logic.
type Service struct {
	repo *Repository
}

func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) CreateCollegeAccount(ctx context.Context, tx pgx.Tx, actorEmail, actorRole string, req CreateCollegeAccountRequest) (*CollegeCredentials, error) {
	req.Name, req.OfficialEmail, req.RepName = strings.TrimSpace(req.Name), strings.ToLower(strings.TrimSpace(req.OfficialEmail)), strings.TrimSpace(req.RepName)
	if len(req.CategoryIds) == 0 {
		return nil, phttp.NewBadRequest("Pick at least one category.")
	}
	if len(req.CategoryIds) > 8 {
		return nil, phttp.NewBadRequest("Pick at most 8 categories.")
	}
	if req.Ownership == "" {
		return nil, phttp.NewBadRequest("Select an ownership type.")
	}
	if req.Name == "" {
		return nil, phttp.NewBadRequest("Institution name is required.")
	}
	if !adminEmailRegex.MatchString(req.OfficialEmail) {
		return nil, phttp.NewBadRequest("Enter a valid official email.")
	}
	if collegeemail.IsFreeMail(req.OfficialEmail) {
		return nil, phttp.NewBadRequest("Use the institution's official email domain.")
	}
	if req.RepName == "" {
		return nil, phttp.NewBadRequest("Official representative name is required.")
	}
	if req.ListingType == "" {
		req.ListingType = "information_listing"
	}
	if req.ListingType != "information_listing" && req.ListingType != "verified_partner" {
		return nil, phttp.NewBadRequest("listing_type must be verified_partner or information_listing")
	}
	if req.ListingType == "information_listing" {
		if strings.TrimSpace(req.SourceProvenance) == "" || strings.TrimSpace(req.LastCheckedAt) == "" {
			return nil, phttp.NewBadRequest("An Information Listing needs its source and the date it was last checked.")
		}
	}
	if strings.TrimSpace(req.State) == "" || strings.TrimSpace(req.City) == "" {
		return nil, phttp.NewBadRequest("State and city are required.")
	}
	exists, err := s.repo.EmailExists(ctx, tx, req.OfficialEmail)
	if err != nil {
		return nil, fmt.Errorf("check email: %w", err)
	}
	if exists {
		return nil, phttp.NewConflict("That login email is already registered.")
	}
	password, err := generateCollegePassword()
	if err != nil {
		return nil, fmt.Errorf("generate password: %w", err)
	}
	hash, err := identity.HashPassword(password)
	if err != nil {
		return nil, fmt.Errorf("hash password: %w", err)
	}
	id, err := s.repo.CreateCollegeAccount(ctx, tx, CreateCollegeAccountParams{
		Name: req.Name, ShortName: req.ShortName, CategoryIds: req.CategoryIds, Ownership: req.Ownership,
		State: req.State, City: req.City, District: req.District, Locality: req.Locality, Pin: req.Pin, Address: req.Address,
		Website: req.Website, OfficialEmail: req.OfficialEmail, OfficialPhone: req.OfficialPhone, AltPhone: req.AltPhone,
		EstablishedYear: req.EstablishedYear, RepName: req.RepName, RepDesignation: req.RepDesignation,
		RepEmail: req.RepEmail, RepMobile: req.RepMobile, PasswordHash: hash,
		ListingType: req.ListingType, SourceProvenance: strings.TrimSpace(req.SourceProvenance),
		LastCheckedAt: strings.TrimSpace(req.LastCheckedAt), Publish: req.Publish,
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, phttp.NewConflict("That login email is already registered.")
		}
		return nil, fmt.Errorf("create college account: %w", err)
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, actorRole, "College account provisioned by support", "college:"+id); err != nil {
		return nil, err
	}
	return &CollegeCredentials{CollegeID: id, Email: req.OfficialEmail, Password: password}, nil
}

func (s *Service) ResetCollegePassword(ctx context.Context, tx pgx.Tx, actorEmail, actorRole, collegeID string) (*CollegeCredentials, error) {
	password, err := generateCollegePassword()
	if err != nil {
		return nil, err
	}
	hash, err := identity.HashPassword(password)
	if err != nil {
		return nil, err
	}
	email, err := s.repo.ResetCollegePassword(ctx, tx, collegeID, hash)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, phttp.NewNotFound("college account not found")
		}
		return nil, err
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, actorRole, "College password reset by support", "college:"+collegeID); err != nil {
		return nil, err
	}
	return &CollegeCredentials{CollegeID: collegeID, Email: email, Password: password}, nil
}

func (s *Service) DeleteCollege(ctx context.Context, tx pgx.Tx, actorEmail, actorRole, collegeID, reason string) error {
	if strings.TrimSpace(reason) == "" {
		return phttp.NewBadRequest("delete reason is required")
	}
	if err := s.repo.SoftDeleteCollege(ctx, tx, collegeID, strings.TrimSpace(reason)); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return phttp.NewNotFound("college not found")
		}
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, actorEmail, actorRole, "College deleted by support", "college:"+collegeID)
}

func generateCollegePassword() (string, error) {
	const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
	const digits = "23456789"
	const all = letters + digits
	out := make([]byte, 14)
	out[0], out[1] = letters[0], digits[0]
	for i := range out {
		set := all
		if i == 0 {
			set = letters
		}
		if i == 1 {
			set = digits
		}
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(set))))
		if err != nil {
			return "", err
		}
		out[i] = set[n.Int64()]
	}
	// Shuffle so the guaranteed character classes do not occupy fixed positions.
	for i := len(out) - 1; i > 0; i-- {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(i+1)))
		if err != nil {
			return "", err
		}
		j := int(n.Int64())
		out[i], out[j] = out[j], out[i]
	}
	return string(out), nil
}

// VerifyCollege approves a pending college (reference L1470).
func (s *Service) VerifyCollege(ctx context.Context, tx pgx.Tx, adminEmail, collegeID string) error {
	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if status != "submitted" && status != "under_verification" {
		return phttp.NewBadRequest("college must be submitted or under verification to approve")
	}
	// Account approval is deliberately cheap: a college may be approved at 10%
	// profile completeness. Public visibility is a separate explicit action.
	state, err := s.repo.GetCollegePublishState(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if state.Completion < 10 {
		return phttp.NewBadRequest("college must have at least 10% profile completion to be approved")
	}
	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "verified"); err != nil {
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "College account approved", "college:"+collegeID)
}

// PublishCollege is the explicit public-visibility action. It is decoupled from
// account approval: a verified partner needs a complete profile; an
// Information Listing needs provenance and a verification timestamp.
func (s *Service) PublishCollege(ctx context.Context, tx pgx.Tx, adminEmail, collegeID string, published bool) error {
	state, err := s.repo.GetCollegePublishState(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if published {
		switch state.ListingType {
		case "verified_partner":
			if state.Status != "verified" {
				return phttp.NewBadRequest("college must be approved before it can be published")
			}
			if state.Completion < 100 {
				return phttp.NewBadRequest("a verified partner needs a 100% complete profile before publishing")
			}
		case "information_listing":
			if state.Source == "" {
				return phttp.NewBadRequest("information listings need a source provenance before publishing")
			}
			if !state.HasCheckedAt {
				return phttp.NewBadRequest("information listings need a last-checked date before publishing")
			}
		default:
			return phttp.NewBadRequest("unknown listing type")
		}
	}
	if err := s.repo.SetCollegePublication(ctx, tx, collegeID, published); err != nil {
		return err
	}
	action := "College unpublished"
	if published {
		action = "College published"
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", action, "college:"+collegeID)
}

// RequestCorrection sets correction_required + note (reference L1471). The
// college immediately disappears from student search (search filters verified).
func (s *Service) RequestCorrection(ctx context.Context, tx pgx.Tx, adminEmail, collegeID, note string) error {
	if note == "" {
		return phttp.NewBadRequest("correction note is required")
	}
	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if status != "submitted" && status != "under_verification" {
		return phttp.NewBadRequest("college must be submitted or under verification to request correction")
	}
	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "correction_required"); err != nil {
		return err
	}
	if err := s.repo.SetCorrectionNote(ctx, tx, collegeID, note); err != nil {
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "College correction requested", "college:"+collegeID)
}

// SuspendCollege toggles verified ↔ suspended with a required reason
// (reference L1418–1436).
func (s *Service) SuspendCollege(ctx context.Context, tx pgx.Tx, adminEmail, collegeID, reason string) error {
	status, err := s.repo.GetCollegeStatus(ctx, tx, collegeID)
	if err != nil {
		return err
	}
	if status == "suspended" {
		// Restore back to verified.
		if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "verified"); err != nil {
			return err
		}
		_ = s.repo.SetCorrectionNote(ctx, tx, collegeID, "")
		return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: college", "college:"+collegeID)
	}
	if reason == "" {
		return phttp.NewBadRequest("suspend reason is required")
	}
	if err := s.repo.SetCollegeStatus(ctx, tx, collegeID, "suspended"); err != nil {
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: college", "college:"+collegeID)
}

// SuspendStudent toggles a student's suspension (reference L1420–1424).
func (s *Service) SuspendStudent(ctx context.Context, tx pgx.Tx, adminEmail, userID string, suspend bool, reason string) error {
	if suspend && reason == "" {
		return phttp.NewBadRequest("suspend reason is required")
	}
	if err := s.repo.SetStudentSuspended(ctx, tx, userID, suspend, reason); err != nil {
		return err
	}
	return s.repo.InsertAuditLog(ctx, tx, adminEmail, "admin", "Suspend/restore: student", "user:"+userID)
}
