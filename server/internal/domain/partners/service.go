// service.go — landing-partner business logic (validation + R2 logo pipeline).
//
// Single mutation path (§3.5): the handler calls these methods, which validate,
// persist through the repository, and append to the audit trail.
package partners

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/url"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Logo constraints (server-enforced, trust rule §3.4). The landing tile is a
// fixed aspect-[16/10] frame with object-cover, so any ratio in the accepted
// band renders correctly (cover-cropped, exactly as the shipped 16:9 seed
// assets already do). The band 1.50–1.85 spans 16:10 (1.60) → 16:9 (1.78) with
// headroom for both; 800×500 is the recommended upload. The 640×400 floor is
// exactly 16:10 and matches the 049 DB CHECK (width >= 640, height >= 400) —
// the DB outer wall. Seeded/placeholder rows insert NULL dimensions, so they
// are unaffected by the floor.
const (
	MaxPartnerLogoSize   = 5 << 20 // 5 MB
	MinPartnerLogoWidth  = 640
	MinPartnerLogoHeight = 400
	partnerLogoAspectMin = 1.50
	partnerLogoAspectMax = 1.85
)

// Hero constraints (server-enforced, trust rule §3.4). The hero accepts any
// dimensions (portrait 9:16 included) and only bounds the file size; the CSS
// cover crop handles arbitrary ratios.
const MaxHeroImageSize = 10 << 20 // 10 MB

// publicImagePresignTTL is shared by the partner logos and the landing hero.
// Both are public marketing images and the landing page is ISR-cached for 60s
// plus a 5-minute client staleTime, so a browser/CDN can request a URL long
// after it was minted; the former 1h partner TTL could 403 a cached or
// ISR-captured tile mid-session. 24h keeps the URL valid across the cache window.
const publicImagePresignTTL = 24 * time.Hour

// ImageStore is the minimal R2 surface the partners domain needs. Injected as
// an interface so the domain never imports the R2 package directly
// (server-architecture.md §3.5). IsMock lets the service report a clean 400 in
// the dev fallback instead of a 500 from a credential error.
type ImageStore interface {
	PresignGet(ctx context.Context, key string, expiry time.Duration) (string, error)
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Delete(ctx context.Context, key string) error
	IsMock() bool
}

// Service implements the landing-partner write side and the public read.
type Service struct {
	repo *Repository
	r2   ImageStore
}

func NewService(repo *Repository, r2 ImageStore) *Service {
	return &Service{repo: repo, r2: r2}
}

// List returns the public rails with display URLs resolved.
func (s *Service) List(ctx context.Context, tx pgx.Tx) ([]Partner, error) {
	partners, err := s.repo.List(ctx, tx)
	if err != nil {
		return nil, err
	}
	for i := range partners {
		s.resolveImage(ctx, &partners[i])
	}
	return partners, nil
}

// Create appends a partner (no logo yet — the static fallback, if any, is shown
// until an admin uploads one).
func (s *Service) Create(ctx context.Context, tx pgx.Tx, actorEmail string, req CreateRequest) (*Partner, error) {
	kind := Kind(strings.TrimSpace(req.Kind))
	if !kind.Valid() {
		return nil, phttp.NewBadRequestField("kind", "kind must be 'learning' or 'career'")
	}
	title, err := validateTitle(req.Title)
	if err != nil {
		return nil, err
	}
	website, err := normalizeWebsiteURL(req.WebsiteURL)
	if err != nil {
		return nil, err
	}
	p, err := s.repo.Insert(ctx, tx, kind, title, website)
	if err != nil {
		return nil, err
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing partner created", "partner:"+p.ID); err != nil {
		return nil, err
	}
	s.resolveImage(ctx, p)
	return p, nil
}

