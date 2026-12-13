# CLAUDE.md — AARVETHU (Claude Code entry point)

`AGENTS.md` is the single source of truth for this repo (mandate, repo map, hard
rules, docs map, graphify usage, the mobile native boundary, env-file rules, and
§7's CI/CD gate + shell-less agent rules). It is imported below rather than
copied, so the two files can never drift apart: edit `AGENTS.md`, never this file,
when a rule changes.

@AGENTS.md

## Claude Code specifics

- **Runner: probe it.** `make verify-probe` prints `TERMINAL` when the Go/Node
  toolchain is here, so run `make verify` before reporting done; it prints
  `REMOTE` in a shell-less harness, so push the branch and read the `Verify` run
  instead (root `AGENTS.md` → §7). Never fake a local pass and never call a skip
  green.
- **Branches:** `ai/<task-name>` (also `feat/*` or `fix/*`) in a shell-less
  harness — never `main`, never force-push, never merge your own PR. Follow the
  two-commit test-before-fix loop (root `AGENTS.md` → §3.15), open the PR after
  the first `Verify` run, and merge only when the user asked and the `verify`
  job is green.
- Sub-tree rule files also apply: `client/mobile/AGENTS.md` for the app and
  `client/updatedwebui/AGENTS.md` for the reference-only prototype. A more
  specific file wins over this one.
- **Working memory:** during multi-file audits or multi-step implementations keep
  `.opencode/scratchpad.md` up to date after every batch of reads (`file:line`
  facts only), read it first after any context compaction, and empty it once the
  thread is complete and verified. It is gitignored.
- **Graphify first:** when `graphify-out/graph.json` exists locally, run a terse
  `graphify def|callers|callees|importers|chain|outline` lookup (capped,
  `--budget 1500 --depth 2`) before opening a large file set, and
  `graphify update .` after code changes.
- **Native builds are CI-only:** never run `./gradlew` locally (root
  `AGENTS.md` → §3.13); no branch is ever created without an explicit request.
