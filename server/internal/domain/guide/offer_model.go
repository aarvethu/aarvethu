// guide fee-concession offers (migration 099, V4.0 §08/§09).
//
// A guide proposes a fee concession for one course at one college; the college
// approves or rejects it. The student payable fee is derived by the database
// (official − concession), never supplied by a client. The guide's own
// remuneration stays on the offer row and is deliberately absent from every
// college/student response.
package guide

// GuideOfferStatus is the lifecycle of a concession offer.
type GuideOfferStatus string

const (
	GuideOfferPending   GuideOfferStatus = "pending"
	GuideOfferApproved  GuideOfferStatus = "approved"
	GuideOfferRejected  GuideOfferStatus = "rejected"
	GuideOfferWithdrawn GuideOfferStatus = "withdrawn"
)

// GuideOfferInput is what a guide submits.
type GuideOfferInput struct {
	CollegeID         string  `json:"college_id"`
	CourseLabel       string  `json:"course_label"`
	Department        string  `json:"department"`
	OfficialFee       float64 `json:"official_fee"`
	ConcessionAmount  float64 `json:"concession_amount"`
	GuideRemuneration float64 `json:"guide_remuneration"`
	ValidityFrom      string  `json:"validity_from"` // YYYY-MM-DD
	ValidityTo        string  `json:"validity_to"`   // YYYY-MM-DD
	Terms             string  `json:"terms"`
	ProofObjectKey    string  `json:"proof_object_key"`
	ProofFileName     string  `json:"proof_file_name"`
}

// GuideOfferVerdictInput is the college decision.
type GuideOfferVerdictInput struct {
	Decision string `json:"decision"` // approve | reject
	Reason   string `json:"reason"`
}

// GuideOffer is the row as the guide or the college reads it.
type GuideOffer struct {
	ID                string  `json:"id"`
	GuideID           string  `json:"guide_id"`
	GuideName         string  `json:"guide_name"`
	CollegeID         string  `json:"college_id"`
	CourseLabel       string  `json:"course_label"`
	Department        string  `json:"department"`
	OfficialFee       float64 `json:"official_fee"`
	ConcessionAmount  float64 `json:"concession_amount"`
	StudentPayableFee float64 `json:"student_payable_fee"`
	ValidityFrom      string  `json:"validity_from"`
	ValidityTo        string  `json:"validity_to"`
	Terms             string  `json:"terms"`
	ProofFileName     string  `json:"proof_file_name,omitempty"`
	ProofURL          string  `json:"proof_url,omitempty"`
	Status            string  `json:"status"`
	DecisionReason    string  `json:"decision_reason,omitempty"`
	DecidedAt         string  `json:"decided_at,omitempty"`
	CreatedAt         string  `json:"created_at"`

	// GuideRemuneration is private to the guide's own view and the staff
	// review; it is cleared before a college ever sees the row.
	GuideRemuneration float64 `json:"guide_remuneration,omitempty"`

	proofObjectKey string
}
