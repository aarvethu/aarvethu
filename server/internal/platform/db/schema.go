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
	"strconv"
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
	"admissions.certificate_returns",
	"admissions.payments",
	"admissions.refund_requests",
	"catalog.college_admission",
	"catalog.college_compliance_items",
	"catalog.college_compliance_status",
	"catalog.college_waiting_list",
	"catalog.college_bank_details",
	"catalog.college_card_clicks",
	"catalog.college_category_links",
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
	"catalog.course_definitions",
	"catalog.course_fees",
	"catalog.courses",
	"catalog.reviews",
	"catalog.sponsor_campaign_clicks",
	"catalog.sponsor_campaigns",
	"crm.access_grants",
	"crm.credit_holds",
	"crm.credit_lots",
	"crm.crm_notes",
	"crm.crm_stage_log",
	"crm.crm_students",
	"crm.guidance_requests",
	"crm.guide_agreements",
	"crm.guide_external_admissions",
	"crm.guide_kyc_documents",
	"crm.guide_offer_decisions",
	"crm.guide_college_mappings",
	"crm.guide_fee_offers",
	"crm.guide_payable_invoices",
	"crm.guide_profiles",
	"crm.guide_referrals",
	"crm.guide_review_verdicts",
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
	"platform.email_otps",
	"platform.login_attempts",
	"platform.sessions",
	"platform.users",
	"student.compare_list",
	"student.saved_colleges",
	"student.student_academic",
	"student.student_kyc_documents",
	"student.student_personal",
	"student.student_preferences",
	"student.student_profiles",
	"system.app_config",
	"system.audit_log",
	"system.college_categories",
	"system.growth_levels",
	"system.growth_metrics",
	"system.important_dates",
	"system.incident_log",
	"system.landing_assets",
	"system.landing_partners",
	"system.module_releases",
	"system.partner_requests",
	"system.profile_fields",
	"system.profile_sections",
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
		"sponsor_topup", "sponsor_click", "sponsor_reserve", "sponsor_release",
		"growth_bonus",
	},
	"crm_guidance_status": {
		"requested", "accepted", "rejected", "cancelled", "completed", "acquired",
	},
	// 098 adds the guide verification lifecycle the guide portal and the
	// admin verification console read as text.
	"crm_guide_verification_status": {
		"pending_kyc", "in_review", "approved", "rejected", "suspended",
	},
	// 099 adds the guide fee-concession offer lifecycle and its verdicts. It
	// creates the enums inside the crm schema (crm.guide_offer_status), so their
	// pg_type.typname is unprefixed — unlike 098/041, which create public-schema
	// types whose names carry the crm_ prefix. The guard matches typname only.
	"guide_offer_status":   {"pending", "approved", "rejected", "withdrawn"},
	"guide_offer_decision": {"approve", "reject"},
	"incident_severity":    {"debug", "info", "warn", "error", "critical"},
	"incident_source":      {"server", "client"},
	"incident_status":      {"unresolved", "resolved", "ignored"},
	// 081 adds the statutory document types and 083 adds the database-editable
	// Contact & Grievances page. The public legal read allowlist in
	// internal/domain/system/legal.go rejects anything absent here, so a missing
	// label would turn /privacy, /fees, /support-sla or /contact into a 400 —
	// logged at boot rather than discovered on the page.
	"legal_doc_type": {"privacy", "fee_schedule", "service_levels", "contact", "guide_partner_agreement"},
	// 097 adds the two V4 public listing types. The Go catalog selects
	// listing_type::text, so a database without the type (or a label rename)
	// would fail every public college read at request time.
	"college_listing_type": {"verified_partner", "information_listing"},
}

// requiredColumns maps each relation to the columns the server reads or writes
// that were added by an ALTER TABLE migration. Base-table columns are implied by
// requiredRelations (a table cannot exist without its CREATE TABLE columns), so
// only migration-added columns need tracking here.
//
// This registry exists because a column-only migration is invisible to the
// relations/functions/enums checks: 062_college_admission_fee.sql adds
// `admission_fee` and was never applied to production, yet the guard passed and
// --apply-pending found nothing pending, so GET /college/portal returned
// `column "admission_fee" does not exist` (SQLSTATE 42703) at request time.
// Keep it in sync when a migration adds a column the server queries.
var requiredColumns = map[string][]string{
	"admissions.payments": {
		"college_fee",  // 054
		"platform_fee", // 054
	},
	"crm.guide_profiles": {
		"verification_status",     // 098
		"verification_status_at",  // 098
		"verification_reason",     // 098
		"agreement_version",       // 098
		"agreement_accepted_at",   // 098
		"office_latitude",         // 100
		"office_longitude",        // 100
		"office_accuracy_m",       // 100
		"office_captured_at",      // 100
		"office_photo_object_key", // 100
		"office_photo_file_name",  // 100
		"home_based",              // 100
		"manual_review_requested", // 100
	},
	"crm.guide_agreements": {
		"legal_version_id", // 101
	},
	// 126 adds the review trail the support/admin review writes; 127 adds the
	// optional review reason.
	"crm.guide_external_admissions": {
		"reviewed_by",   // 126
		"reviewed_at",   // 126
		"review_reason", // 127
	},
	"catalog.college_admission": {
		"admission_fee", // 062
		"custom_fields", // 064
	},
	"catalog.college_bank_details":   {"custom_fields"}, // 064
	"catalog.college_food":           {"custom_fields"}, // 064
	"catalog.college_hostel":         {"custom_fields"}, // 064
	"catalog.college_infra":          {"custom_fields"}, // 064
	"catalog.college_legal":          {"custom_fields"}, // 064
	"catalog.college_placement":      {"custom_fields"}, // 064
	"catalog.college_representative": {"custom_fields"}, // 064
	"catalog.colleges": {
		"description", "students_count", // 031
		"linkedin_url", "twitter_url", "instagram_url", "youtube_url", "facebook_url", // 031
		"image_url",             // 032
		"seo_slug",              // 034
		"logo_url",              // 038
		"seats_updated_at",      // 052
		"completion_percent",    // 063
		"custom_fields",         // 064
		"listing_type",          // 097
		"listing_published",     // 097
		"is_published",          // 097
		"published_at",          // 097
		"source_provenance",     // 103
		"last_checked_at",       // 103
		"external_source",       // 112
		"external_code",         // 112
		"street_view_embed_url", // 114
		"street_view_pano_id",   // 114
		"street_view_heading",   // 114
		"street_view_pitch",     // 114
		"campus_latitude",       // 114
		"campus_longitude",      // 114
	},
	// The strict course identity (086). Required the moment the server joins
	// catalog.course_definitions into every course read, so a binary deployed
	// ahead of 086 fails at boot with a copy-pasteable remediation instead of
	// returning 42703 on the first public profile request.
	"catalog.courses": {
		"course_definition_id", // 086
	},
	"catalog.course_definitions": {
		"discipline", // 109
	},
	"crm.crm_students": {"active_application_id"}, // 046
	"crm.guidance_requests": {
		"student_mobile",    // 073
		"claimed_at",        // 073
		"selected_guide_id", // 115
	},
	"crm.leads": {
		"guidance_request_id", // 051
		"dedicated_guide_id",  // 115
	},
	"platform.users": {
		"email_verified_at",  // 075
		"mobile_verified_at", // 075
		"google_sub",         // 078
	},
	"student.student_preferences": {
		"discipline",     // 110
		"admission_year", // 110
	},
	"system.growth_levels": {
		"benefits", // 066
	},
}

