# AARVETHU — Audit Documentation Validation Report

> **Superseded 2026-12-31 (ADR-0003):** findings about D-3, D-5, D-7 and D-9
> are resolved by `docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md`
> (pre-link student authorization, 30-day refund expiry floor, mandatory proof
> + unchecked declaration, 13 Second Dashboard modules with verified `.gov.in`
> links and zero-ML NILA AI).

**Task type:** documentation relocation and validation only. No application source
file, migration, schema, route, DTO, config, test or dependency was changed;
nothing was built, migrated, tested or deployed; nothing was committed or pushed.
No shell was available in this pass — every finding below comes from direct file
reads and repository-wide text searches.

**Documents validated (the "audit set"):**

| # | Document | Lines | Location |
|---|---|---|---|
| A | `AARVETHU_REQUIREMENTS_TO_CODEBASE_MAPPING.md` | 209 | `docs/audit/` |
| B | `AARVETHU_EXTERNAL_ADMISSION_IMPACT_ANALYSIS.md` | 313 | `docs/audit/` |
| C | `AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` | 285 | `docs/audit/` |
| D | `AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md` | 309 | `docs/audit/` |

**Evidence-grade key used throughout:**

- **VERIFIED** — the claim was re-read in the cited repository file in this pass.
- **PARTIALLY VERIFIED** — part of the claim was re-read; the rest is unread or
  depends on another unread file.
- **UNVERIFIED** — not checkable statically here (runtime, deployed state, V4
  specification, or a file not read in this pass).
- **CONTRADICTORY** — two statements in the audit set (or the audit set and the
  code) cannot both be true.
- **REQUIRES BUSINESS APPROVAL** — a decision only management/product/finance
  can make; engineering must not pick it.
- **REQUIRES ENGINEERING DECISION** — an engineering choice or mechanism that
  the documents leave unstated or unsettled.

**Note on the named missing sources.** Document A §0 records that
`docs/AARVETHU_CURRENT_STATE_DISCOVERY.md`, a CTO implementation brief and a
separate business-requirements document do not exist, and that the repository's
`docs/AARVETHU_REQUIREMENTS_AND_FLOW_ANALYSIS.md` (683 lines) and
`aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md` (§08–§14, §22) were
used instead. That limitation is carried forward, not re-litigated: the V4
specification is a **target specification** (it states so itself, V4 line 5), so
no V4 statement below is treated as evidence of deployed behaviour.

---

## 1. Documents reviewed and their locations

### 1.1 Relocation (Phase 1)

At the start of this pass **both copies existed**: the repository copy in
`docs/audit/` and a public copy in `client/web/public/docs/audit/` (the "static
Markdown mirrors" recorded in `docs/client-web-architecture.md` §6.1bp and
`CHANGELOG.md:17-22`).

| Action | Path | Result |
|---|---|---|
| Deleted (public copy) | `client/web/public/docs/audit/AARVETHU_REQUIREMENTS_TO_CODEBASE_MAPPING.md` | deleted |
| Deleted (public copy) | `client/web/public/docs/audit/AARVETHU_EXTERNAL_ADMISSION_IMPACT_ANALYSIS.md` | deleted |
| Deleted (public copy) | `client/web/public/docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` | deleted |
| Deleted (public copy) | `client/web/public/docs/audit/AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md` | deleted |
| Deleted (directory) | `client/web/public/docs` (now empty, removed with its empty `audit/` child) | deleted |
| Kept, unchanged | `docs/audit/*.md` (all four) | canonical and only copy |

**Content preservation.** Before deletion, each public copy was compared with
its `docs/audit/` twin: identical line count (209 / 313 / 285 / 309), identical
title and header lines, and identical closing lines (A 207-208, B 312, C 284,
D 307-308 re-read in both copies). This confirms the copies were the same
documents; a byte-for-byte (hash) comparison was not possible without a shell,
so identity is **VERIFIED by line count, header and tail, not by hash**. The
canonical `docs/audit/` files were **not edited**; their meaning is unchanged.

**Other files under the old public directory.** `client/web/public/docs`
contained nothing but `audit/` and the four documents (directory listing before
deletion). No unrelated file was removed. `client/web/public/images/`,
`llms.txt` and `robots.txt` were untouched.

**Residual public exposure.** `client/web/public/docs` no longer exists, so the
deployed web root of `client/web` (Next.js `public/`) serves no audit document.
The four documents are reachable only from the repository (`docs/audit/`). One
**remaining exposure question is outside this repository's control**: if the
GitHub repository or the Render/Vercel deployment exposes repository files or a
public repository, the documents are readable there — repository visibility was
not verifiable in this pass (**UNVERIFIED**, see §5.4).

### 1.2 References to the old location — what was found and what was done

A repository-wide search for `docs/audit`, `audit-docs`, `public/docs`,
`AUDIT_DOCUMENTATION` and the audit filenames found references in eight files.

| Reference | Kind | Genuinely needed updating? | Action |
|---|---|---|---|
| `docs/client-web-architecture.md` §6.1bp (line 4126-4129: "Mirrors … are byte-for-byte copies … served statically") | current-state architecture doc | yes — states the mirrors exist | **updated** (documentation): the bullet now records that the mirrors were removed, that `docs/audit/` is the only copy, and that the console link target is now a 404 (see §8, C-4) |
| `docs/README.md` "File index" | documentation index | yes — `docs/audit/` was not indexed at all | **updated** (documentation): one row added for `audit/` in the File index |
| `CHANGELOG.md:17-22, 24-25, 34` | historical change log | no — it records what was created at the time | **left untouched** (history, not a live reference) |
| `client/web/src/features/admin/audit-docs-panel.tsx` lines 4-6, 62-64, 95 (`href={\`/docs/audit/${doc.file}\`}`) | **application source code** | yes, functionally: the link target no longer exists | **not modified** — the strict rule for this task forbids source changes; recorded as defect **C-4** |
| `client/web/src/features/admin/help-content.ts:196-202` (`'admin.audit-docs'` help copy: "Each card opens the static Markdown mirror of a document … The repository copy in docs/audit/ is the source of truth") | **application source code** (help text) | yes, wording only | **not modified** — recorded as defect **C-5** |
| `client/web/src/features/admin/admin-area.tsx:34, 55, 360-362` | application source code | no — tab id `audit-docs` only, no path | untouched |
| `client/web/src/components/nav-config.ts:158` | application source code | no — `{ id: 'audit-docs', label: 'Audit Docs' }`, no path | untouched |
| `docs/audit/*.md` internal cross-references (`docs/audit/AARVETHU_…`) | intra-set references | no — already point at the canonical location | untouched |

