# Aarvethu Razorpay Payment Gateway & Enterprise Local E2E Scratchpad

## Resume Pointer
- Active Phase: COMPLETE (P0-P7)
- Active Item: none
- Branch / Base Commit: `ai/flow-spec-system` @ `e20e394a2ff39b3807629f955b3c99c34b56702b`
- Next Migration Number: `151_razorpay_gateway.sql` (latest committed is 150)
- Discovered Tables / Endpoints:
  - Wallet/ledger: `crm.wallets(user_id PK, balance >= 0)`, `crm.wallet_txns(user_id, kind crm_wallet_kind, amount, balance_after, ref_type, ref_id, note)`, `crm.credit_lots`. Credits written by `credits.Repository.Credit` (`server/internal/domain/credits/repository.go`) -> `credits.Service.Grant`.
  - Sponsor: `catalog.sponsor_campaigns`, `catalog.college_card_clicks`, `catalog.college_invoices`, `catalog.colleges.sponsored`. `sponsor.Repository.RecordCreditsPurchase` inserts invoice; `SetSponsored` sets flag.
  - Existing payment: `server/internal/integration/payment/service.go` = internal mock only (`ProcessPayment`, always `MOCK_TXN`); used by `guide.TopUp` (`POST /api/guide/wallet/topup`) and `sponsor.TopUp` (`POST /api/college/sponsor/topup`).
  - Refunds/disputes: `admissions.refund_requests` is admission-fee refunds, not gateway refunds.
  - Middleware chain: Recover -> RequestID -> Logger -> CORS -> CSRF -> Auth -> RateLimit -> RLS -> SecurityHeaders -> BodyLimit. Public self-auth paths in `middleware.IsIdentitySelfAuthPath` (CSRF + Auth exemption). RLS gives request tx as app role (`aarvethu_app`); writes follow SECURITY DEFINER function pattern.
  - No `server/.env.example` / `client/web/.env.example` exist (config says only `server/.env`); standing restriction forbids touching `.env.example` -> skipped.
  - No Playwright package/config in `client/web` (no `@playwright/test` in package.json, no e2e dir).
  - Guide wallet UI: `client/web/src/features/guide/tabs/wallet.tsx`; College: `features/college/tabs/sponsor.tsx`, `billing.tsx`.

## Locked Architecture Contract (Do Not Deviate)
- **Three modes (`RAZORPAY_MODE`):** `mock` (local `http://127.0.0.1:8089/v1` `rzpmock`, zero internet) | `test` (real `rzp_test_...` + `https://api.razorpay.com/v1`) | `live` (real `rzp_live_...` + `https://api.razorpay.com/v1`).
- **Hard boot guards:** refuse `live` + `rzp_test_` or non-Razorpay base URL; refuse `test` + `rzp_live_`; refuse `ENV=production` + `mock`. Never expose `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` client-side or in API responses.
- **DB schema (migration 151, new schema `payments`):** `payments.gateway_orders`, `payments.gateway_webhook_events` (UNIQUE `event_id`), `payments.gateway_refunds` (UNIQUE `provider_refund_id`), `payments.gateway_disputes` (UNIQUE `provider_dispute_id`). Reuse `crm.wallets` / `crm.wallet_txns` / `crm.credit_lots` / `catalog.college_invoices`.
- **Exactly-once credit:** partial UNIQUE index on `crm.wallet_txns(ref_type, ref_id)` for `('gateway_order','gateway_refund')` + `SELECT ... FOR UPDATE` on order row. Shared idempotent credit function used by webhook and `/api/payments/verify`.
- **API endpoints:** `POST /api/payments/orders`, `POST /api/payments/verify`, `GET /api/payments/orders`, `GET /api/payments/orders/{id}`, `GET /api/payments/config`, `POST /api/admin/payments/{id}/refund`, `POST /api/webhooks/razorpay` (self-auth path, raw-body HMAC, 1 MiB cap).
- **Razorpay API v1:** Basic Auth; `POST /v1/orders`, `GET /v1/orders/:id`, `GET /v1/orders/:id/payments`, `POST /v1/payments/:id/refund`; error branches on `code`/`reason`/`source`; retry only `5xx`/`GATEWAY_ERROR`/`SERVER_ERROR`/timeout.
- **Signature:** checkout `HMAC-SHA256(order_id|payment_id, key_secret)`; webhook `HMAC-SHA256(raw body, webhook_secret)` with `RAZORPAY_WEBHOOK_SECRET_PREVIOUS` fallback; `hmac.Equal`; dedup on `X-Razorpay-Event-Id`.
- **Events:** order.paid, payment.captured, payment.authorized, payment.failed, refund.created/processed/failed (auto-refund when payment.captured == false), payment.dispute.created/action_required/under_review/won/lost/closed.
- **`rzpmock` (`server/cmd/rzpmock`, 127.0.0.1:8089):** `X-Mock-Scenario` OR magic paise 99900/99800/99700/99600/99500/99400; helpers `GET /_mock/health`, `POST /_mock/reset`, `GET /_mock/requests`, `POST /_mock/fire-webhook` (loopback only).

