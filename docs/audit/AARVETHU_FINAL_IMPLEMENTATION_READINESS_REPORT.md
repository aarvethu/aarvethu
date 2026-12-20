# AARVETHU — Final Pre-Implementation Engineering Readiness Report

**Module under implementation:** Guide-recorded external admissions → credit charge →
administrative review → post-approval student benefits.

**Task type:** read-only assessment. No application source file, migration, schema,
route, DTO, config, dependency or production data was changed; nothing was built,
migrated or deployed. The only file created is this report.

**Evidence basis (this pass):**

| Evidence | Status |
|---|---|
| Full read of all six requested documents + the validation report | done |
| Direct code reads of the external-admission chain (`v4ops/handler.go` 390–569, `v4ops/repository.go` 440–639, `migrations/107` 95–182, `credits/service.go`, `db/schema.go` 1–160, `nav-config.ts` 88–202, 428-gate call sites) | done |
| Migration directory listing (122 files, highest `123`, gap at `024` — gaps are allowed by the Makefile rule) | done |
| CI results for `main` @ `7a3c5cb` read from GitHub Actions (this device has no shell; the Makefile's own `verify-probe` classifies such a harness as REMOTE: "push and read the Verify run — never fake a local pass") | done |
| Failure logs for the failing CI job read | done |
| Local execution of builds/tests/RLS checks | **not possible** — no shell on this device; `make verify-db` and `cmd/rls_test` need a live DSN | 

**Documents read and reconciled:** `docs/AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md`,
the four audit documents in `docs/audit/`, and
`docs/audit/AARVETHU_AUDIT_DOCUMENTATION_VALIDATION.md`. Every code claim
re-read this pass matched the audit set (K-1…K-16 hold at HEAD `7a3c5cb`). No
conflict between documents and code was found; document-internal contradictions
(X-1…X-7) remain open and are carried into §14.

**One critical reconciliation result up front:** the requested document
`docs/audit/AARVETHU_EXTERNAL_ADMISSION_DECISION_PACK.md` **does not exist**, and a
repository-wide search finds **no record anywhere of approved business decisions**
(no decision log, no answers to D-1…D-16, no closure of the C-5 vs C-12
contradiction). The statement "the relevant business decisions have now been
approved" exists only in the request text. Until the approved answers are
committed to the repository (a decision pack, or answers appended to
`AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md`), every decision-dependent work
package is BLOCKED, and engineering must not reconstruct them from V4 or the
brief. This is blocker B-1 in §15.

---

## 1. Verified current-state baseline

Classification key: **VERIFIED_WORKING**, **VERIFIED_BROKEN**, **NOT_TESTED**,
**PARTIALLY_IMPLEMENTED**, **BLOCKED**, **REQUIRES_DECISION**. "VERIFIED_WORKING"
for runtime behaviour always means *verified by an executed CI run*, never by
static reading.

### 1.1 Repository state

| Item | State | Classification |
|---|---|---|
| Branch `main`, HEAD `7a3c5cb` (2026-12-20), up to date with `origin/main` | clean history; last commits are the audit docs + a UI craft-scale token commit | VERIFIED_WORKING |
| Working tree holds **uncommitted** changes | deleted public audit mirrors under `client/web/public/docs/`, modified `docs/README.md` + `docs/client-web-architecture.md`, untracked validation report | PARTIALLY_IMPLEMENTED — the audit-set relocation was never committed; the Super-Admin "Audit Docs" tab already links to routes that no longer exist in `public/` (defect D-UI-1) |
| Next free migration number | **124** (highest applied-in-tree is `123`; `024` gap is legal) | VERIFIED_WORKING |
| Gate | `make verify` = gen-types note → migration hygiene → `go build/vet/test ./...` → web build + `tsc --noEmit` + lint → mobile typecheck + lint + jest + bundle budget | VERIFIED_WORKING (green on `7a3c5cb`) |

### 1.2 Backend (Go API, `server/`)

| Area | Finding | Classification |
|---|---|---|
| Build/vet/unit tests (52 test files) | green in CI (`make verify`, 4m35s) | VERIFIED_WORKING |
| Middleware chain (Recover→RequestID→Logger→CORS→CSRF→Auth→RateLimit→RLS→SecurityHeaders→BodyLimit), one pgx transaction per request, RLS context vars | code-verified call sites (`RequireMobileVerified` at `student/handler.go:65-67`, `admissions/handler.go:103-105`; 428 mapping in `phttp/authorize.go:37`) | VERIFIED_WORKING (static) / NOT_TESTED (per-route auth matrix — no integration suite exists for it) |
| External admissions API | `GET/POST /api/guide/external-admissions` (guide role, 8 KB body, 10-digit mobile + non-empty college/course only); `GET /api/support/queues/external-admissions` (pending only, oldest first, `LIMIT 200`); `POST …/{id}/review` `{verified:bool}` → `UPDATE … WHERE status='pending'`, error "admission not pending"; no reason, no reviewer, no timestamp, no audit, no notification, **no credit movement** | VERIFIED_BROKEN *as a feature* (this is the PARTIALLY_IMPLEMENTED baseline the feature extends) — the endpoints themselves behave as coded |
| Credits | `credits.Service` = `Wallet` + `Grant` only; **no Go debit path exists**. Only live debit is SECURITY DEFINER `crm.fn_acquire_lead`, which checks **total wallet balance** (would let bonus credits pay if copied) | VERIFIED_WORKING (as existing) / the purchased-lot check (ER-2) is not implemented anywhere |
| Ledger kinds | `crm_wallet_kind` has 13 labels, no external-admission kind; enum labels must land in their own earlier migration (`116` precedent) | VERIFIED_WORKING |
| Schema guard (`db/schema.go`) | **does not list** `crm.guide_external_admissions`, `crm.guide_referrals`, `crm.guide_payable_invoices`; no 107 entries; guard comments record two past production incidents exactly of the class a missing entry causes | VERIFIED_BROKEN (guard coverage gap) |
| Migrations | append-only, manual apply (`cmd/migrate --apply-pending --confirm-host`), `--verify` read-only preflight, `cmd/rls_test` manual | NOT_TESTED (no DSN available in this pass; production schema state unknown) |
| Payments | every money path runs the internal mock gateway (`MOCK_TXN`) | VERIFIED_BROKEN by design (R-02; standing product exception) |

### 1.3 Database / RLS (verified by direct read of `107:95–182`)

| Item | Finding | Classification |
|---|---|---|
| Table shape | `id, guide_id (FK users ON DELETE CASCADE), student_mobile TEXT, college_name TEXT, course_label TEXT, evidence_url TEXT DEFAULT '', status CHECK('pending','verified','rejected'), created_at`; only index `idx_guide_external_guide` | VERIFIED_WORKING (as coded) |
| RLS | `ENABLE` only — **not FORCE**; single policy `guide_external_owner` `FOR ALL USING (guide_id = current_user OR role IN ('admin','support'))` — **no `WITH CHECK`, no student branch**; grants `SELECT, INSERT, UPDATE` (no DELETE) | VERIFIED_BROKEN (three security-relevant gaps; see §5) |
| Credit lots / FIFO consume / expiry | `crm.credit_lots` (only `topup`/`sponsor_topup` create lots), `fn_consume_credit_lots`, `fn_expire_credit_lots` | NOT_TESTED (SQL functions; only exercised indirectly by the model-e2e run) |

### 1.4 Frontend (`client/web`, shipped)

| Area | Finding | Classification |
|---|---|---|
| Production build, `tsc --noEmit`, lint | green in CI | VERIFIED_WORKING |
| Unit tests | **14 test files exist; no `test` script, no runner in `package.json`; `make verify` never runs them** | VERIFIED_BROKEN (infrastructure) — coverage is an illusion (R-05) |
| Guide "External admissions" tab | free-text form + status list (`connect.tsx`) | PARTIALLY_IMPLEMENTED |
| Support console | `external` tab with verify/reject only (`nav-config.ts:192`) | PARTIALLY_IMPLEMENTED |
| Admin console | **no external-admissions tab** (verified full `ADMIN_SHELL` list); reaches the support endpoint by role gate only | PARTIALLY_IMPLEMENTED |
| Student surface | no external-admission view anywhere; `/membership` is public marketing promising a membership that does not exist; "My Campus" unlocks only from `applications.status === 'confirmed'` | VERIFIED_BROKEN (public copy vs code) |
| Super-Admin "Audit Docs" tab | links to `/docs/audit/<file>` — the served mirrors were deleted in the **uncommitted** working tree; the committed tree still serves them, so the link breaks the moment the relocation is committed | VERIFIED_BROKEN (pending commit; defect D-UI-1) |

### 1.5 Mobile (`client/mobile`) and prototypes

| Area | Finding | Classification |
|---|---|---|
| Jest unit tests (12 files), typecheck, lint, bundle budget | green in CI (`make verify` mobile leg) | VERIFIED_WORKING |
| Android release APK/AAB + debug APK | green in CI (23m40s / 19m33s) | VERIFIED_WORKING |
| iOS | no CI job; native modules exist | NOT_TESTED |
| External-admission / membership screens | none (student-only app) | NOT_IMPLEMENTED (out of scope unless D-10 says otherwise) |
| `client/updatedwebui` | prototype, outside the gate, drifting | PARTIALLY_IMPLEMENTED (known R-15; no action required for this feature) |

### 1.6 CI/CD and deployment

| Workflow | Latest result | Classification |
|---|---|---|
| `verify.yml` — make verify | **passed** (4m35s) | VERIFIED_WORKING |
| `model-e2e.yml` — Build (server+web), policy simulation, End-to-end (Postgres 16 + Valkey 8 + HTTP API, migrations + seed applied, `internal/e2e` tagged suite) | **all passed** (e2e 4m12s) | VERIFIED_WORKING — this is the repo's only executed database-backed E2E harness and the natural home for the new module's tests |
| `mobile-ci.yml` — Android release + debug | **passed** | VERIFIED_WORKING |
| `migrations.yml` — append-only/prefix checks + read-only preflight | its jobs did **not appear** in the latest main check run; the preflight job requires a DSN/confirm-host secret and is skipped without one | NOT_TESTED on this commit; NOT_TESTED for production schema |
| `graphify.yml` — graph + wiki | **failed**: the wiki step needs an LLM API key (`GEMINI_API_KEY`/`GOOGLE_API_KEY`/…) or `--code-only`; graph extraction itself works (8,417 nodes) | VERIFIED_BROKEN (non-gating; fix = one secret or one flag) |
| Vercel deployment of `client/web` | **"Deployment was blocked"** on the latest main push — the web client is not deploying | VERIFIED_BROKEN (requires dashboard access; possible protection/pause/plan issue — outside the repository) |

### 1.7 Commands actually available (verified from `Makefile` + workflows)

`make deps`, `make verify`, `make verify-all`, `make verify-probe`, `make
verify-migrations`, `make verify-go`, `make verify-web`, `make verify-mobile`,
`make verify-db` (needs `DB_DSN`; "SKIPPED is not green"), `make graphify`;
`cmd/migrate --verify|--apply-pending`, `cmd/rls_test`, `cmd/seeddev`,
`cmd/cleanup`, `cmd/diag`, `cmd/dbfetch`, `cmd/importcolleges`; web `npm run
build|lint|typecheck` (no `test`); mobile `npm run typecheck|lint|test` +
`node scripts/bundle-budget.js`. A browser-E2E runner does **not** exist
(explicitly retired earlier); the Go e2e suite (`internal/e2e`, build tag) is the
only end-to-end harness.

---

## 2. Existing build/test failures (recorded separately from new risks)

| # | Failure | Where | Severity for this feature | Required to fix |
|---|---|---|---|---|
| F-1 | Vercel deployment blocked on `main` | Vercel dashboard (link in the check run) | High — the web client cannot ship any of this feature's UI until resolved | dashboard access; cause not visible from the repository |
| F-2 | Graphify wiki job failing — no LLM key for the `--wiki` step | `.github/workflows/graphify.yml` | Low (non-gating) | add `GEMINI_API_KEY`/`GOOGLE_API_KEY` secret, or run `--code-only` |
| F-3 | `client/web` tests never execute (no runner) | `client/web/package.json`, `Makefile` `verify-web` | High — the module's pure-logic tests (validation, dedupe keys, credit math helpers) would be unwritable-and-unrunnable on the web side | wire a runner into `verify-web` (Phase 0) |
| F-4 | Migration preflight (`migrations.yml`) not evidenced on the latest main commit; production migration level unknown | `migrations.yml` | Medium — the feature ships new migrations; deploying ahead of them is a known production-incident class | run `cmd/migrate --verify` (and `cmd/rls_test`) before rollout; consider running the preflight on every main push with a CI-scoped DSN |
| F-5 | RLS checks manual and not run (`cmd/rls_test`) | `cmd/rls_test` | Medium | same as F-4 |

No test, build or lint failure exists in the executed gate itself: everything the
gate runs is green at `7a3c5cb`. Nothing in this section was assumed.

---

## 3. Role and permission matrix (cross-role audit)

Enforcement layers, per the repo's own model: **F** frontend gate (visibility
only — `docs/AUTH_AND_AUTHORIZATION.md` says so explicitly), **B** backend
`require(role…)`, **D** RLS (the real gate), **SD** SECURITY DEFINER SQL,
**SA** `requireSuperAdmin`. "V" = behaviour verified this pass by code read;
"CI" = covered by an executed test; "—" = no dedicated test exists (NOT_TESTED).

