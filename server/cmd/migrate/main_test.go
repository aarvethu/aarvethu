package main

import "testing"

// TestNeedsSuperuserRouting pins the owner/maintenance-pool routing that the
// runFiles refactor extracted. 062/063/064/066 must route through DB_MAINT_DSN
// (062 alters owner-owned catalog tables; 063/064 touch owner-owned SECURITY
// DEFINER objects and FORCE-RLS seed tables; 066 alters an owner-owned
// FORCE-RLS table); plain additive migrations must keep
// running as the app role so it owns the tables.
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
