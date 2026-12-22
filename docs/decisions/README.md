# Architecture Decision Records

Newest first. Each ADR records one decision: the date, the context, the
decision, what it supersedes and what it must not be cited as permission for.
An ADR is append-only — a later decision supersedes it with a new record rather
than editing the old one (the same discipline as `server/migrations/`, AGENTS.md
§3.10).

| ADR | Date | Decision | Status |
|---|---|---|---|
| [ADR-0002](./ADR-0002-agents-guide-refactor-and-truth-audit.md) | 2026-12-21 | Agents guide refactor and code-truth audit (AGENTS.md ≤200 lines, archived incident history, stale-doc fixes) | Accepted |
| [ADR-0001](./ADR-0001-three-layer-engineering-foundation.md) | 2026-12-06 | Three-layer engineering foundation: knowledge base, Graphify structural intelligence, automated verification | Accepted |

## Template

```
# ADR-NNNN — <decision in one line>

**Date.** YYYY-MM-DD
**Status.** Proposed | Accepted | Superseded by ADR-NNNN

**Context.** What the code does today and what problem that causes, with
`file:line` evidence.
**Decision.** What changes, and where (files).
**Consequences.** What becomes true, what stays untouched.
**Superseded.** Any earlier rule or deviation this replaces.
**Not permission for.** What this ADR deliberately does not decide.
```
