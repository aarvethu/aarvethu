package db

// Registration for migration 144 (Wave 1 operational actions): partner-request
// corrections, partner invitations, lead matches, grievance escalation review
// and student explore consent.
func init() {
	const wave1 = "144_v4_wave1_ops_actions.sql"
	requiredRelations = append(requiredRelations,
		"system.partner_invites",
		"crm.lead_matches",
	)
	requiredColumns["system.partner_requests"] = append(requiredColumns["system.partner_requests"],
		"correction_note", "correction_token", "correction_requested_at", "correction_expires_at",
	)
	requiredColumns["engagement.grievance_escalations"] = append(requiredColumns["engagement.grievance_escalations"],
		"owner", "due_at", "decision", "review_note", "reviewed_by", "reviewed_at",
	)
	requiredColumns["crm.guidance_requests"] = append(requiredColumns["crm.guidance_requests"],
		"consent_recipient", "consent_recorded_at",
	)
	requiredColumns["crm.guide_profiles"] = append(requiredColumns["crm.guide_profiles"], "lead_capacity")
	requiredColumns["catalog.colleges"] = append(requiredColumns["catalog.colleges"], "lead_capacity")

	requiredObjectMigrations["relation system.partner_invites"] = wave1
	requiredObjectMigrations["relation crm.lead_matches"] = wave1
	for _, col := range []string{"correction_note", "correction_token", "correction_requested_at", "correction_expires_at"} {
		requiredObjectMigrations["column system.partner_requests."+col] = wave1
	}
	for _, col := range []string{"owner", "due_at", "decision", "review_note", "reviewed_by", "reviewed_at"} {
		requiredObjectMigrations["column engagement.grievance_escalations."+col] = wave1
	}
	for _, col := range []string{"consent_recipient", "consent_recorded_at"} {
		requiredObjectMigrations["column crm.guidance_requests."+col] = wave1
	}
	requiredObjectMigrations["column crm.guide_profiles.lead_capacity"] = wave1
	requiredObjectMigrations["column catalog.colleges.lead_capacity"] = wave1
}
