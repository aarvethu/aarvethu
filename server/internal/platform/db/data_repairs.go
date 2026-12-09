// data_repairs.go closes the remaining blind spot in the schema guard.
//
// VerifySchema (schema.go) proves every relation, function, enum label and
// migration-added column is present, but it cannot see a *data-only* repair: a
// numbered, idempotent migration that creates no schema object and only heals
// rows. 067_public_college_profile_backfill.sql is the concrete instance — it
// fixes the four seeded verified colleges so the 063 100%-completion visibility
// gate stops hiding them. It creates nothing the object guard tracks, so
// go run ./cmd/migrate --verify passed green on a dark catalog, --apply-pending
// could never schedule it, and the incident remediation hint named only 068,
// leaving 067 unapplied (the 2026-09-30b incident, docs/DEPLOYMENT.md §5).
//
// This registry makes such a repair visible: each entry carries an `Applied`
// SQL predicate that is true once the repair's effect is present. cmd/migrate
// --verify turns a missing data repair into a non-zero exit, and
// --apply-pending applies it alongside the schema migrations, in numeric order.
//
// The predicate is deliberately scoped to the demo rows 067 writes (the same
// hardcoded UUIDs 067 and seed.sql use), not to "public_colleges > 0": a
// deployment with no demo data, or a real college that is legitimately
// incomplete, must never raise a false alarm.
//
// Division of responsibility: this registry only *schedules specific data
// repairs* — each entry is scoped to the rows one migration heals. It is not,
// and must not become, a general health invariant for the catalog: a predicate
// like "public_colleges > 0" would false-alarm a legitimate deployment. The
// general invariant ("verified colleges exist but none are publicly visible")
// lives in catalog_visibility.go's ShouldWarnPublicCatalog, which cmd/migrate
// --verify enforces directly. Keep the two separate.
package db

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
)

// DataRepair is one data-only, numbered migration the guard can reason about.
type DataRepair struct {
	// File is the migration filename under server/migrations.
	File string
	// Name is the short operator-facing label used in logs.
	Name string
	// Applied is a SQL query returning a single boolean: true once the
	// repair's effect is present, false while the repair is still pending.
	Applied string
}

