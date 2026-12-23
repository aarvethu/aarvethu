---
flow_id: admin/superadmin-console
domain: admin
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin]
entities:
  - system.app_config
  - platform.users
  - platform.login_attempts
  - system.audit_log
  - system.college_categories
  - catalog.colleges
statuses_events:
  - approved
  - suspended
  - published
source_globs:
  - server/internal/admin/**
  - client/web/src/features/admin/**
  - client/web/src/features/shared/**
  - client/web/src/app/admin/**
  - client/web/src/app/superadmin/**
tests:
  - server/internal/admin/pricing_test.go
  - server/internal/admin/service_test.go
  - server/internal/admin/contracts_test.go
adrs: []
last_verified: null
verify: cd server && go test ./internal/admin
---

# Super-Admin console operations

> Compact `DRAFT` leaf stub. Deep-trace before changing behaviour.

## Trigger
A Super-Admin signs into `/admin/dashboard` or `/superadmin` and acts on users,
colleges, categories, audit history or login attempts.

## Actors and permissions
- `admin`: list/create/update/suspend college accounts, manage users and
  categories, read the audit log (`system.audit_log`) and login attempts.
- Support and other roles are refused by the admin role gate.

## Preconditions
- Authenticated admin session minted by `identity/session-and-role-auth`.
- RLS context set by the auth middleware.

## Main path
1. Web admin console calls `GET/POST/PATCH /admin/*` endpoints.
2. `server/internal/admin` handler validates the payload, service applies
   business rules and the repository persists inside one transaction.
3. Mutations write an `system.audit_log` row and return the updated record.

## Edge cases and refusals
- Non-admin role: `403` from the role gate.
- Duplicate college/user identifiers: documented conflict from the service.
- Failed login attempts are listed from `platform.login_attempts` read-only.

## Data and side effects
- Tables: `system.app_config`, `platform.users`, `platform.login_attempts`,
  `system.audit_log`, `system.college_categories`, `catalog.colleges`.
- Feature-specific panels (site pages, incidents, trust rules, pricing, growth
  config, guide verification) live in their own flows and are linked through
  shared `system.*` entities.

## Verification
- Tests: `server/internal/admin/pricing_test.go`,
  `server/internal/admin/service_test.go`,
  `server/internal/admin/contracts_test.go`.
- Verify command: `cd server && go test ./internal/admin`.

## Out of scope / not permission for
Does not permit bypassing the admin role gate, editing audit rows, or changing
pricing/trust rules outside their owning flows.

## Change history
- 2026-12-23: created to map previously unmapped admin console files.