Cross-references inside the four documents were checked: every
`AARVETHU_…` filename referenced in A, B, C and D exists in `docs/audit/`.
No document referenced the `client/web/public/docs/` path, so no path
correction was needed inside the audit set.

---

## 2. Document consistency findings

These claims agree across all four documents **and** were re-read in the code in
this pass. They are the parts of the audit set that can be trusted now.

| # | Consistent claim (documents agreeing) | Re-read evidence | Status |
|---|---|---|---|
| K-1 | `crm.guide_external_admissions` has exactly `id`, `guide_id` (FK `platform.users`, cascade), `student_mobile TEXT NOT NULL`, `college_name TEXT NOT NULL`, `course_label TEXT NOT NULL`, `evidence_url TEXT NOT NULL DEFAULT ''`, `status TEXT NOT NULL DEFAULT 'pending' CHECK (pending, verified, rejected)`, `created_at`; only index `idx_guide_external_guide(guide_id)` | `server/migrations/107_v4_batch2_ops_tables.sql:98-109` | VERIFIED |
| K-2 | RLS on the table is **ENABLE only, not FORCE**; single policy `guide_external_owner` (`FOR ALL USING guide_id = app.current_user_id OR app.current_user_role IN ('admin','support')`); grants `SELECT, INSERT, UPDATE` to `aarvethu_app`; owner `neondb_owner` | `107:118`, `107:161-165`, `107:174`, `107:182` | VERIFIED |
| K-3 | Guide API `GET/POST /api/guide/external-admissions`, body ≤ 8192 bytes, validates only 10-digit mobile + non-empty college/course (`"mobile must be 10 digits and college/course required"`), inserts with the session guide id, returns 201 with the row | `server/internal/domain/v4ops/handler.go:390-427` (checks at 405, 409, 417-418) | VERIFIED |
| K-4 | Support/admin API `GET /api/support/queues/external-admissions` (pending only, oldest first, `LIMIT 200`) and `POST …/{id}/review` `{verified: bool}` with role gate `admin`,`support`; update `SET status=$2 WHERE id=$1 AND status='pending'`, error `"admission not pending"` when no row changed | `handler.go:532-562`; `v4ops/repository.go:598-639` | VERIFIED |
| K-5 | The create path charges nothing: a plain `INSERT` and nothing else | `v4ops/repository.go:471-483` | VERIFIED |
| K-6 | `credits.Service` exposes only `Wallet` and `Grant`; there is no Go debit method | `server/internal/domain/credits/service.go:16-24` | VERIFIED |
| K-7 | Purchased credits are lotted; only `topup` and `sponsor_topup` create a lot; signup/growth/refund credits are not lotted | `credits/repository.go:95-109`; `credits/model.go:38-40` | VERIFIED |
| K-8 | The only live debit (`crm.fn_acquire_lead`) checks the **total** `crm.wallets.balance` (`IF v_balance < v_price`) before calling `crm.fn_consume_credit_lots` — so copying it would let bonus credits pay | `115_v4_guide_billing_model.sql:516-528` | VERIFIED |
| K-9 | `crm_wallet_kind` has no external-admission kind; the 13 guarded labels are `topup, lead_purchase, guidance_escrow, guidance_payout, refund, adjustment, signup_bonus, contact_unlock, sponsor_topup, sponsor_click, sponsor_reserve, sponsor_release, growth_bonus` | `server/internal/platform/db/schema.go:113-119` | VERIFIED |
| K-10 | A new enum label must be added in its own earlier migration (PostgreSQL cannot use a label in the transaction that adds it) | `server/migrations/116_sponsor_campaign_enums.sql:1-12` ("Split from 117 for the same reason as 056") | VERIFIED |
| K-11 | The boot schema guard does **not** list `crm.guide_external_admissions`, `crm.guide_referrals` or `crm.guide_payable_invoices` in `requiredRelations`, and has no migration-107 entry | `schema.go:26-106` re-read in full — the `crm.*` entries jump from `crm.guide_reviews` to `crm.lead_acquisitions` | VERIFIED |
| K-12 | `v4ops` is mounted on `/api` with `v4opsHandler.Routes(r)` + `RegisterBatch3(r)`; no separate middleware is needed | `server/internal/router/router.go:296-300` | VERIFIED |
| K-13 | `My Campus` unlocks only from `applications.some(a => a.status === 'confirmed')` | `client/web/src/features/student/my-campus.tsx:47-49, 56` | VERIFIED |
| K-14 | `/membership` is marketing copy that promises membership after a verified direct or external admission | `client/web/src/app/membership/page.tsx:66-67` | VERIFIED |
| K-15 | The guide "Student Connect" tab shows `credits_reserved` (default 500) as a display value and describes it as reserved credits, and the external-admission form posts `{student_mobile, college_name, course_label, evidence_url}` | `client/web/src/features/guide/tabs/connect.tsx:33-44, 84-97` | PARTIALLY VERIFIED (form body read; the remaining lines 98-135 of the tab were not re-read in this pass) |
| K-16 | The repository's highest migration is `123_v4_college_score_events_grants.sql`, so **124 is the next free number** | full listing of `server/migrations/1*.sql` (100…123) | VERIFIED — the documents' "re-check the directory before numbering" caveat can be closed for this tree state |
| K-17 | Migrations are manual and never run by the deploy; the guard is the only loud check | recorded in `docs/README.md:60-65` and the audit set | PARTIALLY VERIFIED (documentation re-read; `cmd/migrate` and `cmd/server` not re-read here) |
| K-18 | Decision/recommendation/requirement/acceptance/work-package identifiers resolve: C-1…C-15, ER-1…ER-12, D-1…D-16, R-01…R-18, AT-01…AT-17, WP-0…WP-8 all exist and every cross-reference inside the four documents points at an existing id | full reads of A, B, C, D | VERIFIED |

---

## 3. Contradictions and missing information

Recorded, not resolved.

### 3.1 Contradictions

