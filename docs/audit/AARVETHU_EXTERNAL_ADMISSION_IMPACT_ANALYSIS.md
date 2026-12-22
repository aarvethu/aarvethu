# AARVETHU — External Admission Impact Analysis

**Module:** guide-recorded external admissions → 500-credit purchased-credit
charge → administrative review → post-approval student benefits.

**Task type:** planning and analysis only. No source file, migration, route,
component, config or data was changed; nothing was built, migrated, tested or
deployed.

**Basis:** direct reads of `server/migrations/107_v4_batch2_ops_tables.sql`,
`041_crm_schema.sql`, `115_v4_guide_billing_model.sql`, `116_sponsor_campaign_enums.sql`,
`103_v4_batch1_ui_completion.sql`, `server/internal/domain/v4ops/*`,
`server/internal/domain/credits/*`, `server/internal/domain/guide/*`,
`server/internal/router/router.go`, `server/internal/platform/db/schema.go`,
`client/web/src/features/{guide/tabs/connect.tsx, guide/tabs/wallet.tsx,
student/my-campus.tsx, support/batch3-queues.tsx, support/support-area.tsx}`,
`client/web/src/app/membership/page.tsx`, `client/web/src/components/nav-config.ts`,
and the V4.0 specification (`aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md` §08–§14, §22).
Missing source documents are recorded in the mapping file (§0).

---

## 1. Intended workflow trace (brief steps 1-8)

For each step: **today**, **gap**, **transitions / failure states**,
**permission boundary**, **duplicate risk**.

### Step 1 — Guide selects an existing student or invites a new student

| Aspect | Finding |
|---|---|
| Today | A guide's only student list is `crm.crm_students`, populated by `crm.fn_acquire_lead` when a guidance lead is acquired (`115:542-547`). Invitations are `crm.guide_referrals` codes created by `POST /api/guide/referrals` (`v4ops/handler.go:63-66`; `v4ops/repository.go:389-398`); `credits_reserved` defaults to 500 (`107:76`). No other referral code is ever consumed or claimed. |
| Gap | No student lookup by mobile/email for a guide; no invite/claim endpoint; `guide_referrals.student_user_id` is never written; referral RLS (`107:149-153`) lets only the guide/admin/support read the row, so a student cannot redeem the code. A guide can therefore only record an external admission for an arbitrary typed mobile number, with no proof the student consented or even exists. |
| Failure states today | Typing a mobile that belongs to no account succeeds silently; a referral code can be minted without limit and with no balance check. |
| Permission boundary | Guide role required (`v4ops/handler.go:405`); RLS restricts rows to `guide_id = current_user_id` or admin/support (`107:161-165`). |
| Duplicate risk | Unlimited identical referral codes created by repeated POST; identical external submissions for the same mobile/college accepted repeatedly (no unique constraint, `107:98-109`). |
| Decision needed | Whether the invited student must already have an account (V4 §09 says yes) and whether the 500-credit reservation is made at invite time or at submit time (V4 §08 says referral codes reserve credits; see decisions D-2, D-5). |

### Step 2 — Student linking and consent are established

| Aspect | Finding |
|---|---|
| Today | `crm.access_grants` (student-granted, with `expires_at` added by `103:149-160`) and its student toggle `POST /api/student/guides/{id}/access` (`guide/handler.go:32,477-488`; `guide/repository.go:512-525`, 7-day window at `508-510`). Nothing in the external-admission path reads it. |
| Gap | The external-admission row has no `student_user_id` (only `student_mobile TEXT`, `107:101`). No consent record (purpose, version, timestamp) and no student confirmation step (V4 §09 b). No notification to the student. |
| Failure states | A guide can submit evidence against a mobile with no linked student and no consent. If the mobile later changes owner or a second account uses the same mobile, the record cannot be reliably attributed. |
| Permission boundary | Access grants are owned by the student (RLS `grants_student_own`, `042:42`); the guide's 7-day window is a time-limited acting permission, not a consent to a charge. Note the charge is to the **guide's** wallet, not the student's (V4 §09), so this is a consent-to-process question, not a consent-to-charge one. |
| Duplicate risk | No unique linkage; a student could be linked to the same admission through several rows. |
| Reuse opportunity | `crm.access_grants` already expresses "student permits guide"; a consent/confirmation step for external admissions can be modelled on the same pattern (student-owned row) or by adding a student confirmation state to the submission itself. |

