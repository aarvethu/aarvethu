# AARVETHU — Implementation and Test Plan (External Admission Verification & Student Benefits)

**Task type:** plan only. Nothing was implemented, migrated, built, tested or
deployed. All file paths are the planned change locations, not applied edits.

**Prerequisites:** the open decisions in
`docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` (D-1…D-16) must be
settled by management before the dependent work packages start. Under
`AGENTS.md`, behaviour/API/schema/UI changes follow the change protocol
(investigate → plan → wait for approval → implement), so this plan is the
approval artefact.

**Sources:** repository code and docs read in this audit (citations in the
mapping file); V4.0
(`aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`); the request brief.

---

## 0. Ground rules for the implementation (from the repo itself)

1. **Migrations are append-only.** Never edit an applied migration; every change
   is a new forward migration (`AGENTS.md` §0.0, §3.10). `107` (the current
   external-admission table) and `115` (credit lots/lead charge) must not be
   edited.
2. **Enum values get their own migration.** A `crm_wallet_kind` label cannot be
   added and used in the same transaction; `116_sponsor_campaign_enums.sql`
   exists for exactly this reason.
3. **One change, all consumers.** Any DTO field, status code, route or enum
   change lands in the Go handler, `client/web` (`api-client.ts` + feature hooks)
   and the mobile transport (`docs/API_CONTRACTS.md` rules 1-2).
4. **No schema change without the boot guard.** New relations, migration-added
   columns, functions, indexes and enum values go into
   `server/internal/platform/db/schema.go` (`requiredRelations`,
   `requiredColumns`, `requiredEnumValues`, the object→migration map) and its
   tests. The guard currently does **not** list `crm.guide_external_admissions`
   — that existing gap is closed in this work.
5. **RLS is the gate.** Migrations must `ENABLE` and `FORCE` RLS on new/changed
   tables and add policies for every reader; the runtime role is non-owner
   without `BYPASSRLS`.
6. **Migrations are manual.** They are applied by a developer with
   `cmd/migrate` (`--apply-pending --confirm-host=…`, with `--verify` as the
   read-only preflight, per `docs/DEPLOYMENT.md` §5 as cited in `docs/README.md`);
   the Render image does not migrate itself.
7. **Docs stay in sync in the same session.** `docs/db-schema.md`,
   `docs/server-architecture.md`, `docs/API_CONTRACTS.md`, `docs/USER_FLOWS.md`,
   `docs/client-web-architecture.md`, `docs/mobile-parity.md` and `CHANGELOG.md`
   are updated in the same change (AGENTS.md §3.6 traceability, §3.10).
8. **No silent server-side charges beyond the ledger.** The credits package is
   the declared single mutation path for `crm.wallets` (its own comment,
   `credits/model.go:9-10`); the only existing exception is the SECURITY DEFINER
   `crm.fn_acquire_lead`. The new charge follows that exception pattern, not a
   second Go mutator.
9. **No client decides price, eligibility, credits or trust** (V4 §02). The 500
   amount, the lot check and the state transitions are server/SQL decisions.

---

## 1. Verification commands available in the repo (named, not run in this audit)

Recorded from repository documentation; confirm the exact target names in the
`Makefile` and `.github/workflows/*` before running:

| Purpose | Where the repo names it |
|---|---|
| Gate (Go vet/build/unit tests + web build etc.) | `make verify`; the same gate as `.github/workflows/verify.yml`, which is the CI path when no shell is available (`AGENTS.md` shell-check section) |
| Shell probe | `make verify-probe` |
| Migration preflight (read-only) | `cmd/migrate --verify` (with `--dsn-env`/`--confirm-host`); CI workflow `migrations.yml` is a read-only preflight |
| Apply migrations | `cmd/migrate --apply-pending --confirm-host=<host>` (manual; never at deploy time) |
| RLS checks | `cmd/rls_test` (manual; not in the gate) |
| E2E commercial model test | `internal/e2e` with the `e2e` build tag, run by `.github/workflows/model-e2e.yml` |
| Web unit tests | exist in `client/web` but have **no runner** (`docs/RISKS.md` R-05) — not a gate |
| Mobile | `.github/workflows/mobile-ci.yml` — not affected unless mobile scope is added |

None of these were executed while producing this audit.

---

## 2. Work packages (planned, in dependency order)

### WP-0 — Decisions and preflight (no code)
- Obtain management answers to D-1…D-16 (especially D-1 charge timing, D-4 who
  pays, D-5 refunds, D-6 dedupe, D-7 evidence, D-9 benefits, D-3 student
  confirmation).
- Confirm the next free migration number by listing `server/migrations`
  (documents reference migrations up to 123; this pass saw up to 119 in the
  partial listing). Do not reuse or renumber.
