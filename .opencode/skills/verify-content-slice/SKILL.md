---
name: verify-content-slice
description: Read-only Evaluator recipe that proves ONE Aarvethu mock-to-prod content slice end-to-end (no local-seed fallback, Admin edit persists, audit_logs row exists, hard-reload renders new text, revert cleanly) and flips verified_by_evaluator true. Generator must not run this on its own changes.
---

# verify-content-slice (Evaluator only)

Do NOT modify `client/web/src/**` or `server/**` during verification (test edits go through the UI only; reverting is done through the UI). Only `audit-out/**` may be written.

## Preconditions
- Slice row `status: "IMPLEMENTED"` in `audit-out/content-ledger.json` (or matching `wiring-ledger.json` route/tx entry).
- Running stack: Go API (`server`), Postgres (read/write), a production Next.js build:
  `cd client/web && NEXT_PUBLIC_DATA_SOURCE=http NEXT_PUBLIC_CONTENT_AUDIT= npm run build && npm start`.
  (Never verify against `next dev` because `services/local` still ships; never against `npm run dev` fallbacks.)

## Checks (binary, record exact command + output)
1. **No local fallback on touched files**: `grep -n "services/local\\|data/seed\\|useDb(" <touched frontend files>` — must show no fallback path for the slice; HTTP mode only.
2. **Playwright flow** at 1440×900 and 390×844:
   - sign in as Support Admin (draft path) / Super Admin (rule or publish path);
   - for GLOBAL_RULE: edit one value, fill the required reason, Save/Publish;
   - for EDITORIAL_BLOCK: Support saves draft, Super Admin publishes with reason;
   - for STRUCTURED_COLLECTION: create/edit the row through the Admin/Support UI.
   - confirm no horizontal overflow at 390×844, no stacked sidebars, no native `<select>` flash.
3. **Audit proof**: `SELECT * FROM system.audit_logs WHERE <entity/action matches> ORDER BY created_at DESC LIMIT 5;` — a new row exists with the acting user, before/after and class.
4. **Reader proof**: hard-reload the student/public page (new browser context, no cache); confirm the NEW text/value renders. Verify `revalidateTag`/TTL by reloading after publish without rebuilding.
5. **Revert**: revert the test edit through the UI back to the original value (a second audit row is expected); confirm the previous text renders again. Never publish a second version with test data left behind.
6. **Hygiene**: 0 console errors, 0 unexpected HTTP >= 400 (excluding intentional negative tests), double-click Save does not create duplicates (one row/version), `X-Request-ID` present on API calls.
7. **Sign-off**: set the ledger row `verified_by_evaluator: true`, `status: "VERIFIED"`, note the commands + run identifiers in `notes`; append one line to `IMPLEMENTATION_READY_REPORT.md` verification log. If any check fails: `verified_by_evaluator: false`, `status: "PENDING"`, report the failing command/line; never green on a skip.