| # | Contradiction | Where | Status |
|---|---|---|---|
| X-1 | **The 500-credit price is simultaneously unconditional and conditional.** C-5 is in the "confirmed business requirements — not open to engineering interpretation" table and says "Exactly **500** credits are charged", while C-12 in the same confirmed table says "an AARVETHU-sourced lead's external admission carries no additional activation fee". D-4 then lists "is 500 charged for **every** guide-recorded external admission … ?" as an open decision, and C §5 says "Whether the AARVETHU-lead 'free external activation' exception (V4 §11) applies alongside the brief's 'exactly 500'" was **not** determined and must not be treated as decided. A confirmed requirement cannot also be undetermined. | C: C-5 (line 38), C-12 (line 45), D-4 (lines 134-145), §5 (lines 269-270) | CONTRADICTORY → **REQUIRES BUSINESS APPROVAL** |
| X-2 | **Charge timing is stated in two incompatible ways and the "confirmed" row hides it.** C-5 states the charge as confirmed with no timing, while B (Step 5) and D-1 record that the brief charges at submission (before review) and V4 §09 reserves at submission and consumes on approval. D §WP-3 then writes the function as a "charge/release" pair (V4 shape) while A R-06 (NOT IMPLEMENTED) and AT-03 describe the debit as happening on charge, without saying which step that is. | C-5; B Step 5 (lines 71-81); D WP-3 (lines 129-148); D AT-03/AT-11 (lines 251, 259) | CONTRADICTORY until D-1 → **REQUIRES BUSINESS APPROVAL** |
| X-3 | **Status vocabulary differs between code, brief and V4, and between the audit documents themselves.** Code/UI say `pending/verified/rejected`; the brief says "approves or rejects"; V4 §09 says `submitted → evidence review → student confirmation → approved/rejected` (plus correction). A R-07 and R-14 record the mismatch, C-7 says "An administrator approves or rejects" as a **confirmed** requirement, D AT-07 asserts "Admin approve and reject work" as an acceptance test. The final vocabulary is D-8 (open). | A R-07/R-14 (lines 166, 173); C C-7 (line 40) and D-8 (lines 176-182); D AT-07 (line 255) | CONTRADICTORY → **REQUIRES BUSINESS APPROVAL** (D-8) |
| X-4 | **Student confirmation is both optional and assumed.** D-3 leaves it open; A R-10 classifies it NOT IMPLEMENTED; yet D AT-06 requires the submission "appears in the admin/support console" (fine) and AT-14 asserts "student sees only own confirmed/linked rows; a cross-tenant read is denied" as an acceptance test, which presupposes a student read surface and a student RLS policy. ER-10 recommends the policy unconditionally. If D-3 option (b) is chosen (admin decides alone), AT-14 still demands a student-visible read model. | C D-3 (lines 124-132); A R-10 (line 169); D ER-10 (C line 88) and AT-14 (line 262) | CONTRADICTORY (test contract outruns the decision) → **REQUIRES BUSINESS APPROVAL** |
| X-5 | **Classification accounting in A double-counts.** A R-09 is labelled "NOT IMPLEMENTED (V4: DOCUMENTED ONLY)" in its own row and the summary lists "DOCUMENTED ONLY — R-15 (and the membership half of R-09)"; A R-18 is labelled "UNVERIFIED / NOT IMPLEMENTED" and the summary lists R-18 under both NOT IMPLEMENTED and UNVERIFIED. | A lines 168, 177, 183-188 | CONTRADICTORY (bookkeeping only, low severity) |
| X-6 | **The panel's own comment asserts a docs index that does not exist.** `audit-docs-panel.tsx:6` says the repository copy "stays the source of truth (README.md, docs/ index)", but `docs/README.md` contains no entry for `docs/audit/` (it now does, added by this pass). | `client/web/src/features/admin/audit-docs-panel.tsx:6`; `docs/README.md` "File index" | CONTRADICTORY before this pass; index gap now closed, comment still stale |
| X-7 | **"No reserved balance representation" vs an existing reserve pattern.** B §3.4 item 3 treats a reserve as a new design ("If V4 wins: a reserve step (wallet debit) plus a consume/release step") and D-5 asks whether released credits return to the original lot, but neither document notices that the repository already implements reserve/release as an **immediate signed wallet debit** (`sponsor_reserve`, negative amount) plus a **release credit** (`sponsor_release`) on cancel. So a "reserve at submission" would already reduce `crm.wallets.balance` immediately, and, in the lead path, consume lots immediately. | `116_sponsor_campaign_enums.sql:6-12`; `117_sponsor_campaigns.sql:260-263`; `118:361-364`; `119:319-322`; `schema.go:117`; B §3.4 (lines 200-208); C D-5 (lines 147-157) | Missing analysis → **REQUIRES ENGINEERING DECISION** |

### 3.2 Missing information (stated by the documents or discovered here)

