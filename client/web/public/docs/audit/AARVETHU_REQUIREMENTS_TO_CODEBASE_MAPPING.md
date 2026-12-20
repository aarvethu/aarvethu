# AARVETHU — Requirements-to-Codebase Impact Mapping

**Module under analysis:** Guide-recorded external admissions, 500-credit purchased-credit
charge, administrative verification and post-approval student benefits.

**Task type:** Investigation and planning only. No source file, migration, route,
component, configuration or production data was changed; no package installed; no
migration, test or deployment was run.

**Audit basis:** repository working tree as read during this audit (latest dated
repository documents: 2026-12-06). Every code claim below is a direct read of the
cited file; nothing was executed, so no classification in this file is a runtime
verification.

---

## 0. Source availability (blockers recorded first)

| Requested source | Status in repository | What was used instead |
|---|---|---|
| `docs/AARVETHU_CURRENT_STATE_DISCOVERY.md` | **MISSING** — no file with this name exists under `docs/` or elsewhere | `docs/AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md` (683 lines), which is the repository's current-state discovery report (same content as `aarvethu-changes/AARVETHU_System_Investigation_Report.md`, 683 lines), plus the direct code reads listed below |
| CTO implementation brief for this module | **MISSING** — no brief / CTO document exists in the repository (file-name search across the tree) | The brief supplied in this request was treated as the requirement statement, read alongside the V4.0 specification |
| Business requirements document | **MISSING** as a separate file | `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md` (V4.0, §08/§09/§10/§11/§13/§22) is the only written requirement source. It is explicitly a **target specification, not a claim of deployed functionality** (V4 line 5) |
| V4 user-flow documentation | Present | V4 §08 (guide), §09 (~line 213, external admission verification), §11 (pricing master, line 248), §13 (SLA/score), §22 (acceptance gates, lines 432-450) |
| Architecture documentation | Present | `docs/USER_FLOWS.md`, `docs/SYSTEM_FLOWS.md`, `docs/API_CONTRACTS.md`, `docs/AUTH_AND_AUTHORIZATION.md`, `docs/RISKS.md`, `docs/db-schema.md`, `docs/server-architecture.md`, `docs/client-web-architecture.md`, `docs/mobile-architecture.md`, `docs/mobile-parity.md`, `AGENTS.md` |

**Blocker B-1 (missing discovery file).** The named `docs/AARVETHU_CURRENT_STATE_DISCOVERY.md`
does not exist. The substitute report is a read-only investigation whose own
header states "No repository, configuration or data file was modified … Nothing
was executed." It is therefore usable as an index, not as fresh evidence.

**Blocker B-2 (missing CTO brief / business requirements document).** No document
in the repository states acceptance criteria for this module beyond V4.0 and the
request text. Where the request text and V4.0 differ (charge timing, who is
charged, whether a student confirmation step exists) the difference is recorded
as an open decision in `AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` rather than
resolved here.

**Blocker B-3 (no execution).** No shell/database was available; all statements
about behaviour are static reads. No migration state in any deployed database is
claimed.

---

## 1. Evidence read in this audit (direct code reads)

| Area | Files read |
|---|---|
| Schema / migrations | `server/migrations/107_v4_batch2_ops_tables.sql` (full), `041_crm_schema.sql` (full), `115_v4_guide_billing_model.sql` (lines 292-569, 630-745 selected), `116_sponsor_campaign_enums.sql`, `103_v4_batch1_ui_completion.sql` (lines 135-204), `008_engagement.sql` / `011` / `013` / `015` / `016` / `042` / `044` (notification + RLS context, search matches), `066_growth_level_benefits.sql` (search matches), `119_v4_partner_contract_terms.sql` (search matches) |
| Go API — external admissions | `server/internal/domain/v4ops/handler.go`, `server/internal/domain/v4ops/repository.go` |
| Go API — credits / wallet | `server/internal/domain/credits/{model.go,service.go,repository.go}`, `server/internal/domain/guide/wallet_service.go` |
| Go API — guide / student link | `server/internal/domain/guide/{handler.go,kyc_handler.go,crm_service.go,repository.go}` (selected ranges) |
| Go API — mount / guard | `server/internal/router/router.go` (lines 250-335), `server/internal/platform/db/schema.go` (lines 1-120 + guard searches) |
| Go API — audit / notification conventions | search matches in `server/internal/**` (`INSERT INTO system.audit_log`, `INSERT INTO engagement.notifications`) |
| Web | `client/web/src/features/guide/tabs/{connect.tsx,wallet.tsx}`, `client/web/src/features/student/my-campus.tsx`, `client/web/src/features/support/{batch3-queues.tsx,support-area.tsx}`, `client/web/src/components/nav-config.ts`, `client/web/src/app/membership/page.tsx` (search matches) |
| Docs | `docs/AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md`, `docs/README.md`, `docs/RISKS.md`, `docs/AUTH_AND_AUTHORIZATION.md`, `AGENTS.md` (selected) |

