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

Guide Terms G01–G13 agreement display, re-consent and acceptance persistence.

## Trigger
Guide opens the terms/agreement gate or submits an external-admission claim;
admin publishes the guide partner agreement text.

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

## Main path
1. `GET /api/guide/legal/agreements` returns G01–G13 with hashes.
2. `POST /api/guide/legal/accept` validates id, version and `text_hash`; a
   mismatch returns 400; a matched acceptance is appended to the immutable
   `system.legal_acceptances` table (migration 135).
3. `GET /api/guide/legal/acceptances` returns the actor's acceptance history.
4. External-admission submission requires the current G09 declaration (v1),
   enforced by the dec31 submit path.

## Edge cases and refusals
Unknown agreement id, hash mismatch or stale version is refused; acceptances
are immutable (DB trigger rejects UPDATE/DELETE).

## Data and side effects
`system.legal_acceptances`, `crm.guide_agreements`,
`system.terms_documents`, `catalog.college_contract_terms`, audit rows.

## Verification
- Tests on disk: `server/internal/e2e/external_admission_e2e_test.go`, `server/internal/domain/v4ops/handler_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit auto-accepting terms or editing stored acceptances.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.
- 2026-12-23 — reconciled against `v4ops/dec31.go` and migration 135: G01–G13
  registration is code-owned with hash-checked immutable acceptances; admin
  manages `crm.guide_agreements` separately.