| # | Missing item | Effect |
|---|---|---|
| M-1 | `docs/AARVETHU_CURRENT_STATE_DISCOVERY.md` does not exist; no CTO brief; no separate business-requirements document (recorded as B-1/B-2 in A §0) | The only requirement sources are the request brief and V4, so every requirement classification is only as good as those two |
| M-2 | No statement of the **production** schema state (migration level, whether 107–123 are applied); the documents say so explicitly | Any plan that assumes a table shape is a plan against the tree, not the database |
| M-3 | `crm.credit_holds` (legacy guidance-escrow holds table) is never mentioned in the audit set, although `credits/model.go:25-36` says V4.0 no longer creates holds and the wallet read path still reads them | A new reservation model must decide whether to reuse, ignore or retire `credit_holds`; the documents give no guidance |
| M-4 | `crm.fn_consume_credit_lots` behaviour (FIFO, unconditional decrement) is asserted from `115:367-398` in the audit set but that function body was **not re-read** in this pass; no "restore to lot" function is cited anywhere | A released charge cannot be returned to the original lot with the cited primitives; D-5 asks the business question, but the **engineering impossibility** of lot restoration with current functions is not stated anywhere in the audit set |
| M-5 | No decision on how a reserved-credit state would be *represented* (a negative `wallet_txns` debit as `sponsor_reserve` does, a new `credit_holds` row, or a new column) | WP-3 cannot be written; AT-03/AT-11 cannot be pinned |
| M-6 | No decision on the **shape of the credit evidence**: whether the charge is a single debit + single refund, or two ledger kinds (`…_reserve` / `…_capture` / `…_release`). V4 implies reserve/capture, the brief implies debit/refund. | Blocks WP-2 (enum labels) and WP-3 |
| M-7 | No named role or permission for a refund/reversal (V4 §18 "finance/Super Admin" and the §10 "1,500-credit support cap" are described in C D-5 as a *proposal*), and the existing review endpoint accepts `support` with no separation of duties | Blocks the reversal path and its tests |
| M-8 | No receipt/invoice/GST treatment for the 500-credit movement (V4 says `1 Credit = ₹1`, revenue recognised on delivery); nothing states whether the guide receives a receipt or whether the movement is taxable | Blocks the ledger reference and any statement/export the guide sees |
| M-9 | No statement of what happens to a **pending** submission when the guide is suspended, deleted (`ON DELETE CASCADE` on `guide_id` today would delete the row and, once added, orphan the ledger reference) or the wallet is emptied after the charge | Blocks lifecycle edge cases (D-11, D-14) and the ledger's `ref_id` integrity |
| M-10 | No statement of a **cross-guide** duplicate rule (two guides submitting the same student/institution/course/year, both charged 500) — D-6 asks the general "what makes two submissions the same" question, so it is covered only implicitly | Blocks the uniqueness predicate in WP-1 |
| M-11 | No consideration anywhere of the **error surface**: what HTTP status/error code a "not enough purchased credits" refusal returns (the SQL precedent raises `P0001` `'insufficient AARVETHU Credits'`, mapped how by `phttp.WriteError` was not checked) | Blocks the API contract and the guide UI message |
| M-12 | No consideration of **pagination/limits**: the guide list is `LIMIT 100`, the support queue `LIMIT 200` (`v4ops/repository.go:453, 605`); no audit document mentions that the "review queue" silently truncates (B Step 6 does mention the 200 limit; A and D do not carry it into a work package) | Minor, but an unbounded queue is a known failure mode of this module |

---

## 4. Unsupported or unverified claims

| # | Claim | Where | Why unverified |
|---|---|---|---|
| U-1 | Every statement about *behaviour* ("vec66 UI labels", "review flips status", "the wallet read model shows lots") | A, B, C, D throughout | No execution was possible in this or the previous pass; all are static reads. A §0 B-3 and D §5 say so explicitly, correctly |
| U-2 | V4 §09/§11 pricing, membership modules, §13 SLA (48-hour external verification), §18 support/finance limits, §19 evidence encryption, §10 1,500-credit cap | B, C, D | V4 states it is a target specification, not deployed behaviour (V4 line 5). The denied claim "V4 says X" is fine; any claim "the platform does X" sourced only to V4 is UNVERIFIED |
| U-3 | `crm.guide_referrals` RLS (`107:149-153`) prevents a student reading the row; `guide_referrals.student_user_id` is never populated; `credits_reserved` is debited by nothing | A 2.1, B Step 1, C §2 | The referral policy and table definition were **not** re-read in this pass (only cited); the "never populated" claim is a repository-wide search result from the earlier pass, not re-run here — PARTIALLY VERIFIED |
| U-4 | The 7-day `access_grants` window (`guide/repository.go:508-525`) | A 2.1, B Step 2 | Not re-read in this pass — PARTIALLY VERIFIED |
| U-5 | `fn_consume_credit_lots` / `fn_expire_credit_lots` behaviour and their line ranges | A 2.4, B §3.4 | Not re-read in this pass — PARTIALLY VERIFIED (only `fn_acquire_lead` at `115:470-529` was re-read) |
| U-6 | `crm.fn_acquire_lead` grants/ownership pattern at `115:693-728` | B §3.1, D WP-3 | Not re-read in this pass — PARTIALLY VERIFIED (the same pattern was re-read at `073:307-319` and `103:259-262`) |
| U-7 | "Web tests have no runner (`docs/RISKS.md` R-05)" | D §1, WP-5 | Not re-read in this pass; the `.github/workflows/verify.yml` gate was not read — UNVERIFIED |
| U-8 | "KYC upload handler pattern at `guide/kyc_handler.go:57-85`; KYC uses a 12 MB override; global body limit is 10 MB" | B §3.2, §3.6, D WP-4 | Not re-read in this pass — UNVERIFIED (the 10 MB body limit is also stated in `docs/README.md:48`, so that one is PARTIALLY VERIFIED from documentation) |
| U-9 | "No `membership`/`benefit`/`entitlement` table exists; the only `benefits` column is `system.growth_levels.benefits`" | A 2.6, B Step 8, C §2 | A migration-name search was done in the earlier pass; this pass did not re-run it — PARTIALLY VERIFIED (no contrary object appears in the `requiredRelations` list, `schema.go:26-106`) |
| U-10 | `crm.guide_external_admissions` is not reachable by any other API path | B §2, A 4 | A repository-wide search in this pass found the table referenced only by `107`, `v4ops/handler.go`, `v4ops/repository.go` and the audit docs — VERIFIED for the tree state read |
| U-11 | "The web tests are not a gate; the gate is `make verify` / `verify.yml`" | D §1 | The `Makefile` and `.github/workflows/*.yml` were not re-read in this pass — UNVERIFIED |
| U-12 | The panel's assertion that the console "opens each one" as a static Markdown mirror | `audit-docs-panel.tsx:63-64, 94-104` | Now false: the mirror files were removed by this pass and the link target `/docs/audit/<file>` no longer exists in `client/web/public/`. UNVERIFIED as of this pass → defect C-4 |

---

## 5. Security and public-exposure findings

### 5.1 Public exposure of the documents

