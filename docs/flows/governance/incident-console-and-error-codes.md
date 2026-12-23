---
flow_id: governance/incident-console-and-error-codes
domain: governance
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, support]
entities:
  - system.incident_log
  - system.incident_log_default
statuses_events:
  - unresolved
  - resolved
  - ignored
source_globs:
  - server/internal/domain/incidents/**
  - server/internal/platform/incident/**
  - server/internal/admin/incidents.go
  - shared/contracts/gateway-contracts.ts
  - client/web/src/features/admin/incidents-panel.tsx
  - client/web/src/features/admin/incident-detail-dialog.tsx
  - client/web/src/features/admin/incident-trend-chart.tsx
  - client/web/src/lib/incident.ts
  - client/web/src/lib/incident-bridge.tsx
  - client/web/src/app/error.tsx
  - client/web/src/app/global-error.tsx
  - client/web/src/components/ui/friendly-error.tsx
tests:
  - server/internal/platform/incident/fingerprint_test.go
  - server/internal/platform/incident/sanitize_test.go
  - server/internal/platform/incident/recorder_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: governance/incident-console-and-error-codes (DRAFT leaf)

Admin Incidents console, client crash reporting and `ERR-XXXXXXXX` references.

## Trigger
A 5xx/panic/critical log or client crash is captured; admin opens Incidents.

## Actors and permissions
Middleware/recorder writes incidents; admin/support read and triage; one
unauthenticated `POST /api/incidents` path is deduped and rate-limited.

## Preconditions
Incident capture enabled; bounded queue/partitions present.

## Main path
Error → fingerprint dedupe → sanitised entry → async batched insert → 5xx
response carries `X-Incident-Id`; client surfaces reference and reports once.

## Edge cases and refusals
INFO/DEBUG never captured; 4xx counters only; queue-full drops counted.

## Data and side effects
`system.incident_log` partitions, R2 archive, client incident bridge.

## Verification
- Tests on disk: `server/internal/platform/incident/fingerprint_test.go`, `server/internal/platform/incident/sanitize_test.go`, `server/internal/platform/incident/recorder_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit storing request bodies/PII or bypassing dedupe/rate limits.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub.