// requiredFunctions is every schema-qualified database function the server
// invokes. Signatures are intentionally omitted: names are unique within their
// schema, so a present name is sufficient to prove the migration applied.
var requiredFunctions = []string{
	"catalog.fn_college_app_contact",
	"catalog.fn_college_applicant_profile",
	"catalog.fn_college_reveal_contact",
	"catalog.fn_profile_completion",
	"catalog.fn_record_college_card_click",
	"catalog.fn_record_sponsor_campaign_click",
	"catalog.fn_record_growth_unlock",
	"catalog.fn_record_score_event",
	"catalog.fn_sponsor_campaign_action",
	"catalog.fn_sponsor_campaign_create",
	"catalog.fn_sponsor_campaign_moderate",
	"catalog.fn_sponsor_campaign_sweep",
	"catalog.fn_sponsor_release_credits",
	"catalog.fn_sponsor_sync_college",
	"crm.fn_acquire_lead",
	"crm.fn_capture_hold",
	"crm.fn_college_mappings",
	"crm.fn_expire_credit_lots",
	"crm.fn_guard_external_admission",
	"crm.fn_guide_free_leads_used",
	"crm.fn_guide_is_approved",
	"crm.fn_guide_mappings",
	"crm.fn_public_guide_offers",
	"crm.fn_lead_free_limit",
	"crm.fn_lead_tier_price",
	"crm.fn_pilot_window",
	"crm.fn_resolve_lead_tier",
	"crm.fn_capture_landing_request",
	"crm.fn_claim_landing_requests",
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
	"platform.fn_create_guide_profile",
	"platform.fn_create_student_profile",
	"platform.fn_create_user",
	"platform.fn_decrement_seat",
	"platform.fn_email_otp_consume",
	"platform.fn_email_otp_store",
	"platform.fn_link_google_sub",
	"platform.fn_record_login_attempt",
	"platform.fn_public_college_cutoffs",
	"platform.fn_public_college_metric",
	"platform.fn_public_college_metrics",
	"platform.fn_public_platform_stats",
	"platform.fn_public_search_facets",
	"platform.fn_public_search_disciplines",
	"platform.fn_public_search_degrees",
	"platform.fn_public_search_branches",
	"platform.fn_record_college_view",
	"platform.fn_stamp_email_verified",
	"platform.fn_stamp_mobile_verified",
	"system.fn_audit_retention_guard",
	"system.fn_audit_row_is_permanent",
	"system.fn_create_partner_request",
	"system.fn_get_app_config",
	"system.fn_prune_audit_log",
	"system.fn_prune_incidents",
	"system.fn_split_incident_default",
}

// requiredIndexes is every migration-created index the server's correctness
// depends on. Indexes are relations in pg_class, so a present name proves the
// migration applied; a missing one is invisible to the relation/function/
// column/enum checks because a unique index is not itself read by any query.
//
// This registry exists because an index-only migration has no other object the
// guard can see — the same blind spot 065_recreate_missing_indexes.sql
// documented. 089's functional unique indexes are the enforcement behind the
// Course Catalog's case-insensitive identity; without this entry a binary that
// assumes they exist would keep accepting look-alike duplicates silently.
var requiredIndexes = []string{
	"catalog.uq_course_definitions_triple_ci",    // 089
	"catalog.uq_course_definitions_shortform_ci", // 089
	"student.uq_student_kyc_current",             // 091
	"catalog.uq_colleges_external_code",          // 112
	"catalog.idx_colleges_norm_name_district",    // 112
	"catalog.uq_sponsor_campaign_live",           // 117
	// 107 creates the three operator-lookup indexes the batch-2 consoles
	// depend on (guide list, guide invoices, support queue).
	"crm.idx_guide_external_guide", // 107
	"crm.idx_guide_invoices_guide", // 107
	"crm.idx_guide_referrals_guide", // 107
	// 130 adds the keyset-pagination indexes for the external-admission lists.
	"crm.idx_guide_ext_adm_guide_created",   // 130
	"crm.idx_guide_ext_adm_status_created",  // 130
	"crm.idx_guide_ext_adm_student_created", // 130
}