// dataRepairs is the registry of data-only migrations the guard tracks. Keep it
// in sync when a new data backfill is written; the migration it names must
// exist under server/migrations (enforced by TestDataRepairsWellFormed).
var dataRepairs = []DataRepair{
	{
		File: "067_public_college_profile_backfill.sql",
		Name: "public college profile backfill (hero media + SASC/CUS profile rows)",
		// True when no seeded verified college is missing hero media. NOT EXISTS
		// is true when the demo rows are absent entirely, so a real deployment
		// without demo data never trips the check.
		Applied: `SELECT NOT EXISTS (
			SELECT 1 FROM catalog.colleges
			WHERE id IN (
				'11111111-0000-0000-0000-000000000001',
				'22222222-0000-0000-0000-000000000002',
				'33333333-0000-0000-0000-000000000003',
				'44444444-0000-0000-0000-000000000004')
			  AND (COALESCE(btrim(logo_url), '') = '' OR COALESCE(btrim(image_url), '') = ''))`,
	},
	{
		File: "074_college_categories.sql",
		Name: "college category link backfill (admin category taxonomy)",
		// The ≥1-category invariant is enforced at runtime by the deferred
		// constraint trigger tr_college_category_min_one (added by 074), so this
		// predicate only needs to prove the migration ran to completion. It must
		// not name catalog.college_category_links in a subquery: before 074 the
		// relation does not exist, and PostgreSQL fails parse analysis on a
		// missing relation regardless of an AND/CASE guard, which would abort
		// --verify instead of reporting the repair as pending.
		Applied: `SELECT to_regclass('catalog.college_category_links') IS NOT NULL`,
	},
	{
		File: "070_repair_sasc_placement.sql",
		Name: "SASC placement row repair (067 §6 skipped an existing NULL placeholder row)",
		// True when SASC has no placement row still missing avg_package. NOT
		// EXISTS is true when the demo row is absent, so a real deployment never
		// trips the check; scoped to the demo UUID 067/seed write.
		Applied: `SELECT NOT EXISTS (
			SELECT 1 FROM catalog.college_placement p
			WHERE p.college_id = '33333333-0000-0000-0000-000000000003'
			  AND (p.avg_package IS NULL OR p.avg_package <= 0))`,
	},
	{
		File: "077_staff_email_otp.sql",
		Name: "staff email-OTP role widening (admin/support may use the OTP store)",
		// 077 creates no new relation, so the object guard is blind to it. True
		// once platform.email_otps' CHECK admits 'admin'. to_regclass is NULL
		// before 075, so the predicate reports pending (false) rather than
		// aborting parse analysis.
		Applied: `SELECT EXISTS (
			SELECT 1 FROM pg_constraint
			WHERE conrelid = to_regclass('platform.email_otps')
			  AND contype = 'c'
			  AND pg_get_constraintdef(oid) LIKE '%admin%')`,
	},
	{
		File: "082_legal_document_publication.sql",
		Name: "statutory legal documents published (privacy, fee schedule, service levels)",
		// 082 creates no schema object — it only inserts rows — so the object
		// guard proves 081 (the enum) ran but says nothing about the content. That
		// is the 2026-09-30b failure mode again: the labels could be present while
		// /privacy, /fees and /support-sla rendered an empty state, because
		// GetCurrentTermsDoc returns ErrNotFound and the page shows "Unable to
		// load…". True only when the labels exist AND all three have a current row.
		//
		// Deliberately NOT scoped to "content matches the migration text": a
		// production deployment is expected to replace these rows with
		// counsel-reviewed copy, and the guard must not demand the seed wording.
		//
		// Parse-safe by construction, like the 074 entry above: it reads the
		// labels out of pg_enum and casts doc_type to text instead of comparing
		// against enum literals. Comparing literals would abort --verify outright
		// on any database that has not run 081 yet — the enum labels are not
		// valid input until they commit — turning "pending" into a hard error.
		//
		// BOTH halves require all three, not "any". A plain EXISTS(... IN (...))
		// over the rows would report the repair applied while two of the three
		// pages still rendered "Unable to load…", which is precisely the silent
		// partial-failure this registry exists to catch. count(DISTINCT) is used
		// rather than count(*) so a database holding two current rows for one
		// doc_type cannot fake a complete publication (the partial unique index
		// idx_terms_current makes that impossible today, but the predicate should
		// not depend on that).
		Applied: `SELECT (
			SELECT count(*) FROM pg_enum e
			JOIN pg_type t ON t.oid = e.enumtypid
			WHERE t.typname = 'legal_doc_type'
			  AND e.enumlabel IN ('privacy', 'fee_schedule', 'service_levels')
		) = 3
		AND (
			SELECT count(DISTINCT d.doc_type::text)
			FROM system.terms_documents d
			WHERE d.is_current
			  AND d.doc_type::text IN ('privacy', 'fee_schedule', 'service_levels')
		) = 3`,
	},
	{
		File: "084_site_page_contact_publish.sql",
		Name: "Contact company profile published (operator identity + support/grievance facts)",
		// 084 creates no schema object either — it inserts the `contact` document
		// row and the `company_profile` app_config key — so like 082 the object
		// guard proves 083 (the enum) ran but says nothing about the content. The
		// `contact` document it once published was retired by 085
		// (user-directed 2026-10-13), so this predicate now tracks the half of
		// 084 that remains required: the company_profile key the retained
		// /contact cards read. The 083 enum label is proven by the object guard
		// (enum legal_doc_type.contact), so it is not re-checked here.
		//
		// Parse-safe by construction, like the 082/074 entries: no enum literal
		// is compared and fn_get_app_config returns NULL before the key exists.
		Applied: `SELECT system.fn_get_app_config('company_profile') IS NOT NULL`,
	},
	{
		File: "085_remove_contact_legal_document.sql",
		Name: "contact legal document retired (contact rows removed)",
		// 085 creates no schema object either — it only deletes rows — so the
		// object guard is blind to it. True once the company_profile key exists
		// AND no `contact` document row remains. Scoping it to company_profile as
		// well is deliberate: it makes 085 pending on a *fresh* database at the
		// same moment 084 is (084 is applied first, then 085), so apply-pending
		// deletes the document 084 just seeded instead of leaving it behind and
		// then failing re-verification. On production, where 084 already ran,
		// only 085 is pending and it simply removes the rows.
		//
		// Parse-safe like 082/074/084: doc_type is cast to text rather than
		// compared against an enum literal, so a database that has not run 083
		// reports pending instead of aborting parse analysis.
		Applied: `SELECT system.fn_get_app_config('company_profile') IS NOT NULL
		AND NOT EXISTS (
			SELECT 1 FROM system.terms_documents d
			WHERE d.doc_type::text = 'contact'
		)`,
	},
	{
		File: "086_course_taxonomy.sql",
		Name: "course taxonomy backfilled (every offering mapped to a definition)",
		// 086 DOES create schema objects, so the relation + column guards already
		// prove it ran. What they cannot see is its data half: §4's backfill from
		// free-text degree/department onto the platform-owned definition. Without
		// this entry a database could hold the new table with courses still
		// unmapped, every strict-identity read returning an empty triple, and the
		// search filters (which join through course_definition_id) silently
		// matching nothing — a catalogue-wide 0 results with no error anywhere,
		// which is the 2026-09-30b failure mode in a new costume.
		//
		// NOT EXISTS is true when there are no course rows at all, so a fresh or
		// course-less deployment never trips the check. Unlike 067/070 this is NOT
		// scoped to demo UUIDs: "no course lacks a definition" is a true invariant
		// of every catalog, not a property of seeded rows, and 087 depends on it.
		//
		// Parse-safe: the only relation named is catalog.courses, which has existed
		// since 005. to_regclass is not needed because catalog.course_definitions
		// is already proven present by the object guard before this runs.
		Applied: `SELECT NOT EXISTS (
			SELECT 1 FROM catalog.courses
			WHERE course_definition_id IS NULL
		)`,
	},
	{
		File: "102_v4_guide_agreement_publication.sql",
		Name: "guide partner agreement published (V4 §07 floor v1.0)",
		// 102 creates no schema object — 101 adds the enum label and the
		// crm.guide_agreements column, but 102 only inserts the versioned row and
		// moves the one-time legacy alias — so the object guard is blind to it.
		// Without this entry the guide portal would silently fall back to the
		// in-code agreement constant and the Site Pages console could never
		// publish a later version. Parse-safe like 082/085: doc_type is cast to
		// text so the predicate reports pending (not a parse error) before 101
		// commits the label. It deliberately does NOT pin version = '1.0': a
		// deployment that republishes a reviewed copy as v1.1 is still applied.
		Applied: `SELECT EXISTS (
			SELECT 1 FROM system.terms_documents d
			WHERE d.is_current
			  AND d.doc_type::text = 'guide_partner_agreement'
		)`,
	},
	{
		File: "113_v4_college_directory_seed.sql",
		Name: "AISHE college directory seeded as Information Listings",
		// 113 creates no schema object — it only writes rows into tables that
		// already exist (catalog.colleges / college_category_links / courses and
		// system.audit_log) and toggles FORCE RLS around them — so the object and
		// column guards are blind to it. Without this entry a deployment would
		// boot against an empty public catalog: every gated list endpoint returns
		// 200 with [] and nothing logs it, the exact 2026-09-30b dark-catalog
		// failure mode. The predicate reads catalog.colleges only, through its
		// public read policy: system.audit_log is FORCE-RLS and its rows are
		// invisible to the app pool this check runs on, so an audit-row test
		// would report the seed missing forever.
		// Parse-safe: the only relation named is catalog.colleges (present since
		// 005).
		Applied: `SELECT EXISTS (
			SELECT 1 FROM catalog.colleges
			WHERE external_source = 'aishe-directory'
			  AND external_code IS NOT NULL
		)`,
	},
}