### Step 3 — Guide records an admission completed outside AARVETHU

| Aspect | Finding |
|---|---|
| Today | `POST /api/guide/external-admissions` with JSON `{student_mobile, college_name, course_label, evidence_url}` (`v4ops/handler.go:403-431`; `v4ops/repository.go:470-483`; web form `connect.tsx:112-120`). Validated fields: mobile 10 digits, college/course non-empty (`handler.go:418`); body ≤ 8192 bytes. Inserted with `status = 'pending'`. |
| Gap | `college_name` and `course_label` are free text with no link to `catalog.colleges` / `catalog.courses` (the master data exists); no admission year, admission date, external admission reference, fee-receipt vs admission-letter distinction, or guide declaration (V4 §09 a). No draft state. No maximum lengths or content checks beyond non-empty. |
| Failure states | Any string is accepted as an institution; no way to audit whether a college is a partner, an information listing or unknown. |
| Permission boundary | Handler gates on `guide` role (`handler.go:405`); RLS on the table; no check of guide verification status (a fresh/unverified guide can submit — whether that is allowed is a decision, D-11). |
| Duplicate risk | No dedupe; repeating the POST produces multiple rows. No idempotency key in the request. |

### Step 4 — Evidence is uploaded

| Aspect | Finding |
|---|---|
| Today | A free-text `evidence_url` (`107:104`; `connect.tsx:116`). There is no file upload, no storage object, no signed URL, no content-type/size limit, no malware scan. |
| Gap | The existing platform pattern is multipart upload → R2 → row, used for KYC (`guide/kyc_handler.go:57-85`, `128-135`; student KYC uses the same pattern per `docs/USER_FLOWS.md`). The external-admission module does not use it. `evidence_url` may point anywhere; a reviewer opening it leaves the platform, and the URL may rot or be attacker-controlled. |
| Failure states | Blank URL is accepted (`NOT NULL DEFAULT ''`, `107:104`); the guide can submit with no evidence at all. |
| Permission boundary | Evidence would be private per V4 §19 (private signed file URLs, encryption). Today no file permissions exist to reason about. |
| Duplicate risk | None today; a file-upload path would need to be tied to the submission row so two rows cannot share/replace one object silently. |
| Decision needed | Whether an external URL remains acceptable or file upload is mandatory; evidence retention period (D-7, D-9). |

### Step 5 — Exactly 500 purchased credits are charged

