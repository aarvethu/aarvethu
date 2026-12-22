# AARVETHU — Unresolved Business Decisions (External Admission Verification & Student Benefits)

> **Superseded 2026-12-31 (ADR-0003).** D-3, D-5, D-7 and D-9 below are resolved and
> the loose/optional readings no longer apply. Canonical rules live in
> `docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md`: pre-link
> student authorization (7-day timeout, Day 3/6 reminders, Day 7 auto-reject +
> refund); refunds restore `GREATEST(original_expiry, refund_date + 30 days)`;
> mandatory proof (PDF/JPG/PNG ≤ 5 MB, private R2, declaration `v1` unchecked);
> all 13 Second Dashboard modules, zero sample data, separate Academic Grievance,
> 11 verified `.gov.in` links and zero-ML NILA AI from `NILA_500.xlsx`.

**Purpose:** separate what is confirmed, what the code currently does, what
engineering recommends, and what management must decide before implementation.

**Task type:** documentation only — no code, migration, config or data changed;
nothing run.

**Sources:**
- The request's brief (steps 1-8 and the "protect existing business logic" list) —
  referred to below as **"the brief"**.
- V4.0 target specification, `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`
  (§08, §09, §10, §11, §13, §14, §18, §22) — referred to as **"V4"**. V4 states it
  is a target, not deployed functionality (V4 line 5), and AGENTS.md §0.0 makes
  V4 supersede earlier V1.10 deviations.
- Repository code read during this audit (citations in the mapping and impact
  files).

**Missing sources recorded:** `docs/AARVETHU_CURRENT_STATE_DISCOVERY.md` does not
exist; no CTO implementation brief or separate business requirements document
exists in the repository. Nothing was reconstructed from assumption — the brief
and V4 are the only requirement statements, and where they differ the difference
is listed below, not resolved.

---

## 1. Confirmed business requirements

These are stated by the brief and/or V4 and are not open to engineering
interpretation.

| ID | Confirmed requirement | Source |
|---|---|---|
| C-1 | A guide selects an existing student or invites a new student | Brief step 1 |
| C-2 | Student linking and consent are established before the submission | Brief step 2; V4 §03 (consent), §08 (permission) |
| C-3 | The guide records an admission completed outside AARVETHU | Brief step 3; V4 §09 (a) |
| C-4 | Evidence is uploaded for the admission | Brief step 4; V4 §09 (a) "fee receipt/admission letter and declaration" |
| C-5 | Exactly **500** credits are charged | Brief step 5; V4 §09 "Own external student: reserve 500 credits at submission, consume on approval"; V4 §11 "Own external student activation: 500 credits" |
| C-6 | The submission enters administrative review | Brief step 6; V4 §09 (c) |
| C-7 | An administrator approves or rejects | Brief step 7; V4 §09 (c) |
| C-8 | Eligible benefits activate **after approval** (never before) | Brief step 8 and "must not … activate benefits before approval" |
| C-9 | The process stays separate from the normal admission process: no fabricated college application; no college seat consumed; no college settlement or payout entries; no application-fee or admission-fee transactions; no promotional or welcome credits charged as purchased credits; no double charge; no benefits before approval | Brief §4 (nine prohibitions; lines "It must not…") |
| C-10 | AARVETHU never pays guide commissions | V4 core rules; `AGENTS.md` §0.0; the guide is the payer, not the payee |
| C-11 | Credits are internal service units, `1 Credit = ₹1`, not student cash; revenue is recognised on service delivery | V4 §10, §11 |
| C-12 | The V4-published price for "own external student activation" is 500 credits; an AARVETHU-sourced lead's external admission carries no additional activation fee | V4 §11 (line 263), §09 |
| C-13 | Purchased credits are lotted and expire (validity is admin-configured; the code default is 365 days) | V4 §12; `credits/repository.go:95-109`; `credits/model.go:38-40` |
| C-14 | Any state change must be server-enforced, transactional, idempotent and auditable, and must expose status, next action, timestamp, actor, reason and support reference | V4 §02 "Shared engines"; §18; §19 |
| C-15 | Duplicate evidence checks are part of the admin review | V4 §09 (c); brief §4 (no double charge) |

---

## 2. Existing implementation facts (read in code — not decisions)