// MissingDataRepairs returns the migration files whose data-repair effect is
// absent, in numeric order. It runs on the runtime app pool: catalog.colleges
// has a public read policy (colleges_public_read), so the check sees the same
// rows the request path does. It is the data counterpart to
// MissingSchemaObjects and shares migrationOrder so --apply-pending can merge
// both sets into one correctly-ordered run.
func MissingDataRepairs(ctx context.Context, pool *pgxpool.Pool) ([]string, error) {
	var missing []string
	for _, repair := range dataRepairs {
		var applied bool
		if err := pool.QueryRow(ctx, repair.Applied).Scan(&applied); err != nil {
			return nil, fmt.Errorf("check data repair %s: %w", repair.File, err)
		}
		if !applied {
			missing = append(missing, repair.File)
		}
	}
	sortMigrationFiles(missing)
	return missing, nil
}

// MergePendingMigrations unions the schema-migration files with the data-repair
// files into one ordered, de-duplicated list. It is pure so the union ordering
// (a data repair must run alongside the schema migrations, earliest number
// first — 067 before 068) is unit-tested without a database.
func MergePendingMigrations(schemaFiles, dataRepairFiles []string) []string {
	seen := map[string]bool{}
	var files []string
	for _, file := range schemaFiles {
		if file == "" || seen[file] {
			continue
		}
		seen[file] = true
		files = append(files, file)
	}
	for _, file := range dataRepairFiles {
		if file == "" || seen[file] {
			continue
		}
		seen[file] = true
		files = append(files, file)
	}
	sortMigrationFiles(files)
	return files
}