| # | Finding | Status |
|---|---|---|
| S-1 | The four documents are no longer served by the deployed web app: `client/web/public/docs/` and its `audit/` child were deleted; `client/web/public` now holds only `images/`, `llms.txt`, `robots.txt` | VERIFIED (directory listing before and after) |
| S-2 | `docs/` itself is a repository folder, not a Next.js `public/` folder, so nothing in `docs/` is served by the `client/web` deployment. `server/` embeds no `docs/` (the Go binary serves `/api` only) | PARTIALLY VERIFIED (`server/Dockerfile` copies only the API binary per `docs/README.md:65`; the `Dockerfile` was not re-read in this pass) |
| S-3 | The four documents contain no credentials, connection strings, tokens or keys — they cite file paths, migration line ranges and aggregate facts only | VERIFIED (full reads of A, B, C, D) |
| S-4 | **Repository visibility is unknown.** If the GitHub repository is public, the four documents (including the "unresolved business decisions", pricing, refund and evidence-retention gaps) are readable by anyone, which is *not* the same as "not publicly accessible through the deployed web application" but defeats the intent if the goal is internal-only | UNVERIFIED → **REQUIRES BUSINESS APPROVAL** (or an engineering decision on repository visibility) |
| S-5 | The moved documents leave **no public mirror**, and the Super-Admin console still links to one — so the UI now advertises "Open document" links that 404. This is a visible to admin/support only | VERIFIED → defect C-4 |
| S-6 | The `/membership` marketing page **publicly promises** a membership that does not exist in code ("Your membership starts after a direct or external admission is verified"), which is public product copy, not an audit document — but it is a public claim about an unimplemented feature | VERIFIED (`membership/page.tsx:66-67`); the audit set records it as "marketing page only" (A 2.6, B Step 8) |

### 5.2 Access control and authorisation findings (existing platform)

| # | Finding | Evidence | Status |
|---|---|---|---|
| S-7 | **RLS does not enforce the state machine.** The single policy on the table is `FOR ALL USING (guide_id = current_user OR role IN ('admin','support'))` with **no `WITH CHECK`** (so the `USING` expression is used as the check). An owning guide is therefore permitted by RLS to update `status` (and any other column) on their own row — the only guard against "guide self-approves" is the review endpoint's `WHERE status = 'pending'`, which the guide cannot reach (role gate `admin`,`support`). Once a charge, a `reviewed_by`, or a `decided_at` column exists, a guide could set those columns on their own row through any future path that writes under the guide role. The audit set never raises this | `107:161-165`; `v4ops/handler.go:405, 547`; `v4ops/repository.go:628-631` | VERIFIED as a gap → **REQUIRES ENGINEERING DECISION** (a `WITH CHECK`, a column privilege set, or a `BEFORE UPDATE` trigger) |
| S-8 | **`FORCE ROW LEVEL SECURITY` is missing** on the table (migration 107 enables only). The documents record it (A 2.3, B §3.8, C D-… ER-10, D WP-1) — consistent and correct | `107:118`; convention `115:315-316` cited by the documents | VERIFIED (gap confirmed; fix is a forward migration) |
| S-9 | **No audit row, no notification, no reviewer/timestamp** on any path: `v4ops` writes neither `system.audit_log` nor `engagement.notifications` for this module. This is consistent across the audit set and was confirmed by the repository-wide search (the table is touched only by `107` and `v4ops/handler.go|repository.go`) | `v4ops/repository.go:445-483, 598-639`; repository-wide search | VERIFIED (gap confirmed) |
| S-10 | **Support and admin share one endpoint and one role gate** (`admin`, `support`), with no separation of duties. The documents record it and D-12 makes it open. If a refund/reversal is added to the same endpoint, support would be able to move money | `handler.go:534, 547` | VERIFIED → **REQUIRES BUSINESS APPROVAL** (D-12) |
| S-11 | **`evidence_url` is an untrusted, unvalidated external link** (`TEXT NOT NULL DEFAULT ''`, accepted as-is, not trimmed to a scheme, rendered by the reviewer as a link). The documents record this (B Step 4, §3.6; ER-7) and recommend storing evidence as a private object. Consistent | `107:104`; `handler.go:416` | VERIFIED (gap confirmed) |
| S-12 | **The guide's list endpoint is limited to 100 rows and the support queue to 200**, with no pagination and no cursor; a guide with more submissions sees only the newest 100 | `v4ops/repository.go:453, 605` | VERIFIED (the audit set records the 200 limit in B Step 6 only) |
| S-13 | **No `DELETE` grant** to `aarvethu_app` on the table (only `SELECT, INSERT, UPDATE`), so `FOR ALL` in the policy cannot be exercised as a delete by the runtime role — a correct detail the documents do not state | `107:174` | VERIFIED |

### 5.3 Privacy findings

| # | Finding | Status |
|---|---|---|
| S-14 | The row stores a student's **mobile number** and their **college and course** in a table that a support/admin role can read in full, and a guide can read for their own rows only. Consent to process that data is not recorded anywhere (no `consent_at`, `consent_purpose`, `consent_version`) — the documents record this and C-2 makes consent a confirmed requirement | VERIFIED (schema read) → **REQUIRES ENGINEERING DECISION** on the consent model |
| S-15 | A student cannot read any row (no student policy), so the data subject cannot see, correct or contest the record they are the subject of — this is a privacy gap as well as a functional one (D-3, ER-10) | VERIFIED |
| S-16 | The row's lifetime is bounded only by the guide's account (`ON DELETE CASCADE`); there is no retention or deletion rule for the evidence, and none is stated anywhere (D-7) | VERIFIED → **REQUIRES BUSINESS APPROVAL** |
| S-17 | `docs/README.md` records "Existing audit retention of one week is insufficient for financial and consent evidence" (V4) against the platform's audit retention; the audit set does not connect the module's audit requirement to this known constraint | PARTIALLY VERIFIED (V4 line 68 quoted in `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md:68`) |

---

## 6. External admission architectural boundary validation

The ten boundaries required by this task, checked against the documents **and**
the code re-read in this pass.