| Fact | Evidence |
|---|---|
| `crm.guide_external_admissions` exists with `guide_id`, `student_mobile TEXT`, `college_name TEXT`, `course_label TEXT`, `evidence_url TEXT`, `status` CHECK `('pending','verified','rejected')`, `created_at`; index on `guide_id` only | `server/migrations/107_v4_batch2_ops_tables.sql:98-109` |
| RLS is **enabled but not forced**; policy allows the owning guide or admin/support only — no student branch | `107:118`, `161-165` |
| Guide API: `GET/POST /api/guide/external-admissions`, 8 KB body, validates 10-digit mobile + non-empty college/course only; inserts `pending` | `v4ops/handler.go:68-71, 390-431`; `v4ops/repository.go:445-483` |
| Support/admin API: pending queue (limit 200, oldest first) and binary review `{verified: bool}` `UPDATE … WHERE status = 'pending'` | `v4ops/handler.go:437-438, 532-561`; `v4ops/repository.go:597-639` |
| **No credit is charged, reserved, or referenced** by this path | `v4ops/repository.go:470-483` |
| **No audit row and no notification** are written by `v4ops` | search over `server/internal/domain/v4ops` for `audit_log` / `notifications` |
| The only live credit debit is `crm.fn_acquire_lead` (lead purchase); it checks **total wallet balance**, then consumes purchased lots | `115_v4_guide_billing_model.sql:519-528`; `447-551` |
| Purchased credits alone are lotted (`topup`, `sponsor_topup` create lots); signup/growth/refund credits are un-lotted and never expire | `credits/repository.go:98-109`; `credits/model.go:38-40`; `115:292-365` |
| `crm_wallet_kind` has no external-admission kind; enum values must be added in their own migration before use | `041:10`; `116`; `schema.go:113-119` |
| `crm.guide_referrals` stores `credits_reserved = 500` by default but **nothing reserves or debits it**, and `student_user_id` is never populated; a student cannot read the row (RLS) | `107:71-81, 149-153`; `v4ops/repository.go:365-398` |
| `crm.access_grants` gives a student-granted 7-day guide access window; the external-admission path does not read it | `103:149-160`; `guide/repository.go:508-525`; `guide/handler.go:32, 477-488` |
| No membership, benefit, entitlement or coupon-alias table exists; `/membership` is marketing copy; `My Campus` unlocks from `applications.status === 'confirmed'` | migration search; `client/web/src/app/membership/page.tsx:66-67`; `client/web/src/features/student/my-campus.tsx:48` |
| The web guide tab is a free-text form (mobile, college name, course, evidence URL) and the support queue is verify/reject only | `client/web/src/features/guide/tabs/connect.tsx:84-135`; `support/batch3-queues.tsx:95-130` |
| The boot schema guard does not list `crm.guide_external_admissions` or migration 107 | `server/internal/platform/db/schema.go:26-106` and migration-map search |
| Mobile app is student-only; no external-admission code | `docs/mobile-architecture.md`, `docs/mobile-parity.md`; client/mobile tree |
| No execution was possible in this audit; production state is unknown | — |

---

## 3. Engineering recommendations (recommendations only — not approved)

