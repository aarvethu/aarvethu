package db

// Registration for migration 146 (Wave 3 partner KYC, publication moderation,
// college compliance + leads, guide evidence quarantine and lead ops).
func init() {
	const wave3 = "146_v4_wave3_partner_kyc_and_ops.sql"
	requiredRelations = append(requiredRelations,
		"system.partner_kyc_cases",
		"system.partner_kyc_evidence",
		"system.partner_publications",
		"catalog.college_compliance_submissions",
		"catalog.college_lead_requests",
		"catalog.college_lead_acquisitions",
		"crm.guide_lead_replies",
		"crm.guide_lead_conversions",
		"crm.lead_sla_events",
	)
	requiredColumns["crm.leads"] = append(requiredColumns["crm.leads"], "stage")
	requiredColumns["crm.guide_kyc_documents"] = append(requiredColumns["crm.guide_kyc_documents"],
		"quarantine", "quarantine_reason", "superseded_at",
	)
	requiredColumns["catalog.college_compliance_status"] = append(requiredColumns["catalog.college_compliance_status"],
		"evidence_object_key", "evidence_file_name", "evidence_content_type", "evidence_file_size",
		"agreement_accepted", "agreement_version", "submitted_at",
	)

	for _, rel := range []string{
		"relation system.partner_kyc_cases",
		"relation system.partner_kyc_evidence",
		"relation system.partner_publications",
		"relation catalog.college_compliance_submissions",
		"relation catalog.college_lead_requests",
		"relation catalog.college_lead_acquisitions",
		"relation crm.guide_lead_replies",
		"relation crm.guide_lead_conversions",
		"relation crm.lead_sla_events",
	} {
		requiredObjectMigrations[rel] = wave3
	}
	requiredObjectMigrations["column crm.leads.stage"] = wave3
	for _, col := range []string{"quarantine", "quarantine_reason", "superseded_at"} {
		requiredObjectMigrations["column crm.guide_kyc_documents."+col] = wave3
	}
	for _, col := range []string{
		"evidence_object_key", "evidence_file_name", "evidence_content_type", "evidence_file_size",
		"agreement_accepted", "agreement_version", "submitted_at",
	} {
		requiredObjectMigrations["column catalog.college_compliance_status."+col] = wave3
	}
}
