// guide fee-concession persistence (migration 099).
package guide

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
)

const guideOfferColumns = `
	o.id::text, o.guide_id::text, COALESCE(NULLIF(gp.display_name, ''), u.name) AS guide_name,
	o.college_id::text, o.course_label, o.department,
	o.official_fee::float8, o.concession_amount::float8, o.student_payable_fee::float8,
	o.guide_remuneration::float8,
	o.validity_from::text, o.validity_to::text, o.terms,
	COALESCE(o.proof_object_key, ''), COALESCE(o.proof_file_name, ''),
	o.status::text, o.decision_reason,
	COALESCE(to_char(o.decided_at, 'YYYY-MM-DD"T"HH24:MI:SSOF'), ''),
	to_char(o.created_at, 'YYYY-MM-DD"T"HH24:MI:SSOF')`

const guideOfferFrom = `
	FROM crm.guide_fee_offers o
	JOIN platform.users u ON u.id = o.guide_id
	LEFT JOIN crm.guide_profiles gp ON gp.user_id = o.guide_id`

func scanGuideOffer(row pgx.Row) (*GuideOffer, error) {
	var o GuideOffer
	if err := row.Scan(&o.ID, &o.GuideID, &o.GuideName, &o.CollegeID,
		&o.CourseLabel, &o.Department, &o.OfficialFee, &o.ConcessionAmount,
		&o.StudentPayableFee, &o.GuideRemuneration, &o.ValidityFrom,
		&o.ValidityTo, &o.Terms, &o.proofObjectKey, &o.ProofFileName,
		&o.Status, &o.DecisionReason, &o.DecidedAt, &o.CreatedAt); err != nil {
		return nil, err
	}
	return &o, nil
}

// CreateGuideOffer inserts a pending offer owned by the guide.
func (r *Repository) CreateGuideOffer(ctx context.Context, tx pgx.Tx, guideID string, in GuideOfferInput) (*GuideOffer, error) {
	return scanGuideOffer(tx.QueryRow(ctx, `
		WITH ins AS (
			INSERT INTO crm.guide_fee_offers
				(guide_id, college_id, course_label, department, official_fee,
				 concession_amount, guide_remuneration, validity_from, validity_to,
				 terms, proof_object_key, proof_file_name)
			VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::date, $9::date, $10,
			        NULLIF($11, ''), NULLIF($12, ''))
			RETURNING *
		)
		SELECT `+guideOfferColumns+`
		FROM ins o
		JOIN platform.users u ON u.id = o.guide_id
		LEFT JOIN crm.guide_profiles gp ON gp.user_id = o.guide_id`,
		guideID, in.CollegeID, in.CourseLabel, in.Department, in.OfficialFee,
		in.ConcessionAmount, in.GuideRemuneration, in.ValidityFrom, in.ValidityTo,
		in.Terms, in.ProofObjectKey, in.ProofFileName))
}