| Aspect | Finding |
|---|---|
| Today | **Nothing is charged.** Create inserts the row only (`v4ops/repository.go:471-482`). The credits package exposes only `Wallet` and `Grant` (`credits/service.go:17-24`); every debit in the system is inside a SECURITY DEFINER SQL function — the only live one is `crm.fn_acquire_lead` (`115:447-551`), which is lead pricing, not this module. `crm.guide_referrals.credits_reserved` is stored as a number and never translated into a ledger movement. |
| Critical constraint from existing code | The purchased/free distinction is held by `crm.credit_lots` (`115:298-333`): only `topup` and `sponsor_topup` create lots (`credits/repository.go:98-109`); signup/growth/refund credits never expire and are not lotted (`credits/model.go:38-40`). `crm.fn_acquire_lead` tests **total** `crm.wallets.balance` (`115:519-521`) and only afterwards calls `fn_consume_credit_lots` (`115:528`). Therefore a naive "balance ≥ 500" check would allow bonus/free credits to pay for an "exactly 500 **purchased** credits" charge. The new charge must check `SUM(credit_lots.remaining)` (unexpired, `expires_at > now()`), not the wallet balance. |
| Wallet-kind constraint | `crm_wallet_kind` (`041:10`, extended by `050`/`056`/`116`; guard list at `schema.go:113-119`) has no external-admission kind. PostgreSQL cannot add an enum label and use it in the same transaction — migration `116` exists precisely because of that rule. So a new ledger kind needs its own migration file before the function that writes it. |
| Failure states to define | Insufficient purchased credits; concurrent double submit; submission rejected after charge; refund on rejection; transfer between guide and student; currency mix-up (`1 Credit = ₹1` per V4 §11). |
| Transaction safety recommendation | One SECURITY DEFINER function per operation, all inside the request transaction (like `fn_acquire_lead`): (a) lock the submission row `FOR UPDATE` and require a pre-charge state, (b) lock the guide wallet `FOR UPDATE`, (c) compute purchased-lot remaining and fail cleanly if < 500, (d) debit wallet, insert a signed `wallet_txns` row keyed to the submission id, (e) consume lots FIFO via `fn_consume_credit_lots`, (f) write the new submission state. `fn_acquire_lead`'s pattern of `RAISE EXCEPTION … USING ERRCODE` for "insufficient"/"not available" (`115:519-521`, `483`, `489`) is the house style. |
| Permission boundary | The function must enforce `app.current_user_role = 'guide'` and actor = guide id, as `fn_acquire_lead` does (`115:469-471`). |
| Duplicate risk | Needs both an idempotency key (client-supplied request id) and a DB-level unique guard on an active submission per (student, institution, course, year) or per guide+student+draft — and the ledger row must carry the submission id so a second attempt can be detected and refunded/rejected rather than charging twice (D-4, D-6). |

### Step 6 — Submission enters administrative review

| Aspect | Finding |
|---|---|
| Today | Created as `pending`; support queue lists pending rows `ORDER BY created_at ASC LIMIT 200` (`v4ops/repository.go:597-620`); endpoint `GET /api/support/queues/external-admissions` (`v4ops/handler.go:437,532-543`). |
| Gap | No admin console tab for it (only the support console tab `external` — `nav-config.ts:191`, `support-area.tsx:18,62`); the role gate accepts both `admin` and `support` (`handler.go:534`), so "administrative review" is currently a support queue; no reviewer assignment, no SLA, no audit row, no notification, no correction state (V4 §09 c: "requests correction or rejects with reason"). |
| Failure states | `LIMIT 200` truncates silently; a review of a row that changed state returns "admission not pending" (`v4ops/repository.go:635-637`). Status vocabulary `pending/verified/rejected` (`107:105-106`) does not allow intermediate evidence-review or student-confirmation states. |
| Permission boundary | `require(..., "admin", "support")` — the only distinction is role, no `requireSuperAdmin`, no separation of duties (money is not moved, so that is acceptable for review, but not for a credit reversal if one is added). |

### Step 7 — Administrator approves or rejects

| Aspect | Finding |
|---|---|
| Today | `POST /api/support/queues/external-admissions/{id}/review` `{verified: bool}` (`v4ops/handler.go:545-561`); `UPDATE … SET status = $2 WHERE id = $1 AND status = 'pending'` (`v4ops/repository.go:622-639`). **No reason, no reviewer id, no timestamp column, no audit row, no notification, no student confirmation, no benefit activation, no credit capture or release.** |
| Gap | Everything except the binary flip. V4 §09 requires: admin verifies evidence, checks duplicates and institution identity, requests correction or rejects with reason; states submitted → evidence review → student confirmation → approved/rejected; approved creates a verified external admission record (not a fabricated college admission number) and activates membership. |
| Failure states | A rejected row can never be corrected and resubmitted under the same id (only a new row); no record of who decided; the guide is never told; the student never sees it. |
| Permission boundary | Same endpoint is shared by support and admin; if credit capture/release is added there, consider whether support may move money or only recommend (V4 §18: support proposes, finance/Super Admin approves). |

### Step 8 — Eligible benefits activate after approval

