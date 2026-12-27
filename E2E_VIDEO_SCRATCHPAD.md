# E2E Video Recording Scratchpad (untracked)

## Rule on "continue"
Every turn: read `E2E_VIDEO_SCRATCHPAD.md` and `e2e/videos/Video Guide.md` FIRST.
Then run strictly the single next `[ ]` clip:
1. Boot stack on the throwaway clone DB (see "Clone DB & stack recipe" below).
2. Rewrite/extend the clip spec from its checklist; recording pass + clean audit pass.
3. Perform the clip actions and edge assertions.
4. Run `e2e/helpers/geometryAudit.ts` across 360x800, 390x844, 768x1024, 1024x768, 1280x720, 1440x900; failure PNGs go ONLY to `e2e/videos/Broken Clips Only/`
5. Save the story `.webm` in place, verify >20KB, update Video Guide row + scratchpad, then stop servers, drop the clone DB, clean temp logs.

## Demo Director rule (permanent, every clip)
1. Import pacing helpers from `e2e/helpers/demoDirector.ts` in the recording pass ONLY.
2. Call `installDemoDirector(page)` right after `context.newPage()`; set `demoSetTotal(page, N)` from the step count.
3. Every visible action is `demoStep` / `demoClick` / `demoType` / `demoSelect` / `demoToggle` / `demoScrollTo`; results hold via `demoHoldResult` (2.0–2.5s).
4. Prove persistence with `demoReload(page, 'Reloading to confirm saved data...')`, never a bare `page.reload()`.
5. The clean geometry pass runs in a SECOND context with NO overlay so cursor/caption never cause false hits; findings are logged, never masked.

## Created Story IDs
- (none in repo metadata; clips are indexed by `Chapter | Clip` rows in `e2e/videos/Video Guide.md`)

## Clone DB & stack recipe
- Clone: drop/create `aarvethu_video_setup` (owner `aarvethu`) in the `aarvethu-postgres` container, `pg_dump aarvethu` in, restore with owners/grants (NEVER `--no-owner`).
- Migrations: `cd server && INTEGRATION_BOOTSTRAP_OWNER_DSN='postgres://aarvethu:aarvethu@localhost:5432/aarvethu_video_setup?sslmode=disable' go run ./cmd/migrate/ --apply-pending --dsn-env=INTEGRATION_BOOTSTRAP_OWNER_DSN --confirm-host=localhost` (applied 145–151 on 2026-12-26).
- API: `DB_DSN='postgres://aarvethu:aarvethu@localhost:5432/aarvethu_video_setup?sslmode=disable' go run ./cmd/server` (`:8080`); `go run ./cmd/rzpmock` (`:8089`).
- Serve: `next dev` on `:3000` (no usable `client/web/.next` production build existed; `next start` skipped — recording tolerates dev-indicator hiding via the overlay).
- Run: `cd e2e && NODE_PATH=../client/web/node_modules ../client/web/node_modules/.bin/playwright test chapter-01/01` (no e2e-local node_modules; borrow the web client's Playwright 1.66.1).

## Status
- 2026-12-26: Ch01 Clip 01 re-recorded with Demo Director (1280×720, 48.4s). Findings VID-001..VID-004 logged, none masked.
- 2026-12-26: Ch01 Clip 02 recorded with Demo Director (1280×720, 76.6s): staff create/suspend/restore + Login Attempts. Findings VID-005 (badge contrast 360/390) and VID-006 (guide said "copy credentials"; UI is OTP-only) logged.
- Real bugs go to `docs/MASTER_AUDIT.md`; unresolved ones stay marked in `e2e/videos/Video Guide.md`.

## NEXT_ACTION
- Record Chapter 01 Clip 03 (`03 - Turning Modules On and Setting Platform Rules`) — DO NOT run any later clip in the same turn.