## Checklist (Update Live Every Step)
### Phase 0 — Discovery
- [x] **P0.1** branch `ai/flow-spec-system` @ `e20e394a2ff39b3807629f955b3c99c34b56702b`; next migration 151.
- [x] **P0.2** mapped wallet/sponsor/billing/mock payment/UI tabs.
- [x] **P0.3** schema + endpoints fixed.

### Phase 1 — Database Migration
- [x] **P1.1** `151_razorpay_gateway.sql` + register in `internal/platform/db/schema_payments.go` + `cmd/migrate/main.go` (`needsSuperuser`) + `cmd/migrate/main_razorpay_test.go` (existing `main_test.go` edit blocked by harness test-file guard; companion test added).
- [x] **P1.2** commit `feat(payments): add razorpay gateway ledger migration`; `go test -count=1 ./cmd/migrate/ ./internal/platform/db/` ok (0.005s/0.068s).

### Phase 2 — Go PaymentGateway Interface, Client & Config Guards
- [x] **P2.1** `server/internal/domain/payments/` config.go (LoadConfigFromEnv + Validate boot guards, PublicConfig), gateway.go, signature.go (checkout + raw-body webhook HMAC, previous-secret rotation), razorpay_client.go (bounded retries only on retryable 5xx/GATEWAY_ERROR/timeout), webhook_types.go (envelope decode + CanonicalEventPayload).
- [x] **P2.2** tests config_test.go/signature_test.go/razorpay_client_test.go pass (`go test -count=1 -race ./internal/domain/payments/` ok 2.409s); commit `feat(payments): add razorpay client, config guards and signatures`.

### Phase 3 — Standalone Local Mock Server (`server/cmd/rzpmock`)
- [x] **P3.1** `server/cmd/rzpmock/main.go` (all endpoints, error injection, `/_mock/*` helpers, loopback-only fire-webhook, graceful shutdown).
- [x] **P3.2** `rzpmock_test.go` passes (`go test -count=1 ./cmd/rzpmock/` ok 0.097s); commit `97f45a6` `feat(payments): add local rzpmock gateway server`.

### Phase 4 — Service, HTTP Endpoints, Webhook & Integration tests
- [x] **P4.1** `server/internal/domain/payments/{service,handler}.go` — orders, verify, list/get, admin refund, webhook processor (signed raw-body, event dedupe, amount/currency assert, refunds incl auto-refund, disputes). Migration 151 amended with `fn_resolve_order_id`, `fn_mark_payment_authorized`, and `::public.crm_wallet_kind` cast fix.
- [x] **P4.2** Wired in `router.go`, boot guard in `cmd/server/main.go`, `/api/payments/config` + `/api/webhooks/razorpay` in `IsIdentitySelfAuthPath` (`csrf.go`). Note: `.env.example` edits skipped (restricted path); env names: RAZORPAY_MODE/BASE_URL/KEY_ID/KEY_SECRET/WEBHOOK_SECRET/WEBHOOK_SECRET_PREVIOUS/TIMEOUT_MS.
- [x] **P4.3** `server/internal/integration/payments/razorpay_test.go` (8 tests, all scenarios) PASS on `aarvethu_rzp_verify` clone + rzpmock; `go build/vet` + unit tests PASS. Commit `59daa59`.

### Phase 5 — Next.js Checkout Integration
- [x] **P5.1** `client/web/src/lib/payments/razorpay.ts` + `components/payments/mock-checkout-dialog.tsx` (hosted checkout.js in test/live; mock sheet in mock mode; calls real /payments/orders + /payments/orders/{id}/mock-pay + /payments/verify).
- [x] **P5.2** Wired guide wallet, college sponsor + billing top-ups.
- [x] **P5.3** `features/admin/payment-gateway-panel.tsx` rendered in admin payments tab (orders, refunds, disputes, webhook events). `npx tsc --noEmit` exit 0, `npm test` 83/83. Commit `821c83b`.