// requiredObjectMigrations maps every object VerifySchema checks to the
// migration file that creates it. The guard error reports missing objects by
// their VerifySchema string ("relation x", "function x", "enum name.label",
// "column rel.col");
// this map turns those into a copy-pasteable, correctly-ordered remediation so
// an operator never has to reverse-engineer which migration is pending. Keys
// must exactly match what VerifySchema appends to its missing list, and every
// value must name a real file in server/migrations (enforced by
// TestEveryRequiredObjectMapsToAMigration).
var requiredObjectMigrations = map[string]string{
	// Relations — base schemas (004-009), later additions by feature.
	"relation admissions.application_drafts":   "007_admissions.sql",
	"relation admissions.application_timeline": "007_admissions.sql",
	"relation admissions.applications":         "007_admissions.sql",
	"relation admissions.payments":             "007_admissions.sql",
	"relation admissions.refund_requests":      "007_admissions.sql",
	"relation admissions.certificate_returns":  "107_v4_batch2_ops_tables.sql",
	"relation catalog.college_admission":       "005_catalog.sql",
	"relation catalog.college_bank_details":    "005_catalog.sql",
	"relation catalog.college_card_clicks":     "057_college_sponsorship.sql",
	"relation catalog.college_category_links":  "074_college_categories.sql",
	// 107 batch-2 operational tables: compliance centre + college waiting list.
	"relation catalog.college_compliance_items":  "107_v4_batch2_ops_tables.sql",
	"relation catalog.college_compliance_status": "107_v4_batch2_ops_tables.sql",
	"relation catalog.college_waiting_list":      "107_v4_batch2_ops_tables.sql",
	"relation catalog.college_earnings":        "053_college_earnings.sql",
	"relation catalog.college_food":            "005_catalog.sql",
	"relation catalog.college_food_menu":       "005_catalog.sql",
	"relation catalog.college_growth_unlocks":  "061_college_growth_tiers.sql",
	"relation catalog.college_hostel":          "005_catalog.sql",
	"relation catalog.college_infra":           "005_catalog.sql",
	"relation catalog.college_invoices":        "059_college_invoices.sql",
	"relation catalog.college_legal":           "005_catalog.sql",
	"relation catalog.college_payouts":         "053_college_earnings.sql",
	"relation catalog.college_photos":          "038_college_logo_gallery.sql",
	"relation catalog.college_placement":       "005_catalog.sql",
	"relation catalog.college_profile_views":   "021_college_profile_views.sql",
	"relation catalog.college_representative":  "005_catalog.sql",
	"relation catalog.college_score_events":    "052_score_engine.sql",
	"relation catalog.colleges":                "005_catalog.sql",
	"relation catalog.course_definitions":      "086_course_taxonomy.sql",
	"relation catalog.course_fees":             "005_catalog.sql",
	"relation catalog.courses":                 "005_catalog.sql",
	"relation catalog.reviews":                 "005_catalog.sql",
	"relation catalog.sponsor_campaign_clicks": "117_sponsor_campaigns.sql",
	"relation catalog.sponsor_campaigns":       "117_sponsor_campaigns.sql",
	"relation crm.access_grants":               "041_crm_schema.sql",
	"relation crm.credit_holds":                "044_crm_escrow.sql",
	"relation crm.credit_lots":                 "115_v4_guide_billing_model.sql",
	"relation crm.crm_notes":                   "041_crm_schema.sql",
	"relation crm.crm_stage_log":               "041_crm_schema.sql",
	"relation crm.crm_students":                "041_crm_schema.sql",
	"relation crm.guidance_requests":           "041_crm_schema.sql",
	"relation crm.guide_profiles":              "041_crm_schema.sql",
	"relation crm.guide_agreements":            "098_v4_guide_kyc_and_review.sql",
	"relation crm.guide_external_admissions":   "107_v4_batch2_ops_tables.sql",
	"relation crm.guide_payable_invoices":     "107_v4_batch2_ops_tables.sql",
	"relation crm.guide_referrals":            "107_v4_batch2_ops_tables.sql",
	"relation crm.guide_kyc_documents":         "098_v4_guide_kyc_and_review.sql",
	"relation crm.guide_review_verdicts":       "098_v4_guide_kyc_and_review.sql",
	"relation crm.guide_reviews":               "045_crm_reviews.sql",
	"relation crm.lead_acquisitions":           "041_crm_schema.sql",
	"relation crm.lead_events":                 "041_crm_schema.sql",
	"relation crm.leads":                       "041_crm_schema.sql",
	"relation crm.wallet_txns":                 "041_crm_schema.sql",
	"relation crm.wallets":                     "041_crm_schema.sql",
	"relation engagement.chat_messages":        "008_engagement.sql",
	"relation engagement.chats":                "008_engagement.sql",
	"relation engagement.notifications":        "008_engagement.sql",
	"relation engagement.questions":            "008_engagement.sql",
	"relation engagement.support_tickets":      "008_engagement.sql",
	"relation platform.email_otps":             "075_auth_otp_and_attempts.sql",
	"relation platform.login_attempts":         "075_auth_otp_and_attempts.sql",
	"relation platform.sessions":               "004_platform.sql",
	"relation platform.users":                  "004_platform.sql",
	"relation student.compare_list":            "006_student.sql",
	"relation student.saved_colleges":          "006_student.sql",
	"relation student.student_academic":        "006_student.sql",
	"relation student.student_kyc_documents":   "091_student_kyc_documents.sql",
	"relation student.student_personal":        "006_student.sql",
	"relation student.student_preferences":     "006_student.sql",
	"relation student.student_profiles":        "006_student.sql",
	"relation system.app_config":               "009_system.sql",
	"relation system.audit_log":                "009_system.sql",
	"relation system.college_categories":       "074_college_categories.sql",
	"relation system.growth_levels":            "064_admin_config_tables.sql",
	"relation system.growth_metrics":           "064_admin_config_tables.sql",
	"relation system.important_dates":          "029_important_dates.sql",
	"relation system.incident_log":             "068_incident_log.sql",
	"relation system.landing_assets":           "072_landing_hero_image.sql",
	"relation system.landing_partners":         "049_landing_partners.sql",
	"relation system.module_releases":          "140_v4_module_releases.sql",
	"relation system.partner_requests":         "080_partner_requests.sql",
	"relation system.profile_fields":           "064_admin_config_tables.sql",
	"relation system.profile_sections":         "064_admin_config_tables.sql",
	"relation system.terms_documents":          "009_system.sql",

	// Columns — added by ALTER TABLE migrations (see requiredColumns). A
	// column-only migration has no relation/function/enum object, so this is the
	// only mapping that makes it visible to --apply-pending.
	"column admissions.payments.college_fee":              "054_payment_fee_breakdown.sql",
	"column admissions.payments.platform_fee":             "054_payment_fee_breakdown.sql",
	"column crm.guide_profiles.office_latitude":           "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.office_longitude":          "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.office_accuracy_m":         "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.office_captured_at":        "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.office_photo_object_key":   "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.office_photo_file_name":    "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.home_based":                "100_v4_guide_kyc_gps.sql",
	"column crm.guide_profiles.manual_review_requested":   "100_v4_guide_kyc_gps.sql",
	"column catalog.college_admission.admission_fee":      "062_college_admission_fee.sql",
	"column catalog.college_admission.custom_fields":      "064_admin_config_tables.sql",
	"column catalog.college_bank_details.custom_fields":   "064_admin_config_tables.sql",
	"column catalog.college_food.custom_fields":           "064_admin_config_tables.sql",
	"column catalog.college_hostel.custom_fields":         "064_admin_config_tables.sql",
	"column catalog.college_infra.custom_fields":          "064_admin_config_tables.sql",
	"column catalog.college_legal.custom_fields":          "064_admin_config_tables.sql",
	"column catalog.college_placement.custom_fields":      "064_admin_config_tables.sql",
	"column catalog.college_representative.custom_fields": "064_admin_config_tables.sql",
	"column catalog.colleges.description":                 "031_college_profile_content.sql",
	"column catalog.colleges.students_count":              "031_college_profile_content.sql",
	"column catalog.colleges.linkedin_url":                "031_college_profile_content.sql",
	"column catalog.colleges.twitter_url":                 "031_college_profile_content.sql",
	"column catalog.colleges.instagram_url":               "031_college_profile_content.sql",
	"column catalog.colleges.youtube_url":                 "031_college_profile_content.sql",
	"column catalog.colleges.facebook_url":                "031_college_profile_content.sql",
	"column catalog.colleges.image_url":                   "032_college_media.sql",
	"column catalog.colleges.seo_slug":                    "034_college_seo_slugs.sql",
	"column catalog.colleges.logo_url":                    "038_college_logo_gallery.sql",
	"column catalog.colleges.seats_updated_at":            "052_score_engine.sql",
	"column catalog.colleges.completion_percent":          "063_profile_completion_gate.sql",
	"column catalog.colleges.custom_fields":               "064_admin_config_tables.sql",
	"column catalog.course_definitions.discipline":        "109_v4_discipline_cascade.sql",
	"column student.student_preferences.discipline":       "110_v4_student_preference_questionnaire.sql",
	"column student.student_preferences.admission_year":   "110_v4_student_preference_questionnaire.sql",
	"column catalog.colleges.listing_type":                "097_v4_college_listing_types.sql",
	"column catalog.colleges.listing_published":           "097_v4_college_listing_types.sql",
	"column catalog.colleges.source_provenance":           "103_v4_batch1_ui_completion.sql",
	"column catalog.colleges.last_checked_at":             "103_v4_batch1_ui_completion.sql",
	"column catalog.colleges.external_source":             "112_v4_college_dataset_import.sql",
	"column catalog.colleges.external_code":               "112_v4_college_dataset_import.sql",
	"column catalog.colleges.published_at":                "097_v4_college_listing_types.sql",
	"column catalog.colleges.is_published":                "097_v4_college_listing_types.sql",
	// 114 campus 360° street view. Without these the guard reports the columns
	// as missing but --apply-pending refuses to guess a migration for them
	// ("missing schema object has no migration mapping"), so a target behind on
	// 114 could never be self-remediated.
	"column catalog.colleges.street_view_embed_url": "114_v4_college_street_view_360.sql",
	"column catalog.colleges.street_view_pano_id":   "114_v4_college_street_view_360.sql",
	"column catalog.colleges.street_view_heading":   "114_v4_college_street_view_360.sql",
	"column catalog.colleges.street_view_pitch":     "114_v4_college_street_view_360.sql",
	"column catalog.colleges.campus_latitude":       "114_v4_college_street_view_360.sql",
	"column catalog.colleges.campus_longitude":      "114_v4_college_street_view_360.sql",
	"column catalog.courses.course_definition_id":   "086_course_taxonomy.sql",
	"column crm.crm_students.active_application_id": "046_crm_application_binding.sql",
	"column crm.guidance_requests.student_mobile":   "073_landing_guidance_request.sql",
	"column crm.guidance_requests.claimed_at":       "073_landing_guidance_request.sql",
	// 098 guide verification lifecycle.
	"column crm.guide_profiles.verification_status":    "098_v4_guide_kyc_and_review.sql",
	"column crm.guide_profiles.verification_status_at": "098_v4_guide_kyc_and_review.sql",
	"column crm.guide_profiles.verification_reason":    "098_v4_guide_kyc_and_review.sql",
	"column crm.guide_profiles.agreement_version":      "098_v4_guide_kyc_and_review.sql",
	"column crm.guide_profiles.agreement_accepted_at":  "098_v4_guide_kyc_and_review.sql",
	"column crm.leads.guidance_request_id":             "051_guidance_lead_marketplace.sql",
	// 115 AY 2027–2028 guide billing: student-selected guide on the request
	// and the dedicated guide on the lead.
	"column crm.leads.dedicated_guide_id":              "115_v4_guide_billing_model.sql",
	"column crm.guidance_requests.selected_guide_id":   "115_v4_guide_billing_model.sql",
	"column platform.users.email_verified_at":          "075_auth_otp_and_attempts.sql",
	"column platform.users.mobile_verified_at":         "075_auth_otp_and_attempts.sql",
	"column platform.users.google_sub":                 "078_google_student_identity.sql",
	"column system.growth_levels.benefits":             "066_growth_level_benefits.sql",

	// Functions.
	"function catalog.fn_college_app_contact":        "055_college_contact_reveals.sql",
	"function catalog.fn_college_applicant_profile":  "058_college_applicant_profile.sql",
	"function catalog.fn_college_reveal_contact":     "055_college_contact_reveals.sql",
	"function catalog.fn_profile_completion":         "063_profile_completion_gate.sql",
	"function catalog.fn_record_college_card_click":  "057_college_sponsorship.sql",
	"function catalog.fn_record_sponsor_campaign_click": "117_sponsor_campaigns.sql",
	"function catalog.fn_record_growth_unlock":       "061_college_growth_tiers.sql",
	"function catalog.fn_record_score_event":         "052_score_engine.sql",
	"function catalog.fn_sponsor_campaign_action":    "117_sponsor_campaigns.sql",
	"function catalog.fn_sponsor_campaign_create":    "117_sponsor_campaigns.sql",
	"function catalog.fn_sponsor_campaign_moderate":  "117_sponsor_campaigns.sql",
	"function catalog.fn_sponsor_campaign_sweep":     "117_sponsor_campaigns.sql",
	"function catalog.fn_sponsor_release_credits":    "117_sponsor_campaigns.sql",
	"function catalog.fn_sponsor_sync_college":       "117_sponsor_campaigns.sql",
	"function crm.fn_acquire_lead":                   "051_guidance_lead_marketplace.sql",
	"function crm.fn_capture_hold":                   "044_crm_escrow.sql",
	"function crm.fn_capture_landing_request":        "073_landing_guidance_request.sql",
	"function crm.fn_claim_landing_requests":         "073_landing_guidance_request.sql",
	"function crm.fn_grant_signup_credits":           "051_guidance_lead_marketplace.sql",
	// 115 AY 2027–2028 guide billing model.
	"function crm.fn_expire_credit_lots":   "115_v4_guide_billing_model.sql",
	"function crm.fn_guide_free_leads_used": "115_v4_guide_billing_model.sql",
	"function crm.fn_guide_is_approved":    "115_v4_guide_billing_model.sql",
	"function crm.fn_lead_free_limit":      "115_v4_guide_billing_model.sql",
	"function crm.fn_lead_tier_price":      "115_v4_guide_billing_model.sql",
	"function crm.fn_pilot_window":         "115_v4_guide_billing_model.sql",
	"function crm.fn_resolve_lead_tier":    "115_v4_guide_billing_model.sql",
	"function crm.fn_guide_application_draft":        "042_security_definer_crm_rls.sql",
	"function crm.fn_guide_reveal_contact":           "042_security_definer_crm_rls.sql",
	"function crm.fn_guide_student_profile":          "042_security_definer_crm_rls.sql",
	"function crm.fn_guide_submit_application":       "046_crm_application_binding.sql",
	"function crm.fn_guide_update_student_profile":   "042_security_definer_crm_rls.sql",
	"function crm.fn_guide_upsert_application_draft": "042_security_definer_crm_rls.sql",
	"function crm.fn_hold_credits":                   "044_crm_escrow.sql",
	"function crm.fn_payment_lock_application":       "046_crm_application_binding.sql",
	"function crm.fn_recalc_guide_rating":            "045_crm_reviews.sql",
	"function crm.fn_refund_hold":                    "044_crm_escrow.sql",
	"function platform.fn_create_college":            "020_security_definer_create_college.sql",
	"function platform.fn_create_guide_profile":      "075_auth_otp_and_attempts.sql",
	"function platform.fn_create_student_profile":    "019_security_definer_create_student_profile.sql",
	"function platform.fn_create_user":               "088_identity_user_writes.sql",
	"function platform.fn_decrement_seat":            "017_security_definer_seat_fn.sql",
	"function platform.fn_email_otp_consume":         "075_auth_otp_and_attempts.sql",
	"function platform.fn_email_otp_store":           "075_auth_otp_and_attempts.sql",
	"function platform.fn_link_google_sub":           "088_identity_user_writes.sql",
	"function platform.fn_record_login_attempt":      "075_auth_otp_and_attempts.sql",
	"function platform.fn_public_college_cutoffs":    "027_security_definer_public_college_cutoffs.sql",
	"function platform.fn_public_college_metric":     "023_security_definer_public_college_metrics.sql",
	"function platform.fn_public_college_metrics":    "023_security_definer_public_college_metrics.sql",
	"function platform.fn_public_platform_stats":     "028_security_definer_landing_stats.sql",
	"function platform.fn_public_search_facets":      "030_search_facets.sql",
	"function platform.fn_public_search_disciplines": "109_v4_discipline_cascade.sql",
	"function platform.fn_public_search_degrees":     "109_v4_discipline_cascade.sql",
	"function platform.fn_public_search_branches":    "106_v4_search_branch_cascade.sql",
	"function platform.fn_record_college_view":       "021_college_profile_views.sql",
	"function platform.fn_stamp_email_verified":      "088_identity_user_writes.sql",
	"function platform.fn_stamp_mobile_verified":     "088_identity_user_writes.sql",
	"function system.fn_audit_retention_guard":       "071_audit_log_retention.sql",
	"function system.fn_audit_row_is_permanent":      "096_v4_audit_log_retention.sql",
	"function system.fn_create_partner_request":      "080_partner_requests.sql",
	"function system.fn_get_app_config":              "052_score_engine.sql",
	"function system.fn_prune_audit_log":             "071_audit_log_retention.sql",
	"function system.fn_prune_incidents":             "068_incident_log.sql",
	"function system.fn_split_incident_default":      "068_incident_log.sql",

	// Indexes — created by index-only migrations (see requiredIndexes). An
	// index has no relation/function/enum object of its own, so this mapping is
	// the only thing that makes it visible to --apply-pending.
	"index catalog.uq_course_definitions_triple_ci":    "089_course_definition_case_insensitive_unique.sql",
	"index catalog.uq_course_definitions_shortform_ci": "089_course_definition_case_insensitive_unique.sql",
	"index student.uq_student_kyc_current":             "091_student_kyc_documents.sql",
	"index catalog.uq_colleges_external_code":          "112_v4_college_dataset_import.sql",
	"index catalog.uq_sponsor_campaign_live":             "117_sponsor_campaigns.sql",
	"index catalog.idx_colleges_norm_name_district":    "112_v4_college_dataset_import.sql",
	"index crm.idx_guide_ext_adm_guide_created":       "130_v4_external_admission_pagination_indexes.sql",
	"index crm.idx_guide_ext_adm_status_created":      "130_v4_external_admission_pagination_indexes.sql",
	"index crm.idx_guide_ext_adm_student_created":     "130_v4_external_admission_pagination_indexes.sql",
	"index crm.idx_guide_external_guide":              "107_v4_batch2_ops_tables.sql",	"index crm.idx_guide_invoices_guide":              "107_v4_batch2_ops_tables.sql",
	"index crm.idx_guide_referrals_guide":             "107_v4_batch2_ops_tables.sql",

	// Enum labels (split into their own files when added after the enum's
	// creation because PostgreSQL cannot use a label in the transaction that
	// adds it: 050 guidance, 056 sponsor, 060 growth).
	"enum crm_wallet_kind.topup":           "041_crm_schema.sql",
	"enum crm_wallet_kind.lead_purchase":   "041_crm_schema.sql",
	"enum crm_wallet_kind.guidance_escrow": "041_crm_schema.sql",
	"enum crm_wallet_kind.guidance_payout": "041_crm_schema.sql",
	"enum crm_wallet_kind.refund":          "041_crm_schema.sql",
	"enum crm_wallet_kind.adjustment":      "041_crm_schema.sql",
	"enum crm_wallet_kind.signup_bonus":    "050_guidance_lead_enums.sql",
	"enum crm_wallet_kind.contact_unlock":  "050_guidance_lead_enums.sql",
	"enum crm_wallet_kind.sponsor_topup":   "056_sponsor_enums.sql",
	"enum crm_wallet_kind.sponsor_click":   "056_sponsor_enums.sql",
	"enum crm_wallet_kind.sponsor_reserve": "116_sponsor_campaign_enums.sql",
	"enum crm_wallet_kind.sponsor_release": "116_sponsor_campaign_enums.sql",
	"enum crm_wallet_kind.growth_bonus":    "060_growth_tier_enums.sql",

	"enum crm_guidance_status.requested": "041_crm_schema.sql",
	"enum crm_guidance_status.accepted":  "041_crm_schema.sql",
	"enum crm_guidance_status.rejected":  "041_crm_schema.sql",
	"enum crm_guidance_status.cancelled": "041_crm_schema.sql",
	"enum crm_guidance_status.completed": "041_crm_schema.sql",
	"enum crm_guidance_status.acquired":  "050_guidance_lead_enums.sql",

	// Incident pipeline enums (068).
	"enum incident_severity.debug":    "068_incident_log.sql",
	"enum incident_severity.info":     "068_incident_log.sql",
	"enum incident_severity.warn":     "068_incident_log.sql",
	"enum incident_severity.error":    "068_incident_log.sql",
	"enum incident_severity.critical": "068_incident_log.sql",
	"enum incident_source.server":     "068_incident_log.sql",
	"enum incident_source.client":     "068_incident_log.sql",
	"enum incident_status.unresolved": "068_incident_log.sql",
	"enum incident_status.resolved":   "068_incident_log.sql",
	"enum incident_status.ignored":    "068_incident_log.sql",

	// Legal document types (081). These three labels are the whole of what
	// 081 creates, so the enum check is what proves the migration ran.
	"enum legal_doc_type.privacy":        "081_legal_document_types.sql",
	"enum legal_doc_type.fee_schedule":   "081_legal_document_types.sql",
	"enum legal_doc_type.service_levels": "081_legal_document_types.sql",
	// 083 adds the editable Contact & Grievances document type.
	"enum legal_doc_type.contact": "083_site_page_contact_type.sql",
	// 101 publishes the guide partner agreement as its own document type.
	"enum legal_doc_type.guide_partner_agreement":  "101_v4_guide_agreement_doc_type.sql",
	"column crm.guide_agreements.legal_version_id": "101_v4_guide_agreement_doc_type.sql",
	// 126 adds the external-admission review trail (+ its guard trigger).
	"column crm.guide_external_admissions.reviewed_by": "126_v4_external_admission_review_trail.sql",
	"column crm.guide_external_admissions.reviewed_at": "126_v4_external_admission_review_trail.sql",
	"column crm.guide_external_admissions.review_reason": "127_v4_external_admission_review_reason.sql",
	"function crm.fn_guard_external_admission":         "126_v4_external_admission_review_trail.sql",

	// V4 public listing types (097).
	"enum college_listing_type.verified_partner":    "097_v4_college_listing_types.sql",
	"enum college_listing_type.information_listing": "097_v4_college_listing_types.sql",

	// V4 guide verification lifecycle (098).
	"enum crm_guide_verification_status.pending_kyc": "098_v4_guide_kyc_and_review.sql",
	"enum crm_guide_verification_status.in_review":   "098_v4_guide_kyc_and_review.sql",
	"enum crm_guide_verification_status.approved":    "098_v4_guide_kyc_and_review.sql",
	"enum crm_guide_verification_status.rejected":    "098_v4_guide_kyc_and_review.sql",
	"enum crm_guide_verification_status.suspended":   "098_v4_guide_kyc_and_review.sql",

	// V4 guide fee-concession offers (099). The enums live in the crm schema, so
	// the guard sees their unprefixed typnames (see requiredEnumValues).
	"relation crm.guide_fee_offers":       "099_v4_guide_concessions.sql",
	"relation crm.guide_college_mappings": "103_v4_batch1_ui_completion.sql",
	"function crm.fn_public_guide_offers": "104_v4_batch1_reads_grants.sql",
	"function crm.fn_guide_mappings":      "104_v4_batch1_reads_grants.sql",
	"function crm.fn_college_mappings":    "104_v4_batch1_reads_grants.sql",
	"relation crm.guide_offer_decisions":  "099_v4_guide_concessions.sql",
	"enum guide_offer_status.pending":     "099_v4_guide_concessions.sql",
	"enum guide_offer_status.approved":    "099_v4_guide_concessions.sql",
	"enum guide_offer_status.rejected":    "099_v4_guide_concessions.sql",
	"enum guide_offer_status.withdrawn":   "099_v4_guide_concessions.sql",
	"enum guide_offer_decision.approve":   "099_v4_guide_concessions.sql",
	"enum guide_offer_decision.reject":    "099_v4_guide_concessions.sql",
}

