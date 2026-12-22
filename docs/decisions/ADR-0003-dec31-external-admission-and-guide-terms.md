# ADR-0003 — Dec 31 external-admission workflow and Guide Terms (G01–G13)

- Date: 2026-12-31 (recorded 2026-12-22)
- Status: Accepted
- Supersedes: D-3, D-5, D-7, D-9 loose/optional readings in `docs/audit/*`, the V4 §09 "AARVETHU-sourced lead: no extra activation fee" exemption, and the V4 §11 free-lead row for external activations.
- Must not be cited as permission for: removing server-side role gates, mocking R2/DB in tests, auto-reinstating suspended guides, or showing sample/fictional data as live.

## Canonical rules (one per UI flow)

1. **Direct AARVETHU admission.** On `confirmed`, the student receives free membership automatically (₹0, 0 credits), deduplicated on `(student_user_id, college_id, academic_year, verified_admission_record)`.
2. **External activation.** Every external admission activation costs **500 credits once**, from the payer's wallet (Guide or College Partner), never the student: AARVETHU-sourced lead, guide's own student, and College Partner activation share the same rule. No duplicate or annual charge.
3. **Pre-link student authorization.** A valid student account consents before linking (`authorized_at`, `consent_version`). Unanswered consent expires after 7 days with reminders on Day 3 and Day 6, then auto-reject + refund on Day 7 (measured from submission for consent, and from the `needs_proof` deadline for proof). **Support Admin verifies proof first → Super Admin decides.** A Wrong Link / Dispute revokes the wrong link and its membership (never other valid memberships), restores 500 credits to the original payer after verification, preserves the immutable audit trail, and forbids auto-relink.
4. **Refund expiry floor.** Rejected/expired refunds restore each original lot slice with expiry `GREATEST(original_expiry, refund_date + interval '30 days')` and record the revised expiry in the wallet ledger note.
5. **Mandatory admission proof.** PDF/JPG/PNG ≤ 5 MB uploaded to private R2 under `external-admissions/{claim_id}/…`, retained 3 years from the final decision, secure-deleted after retention. An unchecked declaration (`v1`) is required. Approval is blocked without verified proof and declaration. Existing no-proof pending claims move to `needs_proof` with a 7-day deadline (Day 3/6 reminders, Day 7 auto-reject + refund).
6. **Second Dashboard (all 13 modules).** My Admission, My Campus, Digital Student ID, Certificates, Learning Hub, Career Hub, Student Benefits, NILA AI, Academic Grievance, Government Connect, AARVETHU Support, Notifications, Profile & Settings. Zero sample/fictional items shown as live. Academic Grievance uses its own tables and never `engagement.support_tickets`. Government Connect lists the 11 verified `.gov.in` links from `NILA_500.xlsx`. NILA AI is zero-ML Postgres (`pg_trgm` + `tsvector` + Tanglish aliases) with a safety override (`112`, `1800-180-5522`) and a PII scrubber, importing `NILA_500.xlsx` (blank answers, duplicates and non-student rows rejected).
7. **Status vocabulary.** Database statuses are `pending`, `needs_proof`, `support_verified`, `verified` (shown as Approved), `rejected`, `disputed`. Dispute state is separate (`none`, `open`, `upheld`, `dismissed`).
8. **Guide Terms register (G01–G13).** Immutable `system.legal_acceptances` row per acceptance (`actor_id`, `agreement_id`, `version`, `text_hash`, `accepted_at`, `action`, `ref_id`, `outcome`). Server-side gate before G01–G13 actions; checkboxes unchecked by default; optional marketing/location consents remain separate; G13 exposes downloadable history.
9. **Suspended guides.** A suspended guide cannot submit new external admissions (`131_`); existing claims stay reviewable, the decision notification wording is explicit, and there is no auto-reinstatement.
10. **Typed 5-role notifications.** Guide, College Partner, Student, Support Admin, Super Admin receive `event_code`-typed rows in `engagement.notifications` for submit, reminders, `needs_proof`, `support_verified`, dispute, approve and reject.

## Consequences

- Forward migration `135_v4_dec31_external_admission_workflow.sql` adds the columns, constraints, functions, legal register, grievance and NILA tables. Applied migrations 129–134 stay untouched.
- `Guide_Terms.pdf` is not present in this repository; the agreement registry binds IDs `G01`–`G13` and version hashes, and the full legal text must be imported before publishing.
- `NILA_500.xlsx` is present at the repository root: `cmd/nila-import` imports its QA sheet into `engagement.nila_kb` (rejecting blank answers, duplicates and non-student rows) and the 11 verified `.gov.in` links from its Sources sheet seed `engagement.government_connect_links` (migration `137_`).
- Second Dashboard Digital Student ID (`GET /student/digital-id`) and Government Connect (`GET /student/government-connect`) are backed by migration `137_` and wired in `client/web` (`/student-id`, `/government-connect`, 13 modules in `lib/campus-modules.ts`).
