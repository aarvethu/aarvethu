package main

import (
	"reflect"
	"testing"

	"github.com/aarvethu/server/internal/platform/db"
)

// TestNeedsSuperuserRouting pins the owner/maintenance-pool routing that the
// runFiles refactor extracted. 062/063/064/066/067/068/069/070 must route through
// DB_MAINT_DSN (062 alters owner-owned catalog tables; 063/064 touch owner-owned
// SECURITY DEFINER objects and FORCE-RLS seed tables; 066 alters an owner-owned
// FORCE-RLS table; 067/069/070 toggle FORCE on owner-owned FORCE-RLS tables and
// write them; 068 creates owner-owned SECURITY DEFINER functions); plain
// additive migrations must keep running as the app role so it owns the tables.
func TestNeedsSuperuserRouting(t *testing.T) {
	owner := []string{
		"030_search_facets.sql",
		"042_security_definer_crm_rls.sql",
		"050_guidance_lead_enums.sql",
		"062_college_admission_fee.sql",
		"063_profile_completion_gate.sql",
		"064_admin_config_tables.sql",
		"066_growth_level_benefits.sql",
		"067_public_college_profile_backfill.sql",
		"068_incident_log.sql",
		"069_recompute_profile_completion.sql",
		"070_repair_sasc_placement.sql",
		"071_audit_log_retention.sql",
		"073_landing_guidance_request.sql",
		"074_college_categories.sql",
		"075_auth_otp_and_attempts.sql",
		"076_clerk_student_identity.sql",
		"077_staff_email_otp.sql",
		"078_google_student_identity.sql",
		"080_partner_requests.sql",
		"081_legal_document_types.sql",
		"082_legal_document_publication.sql",
		"083_site_page_contact_type.sql",
		"084_site_page_contact_publish.sql",
		"085_remove_contact_legal_document.sql",
		"089_course_definition_case_insensitive_unique.sql",
		"090_career_partners_stats.sql",
		// 091 adds FKs to the owner-owned platform.users table; the non-owner app
		// role is refused REFERENCES, so it routes through the owner pool.
		"091_student_kyc_documents.sql",
		// 092 ALTERs the document_type CHECK constraint on the table 091 created
		// as the owner role; only the owner may ALTER it (same reason as 091).
		"092_student_kyc_documents_simplified.sql",
		// 093 broadens that same CHECK; only the table owner may ALTER it
		// (same reason as 091/092).
		"093_student_kyc_documents_expanded.sql",
		// 096-102 replace/alter owner-owned functions, enums, FORCE-RLS tables
		// and crm objects created under the owner pool, so every one of them must
		// route through DB_MAINT_DSN rather than the runtime app role.
		"096_v4_audit_log_retention.sql",
		"097_v4_college_listing_types.sql",
		"098_v4_guide_kyc_and_review.sql",
		"099_v4_guide_concessions.sql",
		"100_v4_guide_kyc_gps.sql",
		"101_v4_guide_agreement_doc_type.sql",
		"102_v4_guide_agreement_publication.sql",
		// 115 creates the FORCE-RLS crm.credit_lots table with a FK to the
		// owner-owned platform.users, ALTERs owner-owned crm tables and
		// (re)defines SECURITY DEFINER functions reassigned to neondb_owner.
		"115_v4_guide_billing_model.sql",
		// 116 alters the owner-owned crm_wallet_kind enum; 117 creates
		// FORCE-RLS catalog tables with FKs to owner-owned platform.users and
		// redefines SECURITY DEFINER functions reassigned to neondb_owner.
		"116_sponsor_campaign_enums.sql",
		"117_sponsor_campaigns.sql",
		// 118 alters owner-owned system.app_config and
		// catalog.sponsor_campaigns and (re)defines SECURITY DEFINER money
		// readers reassigned to neondb_owner.
		"118_v4_college_partner_commercial_model.sql",
		// 119 creates the FORCE-RLS catalog.college_contract_terms table with
		// a FK to owner-owned catalog.colleges and (re)defines SECURITY
		// DEFINER money readers reassigned to neondb_owner.
		"119_v4_partner_contract_terms.sql",
		// 121 grants INSERT on the owner-created catalog.college_earnings
		// table; only its owner may grant on it.
		"121_v4_college_earnings_insert_grant.sql",
		// 122 creates SECURITY DEFINER readers reassigned to neondb_owner
		// and grants them to the app role; only the owner may do both.
		"122_v4_college_fee_readers.sql",
		// 123 grants SELECT, INSERT on the owner-created
		// catalog.college_score_events table.
		"123_v4_college_score_events_grants.sql",
		// 124 rewrites the RLS policies and the FORCE flag on the
		// owner-created crm.guide_external_admissions table (107).
		"124_v4_external_admission_rls_hardening.sql",
		// 125 replaces that table's guide INSERT policy.
		"125_v4_external_admission_insert_guard.sql",
		// 126 adds the review-trail columns and the guard trigger function.
		"126_v4_external_admission_review_trail.sql",
		// 127 adds review_reason and replaces the guard trigger function.
		"127_v4_external_admission_review_reason.sql",
		// 135-140 create/rewrite owner-owned tables, policies and SECURITY
		// DEFINER functions in the Dec 31 follow-up; --apply-pending routes
		// them through the owner pool like 129/132.
		"135_v4_dec31_external_admission_workflow.sql",
		"136_v4_second_dashboard_policies.sql",
		"137_v4_second_dashboard_gov_and_digital_id.sql",
		"138_v4_kyc_review_update_policies.sql",
		"139_v4_typed_notification_fanout.sql",
		"140_v4_module_releases.sql",
		// 142 creates FORCE-RLS tables in the owner-owned engagement schema.
		"142_v4_grievance_triage_and_nila_handoff.sql",
		// 141 replaces the owner-owned SECURITY DEFINER function
		// crm.fn_guide_reveal_contact; only its owner may replace it.
		"141_v4_revoke_blocks_guidance_reveal.sql",
		// 143 replaces the same owner-owned function to enforce consent expiry.
		"143_v4_enforce_consent_expiry.sql",
		// 144 alters owner-owned FORCE-RLS tables and creates FORCE-RLS ones.
		"144_v4_wave1_ops_actions.sql",
		// 145 creates owner-owned FORCE-RLS tables and definer functions.
		"145_v4_wave2_partner_onboarding.sql",
		// 146 creates owner-owned FORCE-RLS tables and definer functions.
		"146_v4_wave3_partner_kyc_and_ops.sql",
		// 147 creates owner-owned FORCE-RLS tables and definer functions.
		"147_v4_wave4_college_grievances_and_nila_kb_versions.sql",
		// 148 creates owner-owned FORCE-RLS tables and definer functions.
		"148_v4_wave5_sla_engine.sql",
		"149_v4_wave6_career_hub.sql",
		"150_v4_wave7_learning_hub_and_benefits.sql",
	}
	for _, file := range owner {
		if !needsSuperuser(file) {
			t.Errorf("needsSuperuser(%q) = false, want true", file)
		}
	}
	app := []string{
		"004_platform.sql",
		"049_landing_partners.sql",
	}
	for _, file := range app {
		if needsSuperuser(file) {
			t.Errorf("needsSuperuser(%q) = true, want false", file)
		}
	}
}

// TestApplyPendingMergesDataRepairs pins the union --apply-pending uses: the
// data-only repair 067 must be scheduled alongside schema migration 068, in
// numeric order, through the same runFiles/needsSuperuser routing (067 is
// already in needsSuperuser's owner set above). Without this the guard could
// apply 068 and leave a dark catalog (2026-09-30b).
func TestApplyPendingMergesDataRepairs(t *testing.T) {
	schema := []string{"068_incident_log.sql"}
	repairs := []string{"067_public_college_profile_backfill.sql"}
	got := db.MergePendingMigrations(schema, repairs)
	want := []string{
		"067_public_college_profile_backfill.sql",
		"068_incident_log.sql",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("MergePendingMigrations(%v, %v) = %v, want %v", schema, repairs, got, want)
	}
	for _, file := range got {
		if !needsSuperuser(file) {
			t.Errorf("pending file %q does not route through the owner pool", file)
		}
	}
}
