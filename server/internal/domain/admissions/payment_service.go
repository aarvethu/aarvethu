// payment_service.go — application & admission fee payment (M2).
//
// Fee amounts (AY 2027–28, College Partner Commercial Model — deduction
// model, user-directed):
//
//	application_fee = the college's listed application_fee (bounded by the
//	                  Super-Admin profile schema, default ₹0–₹750). The
//	                  student pays exactly that; AARVETHU deducts its
//	                  application service charge (₹250) from it and settles
//	                  the remainder to the college.
//	admission_fee   = the college's listed admission_fee (bounded by the
//	                  profile schema, default ₹1–₹10,000), paid 100% by the
//	                  student. AARVETHU deducts its confirmed admission
//	                  charge (₹750) and settles the remainder. The college
//	                  must have published a fee; if it has not, the offer
//	                  card blocks and the API rejects it. The old
//	                  round(tuition × 0.1) formula is retired.
//
// No student-side surcharge exists ("Additional Student Charges – NIL") and
// no per-admission commission ("Additional Commission – 0%"): the ₹15 flat
// platform fee of the previous model is gone. Both charges are read from
// pricing_master (crm.fn_platform_charge) and capped at the fee itself, so a
// college whose listed fee is below the charge never owes the platform
// money: platformFee = min(charge, amount), collegeFee = amount − platformFee.
// Every paid fee is written to catalog.college_earnings with that split, so
// the settlement ledger states exactly what the college is owed.
//
//	completePayment (L831–867) — on admission_fee success, ONE transaction:
//	  0. outcome === "failure"  → no record, toast only (L833)
//	  1. student has another confirmed app → 409 block (L836–839)
//	  2. insert payment {type, amount, method, 'paid', TXN-DEMO-XXXXXX,
//	     consent {termsVersion, refundPolicyVersion, acceptedAt}}   (L841–843)
//	  3. status = confirmed, admission_number = ARV-ADM-XXXXXXXX    (L845–846)
//	  4. timeline {confirmed, "Admission fee paid — admission confirmed"}
//	  5. seat decrement: seats_remaining = MAX(0, remaining - 1)     (L851)
//	  6. every OTHER offer-status app of this student →
//	       status = offer_unavailable, timeline note
//	       "Admission Not Available — Another Admission Secured"     (L852–855)
//	       + refund request {application_fee, 60%, amount,
//	         "Another admission secured — application no longer proceeding"}
//	       iff that app has an application_fee payment and no refund yet
//
//	Payment methods: UPI, Card, Net Banking (L935). Simulated outcome radio:
//	Success/Failure — failure persists NOTHING (parity).
//
// The whole flow runs inside the RLS middleware's per-request transaction
// (single mutation path), so steps 2–6 are atomic.
package admissions

import (
	"context"
	"fmt"
	"math"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/domain/trustscore"
	"github.com/aarvethu/server/internal/integration/payment"
	phttp "github.com/aarvethu/server/internal/platform/http"
	"github.com/aarvethu/server/internal/platform/notify"
	"github.com/aarvethu/server/internal/platform/realtime"
)

// AARVETHU's deduction from a paid college fee (AY 2027–28 deduction
// model). The live values are read from pricing_master
// (crm.fn_platform_charge); these constants are the policy defaults used
// when the config row cannot be read, so a payment is never blocked by a
// config lookup.
const (
	DefaultApplicationServiceCharge = 250.0
	DefaultConfirmedAdmissionCharge = 750.0
)

// MaxCollegeApplicationFee is the maximum a college may set (₹0–750).
const MaxCollegeApplicationFee = 750.0

// MaxCollegeAdmissionFee is the outer hard cap a college's listed admission fee
// may reach (₹0–10,000); the admin schema max is validated ≤ this.
const MaxCollegeAdmissionFee = 10000.0

// PaymentService wires payments to the repository and gateway.
type PaymentService struct {
	repo     *Repository
	gw       *payment.Service
	terms    TermsProvider
	pub      realtime.Publisher
	observer PaymentObserver
	trust    *trustscore.Service
}

type PaymentObserver interface {
	OnPaymentPaid(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) error
}

// TermsProvider supplies the current legal doc versions for consent
// snapshots (system.terms_documents via the system domain).
type TermsProvider interface {
	CurrentVersions(ctx context.Context, tx pgx.Tx) (terms, refundPolicy string, err error)
}

