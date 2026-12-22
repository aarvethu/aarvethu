# AARVETHU Database Schema Overview (CTO Review)

Scope: compiled read-only from `server/migrations/001`–`132`, `server/internal/platform/config`, `server/internal/platform/db`, `docker-compose.yml` and `server/cmd/cleanup`. No live database was queried; operational numbers not visible in code/config are marked TBD.

## 1. Executive Summary

AARVETHU runs one **PostgreSQL** database (local dev: `postgres:16-alpine` via `docker-compose.yml`; cloud: managed Neon Postgres per `docs/DEPLOYMENT.md` — exact production engine version is **TBD (confirm with infra/ops)**), with **97 logical tables** across 7 domain schemas — `platform` (4), `student` (7), `catalog` (30), `crm` (27), `admissions` (7), `engagement` (6), `system` (16) — plus 13 monthly range partitions and a DEFAULT partition for `system.incident_log`. Multi-tenancy is a **shared database with schema-per-domain and row-level isolation (RLS)**: 94 of 97 tables enable RLS and 83 force it, with policies keyed on session settings (`app.current_user_id`, `app.current_user_role`, `app.current_college_id`, `app.auth_email`; `server/migrations/011_rls_policies.sql`); the three without RLS are `platform.sessions`, `system.reference_states` and `system.reference_districts`. There is **no read/write split in the application**: the API uses one `pgxpool` against `DB_DSN` (`DB_MAINT_DSN` is maintenance/migrate only), and the **caching/coordination layer is Valkey** (CSRF nonces, rate-limit counters, WebSocket tickets, real-time pub/sub, plus the `platform/cache` wrapper) — the Next.js landing page additionally uses ISR (`revalidate = 60`); no ORM is used (raw SQL repositories), and migrations are append-only files applied manually (never at deploy or boot).

## 2. Domain Map Table

| Domain | Core Tables | Owning Module/Package | Write Profile (hot/cold) | Retention Rule |
|---|---|---|---|---|
| Identity & Student (`platform`, `student`) | `platform.users`, `sessions`, `email_otps`, `login_attempts`; `student_profiles`, `student_personal`, `student_academic`, `student_preferences`, `student_kyc_documents`, `saved_colleges`, `compare_list` (11) | `internal/domain/identity`, `internal/domain/student` | Hot: login/OTP/session writes and profile edits; reference-style reads dominate | Sessions hard-deleted by `cmd/cleanup` when expired/revoked. Profiles and OTP rows: no purge path found in code — **TBD (confirm with infra/ops)** |
| Catalog — Colleges, Courses & Discovery (`catalog`) | `colleges` + 10 profile/section tables, `course_definitions`, `courses`, `course_fees`, `reviews`, `college_category_links`, `college_profile_views`, `college_card_clicks`, `sponsor_campaigns`, `sponsor_campaign_clicks`, score/compliance/waiting-list/contact-reveal tables, billing ledgers (30) | `internal/domain/catalog`, `sponsor`, `billing`, `trustscore`, `configschema`, `v4ops` | Hot: profile views, click ledgers, score events. Warm: profile/section edits. Cold: invoices, payouts, earnings | Colleges soft-deleted via `deleted_at`; no purge for views/clicks/score events — **TBD** |
| CRM — Guides, Leads & Credits (`crm`) | `guide_profiles`, `guide_kyc_documents`, `guide_agreements`, `guide_reviews`, `guide_review_verdicts`, `guide_referrals`, `guide_routing_rules`, `guide_college_mappings`, `guide_fee_offers`; `guidance_requests`, `leads`, `lead_acquisitions`, `lead_events`, `crm_students`, `crm_notes`, `crm_stage_log`, `access_grants`, `wallets`, `wallet_txns`; `credit_lots`, `credit_holds`, `contact_unlocks`, `guide_external_admissions`, `external_admission_memberships`, `external_admission_reservations`, `guide_offer_decisions`, `guide_payable_invoices` (27) | `internal/domain/guide`, `credits`, `v4ops`, `billing` | Hot: lead lifecycle/events, CRM notes and stage log, wallet transactions, external-admission ingestion. Warm: guide profiles, offers, payables | No DELETE/purge path found for lead events, wallet/credit ledgers, memberships — **TBD** |
| Admissions & Payments (`admissions`) | `applications`, `application_timeline`, `payments`, `refund_requests`, `application_drafts`, `certificate_returns`, `credit_disputes` (7) | `internal/domain/admissions`, `billing`, `v4ops` | Hot during admission windows: application create/status changes, timeline, payments. Drafts hot then stale | Drafts purged after 30 days by `cmd/cleanup`. Applications/payments/refunds: no delete observed — **TBD** |
| Engagement (`engagement`) | `chats`, `chat_messages`, `notifications`, `support_tickets`, `questions`, `question_responses` (6) | `internal/domain/engagement` | Hot: chat messages, notifications, ticket updates | Read notifications purged after 90 days (`cmd/cleanup`). Chats/messages/tickets/questions — **TBD** |
| System — Ops, Audit & Content (`system`) | `audit_log`, `incident_log` (partitioned), `app_config`, `terms_documents`, `landing_partners`, `landing_assets`, `partner_requests`, `creative_assets`, `important_dates` (9) | `internal/domain/incidents`, `system`, `v4ops`, `partners`, `partnerreq`, `student` | Cold/append-only: audit log is insert-only; incident log append + prune; config/legal/landing rows read-mostly | `audit_log`: permanent for financial, consent, credit, moderation and authentication rows; other rows pruned after `AUDIT_LOG_RETENTION_DAYS` (default 365, min 30) via nightly `fn_prune_audit_log` (migration 096). `incident_log`: archived after 30 days to R2, pruned after 90 days by default (`cmd/cleanup`) |
| Reference & Growth Config (`system`) | `growth_levels`, `growth_metrics`, `profile_sections`, `profile_fields`, `college_categories`, `reference_states`, `reference_districts` (7) | `internal/domain/configschema`, `internal/domain/catalog` | Cold: Super-Admin-only writes; SELECT-open definitions | No purge; definitions retained — **TBD** |

