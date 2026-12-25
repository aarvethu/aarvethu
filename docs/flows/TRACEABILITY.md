# Flow → Test Traceability

Static map from each flow to real test files on disk. Paths are validated by
`node scripts/check-flows.mjs`; a run is not claimed until `last_verified` is
set from a real passing run. Verify commands that need Postgres/Valkey are
marked `(DB-backed)`.

| Flow ID | Tests on disk | Coverage | Verify command |
|---|---|---|---|
| `external-admissions/activation-and-refund` | `server/internal/e2e/external_admission_e2e_test.go`, `server/internal/e2e/external_admission_guards_e2e_test.go`, `server/internal/e2e/external_admission_pagination_e2e_test.go`, `server/internal/domain/v4ops/handler_test.go`, `server/internal/domain/v4ops/seconddash_test.go`, `server/internal/domain/v4ops/pagination_test.go`, `server/internal/domain/admissions/integrity_test.go` | PARTIAL | `cd server && go test -tags=e2e ./internal/e2e -run TestExternalAdmission` (DB-backed) |
| `identity/session-and-role-auth` | `server/internal/domain/identity/cookies_test.go`, `server/internal/domain/identity/otp_service_test.go`, `server/internal/domain/identity/mobile_service_test.go`, `server/internal/domain/identity/firebase_test.go`, `server/internal/domain/identity/qa_accounts_test.go`, `server/internal/domain/identity/register_mobile_test.go`, `server/internal/domain/identity/repository_test.go`, `server/internal/platform/middleware/auth_test.go`, `server/internal/platform/middleware/csrf_test.go`, `server/internal/platform/middleware/rls_test.go`, `server/internal/platform/qaaccounts/qaaccounts_test.go` | PARTIAL | `cd server && go test ./internal/domain/identity ./internal/platform/middleware ./internal/platform/qaaccounts` |
| `admissions/application-payment-refund` | `server/internal/domain/admissions/integrity_test.go`, `server/internal/e2e/commercial_model_e2e_test.go`, `server/internal/e2e/external_admission_e2e_test.go` | PARTIAL | `cd server && go test ./internal/domain/admissions` (e2e DB-backed separately) |
| `catalog/college-profile-publish-trust` | `server/internal/domain/catalog/college_portal_required_test.go`, `server/internal/domain/catalog/college_portal_ownership_test.go`, `server/internal/domain/catalog/college_portal_arrays_test.go`, `server/internal/domain/catalog/college_portal_service_test.go`, `server/internal/domain/catalog/course_definitions_test.go`, `server/internal/platform/db/catalog_visibility_test.go` | PARTIAL | `cd server && go test ./internal/domain/catalog ./internal/platform/db` |
| `billing/credit-ledger-and-refund` | `server/internal/simulation/commercial_model_test.go`, `server/internal/e2e/commercial_model_e2e_test.go`, `server/internal/domain/sponsor/service_test.go`, `server/internal/domain/admissions/integrity_test.go`, `server/internal/admin/pricing_test.go` | PARTIAL | `cd server && go test ./internal/simulation ./internal/domain/sponsor ./internal/admin` |
| `governance/audit-retention-and-incident` | `server/internal/platform/db/audit_retention_test.go`, `server/internal/platform/db/schema_test.go`, `server/internal/platform/db/data_repairs_test.go`, `server/internal/platform/incident/fingerprint_test.go`, `server/internal/platform/incident/recorder_test.go`, `server/internal/platform/incident/sanitize_test.go`, `server/internal/platform/incident/store_test.go`, `server/internal/platform/middleware/ratelimit_test.go` | PARTIAL | `cd server && go test ./internal/platform/db ./internal/platform/incident ./internal/platform/middleware` |
| `admin/superadmin-console` | `server/internal/admin/pricing_test.go`, `server/internal/admin/service_test.go`, `server/internal/admin/contracts_test.go` | PARTIAL | `cd server && go test ./internal/admin` |
| `admissions/guide-act-as-and-crm` | `server/internal/domain/guide/service_test.go` | PARTIAL | `make verify` |
| `billing/college-invoicing-and-payouts` | `server/internal/e2e/commercial_model_e2e_test.go`, `server/internal/simulation/commercial_model_test.go` | PARTIAL | `make verify` |
| `billing/guide-lead-tiers-and-wallet` | `server/internal/domain/guide/service_test.go`, `server/internal/simulation/commercial_model_test.go` | PARTIAL | `make verify` |
| `catalog/college-search-and-sponsored-placement` | `server/internal/domain/sponsor/service_test.go` | PARTIAL | `make verify` |
| `catalog/course-taxonomy-and-definitions` | `server/internal/domain/catalog/course_definitions_test.go` | PARTIAL | `make verify` |
| `catalog/learning-partner-catalogue` | none | MISSING_TEST | `make verify` |
| `engagement/notifications-and-chats` | none | MISSING_TEST | `make verify` |
| `external-admissions/guide-terms-and-agreements` | `server/internal/e2e/external_admission_e2e_test.go`, `server/internal/domain/v4ops/handler_test.go` | PARTIAL | `make verify` |
| `external-admissions/second-dashboard-nila-grievance` | `server/internal/domain/v4ops/seconddash_test.go`, `server/internal/domain/v4ops/handler_test.go` | PARTIAL | `make verify` |
| `governance/incident-console-and-error-codes` | `server/internal/platform/incident/fingerprint_test.go`, `server/internal/platform/incident/sanitize_test.go`, `server/internal/platform/incident/recorder_test.go` | PARTIAL | `make verify` |
| `governance/site-pages-legal-versions` | `server/internal/domain/system/legal_test.go` | PARTIAL | `make verify` |
| `guide/guide-profile-kyc-and-offers` | `server/internal/domain/guide/service_test.go` | PARTIAL | `make verify` |
| `identity/student-mobile-and-qa-accounts` | `server/internal/domain/identity/mobile_service_test.go`, `server/internal/domain/identity/qa_accounts_test.go`, `server/internal/platform/qaaccounts/qaaccounts_test.go` | PARTIAL | `make verify` |
| `mobile/student-app` | `client/mobile/__tests__/auth-form.test.ts`, `client/mobile/__tests__/kyc.test.ts` | PARTIAL | `cd client/mobile && npx jest` |
| `partners/partner-registration-and-landing-assets` | `server/internal/domain/partnerreq/service_test.go`, `server/internal/domain/partners/service_test.go` | PARTIAL | `make verify` |
| `platform/growth-engine-and-profile-form-builder` | `server/internal/domain/configschema/validate_test.go`, `server/internal/domain/catalog/college_portal_required_test.go` | PARTIAL | `make verify` |
| `student/kyc-and-digital-id` | `server/internal/domain/student/kyc_service_test.go`, `server/internal/integration/v4ops/kyc_verify_test.go` | PARTIAL | `cd server && go test ./internal/domain/student ./internal/domain/v4ops && go test -tags=integration -count=1 ./internal/integration/v4ops -run TestVerifyKYCStudentAndGuide` (DB-backed) |
| `support/support-console` | none | MISSING_TEST | `make verify` |
| `trustscore/aarvethu-score` | none | MISSING_TEST | `make verify` |