| ID | Recommendation | Why | Linked decision |
|---|---|---|---|
| ER-1 | Use a **reserve → capture / release** ledger model (V4 §09): debit the guide's wallet into a reserved state at submission, capture on approval, release on rejection or pre-approval withdrawal | Matches V4, makes "no benefits before approval" and refunds natural, and avoids a refund path that has to re-create credits | D-1, D-5 |
| ER-2 | Check the **purchased-lot balance** (`SUM(credit_lots.remaining)` unexpired), not the wallet balance, and consume lots FIFO; never create a lot from the charge | The code's only precedent (`fn_acquire_lead`) checks total balance, which would let bonus credits pay | D-4 |
| ER-3 | Add the new ledger kind(s) in their own migration before the function that writes them; put the whole charge/release in one SECURITY DEFINER function with `FOR UPDATE` locks, following `fn_acquire_lead` | PostgreSQL enum rule (`116`); atomicity and auditability; prevents double charge on race | D-1 |
| ER-4 | Require an idempotency key and a partial unique index on the active dedupe key; charge only from the pre-charge state | No unique constraint exists today; HTTP retry would otherwise charge twice | D-6 |
| ER-5 | Extend the existing table and routes in place rather than adding a parallel external-admission table or endpoint | The guide/support UI and API already use them; a second store would drift (R-07/R-08 class risk) | D-6 |
| ER-6 | Link the record to a real student account (`student_user_id`) and record consent (who, when, purpose/version); keep the existing 7-day access grant as the acting window, not as a consent-to-charge | The charge is the guide's, so consent is about processing the student's admission data, not about taking the student's money | D-3, D-14 |
| ER-7 | Store evidence as a private R2 object using the existing multipart KYC pattern (`kyc_handler.go`, `integration/r2`), with content-type/size checks, signed access and the admin/support-only reader set; keep `evidence_url` only as a legacy/fallback field | Today's free-text URL is untrusted and unverified | D-7 |
| ER-8 | Keep the existing route paths; accept both `{verified}` and `{approved}` during the transition; add reason/reviewer/state to the review body rather than renaming routes | Contract rule: one change, all consumers (`docs/API_CONTRACTS.md`) | D-8 |
| ER-9 | Add the table (and new objects) to the boot schema guard (`requiredRelations`, `requiredColumns`, `requiredEnumValues`, migration map) in the same change | The guard currently misses the batch-2 table — a drift would be silent at boot | — |
| ER-10 | Add FORCE RLS and a student-own read/confirm policy in a forward migration | Repo convention is ENABLE+FORCE (`115:315-316`); 107 only enables | D-3 |
| ER-11 | Do not implement membership/benefits until its scope is agreed; if built, activate it only from the approved transition and make activation idempotent; do not unlock it through a fake application row | Prevents C-8/C-9 violations | D-9 |
| ER-12 | Use one audit row per state change (with reason) and notifications to guide and student, inside the same transaction (`system.audit_log`, `engagement.notifications` conventions) | V4 §18/§19; no audit exists today | — |

---

## 4. Decisions requiring management approval

Each decision states the options and what it blocks. Engineering must not pick
these silently.

### D-1 — Charge timing and ledger model
**Conflict:** the brief says "Evidence is uploaded → **Exactly 500 purchased
credits are charged** → Submission enters administrative review" (charge at
step 5, before review). V4 §09 says "reserve 500 credits at submission, consume
on approval; release on rejection/withdrawal before approval".
**Options:** (a) capture at submission, refund on rejection (brief order);
(b) reserve at submission and capture on approval (V4 order); (c) capture on
submission and keep on rejection unless a rule says otherwise.
**Blocks:** ledger kinds, SQL function signature, state machine, all charge
tests, refund behaviour. **Owner:** product/finance + owner.

### D-2 — Relationship to the existing "Student Connect" referral reservation
The table `crm.guide_referrals` already shows a default `credits_reserved = 500`
(`107:76`) and the guide UI describes it as "reserves credits against your balance
until the student joins" (`connect.tsx:33-36`), though nothing is actually
debited. V4 §08 lists referral codes, and §09/§11 set 500 for an own external
student.
**Question:** Is the 500 a single reservation that moves from the referral into
the external-admission charge, or a separate charge? Can a referral exist and be
claimed with no external admission?
**Options:** (a) referral reserve and admission charge are one lifecycle (reserve
at invite/claim, capture at approval); (b) they are separate and both charge;
(c) the referral reserve stays a display-only field and the admission charge is
the only ledger movement. **Blocks:** whether `guide_referrals` is touched at all.

### D-3 — Student confirmation step
V4 §09 requires "Student confirms independently" and a status flow
`submitted → evidence review → student confirmation → approved/rejected`. The
brief's eight steps contain no student confirmation.
**Options:** (a) include student confirmation before approval (V4); (b) admin
review alone decides (brief); (c) student is notified only after the decision.
Also: what if the student never confirms — timeout, auto-approve, or hold?
**Blocks:** state model, student RLS policy, student UI/API, whether the charge
can be captured before confirmation. **Owner:** product/trust.