| Aspect | Finding |
|---|---|
| Today | **No membership/benefit model exists.** No `membership`, `benefit`, `entitlement` or coupon/alias tables in `server/migrations`; the only `benefits` column is `system.growth_levels.benefits` for college growth tiers (`066_growth_level_benefits.sql`). The `/membership` page is marketing copy (`client/web/src/app/membership/page.tsx:66-67`); "My Campus" checks `applications.status === 'confirmed'` (`client/web/src/features/student/my-campus.tsx:48,63-71`). |
| Gap | V4 §09 d: approved external admission "activates membership" (V4 §14: permanent Student ID, membership credential, public-safe coupon alias, modules My Admission / Learning Hub / Career Hub / My Benefits / My Certificates / Career Profile / Requests / Notifications / Support). None exists. |
| Failure modes to avoid | Activating benefits on submission rather than on approval; activating on a support queue **reject** path by accident; unlocking "My Campus" by inserting a fake `admissions.applications` row (see §2); activating twice on repeated approval calls (needs idempotent activation). |
| Permission boundary | Student sees only their own membership; colleges never see it (except where V4 permits). |

---

## 2. Separation from the normal admission process (brief §4)

| Must not happen | Today's status | Existing code that could accidentally cause it | Guard for the implementation |
|---|---|---|---|
| Create a fabricated college application | Safe — external-admission code touches only `crm.guide_external_admissions` (`v4ops/repository.go` search; `router.go:296-300`) | Calling `admissions.Service` / `PaymentService` from the new flow, or "helpfully" creating an application row so `my-campus.tsx:48` unlocks | No writes to `admissions.*` in the module; benefits read the external-admission record directly |
| Consume college seats | Safe | Calling `catalog` seat decrement (`UPDATE … seats_remaining`) or `fn_acquire_lead` | No `catalog.*` writes; test pins row counts |
| Generate college settlement or payout entries | Safe | Writing `catalog.college_earnings` / `college_payouts` / `college_invoices` | No billing calls; the only money movement is the guide's `crm` wallet |
| Trigger application-fee or admission-fee transactions | Safe | Reusing `admissions/payment_service.go` (`MOCK_TXN`) for the 500 charge | Charge only through the new `crm` ledger function; exact 500, not a gateway payment |
| Charge promotional or welcome credits as purchased credits | **Latent risk** | `crm.fn_acquire_lead` checks total wallet balance (`115:519`), while only `credit_lots` holds purchased credits (`115:298-333`; `credits/repository.go:98-109`; `credits/model.go:38-40`). Any new code copying that check would let bonus credits pay | Check `SUM(credit_lots.remaining)` (unexpired) and refuse if < 500; consume only lots; never create a lot from the charge |
| Charge the same submission twice | **Latent risk** | No unique constraint or idempotency (`107:98-109`; `v4ops/repository.go:470-483`); HTTP retry or double-click would insert two rows | Idempotency key + unique guard + charge tied to the submission id and a pre-charge state, all inside one transaction |
| Activate benefits before approval | **Latent risk** | `my-campus.tsx:48` derives access from `applications` status; nothing in `v4ops` sets membership | Activate only from the approved transition; add a test that a pending/rejected row unlocks nothing |
| Treat a guide referral's `credits_reserved` as a charge | Latent | `guide_referrals.credits_reserved` defaults to 500 (`107:76`) and is displayed (`connect.tsx:43`) but never debited | Decide whether the referral reservation and the external-admission charge share a lifecycle (D-2); do not debit `guide_referrals` through a second path |

**Existing implementation verdict:** the external-admission module is separate
today by accident of scope (its repository never talks to another domain), and
nothing in the current code paths causes any of the forbidden effects. Every
forbidden effect would come from the **new** code's wiring, so the guards above
belong in the implementation checklist and in tests, not in a refactor of the
existing admission process.

---

## 3. Technical impact by layer

### 3.1 Database schema and migrations

Migrations are strictly append-only and never edited once applied (`AGENTS.md`
§0.0 / §3.10). The existing table `crm.guide_external_admissions` is defined in
`107_v4_batch2_ops_tables.sql:98-109` — it must **not** be edited. All changes
are new forward migrations (next free number is 124; verified by listing
`server/migrations/11*.sql` — highest seen 119, with 105/106/120-123 referenced
elsewhere in docs; re-check the directory before numbering).