- Confirm whether guide referral codes (D-2) are in scope.
- **Exit:** signed-off decisions; numbered migration files planned.

### WP-1 — Forward migrations: additive schema only (no behaviour change)
Files: new `server/migrations/124_*.sql` (number confirmed in WP-0), possibly
split so enum addition is its own file (see WP-2).

Planned additions (names/shape depend on decisions):
- `ALTER TABLE crm.guide_external_admissions ADD COLUMN IF NOT EXISTS …` for
  the agreed fields: `student_user_id` (FK `platform.users`), `institution_id`
  (FK `catalog.colleges`, if D-15 links to the master), `admission_year`,
  `admission_date`, `external_reference`, `declaration_accepted_at`,
  `submitted_at`, `reviewed_by`/`reviewed_at`, `review_reason`,
  `decided_by`/`decided_at`, `credit_txn_id`, `idempotency_key`, `updated_at`,
  and evidence-object columns (if D-7 chooses file upload).
- New CHECK constraint for the final state vocabulary (drop-and-recreate; keep
  `pending/verified/rejected` readable by a mapping `UPDATE` if rows exist —
  coordinate with the data-repair registry `db/data_repairs.go` if a repair is
  needed).
- Partial unique index implementing D-6.
- `FORCE ROW LEVEL SECURITY` on the table (closes the `107` gap).
- Student read/confirm RLS policy (and `WITH CHECK` on confirmation).
- Membership/benefit tables per D-9 (separate migration if the shape is large).
- Register every added column in `requiredColumns` (code, WP-4).

**Tests for WP-1:** migration applies cleanly on a disposable database
(`docker-compose` Postgres / CI); re-running is a no-op (`IF NOT EXISTS`);
`cmd/rls_test` cases for the new policy; `cmd/migrate --verify` sees the new
migration as applied; existing rows survive (no destructive edit).

**Risk:** low. Additive changes are safe to apply ahead of the binary; the only
risky step is a CHECK constraint change, which must tolerate existing rows.

### WP-2 — Ledger kind migration (its own file)
File: new migration adding the decided `crm_wallet_kind` value(s) — e.g.
reserve/capture/release names for external admission (D-1). Separate file from
WP-1 and from the function migration, following `116`.
- Update `schema.go` `requiredEnumValues["crm_wallet_kind"]`.

**Tests:** guard test passes; `INSERT` using the new kind only in a later
migration.

### WP-3 — Charge / release SQL function(s)

The lifecycle semantics (balance vs reserved display, slice restoration,
expiry while held/after release, all-or-nothing transitions, ledger-row
counting) are fixed in `AARVETHU_FINAL_IMPLEMENTATION_READINESS_REPORT.md`
§14.4a; the parameters P5-a…d stay pending D-5.

Files: new migration(s) with SECURITY DEFINER function(s), modelled on
`crm.fn_acquire_lead` (`115:447-551`):
- Locks the submission and the guide wallet (`FOR UPDATE`).
- Requires `app.current_user_role = 'guide'` and actor = guide id (as
  `115:469-471`).
- Computes **purchased-lot** remaining:
  `SUM(remaining)` over unexpired `crm.credit_lots` for the guide; refuses with
  `ERRCODE P0001` (or the agreed code) when below 500 — not the total wallet
  balance (fixes the latent bonus-credit risk of `115:519`).
- Debits/credits the wallet and writes signed `wallet_txns` rows with
  `ref_type = 'external_admission'`, `ref_id = submission.id`.
- Calls `crm.fn_consume_credit_lots` for FIFO lot consumption on capture.
- Writes the state transition (and the release on rejection/withdrawal per
  D-1/D-5).
- Ownership/grants exactly as `115:693-728` (owner `neondb_owner`,
  `REVOKE ALL … FROM PUBLIC`, `GRANT EXECUTE … TO aarvethu_app`), and register
  the function in `schema.go`.
- If the charge is idempotent by key, a second call returns the stored outcome
  instead of debiting again.

**Tests (the core of the plan):** against a disposable database:
1. Purchased lots ≥ 500 + wallet with bonus credits → debit 500, only lots
   reduced, bonus untouched, one ledger row.
2. Purchased lots < 500 but total balance ≥ 500 → refused, no ledger row, no
   lot change, state unchanged.
3. Simultaneous duplicate calls (or a retry with the same idempotency key) →
   one debit.
4. Rejection/release path → exact amount restored once (and lot/expiry behaviour
   per D-5).
5. No wallet row created for the student; no lot created by the charge.
6. Attempting the function as a non-guide role or wrong actor → denied.
7. The state transition + ledger + audit are all-or-nothing (no ledger row
   without the state change and vice versa).