### D-4 — Who pays, and is the 500 always charged?
The brief says "exactly 500 purchased credits are charged" with no exception.
V4 §11 distinguishes an "AARVETHU lead external activation" (free) from an
"own external student" (500 credits), and V4 §08 has dedicated guides invoiced
by admission evidence, not via a 500-credit charge.
**Questions:** Is 500 charged for **every** guide-recorded external admission,
including one whose student came from an AARVETHU lead or a dedicated-guide
mapping? Which wallet pays — the submitting guide's (`crm.wallets.user_id`)?
**Options:** (a) always 500 from the submitting guide (brief); (b) 500 only for
a guide's own/off-platform student, free for AARVETHU-sourced (V4); (c) an
attribution field decides the price. **Blocks:** whether a source/attribution
field is needed, and the charge-function inputs.

### D-5 — Refund / release rules
The brief gives no refund rule; V4 §09 says release on rejection or withdrawal
before approval and "reverse fraud under policy".
**Questions:** Is the 500 refunded on rejection (full amount? time limit? by
whom?). On withdrawal before approval? On an admin correction that the guide
never fixes? If restored, does the credit return to the **original lot**
(keeping its expiry) or become a new un-lotted credit? What happens on a fraud
finding after approval? Who may approve a reversal — support recommendation vs
finance/Super Admin (V4 §18; and the §10 proposed support cap of 1,500 credits
per dispute is a *proposal*, not a decision).
**Blocks:** ledger kinds (release/reversal), wallet/ledger rows, tests.

### D-6 — Duplicate definition and dedupe key
The brief and V4 require no double charge and duplicate checks; no rule exists.
**Questions:** What makes two submissions "the same"? (student + institution +
course + academic year? student + institution? guide + student + year?) What is
the idempotency window (a retried HTTP request vs a genuinely new application
after rejection)? May a rejected submission be corrected/resubmitted under the
same row, or must a new row be created (and charged again)? May a student have
two offers at the same college/course (different admission category or stream)?
**Blocks:** uniqueness index predicate, idempotency field, correction flow.

### D-7 — Evidence storage and retention
**Questions:** Is a file upload mandatory, or is a URL still accepted? Which
file types and maximum size? Are files encrypted/scanned before review (V4 §19)?
How long is evidence retained after approval, rejection, or a dispute? Does
rejected evidence get deleted? Does the student see the uploaded evidence?
**Note:** no retention period is stated anywhere; do not assume one.

### D-8 — State vocabulary and API compatibility
**Questions:** Final status names — keep `pending`/`verified`/`rejected` or adopt
V4's `submitted → evidence review → student confirmation → approved/rejected`?
Is a `correction_requested` state needed (V4 says "requests correction")? Should
the existing review endpoint keep accepting `{verified}` (used by the support UI
today, `batch3-queues.tsx:103-106`) or switch to `{approved, reason}`?
**Blocks:** CHECK constraint migration, handler DTO, support/admin UI.

### D-9 — Membership and benefit scope
V4 §09 says approval "activates membership" and V4 §14 describes a membership
with modules (My Admission, Learning Hub, Career Hub, My Benefits, My
Certificates, Career Profile, Requests, Notifications, Support) and a public-safe
coupon alias. No membership model exists.
**Questions:** What exactly activates on approval — a membership flag only, or
specific benefits? Who defines the benefit catalogue (admin-authored? fixed)?
What does "eligible benefits" mean? Does membership have an expiry or is it
permanent? Does an admission cancellation later revoke it (V4 §14 says it stops
new claims and preserves earned benefits)? Are learning/career benefits in
scope for this release or later? **Do not invent a benefit list.** **Owner:**
product/owner/legal.

### D-10 — Mobile scope at launch
The mobile app is student-only. **Question:** must the student confirmation and
membership/benefit view be available on the phone at launch, or is web-only
acceptable for the first release? **Blocks:** mobile work, `mobile-parity.md`
update.

### D-11 — Guide eligibility to submit
**Questions:** Must the guide be KYC/verification-approved (V4 §08) before
submitting or before being charged? Does the guide need an approved profile, or
only a session? What happens if a submission is pending when the guide is
suspended? **Blocks:** handler precondition and tests.

### D-12 — Who reviews, and separation of duties
The current review endpoint accepts `admin` and `support` alike
(`v4ops/handler.go:534, 547`). V4 §18 says support may "recommend" and a
monetary refund needs a finance-authorised permission and separation of duties.
**Questions:** Is external-admission approval admin-only, or admin + support?
Who decides a credit release/refund? Is a delegated-limit rule needed?
**Blocks:** role gate in the handler, whether a new admin route is required.