| Capability | Anonymous | Student | Guide | College | Support | Admin |
|---|---|---|---|---|---|---|
| Public catalog/search/profiles read | Yes (F,B,D) | Yes | Yes | Yes | Yes | Yes |
| Login | public pages only | Google GIS mint / `/register`+Firebase / email-OTP (mobile) | email-OTP `/login` guide tab | email-OTP `/login` college tab | isolated `/supportadmin` OTP | isolated `/superadmin` OTP |
| Session refresh / expiry | — | 15 min access + 720 h refresh, single-flight silent refresh, 401→`/login` (V static; NOT_TESTED) | same | same | same | same |
| Student mobile gate (428) | — | enforced at `student` + `admissions` handlers (V) | n/a | n/a | n/a | n/a |
| Student applications/pay/withdraw | — | own rows only (B,D) | — | — | — | read |
| Application status transitions | — | — | — | own college (B,D) | no | read |
| External admissions: submit/list | — | — | Yes (`require "guide"`, V) | — | — | — |
| External admissions: review | — | — | — | — | Yes (B: `admin,support`, V) | Yes (same gate, V) |
| External admissions: student read/confirm | — | **No policy exists — a student cannot read any row even about themselves** (D, V) | — | — | — | — |
| Wallet top-up / credits | — | — | own wallet (mock gateway) | — | — | — |
| Refund decision | — | — | — | — | recommend-class patterns elsewhere | decide |
| Site pages publish | — | — | — | — | read | Yes (SA) |
| Staff/audit/incidents | — | — | — | — | partial | Yes |
| Audit row written | none anywhere in the external-admission path (V: `v4ops` writes no `audit_log`, no `notifications`) | | | | | |

**Direct-URL / cross-role behaviour:** the role shells render a RoleGate denial
with "Go to my dashboard" for a wrong role on console routes (static-verified
pattern; NOT_TESTED at runtime). Bare staff routes (`/superadmin`,
`/supportadmin`) are role-checked at the page level. Frontend hiding is
explicitly *not* security; the only real gates are `require(role)`, RLS and SA.

**Cross-role defect register** (each is code-verified at `7a3c5cb` unless noted):

| ID | Defect | Layer | Impact | Class |
|---|---|---|---|---|
| CR-1 | RLS on `crm.guide_external_admissions` is `FOR ALL USING` with **no `WITH CHECK`**, and the runtime role holds `UPDATE` — the owning guide is RLS-permitted to change `status` (and any future `reviewed_by`/`decided_at`/charge columns) on their own row. The only guard is the review endpoint's role gate; any future guide-side write path becomes a self-approval hole | D | guides could self-approve and unlock benefits | VERIFIED_BROKEN |
| CR-2 | `FORCE ROW LEVEL SECURITY` missing (107 enables only; repo convention is ENABLE+FORCE) | D | table-owner session bypasses RLS | VERIFIED_BROKEN |
| CR-3 | No student RLS policy — the data subject cannot read, correct or contest their own record (also a privacy gap) | D | blocks D-3 confirmation and any student UI | VERIFIED_BROKEN |
| CR-4 | No audit row and no notification anywhere in the module | B | zero accountability trail; decisions are invisible to guide/student | VERIFIED_BROKEN |
| CR-5 | No dedupe: identical submissions accepted without limit; no idempotency; HTTP retry double-inserts (and would double-charge) | B,D | direct violation of C-9 "no double charge" | VERIFIED_BROKEN |
| CR-6 | `evidence_url` free text, blank allowed (`DEFAULT ''`), rendered as a reviewer link — untrusted external URL, attacker-controllable | B,D | phishing / dead evidence | VERIFIED_BROKEN |
| CR-7 | Support and admin share one endpoint/gate with no separation of duties; if a credit release lands there, support could move money | B | REQUIRES_DECISION (D-12) before the charge exists | REQUIRES_DECISION |
| CR-8 | Guide list `LIMIT 100`, support queue `LIMIT 200`, silent truncation, no pagination | B | queue items silently invisible | IMPLEMENTED_NOT_TESTED — keyset pagination (`limit`/`cursor`, `next_cursor`) on all three list endpoints + migration 130 indexes; unit + local e2e pagination test passed; CI pending |
| CR-9 | `guide_id … ON DELETE CASCADE`: deleting a guide account deletes their submissions — and would orphan any future ledger row referencing them | D | ledger integrity | IMPLEMENTED_NOT_TESTED — migration 131 flips the three `guide_id` FKs to `ON DELETE RESTRICT`; FK confdeltype asserted in local e2e; CI pending |
| CR-10 | Frontend-only enforcement has no backend counterpart test anywhere: the permission matrix in §3 is enforced by code but pinned by **no integration test** | tests | regressions ship silently | NOT_TESTED |
| CR-11 | Suspended-guide behaviour for pending submissions undefined (D-11/D-14) | B | REQUIRES_DECISION | IMPLEMENTED_NOT_TESTED — migration 131 trigger blocks new submissions from a suspended guide (42501 → 403) while pending claims stay reviewable; local e2e passed; CI pending |
| CR-12 | Wrong-role console access renders a denial but the API itself is the only true boundary; no automated check that every mounted route's role gate matches the matrix | B | NOT_TESTED | NOT_TESTED |

---

## 4. UI / UX quality assessment

Constraint: with no shell and no running preview, this assessment is **static**
(code + token read). A runtime pass (screenshots, contrast, responsive behaviour)
belongs to Phase 0/5 once the web client deploys again (F-1) or a local preview
is available. Static findings:

