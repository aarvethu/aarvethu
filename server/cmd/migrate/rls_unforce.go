package main

// rls_unforce.go — Neon-safe seeding helper.
//
// Why: local dev seeds via a true superuser (DB_MAINT_DSN = aarvethu), which
// bypasses FORCE ROW LEVEL SECURITY regardless. On Neon there is no superuser;
// the Neon owner role owns the tables (they were created during migration with
// the same role via DB_DSN) but has NO BYPASSRLS attribute. Because migration
// 013 FORCEs RLS on all 34 data tables, even the table-owner role is bound, so
// seed inserts fail RLS policies.
//
// Fix: for the duration of a seed file, remove the FORCE flag from the data
// tables (making them merely ENABLED). A non-FORCED table is bypassed by its
// owner, which is exactly the Neon owner role that runs the seed. We re-apply
// FORCE immediately afterwards. ALTER TABLE ... ROW LEVEL SECURITY is DDL and
// persists globally (not connection-scoped), so this is safe to run across the
// pool and is idempotent.
//
// This mirrors the owner-model described in docs/DEPLOYMENT.md and does not
// touch the append-only audit log or any RLS policy — it only toggles the
// FORCE flag around deliberate seed runs.
//
// AGENTS.md §3.4 / docs/db-schema.md §11.

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// forceRLSTables is the authoritative list of tables that have FORCE ROW
// LEVEL SECURITY applied across migrations. This includes the 34 tables from
// 013_rls_force.sql plus tables FORCEd in later migrations that 013 predates:
// catalog.college_profile_views (021), system.important_dates (029), and
// catalog.college_photos (038).
// Kept in sync with those files. platform.users and platform.sessions are
// deliberately excluded (013 rationale).
var forceRLSTables = []string{
	// Consultant CRM (14)
	"crm.guide_profiles",
	"crm.wallets",
	"crm.wallet_txns",
	"crm.leads",
	"crm.lead_acquisitions",
	"crm.contact_unlocks",
	"crm.guidance_requests",
	"crm.crm_students",
	"crm.crm_notes",
	"crm.crm_stage_log",
	"crm.access_grants",
	"crm.lead_events",
	"crm.credit_holds",
	"crm.guide_reviews",
	// Catalog
	"catalog.colleges",
	"catalog.college_legal",
	"catalog.college_representative",
	"catalog.college_bank_details",
	"catalog.college_infra",
	"catalog.college_admission",
	"catalog.college_placement",
	"catalog.college_hostel",
	"catalog.college_food",
	"catalog.college_food_menu",
	"catalog.courses",
	"catalog.course_fees",
	"catalog.reviews",
	"catalog.college_profile_views",  // FORCEd in 021
	"catalog.college_photos",         // FORCEd in 038
	"catalog.college_score_events",   // FORCEd in 052
	"catalog.college_earnings",       // FORCEd in 053
	"catalog.college_payouts",        // FORCEd in 053
	"catalog.contact_reveals",        // FORCEd in 055
	"catalog.college_card_clicks",    // FORCEd in 057
	"catalog.college_invoices",       // FORCEd in 059
	"catalog.college_growth_unlocks", // FORCEd in 061
	// Student (6)
	"student.student_profiles",
	"student.student_personal",
	"student.student_academic",
	"student.student_preferences",
	"student.saved_colleges",
	"student.compare_list",
	// Admissions (6)
	"admissions.applications",
	"admissions.application_timeline",
	"admissions.payments",
	"admissions.refund_requests",
	"admissions.application_drafts",
	// Engagement (6)
	"engagement.chats",
	"engagement.chat_messages",
	"engagement.notifications",
	"engagement.support_tickets",
	"engagement.questions",
	"engagement.question_responses",
	// System (3)
	"system.audit_log",
	"system.terms_documents",
	"system.app_config",
	"system.important_dates",  // FORCEd in 029
	"system.landing_partners", // FORCEd in 049
	// Admin config definition tables (user-directed 2026-09-28), FORCEd in 064.
	"system.growth_levels",
	"system.growth_metrics",
	"system.profile_sections",
	"system.profile_fields",
	// Auth OTP store + login-attempt feed (user-directed 2026-10-11), FORCEd in 075.
	"platform.email_otps",
	"platform.login_attempts",
}

// unforceRLS removes the FORCE flag from all data tables so the table owner
// (Neon owner role) can insert seed data bypassing RLS.
func unforceRLS(ctx context.Context, pool *pgxpool.Pool) error {
	var b strings.Builder
	for _, t := range forceRLSTables {
		b.WriteString("ALTER TABLE " + t + " NO FORCE ROW LEVEL SECURITY;")
	}
	if _, err := pool.Exec(ctx, b.String()); err != nil {
		return fmt.Errorf("unforce RLS: %w", err)
	}
	return nil
}

// reforceRLS re-applies the FORCE flag to all data tables after seeding.
func reforceRLS(ctx context.Context, pool *pgxpool.Pool) error {
	var b strings.Builder
	for _, t := range forceRLSTables {
		b.WriteString("ALTER TABLE " + t + " FORCE ROW LEVEL SECURITY;")
	}
	if _, err := pool.Exec(ctx, b.String()); err != nil {
		return fmt.Errorf("re-force RLS: %w", err)
	}
	return nil
}