// Update patches a partner's title/website.
func (s *Service) Update(ctx context.Context, tx pgx.Tx, actorEmail, id string, req UpdateRequest) (*Partner, error) {
	title, err := validateTitle(req.Title)
	if err != nil {
		return nil, err
	}
	website, err := normalizeWebsiteURL(req.WebsiteURL)
	if err != nil {
		return nil, err
	}
	if _, err := s.repo.GetByID(ctx, tx, id); err != nil {
		return nil, mapNotFound(err)
	}
	if err := s.repo.Update(ctx, tx, id, title, website); err != nil {
		return nil, mapNotFound(err)
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing partner updated", "partner:"+id); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetByID(ctx, tx, id)
	if err != nil {
		return nil, mapNotFound(err)
	}
	s.resolveImage(ctx, updated)
	return updated, nil
}

// Delete removes a partner and its uploaded logo from R2.
func (s *Service) Delete(ctx context.Context, tx pgx.Tx, actorEmail, id string) error {
	key, err := s.repo.Delete(ctx, tx, id)
	if err != nil {
		return mapNotFound(err)
	}
	if key != "" && s.r2 != nil && !s.r2.IsMock() {
		_ = s.r2.Delete(ctx, key)
	}
	return s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing partner deleted", "partner:"+id)
}

// Reorder assigns positions by slice order within each id's own rail.
func (s *Service) Reorder(ctx context.Context, tx pgx.Tx, actorEmail string, ids []string) error {
	seen := make(map[string]bool, len(ids))
	for position, id := range ids {
		if seen[id] {
			return phttp.NewBadRequestField("ids", "partner ids must be unique")
		}
		seen[id] = true
		if err := s.repo.SetPosition(ctx, tx, id, position); err != nil {
			return mapNotFound(err)
		}
	}
	return s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing partners reordered", "partners")
}

// UploadImage validates and stores a partner logo, records its parsed
// dimensions, and deletes the replaced object.
func (s *Service) UploadImage(ctx context.Context, tx pgx.Tx, actorEmail, id, filename, contentType string, body io.Reader) (*Partner, error) {
	if s.r2 == nil || s.r2.IsMock() {
		// The client gets a clean 400; the dev-mock hint stays server-side only so
		// infra state never leaks to the browser (§3.4).
		slog.Warn("partner logo upload rejected: image storage not configured",
			"is_mock", s.r2 != nil, "partner_id", id)
		return nil, phttp.NewBadRequest("image storage is not configured")
	}
	current, err := s.repo.GetByID(ctx, tx, id)
	if err != nil {
		return nil, mapNotFound(err)
	}
	if ext := strings.ToLower(filepath.Ext(filename)); ext != ".webp" {
		return nil, phttp.NewBadRequest("only WEBP logos are allowed")
	}
	if contentType != "" && contentType != "image/webp" {
		return nil, phttp.NewBadRequest("image content type does not match its extension")
	}
	data, err := readLogo(body, MaxPartnerLogoSize)
	if err != nil {
		return nil, err
	}
	width, height, err := WEBPDimensions(data)
	if err != nil {
		return nil, phttp.NewBadRequest("logo must be a valid WEBP image")
	}
	if err := validateLogoDimensions(width, height); err != nil {
		return nil, err
	}

	key := "partners/" + current.Kind + "/" + id + "/" +
		time.Now().UTC().Format("20060102T150405.000000000") + ".webp"
	if err := s.r2.Put(ctx, key, bytes.NewReader(data), "image/webp"); err != nil {
		return nil, err
	}
	if err := s.repo.SetImage(ctx, tx, id, key, &width, &height); err != nil {
		// The just-Put object must never be left behind if the DB rejects the
		// write (any failure mode), so best-effort delete before returning.
		_ = s.r2.Delete(ctx, key)
		// The DB CHECK is the outer wall (049). The service validates against
		// the same floor first, so a CHECK violation here means the two floors
		// have drifted; surface a 400 rather than a 500 + incident row.
		if isPartnerDimensionCheck(err) {
			return nil, phttp.NewBadRequest(fmt.Sprintf(
				"logo dimensions %d×%d do not meet the %d×%d minimum",
				width, height, MinPartnerLogoWidth, MinPartnerLogoHeight))
		}
		return nil, mapNotFound(err)
	}
	if current.ObjectKey != "" && current.ObjectKey != key {
		_ = s.r2.Delete(ctx, current.ObjectKey)
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing partner logo uploaded", "partner:"+id); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetByID(ctx, tx, id)
	if err != nil {
		return nil, mapNotFound(err)
	}
	s.resolveImage(ctx, updated)
	return updated, nil
}

// ─── Landing hero (system.landing_assets, slot 'hero') ──────────────────────

// GetHero returns the admin-managed hero with its display URL resolved. A
// missing row yields an empty HeroImage (Uploaded=false, ImageURL=""), so the
// client renders its static fallback rather than a broken image.
func (s *Service) GetHero(ctx context.Context, tx pgx.Tx) (*HeroImage, error) {
	h, err := s.repo.GetHero(ctx, tx)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return &HeroImage{}, nil
		}
		return nil, err
	}
	s.resolveHero(ctx, h)
	return h, nil
}