// migrationOrder extracts the numeric prefix from a migration filename
// ("061_college_growth_tiers.sql" -> 61) so pending files can be reported in
// the order they must run. A file with no numeric prefix sorts last.
func migrationOrder(name string) int {
	prefix, _, _ := strings.Cut(name, "_")
	n, err := strconv.Atoi(prefix)
	if err != nil {
		return 1 << 30
	}
	return n
}

// PendingMigrations maps the missing-object strings from VerifySchema to the
// ordered, de-duplicated migration files that would create them. It is a pure
// function so the guard's remediation hints and their ordering are unit-tested
// without a database.
func PendingMigrations(missing []string) []string {
	seen := map[string]bool{}
	var files []string
	for _, object := range missing {
		file, ok := requiredObjectMigrations[object]
		if !ok || seen[file] {
			continue
		}
		seen[file] = true
		files = append(files, file)
	}
	sortMigrationFiles(files)
	return files
}

// RequiredObjectMigration reports the migration file that creates the
// VerifySchema missing-object string ("relation x", "function x",
// "enum name.label", "column rel.col"). The second result is false when the
// object is unknown, so
// --apply-pending can refuse to guess instead of silently skipping it.
func RequiredObjectMigration(object string) (string, bool) {
	file, ok := requiredObjectMigrations[object]
	return file, ok
}

