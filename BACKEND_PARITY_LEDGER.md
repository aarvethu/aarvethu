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
- [x] `153_v4_unlisted_rls_hardening.sql` — guide may only INSERT/SELECT own unlisted requests (no status UPDATE); support/admin full access.
- [x] `154_v4_districts_cities_backfill.sql` — seeds `system.reference_districts` (767) + `reference_cities` (767) from the directory, alias normalisation via `system.fn_canonical_place`, nullable `district_id`/`city_id` FK backfill on `catalog.colleges` and `student.student_personal`. Applied twice on `aarvethu_verify`: 71,360 colleges linked, second run zero changes. 97 unmatched rows left NULL (city `Bengaluru`, district blank, Karnataka). Snapshot columns untouched.

## Backend gaps (Step 4)

- [x] Coded error constants in `platform/http/errors.go` incl. `MAPPING_*`, `DUPLICATE_ACTIVE`, `COURSE_MISMATCH`, `COOLDOWN_ACTIVE`, `DECLARATION_REQUIRED`, `UNLISTED_REQUIRED`, `WEIGHTS_SUM`, `REFUND_EXPIRED`, `PROOF_TOO_LARGE`, `PROOF_BAD_TYPE`, `NOTE_REQUIRED`, `INVALID_TRANSITION`, `ALREADY_DONE`, `CONSENT_REQUIRED`.
- [x] Support/Admin review for unlisted-college requests — `POST /support/unlisted-college-requests/{id}/review`, `POST /admin/unlisted-college-requests/{id}/decide` (audit rows in same tx).
- [x] `replayWebhook` — `POST /admin/payments/webhooks/{id}/replay` (admin only, idempotent derived event id, audit row). Called by `screens/ops/money.tsx`.
- [x] `155_v4_mapping_table_grants.sql` — GRANT DML on `crm.unlisted_college_requests`, `crm.guide_mapping_courses`, `crm.guide_college_mappings` to `aarvethu_app` (152 enabled RLS but never granted access).
- [x] Integration test `TestUnlistedCollegeRequestReviewFlow` (v4ops) — coded UNLISTED_REQUIRED, 201 create, support can't final-decide, guide can't review, needs_info note rule, reject reason rule, 409 INVALID_TRANSITION, 3 audit rows. Passes on `aarvethu_verify`.
- [x] Integration test `TestAdminReplayWebhookIdempotent` (razorpay_test.go) — support 403, single credit, idempotent second replay, 2 audit rows. Passes against `aarvethu_verify`.

## Portal binding (Step 5)

- [x] `services/http/guide-mapping.ts` adapter for the multi-stage mapping/unlisted workflow.
- [x] `services/http/client.ts` now delegates to `lib/api-client.ts` `api()` (no second fetch wrapper).
- [x] Slice 0 Go catalog: `GET /reference/districts`, `/reference/cities[?state&district]`, `/reference/listing-types` (enum read from DB) in `catalog/reference.go`; GRANT SELECT in 154 fixed `reference_cities` 42501; integration test `TestReferenceCatalogEndpoints` passes.
- [~] Slice 0 bridge: `services/http/session.ts` maps `GET /api/auth/me` → portal `Session` (guest on 401/403); `services/http/client.ts` converts gateway `ApiError` → coded services `ApiError` with stable codes; `services/http/errors.ts` adds `codeOf`/`isCode`/`messageOf`. `services/http/catalog.ts` (districts/cities/listing-types/course-definitions/college search) and `services/http/slice-store.ts` (role-prefixed loaders, session-driven sync, targeted invalidation) added. Portal slice loaders + `services/index.ts` dataSource switch are open.
- [x] Slice 0 complete: fixed doubled `/api` prefix in `services/http/session.ts` and `catalog.ts` (`api()` already prefixes `/api`).
- [x] Slice 1 `portal-guide` binding: `services/http/guide-slices.ts` (loaders `guide:profile|wallet|leads|crm|offers|mappings|unlisted`, DTO→view-model mappers, no fake rows), `services/http/http-store.ts` (session-driven DB assembly from slices; `tx()` translates guide profile/agreement/KYC upload/location/verification, lead contact, CRM stage/follow-up/note/complete, act-as, mapping request/reply, unlisted request, offer withdraw to real endpoints; unsupported actions refuse with `NOT_SUPPORTED`), `services/index.ts` `dataSource` switch (local vs http; unbound helpers refuse honestly; `runClaimSweep` no-ops in HTTP mode). Route fix: mapping/offers/unlisted are mounted on `/api` directly (`/guide/offers`, `/guide/college-mappings`, `/guide/unlisted-college-requests`), not `/guide/guide/...`.
- [x] Live Playwright check for Slice 0+1 (built-in browser, web 3001 with `NEXT_PUBLIC_DATA_SOURCE=http` + local API 8080 on `aarvethu_verify` + mock Razorpay): guide QA login → `/guide/home`, real `Dev Guide` + 5000 credits from `/guide/wallet`, zero 404/page errors; `/api/reference/{districts,cities,listing-types}` and `/api/course-definitions` return 200. Note: QA roles were seeded via `cmd/seeddev --dsn=…aarvethu_verify` (had to insert 2 `catalog.course_definitions` rows first; seed script's courses insert fails without them).
- [ ] Slices 2–4 (`portal-student`, `portal-support`, `portal-admin`) bindings — screens read a synchronous `DB` via `useDb()`; each needs HTTP-backed role-scoped slices and tx translations. Source-side partial list: `student.tsx`, `support.tsx`, `admin1.tsx`, `admin2.tsx` still read the local view model.
- [ ] Guide actions still refusing in HTTP mode (`NOT_SUPPORTED`): `offer.send`/`offer.proof` (view model lacks required fee fields), `lead.reply`, `lead.close`, `sla.task.ack`, `guide.referral.create` (no endpoint); checkout/refund/payout/claim helpers in `services/index.ts` refuse until their slices land.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done and verified.
