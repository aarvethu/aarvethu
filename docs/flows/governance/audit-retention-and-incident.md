---
flow_id: governance/audit-retention-and-incident
domain: governance
tier: spine
status: Active
coverage: PARTIAL
mismatch: none
roles: [support, admin, system]
entities:
  - system.audit_log
  - system.incident_log
  - system.incident_log_default
  - platform.login_attempts
statuses_events:
  - unresolved
  - resolved
  - ignored
source_globs:
  - server/internal/platform/db/audit_retention.go
  - server/migrations/096_v4_audit_log_retention.sql
  - server/internal/platform/incident/fingerprint.go
  - server/internal/platform/incident/recorder.go
  - server/internal/platform/incident/sanitize.go
  - server/internal/platform/incident/store.go
  - server/internal/platform/middleware/ratelimit.go
  - server/internal/domain/incidents/handler.go
  - server/internal/platform/config/config.go
  - server/cmd/cleanup/**
tests:
  - server/internal/platform/db/audit_retention_test.go
  - server/internal/platform/db/schema_test.go
  - server/internal/platform/db/data_repairs_test.go
  - server/internal/platform/incident/fingerprint_test.go
  - server/internal/platform/incident/recorder_test.go
  - server/internal/platform/incident/sanitize_test.go
  - server/internal/platform/incident/store_test.go
  - server/internal/platform/middleware/ratelimit_test.go
adrs:
  - docs/decisions/ADR-0002-agents-guide-refactor-and-truth-audit.md
last_verified: null
verify: cd server && go test ./internal/platform/db ./internal/platform/incident ./internal/platform/middleware
---

# Flow: governance/audit-retention-and-incident

Two adjacent operational-trail guarantees: `system.audit_log` is append-only
with permanent protected classes, and 5xx/panic/client-crash incidents are
captured asynchronously with a public `ERR-XXXXXXXX` reference.

## Trigger

Any mutation writes an audit row; a scheduled nightly 00:00 IST cleanup prunes
eligible operational audit rows; a request logs WARN/ERROR/CRITICAL, panics,
or a client reports a crash.

## Actors and permissions

- **System/cleanup job:** the only path allowed to DELETE non-permanent audit
  rows, via `system.fn_prune_audit_log` gated by GUC/definer
  (migration 096).
- **Any user:** cannot UPDATE or DELETE audit rows; UPDATE always raises
  (migration 096 triggers).
- **Admin/Super Admin:** reads the Incidents console
  (`server/internal/domain/incidents/handler.go`); incident writes come from
  the middleware recorder, never directly from client-supplied severity.
- **Unauthenticated client:** `POST /api/incidents` is the one intentional
  unauthenticated mutation (fingerprint-deduped, strict/IP-limited, 8 KB cap).

## Preconditions

- Migration 096 applied; migration 071 is superseded (no 7-day purge).
- `AUDIT_LOG_RETENTION_DAYS` >= 30 (`server/internal/platform/config/config.go`),
  default 1 year; IST fixed zone (`audit_retention.go`).
- Incident capture configured (`INCIDENT_CAPTURE_ENABLED`, queue size, flush
  interval, sample rate); partitions exist (migration 068 and appended months).
- Request ID present or generated; `X-Request-ID` regex validated.

## Main path

1. A mutation writes `system.audit_log`; the trigger refuses UPDATE and
   protected-class DELETE (migration 096).
2. Nightly `audit_retention.go` computes the next run at 00:00 IST
   (`NextPruneRun`) and calls `system.fn_prune_audit_log(cutoff)`
   (`PruneAuditLog`); only non-permanent rows older than the window are
   deleted.
3. Middleware builds an `incident.Entry`; `incident.Recorder` enqueues on a
   bounded channel and batches to `system.incident_log` off the request tx
   (`server/internal/platform/incident/recorder.go`).
4. Sanitiser strips emails/mobiles/JWTs/tokens/cookies/DSNs before storage
   (`server/internal/platform/incident/sanitize.go`); fingerprint dedupes
   repeated client/panic events (`fingerprint.go`).
5. 5xx responses mint a stable public code `ERR-XXXXXXXX` in
   `X-Incident-Id`; clients surface it and report via `POST /api/incidents`.
6. Admin Incidents tab lists/investigates and changes status
   `unresolved → resolved|ignored`; cleanup archives old partitions and
   prunes past retention via definer functions.

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| UPDATE any audit row | exception, refused | migration 096 trigger |
| DELETE protected class (financial/consent/credit/moderation/auth) | exception, refused | `fn_audit_row_is_permanent` in migration 096 |
| DELETE non-permanent inside window | refused | migration 096 guard |
| incident queue full | dropped with counter; never blocks request | `incident/recorder.go` |
| duplicate client crash fingerprint | deduped, not re-inserted | `incident/fingerprint.go` |
| sensitive data in message | sanitised before store | `incident/sanitize.go` |
| unauthenticated incident spam | 429/rate limit + 8 KB cap + dedupe | `middleware/ratelimit.go`, `/api/incidents` |
| INFO/DEBUG log | never creates incident | middleware capture rules |

## Data and side effects

`system.audit_log` (append-only), `system.incident_log` (mutable, partitioned,
monthly partitions), R2 incident archive (gzip JSONL by cleanup), audit/incident
retention config, and queue counters. Audit protection never weakens RLS.

## Verification

- **Acceptance tests (PARTIAL):**
  - `server/internal/platform/db/audit_retention_test.go`
  - `server/internal/platform/db/schema_test.go`
  - `server/internal/platform/db/data_repairs_test.go`
  - `server/internal/platform/incident/fingerprint_test.go`
  - `server/internal/platform/incident/recorder_test.go`
  - `server/internal/platform/incident/sanitize_test.go`
  - `server/internal/platform/incident/store_test.go`
  - `server/internal/platform/middleware/ratelimit_test.go`
- **Verify command:** `cd server && go test ./internal/platform/db ./internal/platform/incident ./internal/platform/middleware`
- **Not verified:** partition archive/prune against a real Postgres and R2,
  plus the nightly cleanup binary, were not run for this docs change
  (`last_verified: null`).

## Out of scope / not permission for

Does not permit shortening retention below 30 days, editing/deleting audit
history, adding a direct incident write path, storing request bodies or card
PII, or weakening RLS/rate limits. Incident records are not the audit trail.

## Change history

- 2026-12-23 — initial deep-traced spine spec; line refs removed from the
  contract sections.