// MissingSchemaObjects returns every required relation, function, enum label, or
// migration-added column the target lacks, sorted. It is read-only and runs on the runtime app pool, so
// it proves the same catalog the request path sees. It is the shared check
// behind VerifySchema (boot guard) and cmd/migrate --apply-pending.
func MissingSchemaObjects(ctx context.Context, pool *pgxpool.Pool) ([]string, error) {
	var missing []string

	relationRows, err := pool.Query(ctx, `
		SELECT q FROM unnest($1::text[]) AS q
		WHERE to_regclass(q) IS NULL`, requiredRelations)
	if err != nil {
		return nil, fmt.Errorf("check relations: %w", err)
	}
	for relationRows.Next() {
		var name string
		if err := relationRows.Scan(&name); err != nil {
			relationRows.Close()
			return nil, fmt.Errorf("scan relation: %w", err)
		}
		missing = append(missing, "relation "+name)
	}
	relationRows.Close()
	if err := relationRows.Err(); err != nil {
		return nil, fmt.Errorf("check relations: %w", err)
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
		return nil, fmt.Errorf("check functions: %w", err)
	}
	for functionRows.Next() {
		var name string
		if err := functionRows.Scan(&name); err != nil {
			functionRows.Close()
			return nil, fmt.Errorf("scan function: %w", err)
		}
		missing = append(missing, "function "+name)
	}
	functionRows.Close()
	if err := functionRows.Err(); err != nil {
		return nil, fmt.Errorf("check functions: %w", err)
	}

	// Columns: a migration-added column can be absent while its relation is
	// present, which the relation check cannot see. Query the flat (relation,
	// column) pairs in one pass. When the relation itself is missing,
	// to_regclass is NULL and the column is also reported — harmless, because
	// PendingMigrations de-duplicates and orders the shared migration file.
	columnRels := make([]string, 0, len(requiredColumns))
	for rel := range requiredColumns {
		columnRels = append(columnRels, rel)
	}
	sort.Strings(columnRels)
	var rels, cols []string
	for _, rel := range columnRels {
		for _, col := range requiredColumns[rel] {
			rels = append(rels, rel)
			cols = append(cols, col)
		}
	}
	if len(rels) > 0 {
		columnRows, err := pool.Query(ctx, `
			SELECT s.rel || '.' || s.col
			FROM unnest($1::text[], $2::text[]) AS s(rel, col)
			WHERE NOT EXISTS (
				SELECT 1 FROM pg_attribute a
				WHERE a.attrelid = to_regclass(s.rel)
				  AND a.attname = s.col AND a.attnum > 0 AND NOT a.attisdropped
			)`, rels, cols)
		if err != nil {
			return nil, fmt.Errorf("check columns: %w", err)
		}
		for columnRows.Next() {
			var name string
			if err := columnRows.Scan(&name); err != nil {
				columnRows.Close()
				return nil, fmt.Errorf("scan column: %w", err)
			}
			missing = append(missing, "column "+name)
		}
		columnRows.Close()
		if err := columnRows.Err(); err != nil {
			return nil, fmt.Errorf("check columns: %w", err)
		}
	}

	// Indexes: to_regclass resolves an index (a pg_class relation) by name, so
	// the same NULL test the relation check uses proves an index-only migration
	// applied. Run before the enum loop so the missing list stays sorted at the
	// end regardless of category.
	indexRows, err := pool.Query(ctx, `
		SELECT q FROM unnest($1::text[]) AS q
		WHERE to_regclass(q) IS NULL`, requiredIndexes)
	if err != nil {
		return nil, fmt.Errorf("check indexes: %w", err)
	}
	for indexRows.Next() {
		var name string
		if err := indexRows.Scan(&name); err != nil {
			indexRows.Close()
			return nil, fmt.Errorf("scan index: %w", err)
		}
		missing = append(missing, "index "+name)
	}
	indexRows.Close()
	if err := indexRows.Err(); err != nil {
		return nil, fmt.Errorf("check indexes: %w", err)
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
			return nil, fmt.Errorf("check enum %s: %w", name, err)
		}
		for labelRows.Next() {
			var label string
			if err := labelRows.Scan(&label); err != nil {
				labelRows.Close()
				return nil, fmt.Errorf("scan enum %s: %w", name, err)
			}
			missing = append(missing, "enum "+name+"."+label)
		}
		labelRows.Close()
		if err := labelRows.Err(); err != nil {
			return nil, fmt.Errorf("check enum %s: %w", name, err)
		}
	}

	sort.Strings(missing)
	return missing, nil
}

