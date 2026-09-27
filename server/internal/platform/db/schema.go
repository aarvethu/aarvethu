// schema.go implements the startup schema preflight documented in
// server-architecture.md §5.14 and DEPLOYMENT.md §5.
//
// The API binary and its database schema must ship as one release: migrations do
// not run from server startup, so deploying the binary ahead of its migrations
// leaves live SQL querying objects that do not exist yet. That is exactly how
// the sponsored-placement deploy returned
// `relation "catalog.college_card_clicks" does not exist` (SQLSTATE 42P01) at
// request time. VerifySchema turns that silent, request-scoped 500 into a loud
// process-start failure so a drifted deploy can never serve traffic.
package db

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// requiredRelations is every schema-qualified relation that server SQL reads or
// writes. A missing entry means the binary is ahead of the database. Keep it in
// sync when a migration adds a relation the server queries.
var requiredRelations = []string{
	"admissions.application_drafts",
	"admissions.application_timeline",
	"admissions.applications",
	"admissions.payments",
	"admissions.refund_requests",
	"catalog.college_admission",
	"catalog.college_bank_details",
	"catalog.college_card_clicks",
	"catalog.college_earnings",
	"catalog.college_food",
	"catalog.college_food_menu",
	"catalog.college_growth_unlocks",
	"catalog.college_hostel",
	"catalog.college_infra",
	"catalog.college_invoices",
	"catalog.college_legal",
	"catalog.college_payouts",
	"catalog.college_photos",
	"catalog.college_placement",
	"catalog.college_profile_views",
	"catalog.college_representative",
	"catalog.college_score_events",
	"catalog.colleges",
	"catalog.course_fees",
	"catalog.courses",
	"catalog.reviews",
	"crm.access_grants",
	"crm.credit_holds",
	"crm.crm_notes",
	"crm.crm_stage_log",
	"crm.crm_students",
	"crm.guidance_requests",
	"crm.guide_profiles",
	"crm.guide_reviews",
	"crm.lead_acquisitions",
	"crm.lead_events",
	"crm.leads",
	"crm.wallet_txns",
	"crm.wallets",
	"engagement.chat_messages",
	"engagement.chats",
	"engagement.notifications",
	"engagement.questions",
	"engagement.support_tickets",
	"platform.sessions",
	"platform.users",
	"student.compare_list",
	"student.saved_colleges",
	"student.student_academic",
	"student.student_personal",
	"student.student_preferences",
	"student.student_profiles",
	"system.app_config",
	"system.audit_log",
	"system.important_dates",
	"system.landing_partners",
	"system.terms_documents",
}

// requiredEnumValues maps each migration-extended enum to the labels the server
// depends on. PostgreSQL cannot add labels and use them in one transaction, so
// these were split across migrations (050, 056); a binary that references a
// label the database lacks fails only at request time. Checking them here
// catches that drift at startup.
var requiredEnumValues = map[string][]string{
	"crm_wallet_kind": {
		"topup", "lead_purchase", "guidance_escrow", "guidance_payout",
		"refund", "adjustment", "signup_bonus", "contact_unlock",
		"sponsor_topup", "sponsor_click", "growth_bonus",
	},
	"crm_guidance_status": {
		"requested", "accepted", "rejected", "cancelled", "completed", "acquired",
	},
}