| # | Boundary required | Documents' treatment | Code evidence re-read | Verdict |
|---|---|---|---|---|
| B-1 | External admissions stay separate from normal platform applications | A R-12 "IMPLEMENTED (structurally separate today)"; B §2 "Safe"; D AT-09; C C-9 | `v4ops` touches only `crm.guide_external_admissions`; no FK to `admissions.applications`/`catalog.courses`; repository-wide search confirms no other code path touches the table | **VERIFIED** (current separation) — must be **preserved by the new code**, which does not exist yet |
| B-2 | Submissions do not fabricate normal application records | A R-12; B §2 ("latent risk": creating an application row to unlock `my-campus`); D AT-09; C C-9 | `my-campus.tsx:48` derives `admitted` from `applications.status === 'confirmed'` | **VERIFIED** as a risk; the guard is a **planned** test only |
| B-3 | They do not consume college seats | Same rows as B-1/B-2 | No `catalog.*` write in `v4ops/repository.go` (re-read 445-483, 598-639; the seat writes live in `catalog`) | **VERIFIED** structurally |
| B-4 | They do not trigger college settlement or payout | Same rows; B §2 names `college_earnings`/`college_payouts`/`college_invoices` | No billing call in `v4ops`; `crm` wallet only | **VERIFIED** structurally |
| B-5 | **Exactly 500 purchased credits are intended to be deducted** | C-5 "exactly 500"; C-12 "AARVETHU-sourced … no additional activation fee"; D-4 lists the exception as an open question; C §5 says the exception was not decided | No charge exists today (`v4ops/repository.go:471-483`); the ledger check must be lot-based (`credits/repository.go:98-109`, `115:518-521`) | **REQUIRES BUSINESS APPROVAL** (the amount 500 is confirmed by the brief and V4; whether it is *always* 500 is contradicted — see X-1) |
| B-6 | Promotional or welcome credits must not be used | B §3.4 item 1, §2 ("latent risk"); C ER-2; D WP-3, AT-04; C-13 ("purchased credits are lotted") | `fn_acquire_lead` checks total `crm.wallets.balance` (`115:518-519`), so copying it would let bonus credits pay; `credits/model.go:38-40` confirms only purchased credits are lotted | **PARTIALLY VERIFIED**: the requirement is stated consistently and the hazard is real, but nothing currently *enforces* it and the enforcement mechanism is an **engineering recommendation** (ER-2), not a confirmed design |
| B-7 | The deduction is server-authoritative and protected against duplicate submissions | C C-14; D AT-05, AT-16; A R-11 (NOT IMPLEMENTED); C ER-3/ER-4; D WP-2/WP-3 | No idempotency column, no unique index (only `idx_guide_external_guide`, `107:109`), plain `INSERT` (`v4ops/repository.go:474-479`), no `Idempotency-Key` handling (`handler.go:408-421`) | **REQUIRES ENGINEERING DECISION** — the mechanism (idempotency key + partial unique index + `FOR UPDATE` pre-charge state + SQL function) is a recommendation, and the server-authority requirement is not yet protected by RLS either (S-7) |
| B-8 | Administrative approval is required before eligible benefits activate | C-8 (confirmed, "never before"); A R-09 NOT IMPLEMENTED; B Step 8; D AT-08; D WP-7 "only from the approved transition" | No membership/benefit model exists; `my-campus.tsx:48` unlocks from applications only | **REQUIRES BUSINESS APPROVAL** (scope of "eligible benefits" is D-9: **no membership model exists**, and no benefit catalogue is defined) |
| B-9 | Corrections and resubmissions must not trigger additional charges | C-9 (no double charge); D-6 (dedupe definition open); D-16 (correction workflow open); D AT-12; C D-5 (withdrawal) | No correction state exists (`status` CHECK is `pending, verified, rejected`); a corrected submission can only be a new row today, which would be charged again unless the dedupe/swallow rule is decided | **REQUIRES BUSINESS APPROVAL** (D-6, D-16) |
| B-10 | Refunds and reversals require auditable accounting | C-14; D-5; A R-13 (NOT IMPLEMENTED); D AT-13; D WP-3 (release) | No `wallet_txns` row is written by this module today; the ledger has signed amounts and `ref_type`/`ref_id`; the existing release precedent is a **credit** (`sponsor_release`) with no lot restoration (`credits/repository.go:98-109` creates lots only on top-up) | **REQUIRES BUSINESS APPROVAL** (D-5) **and REQUIRES ENGINEERING DECISION** (M-4/M-5: no capture or lot-restore primitive exists) |
| B-11 | Existing platform workflows remain unaffected unless an approved change requires otherwise | A §4 ("deliberately not decided here"); B §5 order; D §4; C §5 | Today: no side effects at all (K-5) | **VERIFIED for the existing code**; the "unaffected" claim is only a promise about future code until AT-09/AT-10 exist |

**Overall boundary verdict.** The documents are internally consistent about the
**existing** separation (the module is separate by scope, not by an enforced
contract) and about the **forbidden effects** that the new code must not create.
They are **not** yet a specification of the credit movement: the amount is
confirmed, but when it is taken, whether it is always taken, how a reservation
is represented in the ledger, how a release restores lots, and how duplicates are
defined and blocked are all open (D-1, D-4, D-5, D-6, and findings X-1, X-7,
M-4, M-5).

---

## 7. Missing business decisions

The audit set already lists D-1…D-16 (C §4). Validated: they are all present,
none is answered, and the blocking order in C §6 is consistent with D §2's work
package order (WP-0 first). Reformatted here from the **blocking** point of view,
with the decisions this pass found **missing from the list**.

### 7.1 Documented, still unanswered

| Decision | Question that blocks work | Blocks |
|---|---|---|
| D-1 | Charge at submission or reserve at submission and capture on approval | Ledger kinds, SQL function, state machine, every charge test |
| D-4 | Is 500 charged for every submission (including AARVETHU-lead and dedicated-guide students) and whose wallet pays | Whether a source/attribution column exists; the function's inputs |
| D-5 | Refund/release on rejection or withdrawal; amount, window, approver; original lot or new credit; fraud after approval | Release/reversal kinds, rows, tests |
| D-6 | Duplicate definition, idempotency window, whether a rejected row may be corrected/resubmitted | Unique index predicate, idempotency field, correction flow |
| D-7 | Upload mandatory or URL accepted; types, size, scan, encryption, retention, student visibility | Evidence upload path and storage design |
| D-9 | What activates on approval; benefit catalogue; expiry; revocation on later cancellation | Whether WP-7 exists at all |
| D-3 | Student confirmation step and its timeout behaviour | State model, student RLS, student UI/API, capture timing |
| D-8 | Final state vocabulary; correction state; `{verified}` compatibility | CHECK migration, DTO, admin/support UI |
| D-15 | Institution/course from the master or free text; how non-partner colleges are represented | FK columns, picker, duplicate detection |
| D-13 | Account requirement at submission; invite path for a mobile with no account | Linking design; nullable `student_user_id` |
| D-11 | Guide eligibility (KYC/verification) before submitting or being charged; suspended-guide behaviour | Handler precondition, tests |
| D-12 | Who reviews; separation of duties for money | Role gate, admin route |
| D-14 | Cancellation, suspension, fraud after approval | Membership lifecycle, reversal rules |
| D-16 | Correction workflow and rejection-reason visibility; appeal | State machine, DTO, notifications |
| D-2 | Whether the 500 in `guide_referrals.credits_reserved` is the same 500 | Whether `guide_referrals` is touched at all |
| D-10 | Mobile scope at launch | Mobile work |

