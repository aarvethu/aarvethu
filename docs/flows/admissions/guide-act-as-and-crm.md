---
flow_id: admissions/guide-act-as-and-crm
domain: admissions
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [guide, student]
entities:
  - crm.leads
  - crm.crm_students
  - crm.crm_notes
  - crm.crm_stage_log
  - crm.lead_events
  - crm.guidance_requests
  - crm.access_grants
statuses_events:
  - new
  - contacted
  - profile
  - forms
  - submitted
  - payment_pending
  - locked
  - won
  - lost
source_globs:
  - server/internal/domain/guide/handler.go
  - server/internal/domain/guide/crm_service.go
  - server/internal/domain/guide/contact_service.go
  - server/internal/domain/guide/mappings.go
  - server/internal/domain/admissions/service.go
  - client/web/src/features/guide/crm/**
  - client/web/src/features/guide/tabs/crm.tsx
  - client/web/src/features/guide/tabs/connect.tsx
  - client/web/src/features/guide/tabs/assist.tsx
  - client/web/src/features/guide/tabs/leads.tsx
tests:
  - server/internal/domain/guide/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: admissions/guide-act-as-and-crm (DRAFT leaf)

Guide-assisted application creation ("act as student") and the guide CRM.

## Trigger
A guide creates/tracks an application on behalf of a consented student.

## Actors and permissions
Guide acts only for its own acquired/consented students; student consent is
required and server-checked; the student retains ownership.
Guide routes (`/api/guide/*` in `guide/handler.go`): CRM
(`/crm`, `/crm/{id}/stage`, `/crm/{id}/follow-up`, `/crm/{id}/notes`,
`/crm/{id}/timeline`, `/crm/{id}/profile`, `/crm/{id}/notify-payment`,
`/crm/{id}/complete`) and act-as (`PATCH /act-as/{studentId}/profile`,
`POST /act-as/{studentId}/eligibility`, draft/application
`/act-as/{studentId}/applications[/submit]`).

## Preconditions
The student must be present in the guide's CRM row with an active access grant
(`crm.AccessGranted`); submission is refused with 403 otherwise. Eligibility
delegates to the single admissions implementation
(`admissions.CheckEligibility`). CRM stages are the 9 `crm_stage` enum values
(`new, contacted, profile, forms, submitted, payment_pending, locked, won,
lost`, migration 041).

## Main path
Guide updates the student's profile/draft (step 0–5) via act-as endpoints; on
submit the student's CRM stage must be `forms`, `submitted` or
`payment_pending` (400 otherwise); `SubmitActAsApplication` creates the
application through the admissions service, advances `forms → submitted`,
records the stage log, and publishes guide-CRM and student notification events.

## Edge cases and refusals
Missing consent/grant (`active student access grant required`), wrong stage, absent
crm row, wrong role or cross-guide access is refused; no silent ownership transfer.

## Data and side effects
`admissions.applications`, `crm.leads`, `crm.crm_students`,
`crm.crm_stage_log`, guide CRM rows, notifications, audit.

## Verification
- Tests on disk: `server/internal/domain/guide/service_test.go`,
  `server/internal/integration/v4ops/student_consent_test.go`.
- Consent routes (`student/consent_handler.go`): `GET /api/student/consents`,
  `POST .../grant`, `POST .../revoke`; state is `crm.access_grants` with same-tx
  `system.audit_log` (`student.consent.grant` / `student.consent.revoke`).
- Verify command: `make verify`; deep trace/run pending (`last_verified: null`).

## Open gaps
- College permission consent has no table or gate; only guide grants exist.
- `access_grants` stores no scope metadata; duration is the fixed 7-day window.
- Resolved 2026-12-26: migration `143_v4_enforce_consent_expiry.sql` makes `crm.fn_guide_reveal_contact` require `expires_at IS NULL OR expires_at > now()` on both consent branches, matching `guide/repository.go`, so an expired 7-day grant no longer reveals contact.

## Out of scope / not permission for
Does not permit acting without recorded consent or bypassing ownership/RLS.