Planned schema shape (subject to the decisions file):

| Change | Where | Notes |
|---|---|---|
| Add columns to `crm.guide_external_admissions`: `student_user_id` (nullable FK `platform.users`), `institution_id` (nullable FK `catalog.colleges`), `admission_year`, `admission_date`, `external_reference`, `declaration_accepted_at`, `submitted_at`, `reviewed_by` / `reviewed_at`, `review_reason`, `decided_by` / `decided_at`, `credit_txn_id`, `idempotency_key`, `updated_at` | New migration, `ALTER TABLE … ADD COLUMN IF NOT EXISTS` | `requiredColumns` in `schema.go` must gain every column added (that map exists exactly for this — `schema.go:149-…`) |
| State CHECK constraint change | New migration | `drop constraint … add constraint …` for the new state vocabulary (cannot edit 107). Keep old values if existing rows may hold them, or add a status mapping migration with data repair (see `db/data_repairs.go` registry for the pattern) |
| Replace or extend `evidence_url` with stored evidence object key(s) | New migration (add `evidence_key`, keep `evidence_url` for URL submissions if accepted) | Existing rows keep their URL value |
| Partial unique index for duplicate protection | New migration | Predicate must reflect the decided dedupe rule (D-6); the current table has only `idx_guide_external_guide` (`107:109`) |
| `FORCE ROW LEVEL SECURITY` on `crm.guide_external_admissions` | New migration | Migration 107 only enables RLS (`107:118`); the repo convention is ENABLE + FORCE (`115:315-316`), and `013_rls_force.sql` predates the table |
| New RLS policy for the student to read/confirm their own record | New migration | Existing policy `guide_external_owner` (`107:161-165`) does not include a student branch |
| New membership/benefit tables (if R-09 is implemented) | New migration(s) — schema design is a decision (D-9) | No such tables exist; do not invent a benefit catalogue |
| New wallet ledger kind(s) | Its **own** migration, before the function that writes it (precedent: `116`) | `crm_wallet_kind` addition, guard list `schema.go:113-119` updated |
| New SECURITY DEFINER functions (charge/reserve/consume/release, and activation if needed) | New migration(s) | Owned by `neondb_owner`, `REVOKE ALL … FROM PUBLIC`, `GRANT EXECUTE … TO aarvethu_app` — exact pattern at `115:693-728` |
| Register the new objects in the startup schema guard | `schema.go` (`requiredRelations`, `requiredColumns`, `requiredEnumValues`, migration map) — code, not SQL | Today the guard does **not** list `crm.guide_external_admissions` (verified: `schema.go:26-106`), nor the 107 migration, so boot would not warn if the table is missing. This is an existing gap the implementation should close |

Reuse decision: **extend `crm.guide_external_admissions` in place** rather than
create a second external-admission table. Reason: the guide and support UI and
API already read/write it (`v4ops/repository.go:445-483, 597-639`); a second
table would duplicate the queue and create a drift surface (R-07/R-08 class
issue). A student-linking join table is only needed if one submission may be
shared or re-submitted — decide under D-6.

### 3.2 Go routes and middleware

