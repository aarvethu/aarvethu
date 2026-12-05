// guide fee-concession offers: validation, verdict and proof handling
// (migration 099, V4.0 §08/§09).
//
// Single mutation path (§3.5): handler → service (validate) → repository.
// AARVETHU is not a party to the concession: the college authorises the
// discount and pays the guide under its own agreement. This service therefore
// records authorisation only — it moves no credits and pays no commission.
package guide

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	phttp "github.com/aarvethu/server/internal/platform/http"
)

// ErrOfferDecided is returned when a verdict or withdrawal races an earlier
// decision on the same offer.
var ErrOfferDecided = errors.New("guide: offer already decided")

var isoDate = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

const (
	maxOfferProofSize = 10 << 20
	offerTermsLimit   = 4000
	offerReasonLimit  = 2000
)

// maxOfferConcession is the ceiling on a single concession. It is a sanity
// bound, not policy: the college remains the authority that accepts a discount.
const maxOfferConcession = 1000000

// CreateGuideOffer validates and stores a pending concession offer.
func (s *Service) CreateGuideOffer(ctx context.Context, tx pgx.Tx, guideID string, in GuideOfferInput) (*GuideOffer, error) {
	in.CourseLabel = strings.TrimSpace(in.CourseLabel)
	in.Department = strings.TrimSpace(in.Department)
	in.Terms = strings.TrimSpace(in.Terms)

	switch {
	case !isUUID(in.CollegeID):
		return nil, phttp.NewBadRequestField("college_id", "choose a college")
	case in.CourseLabel == "" || len(in.CourseLabel) > 200:
		return nil, phttp.NewBadRequestField("course_label", "course is required (max 200 characters)")
	case len(in.Department) > 200:
		return nil, phttp.NewBadRequestField("department", "department is too long")
	case in.OfficialFee <= 0 || in.OfficialFee > maxOfferConcession:
		return nil, phttp.NewBadRequestField("official_fee", "official fee must be greater than zero")
	case in.ConcessionAmount < 0 || in.ConcessionAmount > in.OfficialFee:
		return nil, phttp.NewBadRequestField("concession_amount", "concession must be between zero and the official fee")
	case in.GuideRemuneration < 0 || in.GuideRemuneration > maxOfferConcession:
		return nil, phttp.NewBadRequestField("guide_remuneration", "remuneration must not be negative")
	case len(in.Terms) > offerTermsLimit:
		return nil, phttp.NewBadRequestField("terms", "terms must be 4000 characters or fewer")
	}
	if err := validateValidity(in.ValidityFrom, in.ValidityTo); err != nil {
		return nil, err
	}

	offer, err := s.repo.CreateGuideOffer(ctx, tx, guideID, in)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return nil, phttp.NewBadRequestField("college_id", "choose a college")
		}
		return nil, err
	}
	s.presignOfferProof(ctx, offer)
	return offer, nil
}

func validateValidity(from, to string) error {
	if !isoDate.MatchString(from) || !isoDate.MatchString(to) {
		return phttp.NewBadRequestField("validity_from", "validity dates must be YYYY-MM-DD")
	}
	f, errFrom := time.Parse("2006-01-02", from)
	t, errTo := time.Parse("2006-01-02", to)
	if errFrom != nil || errTo != nil {
		return phttp.NewBadRequestField("validity_from", "validity dates must be YYYY-MM-DD")
	}
	if t.Before(f) {
		return phttp.NewBadRequestField("validity_to", "validity end must not precede its start")
	}
	if t.Before(time.Now().UTC().Truncate(24 * time.Hour)) {
		return phttp.NewBadRequestField("validity_to", "validity window is already over")
	}
	return nil
}

func isUUID(s string) bool {
	if len(s) != 36 {
		return false
	}
	for i, c := range s {
		switch i {
		case 8, 13, 18, 23:
			if c != '-' {
				return false
			}
		default:
			if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')) {
				return false
			}
		}
	}
	return true
}

func (s *Service) presignOfferProof(ctx context.Context, o *GuideOffer) {
	if o == nil || o.proofObjectKey == "" || s.kyc == nil {
		return
	}
	if url, err := s.kyc.PresignGet(ctx, o.proofObjectKey, guideKYCPresignTTL); err == nil {
		o.ProofURL = url
	}
}

// ListGuideOffers returns the guide's own offers.
func (s *Service) ListGuideOffers(ctx context.Context, tx pgx.Tx, guideID string) ([]GuideOffer, error) {
	offers, err := s.repo.ListGuideOffers(ctx, tx, guideID)
	if err != nil {
		return nil, err
	}
	for i := range offers {
		s.presignOfferProof(ctx, &offers[i])
	}
	return offers, nil
}

