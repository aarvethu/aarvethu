---
flow_id: external-admissions/guide-terms-and-agreements
domain: external-admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, college]
entities:
  - crm.guide_agreements
  - crm.guide_profiles
  - system.terms_documents
  - system.legal_acceptances
  - catalog.college_contract_terms
statuses_events:
  - approved
  - published
source_globs:
  - server/internal/domain/v4ops/dec31.go
  - server/migrations/135_v4_dec31_external_admission_workflow.sql
  - server/internal/admin/contracts.go
  - client/web/src/features/admin/partner-contracts-panel.tsx
  - client/web/src/app/guide-agreement/**
tests:
  - server/internal/e2e/external_admission_e2e_test.go
  - server/internal/domain/v4ops/handler_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: external-admissions/guide-terms-and-agreements (DRAFT leaf)

Guide Terms G01–G13 agreement display, re-consent and acceptance persistence
(ADR-0003 rule 8).

## Trigger
Guide or College Partner opens any gated G01–G13 action (accept offer,
external admission, payout, data sharing, etc.); admin publishes the guide
partner agreement text.

## Actors and permissions
- Guide owns its acceptances and records them for itself.
- Admin manages guide contract terms/agreement documents
  (`crm.guide_agreements`, migration 098/101–102; `/guide/agreement`,
  `admin/contracts.go`).
- G01–G13 binding text is code-owned in `server/internal/domain/v4ops/dec31.go`
  (`agreementsWithHash`, sha256 `text_hash`); admin does not publish G01–G13.
  The public `/guide-agreement` page instead renders the
  `guide_partner_agreement` legal document from `/api/legal/terms`.

## Preconditions
- Guide/College session.
- Client submits the current agreement id, version and 64-char sha256
  `text_hash` matching the server's canonical text.
- Every G01–G13 action is gated **server-side** by the `HasLegalAcceptance`
  check; a client-side checkbox alone never authorises the action.
- G01–G13 checkboxes render **unchecked by default** on first presentation and
  re-consent is required when the version/text hash changes. Optional
  marketing and location consents remain separate checkboxes/consents, never
  bundled into a terms acceptance.
- A suspended guide cannot submit new external admissions
  (`server/migrations/131_*`, `trg_block_suspended_guide_submission`;
  migration 135 raises `42501`). Existing claims remain reviewable with
  explicit decision wording; there is no auto-reinstatement.

## Main path
1. `GET /api/guide/legal/agreements` returns G01–G13 with hashes.
2. `POST /api/guide/legal/accept` validates id, version and `text_hash`; a
   mismatch returns 400; a matched acceptance is appended to the immutable
   `system.legal_acceptances` row (`actor_id`, `agreement_id`, `version`,
   `text_hash`, `accepted_at`, `action`, `ref_id`, `outcome`; migration 135).
3. `GET /api/guide/legal/acceptances` returns the actor's acceptance history
   for G13 (downloadable history).
4. External-admission submission requires the current G09 declaration (v1),
   enforced by the dec31 submit path.

## Edge cases and refusals
Unknown agreement id, hash mismatch or stale version is refused; acceptances
are immutable (DB trigger rejects UPDATE/DELETE); a suspended guide's new
external-admission submission is refused with `42501`; no auto-accept and no
bundled marketing/location consent.

## Data and side effects
`system.legal_acceptances`, `crm.guide_agreements`,
`system.terms_documents`, `catalog.college_contract_terms`, audit rows.

## Verification
- Tests on disk: `server/internal/e2e/external_admission_e2e_test.go`, `server/internal/domain/v4ops/handler_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit auto-accepting terms, editing stored acceptances, bundling
marketing/location consent into terms, or auto-reinstating suspended guides.
`Guide_Terms.pdf` is not in this repository; the registry binds IDs and hashes
and the full legal text must be imported before publishing.