### WP-4 — Go API and schema guard
Files:
- `server/internal/domain/v4ops/handler.go`: extend `CreateExternalAdmission`
  body (new fields + idempotency + declaration/consent checks), keep path and
  the `guide` role gate (`405`); keep accepting legacy fields. Extend
  `ReviewExternal` (keep `{verified}` accepted, add `{approved, reason}` per
  D-8); add correction if D-16; role gate per D-12. Add the student routes if
  D-3 wants student confirmation; add an evidence upload route if D-7 chooses
  upload (multipart pattern `guide/kyc_handler.go:57-85`, body limit decision).
- `server/internal/domain/v4ops/repository.go`: extend the queries/fields;
  add audit (`INSERT INTO system.audit_log (user_email, role, action, resource,
  result)`) and notifications (`INSERT INTO engagement.notifications
  (user_email, text)`) inside the same transaction; no new Go wallet writes.
- `server/internal/domain/v4ops/*_test.go` (new test file): handler/repository
  tests with a mock/transaction harness matching the repo's test style.
- `server/internal/platform/db/schema.go`: add the table to
  `requiredRelations`, added columns to `requiredColumns`, the enum values to
  `requiredEnumValues`, function(s)/index(es) to the guard lists, and the
  migration entries to the object map; plus `schema_test.go` updates.
- `server/internal/router/router.go`: only if a new route family is added
  (student confirmation, evidence upload); otherwise no change — `v4ops` is
  already mounted (`router.go:296-300`).
- `server/internal/integration/r2` usage if upload is chosen (no change to the
  R2 package itself is expected).

**Tests:** Go unit tests for validation (mobile shape, required fields,
declaration, duplicate/idempotent path), role gates (guide only; admin/support
for review per D-12), state transitions and rejection reason; schema guard
test; contract pin if adopted (R-03).

### WP-5 — Web frontend
Files:
- `client/web/src/features/guide/tabs/connect.tsx` (`ExternalAdmissionsTab`):
  new fields/pickers, declaration, credit cost and available purchased credits
  (wallet lots), status + rejection reason, correction/resubmit if in scope.
- `client/web/src/features/guide/hooks.ts` and/or the feature's hooks: request
  typings and invalidations (contract rule).
- `client/web/src/features/support/batch3-queues.tsx` (`ExternalQueuePanel`):
  reason input, reviewer/time display, confirmation-state filter if any.
- `client/web/src/features/admin/...` (+ `client/web/src/components/nav-config.ts`,
  `admin-area.tsx`): only if an admin-specific tab is chosen (D-12). Otherwise
  no admin tab; the shared queue already allows admin.
- Student surface (`client/web/src/features/student/*`, new or in `my-campus.tsx`):
  confirmation/status view; membership/benefits view only after D-9. **Do not**
  change `my-campus.tsx` to fake a confirmed application; read the
  external-admission/membership record instead.
- `client/web/src/app/membership/page.tsx`: align copy with what actually
  activates (it currently promises membership after a verified external
  admission).
- `client/web/src/lib/api-client.ts` types.

**Tests:** the repo's web tests have no runner (`docs/RISKS.md` R-05) — do not
rely on them as the gate; add/extend tests for pure helpers only if they can be
run, and treat manual/CI checks as the evidence.

### WP-6 — Student confirmation (if D-3 adopts V4)
- Student routes (student role) under the existing student or `v4ops` family;
  student RLS policy from WP-1; student notification; audit.
- Web (and mobile if D-10) confirmation screen.

### WP-7 — Membership and benefits activation (only after D-9)
- Tables and policies (WP-1), activation call from the **approved** transition
  only (inside the same transaction), idempotent (repeated approval does not
  duplicate), audit row, student notification.
- Reads for the student (`/membership` page/console); learning/career views only
  if in scope.
- Explicitly no fabrication of `admissions.applications` rows, no seat, no
  payment, no college settlement.

**Tests:** pending/rejected row unlocks nothing; approved row unlocks exactly
once; repeated approval idempotent; cancelled admission behaves per D-14.

### WP-8 — Docs and change log (same session as WP-1…WP-7)
`docs/db-schema.md`, `docs/server-architecture.md`, `docs/API_CONTRACTS.md`,
`docs/USER_FLOWS.md`, `docs/client-web-architecture.md`,
`docs/mobile-parity.md` (if mobile), `docs/RISKS.md` (if a risk is opened or
closed), `CHANGELOG.md`; and record the migration state in the audit docs if
appropriate.

---

## 3. Acceptance tests derived from the confirmed requirements

