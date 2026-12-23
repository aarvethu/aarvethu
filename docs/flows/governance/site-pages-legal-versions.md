---
flow_id: governance/site-pages-legal-versions
domain: governance
tier: leaf
status: Draft
coverage: PARTIAL
mismatch: none
roles: [admin, support, student, guide, college]
entities:
  - system.terms_documents
  - system.app_config
  - system.creative_assets
statuses_events:
  - is_current
  - published
source_globs:
  - server/internal/domain/system/**
  - server/internal/admin/sitepages.go
  - server/migrations/081_legal_document_types.sql
  - server/migrations/082_legal_document_publication.sql
  - server/migrations/083_site_page_contact_type.sql
  - server/migrations/084_site_page_contact_publish.sql
  - server/migrations/085_remove_contact_legal_document.sql
  - client/web/src/features/admin/site-pages/**
  - client/web/src/hooks/use-legal-doc.ts
  - client/web/src/lib/site-url.ts
  - client/web/src/components/legal-doc-page.tsx
  - client/web/src/components/site-footer.tsx
  - client/web/src/components/rich-text.tsx
  - client/web/src/components/how-it-works.tsx
  - client/web/src/components/why-aarvethu.tsx
  - client/web/src/components/flow-guide.tsx
  - client/web/src/components/ImageMarquee.tsx
  - client/web/src/app/about/**
  - client/web/src/app/careers/**
  - client/web/src/app/contact/**
  - client/web/src/app/faqs/**
  - client/web/src/app/fees/**
  - client/web/src/app/how-it-works/**
  - client/web/src/app/privacy/**
  - client/web/src/app/refund-policy/**
  - client/web/src/app/support-sla/**
  - client/web/src/app/terms/**
  - client/web/src/app/guidelines/**
  - client/web/src/app/membership/**
  - client/web/src/app/manifest.ts
  - client/web/src/app/robots.ts
  - client/web/src/app/sitemap.ts
  - client/web/src/app/layout.tsx
  - client/web/src/app/not-found.tsx
tests:
  - server/internal/domain/system/legal_test.go
adrs: []
last_verified: null
verify: make verify
---

# Flow: governance/site-pages-legal-versions (DRAFT leaf)

Data-driven legal/contact/help pages with versioned, non-in-place publication.

## Trigger
Super Admin publishes a site-page document version; support/admin view
history; public reads the current document.
## Actors and permissions
- `/api/admin/site-pages*` reads require admin or support.
- Every write requires Super Admin (`requireSuperAdmin`).
- Public reads only the current published version.
## Preconditions
Document type is one of the seven `SitePageKeys` (`system/validate.go`):
`contact`, `terms`, `privacy`, `refund_policy`, `fee_schedule`,
`service_levels`, `guide_partner_agreement`; payload passes sanitization.
## Main path
1. `GET /api/admin/site-pages` lists the seven page types;
   `/api/admin/site-pages/{key}` returns current content and
   `.../{key}/history` lists versions.
2. `POST /api/admin/site-pages/publish` inserts a new `system.terms_documents`
   version and flips `is_current` on the previous row in one transaction (no
   in-place edit, no draft state).
3. Public routes read the current version through `/api/legal/...`
   (`system/legal.go`); contact facts use `GET/PUT /api/admin/company-profile`.
4. Guide/college acceptance is recorded by
   `external-admissions/guide-terms-and-agreements`, not here.
## Edge cases and refusals
Unknown slug or unpublished document returns 404; non-Super-Admin writes are
refused; history can republish an older version.
## Data and side effects
`system.terms_documents`, `system.app_config`, `system.creative_assets`, audit.
## Verification
- Tests on disk: `server/internal/domain/system/legal_test.go`.
- Verify command: `make verify`.
- Not verified: deep trace and run pending (`last_verified: null`).

## Out of scope / not permission for
Does not permit inventing content, editing published versions in place, or
storing legal acceptances here.

## Change history
- 2026-12-23 — registered as DRAFT leaf stub; reconciled against
  `admin/sitepages.go` and `system/{validate,legal}.go`.