## 3. Per-Domain Condensed ERDs

Conventions: only PK, FK, UK and indexed status/state fields are shown (audit timestamps and JSON blobs omitted). Cross-block foreign keys are annotated in the attribute comment instead of being drawn, so each diagram stays within 6–12 tables. Cardinalities: `||--o{` one-to-zero-or-many, `||--o|` one-to-zero-or-one, `||--|{` one-to-one-or-many.

### 3.1 Identity & Student (11 tables)

```mermaid
erDiagram
    "platform.users" ||--o{ "platform.sessions" : owns
    "platform.users" ||--o{ "platform.login_attempts" : converted
    "platform.users" ||--o| "student.student_profiles" : has
    "student.student_profiles" ||--o| "student.student_personal" : extends
    "student.student_profiles" ||--o| "student.student_academic" : extends
    "student.student_profiles" ||--o| "student.student_preferences" : extends
    "platform.users" ||--o{ "student.student_kyc_documents" : uploads
    "platform.users" ||--o{ "student.saved_colleges" : saves
    "platform.users" ||--o{ "student.compare_list" : compares

    "platform.users" {
        uuid id PK
        citext email UK
        uuid student_id UK
        uuid college_id FK "catalog.colleges"
        user_role role "indexed WHERE deleted_at IS NULL"
        timestamptz deleted_at
    }
    "platform.sessions" {
        uuid id PK
        uuid user_id FK
        text token_hash UK
    }
    "platform.email_otps" {
        uuid id PK
        citext email "indexed with role, created_at"
        text role "indexed with email, created_at"
        timestamptz expires_at
    }
    "platform.login_attempts" {
        uuid id PK
        citext email UK "unique with attempted_role"
        text attempted_role UK "unique with email"
        uuid converted_user_id FK
    }
    "student.student_profiles" {
        uuid user_id PK,FK
    }
    "student.student_personal" {
        uuid user_id PK,FK
    }
    "student.student_academic" {
        uuid user_id PK,FK
    }
    "student.student_preferences" {
        uuid user_id PK,FK
        uuid preferred_college_id FK "catalog.colleges"
    }
    "student.student_kyc_documents" {
        uuid id PK
        uuid user_id FK "partial unique WHERE is_current"
        bool is_current "indexed with user_id"
        uuid verified_by FK
    }
    "student.saved_colleges" {
        uuid user_id PK,FK
        uuid college_id PK,FK "catalog.colleges"
    }
    "student.compare_list" {
        uuid user_id PK,FK
        uuid college_id PK,FK "catalog.colleges"
    }
```

