---
name: forensic-audit
description: Read-only four-layer trace to run before fixing any bug that a user can see — client payload and draft state, route middleware and request decoding, repository SQL and conflict handling, then the migration constraints that actually decide the outcome. Produces file:line evidence before a single line of production code changes.
---

# Forensic audit (AARVETHU)

Use this skill at the start of every bug fix. It is **read-only**: it ends with a
written trace, not a patch. Skipping it is how a "fix" lands on the wrong layer —
a client retry loop that looks like a UI bug is usually a `409` envelope the
client never parsed, and a duplicated row is usually a missing unique constraint,
not a missing guard.

## Rule: Trace before you touch

1. Do not edit production code, migrations, tests or configuration until the four
   layers below are filled in with `path:line` citations you have read yourself.
2. If you cannot fill a layer, say which one is unknown and why. An unknown layer
   is not a pass — it is the next thing to instrument.
3. The trace goes in the final message (or the bug's issue) verbatim: layer,
   `file:line`, the value/behaviour observed.
4. Only then write the failing reproduction test, then the fix (AGENTS.md §3.15).

## Layer 1 — client state and payload

The request that leaves the browser or the phone, and the state that produced it.

- Request construction: `client/web/src/lib/api-client.ts` (`api()` at
  `:~327`, `ApiError` at `:~47`) and the mobile transport
  `client/mobile/src/lib/request.ts` + `client/mobile/src/lib/transports/`.
- Error parsing: does the client read `body.code` / `body.message`, or only
  `body.error`? A server `409` that surfaces as "Something went wrong" means the
  parser dropped the code. Record which branch ran.
- Draft/stale state: `localStorage` readers/writers (for example
  `client/web/src/features/admin/site-pages/site-pages-panel.tsx:~99`) and
  `AsyncStorage` on mobile. A replay of a stale draft is a Layer 1 fact.
- Record: method, path, headers that matter (CSRF token, `Idempotency-Key`,
  `X-Request-ID`), the exact body shape, and the serialized draft if one exists.

## Layer 2 — route, middleware and decoding

What the server does before any domain code runs.

- Mount order and middleware chain: `server/internal/router/router.go` (CORS →
  body limit → request id → logger → rate limit → CSRF → auth → RLS → handlers).
- CSRF/auth exemptions: `server/internal/platform/middleware/csrf.go`,
  `auth.go`, and `IsIdentitySelfAuthPath`. A rejected write is often an exempt
  path that is not actually on the list.
- Transaction scope: `server/internal/platform/middleware/rls.go` — every
  non-bypass request runs in one tx that **rolls back on 4xx/5xx**. A handler
  that logs success after a 4xx rollback is invisible in the response.
- Body decoding: `server/internal/platform/http/response.go` (`Decode`,
  `DisallowUnknownFields`) — a field the client sends but the DTO lacks is a
  `400`, not an ignored key.
- Record: the handler `file:line`, the status actually written, and whether the
  tx committed or rolled back.

## Layer 3 — repository SQL and conflict handling

What the domain layer asks the database to do.

- `server/internal/domain/<module>/repository.go` (and `service.go` for
  validation that runs before SQL). Record the statement, its parameters, the
  `WHERE`/`ON CONFLICT` clause, and the error mapping (`ErrNotFound`, `ErrConflict`,
  `pgconn.PgError.Code` → status).
- Check the error translation: a `23505` that becomes a `500`, or an
  `ON CONFLICT DO NOTHING` that makes a double-submit look like a success.
- Cross-check the RLS policy the query runs under — a query that returns zero
  rows for one role and rows for another is a policy fact (Layer 4), not a
  caching bug.

## Layer 4 — migrations and constraints

The schema that decides what is physically possible.

- `server/migrations/*.sql`: the table, unique indexes, `CHECK` constraints,
  triggers and `SECURITY DEFINER` functions the failing path touches. `\d+` the
  real table on a scratch database to confirm the deployed shape matches the
  file (README/AGENTS.md §3.10: applied files are never edited).
- Enum widening, `NOT NULL` cutovers and data repairs
  (`server/db/data_repairs.go`) are common causes of "works locally, 500 in
  production".
- Record: constraint name, the exact violating value, and whether a forward
  migration is required (never an in-place edit of an applied file).

## Output template

```
Layer 1 client   file:line  observed:
Layer 2 route    file:line  status written / tx committed|rolled back:
Layer 3 repo     file:line  SQL + error mapping:
Layer 4 schema   file:line  constraint / policy:
Reproduction     <test name, command, red result>
Fix              <layer the defect actually lives on>
```

## Non-goals

- No edits, no dependency installs, no migrations.
- No guessing at production state: a scratch database confirms schema, nothing
  confirms real production rows from here (AGENTS.md §0).