### 7.2 Missing from the decisions list (found in this pass)

| # | Missing decision | Why it blocks | Status |
|---|---|---|---|
| N-1 | **Business status of the 500 exception**: C-12 states it as confirmed while C-5 states "exactly 500" and §5 says undetermined (X-1). Management must say which is authoritative before D-4 can be answered | WP-3 inputs, AT-03/AT-04 | REQUIRES BUSINESS APPROVAL |
| N-2 | **Whether a guide may ever change `status` other than through review** (S-7). If the answer is "no", a `WITH CHECK`/column privilege is an engineering fix; if "yes" (e.g. self-declared correction), the state machine and the charge step must allow it | WP-1 policy, WP-3 function, WP-4 handler | REQUIRES BUSINESS APPROVAL + REQUIRES ENGINEERING DECISION |
| N-3 | **Receipt/statement/GST treatment** of the credit movement (M-8) | Ledger reference, guide-facing statement, exports | REQUIRES BUSINESS APPROVAL |
| N-4 | **What happens to a pending (charged) submission when the guide account is deleted** — `ON DELETE CASCADE` today would delete the submission row and leave the ledger row referencing a deleted id (M-9) | FK behaviour, ledger integrity, audit trail | REQUIRES ENGINEERING DECISION (and product: refund or not) |
| N-5 | **Cross-guide duplicate rule** — same student/institution/course/year submitted by two guides, both charged (M-10) | Uniqueness predicate, duplicate review step | REQUIRES BUSINESS APPROVAL |
| N-6 | **Whether the legacy `crm.credit_holds` table is part of the reservation design** (M-3) | WP-1/WP-3; the wallet read model already reads holds | REQUIRES ENGINEERING DECISION |
| N-7 | **Error contract** for "insufficient purchased credits" and for "not pending" (M-11): status code and message the guide UI shows | API contract, guide UI, tests | REQUIRES ENGINEERING DECISION |
| N-8 | **Repository visibility** (S-4): if the GitHub repository is public, the four internal documents are public on GitHub even after the relocation | The task's intent ("not publicly accessible") | REQUIRES BUSINESS APPROVAL |

---

## 8. Recommended corrections, by severity

Severity: **S1** blocks correct implementation or leaves a live defect;
**S2** a gap that must be closed before the dependent work package;
**S3** correctness/hygiene; **S4** wording.

