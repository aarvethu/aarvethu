package db

// Registrations for the Dec 31 second-dashboard follow-up (migrations 135/137,
// ADR-0003). Migration 136 only alters policies, so it adds no objects.
func init() {
	const workflow = "135_v4_dec31_external_admission_workflow.sql"
	relations135 := []string{
		"crm.external_admission_events",
		"system.legal_acceptances",
		"engagement.academic_grievances",
		"engagement.nila_kb",
		"engagement.nila_unanswered_queries",
	}
	requiredRelations = append(requiredRelations, relations135...)
	for _, rel := range relations135 {
		requiredObjectMigrations["relation "+rel] = workflow
	}

	functions135 := []string{
		"crm.fn_external_membership_defaults",
		"crm.fn_external_event",
		"crm.fn_external_release_locked",
		"crm.fn_submit_external_admission_v2",
		"crm.fn_attach_external_admission_proof",
		"crm.fn_support_verify_external_admission",
		"crm.fn_student_confirm_link",
		"crm.fn_student_dispute_link",
		"crm.fn_resolve_external_dispute",
		"crm.fn_sweep_external_admissions",
		"crm.fn_purge_external_proof",
		"system.fn_guard_legal_acceptance",
		"system.fn_has_legal_acceptance",
		"system.fn_record_legal_acceptance",
	}
	requiredFunctions = append(requiredFunctions, functions135...)
	for _, fn := range functions135 {
		requiredObjectMigrations["function "+fn] = workflow
	}

	admissionCols := []string{
		"payer_role", "payer_user_id", "college_id",
		"proof_object_key", "proof_mime", "proof_size_bytes", "proof_uploaded_at",
		"proof_verified_by", "proof_verified_at",
		"declaration_version", "declaration_accepted_at", "authorized_at",
		"consent_version", "link_confirmed_at",
		"status_before_dispute", "dispute_status", "dispute_reason",
		"disputed_at", "dispute_resolved_at", "dispute_resolution",
		"support_verified_by", "support_verified_at", "needs_proof_deadline",
		"reminder_3_sent_at", "reminder_6_sent_at", "refund_expiry_at",
		"decision_at", "proof_purge_after",
	}
	requiredColumns["crm.guide_external_admissions"] = append(
		requiredColumns["crm.guide_external_admissions"], admissionCols...,
	)
	for _, col := range admissionCols {
		requiredObjectMigrations["column crm.guide_external_admissions."+col] = workflow
	}

	membershipCols := []string{"revoked_at", "academic_year", "verified_admission_record"}
	requiredColumns["crm.external_admission_memberships"] = append(
		requiredColumns["crm.external_admission_memberships"], membershipCols...,
	)
	for _, col := range membershipCols {
		requiredObjectMigrations["column crm.external_admission_memberships."+col] = workflow
	}

	const secondDash = "137_v4_second_dashboard_gov_and_digital_id.sql"
	relations137 := []string{
		"engagement.government_connect_links",
		"engagement.student_id_tokens",
	}
	requiredRelations = append(requiredRelations, relations137...)
	for _, rel := range relations137 {
		requiredObjectMigrations["relation "+rel] = secondDash
	}
}