// DataRepairRemediationHint is the copy-pasteable operator runbook for pending
// data repairs. Mirrors RemediationHint's contract: prefixed with `cd server`,
// targeted with --confirm-host, offering the one-command --apply-pending path
// plus the per-file --only commands in numeric order.
func DataRepairRemediationHint(files []string) string {
	if len(files) == 0 {
		return ""
	}
	var hint strings.Builder
	hint.WriteString("\n  pending data repair(s) — these create no schema object, so the schema object guard cannot see them:")
	for _, file := range files {
		fmt.Fprintf(&hint, "\n    %s", file)
	}
	hint.WriteString("\n  preferred — apply every pending migration and data repair in one ordered, self-verifying run (owner-role DDL DSN):")
	fmt.Fprint(&hint, "\n    cd server")
	fmt.Fprint(&hint, "\n    DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> go run ./cmd/migrate/ --apply-pending --confirm-host=<host-of-that-DSN>")
	hint.WriteString("\n  or one file per run, in numeric order (earlier files first; enum labels must commit before later files use them):")
	fmt.Fprint(&hint, "\n    cd server")
	for _, file := range files {
		fmt.Fprintf(&hint,
			"\n    DB_DSN=<owner-direct-dsn> DB_MAINT_DSN=<owner-direct-dsn> go run ./cmd/migrate/ --only=%s --confirm-host=<host-of-that-DSN>",
			file)
	}
	hint.WriteString("\n  confirm the DSN host matches this Render service's DB_DSN, then re-check with:")
	fmt.Fprint(&hint, "\n    cd server")
	fmt.Fprint(&hint, "\n    go run ./cmd/migrate/ --verify")
	return hint.String()
}

// sortMigrationFiles orders filenames by their numeric prefix then name, the
// same order migrations must run in. Shared by MissingSchemaObjects' consumers
// (PendingMigrations) and MissingDataRepairs so the two never disagree.
func sortMigrationFiles(files []string) {
	sort.Slice(files, func(i, j int) bool {
		if left, right := migrationOrder(files[i]), migrationOrder(files[j]); left != right {
			return left < right
		}
		return files[i] < files[j]
	})
}
