# Architecture Decision Records

Newest first. Each ADR records one decision: the date, the context, the
decision, what it supersedes and what it must not be cited as permission for.
An ADR is append-only — a later decision supersedes it with a new record rather
than editing the old one (the same discipline as `server/migrations/`, AGENTS.md
§3.10).

| ADR | Date | Decision | Status | Supersedes |
|---|---|---|---|---|
| [ADR-0003](./ADR-0003-dec31-external-admission-and-guide-terms.md) | 2026-12-31 | Dec 31 external-admission workflow and Guide Terms (G01–G13) | Accepted | D-3/D-5/D-7/D-9 loose/optional readings (superseded audit reports, removed 2026-12-25); V4 §09 activation-fee exemption; V4 §11 free-lead row for external activations |
| [ADR-0002](./ADR-0002-agents-guide-refactor-and-truth-audit.md) | 2026-12-21 | Agents guide refactor and code-truth audit (AGENTS.md ≤200 lines, archived incident history, stale-doc fixes) | Accepted | — |
| [ADR-0001](./ADR-0001-three-layer-engineering-foundation.md) | 2026-12-06 | Three-layer engineering foundation: knowledge base, Graphify structural intelligence, automated verification | Accepted | — |

## Rules

- Newest first. A new ADR must name what it supersedes (or `—`) in the
  `Supersedes` column of this index and in its own `**Supersedes.**` line.
- Use `ADR-TEMPLATE.md` for new records; never edit an accepted ADR.

## Template

See [`ADR-TEMPLATE.md`](./ADR-TEMPLATE.md).