// RemediationHint returns the copy-pasteable operator runbook for a non-empty
// missing-object list. It is pure so schema_test.go can prove the printed
// commands are executable: they lead with `cd server`, name the target with
// `--confirm-host=<host>` (without it cmd/migrate always refuses a remote DDL
// run), apply the pending files in numeric order, and prefer the one-command
// `--apply-pending` path. The previous hint omitted `cd server` and
// `--confirm-host`, so an operator who copy-pasted it hit a second failure.
func RemediationHint(missing []string) string {
	pending := PendingMigrations(missing)
	if len(pending) == 0 {
		return ""
	}
	var hint strings.Builder
	hint.WriteString("\n  preferred — apply every pending file in one ordered, self-verifying run (owner-role DDL DSN):")
	fmt.Fprint(&hint, "\n    cd server")
	fmt.Fprint(&hint, "\n    DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> go run ./cmd/migrate/ --apply-pending --confirm-host=<host-of-that-DSN>")
	hint.WriteString("\n  or one file per run, in numeric order (earlier files first; enum labels must commit before later files use them):")
	fmt.Fprint(&hint, "\n    cd server")
	for _, file := range pending {
		fmt.Fprintf(&hint,
			"\n    DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> go run ./cmd/migrate/ --only=%s --confirm-host=<host-of-that-DSN>",
			file)
	}
	hint.WriteString("\n  confirm the DSN host matches this Render service's DB_DSN, then re-check with:")
	fmt.Fprint(&hint, "\n    cd server")
	fmt.Fprint(&hint, "\n    go run ./cmd/migrate/ --verify")
	return hint.String()
}

// VerifySchema returns a single aggregated error listing every required relation,
// function, enum label, or migration-added column that is absent. It is read-only and runs on the runtime app pool,
// so it proves the same catalog the request path sees. The caller should treat a
// non-nil error as fatal.
func VerifySchema(ctx context.Context, pool *pgxpool.Pool) error {
	missing, err := MissingSchemaObjects(ctx, pool)
	if err != nil {
		return err
	}
	if len(missing) == 0 {
		return nil
	}
	return fmt.Errorf(
		"database schema is behind the server binary; %d required object(s) missing: %s — apply pending migrations before deploying this binary (docs/DEPLOYMENT.md §5)%s",
		len(missing), strings.Join(missing, ", "), RemediationHint(missing))
}