| # | Correction | Severity | Owner | Notes |
|---|---|---|---|---|
| C-1 | Decide D-1, D-4, D-5 (charge timing, who pays, refunds) and the C-5/C-12 contradiction before writing any ledger SQL | **S1** | product/finance | Blocks WP-2/WP-3 and every money test |
| C-2 | Resolve the C-5 vs C-12 vs D-4 vs §5 contradiction in `AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md`: move C-12 out of the "confirmed" table or qualify C-5 | **S1** | business | The document currently asserts a confirmed requirement that it also says is undecided (X-1) |
| C-3 | Decide D-6, D-8, D-3 before WP-1's CHECK/index/policy migrations (dedupe predicate, state vocabulary, student confirmation) | **S1** | business | The three shape the schema; changing them after WP-1 means more forward migrations |
| C-4 | **Fix the dead console link.** `client/web/src/features/admin/audit-docs-panel.tsx:95` links to `/docs/audit/${doc.file}` and the public copies were removed by this pass. Options: (a) make the cards non-linking and show the repository path only, (b) point at the repository (GitHub blob URL) — decide with S-4 in mind, or (c) restore a served mirror (contradicts the internal-only requirement). **Not done here** — it is application source, outside this task's strict rules | **S1** | engineering | Also update the panel comment (lines 4-6) and the text at lines 62-64 ("each document opens as a static Markdown mirror") |
| C-5 | Update the help copy `client/web/src/features/admin/help-content.ts:196-202`, which still says "Each card opens the static Markdown mirror of a document" and cites `docs/audit/` as the source of truth | **S2** | engineering | Source file, not touched here |
| C-6 | Add a decision on the reserve/capture mechanism, noting the existing `sponsor_reserve`/`sponsor_release` precedent (a wallet debit at reserve, a credit at release, no lot restoration) and the legacy `crm.credit_holds` table (X-7, M-3, M-4, M-5) | **S2** | engineering | Without it WP-3 will be written against an assumed ledger shape |
| C-7 | Close the RLS write gap (S-7): restrict the owner guide's write to the columns a guide may set (column privileges or a `WITH CHECK`/trigger) so the state machine and the charge cannot be bypassed | **S2** | engineering | The audit set does not mention this; it is a genuine hole in the "RLS is the gate" model the documents rely on |
| C-8 | Decide D-9 (membership/benefit scope) and either implement or soften the public `/membership` copy (`client/web/src/app/membership/page.tsx:66-67`), which promises a membership the code does not have | **S2** | product | Public copy, not touched here |
| C-9 | Reconcile AT-14 with D-3 (X-4): state that the student read policy exists only if D-3 includes a student step, or state that AT-14 is conditional | **S2** | business | Test contract currently outruns the decision |
| C-10 | Fix the classification bookkeeping in A (R-09 and R-18 listed twice) | **S3** | audit | X-5 |
| C-11 | Align the status naming across the audit set (`verified` vs `approved`) once D-8 is answered, and update A R-14 and D AT-07 together | **S3** | engineering + business | X-3 |
| C-12 | Carry the queue limits (`LIMIT 100` guide, `LIMIT 200` support) into A and D as a known limitation or a work-package item | **S3** | engineering | S-12 |
| C-13 | Note that `DELETE` is not granted to `aarvethu_app` (S-13), so a "delete/correct" flow needs a grant and a policy decision | **S3** | engineering | — |
| C-14 | Consider `CHANGELOG.md:17-34`, which still describes the public mirrors as created — historical, so left as-is; if the project's convention is that the log mirrors the tree, add a short "removed" entry in the next change | **S4** | engineering | Not edited here |
| C-15 | In A §3.1 / D WP-0, replace "next free number is 124; verified by listing … highest seen 119" with the confirmed fact that 123 is the highest and 124 is free | **S4** | audit | K-16 |
| C-16 | In D §0 item 8 / A 2.4, name `sponsor_reserve` / `sponsor_release` as the existing reserve/release precedent (already listed in A 2.4's kind list, but never used as a design precedent) | **S4** | audit | X-7 |

---

## 9. Final readiness assessment

**Document status:** the four documents are relocated (repository-only), intact
and internally consistent about the platform baseline and about the forbidden
effects. Every code claim that was re-read in this pass matched (K-1…K-16);
no code claim was found to be factually wrong. The audit set is usable as the
approval artefact for planning the module.

**Document status per section:**

| Dimension | Verdict |
|---|---|
| Baseline / "what exists today" claims | **VERIFIED** (re-read; all matched) |
| Requirement classifications (A §3) | **PARTIALLY VERIFIED** — factually right for the rows re-read; the bookkeeping has a double-count (X-5); several rows rest on citations not re-read here (§4) |
| Boundary / "must not happen" analysis (B §2) | **VERIFIED** for the existing code; **REQUIRES ENGINEERING DECISION** for the new code's guards (no test exists yet) |
| Open decisions (C §4) | **PARTIALLY VERIFIED** — complete and well-formed, but one confirmed row contradicts another (X-1), and eight decisions the blockers depend on are missing (N-1…N-8) |
| Implementation plan (D §2) | **REQUIRES BUSINESS APPROVAL** — WP-1/WP-2 cannot be finalised before D-6/D-8/D-15, and WP-3 cannot start before D-1/D-4/D-5 + the mechanism decisions (C-6) |

**Ready for implementation planning?** **Yes, as the approval artefact — no, as
an implementation order.**

- **Ready now:** WP-0 (decisions), the documentation work packages (WP-8), and
  the *shape* of WP-1/WP-2 (additive migrations, enum in its own file, guard
  registration) — plus the non-behavioural schema work that does not depend on
  pricing (adding nullable columns and the guard entries).
- **Not ready:** WP-3 (the charge function), WP-6 (student confirmation,
  depends on D-3) and WP-7 (membership/benefits, depends on D-9). AT-03, AT-04,
  AT-05, AT-08, AT-11, AT-12, AT-13 and AT-14 cannot be turned into runnable
  tests until D-1/D-3/D-4/D-5/D-6/D-8/D-9 are answered.

**Blocking decisions (business):** D-1, D-4, D-5, D-6, D-8, D-9, plus the
new N-1 (C-5 vs C-12), N-2 (guide write on status), N-3 (receipt/tax), N-5
(cross-guide duplicate) and N-8 (repository visibility).

**Blocking technical evidence (not yet gathered):**

1. No runtime verification of anything: no migration applied, no test run, no
   request made (this pass included; no shell was available).
2. The **production** schema/migration state is unknown; `cmd/migrate --verify`
   and `cmd/rls_test` have not been run.
3. `fn_consume_credit_lots` / `fn_expire_credit_lots` bodies were not re-read
   here, so "lots cannot be restored" (M-4) is asserted on the absence of a
   cited primitive, not on a read of both functions.
4. The web-test runner status (`.github/workflows/verify.yml`, `docs/RISKS.md`
   R-05) was not re-read here, so the "web tests are not a gate" statement
   remains UNVERIFIED.
5. The RLS write gap (S-7) has no test; `cmd/rls_test` is manual.
6. Repository visibility (S-4) is not knowable from the repository.
7. V4 (the only requirement source besides the brief) is a target
   specification, not deployed behaviour.

**Overall:** documentation ready for management sign-off on **planning**; **not
ready for implementation** of the credit charge, student confirmation or
benefits until the blocking business decisions above are answered and the
mechanism decisions (reserve/capture representation, lot restoration, RLS write
restriction, error contract) are made.

---

## 10. Files changed by this validation pass

| File | Change | Kind |
|---|---|---|
| `client/web/public/docs/audit/AARVETHU_REQUIREMENTS_TO_CODEBASE_MAPPING.md` | deleted (public mirror) | move |
| `client/web/public/docs/audit/AARVETHU_EXTERNAL_ADMISSION_IMPACT_ANALYSIS.md` | deleted (public mirror) | move |
| `client/web/public/docs/audit/AARVETHU_UNRESOLVED_BUSINESS_DECISIONS.md` | deleted (public mirror) | move |
| `client/web/public/docs/audit/AARVETHU_IMPLEMENTATION_AND_TEST_PLAN.md` | deleted (public mirror) | move |
| `client/web/public/docs` (directory, with its `audit/` child) | deleted (empty after the four deletions) | move |
| `docs/audit/*.md` (all four) | **unchanged** content; now the only copy | — |
| `docs/client-web-architecture.md` §6.1bp | the mirrors bullet rewritten to record the removal, the repository-only location and the console's now-dead link; cross-reference to this report added | documentation correction |
| `docs/README.md` "File index" | one row added indexing `audit/` | documentation correction (index) |
| `docs/audit/AARVETHU_AUDIT_DOCUMENTATION_VALIDATION.md` | created (this report) | new |

**Not changed, deliberately:**

- No application source: `client/web/src/features/admin/audit-docs-panel.tsx`,
  `help-content.ts`, `admin-area.tsx`, `nav-config.ts` — untouched, per the
  strict rule; their now-stale mirror references are defects C-4 and C-5.
- No schema, migration, route, DTO, config or dependency; nothing installed.
- `CHANGELOG.md` — history, left as written (C-14).
- The four audit documents themselves — meaning preserved verbatim.
- `docs/README.md`'s `Last verified:` date — left as `2026-12-06` because the
  current date was not established in this session; update it when the date is
  known (the file's own rule 5).
- Nothing committed or pushed; the working tree holds these changes uncommitted.

**Could not be checked:** no build, test or migration was run (no shell on this
device); repository visibility, production schema state and V4's status as
deployed behaviour remain unverified.

---

> **Superseded 2026-12-31 (ADR-0003).** D-3, D-5, D-7, D-9 conflicts resolved: pre-link student consent is mandatory (7 days), Support verifies then Super Admin decides, refunds get a 30-day expiry floor, proof upload is mandatory, and the Second Dashboard scope is fixed at 13 modules. See `docs/decisions/ADR-0003-dec31-external-admission-and-guide-terms.md`.