// ListGuideOffers returns the guide's own offers, highest saving first
// (V4.0: savings = official_fee - student_payable_fee).
func (r *Repository) ListGuideOffers(ctx context.Context, tx pgx.Tx, guideID string) ([]GuideOffer, error) {
	rows, err := tx.Query(ctx, `
		SELECT `+guideOfferColumns+guideOfferFrom+`
		WHERE o.guide_id = $1::uuid
		ORDER BY (o.official_fee - o.student_payable_fee) DESC, o.created_at DESC`, guideID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideOffer{}
	for rows.Next() {
		o, err := scanGuideOffer(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *o)
	}
	return out, rows.Err()
}

// ListCollegeOffers returns offers addressed to the college. status is
// "pending", "decided" or "" (both).
func (r *Repository) ListCollegeOffers(ctx context.Context, tx pgx.Tx, collegeID, status string) ([]GuideOffer, error) {
	filter := ""
	switch status {
	case "pending":
		filter = " AND o.status = 'pending'"
	case "decided":
		filter = " AND o.status IN ('approved', 'rejected')"
	}
	rows, err := tx.Query(ctx, `
		SELECT `+guideOfferColumns+guideOfferFrom+`
		WHERE o.college_id = $1::uuid`+filter+`
		ORDER BY (o.status = 'pending') DESC, o.created_at DESC`, collegeID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []GuideOffer{}
	for rows.Next() {
		o, err := scanGuideOffer(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *o)
	}
	return out, rows.Err()
}

// GetGuideOffer reads one offer scoped to the guide.
func (r *Repository) GetGuideOffer(ctx context.Context, tx pgx.Tx, guideID, offerID string) (*GuideOffer, error) {
	o, err := scanGuideOffer(tx.QueryRow(ctx, `
		SELECT `+guideOfferColumns+guideOfferFrom+`
		WHERE o.id = $1::uuid AND o.guide_id = $2::uuid`, offerID, guideID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return o, err
}

// DecideGuideOffer records the college verdict. Only a still-pending offer can
// be decided; the conditional UPDATE is the concurrency guard, so a second
// reviewer hitting the same row leaves it untouched and gets ErrOfferDecided.
// The append-only decision row is written in the same transaction.
func (r *Repository) DecideGuideOffer(ctx context.Context, tx pgx.Tx, collegeID, offerID, decidedBy, decision, reason string) (*GuideOffer, error) {
	tag, err := tx.Exec(ctx, `
		UPDATE crm.guide_fee_offers
		   SET status = $3::crm.guide_offer_status,
		       decided_by = $4::uuid,
		       decided_at = now(),
		       decision_reason = $5,
		       updated_at = now()
		 WHERE id = $1::uuid AND college_id = $2::uuid AND status = 'pending'`,
		offerID, collegeID, decision, decidedBy, reason)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		// Distinguish "not yours / absent" from "already decided" without
		// leaking another college's row.
		var exists bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS(SELECT 1 FROM crm.guide_fee_offers
			               WHERE id = $1::uuid AND college_id = $2::uuid)`,
			offerID, collegeID).Scan(&exists); err != nil {
			return nil, err
		}
		if !exists {
			return nil, ErrNotFound
		}
		return nil, ErrOfferDecided
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO crm.guide_offer_decisions
			(offer_id, college_id, decided_by, decision, reason)
		VALUES ($1::uuid, $2::uuid, $3::uuid, $4::crm.guide_offer_decision, $5)`,
		offerID, collegeID, decidedBy, decision, reason); err != nil {
		return nil, err
	}
	o, err := scanGuideOffer(tx.QueryRow(ctx, `
		SELECT `+guideOfferColumns+guideOfferFrom+`
		WHERE o.id = $1::uuid AND o.college_id = $2::uuid`, offerID, collegeID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	return o, err
}

// SetGuideOfferProof attaches an uploaded proof file to a pending offer.
func (r *Repository) SetGuideOfferProof(ctx context.Context, tx pgx.Tx, guideID, offerID, objectKey, fileName string) (*GuideOffer, error) {
	tag, err := tx.Exec(ctx, `
		UPDATE crm.guide_fee_offers
		   SET proof_object_key = $3, proof_file_name = $4, updated_at = now()
		 WHERE id = $1::uuid AND guide_id = $2::uuid AND status = 'pending'`,
		offerID, guideID, objectKey, fileName)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrOfferDecided
	}
	return r.GetGuideOffer(ctx, tx, guideID, offerID)
}

// WithdrawGuideOffer lets the guide pull back a pending offer.
func (r *Repository) WithdrawGuideOffer(ctx context.Context, tx pgx.Tx, guideID, offerID string) (*GuideOffer, error) {
	tag, err := tx.Exec(ctx, `
		UPDATE crm.guide_fee_offers
		   SET status = 'withdrawn', updated_at = now()
		 WHERE id = $1::uuid AND guide_id = $2::uuid AND status = 'pending'`,
		offerID, guideID)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, ErrOfferDecided
	}
	return r.GetGuideOffer(ctx, tx, guideID, offerID)
}
