# Flow: <flow-slug>

**Status.** Draft | Active | Superseded by ...
**Last verified.** YYYY-MM-DD (commit `<sha>`, `<exact verify command>`)
**ADRs.** `docs/decisions/ADR-NNNN-...md` (what decision bounds this flow)
**Surfaces.** Go API / web (`client/web`) / mobile (`client/mobile`)

<!-- Keep this file <= 150 lines. Crisp rules, not essays. No task queue here. -->

## Trigger

What the user or system does that starts this flow.

## Actors and permissions

Who may act, which role gate and RLS/ownership rule applies (cite `file:line`).

## Preconditions

Required state, entitlements, consent, session or feature flag.

## Main path

1. Step — outcome (`path/to/file.go:NN`).
2. ...

## Edge cases and refusals

| Case | Documented response | Where enforced |
|---|---|---|
| duplicate submit | 409 `<CODE>` | `path:line` |
| stale / unauthenticated | 401/403 `<CODE>` | `path:line` |

## Data and side effects

Tables, ledgers, audit rows, notifications, retention rules.

## Verification

- **Acceptance tests:** `path/to/test_file.go` — scenario covered (COVERED | PARTIAL).
- **Verify command:** exact command that exits `0` only when the flow holds.
- **Not verified:** flows needing real credentials/devices (say so plainly).

## Out of scope / not permission for

What this spec does not decide and must not be cited for.

## Change history

- YYYY-MM-DD — summary (`docs/flows/changes/archive/YYYY-MM-DD-<slug>.md`)
