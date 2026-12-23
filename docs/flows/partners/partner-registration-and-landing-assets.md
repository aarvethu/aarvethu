---
flow_id: partners/partner-registration-and-landing-assets
domain: partners
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, student]
entities:
  - system.landing_partners
  - system.landing_assets
  - system.partner_requests
  - system.creative_assets
statuses_events:
  - pending
  - contacted
  - approved
  - rejected
source_globs:
  - server/internal/domain/partnerreq/**
  - server/internal/domain/partners/**
  - server/migrations/049_landing_partners.sql
  - server/migrations/072_landing_hero_image.sql
  - server/migrations/080_partner_requests.sql
  - client/web/src/features/partners/**
  - client/web/src/features/admin/landing-hero-panel.tsx
  - client/web/src/features/admin/landing-hero-upload-dialog.tsx
  - client/web/src/features/admin/partner-contracts-panel.tsx
  - client/web/src/features/admin/partner-requests-panel.tsx
  - client/web/src/features/admin/partners-panel.tsx
  - client/web/src/features/admin/partners-upload-dialog.tsx
  - client/web/src/app/page.tsx
  - client/web/src/app/landing-view.tsx
  - client/web/src/app/partner/**
  - client/web/src/components/ask-a-guide-dialog.tsx
  - client/web/src/components/landing-*.tsx
  - client/web/src/components/partner-registration-form.tsx
  - client/web/src/hooks/use-landing-guide-request.ts
  - client/web/src/hooks/use-landing-hero.ts
  - client/web/src/hooks/use-partner-request.ts
  - client/web/src/hooks/use-partners.ts
  - client/web/src/lib/partner-catalogue.ts
  - client/web/src/lib/partner-track.ts
tests:
  - server/internal/domain/partnerreq/service_test.go
  - server/internal/domain/partners/service_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: partners/partner-registration-and-landing-assets (DRAFT leaf)

Partner/Founding 100+ registration, partner requests, landing partner rails
and DB-managed landing hero.

## Trigger
A public visitor submits a partner request; a student views landing rails/hero
or asks a guide; Super Admin updates partners/hero assets.
## Actors and permissions
- Public visitor: reads rails/hero and submits partner or landing guide
  requests; partner requests do not mint a `partner` user role (no such role
  exists in `client/web/src/lib/roles.ts`).
- Admin/Super Admin: reviews requests and writes rails/hero assets
  (`system.landing_partners`, `system.landing_assets`, migrations 049/072).
## Preconditions
Registration reuses `PartnerRegistrationForm`; hero upload is WEBP ≤10 MB with
`/images/hero-campus.webp` fallback when no object key is stored.

## Main path
1. Public request persists in `system.partner_requests` (migration 080) with
   status moving `pending → contacted → approved|rejected`
   (`partnerreq/model.go`); admin review decides and appends the audit trail.
2. Rails are served by public `GET /api/partners`; hero by
   `GET /api/landing/hero`; admin hero CRUD via
   `POST/DELETE /api/admin/landing/hero/image`.
3. "Ask a Guide" capture stores an unbound guidance request with source
   `landing_request` via `POST /api/landing/guide-request`.

## Edge cases and refusals
Duplicate requests are handled at intake; invalid/oversized hero files are
rejected; unpublished assets are not public.

## Data and side effects
`system.landing_partners`, `system.landing_assets`, `system.partner_requests`,
`system.creative_assets`, `crm.guidance_requests`, R2 media, audit rows.

## Verification
- Tests on disk: `server/internal/domain/partnerreq/service_test.go`,
  `server/internal/domain/partners/service_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit inventing partner content, bypassing admin review, or editing
published rows in place.

## Change history
- 2026-12-23: reconciled against disk — removed the non-existent `partner`
  role and aligned request statuses with `partnerreq/model.go`.