| Route | Today | Impact |
|---|---|---|
| `GET/POST /api/guide/external-admissions` | `v4ops/handler.go:68-71`, mounted `router.go:296-300` | Extend the POST body (new fields, idempotency header); keep path for compatibility (`docs/API_CONTRACTS.md` rule 1: one change, all consumers). Handler `require(w,r,"guide")` stays; add guide-verification check if decided (D-11) |
| `GET /api/support/queues/external-admissions`, `POST …/{id}/review` | `v4ops/handler.go:437-438, 532-561` | Extend review body with `{approved, reason}` (keep `verified` accepted during transition, or version — D-8); role gate stays `admin`,`support`; no credit movement in the handler itself (all SQL) |
| Admin console | No admin-specific route | Reuse the same endpoint with the `admin` role, or add an admin route alias; a new admin console tab is UI-only if the endpoint is reused |
| Student confirmation / membership reads | None | New routes under `/api/student/*` (student role) — e.g. list own external admissions, confirm, membership read. Follow the `student.Handler` family mount at `router.go:199` or the `v4ops` mount; either way the handler does `identity(w,r,"student")` as `guide` does (`guide/handler.go:92-108`) |
| Evidence upload | None | Either a multipart route on the same `/api/guide/external-admissions/{id}/evidence` (pattern `guide/kyc_handler.go:57-85`) or presign + object key. Note the global body limit is 10 MB (`docs/SYSTEM_FLOWS.md`); KYC uses the 12 MB override — a new upload route needs its own limit if > 10 MB |
| Mount | `v4ops` is mounted directly on `/api` (`router.go:296-300`) so auth, CSRF, rate limit and RLS middleware apply | No extra middleware needed; CSRF is enforced for cookie clients (mobile bearer skips it) |

No route conflicts were found: `/api/guide/external-admissions` is not declared
in the `guide` domain's `Routes` (`guide/handler.go:27-90`), which mounts
`/guide/leads…`, etc., and the `v4ops` routes are registered after it on the
same `/api` router — chi resolves static paths, so both coexist (as they do
today).

### 3.3 Services and repositories

- `v4ops.Handler` has no service layer; the handler calls `Repository`
  directly (`v4ops/handler.go:37-42`). For credit movement, decide whether to
  keep that (add a thin service that takes the `credits` dependency) or add
  methods on the existing repository. No `credits` instance is wired into
  `v4ops` today (`router.go:298`).
- `credits.Service` has only `Wallet` and `Grant` (`credits/service.go:17-24`);
  a Go-level debit is deliberately absent, and the package comment says nothing
  else may write `crm.wallets`/`wallet_txns` (`credits/model.go:9-10`). The new
  charge will be a SQL function — the same exception `fn_acquire_lead` already
  is — so the package comment is already slightly inaccurate (`115:516-529`
  writes both tables from SQL). Either way, do not write a second Go mutator.
- `guide.Service` is not used by the external-admission path
  (`v4ops` is self-contained).

### 3.4 Credit accounting and transaction safety (detail)

1. **Balance check must be lot-based.** `SELECT COALESCE(SUM(remaining),0) FROM crm.credit_lots WHERE user_id = $1 AND remaining > 0 AND (expires_at IS NULL OR expires_at > now())`. Compare with 500 (`V4 §11`), fail with a stable error code (`ERRCODE P0001` as `fn_acquire_lead` does at `115:520`).
2. **One transaction.** The middleware already opens one transaction per request and commits on 2xx/3xx (`docs/SYSTEM_FLOWS.md`); the handler must not open its own connection (RLS bypass risk).
3. **Charge timing.** Brief says charge at submission; V4 §09 says reserve at submission, consume on approval, release on rejection/withdrawal before approval. These are different ledger designs. If the brief wins: one `wallet_txns` debit row at submit, one `refund`/`release` credit on rejection. If V4 wins: a reserve step (wallet debit) plus a consume/release step (ledger distinguishing reserved vs captured). This is the single biggest design decision (D-1) — it changes columns, kinds and tests.
4. **Idempotency.** Require an idempotency key (body field or `Idempotency-Key` header) stored on the row with a unique index; a retried submit returns the existing row rather than charging again. Also guard the state machine: the charge step only runs from the pre-charge state, inside `SELECT … FOR UPDATE` of the submission row.
5. **No lot creation on charge**, so purchased-credit expiry (`fn_expire_credit_lots`, `115:400-437`) continues to work unchanged; a later refund must decide whether the restored credits return to the original lots (original expiry) or become new un-lotted credits (D-5).
6. **Ledger reference.** `wallet_txns(ref_type, ref_id, note)` exists (`041:23-27`); write `ref_type = 'external_admission'`, `ref_id = submission.id` so statements reconcile. Do not write an invoice (`catalog.college_invoices` is college billing, a different party).
7. **Enum in a separate migration.** New `crm_wallet_kind` values must be added in an earlier migration than the function using them (the `116` comment states this rule explicitly).