// ListCollegeOffers returns offers addressed to the college. The guide's
// private remuneration is cleared before the row leaves the service.
func (s *Service) ListCollegeOffers(ctx context.Context, tx pgx.Tx, collegeID, status string) ([]GuideOffer, error) {
	status = strings.ToLower(strings.TrimSpace(status))
	if status != "" && status != "pending" && status != "decided" {
		return nil, phttp.NewBadRequest(`status must be "pending", "decided" or empty`)
	}
	offers, err := s.repo.ListCollegeOffers(ctx, tx, collegeID, status)
	if err != nil {
		return nil, err
	}
	for i := range offers {
		offers[i].GuideRemuneration = 0
		s.presignOfferProof(ctx, &offers[i])
	}
	if offers == nil {
		offers = []GuideOffer{}
	}
	return offers, nil
}

// DecideGuideOffer records the college verdict on a pending offer.
func (s *Service) DecideGuideOffer(ctx context.Context, tx pgx.Tx, collegeID, userID, offerID string, in GuideOfferVerdictInput) (*GuideOffer, error) {
	in.Decision = strings.ToLower(strings.TrimSpace(in.Decision))
	in.Reason = strings.TrimSpace(in.Reason)
	if in.Decision != "approve" && in.Decision != "reject" {
		return nil, phttp.NewBadRequestField("decision", `decision must be "approve" or "reject"`)
	}
	if in.Decision == "reject" && in.Reason == "" {
		return nil, phttp.NewBadRequestField("reason", "a reason is required to reject an offer")
	}
	if len(in.Reason) > offerReasonLimit {
		return nil, phttp.NewBadRequestField("reason", "reason must be 2000 characters or fewer")
	}

	offer, err := s.repo.DecideGuideOffer(ctx, tx, collegeID, offerID, userID, in.Decision, in.Reason)
	switch {
	case errors.Is(err, ErrOfferDecided):
		return nil, phttp.NewConflict("this offer has already been decided")
	case errors.Is(err, ErrNotFound):
		return nil, phttp.NewNotFound("offer not found")
	case err != nil:
		return nil, err
	}
	offer.GuideRemuneration = 0
	s.presignOfferProof(ctx, offer)
	return offer, nil
}

// WithdrawGuideOffer lets the guide pull back a pending offer.
func (s *Service) WithdrawGuideOffer(ctx context.Context, tx pgx.Tx, guideID, offerID string) (*GuideOffer, error) {
	offer, err := s.repo.WithdrawGuideOffer(ctx, tx, guideID, offerID)
	switch {
	case errors.Is(err, ErrOfferDecided):
		return nil, phttp.NewConflict("only a pending offer can be withdrawn")
	case errors.Is(err, ErrNotFound):
		return nil, phttp.NewNotFound("offer not found")
	case err != nil:
		return nil, err
	}
	s.presignOfferProof(ctx, offer)
	return offer, nil
}

// UploadGuideOfferProof attaches the college-permission proof to a pending
// offer. The guide may replace it while the offer is still pending.
func (s *Service) UploadGuideOfferProof(ctx context.Context, tx pgx.Tx, guideID, offerID, filename, contentType string, body io.Reader) (*GuideOffer, error) {
	if s.kyc == nil || s.kyc.IsMock() {
		return nil, phttp.NewBadRequest("document storage is not configured")
	}
	filename = strings.TrimSpace(filename)
	dot := strings.LastIndex(filename, ".")
	if dot < 0 {
		return nil, phttp.NewBadRequest("only PDF, JPG, PNG or WEBP proof files are allowed")
	}
	ext := strings.ToLower(filename[dot:])
	ct, ok := allowedGuideKYCExt[ext]
	if !ok {
		return nil, phttp.NewBadRequest("only PDF, JPG, PNG or WEBP proof files are allowed")
	}
	if contentType != "" && contentType != ct {
		return nil, phttp.NewBadRequest("proof content type does not match its extension")
	}
	data, err := io.ReadAll(io.LimitReader(body, maxOfferProofSize+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, phttp.NewBadRequest("the uploaded proof is empty")
	}
	if len(data) > maxOfferProofSize {
		return nil, phttp.NewBadRequest("proof must be 10MB or smaller")
	}

	offer, err := s.repo.GetGuideOffer(ctx, tx, guideID, offerID)
	if errors.Is(err, ErrNotFound) {
		return nil, phttp.NewNotFound("offer not found")
	}
	if err != nil {
		return nil, err
	}
	if offer.Status != string(GuideOfferPending) {
		return nil, phttp.NewConflict("proof can only be attached to a pending offer")
	}

	key := fmt.Sprintf("guide-offers/%s/%d-proof%s", guideID, time.Now().UTC().UnixMilli(), ext)
	if err := s.kyc.Put(ctx, key, bytes.NewReader(data), ct); err != nil {
		return nil, err
	}
	updated, err := s.repo.SetGuideOfferProof(ctx, tx, guideID, offerID, key, filename)
	if err != nil {
		_ = s.kyc.Delete(ctx, key)
		return nil, err
	}
	s.presignOfferProof(ctx, updated)
	return updated, nil
}