### 3.2 Catalog — College Core & Profile (11 tables)

```mermaid
erDiagram
    "catalog.colleges" ||--o| "catalog.college_legal" : has
    "catalog.colleges" ||--o| "catalog.college_representative" : has
    "catalog.colleges" ||--o| "catalog.college_bank_details" : has
    "catalog.colleges" ||--o| "catalog.college_infra" : has
    "catalog.colleges" ||--o| "catalog.college_admission" : has
    "catalog.colleges" ||--o| "catalog.college_placement" : has
    "catalog.colleges" ||--o| "catalog.college_hostel" : has
    "catalog.colleges" ||--o| "catalog.college_food" : has
    "catalog.colleges" ||--|{ "catalog.college_food_menu" : publishes
    "catalog.colleges" ||--|{ "catalog.college_photos" : owns

    "catalog.colleges" {
        uuid id PK
        text college_code UK
        text seo_slug UK
        college_status partner_status "indexed, partial deleted_at IS NULL"
        college_listing_type listing_type "indexed with updated_at DESC"
        bool listing_published "indexed with listing_type"
        bool is_published "generated; partial index with listing_type"
        smallint score "indexed DESC"
        bool sponsored "partial index WHERE sponsored"
        timestamptz deleted_at "partial indexes"
    }
    "catalog.college_legal" {
        uuid college_id PK,FK
    }
    "catalog.college_representative" {
        uuid college_id PK,FK
    }
    "catalog.college_bank_details" {
        uuid college_id PK,FK
        text account_number
        text ifsc
    }
    "catalog.college_infra" {
        uuid college_id PK,FK
    }
    "catalog.college_admission" {
        uuid college_id PK,FK
    }
    "catalog.college_placement" {
        uuid college_id PK,FK
    }
    "catalog.college_hostel" {
        uuid college_id PK,FK
    }
    "catalog.college_food" {
        uuid college_id PK,FK
    }
    "catalog.college_food_menu" {
        uuid id PK
        uuid college_id FK
        text day UK "unique with college_id"
    }
    "catalog.college_photos" {
        uuid id PK
        uuid college_id FK
    }
```

### 3.3 Catalog — Courses, Discovery & Reviews (9 tables)

```mermaid
erDiagram
    "catalog.course_definitions" ||--o{ "catalog.courses" : defines
    "catalog.courses" ||--o| "catalog.course_fees" : prices
    "catalog.courses" ||--o{ "catalog.college_card_clicks" : clicked
    "catalog.sponsor_campaigns" ||--o{ "catalog.sponsor_campaign_clicks" : billed

    "catalog.course_definitions" {
        uuid id PK
        text degree UK "normalized degree+branch+shortform"
        text shortform UK "normalized degree+shortform"
        bool active "indexed with sort_order"
    }
    "catalog.courses" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        uuid course_definition_id FK
        bool admission_open "partial index WHERE true"
        bool archived
    }
    "catalog.course_fees" {
        uuid course_id PK,FK
    }
    "catalog.college_category_links" {
        uuid college_id PK,FK "catalog.colleges"
        uuid category_id PK,FK "system.college_categories"
    }
    "catalog.reviews" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        citext student_email "indexed, no user FK"
        review_status status "indexed"
    }
    "catalog.college_profile_views" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        text viewer_email UK "unique with college_id, viewed_on"
        date viewed_on UK "unique with college_id, viewer_email"
    }
    "catalog.college_card_clicks" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        uuid student_id FK "platform.users"
        uuid course_id FK "catalog.courses"
        date click_date UK "unique with college_id, student_id"
    }
    "catalog.sponsor_campaigns" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        uuid created_by FK "platform.users"
        text status "indexed with start_date, end_date"
        text placement UK "partial unique active with college_id"
    }
    "catalog.sponsor_campaign_clicks" {
        uuid id PK
        uuid campaign_id FK
        uuid student_id FK "platform.users"
        uuid course_id FK "catalog.courses"
        date click_date UK "unique with campaign_id, student_id"
    }
```