| ID | Finding | Evidence | Recommended action | Class |
|---|---|---|---|---|
| UI-1 | Super-Admin "Audit Docs" tab advertises documents that no longer serve after the (uncommitted) mirror removal | `audit-docs-panel.tsx:95` | make cards non-linking (show repo path) or link the repository blob — decide with repo visibility (N-8) | VERIFIED_BROKEN |
| UI-2 | `/membership` publicly promises a membership the code cannot grant | `membership/page.tsx:66-67` | soften copy until D-9 lands | IMPLEMENTED_NOT_TESTED — copy now states membership is a free record with no benefits published yet; CI/browser pending |
| UI-3 | Guide external-admissions form: four free-text fields, no cost display, no validation feedback beyond shape errors, no empty/error state distinct from "no submissions" | `connect.tsx:84-135` | rebuild with the feature (Phase 4), not before | PARTIALLY_IMPLEMENTED |
| UI-4 | Support external queue: two binary buttons, no reason capture, no reviewer/time display, no confirmation of the action | `batch3-queues.tsx:95-130` | rebuild with the feature (Phase 4) | PARTIALLY_IMPLEMENTED |
| UI-5 | Console tab-count heaviness: admin 31+, college 17, support 8–11, guide 12 — flat `?tab=` navigation, no progressive disclosure | `nav-config.ts` | do **not** restructure inside this feature; note for a later pass | PARTIALLY_IMPLEMENTED (accepted for now) |
| UI-6 | The craft-scale token commit (`faf8bff`) recently introduced radius/space/depth/motion primitives — UI work in this feature should consume those tokens, not invent new styling | commit history | use existing tokens only | VERIFIED_WORKING |
| UI-7 | Runtime quality (contrast, responsive, loading/empty/error states across all five role consoles) | — | assess in Phase 0 once deployable | NOT_TESTED |

Design direction conformance: the shipped role shells share one navy chrome and
the student shell is separate; the editorial kit and craft tokens are in place.
Nothing in this feature's scope requires an indiscriminate redesign — the
defects above are specific screens, not the system.

---

## 5. Test coverage and infrastructure gaps

| # | Gap | Consequence | Phase |
|---|---|---|---|
| G-1 | No runner for `client/web` tests (F-3) | pure-logic web tests unwritable/unrunnable | 0 |
| G-2 | No integration test pins the role/permission matrix; no contract pin on route+payload pairs (R-03: payload types hand-maintained in three clients) | contract drift ships silently | 0 |
| G-3 | RLS checks manual (`cmd/rls_test`), not in the gate (R-09) | an over-permissive policy ships silently | 0 |
| G-4 | No `v4ops` test file at all — the module this feature extends has zero tests | every WP-3/WP-4 change is unpinned | 0/2 |
| G-5 | No browser E2E runner; "page loads / button exists" tests were deliberately retired; the executable E2E harness is the Go `internal/e2e` suite against a disposable stack | realistic role-journey simulation must be built in the Go harness (or a browser runner introduced — a new dependency, Phase 0 decision) | 0 |
| G-6 | Migration preflight/RLS not evidenced per-push; production schema state unknown (F-4/F-5) | deploy-ahead-of-migration incident class repeats | 0 |
| G-7 | `updatedwebui` outside the gate (R-15) | prototype drift is invisible (accepted; no action for this feature) | — |
| G-8 | No test of "external admissions touch no other domain" (AT-09) — the separation is real today but pinned by nothing | the feature's core guard is unpinned | 2 |

---

## 6. Detailed E2E simulation plan (lifecycle)

Harness: extend `internal/e2e/commercial_model_e2e_test.go` (build tag `e2e`,
run by `model-e2e.yml` against Postgres 16 + Valkey 8 with all migrations + seed
applied). Accounts: seeded role users for guide/student/college/support/admin
(the seed and QA-account pattern already exist). Every scenario asserts HTTP
status, response body, **and database effects** via direct SQL reads, and pins
row counts on `admissions.*`, `catalog.courses`, `catalog.college_earnings`,
`college_payouts`, `college_invoices` around the flow (AT-09).

| # | Scenario | Roles | Expected |
|---|---|---|---|
| E-1 | Happy path: linked+consented student → guide submits with evidence → exactly 500 purchased credits moved (reserve/capture per D-1) → support/admin review approves → benefit activation exactly once | guide, student, support/admin | status transitions per approved state machine; one ledger row referencing the submission; one audit row per change; notifications to guide+student; no `admissions.*`/`catalog.*` row |
| E-2 | Rejection path with reason; guide notified; credits per D-5 (release once; lot/expiry behaviour as decided); a rejected row cannot be re-decided | support/admin, guide | status rejected; reason stored; no benefit activation |
| E-3 | Correction flow (if D-16 adopted): correction_requested → guide resubmits → approve; resubmission does **not** charge again | guide, admin | no second ledger row for the same submission |
| E-4 | Insufficient purchased credits: lots < 500 while total balance ≥ 500 (bonus credits present) → refused, clean error, no ledger row, no state change | guide | the ER-2 pin — the single most important money test |
| E-5 | Concurrent/duplicate submission: two parallel POSTs with the same idempotency key / same dedupe key → one submission, one charge | guide | AT-05; unique index fires or second call returns the stored row |
| E-6 | Expired session mid-flow: 401 → silent refresh → retry does not double-submit | guide | one submission |
| E-7 | Unauthorised access: student/college/anonymous call guide + review endpoints; a second guide reads another guide's row | all | 401/403; RLS denies cross-tenant read |
| E-8 | Student confirmation (if D-3 adopted): confirm only own linked row; non-linked row denied; approval cannot precede confirmation | student, admin | state machine honoured |
| E-9 | Benefit activation idempotency: repeated approval calls activate once; pending/rejected rows unlock nothing | admin | membership read shows one activation |
| E-10 | Forbidden-effects pin: during every scenario above, `admissions.applications/payments`, `catalog.courses.seats_remaining`, `college_earnings/payouts/invoices` row counts are unchanged | all | AT-09/AT-10 |
| E-11 | Failure journeys: invalid mobile shape, blank college, 8 KB overflow, malformed JSON, oversized evidence, unsupported type | guide | 4xx with the agreed error contract (N-7) |
| E-12 | Guide suspended with pending submission (per D-11/D-14) | admin, guide | decided behaviour, no half-state |

Fast PR gate runs E-1, E-4, E-7, E-11 subset; the full set runs in the scheduled/
pre-release e2e job (§8).

---

## 7. Micro-function test catalogue

Each operation: input → expected output → DB effect → permission → error →
idempotency → regression risk. SQL-level operations are tested in the e2e/RLS
harness; pure logic in Go/web unit tests.

| Op | Input | Expected output | DB effect | Permission | Error behaviour | Idempotency | Regression risk |
|---|---|---|---|---|---|---|---|
| OP-1 Submit validation | JSON body ≤ 8 KB | 201 + row | insert pending | guide + CSRF/bearer | 400 on shape/blank/size | none (idempotency at OP-3) | low |
| OP-2 Student link + consent | student_user_id + consent record | row carries link + consent | columns set | guide (+ student where applicable) | refuse without consent (C-2) | re-link same student = no-op | high (PII) |
| OP-3 Charge / reserve | submission id, key | debit 500 from **purchased lots only** | wallets debit + ledger row `ref_type='external_admission'`; lots consumed FIFO | SQL fn enforces `role='guide'` + actor | ERRCODE P0001 "insufficient purchased credits" (N-7 contract) | key + `FOR UPDATE` pre-charge state | **critical** (money) |
| OP-4 Capture on approval | decision | capture reserved | ledger capture row | admin (per D-12) | not-pending → clean error | state-guarded | critical |
| OP-5 Release on reject/withdraw | decision | restore per D-5 | release row (sponsor_reserve/release precedent noted; no lot-restore primitive exists — M-4) | per D-12 | same | once only | critical |
| OP-6 Review decision | `{approved, reason}` (keep `{verified}` accepted per ER-8) | status change + reviewer + time | row update + audit + notification | admin/support per D-12 | 409 "not pending" | single transition | high |
| OP-7 Duplicate guard | dedupe key (per D-6) | reject or map | partial unique index | DB-level | defined error | by construction | high |
| OP-8 Benefit activation | approved transition | membership row once | membership/benefit insert (per D-9) | system (fn) | refuse pre-approval | idempotent activation | high (C-8) |
| OP-9 Notifications | every state change | one notification per party | `engagement.notifications` insert | system | none (inline tx) | one per change | medium |
| OP-10 Audit rows | every state change | actor, role, action, resource, result | `system.audit_log` append (trigger-enforced) | system | none | one per change | medium |
| OP-11 Evidence upload | multipart ≤ decided size | private R2 object + row | object + `evidence_key` | guide; readers per D-7 | 4xx on type/size | object tied to submission | medium |
| OP-12 Schema guard | boot / `--verify` | loud failure on missing object | none | system | fatal at boot | n/a | medium |
| OP-13 Queue reads | role session | own/all rows, paginated (after CR-8 fix) | select | per matrix | 401/403 | none | low |

Avoided by design: no test whose only assertion is "page loads" or "button
exists"; every web unit test targets a pure function (validation, dedupe-key
construction, credit math, state-transition table, progress-status mapping).

---

## 8. GitHub CI pipeline proposal

The existing setup is better than the audit documents implied: the gate already
covers install+cache, Go build/vet/tests, web build+typecheck+lint, mobile
typecheck+lint+tests+budget, and `model-e2e.yml` already provisions **Postgres
16 + Valkey 8, applies every migration plus seed, and runs a tagged Go e2e
suite over HTTP**. The proposal therefore *extends* what exists; nothing is
invented that is already there.

