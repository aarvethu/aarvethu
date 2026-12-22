# Flow → Acceptance Test Traceability

Static map from flow area to real test files on disk (verified 2026-12-22 by
file listing; **not executed** as part of this docs change). No flow spec files
exist yet (`SEED_FLOWS = auto` proposed the six areas below).

Coverage labels:

- **COVERED** — spec exists and named tests exercise the main path.
- **PARTIAL** — tests exist for part of the area; spec or scenarios missing.
- **NO SPEC** — no `docs/flows/<slug>.md` yet (all rows today).

| Flow area | Spec | Acceptance tests on disk | Label | Notes |
|---|---|---|---|---|
| external-admission-activation | not created | `server/internal/e2e/external_admission_e2e_test.go` (tag `e2e`), `server/internal/e2e/external_admission_guards_e2e_test.go`, `server/internal/e2e/external_admission_pagination_e2e_test.go`, `server/internal/integration/colleges/admission_rls_test.go` (tag `integration`), `server/internal/integration/colleges/seconddash_rls_test.go`, `server/internal/domain/v4ops/handler_test.go`, `server/internal/domain/v4ops/pagination_test.go`, `server/internal/domain/v4ops/seconddash_test.go`, `server/internal/domain/admissions/integrity_test.go` | NO SPEC | ADR-0003 rules G01–G13; activation, consent, proof, dispute/refund, role gates. |
| college-profile-completion | not created | `server/internal/domain/catalog/college_portal_required_test.go`, `college_portal_ownership_test.go`, `college_portal_arrays_test.go`, `college_portal_service_test.go`, `course_definitions_test.go` | NO SPEC | AGENTS.md §3.8e completion/required fields/ownership. |
| auth-session-otp | not created | `server/internal/domain/identity/cookies_test.go`, `otp_service_test.go`, `mobile_service_test.go`, `firebase_test.go`, `qa_accounts_test.go`, `register_mobile_test.go`, `repository_test.go`, `server/internal/platform/middleware/auth_test.go`, `csrf_test.go`, `rls_test.go`, `server/internal/platform/qaaccounts/qaaccounts_test.go` | NO SPEC | Real Google/SMS/OTP flows stay manual "not verified" (AGENTS.md §9.5). |
| commercial-model-billing | not created | `server/internal/e2e/commercial_model_e2e_test.go` (tag `e2e`), `server/internal/simulation/commercial_model_test.go`, `server/internal/domain/sponsor/service_test.go`, `server/internal/domain/partners/service_test.go`, `server/internal/domain/partnerreq/service_test.go`, `server/internal/admin/pricing_test.go` | NO SPEC | Partner fee split, campaigns, payouts (migrations 118/119). |
| audit-log-retention | not created | `server/internal/platform/db/audit_retention_test.go`, `server/internal/platform/db/schema_test.go`, `server/internal/platform/db/data_repairs_test.go` | NO SPEC | Migration 096 protected classes permanent; prune window. |
| incident-capture | not created | `server/internal/platform/incident/fingerprint_test.go`, `recorder_test.go`, `sanitize_test.go`, `store_test.go`, `server/internal/platform/middleware/ratelimit_test.go` | NO SPEC | AGENTS.md §3.11; sanitisation, dedupe, rate limiting. |

## Maintenance

Update this table when a flow spec is created or its tests change. A test path
must exist on disk before it appears here; never claim a passing run that was
not executed in the same session.
