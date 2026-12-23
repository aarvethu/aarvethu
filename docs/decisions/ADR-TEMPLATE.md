# ADR-NNNN — <decision in one line>

- Date: YYYY-MM-DD
- Status: Proposed | Accepted | Superseded by ADR-NNNN
- Supersedes: ADR-NNNN / rule / deviation — or `—` (nothing)
- Deciders: <roles/people>
- Related flows: `docs/flows/<domain>/<flow-id>.md` (or `—`)

## Context

What forced a decision; cite evidence (code, migration, test, request).

## Decision

The rule in plain language, including what the server owns and what clients
must not decide.

## Alternatives considered

Other options and why each was rejected.

## Consequences and enforcement

What changes, which layer enforces it (RLS, role gate, migration, decoder,
rate limit, test), and what remains unverified.

## Enforcement

- Tests: `<real test paths>`
- Verify command: `<exact command>`
- Drift check: `node scripts/check-flows.mjs`

## Supersedes

Old ADR / rule / deviation this replaces and how it remains cited. Old ADRs
are append-only and never edited.