### D-13 — Student account requirement at submission
V4 §09 says "Student must already have own account". The brief says a guide may
"invite a new student".
**Questions:** Can the guide submit for a mobile that has no account yet (the
invite path)? If yes, what happens to the record when the student never
registers — does the charge stand? Who is charged (the guide, so the risk is the
guide's)? If the mobile matches another guide's student, should it be blocked?
**Blocks:** linking design, whether `student_user_id` may be null, whether
`student_mobile` stays the join key.

### D-14 — Effects of a later cancellation, suspension or fraud finding
**Questions:** If the admission is later cancelled (by the college or the
student), what happens to the charge, the membership and the benefits? If the
guide is suspended, do already-approved students keep their membership? If fraud
is found after approval, is the charge reversed and the membership revoked?
**Blocks:** membership lifecycle, reversal rules, audit requirements.

### D-15 — Institution identity source
Today `college_name` and `course_label` are free text
(`107:102-103`). V4 §04 has a platform-owned college master and course
definitions, and §09 says the admin checks "institution identity".
**Questions:** Must the guide pick from `catalog.colleges` / `catalog.courses`
(the master), or may free text remain for non-partner institutions? How is a
non-partner (Information Listing) college represented? **Blocks:** FK columns,
the institution picker, duplicate detection, admin verification UI.

### D-16 — Correction workflow and rejection reason visibility
V4 §09 includes "requests correction or rejects with reason". The brief says
only "approves or rejects".
**Questions:** Is a correction state required at launch? Is the rejection reason
shown to the guide (and the student)? Is there an appeal?
**Blocks:** state machine, handler DTO, notifications.

---

## 5. Explicitly not invented in this audit

The following were **not** determined from any source and must not be treated
as decided:

- Any credit price other than the 500 stated in the brief and V4 §09/§11.
- Any refund percentage, refund window, or who approves a refund/reversal for
  this module.
- The benefit catalogue, benefit eligibility rules, or membership duration.
- Evidence retention period, accepted file types, maximum file size, or deletion
  policy.
- Review SLA / response time for external-admission verification (V4 §13 has
  general SLA bands and mentions a 48-hour initial review for
  "dispute/external verification" — that is a target statement for a support
  band, not a confirmation of this module's SLA).
- Whether the student confirmation step is in scope (V4 says yes; the brief is
  silent).
- Whether the AARVETHU-lead "free external activation" exception (V4 §11)
  applies alongside the brief's "exactly 500".
- Any live environment, production schema, or migration state.

---

## 6. Decisions that block implementation

| Order | Decision | Blocks |
|---|---|---|
| 1 | D-1, D-4, D-5 | The credit ledger model, SQL function, kinds, all money tests |
| 2 | D-6, D-15 | Dedupe index, institution columns, correction/resubmission flow |
| 3 | D-3, D-8 | State machine, CHECK migration, student policy/UI, review DTO |
| 4 | D-7 | Evidence upload path, retention, deletion |
| 5 | D-9 | Whether membership/benefits exist at all at launch |
| 6 | D-10, D-11, D-12, D-13, D-14, D-16 | UI reach, role gates, invite flow, lifecycle edge cases |
| 7 | D-2 | Whether the referral table is touched |

---

## 7. Approved decisions record

Only decisions that have actually been approved are listed here. Nothing else in
this file is approved. Each row carries the exact approved answer, who approved
it, when, and where the approval came from.

| Ref | Question | Approved answer | Owner | Date | Source |
|---|---|---|---|---|---|
| A-1 | Is the guide notified when an admin/support review rejects an external-admission submission? | **Yes — notify the guide on rejection.** (Approval/rejection happens in the support/admin review; rejection sends the guide one notification. Approval does not send a notification — rejection-only was the question asked.) | Repository owner (user) | 2026-12-21 | Chat instruction in this project conversation: "For questions yes notify on rejection." |

Implemented in `server/internal/domain/v4ops/repository.go`
(`ReviewExternalAdmission` → `Notify` on rejection only) and pinned by
`server/internal/e2e/external_admission_e2e_test.go`.

Still unapproved: D-1…D-16 as listed in §1–§3 of this file; A-1 answers only
the notification-on-rejection question and does not settle any credit,
eligibility, refund or benefit decision.

### A-2 — Owner approval of the external-admission workflow baseline (2026-12-20)

The repository owner approved starting implementation of the external-admission
verification & student-benefits workflow and marking the plan approved, in this
project conversation: **"ok i approve start implementation and mark as
approved"** (2026-12-20). The approved answers are the engineering
recommendations of §3 (ER-1…ER-12), applied as follows; anything not listed
here stays unapproved.

| Ref | Approved answer |
|---|---|
| D-1 | **(b) V4 order, escrow-style debit-on-reserve** (house pattern of `crm.fn_hold_credits`): submission debits exactly 500 credits from the submitting guide's wallet (`crm_wallet_kind.admission_reserve`, one signed ledger row `ref_type='external_admission'`) and holds 500 purchased-credit slices in `crm.external_admission_reservations`; approval captures (no money movement — §14.4a rule 6); rejection releases (+500 `admission_release`, slices restored). Wallet `balance` is the live owned balance; `reserved` reports credits currently held against pending submissions. |
| D-2 | **(c)** `crm.guide_referrals.credits_reserved` stays a display-only field; the admission charge is the only ledger movement. |
| D-3 | **(b)** Admin/support review alone decides; no student confirmation gate in this release. The student (when a live student account matches the mobile) is linked at submission and notified after the decision; the student sees their own decided rows via `GET /student/external-admissions`. |
| D-4 | **Always exactly 500 credits, purchased credits only.** Coverage is checked against non-expired `crm.credit_lots` (≥ 500) AND wallet balance (≥ 500); un-lotted signup/growth credits never satisfy the charge. |
| D-5 | **Release restores the original lot slices with their original expiry** (no new lot); a slice whose expiry passed while held is still captured (P5-c) and on release is restored to its already-expired lot (P5-a), where the expiry sweep will zero it. Capture is final (P5-b). |
| D-6 | **Idempotency key required** (`Idempotency-Key` header or `idempotency_key` body field, `^[A-Za-z0-9._:-]{8,128}$`): partial unique index `(guide_id, idempotency_key)`; plus one active submission per `(guide_id, student_mobile, lower(college_name), lower(course_label))` in status `pending`/`verified` (partial unique index). Both conflicts return **409**, never a second row. |
| D-7 | **Evidence stays an optional HTTPS URL** (`evidence_url`, `^https?://\S+$`, ≤ 500 chars). No new object-storage upload in this release. |
| D-8 | **Keep `pending`/`verified`/`rejected`** (`verified` = approved). The review API accepts `approved` as an alias of `verified`; the reason stays optional and stored on rejection. |
| D-9 | **Membership flag only.** `crm.external_admission_memberships` (one row per approved submission, `status='active'`) is created in the approval transaction. No benefit catalogue, entitlement or coupon is invented. |
| D-10 | **Web only.** Mobile is out of scope for this release. |
| D-11 | **Any authenticated guide** (role gate only) may submit; no approved-guide/KYC precondition in this release. |
| D-12 | **Admin and support both review** (unchanged gate); review of a non-pending submission returns 409. All writes go through `crm.fn_submit_external_admission` / `crm.fn_review_external_admission` (direct app-role SQL writes are refused by the guard trigger). |
| D-13 | **Link by exact 10-digit mobile at submission** (`platform.users` student, not deleted/suspended, oldest first). No matching account → `student_user_id` stays NULL; the charge stands either way. |
| D-14 | **No post-approval reversal/suspension automation** in this release (recorded as future policy). |
| D-15 | **College/course stay free-text labels** (no taxonomy FK). |
| D-16 | **Rejection reason is optional**, shown to the guide in the list and the rejection notification; no correction state or appeal flow. |

Implemented by migrations `128_v4_external_admission_credit_kinds.sql` and
`129_v4_external_admission_workflow.sql`, the `v4ops` handler/repository, the
student `GET /student/external-admissions` route, the guide wallet
`reserved`/`available` fields, the web guide/support/student screens, and the
regression tests in `cmd/rls_test`, `internal/e2e` and `v4ops/handler_test.go`.