### 3.4 Catalog — College Monetisation & Compliance (10 tables)

```mermaid
erDiagram
    "catalog.college_compliance_items" ||--o{ "catalog.college_compliance_status" : tracked_by

    "catalog.college_earnings" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        uuid application_id FK "admissions.applications"
        uuid payment_id UK "admissions.payments"
    }
    "catalog.college_payouts" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        text status "indexed"
    }
    "catalog.college_invoices" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        text invoice_number UK
        text txn_id UK
        text status
    }
    "catalog.college_contract_terms" {
        uuid college_id PK,FK
    }
    "catalog.college_growth_unlocks" {
        uuid college_id PK,FK "catalog.colleges"
        smallint level PK
    }
    "catalog.college_waiting_list" {
        uuid course_id PK,FK "catalog.courses"
        uuid college_id FK "catalog.colleges"
    }
    "catalog.college_compliance_items" {
        text code PK
    }
    "catalog.college_compliance_status" {
        uuid college_id PK,FK "catalog.colleges"
        text item_code PK,FK
        text status
    }
    "catalog.college_score_events" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        text event_type "indexed with created_at"
        timestamptz expires_at "indexed with college_id"
    }
    "catalog.contact_reveals" {
        uuid id PK
        uuid college_id FK,UK "composite with application_id"
        uuid application_id FK,UK "composite with college_id"
    }
```

### 3.5 CRM — Guide Network (9 tables)

```mermaid
erDiagram
    "crm.guide_profiles" {
        uuid user_id PK,FK "platform.users"
        text guide_code UK "partial unique WHERE NOT NULL"
        crm_guide_verification_status verification_status
    }
    "crm.guide_kyc_documents" {
        uuid id PK
        uuid guide_id FK "platform.users; partial unique WHERE is_current"
        bool is_current "indexed with guide_id"
        uuid verified_by FK "platform.users"
    }
    "crm.guide_agreements" {
        uuid id PK
        uuid guide_id FK "platform.users"
        text agreement_version UK "unique with guide_id"
    }
    "crm.guide_reviews" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid request_id UK,FK "crm.guidance_requests"
    }
    "crm.guide_review_verdicts" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid reviewer_user_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
    }
    "crm.guide_referrals" {
        uuid id PK
        uuid guide_id FK "platform.users"
        text code UK
        text status
    }
    "crm.guide_routing_rules" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
        bool active "indexed"
        text state
    }
    "crm.guide_college_mappings" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
        text department UK "unique with guide_id, college_id"
        text status "indexed with college_id"
    }
    "crm.guide_fee_offers" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
        text status "indexed with college_id, created_at"
    }
```

### 3.6 CRM — Lead Marketplace & Student CRM (10 tables)