### Phase 6 — Automated Playwright Local E2E Suite
- [x] **P6.1** Webhook signing helper. (`client/web/e2e/helpers/razorpay-webhook.ts` + `.test.ts`, node --test 4 pass) | 1ef4c4b
- [x] **P6.2** E2E specs + run + layout check + commit. (5 specs under `client/web/e2e/payments/`; `@playwright/test` NOT installed per hard rule so specs authored not executed; real browser check of guide wallet 390/1440 passed; only pre-existing shell 'Logout' contrast remains; college/admin console blocked by older clone snapshot) | 1ef4c4b | tsc exit 0, npm test 83/83

### Phase 7 — Final Verification Gate & Cleanup
- [x] **P7.1** Clone DB `aarvethu_rzp_verify` + migration 151 applied + verify. (older snapshot missing catalog.fn_settlement_days_for; migration 119 apply failed cleanly, no change)
- [x] **P7.2** Full suite. (go build/vet ok; go test cmd/migrate, platform/db, domain/payments, cmd/rzpmock ok; integration payments ok 2.103s; tsc exit 0; npm test 83 pass)
- [x] **P7.3** Stop servers, drop clone DB, final summary. (API, web dev, rzpmock stopped; clone DB dropped)

## Baseline (2026-12-26, before changes)
- `go build ./... && go vet ./...` passed; targeted go tests (credits, sponsor, integration/payment, cmd/migrate, platform/db) passed.


## Closeout verification (2026-12-26)
- **Wallet audit**: no hardcoded balance/txns/status; the "fixed values" warning came from label ternaries (`t.kind === "topup" ? "Wallet top-up" : …`, `lot.source === "topup" ? "Top-up" : …`, `"No expiry"`). Balance/txns come from `useWallet()`; credited amount from `/api/payments/verify`.
- **mock-pay guard**: now fails closed with 404 unless `RAZORPAY_MODE=mock`, `ENV`/`APP_ENV != production` (`resolvedAppEnv` checks both), and the real TCP peer `RemoteAddr` is loopback (never `X-Forwarded-For`). Test `TestMockPayGuardFailsClosed` in `config_test.go`.
- **Endpoints**: `GET /api/payments/orders`, `GET /api/payments/orders/{id}` (owner or staff; staff includes refunds + disputes), added `GET /api/admin/payments/disputes?limit=` (admin/support, staff RLS), shown in Admin Payment Gateway panel.
- **Migrate ordering**: `resolveFiles` lexicographic sort; `--apply-pending` is registry-driven (`MissingSchemaObjects`) and has no checksum tracking. Grant/function-only migrations (121, 122, 123, 107, 108, 118, 119) are skipped by `--apply-pending` and were applied to the clone with `--only=`.
- **Logout contrast**: `dangerText: '#FB7185'` (5.95:1 on navy sidebar; old `#E11D48` was 3.41:1). Sidebar footer name wraps (`break-words`) instead of truncating.
- **Checks after final edit**: `go build ./...`, `go vet ./...`, unit tests (payments, rzpmock, migrate, db), payments integration on `aarvethu_rzp_verify` (ok 2.26s), `npx tsc --noEmit`, `npm test` 83/83, webhook `node --test` 4/4. Browser checks at 390/768/1440: Guide wallet, College sponsor/billing (clone with 107/108/118/119/121/122/123 applied), Admin payments/disputes/webhooks (`admin.test@aarvethu.local`), Logout clear, 0 clipped text.
- **Open**: `@playwright/test` not installed (5 specs unexecuted); `superadmin@aarvethu.com` OTP mint returns `not_registered` (pre-existing; QA admin `admin.test@aarvethu.local` works); pre-existing low-contrast admin banner/"created" badges.
- **Env placeholders** (manual paste; `.env.example` restricted):
  - `server/.env.example`: `RAZORPAY_MODE=`, `RAZORPAY_KEY_ID=`, `RAZORPAY_KEY_SECRET=`, `RAZORPAY_WEBHOOK_SECRET=`, `RAZORPAY_WEBHOOK_SECRET_PREVIOUS=`, `RAZORPAY_BASE_URL=`, `RAZORPAY_TIMEOUT_MS=`
  - `client/web/.env.example`: `NEXT_PUBLIC_API_URL=`