| ID | Acceptance test | Covers |
|---|---|---|
| AT-01 | A guide can submit for a linked/consented student (or invite path per D-13); a submission without consent/declaration is refused | C-1, C-2, C-3 |
| AT-02 | Evidence is stored (object or accepted URL per D-7) and readable only by authorised roles; the guide cannot attach another guide's data | C-4 |
| AT-03 | On charge: exactly 500 is debited; only purchased lots are consumed; bonus/free credits are untouched; ledger row references the submission | C-5, C-9 |
| AT-04 | With purchased lots < 500 (even if total balance ≥ 500), the submission is refused with a clear error and no ledger row | C-5, C-9 |
| AT-05 | A retried submit / double click charges once | C-9 |
| AT-06 | The submission enters the review queue and appears in the admin/support console with status, next action, timestamp, actor (per the final state model) | C-6, C-14 |
| AT-07 | Admin approve and reject work; reject records a reason; a non-pending row cannot be re-decided; the transition is atomic | C-7, C-15 |
| AT-08 | No benefits/membership before approval; approved activates exactly once; pending/rejected unlocks nothing | C-8 |
| AT-09 | Approving creates **no** `admissions.applications` row, changes no `catalog.courses` seat count, writes no `admissions.payments`, no `catalog.college_earnings`/`college_payouts`/`college_invoices`, no application/admission fee transaction | C-9 |
| AT-10 | A guide never receives a payout; the only wallet movement is the guide's charge (and any decided release/reversal) | C-10 |
| AT-11 | Rejection/withdrawal before approval follows D-5 exactly (release once, lot/original-expiry behaviour as decided) | D-5 |
| AT-12 | Duplicate submission over the decided dedupe key is refused or mapped (per D-6); different admissions for the same student (if allowed) are accepted | C-15, D-6 |
| AT-13 | Every state change writes one audit row (actor, role, object, reason, timestamp) and the notified parties receive one notification | C-14 |
| AT-14 | RLS: guide sees only own rows; student sees only own confirmed/linked rows; admin/support see all; a cross-tenant read is denied | C-14 |
| AT-15 | The schema guard fails loudly at boot when the new table/column/function/enum is missing | NFR (repo convention) |
| AT-16 | No client decides eligibility, price, credits or trust: re-posting a modified body price/mobile/amount does not change the charge | V4 §02 |
| AT-17 | A guide without the decided eligibility (verification/approval, D-11) cannot submit; a suspended guide behaves per D-14 | D-11, D-14 |

Every one of AT-01…AT-17 is a planned check. **None was executed.**

---

## 4. Regression-risk control

| Risk | Control |
|---|---|
| Normal admission regression | The module never calls `admissions.Service`, `PaymentService` or seat SQL; AT-09 pins row counts on `admissions.*`/`catalog.*` around the flow |
| Double charge | Idempotency key + partial unique index + charge inside the state-transition transaction locked `FOR UPDATE`; AT-05 |
| Spending free credits | Purchased-lot check and lot-only consumption; AT-03/AT-04 |
| Breaking the support console | Keep `{verified}` accepted alongside `{approved}` (D-8); no route rename (`docs/API_CONTRACTS.md`) |
| Legacy rows unreadable | New state CHECK keeps old values or maps them in a forward step; existing rows keep their URL; list API returns old rows with defaults |
| Guard drift | `schema.go` updated in the same change; guard test |
| Deploy-before-migration | Migrations applied manually before the binary ships (`docs/DEPLOYMENT.md` §5); the guard now covers the objects so a missing migration is loud at boot |
| RLS bypass | All paths use the request transaction; `FORCE RLS` on the table; RLS checklist |
| Unknown production state | `cmd/migrate --verify` and `cmd/rls_test` run by a developer before rollout |

Recommended implementation order (each step independently shippable where
noted):

1. WP-0 (decisions).
2. WP-1 + WP-2 (additive migrations + enum) — shippable with no behaviour
   change.
3. WP-3 (function) + tests on a disposable DB.
4. WP-4 (API, guard, audit, notifications) — keep old request/response fields
   working.
5. WP-5 (web).
6. WP-6 (student confirmation) if adopted.
7. WP-7 (membership/benefits) last.
8. WP-8 docs in the same session as each change.

---

## 5. What is explicitly not claimed

- No code was changed, no migration applied, no test executed, nothing built
  or deployed.
- No runtime verification of any existing flow (all behaviour statements are
  static reads).
- No invented credit price, refund rule, retention period, review SLA or
  benefit catalogue — those are in the decisions file.
- No claim about live database or dashboard state.

---

> **Superseded 2026-12-31 (ADR-0003).** The open decisions marked D-3, D-5, D-7 and D-9 in this plan are now closed: mandatory pre-link student consent with 7-day timeout; refund expiry `GREATEST(original_expiry, refund_date + 30 days)`; mandatory PDF/JPG/PNG proof ≤ 5 MB + `v1` declaration; Academic Grievance separate from support tickets, 13-module Second Dashboard with no sample data. See `docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md`.