```mermaid
erDiagram
    "crm.guidance_requests" ||--o| "crm.leads" : generates
    "crm.guidance_requests" ||--o{ "crm.crm_students" : bound_to
    "crm.leads" ||--o| "crm.lead_acquisitions" : acquired_by
    "crm.crm_students" ||--o{ "crm.crm_notes" : notes
    "crm.crm_students" ||--o{ "crm.crm_stage_log" : stage_history

    "crm.guidance_requests" {
        uuid id PK
        uuid student_id UK,FK "unique with guide_id, college_id"
        uuid guide_id UK,FK "platform.users"
        uuid college_id UK,FK "catalog.colleges"
        uuid selected_guide_id "partial index"
        text status "indexed with guide_id, created_at"
    }
    "crm.leads" {
        uuid id PK
        uuid student_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
        uuid course_id FK "catalog.courses"
        uuid guidance_request_id UK,FK "partial unique, crm.guidance_requests"
        text status "indexed with expires_at"
        timestamptz expires_at "indexed with status"
    }
    "crm.lead_acquisitions" {
        uuid id PK
        uuid lead_id UK,FK
        uuid guide_id FK "platform.users"
    }
    "crm.lead_events" {
        uuid id PK
        uuid student_id FK "platform.users"
        uuid college_id FK "catalog.colleges"
        uuid course_id FK "catalog.courses"
        text source
    }
    "crm.crm_students" {
        uuid id PK
        uuid guide_id UK,FK "unique with student_id"
        uuid student_id UK,FK "platform.users"
        uuid request_id FK "crm.guidance_requests"
        uuid active_application_id FK "admissions.applications"
        text stage "indexed with guide_id, last_activity_at"
    }
    "crm.crm_notes" {
        uuid id PK
        uuid crm_student_id FK
        text kind
    }
    "crm.crm_stage_log" {
        uuid id PK
        uuid crm_student_id FK
        text from_stage
        text to_stage
    }
    "crm.access_grants" {
        uuid id PK
        uuid student_id UK,FK "unique with guide_id"
        uuid guide_id UK,FK "platform.users"
        timestamptz expires_at
    }
    "crm.wallets" {
        uuid guide_id PK,FK "platform.users"
    }
    "crm.wallet_txns" {
        uuid id PK
        uuid guide_id FK "platform.users"
        text kind
        text ref_type
    }
```

### 3.7 CRM — Credits & External Admissions (8 tables)

```mermaid
erDiagram
    "crm.guide_external_admissions" ||--o| "crm.external_admission_memberships" : membership
    "crm.guide_external_admissions" ||--o| "crm.external_admission_reservations" : reservation

    "crm.credit_lots" {
        uuid id PK
        uuid user_id FK "platform.users"
        timestamptz expires_at "indexed with user_id WHERE remaining > 0"
    }
    "crm.credit_holds" {
        uuid id PK
        uuid student_id FK "platform.users"
        uuid guide_id FK "platform.users"
        uuid request_id UK,FK "crm.guidance_requests"
        crm_credit_hold_status status
    }
    "crm.contact_unlocks" {
        uuid id PK
        uuid lead_id FK "crm.leads"
        uuid guide_id FK "platform.users"
        text kind
    }
    "crm.guide_external_admissions" {
        uuid id PK
        uuid guide_id FK "platform.users"
        uuid student_user_id FK "platform.users"
        text student_mobile UK "partial unique active with guide_id, college_name, course_label"
        text idempotency_key UK "partial unique with guide_id"
        text status "indexed with created_at"
        text credit_state
    }
    "crm.external_admission_memberships" {
        uuid id PK
        uuid submission_id UK,FK
        uuid student_user_id FK "platform.users"
        uuid guide_id FK "platform.users"
        text status
    }
    "crm.external_admission_reservations" {
        uuid id PK
        uuid submission_id UK,FK
        uuid guide_id FK "platform.users"
        text state "indexed with guide_id"
    }
    "crm.guide_offer_decisions" {
        uuid id PK
        uuid offer_id FK "crm.guide_fee_offers"
        uuid college_id FK "catalog.colleges"
        uuid decided_by FK "platform.users"
    }
    "crm.guide_payable_invoices" {
        uuid id PK
        uuid guide_id FK "platform.users"
        text invoice_no UK
        text status
    }
```

### 3.8 Admissions & Payments (7 tables)

```mermaid
erDiagram
    "admissions.applications" ||--o{ "admissions.application_timeline" : logs
    "admissions.applications" ||--o{ "admissions.payments" : paid_by
    "admissions.applications" ||--o{ "admissions.refund_requests" : refunds
    "admissions.applications" ||--o| "admissions.certificate_returns" : returns

    "admissions.applications" {
        uuid id PK
        uuid student_id FK "platform.users"
        citext student_email UK "partial unique active with college_id, course_id"
        uuid college_id FK "catalog.colleges"
        uuid course_id FK "catalog.courses"
        text app_number UK
        text admission_number UK
        application_status status "indexed, composite college_id+status"
    }
    "admissions.application_timeline" {
        uuid id PK
        uuid application_id FK
    }
    "admissions.payments" {
        uuid id PK
        uuid application_id FK
        text txn_id UK
        payment_status status
        payment_type type
    }
    "admissions.refund_requests" {
        uuid id PK
        uuid application_id FK
        refund_status status
        refund_type type
    }
    "admissions.application_drafts" {
        uuid id PK
        citext student_email UK "unique with college_id, course_id"
        uuid college_id FK "catalog.colleges"
        uuid course_id FK "catalog.courses"
    }
    "admissions.certificate_returns" {
        uuid id PK
        uuid application_id UK,FK
        uuid college_id FK "catalog.colleges"
        text status
    }
    "admissions.credit_disputes" {
        uuid id PK
        uuid student_id FK "platform.users"
        text status "indexed with created_at"
    }
```