### 3.5 Web frontend and role-based navigation

| Surface | Today | Impact |
|---|---|---|
| Guide tab `connect.tsx` (`ExternalAdmissionsTab`) | Free-text form + status list (`84-135`); nav entry `nav-config.ts:86`; guide-area tab map `guide-area.tsx:23,55` | Extend form fields (student picker/invite, institution/course pickers or validated text, year/date, reference, declaration checkbox); add credit-cost display and post-charge status; show rejection reason; add confirm/invite step; use the existing student-card/badge kit (`StudentCard`, `Badge`) |
| Guide wallet tab (`wallet.tsx`) | Balance, ledger, lots, legacy escrow, top-up (`17-130`) | Purchased-credit availability must be visible where the 500 charge is shown (lots list already exists, `61-81`); no new "wallet kind" label work needed beyond a friendly string for the new kind |
| Support console | `batch3-queues.tsx:95-130` ExternalQueuePanel; `support-area.tsx:18,62` | Add reason field, reviewer display, and possibly a confirmation-state filter; the same panel can serve admin |
| Admin console | No external-admission tab (`nav-config.ts` admin tabs, `admin-area.tsx`) | Add a tab only if admin needs a separate view; otherwise the support queue's `admin` role gate already permits admin use — a UI decision, not an API one |
| Student area | Nothing; `/membership` is marketing (`membership/page.tsx:66-67`); `my-campus.tsx:48` unlocks from `applications` only | New student view for confirmation/status and — if R-09 is built — membership/benefits. **Do not** make `my-campus.tsx` pretend a confirmed application exists; read the external-admission record instead |
| API client typings | `client/web/src/lib/api-client.ts` + per-feature hooks (`features/guide/hooks.ts`, `features/support/hooks.ts`) | Every new DTO field/route must be updated in the same change (contract rule, `docs/API_CONTRACTS.md` §Contract rules 1-2) |
| Mobile (`client/mobile`) | Student-only, no external-admission screen | No change at launch unless the student confirmation/benefits view must be on the phone (D-10). The mobile transport speaks the same router (`docs/mobile-parity.md`) |

### 3.6 File storage and evidence security

- No evidence storage exists. Reuse `server/internal/integration/r2/service.go`
  (SigV4 Put + PresignGet) and the guide-KYC multipart pattern
  (`guide/kyc_handler.go:57-85`; `guide/kyc_service.go:46+`).
- Follow `docs/RISKS.md` and V4 §19: encryption at rest/transit, private signed
  URLs, malware scanning, least privilege, content-type and size checks, and a
  retention/deletion rule (to be decided, D-7).
- Do not expose the evidence object publicly: the support queue and admin are
  the only readers today; the student reads their own record after consent.
- The existing free-text `evidence_url` is an untrusted link — keep it as a
  legacy field but do not render it as trusted evidence without a "opens
  external site" treatment, and do not let the new flow depend on it alone.

### 3.7 Notifications and audit logging

- Notifications: `engagement.notifications(user_email, text)` (`008:29-35`);
  inline inserts inside the transaction (`guide/repository.go:305,564`;
  `admissions/repository.go:673`). Add: guide notified on decision; student
  notified on submission (after consent) and on decision; reviewer has the
  queue. Realtime publish `PublishAfterCommit` (pattern `guide/crm_service.go:35-38`)
  can notify the bells (`notif:*` topics).
- Audit: `system.audit_log(user_email, role, action, resource, result)`
  (`identity/repository.go:163,351`; `admin/repository.go:472`;
  `support/guides.go:320`). Add one row for submit, one per review decision
  (with reason), one for the credit debit/capture/release, one for benefit
  activation. No sensitive payload (V4 §18).
- Today none of these are written by `v4ops` (search over the package).

### 3.8 Permissions and RLS

- Guide: own rows only (`107:161-165`); keep.
- Support/admin: can read/update all rows today. If support may only
  "recommend" and admin decides (V4 §18), that is a handler-level split, not an
  RLS change (both roles pass the policy).