// NewPaymentService creates the payment service. pub may be nil to disable
// realtime push (tests, degraded mode).
func NewPaymentService(repo *Repository, gw *payment.Service, terms TermsProvider, pub realtime.Publisher) *PaymentService {
	return &PaymentService{repo: repo, gw: gw, terms: terms, pub: pub}
}

func (s *PaymentService) SetObserver(observer PaymentObserver) { s.observer = observer }

// SetTrustScore wires the AARVETHU Score engine (admission_secured bonus).
func (s *PaymentService) SetTrustScore(t *trustscore.Service) { s.trust = t }

// charge reads AARVETHU's service charge for the fee being paid: the college's
// agreed contract terms first (Founding 100 grandfathering), then
// pricing_master (crm.fn_platform_charge_for). A failed read falls back to the
// policy default so a payment is never blocked by config.
func (s *PaymentService) charge(ctx context.Context, tx pgx.Tx, collegeID, kind string, def float64) float64 {
	c, err := s.repo.PlatformCharge(ctx, tx, collegeID, kind)
	if err != nil || c < 0 {
		return def
	}
	return c
}

// PayRequest is the payment payload from the client.
type PayRequest struct {
	ApplicationID string `json:"application_id"`
	Type          string `json:"type"`    // application_fee | admission_fee
	Method        string `json:"method"`  // UPI | Card | Net Banking
	Outcome       string `json:"outcome"` // success | failure (sandbox radio)
	Consent       bool   `json:"consent"` // all consent checkboxes ticked
}

// PayResult reports what happened.
type PayResult struct {
	Status          string  `json:"status"`
	ApplicationID   string  `json:"application_id"`
	AdmissionNumber string  `json:"admission_number,omitempty"`
	TxnID           string  `json:"txn_id"`
	Amount          float64 `json:"amount"`
	CollegeFee      float64 `json:"college_fee,omitempty"`
	PlatformFee     float64 `json:"platform_fee,omitempty"`
	SeatsRemaining  int     `json:"seats_remaining,omitempty"`
	OffersClosed    int     `json:"offers_closed,omitempty"`
	// WithdrawnOffers names the competing offers this confirmation closed, so
	// the student is told explicitly instead of finding them silently changed.
	WithdrawnOffers []string `json:"withdrawn_offers,omitempty"`
}

