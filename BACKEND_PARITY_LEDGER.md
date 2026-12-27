# BACKEND_PARITY_LEDGER — backend/DB parity with the live Next.js portals

Scope: bind the active portal screens (`client/web/src/screens/portal-{admin,guide,student,support}.tsx`,
`guide.tsx`, `apply.tsx`, `coming-soon.tsx`) to the Go backend (`server/`) and PostgreSQL
(`server/migrations/152+`) without editing JSX/CSS/copy in `client/web/src/screens/**` or
`client/web/src/app/**`, and without touching `features/**`, `screens/guide-colleges.tsx`,
`screens/otp.tsx`, `screens/ops/*` or any `faazio` path.

Baseline verified before this work: 549 route registrations, highest migration `151_razorpay_gateway.sql`,
`024` intentionally absent.

## Step 1 — Action inventory (local store → Go route)

Source of the list: `client/web/src/services/local/actions.ts`, `local/mapping-actions.ts`,
`local/store.ts` (`tx(...)` action names extracted from `screens/**`).

| Action (frontend) | Backend today | Status |
|---|---|---|
| `createMappings` / `mapping.request` | `POST /guide/college-mappings` (`guide/mappings.go`) — kind/status only | [~] multi-stage + proof + unlisted |
| `supportReview` | — (only `verdict` by college) | [~] `POST /support/guide-mappings/{id}/review` |
| `guideReply` / `mapping.reply` | — | [~] `POST /guide/college-mappings/{id}/reply` |
| `adminDecide` | — | [~] `POST /admin/guide-mappings/{id}/decide` |
| `createUnlisted` | — | [~] `POST/GET /guide/unlisted-college-requests` + support/admin review |
| mapping proof upload | college offer proof only (`POST /guide/offers/{id}/proof`) | [~] `POST /guide/college-mappings/{id}/proof` reusing `r2Svc` + `validateProofBytes` |
| `recommendRefund` | `POST /support/queues/refunds/{id}/recommend` | [x] exists |
| `decideRefund` | `PATCH /admin/refunds/{id}` | [x] exists |
| `gatewayRefund` / `manualRefund` | `POST /admin/payments/{id}/refund` | [x] exists |
| `replayWebhook` | — | [ ] `POST /admin/payments/webhooks/replay` (admin only, audited) |
| `sponsorClick` | sponsor domain (116/117) | [x] exists |
| `acquireLead` / `lead.acquire` | `crm.fn_acquire_lead` via leads route | [x] exists |
| `claim.submit` / `claim.dispute` | external admission workflow (135) | [x] exists |
| `college.verify/publish/delete/suspend`, `students/{id}/suspend` | `admin/handler.go` | [x] exists |
| `payouts/{id}/approve|settle` | `admin/trust.go` | [x] exists |
| `module.toggle` | `v4ops/releases.go` | [x] exists |
| `fees.publish` | site-pages / terms documents | [x] exists + fee_schedule v2 added in 152 |
| SLA scan `system.fn_sla_scan_overdue` | HTTP scan only | [~] 15-min ticker with graceful shutdown |
| Error codes (`MAPPING_*`, `PROOF_*`, `WEIGHTS_SUM`, `REFUND_EXPIRED`, `DUPLICATE_ACTIVE`, `CONSENT_REQUIRED`, `DECLARATION_REQUIRED`, `NOTE_REQUIRED`, `INVALID_TRANSITION`, `ALREADY_DONE`, `NOT_FOUND`) | not declared as `phttp.Code` | [~] added to `platform/http/errors.go` |

## Migrations

- [x] `152_v4_guide_mapping_multistage.sql` — mapping columns + status expansion, `crm.guide_mapping_courses`,
      `crm.unlisted_college_requests`, `catalog.districts`/`catalog.cities`, RLS policies, fee_schedule v2.
- [ ] 153 — districts/cities backfill from existing free-text rows (kept out of 152: data, needs review).

## Portal binding (Step 5)

- [ ] `services/http/*` adapters + `services/index.ts` switch (role-scoped slices).
- [ ] Playwright E2E against live Go+Postgres+rzpmock.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done and verified.