- Student: **no policy yet** — a student cannot read any row even if
  `student_user_id` is added. New policy needed, student-owned, plus a
  `WITH CHECK` on confirmation.
- Missing `FORCE ROW LEVEL SECURITY` (`107:118` vs `115:315-316`) — fix in a
  forward migration.
- Boot guard (`schema.go`) does not track the table — fix in code (§3.1).

### 3.9 Tests, deployment, monitoring

- **Go unit tests**: the existing suites are per-domain (`server/internal/domain/*/*_test.go`),
  plus `internal/e2e/commercial_model_e2e_test.go` for the money model. New
  tests: repository/state-transition tests for `v4ops` (there is no `v4ops`
  test file today) and SQL-function tests if a `rls_test`-style or
  `internal/e2e` harness is extended. Note the Go test suite is run by
  `make verify`/`verify.yml`; nothing was run in this audit.
- **RLS tests**: manual (`cmd/rls_test`, per `docs/RISKS.md` R-09) — add cases
  for the new policy and the FORCE change to the manual checklist.
- **Web tests**: `client/web` has test files but **no runner** (`docs/RISKS.md`
  R-05) — do not rely on them as the gate; the verification is the Go suite
  plus manual/CI checks.
- **Deployment**: migrations are manual and never run at deploy time
  (`docs/DEPLOYMENT.md` §5); the new migration(s) must be applied before the
  binary ships, and the schema guard should learn the objects so a drift is
  loud at boot (`schema.go`).
- **Monitoring**: incidents already capture 5xx generically
  (`docs/SYSTEM_FLOWS.md` Flow 7); add audit-based reconciliation (charged
  submissions without an outcome; approved submissions without activation).

---

## 4. Reuse / modify / build

| Reuse as is | Modify (extend) | Build new |
|---|---|---|
| R2 integration (`integration/r2/service.go`), multipart KYC pattern; guide-KYC upload handler shape; `engagement.notifications`; `system.audit_log`; `crm.wallets`/`wallet_txns`/`credit_lots` tables and `fn_consume_credit_lots`/`fn_expire_credit_lots`; the mock payment gateway for **top-ups only**; guide/support web tab structures; `access_grants` 7-day consent; `crm.crm_students`; boot-guard framework (`schema.go`) | `crm.guide_external_admissions` (columns, state CHECK, indexes, FORCE + student policy); `v4ops/handler.go` + `repository.go` (request validation, review reason/state, audit/notify); `guide connect.tsx` ExternalAdmissionsTab; `support batch3-queues.tsx`; `nav-config.ts` (if tab changes); `schema.go` (object registry); `docs/*` (same-session doc rule) | Membership/benefit model + activation (if R-09 is in scope); student confirmation endpoint/UI (R-10); evidence upload route; the purchased-credit charge SQL function + enum kind migration; idempotency/duplicate guard; notifications/audit calls for this module |

---

## 5. Regression-risk notes and recommended order

Full order and test gates are in `AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md`.
The order that minimises regression risk:

1. Decide the open business questions (charge timing/price/refund, consent,
   evidence retention, benefit scope).
2. Forward migrations that only **add** nullable columns/indexes and the enum
   kind (no behaviour change; safe to apply before any code ships).
3. New SQL function(s) + tests against a disposable DB.
4. API changes behind the existing routes (accept the new fields without
   requiring them first; keep `verified` accepted alongside `approved`).
5. UI changes.
6. Membership/benefits activation last — it has no existing behaviour to
   regress, and it depends on the state machine being settled.
7. Schema-guard registration and docs in the same change as the code.

Nothing in this analysis was executed; the only evidence is the files cited.
Open decisions are listed in `AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md`.

---

> **Superseded 2026-12-31 (ADR-0003).** D-5 (refund expiry floor), D-7 (mandatory ≤ 5 MB proof upload, 3-year retention), D-9 (benefits/second dashboard scope) are closed; the 500-credit activation applies to every external activation, including AARVETHU-sourced leads and College Partner activation. See `docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md`.
