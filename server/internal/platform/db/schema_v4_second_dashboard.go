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

	// 139 is function-only: it rewrites the 135 external-admission functions to
	// fan out typed notifications and adds crm.fn_notify_external_claim. Only
	// the new function is visible to the object guard; its presence proves 139
	// ran, and 139 rewrites all eight functions in the same file.
	const fanout = "139_v4_typed_notification_fanout.sql"
	requiredFunctions = append(requiredFunctions, "crm.fn_notify_external_claim")
	requiredObjectMigrations["function crm.fn_notify_external_claim"] = fanout

	// 138 only (re)creates two RLS policies, so no relation/function/column is
	// missing while its policies are absent. --apply-pending schedules it from
	// this data-repair predicate (same pattern as 077).
	dataRepairs = append(dataRepairs, DataRepair{
		File: "138_v4_kyc_review_update_policies.sql",
		Name: "KYC review UPDATE policies for admin/support on student + guide documents",
		Applied: `SELECT EXISTS (
			SELECT 1 FROM pg_policies
			WHERE schemaname = 'student' AND tablename = 'student_kyc_documents'
			  AND policyname = 'kyc_admin_update')
		  AND EXISTS (
			SELECT 1 FROM pg_policies
			WHERE schemaname = 'crm' AND tablename = 'guide_kyc_documents'
			  AND policyname = 'guide_kyc_admin_update')`,
	})

	// 141 replaces the existing crm.fn_guide_reveal_contact body (defined in
	// 095), so the function-existence check cannot see it. The predicate reads
	// the installed body for the revoke-blocking clause 141 introduced.
	dataRepairs = append(dataRepairs, DataRepair{
		File: "141_v4_revoke_blocks_guidance_reveal.sql",
		Name: "guidance-request contact reveal respects a revoked consent grant",
		Applied: `SELECT COALESCE(
			pg_get_functiondef(to_regprocedure('crm.fn_guide_reveal_contact(uuid,text)'))
				LIKE '%NOT g.granted OR g.revoked_at IS NOT NULL%',
			false)`,
	})

	// 143 replaces the same function body to enforce access_grants.expires_at
	// on both consent branches; the installed body proves it ran.
	dataRepairs = append(dataRepairs, DataRepair{
		File: "143_v4_enforce_consent_expiry.sql",
		Name: "contact reveal enforces consent grant expiry",
		Applied: `SELECT COALESCE(
			pg_get_functiondef(to_regprocedure('crm.fn_guide_reveal_contact(uuid,text)'))
				LIKE '%g.expires_at > now()%'
			AND pg_get_functiondef(to_regprocedure('crm.fn_guide_reveal_contact(uuid,text)'))
				LIKE '%g.expires_at <= now()%',
			false)`,
	})
}
