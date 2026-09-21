# Contributing to AARVETHU

Thanks for wanting to help. This is a small, focused codebase and it stays
that way because we keep a few ground rules. Read this before you open a PR.

## The short version

- The repo is **proprietary** (see `LICENSE.md`). You are contributing under
  those terms — by submitting a PR you agree the work belongs to AARVETHU.
- **Ask before you build.** If you're not fixing an open issue or a bug you've
  been asked to fix, open an issue or discuss it first. We'd rather say "no"
  before you spend a weekend than reject a PR after.
- **Small PRs.** One logical change per PR. A 200-file refactor gets sent back.
- **Match the existing style.** Read the neighboring files before you write.
  Don't introduce a new pattern when the codebase already has one.

## Project layout

```
client/web/   Next.js 14 (App Router) frontend — role/feature folders under src/features/
server/       Go 1.22 + chi/v5 backend — domain modules under internal/domain/
docs/         All architecture docs (single source of truth — see docs/README.md)
reference/    Source-of-truth HTML prototype — do not modify
```

The two architecture docs you'll touch most are `docs/client-web-architecture.md`
and `docs/server-architecture.md`. If your change touches a documented behavior,
**update the doc in the same PR** — stale docs are how this project accrues bugs.

## Getting started

1. Set up the env files (ask a maintainer for the values — they are gitignored):
   - `server/.env` — `DB_DSN`, `DB_MAINT_DSN`, `JWT_*`, Valkey, R2, `OTP_DEV_CODE`, `OTP_MOCK_ENABLED`
   - `client/web/.env` — `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, `APP_NAME`, `APP_ENV`
2. Start the stack: `./start-dev.sh` (brings up Docker Postgres/Valkey/MinIO,
   then waits for the Go API health check before starting the Next.js client).
   It writes host-process logs to `/tmp/aarvethu-api.log` and
   `/tmp/aarvethu-web.log`. The launcher supplies the documented local Docker
   endpoints even if your ignored `.env` files contain cloud deployment values.
3. Run migrations + seed against local Docker:
   `cd server && go run ./cmd/migrate --local`
   The `--local` flag force-overrides `DB_DSN`/`DB_MAINT_DSN` with the Docker
   endpoints, so it stays safe even if your ignored `server/.env` points at
   Neon. Never run a bare `go run ./cmd/migrate` if `.env` holds cloud DSNs —
   it would migrate the deployed database.
4. For client-only UI work, run `cd client/web && npm install && npm run dev`.
   Do not use this as a full-stack launcher: `/api/*` requires the Go API on
   `:8080`.

> **Dev-mock note (AGENTS.md §3.2):** student identity is mobile + OTP
> (`OTP_DEV_CODE`, default `123456`) in all environments. The former document-
> verification integration has been fully removed; the historical
> `document_verification` enum value remains only for append-only timeline rows.
> Razorpay is a mock gateway — don't try to "complete"
> them with fake credentials.

## Before you submit

Run all of these — they are fast and mandatory:

```bash
# Server
cd server
go build ./...
go vet ./...
go test ./...

# Client
cd client/web
npx tsc --noEmit
npm run build
```

If any fail, fix them before opening the PR. A PR that doesn't build won't be
reviewed.

## Code style

- **Go:** follow the existing domain layout — `handler` → `service` →
  `repository`, one responsibility per layer. The service layer is the single
  mutation path; handlers don't persist directly.
- **TypeScript/React:** components are thin; logic lives in hooks and feature
  folders. Don't duplicate a hook that already exists in `src/features/*/hooks.ts`.
- **No comments unless they explain *why*.** Don't add obvious noise.
- **Security matters here.** RLS policies, CSRF, and append-only audit logs are
  deliberate. If you change auth, persistence, or add an endpoint, say so
  explicitly in the PR description and point at the RLS/CSRF implications.

## Commit messages

- Write a short, specific subject: `feat(auth): add email-existence probe`.
- Reference the relevant doc/section when it changes behavior (e.g. `§6.1p`).
- One commit per logical change; keep history readable, don't squash everything
  into a single "fix stuff".

## Branching & PRs

- Branch off `main`: `git checkout -b yourname/your-change`.
- Open a PR against `main` with a description that says **what** you changed
  and **why** — including which trust/architecture rule it satisfies.
- Keep the PR scoped. If you notice an unrelated bug, file an issue — don't
  bundle it in.

## Reporting bugs

Open an issue with:
- What you did
- What you expected
- What actually happened (paste the error)
- The server/client env context if relevant

Repros beat prose. Include a minimal way to reproduce if you can.

---

Questions? Open a discussion or ask a maintainer before diving in. We're
friendly — we just like our rules.
