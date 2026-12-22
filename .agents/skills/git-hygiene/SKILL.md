---
name: git-hygiene
description: Use when staging, committing, branching, amending, or preparing to push in this repo — enforces branch safety, secret/junk audits, atomic Conventional Commits, squash cleanup of messy unpushed WIP, pre-push verification, and no automatic pushes or history rewrites.
---

# Git Hygiene (AARVETHU)

Strict enterprise commit hygiene for this monorepo. Applies to every task; these
rules supersede looser Git wording elsewhere in `AGENTS.md`.

## Non-negotiables

- Never commit or push directly to `main` or `master`. If
  `git branch --show-current` is `main`/`master`, branch first as
  `<type>/<short-kebab-description>` or `ai/<task-name>`.
- Never rewrite pushed history, and never amend/rebase/squash
  `client/updatedwebui` (Lovable-connected).
- Never push automatically — ask for explicit confirmation before `git push`
  or `git push --force-with-lease`.

## 5-step checklist

1. **Branch check.** Run `git status` and `git branch --show-current`. If on
   `main`/`master`, create and switch to `<type>/<short-kebab-description>` (or
   `ai/<task-name>`) before staging anything.
2. **Secret & junk audit.** Inspect what will be staged (`git status`,
   `git diff --cached --stat`). Refuse to stage `.env` files, credentials, keys,
   tokens, build artifacts, dependency folders, temp logs, or scratch files.
   Confirm `.gitignore` covers generated output instead of committing it.
3. **Consolidate into atomic commits.** Group changes by one logical concern;
   never blind `git add .` — stage explicit paths. For a messy unpushed branch,
   collapse it first:
   `git fetch origin main && git reset --soft origin/main` (only on an unpushed
   feature branch, after checking `git log origin/main..HEAD`), then re-stage in
   atomic groups. Do not stack noisy lint/typo/debug follow-up commits: if the
   previous unpushed commit is the same task, `git add <paths>` then
   `git commit --amend --no-edit` (or amend the message) instead of adding a new
   commit.
4. **Message formatting.** Conventional Commits only:
   `<type>(<scope>): <imperative summary>` with `feat`, `fix`, `refactor`,
   `test`, `docs`, or `chore`. Subject ≤50 chars, no trailing period. When
   touching more than 3 files, add a bulleted body wrapped at 72 chars (the
   50/72 rule) explaining what and why; preserve the user's existing uncommitted
   work and never include unrelated changes in the same commit.
5. **Pre-push verification.** Probe first with `make verify-probe`; on
   `TERMINAL` run `make verify` (or the relevant Make target/CI workflow per
   `AGENTS.md`), on `REMOTE` push the feature branch and read the workflow run.
   Wrap local runtime/API/DB/E2E commands in `scripts/verify-local.sh` so
   `.env` files cannot route QA to hosted/production services.
   Never fake a pass or call a skipped/cancelled/running job green. Push the
   feature branch only (after explicit user confirmation), never `main`, and
   configure/expect the PR to merge via **Squash and Merge**.
