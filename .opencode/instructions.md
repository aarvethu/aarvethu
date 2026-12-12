# opencode — harness overlay

**Runner: probe it.** `make verify-probe` prints `TERMINAL` when the Go/Node
toolchain is here (run `make verify-all` before reporting done) and `REMOTE` when it
is not (push the branch and read the `Verify` run; never fake a local pass, and
never call a skip green). Never delegate a check this shell can run to GitHub
Actions (root `AGENTS.md` → §7 "CI/CD gate and shell-less agent operation").

Push `feat/*` or `fix/*` only — never `main`, never force-push, never merge your
own PR. `Verify` fires on every branch push, so the first push is already gated;
open the PR after that run and merge only when the user asked and all three jobs
are green. Report `verified in CI: Verify green — run <run-id/link>`.

Everything else — mandate, repo map, hard rules, docs map, graphify usage, the
mobile native boundary, env-file rules — is `AGENTS.md`; this file declares the
runner and nothing else, so it cannot drift from the shared rules.
