// Package notify is the single typed writer for engagement.notifications.
// Every notification carries a stable event_code so the web/mobile clients can
// map rows without message-text matching.
package notify

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// EventCode is a stable engagement.notifications.event_code literal.
type EventCode string

const (
	EventAdminQuestion                   EventCode = "admin.question"
	EventGuideContactShared              EventCode = "guide.contact_shared"
	EventGuidePaymentRequested           EventCode = "guide.payment_requested"
	EventAdmissionsApplicationConfirmed  EventCode = "admissions.application_confirmed"
	EventAdmissionsStatusChanged         EventCode = "admissions.status_changed"
	EventAdmissionsRefundDecided         EventCode = "admissions.refund_decided"
	EventTrustscoreCollegeWarning        EventCode = "trustscore.college_warning"
	EventTrustscoreCollegeAutoSuspended  EventCode = "trustscore.college_auto_suspended"
	EventStudentKYCVerified              EventCode = "student.kyc_verified"
	EventStudentKYCRejected              EventCode = "student.kyc_rejected"
	EventExternalClaimSubmitted          EventCode = "external_claim.submitted"
	EventExternalClaimNeedsProof         EventCode = "external_claim.needs_proof"
	EventExternalClaimProofUploaded      EventCode = "external_claim.proof_uploaded"
	EventExternalClaimSupportVerified    EventCode = "external_claim.support_verified"
	EventExternalClaimLinkConfirmed      EventCode = "external_claim.link_confirmed"
	EventExternalClaimDisputed           EventCode = "external_claim.disputed"
	EventExternalClaimDisputeUpheld      EventCode = "external_claim.dispute_upheld"
	EventExternalClaimDisputeDismissed   EventCode = "external_claim.dispute_dismissed"
	EventExternalClaimConsentReminder    EventCode = "external_claim.consent_reminder"
	EventExternalClaimNeedsProofReminder EventCode = "external_claim.needs_proof_reminder"
	EventExternalClaimAutoRejected       EventCode = "external_claim.auto_rejected"
	EventExternalClaimApproved           EventCode = "external_claim.approved"
	EventExternalClaimRejected           EventCode = "external_claim.rejected"
	EventSupportGrievanceEscalated       EventCode = "support.grievance_escalated"
	EventSupportGrievanceReopened        EventCode = "support.grievance_reopened"
	EventSupportGrievanceTriaged         EventCode = "support.grievance_triaged"
	EventSupportNilaHumanRequested       EventCode = "support.nila_human_requested"
)

// Insert writes one notification row with its typed event code. An empty
// recipient email is skipped.
func Insert(ctx context.Context, tx pgx.Tx, userEmail string, code EventCode, text string) error {
	if userEmail == "" {
		return nil
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO engagement.notifications (user_email, text, event_code)
		VALUES ($1, $2, $3)`, userEmail, text, string(code))
	return err
}