// UploadHero validates and stores the landing hero WEBP, parses its dimensions
// (header only — no ratio/size gate beyond the byte limit), deletes the replaced
// object, and appends the audit trail.
func (s *Service) UploadHero(ctx context.Context, tx pgx.Tx, actorEmail, filename, contentType string, body io.Reader) (*HeroImage, error) {
	if s.r2 == nil || s.r2.IsMock() {
		// Server-side only: the client gets a clean 400 (infra state never leaks).
		slog.Warn("hero image upload rejected: image storage not configured",
			"is_mock", s.r2 != nil)
		return nil, phttp.NewBadRequest("image storage is not configured")
	}
	if ext := strings.ToLower(filepath.Ext(filename)); ext != ".webp" {
		return nil, phttp.NewBadRequest("only WEBP images are allowed")
	}
	if contentType != "" && contentType != "image/webp" {
		return nil, phttp.NewBadRequest("image content type does not match its extension")
	}
	data, err := readImage(body, MaxHeroImageSize)
	if err != nil {
		return nil, err
	}
	width, height, err := WEBPDimensions(data)
	if err != nil {
		return nil, phttp.NewBadRequest("hero image must be a valid WEBP image")
	}

	current, err := s.repo.GetHero(ctx, tx)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return nil, err
	}
	key := "landing/hero/" + time.Now().UTC().Format("20060102T150405.000000000") + ".webp"
	if err := s.r2.Put(ctx, key, bytes.NewReader(data), "image/webp"); err != nil {
		return nil, err
	}
	if err := s.repo.SetHero(ctx, tx, key, width, height, actorEmail); err != nil {
		return nil, err
	}
	if current != nil && current.ObjectKey != "" && current.ObjectKey != key {
		_ = s.r2.Delete(ctx, current.ObjectKey)
	}
	if err := s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing hero image uploaded", "landing:hero"); err != nil {
		return nil, err
	}
	h, err := s.repo.GetHero(ctx, tx)
	if err != nil {
		return nil, err
	}
	s.resolveHero(ctx, h)
	return h, nil
}

// DeleteHero clears the hero slot and deletes its R2 object, reverting the
// public page to the static default.
func (s *Service) DeleteHero(ctx context.Context, tx pgx.Tx, actorEmail string) error {
	key, err := s.repo.ClearHero(ctx, tx)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return phttp.NewNotFound("no landing hero image to remove")
		}
		return err
	}
	if key != "" && s.r2 != nil && !s.r2.IsMock() {
		_ = s.r2.Delete(ctx, key)
	}
	return s.repo.InsertAuditLog(ctx, tx, actorEmail, "admin", "Landing hero image removed", "landing:hero")
}

// resolveHero fills ImageURL with a long-TTL presigned GET. Presign failures
// leave it empty so the client falls back to the static default.
func (s *Service) resolveHero(ctx context.Context, h *HeroImage) {
	h.Uploaded = h.ObjectKey != ""
	h.ImageURL = ""
	if h.ObjectKey == "" || s.r2 == nil || s.r2.IsMock() {
		return
	}
	u, err := s.r2.PresignGet(ctx, h.ObjectKey, publicImagePresignTTL)
	if err != nil {
		return
	}
	h.ImageURL = u
}

