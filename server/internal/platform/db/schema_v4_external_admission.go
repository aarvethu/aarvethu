package db

// Registrations for the approved external-admission workflow (migrations
// 128/129, decisions A-2). Kept beside schema.go so the boot guard checks the
// new tables, columns, functions and enum labels too.
func init() {
	requiredRelations = append(requiredRelations,
		"crm.external_admission_memberships",
		"crm.external_admission_reservations",
	)
	requiredFunctions = append(requiredFunctions,
		"crm.fn_submit_external_admission",
		"crm.fn_review_external_admission",
		"crm.fn_block_suspended_guide_submission",
		"crm.fn_activate_direct_membership",
	)
	requiredEnumValues["crm_wallet_kind"] = append(requiredEnumValues["crm_wallet_kind"],
		"admission_reserve", "admission_capture", "admission_release",
	)
	requiredColumns["crm.guide_external_admissions"] = append(
		requiredColumns["crm.guide_external_admissions"],
		"idempotency_key", "student_user_id", "credit_state", "credit_amount",
		"credit_reserved_at", "credit_settled_at",
	)
	const workflow = "129_v4_external_admission_workflow.sql"
	const kinds = "128_v4_external_admission_credit_kinds.sql"
	requiredObjectMigrations["relation crm.external_admission_memberships"] = workflow
	requiredObjectMigrations["relation crm.external_admission_reservations"] = workflow
	const guards = "131_v4_external_admission_cr9_cr11.sql"
	requiredObjectMigrations["function crm.fn_submit_external_admission"] = workflow
	requiredObjectMigrations["function crm.fn_review_external_admission"] = workflow
	requiredObjectMigrations["function crm.fn_block_suspended_guide_submission"] = guards
	for _, col := range []string{
		"idempotency_key", "student_user_id", "credit_state", "credit_amount",
		"credit_reserved_at", "credit_settled_at",
	} {
		requiredObjectMigrations["column crm.guide_external_admissions."+col] = workflow
	}
	requiredObjectMigrations["enum crm_wallet_kind.admission_reserve"] = kinds
	requiredObjectMigrations["enum crm_wallet_kind.admission_capture"] = kinds
	requiredObjectMigrations["enum crm_wallet_kind.admission_release"] = kinds

	const launchAudit = "134_v4_launch_audit_membership_notifications.sql"
	requiredColumns["crm.external_admission_memberships"] = append(
		requiredColumns["crm.external_admission_memberships"],
		"college_id", "college_name", "source",
	)
	requiredColumns["engagement.notifications"] = append(
		requiredColumns["engagement.notifications"],
		"event_code",
	)
	requiredObjectMigrations["function crm.fn_activate_direct_membership"] = launchAudit
	for _, col := range []string{"college_id", "college_name", "source"} {
		requiredObjectMigrations["column crm.external_admission_memberships."+col] = launchAudit
	}
	requiredObjectMigrations["column engagement.notifications.event_code"] = launchAudit
}
