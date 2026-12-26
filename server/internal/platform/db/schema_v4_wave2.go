package db

// Registration for migration 145 (Wave 2 partner onboarding): versioned partner
// applications, correction resubmission history and invitation redemptions.
func init() {
	const wave2 = "145_v4_wave2_partner_onboarding.sql"
	requiredRelations = append(requiredRelations,
		"system.partner_applications",
		"system.partner_application_revisions",
		"system.partner_invite_redemptions",
	)
	requiredColumns["system.partner_applications"] = append(requiredColumns["system.partner_applications"],
		"request_id", "kind", "applicant_email", "contact_name", "status", "revision", "payload",
		"declaration_version", "declaration_text", "declaration_accepted", "declaration_accepted_at",
		"correction_note", "correction_token", "correction_requested_at", "correction_expires_at",
	)
	requiredColumns["system.partner_application_revisions"] = append(requiredColumns["system.partner_application_revisions"],
		"application_id", "revision", "payload", "declaration_version", "declaration_text",
		"declaration_accepted", "submitted_at",
	)
	requiredColumns["system.partner_invite_redemptions"] = append(requiredColumns["system.partner_invite_redemptions"],
		"invite_id", "request_id", "role", "organisation", "applicant_email", "user_id", "redeemed_at",
	)

	requiredObjectMigrations["relation system.partner_applications"] = wave2
	requiredObjectMigrations["relation system.partner_application_revisions"] = wave2
	requiredObjectMigrations["relation system.partner_invite_redemptions"] = wave2
	for _, col := range requiredColumns["system.partner_applications"] {
		requiredObjectMigrations["column system.partner_applications."+col] = wave2
	}
	for _, col := range requiredColumns["system.partner_application_revisions"] {
		requiredObjectMigrations["column system.partner_application_revisions."+col] = wave2
	}
	for _, col := range requiredColumns["system.partner_invite_redemptions"] {
		requiredObjectMigrations["column system.partner_invite_redemptions."+col] = wave2
	}
}