// Pay executes a payment. For application_fee it is the ApplyFlow step-4 gate
// (L1158); for admission_fee it runs the full confirmation cascade (L831–867).
func (s *PaymentService) Pay(ctx context.Context, tx pgx.Tx, studentEmail string, req PayRequest) (*PayResult, error) {
	if req.ApplicationID == "" {
		return nil, phttp.NewBadRequest("application_id is required")
	}
	if req.Type != "application_fee" && req.Type != "admission_fee" {
		return nil, phttp.NewBadRequest("type must be application_fee or admission_fee")
	}
	if req.Method != "UPI" && req.Method != "Card" && req.Method != "Net Banking" {
		return nil, phttp.NewBadRequest("method must be UPI, Card or Net Banking")
	}
	if !req.Consent {
		return nil, phttp.NewForbidden("payment requires consent to the terms and refund policy")
	}

	// Lock the student's application row.
	app, err := s.repo.LockApplicationForStudent(ctx, tx, req.ApplicationID, studentEmail)
	if err != nil {
		return nil, err
	}
	if app == nil {
		return nil, phttp.NewNotFound("application not found")
	}
	paid, err := s.repo.HasPaidPayment(ctx, tx, app.ID, req.Type)
	if err != nil {
		return nil, err
	}
	if paid {
		return nil, phttp.NewConflict("This fee has already been paid.")
	}

	var amount, collegeFee, platformFee float64
	switch req.Type {
	case "application_fee":
		if app.Status == "" {
			return nil, phttp.NewBadRequest("application not yet submitted")
		}
		// The student pays the college's listed application fee only
		// (schema-bounded, default ₹0–₹750). AARVETHU's service charge is
		// deducted from that fee, never added on top (deduction model).
		listed, err := s.repo.GetCollegeApplicationFee(ctx, tx, app.CollegeID)
		if err != nil {
			return nil, err
		}
		minFee, maxFee, err := s.repo.FeeBounds(ctx, tx, "admission", "application_fee", 0, MaxCollegeApplicationFee)
		if err != nil {
			return nil, err
		}
		if listed < minFee {
			listed = minFee
		}
		if listed > maxFee {
			listed = maxFee
		}
		if listed > MaxCollegeApplicationFee {
			listed = MaxCollegeApplicationFee
		}
		amount = listed
		platformFee = math.Min(s.charge(ctx, tx, app.CollegeID, "application", DefaultApplicationServiceCharge), amount)
		collegeFee = amount - platformFee
	case "admission_fee":
		// Offer must be issued and accepted before the admission fee.
		if app.Status != "offer" {
			return nil, phttp.NewBadRequest("admission fee requires an issued offer")
		}
		// The college's listed admission fee is the whole amount the student
		// pays. An unset fee means the profile is incomplete and the offer
		// cannot be paid.
		fee, err := s.repo.GetCollegeAdmissionFee(ctx, tx, app.CollegeID)
		if err != nil {
			return nil, err
		}
		if fee == nil {
			return nil, phttp.NewBadRequest("This college has not published an admission fee yet — contact the college.")
		}
		minFee, maxFee, err := s.repo.FeeBounds(ctx, tx, "admission", "admission_fee", 1, MaxCollegeAdmissionFee)
		if err != nil {
			return nil, err
		}
		if *fee < minFee || *fee > maxFee || *fee > MaxCollegeAdmissionFee {
			return nil, phttp.NewBadRequest("admission fee is outside the allowed limits")
		}
		amount = *fee
		// Confirmed admission charge: deducted from the fee, capped at it.
		platformFee = math.Min(s.charge(ctx, tx, app.CollegeID, "admission", DefaultConfirmedAdmissionCharge), amount)
		collegeFee = amount - platformFee
	}

	// Simulated failure: persist NOTHING (reference L833 — toast only).
	if req.Outcome == "failure" {
		return &PayResult{
			Status:        "failed",
			ApplicationID: app.ID,
			Amount:        amount,
			CollegeFee:    collegeFee,
			PlatformFee:   platformFee,
		}, nil
	}
	if req.Outcome != "" && req.Outcome != "success" {
		return nil, phttp.NewBadRequest("outcome must be success or failure")
	}

	// Charge through the gateway (mock = 900ms + TXN-DEMO-XXXXXX, reference
	// parity; real Razorpay path when credentials exist).
	res, err := s.gw.ProcessPayment(ctx, amount, req.Method)
	if err != nil {
		return nil, err
	}

	// Consent snapshot: current legal doc versions (reference L935).
	termsVersion, refundVersion := "1.0", "1.0"
	if s.terms != nil {
		tv, rv, err := s.terms.CurrentVersions(ctx, tx)
		if err == nil {
			termsVersion, refundVersion = tv, rv
		}
	}

	paymentID, err := s.repo.InsertPayment(ctx, tx, app.ID, req.Type, req.Method,
		res.TxnID, res.GatewayRef, termsVersion, refundVersion, amount, collegeFee, platformFee)
	if err != nil {
		return nil, err
	}

	result := &PayResult{
		Status:        "paid",
		ApplicationID: app.ID,
		TxnID:         res.TxnID,
		Amount:        amount,
		CollegeFee:    collegeFee,
		PlatformFee:   platformFee,
	}

	if req.Type == "application_fee" {
		// Sandbox earnings ledger: the college's split awaits its payout cycle.
		if err := s.repo.InsertCollegeEarning(ctx, tx, app.CollegeID, app.ID, paymentID,
			collegeFee, platformFee, res.TxnID); err != nil {
			return nil, err
		}
		if s.observer != nil {
			if err := s.observer.OnPaymentPaid(ctx, tx, studentEmail, app.ID); err != nil {
				return nil, err
			}
		}
		return result, nil
	}

	// ── Admission fee: the confirmation cascade (L845–861) ──

	// One-active-admission invariant (L836–839): paying while another app is
	// confirmed is blocked with the reference message.
	confirmedElsewhere, err := s.repo.StudentHasConfirmedElsewhere(ctx, tx, studentEmail, app.ID)
	if err != nil {
		return nil, err
	}
	if confirmedElsewhere {
		return nil, phttp.NewConflict("You already have a confirmed admission elsewhere — only one active admission is allowed at a time.")
	}

	// status = confirmed + admission number (ARV-ADM-XXXXXXXX, genCode L846).
	admissionNumber := genCode("ADM")
	if err := s.repo.UpdateApplicationStatus(ctx, tx, app.ID, "confirmed"); err != nil {
		return nil, err
	}
	if err := s.repo.SetAdmissionNumber(ctx, tx, app.ID, admissionNumber); err != nil {
		return nil, err
	}
	if err := s.repo.InsertTimeline(ctx, tx, app.ID, "confirmed",
		"Admission fee paid — admission confirmed", studentEmail, "student"); err != nil {
		return nil, err
	}
	result.AdmissionNumber = admissionNumber

	// Seat decrement, floored at 0 (L851) — row-locked UPDATE.
	seats, err := s.repo.DecrementSeat(ctx, tx, app.CourseID)
	if err != nil {
		return nil, err
	}
	result.SeatsRemaining = seats

	// Every OTHER offer of this student → offer_unavailable + 60% auto
	// refund request (L852–861).
	offers, err := s.repo.ListOffersElsewhere(ctx, tx, studentEmail, app.ID)
	if err != nil {
		return nil, err
	}
	for _, other := range offers {
		result.WithdrawnOffers = append(result.WithdrawnOffers,
			fmt.Sprintf("%s – %s", other.CollegeName, other.CourseName))
		if err := s.repo.UpdateApplicationStatus(ctx, tx, other.ID, "offer_unavailable"); err != nil {
			return nil, err
		}
		if err := s.repo.InsertTimeline(ctx, tx, other.ID, "offer_unavailable",
			"Admission Not Available — Another Admission Secured", studentEmail, "student"); err != nil {
			return nil, err
		}
		// Auto refund: 60% of the application fee, iff an application_fee
		// payment exists (reference L856–859; target flow guide §10).
		appFeePay, err := s.repo.FindPayment(ctx, tx, other.ID, "application_fee")
		if err != nil {
			return nil, err
		}
		if appFeePay == nil {
			continue
		}
		hasRefund, err := s.repo.HasRefundOfType(ctx, tx, other.ID, "application_fee")
		if err != nil {
			return nil, err
		}
		if hasRefund {
			continue
		}
		pct := 60
		if _, err := s.repo.InsertRefundRequest(ctx, tx, other.ID, "application_fee",
			"Another admission secured — application no longer proceeding",
			&pct, math.Round(appFeePay.Amount*0.6)); err != nil {
			return nil, err
		}
		result.OffersClosed++
	}

	// Notification (reference pattern for status changes).
	if err := s.repo.InsertNotification(ctx, tx, studentEmail, notify.EventAdmissionsApplicationConfirmed,
		fmt.Sprintf("Admission confirmed — admission number %s.", admissionNumber)); err != nil {
		return nil, err
	}
	// Push a notif hint so the student's badge/list refresh in realtime.
	if s.pub != nil {
		s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(studentEmail), `{"reason":"changed"}`)
	}
	// College earnings ledger: the college's settlement (the listed fee less
	// the AARVETHU charge) is credited to the college; the retained charge is
	// the platform_amount. Billing sums college_amount → holdings and the
	// weekly payout cycle picks it up automatically.
	if err := s.repo.InsertCollegeEarning(ctx, tx, app.CollegeID, app.ID, paymentID,
		collegeFee, platformFee, res.TxnID); err != nil {
		return nil, err
	}
	// Earn-back: a confirmed admission signals a college students trust.
	if s.trust != nil {
		if _, err := s.trust.RecordBonus(ctx, tx, app.CollegeID,
			trustscore.EventAdmissionSecured, "application", app.ID,
			"Student admission confirmed", s.trust.Rules().Bonuses.AdmissionSecured); err != nil {
			return nil, err
		}
	}
	if s.observer != nil {
		if err := s.observer.OnPaymentPaid(ctx, tx, studentEmail, app.ID); err != nil {
			return nil, err
		}
	}

	return result, nil
}

// AcceptOffer records offer acceptance metadata (reference L918 — sets
// offerAcceptedAt/By, does NOT change status; unlocks the pay-admission-fee
// button in the client).
func (s *PaymentService) AcceptOffer(ctx context.Context, tx pgx.Tx, studentEmail, applicationID string) error {
	app, err := s.repo.LockApplicationForStudent(ctx, tx, applicationID, studentEmail)
	if err != nil {
		return err
	}
	if app == nil {
		return phttp.NewNotFound("application not found")
	}
	if app.Status != "offer" {
		return phttp.NewBadRequest("offer is not in offer status")
	}
	return s.repo.SetOfferAccepted(ctx, tx, applicationID, studentEmail)
}

// HasCurrentKYC reports whether the student has a current KYC document, for the
// offer-acceptance soft gate. Informational only — acceptance is never blocked
// by a missing document.
func (s *PaymentService) HasCurrentKYC(ctx context.Context, tx pgx.Tx, userID string) (bool, error) {
	return s.repo.HasCurrentKYCForUser(ctx, tx, userID)
}
