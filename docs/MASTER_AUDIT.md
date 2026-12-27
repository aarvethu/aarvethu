# MASTER_AUDIT — Real defects observed during story-video recording

Recording turns never patch application code to hide an issue. Each finding below
was observed in a real run against a throwaway clone DB (`localhost` only) and is
logged with its `file:line` and root cause. `Geometry` PNGs are saved under
`e2e/videos/Broken Clips Only/`.

## Chapter 01 — Clip 01: Signing In and Reading the Admin Overview (2026-12-26)

Environment: clone DB `aarvethu_video_setup` (full clone of `aarvethu` + pending
migrations incl. 151), Go API `:8080`, Next.js `:3000` (`next dev`, no `.next`
production build existed), `rzpmock` `:8089`. Clean pass = no Demo Director
overlay, 6 viewports via `e2e/helpers/geometryAudit.ts`.

| ID | Location | Root cause | Effect | Status |
|---|---|---|---|---|
| VID-001 | `client/web/src/features/admin/admin-area.tsx:262` + `client/web/src/lib/tokens.ts:24` | Funnel count `T.growth` (`#10B981`) rendered on white card; contrast 2.54:1 | WCAG AA contrast failure (< 4.5:1) at all 6 viewports | Open (pre-existing, untouched) |
| VID-002 | `client/web/src/features/admin/admin-area.tsx:259-266` | Six funnel chips `minWidth: 90px` in a `flex gap-2 overflow-x-auto` strip; last two chips sit at x=322..524 | Off-screen (inside horizontal scroll strip) at 360/390 widths; audit `element-overflow` | Open (pre-existing; scrollable, not clipped) |
| VID-003 | `client/web/src/components/role-shell.tsx:355` (Menu icon button) | `geometryAudit` padding heuristic flags compact icon button at 360px (content width 18px < 280px) | Heuristic flag only; button is an intentional 44px icon control | Open (heuristic note) |
| VID-004 | `client/web/src/components/flow-guide.tsx:72` | `geometryAudit` padding heuristic flags Guide pill at 360px (content width 191px) | Heuristic flag only; pill renders intact | Open (heuristic note) |

Also observed (not defects):
- Login + dashboard + analytics requests all returned `200`; no `4xx`/`5xx`, no
  console errors, no app error banners during the recorded pass.
- Cold-start flake observed once: the very first OTP request after booting a
  fresh `next dev` + Go API returned the app's real `BRIDGE_TIMEOUT` banner
  ("The service is unavailable. Please try again."); a warm rerun succeeded.
  Likely the Next dev proxy timeout on first compile — investigate if it shows
  up in CI or preview builds.
- Committed baseline spec pointed at the wrong target path/flow and failed on a
  strict-mode duplicate `getByText('Verified colleges')`; rewrote the recording
  and clean-audit passes in the same file.

Next: Chapter 01 Clip 03 — not started in this turn.

## Chapter 01 — Clip 02: Creating Staff Accounts and Blocking Sign Ins (2026-12-26)

Environment: same clone DB + stack recipe as Clip 01 (`next dev`, 1280x720, Demo
Director recording pass + clean overlay-free 6-viewport audit pass).

| ID | Location | Root cause | Effect | Status |
|---|---|---|---|---|
| VID-005 | `client/web/src/components/ui/student-feedback.tsx:8` | `info` badge `bg-blue-100 text-blue-600`; audit measures 4.24:1 (`rgb(37,99,235)` on `rgb(219,234,254)`) | Contrast below 4.5:1 at 360/390 on the Login Attempts badge | Open (pre-existing, untouched) |
| VID-006 | `e2e/videos/Video Guide.md` (Clip 01-02 summary) vs `client/web/src/features/admin/users-panel.tsx` | Guide said "copy credentials"; staff accounts are OTP-only (no password/credentials exist to copy — line 3-5 header) | Spec-vs-UI mismatch; clip shows the real create/suspend/restore flow instead | Open (doc mismatch; guide row annotated) |
| VID-003/004 repeat | `role-shell.tsx:355`, `flow-guide.tsx:72` | Same padding heuristic as Clip 01 at 360px | Heuristic flags only | Open (heuristic note) |

Also observed: create → suspend → restore → login-attempts series completed with
no `4xx`/`5xx` and no app error banners; the created row showed the real API
data. Clip 02 duration 76.6s.