// requiredFunctions is every schema-qualified database function the server
// invokes. Signatures are intentionally omitted: names are unique within their
// schema, so a present name is sufficient to prove the migration applied.
var requiredFunctions = []string{
	"catalog.fn_college_app_contact",
	"catalog.fn_college_applicant_profile",
	"catalog.fn_college_reveal_contact",
	"catalog.fn_record_college_card_click",
	"catalog.fn_record_growth_unlock",
	"catalog.fn_record_score_event",
	"crm.fn_acquire_lead",
	"crm.fn_capture_hold",
	"crm.fn_grant_signup_credits",
	"crm.fn_guide_application_draft",
	"crm.fn_guide_reveal_contact",
	"crm.fn_guide_student_profile",
	"crm.fn_guide_submit_application",
	"crm.fn_guide_update_student_profile",
	"crm.fn_guide_upsert_application_draft",
	"crm.fn_hold_credits",
	"crm.fn_payment_lock_application",
	"crm.fn_recalc_guide_rating",
	"crm.fn_refund_hold",
	"platform.fn_create_college",
	"platform.fn_create_student_profile",
	"platform.fn_decrement_seat",
	"platform.fn_public_college_cutoffs",
	"platform.fn_public_college_metric",
	"platform.fn_public_college_metrics",
	"platform.fn_public_platform_stats",
	"platform.fn_public_search_facets",
	"platform.fn_record_college_view",
	"system.fn_get_app_config",
}

// VerifySchema returns a single aggregated error listing every required relation
// or function that is absent. It is read-only and runs on the runtime app pool,
// so it proves the same catalog the request path sees. The caller should treat a
// non-nil error as fatal.
func VerifySchema(ctx context.Context, pool *pgxpool.Pool) error {
	var missing []string

	relationRows, err := pool.Query(ctx, `
		SELECT q FROM unnest($1::text[]) AS q
		WHERE to_regclass(q) IS NULL`, requiredRelations)
	if err != nil {
		return fmt.Errorf("check relations: %w", err)
	}
	for relationRows.Next() {
		var name string
		if err := relationRows.Scan(&name); err != nil {
			relationRows.Close()
			return fmt.Errorf("scan relation: %w", err)
		}
		missing = append(missing, "relation "+name)
	}
	relationRows.Close()
	if err := relationRows.Err(); err != nil {
		return fmt.Errorf("check relations: %w", err)
	}

	functionRows, err := pool.Query(ctx, `
		SELECT q FROM unnest($1::text[]) AS q
		WHERE NOT EXISTS (
			SELECT 1 FROM pg_proc p
			JOIN pg_namespace n ON n.oid = p.pronamespace
			WHERE n.nspname = split_part(q, '.', 1)
			  AND p.proname = split_part(q, '.', 2)
		)`, requiredFunctions)
	if err != nil {
		return fmt.Errorf("check functions: %w", err)
	}
	for functionRows.Next() {
		var name string
		if err := functionRows.Scan(&name); err != nil {
			functionRows.Close()
			return fmt.Errorf("scan function: %w", err)
		}
		missing = append(missing, "function "+name)
	}
	functionRows.Close()
	if err := functionRows.Err(); err != nil {
		return fmt.Errorf("check functions: %w", err)
	}

	enumNames := make([]string, 0, len(requiredEnumValues))
	for name := range requiredEnumValues {
		enumNames = append(enumNames, name)
	}
	sort.Strings(enumNames)
	for _, name := range enumNames {
		labels := requiredEnumValues[name]
		labelRows, err := pool.Query(ctx, `
			SELECT l FROM unnest($1::text[]) AS l
			WHERE NOT EXISTS (
				SELECT 1 FROM pg_enum e
				JOIN pg_type t ON t.oid = e.enumtypid
				WHERE t.typname = $2 AND e.enumlabel = l
			)`, labels, name)
		if err != nil {
			return fmt.Errorf("check enum %s: %w", name, err)
		}
		for labelRows.Next() {
			var label string
			if err := labelRows.Scan(&label); err != nil {
				labelRows.Close()
				return fmt.Errorf("scan enum %s: %w", name, err)
			}
			missing = append(missing, "enum "+name+"."+label)
		}
		labelRows.Close()
		if err := labelRows.Err(); err != nil {
			return fmt.Errorf("check enum %s: %w", name, err)
		}
	}

	if len(missing) == 0 {
		return nil
	}
	sort.Strings(missing)
	return fmt.Errorf(
		"database schema is behind the server binary; %d required object(s) missing: %s — apply pending migrations before deploying this binary (docs/DEPLOYMENT.md §5)",
		len(missing), strings.Join(missing, ", "))
}