Not read / not verified: deployed environment variables, live database schema
state, the mobile app screens for external admissions (none exist in the guide
surface; mobile is student-only), and the `docs/db-schema.md` line text for the
batch-2 tables (the migration file is the source used here).

---

## 2. Baseline — what exists today

### 2.1 Guide-to-student relationships

| Existing item | Evidence | What it does | What it does not do |
|---|---|---|---|
| `crm.access_grants` (student grants a guide access) | `041_crm_schema.sql:80-84`; `103_v4_batch1_ui_completion.sql:149-160` adds `expires_at`, `granted_by`, backfills 7-day expiry, partial index | Student-owned grant row, unique per (student, guide) | No invite; no link record for an external admission; no consent snapshot (version, timestamp, purpose) beyond `granted_at`/`expires_at` |
| 7-day assist window | `guide/repository.go:508-510` (`accessWindow = "7 days"`), `512-525` (`SetAccess` upsert, sets `expires_at = now() + 7 days`) | Guide can act on a student's profile/application while the grant is live | Does not gate external-admission submission (nothing checks it there) |
| `POST /api/student/guides/{id}/access` | `guide/handler.go:32`, `477-488`; `guide/crm_service.go:51-56` | Student toggles the grant | No notification or audit row is written by this path |
| `crm.crm_students` (guide's client list) | `041_crm_schema.sql:63-69`, `UNIQUE(guide_id, student_id)` | Ties a guide to a student, created by `crm.fn_acquire_lead` when the lead carries a guidance request (`115:542-547`) | No "select an existing student" lookup API; a guide can only see students already in their CRM |
| `crm.guide_referrals` ("Student Connect" codes) | `107_v4_batch2_ops_tables.sql:71-81`; `v4ops/repository.go:355-398`; `v4ops/handler.go:63-66` | Guide mints a `SC-…` code; `credits_reserved` defaults to 500 | **No redemption path**: no claim/join endpoint, `student_user_id` is never set by any code read; no credit is reserved or debited; RLS policy only lets the guide (or admin/support) read it (`107:149-153`), so a student cannot read it |

### 2.2 Existing student accounts and registration

| Existing item | Evidence | Notes |
|---|---|---|
| Roles `student`, `guide`, `college`, `admin`, `support`; JWT role → RLS transaction | `docs/AUTH_AND_AUTHORIZATION.md`; `docs/USER_FLOWS.md`; `server/migrations/002`/`040` referenced there | RLS is the real gate |
| Student sign-in (Google) and `/register` (mobile proof) | `docs/SYSTEM_FLOWS.md` Flow 1-2; `docs/USER_FLOWS.md` | No student wallet dependency in V4 (students start at 0 credits) |
| Students by mobile number | `platform.users` mobile columns (schema referenced in `docs/AUTH_AND_AUTHORIZATION.md`), mobile verification gate | **There is no API that resolves a student from a mobile number for a guide**; the external-admission table stores `student_mobile` as free `TEXT` with no FK (`107:101`) |

### 2.3 External admissions and evidence submission (current module)

| Existing item | Evidence | What it does |
|---|---|---|
| Table `crm.guide_external_admissions` | `107_v4_batch2_ops_tables.sql:98-109` | Columns: `id`, `guide_id` (FK `platform.users`), `student_mobile TEXT NOT NULL`, `college_name TEXT NOT NULL`, `course_label TEXT NOT NULL`, `evidence_url TEXT NOT NULL DEFAULT ''`, `status TEXT DEFAULT 'pending' CHECK (pending, verified, rejected)`, `created_at`. Index on `guide_id` only. **No** `student_user_id`, admission date, year, external reference, declaration, consent snapshot, reviewer, reviewer timestamp, credit reference, or uniqueness constraint |
| RLS | `107:118`, `161-165` | `guide_external_owner`: guide sees/edits own rows; `admin`/`support` see all. Table is `ENABLE ROW LEVEL SECURITY` only — migration 107 does **not** apply `FORCE` (contrast `115:315-316`) and `013_rls_force.sql` predates it |
| Grants | `107:167-174` | `SELECT, INSERT, UPDATE` to `aarvethu_app` |
| Guide API | `v4ops/handler.go:68-71`, `390-431`; `v4ops/repository.go:445-483`; mounted at `router.go:298-300` | `GET/POST /api/guide/external-admissions`. POST accepts JSON ≤ 8192 bytes; validates only "mobile must be 10 digits and college/course required" (`handler.go:418`); inserts with the session guide id; returns the row |
| Support/admin API | `v4ops/handler.go:437-438`, `532-561`; `v4ops/repository.go:597-639` | `GET /api/support/queues/external-admissions` (pending only, oldest first, limit 200); `POST /api/support/queues/external-admissions/{id}/review` with `{verified: bool}` → status `verified` or `rejected`, only from `pending`; no reason, reviewer, timestamp, audit, notification or credit movement |
| Web guide UI | `client/web/src/features/guide/tabs/connect.tsx:84-135`; `guide-area.tsx:23,35,55`; `nav-config.ts:86` | Form (student mobile, college name, course, evidence URL as free text) + list of own rows with status badge |
| Web support UI | `client/web/src/features/support/batch3-queues.tsx:95-130`; `support-area.tsx:18,62`; `nav-config.ts:191` | Pending queue with verify/reject buttons |
| Student UI | none | No student-facing external-admission view, confirmation, or status |
| Admin UI | none dedicated | Admin reaches the same support queue endpoint (role check accepts `admin`, `support` — `handler.go:534,547`) |
| Audit / notification | none | `v4ops` writes neither `system.audit_log` nor `engagement.notifications` (search over `server/internal/domain/v4ops`) |

### 2.4 Guide wallet and purchased credits

| Existing item | Evidence | Notes |
|---|---|---|
| Wallet + ledger + lots + legacy holds | `credits/model.go:13-57`; `credits/repository.go:17-68` | `Wallet()` reads balance, last 100 `wallet_txns`, remaining `credit_lots`, and `credit_holds` |
| Only Go-side credit writer | `credits/repository.go:72-110` (`Credit`) | Locks `crm.wallets` `FOR UPDATE`, adds balance, appends `wallet_txns`, and **only for kinds `topup` / `sponsor_topup`** creates a `crm.credit_lots` row (lines 98-109) with expiry from `pricing_master.credit_validity_days` (default 365). `credits.Service` exposes only `Wallet` and `Grant` (`credits/service.go:17-24`) — there is **no Go debit method** |
| Purchased-credit lots | `115:292-333`; RLS enabled **and forced** (`115:315-316`); backfill `115:334-365` | `crm.credit_lots(user_id, credits, remaining, source, expires_at, txn_id, created_at)`, `CHECK (remaining <= credits)`. Model comment (`credits/model.go:38-40`): signup/growth/refund credits never expire and are not lotted |
| FIFO lot consumption | `115:367-398` (`crm.fn_consume_credit_lots`) | Decrements soonest-expiring lots first |
| Lot expiry | `115:400-437` (`crm.fn_expire_credit_lots`) | Debits the wallet with an `adjustment` ledger row for lapsed lots |
| Lead debit (the only live spend path) | `115:447-551` (`crm.fn_acquire_lead`, SECURITY DEFINER) | Locks lead and wallet, checks `guide` role and actor identity (`115:454,469-471`), checks `balance < price` → `insufficient AARVETHU Credits` (`115:519-521`), writes `lead_purchase` **negative** txn, `PERFORM crm.fn_consume_credit_lots` (`115:528`), inserts `lead_acquisitions`, flips lead status. Note: the balance check is against the **whole balance**, not purchased lots |
| Wallet kinds | `041:10`; `116`; `schema.go:113-119` | `crm_wallet_kind` = topup, lead_purchase, guidance_escrow, guidance_payout, refund, adjustment, signup_bonus, contact_unlock, sponsor_topup, sponsor_click, sponsor_reserve, sponsor_release, growth_bonus. **No external-admission kind exists.** Migration `116` shows the repo rule: an enum value must be added in its own migration before any transaction uses it |
| Top-up | `guide/wallet_service.go:16-45` | Min/max 2000/10000 (or `pricing_master.min_credit_purchase`), mock gateway, then `credits.Grant(..., "topup", ...)` |
| Web wallet UI | `client/web/src/features/guide/tabs/wallet.tsx:17-130` | Balance, ledger, purchased-lot list with expiry, legacy escrow list, mock top-up form |

### 2.5 Support and administrative review surfaces

KYC queue, SLA queue, refunds (`v4ops/handler.go:46-52`), compliance, waiting list,
certificate returns (`46-62`), creatives, credit disputes (`RegisterBatch3`, around
`handler.go:430-445`), admin console (incidents, audit log, users, partners,
verification decisions — per `docs/USER_FLOWS.md` "Super Admin" table and
`docs/API_CONTRACTS.md`). No external-admission queue exists in the admin console;
the support console carries the only one.

### 2.6 Student benefits and entitlements

| Finding | Evidence |
|---|---|
| **No student membership/benefit/entitlement table, service or endpoint exists** | No `membership`/`benefit`/`entitlement` table in `server/migrations` (search); the only `benefits` column is `system.growth_levels.benefits` (college growth tiers, `066_growth_level_benefits.sql`) |
| Marketing page only | `client/web/src/app/membership/page.tsx:66-67` says "Your membership starts after a direct or external admission is verified" |
| "My Campus" view is derived from applications only | `client/web/src/features/student/my-campus.tsx:47-74` — `admitted = applications.some(a => a.status === 'confirmed')`; an external admission would not unlock it |
| V4 §14 defines membership modules (My Admission, Learning Hub, Career Hub, My Benefits, My Certificates, Career Profile, Requests, Notifications, Support) | V4 §14 |

### 2.7 Notifications and audit trail

| Existing convention | Evidence |
|---|---|
| `engagement.notifications(user_email, text, read, created_at)` | `008_engagement.sql:29-35`; RLS self-read (`011:261-263`), service inserts allowed (`016:148-151`), guide-insert policies exist (`042:48-56`, `044:45-56`) |
| Go writes notifications inline in the request transaction | `guide/repository.go:305`, `564`; `admissions/repository.go:673`; `trustscore/repository.go:138`; `admin/repository.go:582` |
| `system.audit_log` append-only; columns `user_email, role, action, resource, result` | `identity/repository.go:163,351`; `admin/repository.go:472`; `support/guides.go:320`; `trustscore`, `partners`, `admissions`, `partnerreq`; trigger-enforced append-only per `docs/AUTH_AND_AUTHORIZATION.md`/repository docs |
| `v4ops` uses neither | search over `v4ops` returned no audit/notification writes |

### 2.8 Schema guard / migration registry

| Finding | Evidence |
|---|---|
| Boot guard relation list omits batch-2 tables | `server/internal/platform/db/schema.go:26-106` (`requiredRelations`) lists no `crm.guide_external_admissions`, `crm.guide_referrals` or `crm.guide_payable_invoices`, although `v4ops` queries them |
| Migration object map has no 107 entries | `schema.go` object→migration map (around lines 380-530) has no `107_v4_batch2_ops_tables.sql` entry |
| Guard mechanics available for new work | `requiredRelations`, `requiredEnumValues` (`schema.go:113-147`), `requiredColumns` (`schema.go:149-…`), `MissingSchemaObjects`/`VerifySchema` (`schema.go:879-885`) |

---

## 3. Requirement classification

Legend — **IMPLEMENTED** (exists and matches the requirement as far as static
reading shows), **PARTIALLY IMPLEMENTED**, **NOT IMPLEMENTED**,
**IMPLEMENTED BUT REQUIRES MODIFICATION**, **DOCUMENTED ONLY** (stated in a
document, no code), **UNVERIFIED** (cannot be established statically).

| # | Requirement (source) | Classification | Evidence | Existing behaviour | Required behaviour / missing / change |
|---|---|---|---|---|---|
| R-01 | Guide **selects an existing student** (brief step 1; V4 §08 "invite own students") | **PARTIALLY IMPLEMENTED** | `guide/handler.go:33,48-54`; `041:63-69`; `v4ops/repository.go:355-398` | A guide sees only students already in `crm.crm_students` (from an acquired guidance lead); there is no student lookup by mobile/email | Needs a scoped lookup (e.g. by verified mobile) restricted to students who consent or are already linked; must not expose another guide's student or any student PII without consent (V4 §05/§08). Not built |
| R-02 | Guide **invites a new student** (brief step 1; V4 §08 "invite own students by link/QR; student registers independently") | **PARTIALLY IMPLEMENTED** | `107:71-81`; `v4ops/handler.go:63-66`; `v4ops/repository.go:389-398`; `107:149-153` | Guide mints a `SC-…` referral code with `credits_reserved = 500` (default); status stays `open` | **No claim/join endpoint or UI**; `student_user_id` is never populated; no reserved-credit movement; RLS prevents a student reading the code row; no link from the referral to a student account. Referral credits are a display field only |
| R-03 | **Student linking and consent** established (brief step 2; V4 §03 consent, §08 permission) | **PARTIALLY IMPLEMENTED** | `041:80-84`; `103:149-160`; `guide/repository.go:508-525`; `guide/handler.go:32`; `042:42-44` | Student can grant a guide a 7-day access window (`access_grants`, `expires_at`); no consent version/purpose snapshot; no event when external admission is submitted | External admissions are **not** linked to a student user row (`student_mobile` free text, `107:101`) and do not check consent or access grant. Needs: student identity on the row (or via a consent-covered lookup), a recorded consent (who, when, purpose/version), and a student-visible confirmation step if V4 §09 is adopted |
| R-04 | Guide **records an admission completed outside AARVETHU** (brief step 3; V4 §09 fields) | **PARTIALLY IMPLEMENTED** | `107:98-108`; `v4ops/handler.go:403-431`; `client/web/src/features/guide/tabs/connect.tsx:84-135` | Stores `student_mobile` (10-digit shape check only), `college_name` (free text), `course_label` (free text), `evidence_url` (free text) | Missing per V4 §09: student account reference, institution identity (master-data id or validated name), course identity, **admission year**, **admission date**, **external admission reference**, **fee receipt / admission letter** distinction, declaration. Current status is a single `pending` insert; no draft |
| R-05 | **Evidence is uploaded** (brief step 4; V4 §09 "fee receipt/admission letter", "evidence") | **PARTIALLY IMPLEMENTED** | `107:104`; `client/web/src/features/guide/tabs/connect.tsx:116` (free-text URL); contrast `guide/kyc_handler.go:57-85` (multipart → R2 pattern) | An `evidence_url` string is typed by the guide; no file is uploaded, stored, scanned, or signed by the platform | Needs a file upload path reusing the existing R2 integration and the multipart pattern used for guide KYC (owner-scoped key, private download/signed URL, content-type/size checks). Whether a URL remains an accepted alternative is a decision (see decisions file) |
| R-06 | **Exactly 500 purchased credits are charged** (brief step 5; V4 §09 "reserve 500 credits at submission, consume on approval"; V4 §11 "Own external student activation 500 credits") | **NOT IMPLEMENTED** | `v4ops/repository.go:470-483` (insert only); `v4ops/handler.go:403-431`; `credits/service.go:21-24`; `115:367-437,447-551` | Submitting writes the evidence row and nothing else. No balance check, no lot consumption, no ledger row, no receipt/reference | Needs an atomic SQL function (pattern: `crm.fn_acquire_lead`) that: checks the **purchased-lot** balance specifically (`sum(crm.credit_lots.remaining where not expired)`), locks the wallet, debits exactly 500, consumes purchased lots FIFO, appends a signed `wallet_txns` row with a new ledger kind, and records the credit reference on the submission. Bonus/free credits must not be used (the current lead path only checks total `balance` — `115:519`) |
| R-07 | **Submission enters administrative review** (brief step 6; V4 §09 "submitted → evidence review") | **IMPLEMENTED BUT REQUIRES MODIFICATION** | `107:98-108`; `v4ops/handler.go:437-438,532-561`; `v4ops/repository.go:597-639` | Row is created as `pending`; support/admin queue lists pending rows (limit 200, oldest first); review flips `pending → verified`/`rejected` | Status vocabulary is `pending/verified/rejected` in a `CHECK` — V4's `submitted → evidence review → student confirmation → approved/rejected` needs a new or extended state machine (a table constraint change, forward migration). Review records **no reviewer, no timestamp, no reason**; there is no admin-console queue entry, only the support console |
| R-08 | **Administrator approves or rejects** (brief step 7; V4 §09 "Admin verifies evidence, checks duplicates and institution identity, requests correction or rejects with reason") | **PARTIALLY IMPLEMENTED** | `v4ops/handler.go:545-561`; `v4ops/repository.go:622-639` | Admin (or support) can call the single review endpoint with `{verified: bool}`; `UPDATE … WHERE id = $1 AND status = 'pending'`; "admission not pending" if no row changed | Missing: rejection **reason**, correction state, reviewer identity/time, duplicate and institution checks, audit row, queue ordering/SLA, and the review action is exposed in the **support** console only (support queue tab shares role gate `admin`, `support`) |
| R-09 | **Eligible benefits activate after approval** (brief step 8; V4 §09 "Approved … activates membership", §14) | **NOT IMPLEMENTED** (V4: **DOCUMENTED ONLY**) | No membership/benefit tables in `server/migrations`; `client/web/src/app/membership/page.tsx:66-67`; `client/web/src/features/student/my-campus.tsx:47-74` | Nothing is activated on approval; "My Campus" unlocks only when an `admissions.applications` row is `confirmed` | Needs a membership/benefit model and an activation hook on approval only. Must not be activated before approval and must not be faked by inserting an application row |
| R-10 | **Student independently confirms** (V4 §09; not in the brief text) | **NOT IMPLEMENTED** | No student-facing endpoint or UI for external admissions | Student cannot see or confirm any guide-submitted external admission | Add student confirmation step if V4 §09 is adopted (decision D-3); RLS currently hides the row from the student (`107:161-165`) |
| R-11 | **Duplicate-submission protection** (brief; V4 §09 "checks duplicates") | **NOT IMPLEMENTED** | `107:98-109` (only index on `guide_id`); `v4ops/repository.go:470-483` (plain INSERT) | Same guide can submit identical rows any number of times; no uniqueness, no idempotency key, no dedupe in code | Needs dedupe rule (student + institution + course + year, or idempotency key) and a DB-level guard (partial unique index) plus a pre-check. Rule itself is a decision (D-6) |
| R-12 | **Separation from the normal admission process** (brief §4; V4 §09 "no platform application, seat booking, fee receipt, admission payment, refund or college-issued admission number") | **IMPLEMENTED** (structurally separate today; must be kept by any change) | `107:98-109` (separate table, no FK to `admissions.applications` / `catalog.courses`); `v4ops` never touches `admissions.*` or `catalog.*` (search over the package) | The external-admission path creates no application, consumes no seat, writes no payment/settlement/invoice, creates no `crm` lead purchase | Must stay that way. Guard added in the impact analysis (see that document §2): no `admissions.Service`/`PaymentService` calls, no seat SQL, no `fn_acquire_lead`, no application status mutation |
| R-13 | **Notifications and audit** for external admissions (brief; V4 §18/§19) | **NOT IMPLEMENTED** | `v4ops` has no audit/notification writes (search); conventions at `008:29-35`, `identity/repository.go:163`, `guide/repository.go:305` | Nothing is sent to guide, student or reviewer; nothing in `system.audit_log` | Add `engagement.notifications` inserts (student + guide) and one `system.audit_log` row per state change, inside the same transaction |
| R-14 | **Status vocabulary / naming** | **IMPLEMENTED BUT REQUIRES MODIFICATION** | `107:105-106` (`pending`, `verified`, `rejected`); UI labels `connect.tsx:129`, `batch3-queues.tsx` | UI and API call an approved record "verified" | Align API/UI with the final state model (V4 uses "approved"/"rejected"; brief says "approved or rejected"). Renaming an enum-like CHECK value is a forward migration (D-8) |
| R-15 | **"AARVETHU-sourced external admission is free; guide's own external student costs 500"** (V4 §09, §11) | **DOCUMENTED ONLY** | V4 §11 line 263; V4 §09 line 213 | No source field exists on the row (`107:98-109`), so no distinction can be made | Needs a source/attribution field (lead id / referral id / own student) if V4 §11 is adopted; the brief says "exactly 500" with no exception — **decision D-1** |
| R-16 | **College seats, fees, settlement untouched** (brief §4) | **IMPLEMENTED** (no code path touches them) | `v4ops/repository.go` (external admission SQL touches only `crm.guide_external_admissions`) | No side effects | Keep; add test pinning that no `admissions.*`/`catalog.*` row changes |
| R-17 | **Schema guard registration** for the tables this module uses | **IMPLEMENTED BUT REQUIRES MODIFICATION** | `server/internal/platform/db/schema.go:26-106` (no `crm.guide_external_admissions`), object→migration map (no 107 entry) | The boot guard and `--verify` pending detection do not know batch-2 objects | Add the table (and any new column/function/enum) to `requiredRelations` / `requiredColumns` / `requiredEnumValues` and the migration map (a code change, not a schema change) |
| R-18 | **Mobile parity** for this module | **UNVERIFIED / NOT IMPLEMENTED** | `client/mobile` is student-only (`docs/mobile-architecture.md`, `docs/mobile-parity.md`); no external-admission code in `client/mobile` | Not present | Decide whether student confirmation/benefit visibility needs mobile at launch (decision D-10) |

### 3.1 Classification summary

| Classification | Requirements |
|---|---|
| IMPLEMENTED | R-12, R-16 |
| IMPLEMENTED BUT REQUIRES MODIFICATION | R-07, R-14, R-17 |
| PARTIALLY IMPLEMENTED | R-01, R-02, R-03, R-04, R-05, R-08 |
| NOT IMPLEMENTED | R-06, R-09, R-10, R-11, R-13, R-18 |
| DOCUMENTED ONLY | R-15 (and the membership half of R-09) |
| UNVERIFIED | R-18 (mobile) |

---

## 4. What exists, what is proposed — clear separation

**Existing (read in code):** the `crm.guide_external_admissions` table and its
guide/support API, the guide "External admissions" tab, the support
"External admissions" queue, the credits ledger/lot/FIFO consume and expiry
functions, the wallet read model and top-up, access grants, CRM students,
referral-code minting, notifications and audit conventions, the schema guard.

**Proposed (not in code):** student linking to an external admission, consent
recorded on the submission, file evidence storage, the 500-credit charge with
purchased-lot semantics and refund/release, the review state machine with
reasons and reviewer identity, student confirmation, membership and benefits
activation, notifications/audit for the module, duplicate protection, and the
schema-guard registration.

**Deliberately not decided here:** credit price beyond V4's stated 500, refund
rules, benefit catalogue, evidence retention, review SLA, whether a URL is
acceptable evidence. These are in the unresolved-decisions document.
