# opencode — harness overlay

**Shell check, every command: if there is no shell, use CI.** Before running
any shell command, probe with `make verify-probe`. `TERMINAL` means the Go/Node
toolchain is here (run `make verify-all` before reporting done); `REMOTE` — or
no shell to run even the probe from — means use CI: push the branch and read
the workflow run (`Verify`, or `mobile-ci` / `migrations` / `graphify` for their
own work). Never fake a local pass, and never call a skip green. Never delegate
a check this shell can run to GitHub Actions (root `AGENTS.md` → "Shell check"
and §7 "CI/CD gate and shell-less agent operation").

Push `feat/*` or `fix/*` only — never `main`, never force-push, never merge your
own PR. `Verify` fires on every branch push, so the first push is already gated;
open the PR after that run and merge only when the user asked and all three jobs
are green. Report `verified in CI: Verify green — run <run-id/link>`.

Everything else — mandate, repo map, hard rules, docs map, graphify usage, the
mobile native boundary, env-file rules — is `AGENTS.md`; this file declares the
runner and nothing else, so it cannot drift from the shared rules.