// resolveImage fills ImageURL: a presigned GET when an uploaded logo exists,
// otherwise the static fallback. Presign failures degrade to the fallback.
func (s *Service) resolveImage(ctx context.Context, p *Partner) {
	p.Uploaded = p.ObjectKey != ""
	p.ImageURL = p.ImagePath
	if p.ObjectKey == "" || s.r2 == nil || s.r2.IsMock() {
		return
	}
	u, err := s.r2.PresignGet(ctx, p.ObjectKey, publicImagePresignTTL)
	if err != nil {
		return
	}
	p.ImageURL = u
}
func validateTitle(raw string) (string, error) {
	title := strings.TrimSpace(raw)
	if title == "" {
		return "", phttp.NewBadRequestField("title", "title is required")
	}
	if utf8.RuneCountInString(title) > 120 {
		return "", phttp.NewBadRequestField("title", "title must be 120 characters or fewer")
	}
	return title, nil
}

// normalizeWebsiteURL trims the input, prepends https:// when the scheme is
// missing, and rejects anything that is not a valid http(s) URL.
//
// A non-http(s) scheme carrying `://` (ftp://, ws://, …) is rejected before the
// prepend: without this guard `ftp://x.com` became the nonsense
// `https://ftp://x.com`, which url.Parse accepted with Host "ftp". The client
// mirrors this in client/web/src/lib/website-url.ts.
func normalizeWebsiteURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", phttp.NewBadRequestField("website_url", "website URL is required")
	}
	lower := strings.ToLower(s)
	if !strings.HasPrefix(lower, "http://") && !strings.HasPrefix(lower, "https://") {
		if strings.Contains(s, "://") {
			return "", phttp.NewBadRequestField("website_url", "website URL must be a valid http(s) URL")
		}
		s = "https://" + s
	}
	u, err := url.Parse(s)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || strings.ContainsAny(u.Host, " \t") {
		return "", phttp.NewBadRequestField("website_url", "website URL must be a valid http(s) URL")
	}
	if u.Host == "" {
		return "", phttp.NewBadRequestField("website_url", "website URL must include a host (e.g. https://example.com)")
	}
	return u.String(), nil
}

// validateLogoDimensions enforces the minimum size floor and the accepted
// aspect-ratio band. The tile cover-crops any accepted ratio, so a 16:9 upload
// (like the shipped seed assets) is valid; only squares, portraits and extreme
// panoramas are rejected. Error messages carry the actual numbers.
func validateLogoDimensions(width, height int) error {
	if width < MinPartnerLogoWidth || height < MinPartnerLogoHeight {
		return phttp.NewBadRequest(fmt.Sprintf(
			"logo must be at least %d×%d pixels (got %d×%d)",
			MinPartnerLogoWidth, MinPartnerLogoHeight, width, height))
	}
	ratio := float64(width) / float64(height)
	if ratio < partnerLogoAspectMin || ratio > partnerLogoAspectMax {
		return phttp.NewBadRequest(fmt.Sprintf(
			"logo ratio %.2f (got %d×%d) is outside the accepted %.2f–%.2f band "+
				"(16:10 to 16:9); try 800×500 (16:10) or 800×450 (16:9)",
			ratio, width, height, partnerLogoAspectMin, partnerLogoAspectMax))
	}
	return nil
}

func readLogo(body io.Reader, max int64) ([]byte, error) {
	return readImage(body, max)
}

// readImage reads at most max bytes from an upload body and rejects an empty or
// oversized file. The caller supplies the domain-specific size message via max.
func readImage(body io.Reader, max int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(body, max+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, phttp.NewBadRequest("empty image file")
	}
	if int64(len(data)) > max {
		return nil, phttp.NewBadRequest(fmt.Sprintf("image must be %dMB or smaller", max>>20))
	}
	return data, nil
}

func mapNotFound(err error) error {
	if errors.Is(err, ErrNotFound) {
		return phttp.NewNotFound("partner not found")
	}
	return err
}

// isPartnerDimensionCheck reports whether err is a Postgres CHECK-constraint
// violation (SQLSTATE 23514) on a landing_partners size wall (049's
// landing_partners_width_check / landing_partners_height_check). This is the
// defence-in-depth path: the service already validates the same floor, so this
// only fires if the code and DB floors drift again — the admin then sees a 400
// instead of a 500, no incident row is minted, and the uploaded R2 object is
// cleaned up.
func isPartnerDimensionCheck(err error) bool {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23514" {
		return false
	}
	return strings.Contains(pgErr.ConstraintName, "landing_partners")
}