### 3.9 Engagement & Support (6 tables)

```mermaid
erDiagram
    "engagement.chats" ||--o{ "engagement.chat_messages" : contains
    "engagement.questions" ||--o{ "engagement.question_responses" : answered_by

    "engagement.chats" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        citext student_email UK "unique with college_id"
    }
    "engagement.chat_messages" {
        uuid id PK
        uuid chat_id FK
    }
    "engagement.notifications" {
        uuid id PK
        citext user_email "indexed"
        bool read "partial index WHERE read = false"
    }
    "engagement.support_tickets" {
        uuid id PK
        citext user_email "indexed"
        ticket_status status
    }
    "engagement.questions" {
        uuid id PK
        uuid to_college_id FK "catalog.colleges"
        text status
    }
    "engagement.question_responses" {
        uuid id PK
        uuid question_id FK
    }
```

### 3.10 System — Ops, Audit & Content (9 tables)

```mermaid
erDiagram
    "system.audit_log" {
        uuid id "no PK declared"
        citext user_email "indexed"
        user_role role
        text action "trigger-guarded append-only"
    }
    "system.incident_log" {
        uuid id PK "composite PK with logged_at"
        timestamptz logged_at PK "partition key"
        text incident_code UK "unique with logged_at"
        text correlation_id "partial index WHERE NOT NULL"
        incident_status status "partial index WHERE unresolved"
        incident_severity severity "partial index WHERE critical"
    }
    "system.app_config" {
        text key UK "unique index, no PK"
    }
    "system.terms_documents" {
        uuid id "no PK declared"
        text doc_type UK "unique with version"
        text version UK "unique with doc_type"
        bool is_current "partial unique WHERE true on doc_type"
    }
    "system.landing_partners" {
        uuid id PK
        text kind "indexed with position, created_at"
    }
    "system.landing_assets" {
        text slot PK
    }
    "system.partner_requests" {
        uuid id PK
        text status "indexed with created_at"
        text kind "indexed with created_at"
    }
    "system.creative_assets" {
        uuid id PK
        uuid college_id FK "catalog.colleges"
        uuid guide_id FK "platform.users"
        text status "indexed with created_at"
    }
    "system.important_dates" {
        uuid id "no PK declared"
        date due_date "indexed with sort_order"
    }
```

### 3.11 System — Reference & Growth Config (7 tables)

```mermaid
erDiagram
    "system.profile_sections" ||--o{ "system.profile_fields" : contains

    "system.growth_levels" {
        uuid id PK
        int level UK
        text key UK
        bool active
    }
    "system.growth_metrics" {
        uuid id PK
        text key UK
        bool active
    }
    "system.profile_sections" {
        uuid id PK
        text key UK
        text kind
        bool active
    }
    "system.profile_fields" {
        uuid id PK
        text section_key FK "system.profile_sections"
        text key UK "unique with section_key"
        text input_type
        bool active
    }
    "system.college_categories" {
        uuid id PK
        text slug UK
        text name UK "unique on lower(name)"
        bool active
    }
    "system.reference_states" {
        int id "identity, no PK declared"
        text name
        text code
    }
    "system.reference_districts" {
        int id "identity, no PK declared"
        text state_name "indexed"
        text name
    }
```

## 4. Constraints, Indexes, and Trade-Offs