| Gate requirement (from the request) | Today | Proposal |
|---|---|---|
| 1. Install + caching | `actions/setup-go` + `setup-node` with npm cache keyed on both lockfiles | keep |
| 2. Format/lint | `go vet`, `next lint`, mobile lint | keep |
| 3. Backend compile + tests | `make verify-go` | keep |
| 4. Web TS checks | `tsc --noEmit` | keep |
| 5. Web production build | `next build` (null-fallback payloads, no DB needed) | keep |
| 6. Unit tests | Go ✅ mobile ✅ web ❌ | **add web runner to `verify-web`** (Phase 0) |
| 7. Integration tests | none as a class | add repository-layer tests in the disposable-DB e2e job, not a new job |
| 8. Migration validation | `verify-migrations` (hygiene) ✅; preflight needs a DSN | run the read-only preflight on every main push with a **CI-scoped read-only DSN secret** (e.g. `MIGRATION_VERIFY_DSN`), never the maintainer DSN |
| 9. RLS + security tests | manual `cmd/rls_test` | run `cmd/rls_test` inside the e2e job after migrations (same disposable DB) |
| 10. Browser E2E | none | **do not introduce Playwright in this feature** unless Phase 0 decides otherwise; the Go HTTP e2e harness already exercises real role sessions end-to-end and is the repo's convention |
| 11. Artefact verification | bundle budget (mobile); web build output implicit | keep |

Structure: PRs run `Verify` (+ optional fast e2e subset: build, E-1/E-4/E-7/E-11);
`model-e2e.yml` continues as the heavy job on `main` (it already runs the full
migrations+seed+HTTP e2e); a scheduled weekly run (or manual dispatch) covers the
full E-1…E-12 set and `verify-db` against a staging DSN.

Secrets/services needed (no credentials stored in-repo): read-only Postgres DSN
for the preflight (Neon branch or CI-scoped role), existing seed for the e2e
stack, optional `GEMINI_API_KEY`/`GOOGLE_API_KEY` **or** switch graphify to
`--code-only` (F-2). Vercel/Render deployments are dashboard-owned (F-1).

Branch protection to request: required status checks = `make verify` + e2e build;
no direct pushes to `main` (the `ai/**`/`feat/**`/`fix/**` namespace convention
already supports this); at least one approval on `main` PRs; linear history
optional.

---

## 9. Phased implementation roadmap

### Phase 0 — Baseline and test infrastructure (can start immediately)

- **Scope:** wire a web test runner into `verify-web`; commit the pending audit-documentation relocation **after** fixing the dead "Audit Docs" links (D-UI-1) and help copy it invalidates; add the CI-scoped migration-preflight secret and run `cmd/rls_test` in the e2e job; record the **approved business decisions in the repository** (decision pack) — the single entry requirement for Phase 2; fix F-1 (Vercel) and F-2 (graphify key or `--code-only`); create a first `v4ops` test file with characterization tests of the current endpoints (K-3/K-4 behaviour) so later change is measurable; confirm next migration number (124) by listing `server/migrations` at start.
- **Files:** `client/web/package.json`, `Makefile` (verify-web), `.github/workflows/*`, `client/web/src/features/admin/audit-docs-panel.tsx` + `help-content.ts`, `docs/*` (pending changes), new `docs/audit/AARVETHU_EXTERNAL_ADMISSION_DECISION_PACK.md`, new `v4ops/*_test.go`.
- **Dependencies:** none; Vercel fix needs dashboard access.
- **Tests required:** the wired web tests pass in CI; characterization tests green; preflight/rls job green.
- **Acceptance:** `make verify` green **including** web tests; migration preflight evidenced on main; decision pack committed; audit-docs links resolve.
- **Risks:** the mirror relocation makes dead links visible the moment it is committed — fix in the same change. Rollback: revert the workflow/package changes; nothing touches the database.
- **Restriction honoured:** no application feature code.

### Phase 1 — Critical authentication and cross-role defects (decision-independent parts)