- **Isolation is RLS-first, with explicit exceptions.** 94 of 97 tables enable RLS and 83 force it; policies use `current_setting('app.*')` GUCs (`011_rls_policies.sql`, `075_auth_otp_and_attempts.sql`). `platform.sessions` is accessed via `token_hash` lookups before the user context exists; `system.reference_states`/`reference_districts` are public reference data. Tables with RLS enabled but not forced (e.g. `platform.users`, `system.incident_log`, `crm.guide_payable_invoices`, `crm.guide_referrals`, `admissions.certificate_returns`, `admissions.credit_disputes`, `catalog.college_compliance_*`, `catalog.college_waiting_list`, `system.creative_assets`) rely on the runtime role not owning the table — verify the Render/Neon role does not bypass RLS; **TBD (confirm with infra/ops)**. The migrate tool temporarily toggles `FORCE` off while seeding and re-applies it (`cmd/migrate/rls_unforce.go`).
- **Idempotency / duplicate protection lives in unique indexes.** Notable keys: `admissions.applications` unique `app_number`, `admission_number`, and the partial active-application index `(student_email, college_id, course_id) WHERE status NOT IN ('rejected','withdrawn','offer_unavailable')` (migration 039); `admissions.payments.txn_id`; `catalog.college_invoices.invoice_number`/`txn_id`; `catalog.college_earnings.payment_id`; `catalog.contact_reveals (college_id, application_id)`; `catalog.college_profile_views (college_id, viewer_email, viewed_on)`; `catalog.college_card_clicks (college_id, student_id, click_date)`; `catalog.sponsor_campaign_clicks (campaign_id, student_id, click_date)`; `crm.leads.guidance_request_id` partial unique; `crm.lead_acquisitions.lead_id`; `crm.credit_holds.request_id`; `crm.guide_reviews.request_id`; `crm.guide_external_admissions (guide_id, idempotency_key)` and active-dedupe `(guide_id, student_mobile, lower(college_name), lower(course_label)) WHERE status IN ('pending','verified')`; `crm.external_admission_memberships.submission_id` and `..._reservations.submission_id`; `platform.sessions.token_hash`; `system.terms_documents (doc_type, version)` plus one current version per type; `system.incident_log (incident_code, logged_at)`; `student.student_kyc_documents` and `crm.guide_kyc_documents` one current doc per user/guide.
- **Indexing is partial-index heavy — 144 distinct explicit index definitions, 41 partial.** Core browse path uses `catalog.colleges` partial indexes on `(state, ownership, institution_type)`, `score DESC`, `min_tuition`, `partner_status`, `sponsored`, `listing_type, updated_at DESC WHERE is_published`, and `lower(btrim(name))` search — all gated on `deleted_at IS NULL` or published/verified states. Partial indexes cut index size and write cost, but bind query plans to exact predicates; any new filter must match the predicate or it scans. **Trade-off:** 42 FK columns have no leading index (examples: `platform.sessions.user_id`, `crm.crm_students.student_id`, `crm.leads.college_id`, `crm.leads.course_id`, `admissions.applications.course_id`, `engagement.questions.to_college_id`), so parent deletes (cascade) and per-college/per-user joins can scan; add indexes only when a concrete slow query is measured.
- **Migrations are append-only and manual.** 131 migration files; deploy never applies migrations, server boot only logs drift (`db.VerifySchema`). Migration 037 drops `admissions.application_documents`, so a full replay from 001 does not work; remediation uses forward files and `--apply-pending` against the configured database. `system.incident_log` partitions exist through Sep 2027 plus DEFAULT; new months need forward migrations (boot warns when the newest partition is within 30 days of its horizon). Existing migrations use normal `CREATE INDEX` (no `CONCURRENTLY`), so large-table index additions should be planned as separate forward files.
- **Denormalized snapshots are intentional.** Applications store student/course/college references plus immutable `app_number`/`admission_number`; payments store terms/refund consent versions and amounts; `college_earnings`, `college_invoices`, `college_payouts` snapshot financial amounts; `crm.guide_external_admissions` keeps external college/course text and mobile (outside catalog); `college_score_events` carries `expires_at`, with `colleges.score` as a cached projection; `leads` snapshots college/course/student; `audit_log`/`incident_log` keep user email/role snapshots. Reads must treat these as historical facts, not live joins.
- **Soft delete vs hard delete.** `platform.users.deleted_at` and `catalog.colleges.deleted_at` are soft deletes (partial indexes filter them); everything else deletes via FK `ON DELETE CASCADE` for child rows (sessions, profiles, timeline, payments, chat messages, CRM notes) or refuses delete through append-only triggers (`system.audit_log`). `system.incident_log` rows are removed only via partition archive/prune in `cmd/cleanup`.