- **Scope:** RLS hardening on `crm.guide_external_admissions`: `FORCE`, a guide-branch policy with column-restricted writes (`WITH CHECK` / column privileges / trigger) so a guide cannot set status/reviewer/charge columns (CR-1/CR-2); student read policy **only if** D-3 says a student read surface exists at launch (else defer to Phase 3); audit + notification writes on the existing submit/review endpoints (CR-4 — conventions exist, no behaviour change); queue pagination or documented-limit acceptance (CR-8). Also the guard registration for the existing table (ER-9's existing-gap half).
- **Files:** new migration 124 (RLS only), `db/schema.go`, `v4ops/handler.go`/`repository.go`, `cmd/rls_test` cases.
- **Dependencies:** none on decisions except the student-policy half.
- **Tests:** `cmd/rls_test` new cases; e2e E-7; audit-row assertions.
- **Acceptance:** guide cannot self-modify status at the RLS level even via a direct UPDATE under the runtime role; every decision writes one audit row; FORCE present.
- **Risks:** FORCE RLS changes behaviour for the table owner — run `cmd/migrate --verify` first; Rollback: single-migration revert (append-only forwards a corrective migration, never an edit).
- **Out of scope:** no schema extension for the feature (that is Phase 2), no UI.

### Phase 2 — Backend and database foundations (BLOCKED on the decision record)

- **Scope:** WP-1/WP-2 additive migrations per approved D-1/D-4/D-5/D-6/D-8/D-15: columns, state CHECK change (with repair registry if rows exist), dedupe partial unique index, ledger kind enum in its **own** migration, evidence columns per D-7, membership tables only if D-9 says so; `schema.go` registration of every object; `v4ops` test file extended.
- **Dependencies:** decision pack committed (B-1); Phase 1 merged (guard tests exist).
- **Tests:** migration applies cleanly on the disposable stack and is a no-op on re-run; guard test; characterization tests still green (no behaviour change yet).
- **Acceptance:** additive-only, no handler change, old UI still works against the extended table.
- **Risks:** CHECK constraint change vs existing rows — data-repair registry pattern; rollback = corrective forward migration.
- **BLOCKED** until B-1.

### Phase 3 — External-admission implementation (IMPLEMENTED 2026-12-20 under approved decision A-2; local validation only)

- **Scope:** charge/reserve/release SECURITY DEFINER function(s) (WP-3) with the purchased-lot check (ER-2) and idempotency; handler/repository extension (WP-4) keeping `{verified}` accepted; evidence upload per D-7; student confirmation per D-3; benefit activation per D-9, idempotent, approved-transition-only, never via a fake application row; notifications + audit (already landing in Phase 1).
- **Dependencies:** Phase 2 migrations applied to production **before** the binary ships (manual migration rule).
- **Tests:** e2e E-1…E-12; acceptance tests AT-01…AT-17 from the plan (those that the final decisions leave defined); OP-3/4/5 money pins are the gate.
- **Risks:** double-charge on retry (AT-05), bonus-credit spend (AT-04), deploy-before-migration (guard now covers the objects). Rollback: feature-flagged handler path or binary revert; migrations are additive and harmless to the old binary.
- **BLOCKED** until Phase 2 lands.

### Phase 4 — Role-specific UI integration

- **Scope:** guide `connect.tsx` rebuild (pickers, declaration, cost display, status+reason), support queue panel (reason, reviewer, states), admin tab only if D-12 wants one, student confirmation/benefits views per D-3/D-9, `api-client.ts` + feature hooks in the same change (contract rule), `/membership` copy alignment.
- **Dependencies:** Phase 3 API live.
- **Tests:** web unit tests (now runnable) for pure logic; manual/E2E journey checks; mobile only if D-10 says so.
- **Risks:** three-client contract drift — `api-client.ts` types updated in the same commit; rollback: UI revert is independent of the API (old fields still accepted).

### Phase 5 — Design consistency and UX refinements

- **Scope:** runtime UI/UX pass over the touched screens (loading/empty/error states, copy, tokens from `faf8bff`); the static register §4 items not already handled (UI-3/UI-4 rebuilt in Phase 4 get their polish here); explicit no-refactor rule for unrelated consoles.
- **Dependencies:** F-1 resolved (deployable web client) or a preview environment.
- **Tests:** contrast/responsive/a11y basics as a checklist; no behavioural change to APIs.

### Phase 6 — Complete regression and release validation

- **Scope:** full `make verify`; full e2e set E-1…E-12; `cmd/migrate --verify` + `cmd/rls_test` against production **before** the binary ships; deployment order: migrations → binary → web; post-deploy boot-guard check (schema guard now loud); monitoring via the incident pipeline + audit-based reconciliation (charged submissions without outcome; approvals without activation).
- **Acceptance / release gates:** every AT-… test the decisions leave in force is green; F-1 resolved; §15 blockers answered; rollback plan = previous binary + additive migrations (harmless).

---

## 10. Acceptance criteria and release gates (consolidated)

The plan's AT-01…AT-17 remain the acceptance set **for the rows the approved
decisions define**. Gate conditions that are independent of any decision:

- AT-09 (no `admissions.*`/`catalog.*` side effects) — must exist and pass before any charge code merges.
- AT-14's cross-tenant-denial half — must exist regardless of D-3.
- AT-15 (schema guard fails loudly) — Phase 1/2.
- The characterization tests from Phase 0 must still pass after every phase (no silent change of existing behaviour).
- Release gate: green `make verify` (incl. web tests) + green e2e + applied-migration evidence (`--verify`) + RLS check evidence + Vercel deploying again.

---

## 11. Risks and dependencies (top)

| Risk | Control |
|---|---|
| Implementing against assumed decisions (the pack is missing) | B-1 blocker; nothing decision-dependent starts until the pack is committed |
| Double charge | idempotency key + partial unique index + `FOR UPDATE` pre-charge state (AT-05) |
| Bonus credits paying | purchased-lot-only check (ER-2; `fn_acquire_lead`'s total-balance check must not be copied) |
| Lot restoration impossibility | existing primitives cannot restore to a lot (M-4); D-5 must choose new-credit vs original-lot with that constraint stated |
| RLS self-approval (CR-1) | Phase 1 hardening before any charge column exists |
| Deploy-before-migration | guard registration + manual preflight before rollout |
| Support moving money | D-12 before any release/reversal path |
| Three-client contract drift | same-commit updates; contract pin tests (Phase 0) |
| Web client undeployable (F-1) | blocks all UI phases; dashboard access required |

---

## 12. Explicit blockers requiring a decision

| # | Blocker | Blocks | Owner |
|---|---|---|---|
| B-1 | **The approved business decisions are not recorded in the repository.** `AARVETHU_EXTERNAL_ADMISSION_DECISION_PACK.md` does not exist; D-1…D-16 (esp. D-1 charge timing, D-4 who pays/exception, D-5 refunds, D-6 dedupe, D-8 vocabulary, D-9 benefits, D-3 student confirmation) have no answers anywhere; the C-5 vs C-12 contradiction (X-1) is unresolved | Phases 2–4 entirely; WP-2/WP-3 and AT-03/04/05/08/11/12/13/14 are unwritable | business/owner |
| B-2 | N-1 (is the AARVETHU-lead free exception authoritative?), N-2 (may a guide ever set status), N-3 (receipt/GST), N-4 (guide deletion with pending charged submission), N-5 (cross-guide duplicates), N-8 (repository visibility → UI-1 fix) | ledger shape, RLS policy, UI links | business + engineering |
| B-3 | D-10 mobile scope | mobile work in Phase 4 | business |
| B-4 | Vercel "Deployment was blocked" — cause not visible from the repository | any web UI release | owner with dashboard access |
| B-5 | Production migration level unknown (`--verify` not run; `migrations.yml` preflight not evidenced) | Phase 2 migration numbering and rollout | developer with DSN |

---

## 13. Engineering readiness verdict

**The platform is in good engineering health and the module's baseline is fully
mapped — but the engagement is not ready to implement the feature, and the
readiness gap is documentation, not code.**

- The gate is green, the e2e harness works, migrations/tooling are disciplined,
  and every claim in the audit set verified true at HEAD.
- The external-admission module today is a minimal evidence store with **no
  charge, no audit, no notifications, no dedupe, a permissive RLS policy, and no
  student visibility** — i.e., roughly the first 10% of the feature, correctly
  separated from the normal admission flow.
- What is missing before production code: (a) the **approved decision record**
  committed to the repo (B-1) — without it, the credit ledger, state machine and
  student/benefit surfaces cannot be specified; (b) Phase 0's test
  infrastructure (web test runner, characterization tests for `v4ops`, RLS/preflight
  evidence); (c) the RLS hardening of Phase 1, which is safe, decision-independent,
  and should precede any charge column.

**Exact first phase that can safely begin: Phase 0 — baseline and test
infrastructure**, immediately followed by the decision-independent slice of
Phase 1 (FORCE RLS + guide-write restriction + audit/notifications on the
existing endpoints). Nothing in Phase 2 or beyond may start until the approved
decisions exist in the repository.

---

## 14. Revision 1 — reviewer corrections and the first implementation slice

This section records the corrections required before the report is used to
control implementation, and what has since been done. The earlier sections are
kept as the original assessment; where they disagree with this section, this
section wins.

### 14.1 Business approval is not repository documentation

The report's blocker B-1 conflated two different facts. Business approval is
whether the responsible people agreed the decisions; engineering record is
whether those exact approved answers are written down where developers can read
them. Management's approval is not repeated or re-litigated here. What remains
open is the engineering record: the approved answers (with who approved them and
when) must be copied into the repository — a decision pack, or answers appended
to `AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md`. Nobody (engineer or agent)
may reconstruct missing answers from V4 or the original brief.

### 14.2 Phase 1 is split — not every part is decision-independent

| Sub-phase | Scope | Decision dependency |
|---|---|---|
| 1a Security hardening | FORCE RLS, guide write restriction (no self-approval at the RLS level), schema-guard registration for the existing table | None |
| 1b Existing endpoint semantics | Audit rows and notifications only where the semantics are already established (submitted / reviewed) | None for the records themselves; recipient policy still needs D-3/D-12 |
| 1c New workflow notifications | Notifications for rejection, correction, student confirmation | Blocked on the approved state machine (B-1) |

Open questions to settle before 1c: does a guide receive a notification when
an admission is rejected, or only after an administrator records a reason? Does
the student receive anything before confirmation?

### 14.3 Migration 124 is provisional for production

`124_v4_external_admission_rls_hardening.sql` consumes the next free number in
the repository. The production migration level is still unknown; 124 must not
be treated as the production slot until the read-only preflight
(`go run ./cmd/migrate/ --verify`) has been executed against the production
database and shows no conflict.

### 14.4 The credit lifecycle must be specified before Phase 2

The plan's OP-3/OP-4/OP-5 sketch (reserve 500 → capture on approval → release
on rejection) is a candidate, not a specification. Before Phase 2 the spec must
state, explicitly:

- when the wallet's available balance decreases;
- whether reserved credits are included in the displayed balance;
- whether rejection restores the original purchased-credit lots or creates
  replacement credits (the existing ledger has no lot-restoration primitive);
- how expiry dates behave after a release;
- what happens if the approval or rejection transaction fails halfway through.

#### 14.4a Normative credit-lifecycle specification

Status: **engineering specification, not approved business policy.** Every rule
below that names a parameter is fixed only by the named decision; Phase 2 must
not hard-code a default (CODE VERIFIED design note; no code written yet).

Terms. *Purchased-lot balance* = `SUM(remaining)` over unexpired
`crm.credit_lots` for the guide (existing table, 115). *Reservation* = one row
per submission in a new table (not `crm.credit_holds`, which belongs to the
Student Connect referral flow — D-2) carrying `submission_id` (unique),
`guide_id`, `amount = 500` (pending D-4), `state ∈ {held, captured, released}`,
and the lot slices it holds (`lot_id`, `amount`, `expires_at` snapshot).

1. **When available balance decreases.** At `reserve`, inside the same
   transaction that inserts the submission (D-1). Never on form open, never
   after approval. A failed validation or failed reserve creates no submission
   and no reservation.
2. **Displayed balance.** `GET /guide/wallet` separates `balance` (owned
   credits), `reserved` (held by active reservations) and `available =
   balance - reserved`. Reserve increases `reserved` and lowers `available`; it
   does not lower `balance` until capture; capture moves the amount from
   `reserved` to consumed; release lowers `reserved` and restores `available`.
   Held credits are never displayed as spendable. (If D-1 instead picks
   debit-on-reserve, `balance` drops at reserve and `reserved` is the
   reversal record; the invariant `available = balance - reserved` still holds.)
3. **Restoration on rejection / release.** Release restores the exact lot
   slices held by the reservation (original `lot_id`, original `expires_at`,
   capped at the lot's `credits`), and creates no replacement lot. Creating
   replacement credits would need a new `credit_lots.source` value in a forward
   migration and is only allowed if D-5 says so.
4. **Expiry after release and during hold.** Held slices are excluded from
   `crm.fn_expire_credit_lots`; expiry never silently consumes reserved
   credits. After release the slice's expiry is the lot's original expiry
   (*parameter P5-a*) unless D-5 approves a fresh expiry window
   (*parameter P5-b*). A lot that passed its `expires_at` while held is still
   valid for the capture it was reserved for (*parameter P5-c*, recommended) or
   auto-releases (*P5-d*) — D-5 chooses.
5. **Half-failed transitions.** Each lifecycle step (reserve, capture, release)
   is one `SECURITY DEFINER` function, one transaction, all-or-nothing:
   reservation/slices, wallet `balance`/`reserved`, ledger row, submission state
   and audit row either all commit or all roll back. A capture whose ledger or
   audit write fails leaves the submission pending/held; a release that fails
   leaves it held; neither leaves money changed without the state change.
   Idempotency: the unique `submission_id` reservation makes a retry a no-op
   returning the stored outcome; a second reserve/capture/release on a terminal
   state returns the documented conflict (`409`), never `500`.
6. **Ledger rows.** `crm.wallet_txns.amount` is `CHECK (amount <> 0)`. Reserve
   and release each write exactly one signed row (`ref_type =
   'external_admission'`, `ref_id = submission.id`); capture writes no money
   row (it only consumes the held slices and transitions state/audit). If D-1
   wants a capture ledger row, a zero-amount-free representation is chosen in
   the migration that adds the enum kinds — kinds first, function second (ER-3).

### 14.5 Three evidence labels, used everywhere

- **CODE VERIFIED** — confirmed by source inspection only.
- **TEST VERIFIED** — confirmed by an executed automated test.
- **PRODUCTION VERIFIED** — confirmed against the production environment.

A green Go build does not make middleware permissions TEST VERIFIED; a green
database-backed e2e run does not make every RLS policy TEST VERIFIED; a green
production build does not make every UI state TEST VERIFIED. The older
classification labels in §1–§7 stay as written for this revision; from here on
the three labels above are used.

### 14.6 Protect the existing platform (AT-09 broadened)

"No feature implementation is complete merely because the new workflow works."
The external-admission feature must not change any of these:

| Existing platform area | Required regression protection |
|---|---|
| Student login | Existing authentication and mobile verification still work |
| Guide dashboard | Existing guide workflows still function |
| Guide wallet | Existing top-ups, balances and credit history stay correct |
| Student applications | Normal applications unchanged |
| College dashboard | College application and seat management unchanged |
| Support console | Existing queues and permissions unchanged |
| Admin console | Existing administration and super-admin permissions unchanged |
| Notifications | Existing notification flows still function |
| Payments | Existing mock payment behaviour unchanged |

These are tested across roles, not only inside the new module.

**Implemented (2026-12-20):** `TestExistingPlatformRegressionAcrossRoles` in
`server/internal/e2e/external_admission_e2e_test.go` exercises every row of the
table against the real router: `/auth/me` (authenticated 200, anonymous 401),
guide `/guide/crm`, `/guide/profile`, `/guide/wallet` (balance equals the DB
row, student refused 403), student `/applications/` (fresh application
visible), college `/college/applications` + `/college/billing` (student
refused), support `/support/queues/external-admissions` + `sla` (guide
refused), admin `/admin/overview` + `/admin/users` (guide refused),
`/notifications/` for student + guide, and the mock `/payments` flow returning
`MOCK_TXN_*` with `status=paid`. TEST VERIFIED on a disposable Postgres 16 +
Valkey stack (2026-12-20): `TestCommercialModelEndToEnd`,
`TestExternalAdmissionSubmitRejectNotify` and the new test all PASS;
`cmd/rls_test` PASS on the fresh seeded DB (RLS gate env-overridable via
`RLS_APP_DSN`/`RLS_MAINT_DSN`, defaults unchanged).

### 14.7 Implemented in this slice (Phase 0 + 1a)

- `client/web/package.json` — `npm test` runs the ten pure-logic test files
  with Node's built-in runner (`node --test`), no new dependency.
- `Makefile` — `verify-web` now runs the web unit tests; `.github/workflows/verify.yml`
  uses Node 22 (≥ 22.18 strips TypeScript types natively).
- `.github/workflows/model-e2e.yml` — runs `cmd/rls_test` against the seeded
  disposable database before the e2e suite.
- `server/internal/platform/middleware/rls.go` — exported `WithTx` test seam.
- `server/internal/domain/v4ops/handler_test.go` — characterization tests of
  the current external-admission routes, role gates and validation (no DB).
- `server/migrations/124_v4_external_admission_rls_hardening.sql` — FORCE RLS
  and per-command policies; a guide can no longer move status off `pending`.
- `server/internal/platform/db/schema.go` — `crm.guide_external_admissions`
  registered in the boot guard with its 107 mapping.
- `server/cmd/rls_test/main.go` — RLS checks for no public read, owner-only
  read, cross-guide isolation, guide update allowed, self-approval blocked,
  admin decision allowed.

Still blocked: Phase 2b (business decision record, §14.1) and the production
migration preflight (§14.3). The credit-lifecycle specification is written in
§14.4a; its open parameters (P5-a…d, reserve vs debit, refund) still await the
approved decision record and must not be guessed.

### 14.8 Security scanner results (run 2026-12-20, this slice)

Executed locally on the current tree (backend unchanged dependencies; no new
package added by any slice so far):

| Tool | Scope | Result | Label |
|---|---|---|---|
| `go vet ./...` | `server/` | clean (exit 0) | TEST VERIFIED |
| `npm audit --omit=dev` | `client/web` | 14 advisories: 3 critical, 10 high, 1 moderate | TEST VERIFIED (scanner run) |
| `npm audit --omit=dev` | `client/mobile` | 37 advisories: 3 critical, 10 high, 19 moderate, 5 low | TEST VERIFIED (scanner run) |
| `semgrep`, `gitleaks`, `trufflehog`, `trivy`, `syft`, `grype` | repo | NOT RUN — none installed on this machine | NOT TESTED |

Triage by exploitability (all findings are pre-existing dependency
advisories; none is in external-admission code and none was introduced by the
Phase 0–2a slices):

- **web, critical** — `next` (DoS via Image Optimizer remotePatterns; shipped
  web server) and `jspdf` (ReDoS, client-only PDF export). Fix requires a
  Next.js major upgrade → separate, scoped dependency change.
- **web, high** — `nodemailer` (raw-message option bypasses file/URL access
  guards; used by the Vercel OTP mailer → worthwhile before production OTP
  resumes), `dompurify` (XSS; owned by `jspdf` chain), `sharp`,
  `websocket-driver`, `firebase`/`@firebase/firestore*`/`@grpc/grpc-js`
  (transitive through the Firebase browser SDK), `postcss`, `source-map-js`;
  `xlsx` (prototype pollution, **no fix available** — only used for
  spreadsheet import; treat uploaded files as untrusted).
- **mobile** — criticals `cross-spawn` and `shell-quote` are CLI/build
  toolchain packages (not shipped in the APK); highs are transitive
  `@react-native-firebase/*`, `firebase`, `image-size`, `joi`, `ws`,
  `node-forge`. Fixes are mostly major-version bumps → separate dependency
  slice.
- **Release gating (this feature):** none of these advisories blocks the
  decision-independent Phase 0–2a slices. They do block calling the product
  production-ready until the `next`/`nodemailer` web upgrades are scheduled;
  they are recorded here as open work, not fixed in this slice (AGENTS.md
  §3.15 scope discipline — no dependency changes without a dedicated request).

---

## 15. Implementation progress record

Statuses: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IMPLEMENTED_NOT_TESTED`,
`TESTED`, `PRODUCTION_VERIFIED`. Evidence labels as in §14.5.

### 15.1 Phase status

| Phase | Status | Notes |
|---|---|---|
| 0 — Baseline and test infrastructure | TESTED (CI) | Web runner, characterization tests and the RLS CI step are TEST VERIFIED on `f74fe57`. Open: production migration preflight (P0-5) and the Vercel blocker (P0-6) |
| 1 — Security and cross-role hardening (1a) | TESTED (CI) | FORCE RLS, guide write/insert restriction, guard registration and the DB-level RLS gate are TEST VERIFIED on `f74fe57` in the disposable database |
| 1b — Audit and notification rows on the existing endpoints | TESTED (CI on `181dfa7`) | Submit + review audit rows and the approved rejection notification (decision A-1) are TEST VERIFIED in the disposable stack: `make verify` passed, e2e job passed incl. `TestExternalAdmissionSubmitRejectNotify` (audit row on submit, audit row + one rejection notification on reject, none on approve) |
| 1c — New workflow notifications | NOT_STARTED | Only the rejection notification is approved (A-1). Correction/approval/student-confirmation notifications still wait for the approved state machine |
| Review pass 2 (corrections A–E + existing-platform protection) | TESTED (local, 2026-12-20) | Credit-lifecycle spec added (§14.4a), cross-role regression test added (`TestExistingPlatformRegressionAcrossRoles`), scanner results recorded (§14.8). Locally TEST VERIFIED on a throwaway Postgres 16 + Valkey stack: full `go build`/`go vet`/`go test ./...`, `cmd/rls_test` PASS, and all three e2e tests PASS. Not pushed / not CI-verified in this run; production migration preflight and `npm audit` remediation remain open |
| 2 — Backend and database foundations | 2a TESTED (CI on `0fe3155`) / 2b BLOCKED | 2a (decision-independent): review trail (126), its guard trigger and full schema-guard coverage of the 107 ops tables are TEST VERIFIED — `make verify` passed (5m38s) and the e2e job passed (5m09s: migration 126 applied, RLS gate incl. trigger checks, review-trail assertions on submit/reject/approve). 2b — credit ledger kind, reservation/release, dedupe index, state CHECK, evidence columns, membership tables — is BLOCKED on D-1…D-16 |
| 3 — External-admission workflow | TESTED (local, 2026-12-20) | Approved by owner as A-2 (D-1…D-16). Migrations 128/129, `crm.fn_submit_external_admission` / `crm.fn_review_external_admission` (debit-on-reserve 500 purchased credits, capture on approve, release to original lot slices on reject, membership on approve, direct-write guard), idempotency + active-dedupe indexes, student read route, wallet `reserved`. Locally TEST VERIFIED on a throwaway Postgres 16 + Valkey stack: migrations 128/129 applied clean, seed, `cmd/rls_test` PASS, e2e `TestExternalAdmissionSubmitRejectNotify`, `TestExternalAdmissionWorkflowCreditsAndStudentView`, `TestExistingPlatformRegressionAcrossRoles` PASS; `go build`/`go vet`/`go test ./...` pass. Not pushed / not CI-verified; production migration preflight open |
| 4 — Role-specific UI integration | PARTIAL (2026-12-21) | Guide form sends `Idempotency-Key` and shows credit state/cost; support queue carries an optional reason; student dashboard shows `ExternalAdmissionsCard` (decided rows); three queues paginated with "Load more"; `/membership` copy softened (UI-2). Guided-request redesign of guide-admin credit views (§UI-1…UI-3 full spec) stays open |
| 5 — Design consistency and UX | PARTIAL (2026-12-21) | UI-2 done; full UX pass depends on Phase 4 |
| 6 — Complete regression and release | NOT_STARTED | Depends on Phase 5 |

### 15.2 Phase 0 work packages

| WP | Scope | Files | Status |
|---|---|---|---|
| P0-1 | Broken audit-document links and stale help text | `audit-docs-panel.tsx` (removed), `help-content.ts`, `docs/README.md`, `docs/client-web-architecture.md` §6.1bp | IMPLEMENTED_NOT_TESTED — CODE VERIFIED (the panel and its help entry are gone; no automated test covers doc/UI removal) |
| P0-2 | Web unit-test runner inside `make verify` | `client/web/package.json` (`test`), `Makefile` (`verify-web`), `.github/workflows/verify.yml` (Node 22) | TESTED — `make verify` passed on `6f5c818` and `f74fe57`; the gate now chains `verify-web` into `npm test` |
| P0-3 | Characterization tests for existing external-admission endpoints | `server/internal/domain/v4ops/handler_test.go` | TESTED — first run (`2b4b944`) caught a wrong assumption; corrected test passes in `make verify` on `6f5c818` and `f74fe57` |
| P0-4 | RLS test automation | `.github/workflows/model-e2e.yml` (runs `cmd/rls_test` before the e2e suite); `cmd/rls_test/main.go` | TESTED — RLS gate passed on `f74fe57`; two stale pre-existing assertions were corrected first (X-5) |
| P0-5 | Migration preflight automation | `.github/workflows/migrations.yml` (read-only preflight, needs `MIGRATION_VERIFY_DSN`); `.github/workflows/model-e2e.yml` (`cmd/migrate --verify` on the disposable stack, P2-5); `cmd/migrate` owner-pool routing for 124/125 | Migration hygiene TEST VERIFIED (job passed on `f74fe57`); disposable-stack preflight TEST VERIFIED on `7a5d61a`; production preflight NOT_TESTED (job skipped — no DSN) |
| P0-6 | Vercel deployment blocker | Vercel dashboard (external) | BLOCKED — "Deployment was blocked" on every main push; cause not visible from the repository; requires dashboard access |

### 15.3 Phase 1a work packages

| WP | Scope | Files | Status |
|---|---|---|---|
| P1-1 | FORCE RLS + per-command policies on `crm.guide_external_admissions` | `server/migrations/124_v4_external_admission_rls_hardening.sql` | TESTED (CI, disposable DB) — applies on `f74fe57`; guide cannot move status off `pending` (RLS WITH CHECK rejects it) |
| P1-1b | Guide INSERT must be a pending row only | `server/migrations/125_v4_external_admission_insert_guard.sql` | TESTED (CI, disposable DB) — guide INSERT with `status='verified'` and for another guide rejected; own pending insert allowed |
| P1-2 | Boot guard registration for the table | `server/internal/platform/db/schema.go` (relation + 107 mapping) | TESTED — registry-mapping unit test passed in `make verify` on `6f5c818` / `f74fe57`; boot guard is log-only at runtime |
| P1-3 | Database-level cross-role checks | `server/cmd/rls_test/main.go` | TESTED — all external-admission checks pass on `f74fe57`: no public read, owner-only read, cross-guide isolation, admin read, guide update allowed, guide self-approval blocked, admin decision allowed, insert guard, probe row cleaned up |
| P1-4 | Queue pagination | `server/internal/domain/v4ops/{pagination,repository,handler}.go`, migration `130_v4_external_admission_pagination_indexes.sql` | IMPLEMENTED_NOT_TESTED — keyset cursor (`limit` default 30/max 100, `cursor`, `next_cursor`) on guide/support/student lists; unit + local e2e pagination test passed; CI pending; migration 130 not yet applied to production |
| P1-5 | Audit + notification rows on the existing endpoints | `server/internal/domain/v4ops/repository.go`, `handler.go`, `handler_test.go`, `server/internal/e2e/external_admission_e2e_test.go` | TESTED (CI on `181dfa7`): submit writes one audit row; review writes one audit row; a rejected review notifies the guide (decision A-1); an approved review notifies nobody |
| P1-6 | Approved decision record | `docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` §7 | A-1 recorded (notify on rejection: yes — owner, 2026-12-21). D-1…D-16 remain open |

### 15.4 Findings from execution

| # | Finding | Evidence | Status |
|---|---|---|---|
| X-1 | `cmd/migrate` ran 124 as the runtime app role; `ALTER TABLE ... FORCE ROW LEVEL SECURITY` failed with `must be owner of table guide_external_admissions` (SQLSTATE 42501) | CI job 156109171548 | FIXED in `6f5c818` (124/125 routed through the maintenance pool; pinned in `main_test.go`) |
| X-2 | The 107 validator checks only `len(student_mobile) == 10`, so a 10-character non-numeric mobile is accepted and inserted | `v4ops/handler.go:417`; CI job 156109171394 | Pinned by test (`TestCreateExternalAdmissionAcceptsTenDigitMobileWithoutDigitCheck`); the rule change is a Phase 3 decision (API contract change) |
| X-3 | Vercel still reports "Deployment was blocked" on `main` | check runs on `6f5c818`, `f74fe57` | BLOCKED (dashboard-owned) — pre-existing |
| X-4 | Graphify wiki job needed an LLM key (`graphify . --wiki` without `--code-only`) | CI job 156164916674 | FIXED in `3b973ca` — the wiki step runs `graphify . --wiki --code-only` (local ASTs only, no key); TEST VERIFIED: the "Build graph + wiki" job passed on `3b973ca` (47s) with no secret |
| X-5 | Two pre-existing `cmd/rls_test` assertions were stale for a fresh database: the public-college check compared against the pre-097 predicate (`partner_status='verified'` instead of `is_published`), and the platform.users check assumed the runtime role is not the table owner | CI job 156121953558 | FIXED in `1d12fae` / `f74fe57` (compare against `is_published`; assert no INSERT/ALL policy lacks a session predicate, run the behavioural denial only for a non-owner) |
| X-6 | No seeded college is `is_published`, so a freshly seeded database serves 0 public colleges (the public catalog is empty until an admin publishes one) | RLS gate info line on `1d12fae`; `server/seed/seed.sql` has no `is_published` | FIXED in `35bb7ef` (the seed restores the 097 + 103 listing identity for its verified demo colleges); TEST VERIFIED on `7a5d61a` — the RLS gate asserts at least one publicly visible verified partner and passed |
| X-7 | In a fresh database the runtime app role owns `platform.users` and 088 sets NO FORCE, so the owner bypasses RLS there (the documented auth trust boundary) | RLS gate info line on `1d12fae` | RECORDED — by design per 088; the gate now states when the check is not observable |
| X-8 | The 124 guide INSERT policy allowed a guide to insert an already-`verified` row (status is a column default, not protected) | Phase 1a review | FIXED in `f74fe57` (migration 125) |
| X-9 | Approved decision A-1 recorded: the guide is notified when a review rejects a submission (owner, 2026-12-21) | `docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` §7 | IMPLEMENTED in `56e31c9`; TEST VERIFIED on `181dfa7` (e2e: rejection notification written, approval notifies nobody) |
| X-10 | The first audit INSERT failed: `column "role" is of type user_role but expression is of type text` (SQLSTATE 42804) — `NULLIF($2, '')` resolves to text | e2e job on `56e31c9` (new e2e scenario) | FIXED in `181dfa7` (explicit `::public.user_role` cast); TEST VERIFIED on the same run |
| X-11 | 103 redefines `catalog.colleges.is_published` to require `listing_published` for BOTH listing branches, so the first seed fix (setting only `listing_type = 'verified_partner'`) still left every seeded college hidden | RLS gate on `d51c2ab`: `publicly visible verified partners = 0` | FIXED in `35bb7ef` (the seed also sets `listing_published = true`); TEST VERIFIED on `7a5d61a` |

### 15.5 Tests executed (CI on `aarvethu/aarvethu`)

| Run (commit) | `make verify` | e2e job (migrations + seed + RLS gate + e2e suite) | Build | Simulate | Migrations check | Graphify | Vercel |
|---|---|---|---|---|---|---|---|
| `2b4b944` | FAILED (Go test panic in the new characterization test) | FAILED (migration 124 owner-pool) | passed | passed | passed | failed (key) | blocked |
| `6f5c818` | **passed** (incl. web runner, v4ops + migrate tests) | FAILED (RLS gate: two stale assertions, X-5) | passed | passed | passed | failed (key) | blocked |
| `1d12fae` | not awaited (superseded) | FAILED (RLS gate: platform.users policy assertion) | passed | passed | — | failed (key) | blocked |
| `f74fe57` | **passed** | **passed** (3m22s: migrations 001–125, seed, RLS gate PASS, e2e suite PASS) | passed | passed | passed | failed (key) | blocked |
| `56e31c9` | passed | FAILED (e2e: audit INSERT cast, X-10) | passed | passed | passed | failed (key) | blocked |
| `181dfa7` | **passed** (4m51s) | **passed** (5m05s: migrations, seed, RLS gate, commercial e2e, new external-admission e2e) | passed | passed | passed | failed (key) | blocked |
| `0fe3155` | **passed** (5m38s) | **passed** (5m09s: migration 126 applied, RLS gate incl. trigger checks, review-trail e2e) | passed | passed | passed | failed (key) | blocked |
| `3b973ca` | **passed** (4m49s) | **passed** (4m07s: migration 127, RLS gate incl. review_reason trigger, rejection-reason e2e) | passed | passed | passed | **passed** (47s, key-free `--code-only`) | blocked (pre-existing) |
| `d51c2ab` | — | FAILED (new `cmd/migrate --verify` step passed; RLS gate failed on the new seeded-catalog assertion, X-11) | passed | passed | passed | **passed** | blocked (pre-existing) |
| `7a5d61a` | — | **passed** (3m04s: migrations, `cmd/migrate --verify` preflight, seed, RLS gate incl. "publicly visible verified partners", commercial e2e, external-admission e2e) | **passed** | passed | passed | **passed** | blocked (pre-existing) |
| `b98c7ed` | **passed** (6m01s) | **passed** (4m12s: as above, plus the `--apply-pending` no-op path in the preflight step) | **passed** | passed | passed | **passed** | blocked (pre-existing) |

Read-only schema preflight: the production preflight job in `migrations.yml`
still runs only on manual dispatch with `MIGRATION_VERIFY_DSN`
(**skipped** on every push). The same `cmd/migrate --verify` guard — every
guard-tracked object, the ten registered data repairs (067…113) and the
dark-catalog check — now runs on the disposable Postgres 16 stack inside
`model-e2e.yml`, between the migrations and the seed, and passed on `7a5d61a`
(P2-5 TEST VERIFIED there; production preflight still NOT TESTED).
Every result above comes from an executed GitHub Actions run; no command was
executed locally (no shell on this device).

Evidence by class:

- **TEST VERIFIED (CI, disposable Postgres 16):** migrations 124/125 apply
  idempotently via the owner pool; the full RLS gate passes (FORCE binding,
  cross-guide isolation, guide self-approval blocked on UPDATE and INSERT,
  admin/support decision allowed, no guest write policy on platform.users); the
  existing e2e commercial-model suite still passes (no regression); the web
  unit tests, Go tests and the contract/mobile gates pass in `make verify`.
- **CODE VERIFIED only:** P0-1 (audit-doc links and help text), the guide
  web UI and console panels.
- **NOT TESTED:** production migration state and production preflight; Vercel
  deployment; runtime browser UI behaviour.

### 15.6 Commits

| Commit | Purpose |
|---|---|
| `9ebb470` | remove audit logs/audit docs from the admin console UI (Phase 0 P0-1) |
| `75ccf14` | Phase 0 test infrastructure + Phase 1a RLS hardening (124) |
| `2b4b944` | merge `origin/main` (CHANGELOG conflict resolved: both entries kept) |
| `6f5c818` | 124 owner-pool routing + corrected characterization test |
| `1d12fae` | corrected stale `cmd/rls_test` assertions; progress record §15 |
| `f74fe57` | migration 125 (guide INSERT guard) + RLS gate policy-invariant fix |
| `5994f17` | documentation only: §15 CI evidence and review findings |
| `56e31c9` | Phase 1b: submit/review audit rows + approved rejection notification (decision A-1); e2e scenario |
| `181dfa7` | audit role enum cast fix; decision record A-1 + §15 updates |
| `0fe3155` | Phase 2a: migration 126 (review trail + guard trigger), guard coverage for 107/126, RLS + e2e assertions |
| `3b973ca` | graphify wiki `--code-only` (key-free); migration 127 (optional review reason) + endpoint/notification/e2e |
| `6c28d98` | docs: Phase 1b progress record + changelog entry (docs only) |
| (this commit) | docs only: Phase 1b TEST VERIFIED on `181dfa7` |

### 15.7 Migration 124/125 security review

| Check | Result | Class |
|---|---|---|
| FORCE RLS enabled on `crm.guide_external_admissions` | `ALTER TABLE ... FORCE ROW LEVEL SECURITY` in 124 | TEST VERIFIED (disposable DB) |
| Guide cannot change status (UPDATE) | guide update policy pins `USING` and `WITH CHECK` to `status='pending'`; CI test proves `SET status='verified'` is rejected | TEST VERIFIED |
| Guide cannot change administrative fields | no reviewer/decided columns exist yet; when Phase 2 adds them they must be added to the reviewer policy, not the guide policy (noted for Phase 2) | CODE VERIFIED (constraint to carry forward) |
| Guide cannot create a verified row (INSERT) | 125 requires `status='pending'` for the guide branch | TEST VERIFIED |
| Guide cannot write another guide's row | `guide_id = current_user` in INSERT and UPDATE policies | TEST VERIFIED |
| Support/admin review still works | `admin`/`support` UPDATE policy; CI test proves admin `SET status='verified'` succeeds | TEST VERIFIED |
| Maintenance pool restricted to migrations | the API server opens only `cfg.DB` (DB_DSN); `DB_MAINT_DSN` is read solely by `cmd/migrate`, `cmd/seeddev` and other CLIs | CODE VERIFIED |
| Normal requests cannot use elevated privileges | one pgx pool from `cfg.DB`; no maint pool in `cmd/server` | CODE VERIFIED |
| Existing guide access / other tables untouched | no other table altered; e2e suite and full RLS gate pass | TEST VERIFIED |
| Migration safe for the existing deploy process | append-only, unique prefix, owner-pool routed, idempotent (`DROP POLICY IF EXISTS` + re-create); production preflight still pending | TEST VERIFIED (disposable) / NOT TESTED (production) |

### 15.8 Remaining blockers

- **B-1** — the approved business decisions (D-1…D-16) are still not written in
  the repository; Phase 2 cannot start without them.
- **B-4** — Vercel deployment blocked (dashboard access required).
- **B-5** — production migration level unknown; 124–127 are provisional until
  `go run ./cmd/migrate/ --verify` runs against production. The same guard is
  now TEST VERIFIED on the disposable CI stack (`7a5d61a`), so a red production
  preflight would mean the production database is behind the migration set, not
  that the guard is broken.
- **Credit-lifecycle spec (§14.4)** — reserve/capture/release semantics, lot
  restoration, expiry and partial-failure behaviour must be specified before
  any ledger code.
- ~~**X-6** — a freshly seeded database has no `is_published` college (empty
  public catalog)~~ — CLOSED in `35bb7ef`, TEST VERIFIED on `7a5d61a`.

---

## 16. Phase 2 work packages

Phase 2 is split so the decision-independent database foundation is not held
behind unapproved business rules.

### 16.1 Phase 2a — decision-independent (implemented)

| WP | Scope | Files | Status |
|---|---|---|---|
| P2-1 | Review trail: `reviewed_by`, `reviewed_at` on `crm.guide_external_admissions` | `server/migrations/126_v4_external_admission_review_trail.sql` (owner pool via `needsSuperuser`, pinned in `main_test.go`) | TESTED — applied on `0fe3155`; e2e asserts empty on submit, set with reviewer email + timestamp on reject and approve |
| P2-2 | Guides cannot write review fields in any direct SQL path | trigger `trg_guard_external_admission` + `crm.fn_guard_external_admission()` (raises on guide INSERT/UPDATE touching status/reviewed_by/reviewed_at) | TESTED — RLS gate passed on `0fe3155` incl. "guide cannot set reviewed_by (126 trigger)" and "guide cannot insert reviewed_by (126 trigger)" |
| P2-3 | Schema-guard coverage for the whole 107 batch-2 ops set | `server/internal/platform/db/schema.go`: certificate_returns, compliance items/status, waiting list, guide referrals, guide invoices, the three 107 indexes, 126's columns and trigger function (+ mappings) | TESTED — registry-mapping unit test passed in `make verify` on `0fe3155` |
| P2-4 | Review endpoint records the trail and list responses carry it | `server/internal/domain/v4ops/repository.go` (`reviewed_by`, `reviewed_at`; additive JSON fields) | TESTED — e2e job passed on `0fe3155` |
| P2-5 | Schema-guard preflight on a real database | `.github/workflows/model-e2e.yml` (splits the migration and seed steps, runs `cmd/migrate --verify` between them); `server/seed/seed.sql` (restores the 097 + 103 listing identity so the seeded catalog is public); `server/cmd/rls_test/main.go` (asserts a verified partner is published) | TESTED — `7a5d61a`: the preflight step passed on the disposable Postgres 16 stack (every guard-tracked object, the ten registered data repairs 067…113, the dark-catalog check), then the seed, RLS gate and e2e suite passed. It runs before the seed because `seed.sql` TRUNCATEs `catalog.colleges`, which removes the 113 AISHE rows the 113 data repair tracks — a dev-seed replacement, not a missing migration. The same step also runs `--apply-pending` (its no-op path: nothing to apply on a current stack), TEST VERIFIED on `b98c7ed`; its remediation branch is still NOT TESTED, and the production preflight needs `MIGRATION_VERIFY_DSN` |
| P2-6 | Optional review reason | `server/migrations/127_v4_external_admission_review_reason.sql` (owner pool; column + extended guard trigger), `v4ops/repository.go` + `handler.go` (`reason` accepted, stored, appended to the rejection notification), `schema.go` (column + mapping), `rls_test` (guide cannot set it) | TESTED — e2e job passed on `3b973ca`: migration 127 applied, RLS gate passed incl. "guide cannot set review_reason (127 trigger)", and the rejection e2e asserted the stored reason and the notification text with "Reason: Evidence unreadable". Whether a rejection MUST carry a reason is still an unapproved decision — the field and endpoint accept both |

### 16.2 Phase 2b — blocked on approved decisions

| WP | Needs | Blocked by |
|---|---|---|
| Credit ledger kind label (own migration, enum labels commit before use) | the vocabulary decision | D-8 (and D-1/D-4 for who pays) |
| Charge/reserve/capture/release SQL function(s) | exact lifecycle: available balance, reserved display, lot restore vs new credit, expiry after release, partial failure | D-1, D-4, D-5 (§14.4) |
| Dedupe / idempotency key column + partial unique index | what the key is and who supplies it | D-6 |
| State CHECK change (correction / resubmission states) | the approved state machine | D-6, D-15, D-16 |
| Evidence storage metadata | accepted types, size, retention, private/public access | D-7 |
| Student identity / consent columns and student RLS policy | whether a student surface exists at launch | D-3 |
| Membership / benefit tables | whether benefits exist and what they are | D-9 |

### 16.3 Commits (this slice)

| Commit | Purpose |
|---|---|
| `0fe3155` | Phase 2a: migration 126 (review trail + guard trigger), schema-guard coverage, RLS + e2e assertions |
| `a9af7e7` | P2-5: run `cmd/migrate --verify` in `model-e2e.yml` before the seed; seed restores the listing identity; RLS gate asserts a published verified partner (X-6) |
| `35bb7ef` | X-11: also set `listing_published` for the verified demo partners (103 requires it for both listing branches) |
| `dada9c2` | P2-5: the preflight step also runs `--apply-pending` (no-op path on a current stack) |