## 5. Known Risks and Open Items

| # | Risk / gap | Evidence | Recommended action |
|---|---|---|---|
| R1 | Six `system` tables have no declared primary key: `audit_log`, `app_config`, `terms_documents`, `important_dates`, `reference_states`, `reference_districts` | `009_system.sql`, `029_important_dates.sql` | Add PKs in forward migrations (UUID/identity) before data volume grows; `app_config.key` currently relies on a unique index only |
| R2 | Email-keyed cross-domain links without FKs: `engagement.notifications.user_email`, `support_tickets.user_email`, `catalog.reviews.student_email`, `college_profile_views.viewer_email`, `admissions.application_drafts.student_email`, `platform.email_otps` (pre-auth by design) | `008_engagement.sql`, `005_catalog.sql`, `007_admissions.sql`, `075_auth_otp_and_attempts.sql` | Decide whether orphan rows on user deletion/email change are acceptable; add periodic reconciliation or FKs where lifecycle allows |
| R3 | Append/high-volume tables with no purge path found in code: `crm.lead_events`, `catalog.college_score_events`, `college_profile_views`, `college_card_clicks`, `sponsor_campaign_clicks`, `admissions.application_timeline`, `engagement.chat_messages`, `platform.email_otps` | `cmd/cleanup` handles sessions, drafts, read notifications, expired credits and incidents only | Set explicit retention windows with product/legal and implement pruning (partitions or scheduled deletes) — **TBD (confirm with infra/ops)** |
| R4 | `system.incident_log` partition horizon ends 2027-09 (plus DEFAULT); rows landing in DEFAULT cannot be pruned without splitting | `068_incident_log.sql`; boot warning in `db` | Add monthly partition migrations on a schedule; monitor DEFAULT row count |
| R5 | 42 FK columns lack a leading index (examples: `platform.sessions.user_id`, `crm.crm_students.student_id`, `crm.leads.college_id`, `crm.leads.course_id`, `admissions.applications.course_id`, `engagement.questions.to_college_id`) | migrations 005–131 | Measure real query plans under production-like volume; add targeted indexes via forward migrations |
| R6 | JSONB flexibility without DB-level shape enforcement (`colleges.custom_fields`, `college_*` section snapshots, `application_drafts.form_data`, `audit_log.metadata`, `incident_log.context`, `app_config.value`, profile field options) | migrations 005/007/009/064/068 | Validate shapes in the service layer (already partly done) and add a schema-version key before bulk analytics/backfills |
| R7 | Sensitive data stored in plaintext columns: bank `account_number`/`ifsc` (`catalog.college_bank_details`), mobile/email PII across users/profiles, KYC object keys (`student.student_kyc_documents`, `crm.guide_kyc_documents`) | `005_catalog.sql`, `004_platform.sql`, `098_v4_guide_kyc_and_review.sql` | Confirm at-rest encryption and access logging with infra/ops; avoid exposing bank/PII columns in broad admin reads |
| R8 | Production topology is not captured in repo: Neon Postgres engine version, connection pool ceilings, replica/read-split plan, expected row growth, backup/PITR/RPO/RTO | `render.yaml`, `docs/DEPLOYMENT.md` (names Neon, no version/volumes) | **TBD (confirm with infra/ops)** before sizing indexes and partitioning decisions |

Operational details marked **TBD (confirm with infra/ops)**: production PostgreSQL version; write volumes and growth per hot table; backup/RPO/RTO; retention sign-off for R3 tables; whether the runtime DB role owns any RLS-enabled (not forced) tables; read-replica strategy.
