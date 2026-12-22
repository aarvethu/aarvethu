 # AARVETHU Database Schema — Enterprise Design
 
 > **Status:** Design / Planning phase — no implementation yet.
 > **Source of truth:** `reference/aarvethu-app-v8.html` (seed data, §3 of `ARCHITECTURE.md`).
 > **Bindings:** This file is referenced by `AGENTS.md`, `docs/client-web-architecture.md`, and `docs/server-architecture.md`.
 
 ---
 
 ## 1. Design Philosophy & Key Decisions
 
 ### 1.1 Multi-tenant vs Shared-Schema — The Honest Answer
 
 AARVETHU is **not a classic multi-tenant SaaS**. It is a **marketplace/platform model**:
 
 - Students search and compare **across all colleges** — data must be queryable together, not isolated per-tenant.
 - Colleges see only **their own** applications, reviews, and chats — row-level scoping, not schema isolation.
 - Admin/support see **everything**.
 
 **Decision: Schema-based modular separation (not tenant isolation) + Row-Level Security.**
 
 Six logical schemas partition by **domain concern**, not by tenant:
 
 | Schema | Concern | Who reads | Who writes |
 |---|---|---|---|
 | `platform` | Auth, identity, sessions | All roles | All roles |
 | `catalog` | College directory, courses, fees, reviews | Public (search), students, colleges, admin | Colleges (own), admin |
 | `student` | Student profiles, preferences, saved/compare | Students (own), admin | Students (own) |
 | `admissions` | Applications, payments, refunds, drafts, timeline | Students (own), colleges (own), admin | Students, colleges, admin |
 | `engagement` | Chats, notifications, questions, tickets | Students, colleges, support, admin | All roles |
 | `system` | Audit log, legal docs, reference data, config | Admin, support | Admin, system |
 
 RLS policies enforce college-level isolation within shared tables (e.g., `admissions.applications` rows are visible to the college that owns them or the student who created them).

**Seeding with FORCE RLS (Neon note):** migration `013_rls_force.sql` FORCEs RLS on all 34 data tables (plus `college_profile_views` in 021 and `important_dates` in 029), so even the table owner is bound when the owner lacks `BYPASSRLS`. Locally a true superuser (`DB_MAINT_DSN`) bypasses this. On Neon there is no superuser; the Neon owner role may or may not carry `BYPASSRLS` depending on project. Where it does (this project's `neondb_owner`), the owner can seed directly. Where it does not, seed inserts would fail RLS. The migrate tool therefore toggles `FORCE` off around each seed file, runs the seed as the table-owning Neon role, then re-applies `FORCE` (`server/cmd/migrate/rls_unforce.go`). This touches only the FORCE flag — never a policy, and never the append-only `system.audit_log`. The runtime role `aarvethu_app` is a dedicated non-owner, non-`BYPASSRLS` role so RLS binds for the server; `DB_DSN` must never point at a `BYPASSRLS` role.
 
 ### 1.2 ID Strategy
 
 - **Primary keys:** `UUID` (v4 via `gen_random_uuid()`) — globally unique, no collision across schemas, safe for distributed ID generation, no sequential enumeration attack surface.
 - **Business codes:** `TEXT` with `UNIQUE` constraint — `ARV-CLG-00000001` (college), `ARV-STU-A1B2C3D4` (student), `ARV-APP-00000001` (application), `ARV-ADM-XXXXXXXX` (admission number), `TXN-DEMO-NNNNNN` (transaction). These are display-layer codes, not PKs.
 - **Foreign keys:** `UUID` referencing the parent table's PK.
 - **PK never crosses a tenant boundary:** no API returns `platform.users.id`
   (or any other table PK) to another tenant. Cross-tenant surfaces (e.g. the
   college review queue/dialog and its exports) carry the business codes
   (`platform.users.student_id` → `student_code`, `app_number`, …) instead
   (user-directed 2026-09-26; `admissions` list DTOs select
   `COALESCE(u.student_id,'')`).
 
 ### 1.3 Money Type
 
 Indian rupees. Tuition reaches lakhs (₹1,40,000), placement packages reach crores (₹18,00,000). Use `NUMERIC(12,2)` for all monetary columns — exact arithmetic, no float drift, range up to ₹99,99,99,99,999.99.
 
 ### 1.4 Timestamps
 
 - `TIMESTAMPTZ` for all `created_at`, `updated_at`, `expires_at` — stored UTC, displayed in IST.
 - `DATE` for calendar fields (DOB, deadlines, app start/end).
 - Audit columns on every table: `created_at`, `updated_at`. Soft-delete `deleted_at TIMESTAMPTZ NULL` on user-mutable tables.
 
 ### 1.5 Audit Trail
 
 Every state-changing write records who, when, what, and result. The `system.audit_log` table is **append-only for UPDATE** — no row is ever edited (trigger `tr_audit_no_update` → `fn_prevent_modify`). DELETE is narrowed to a single path (V4.0 §13; migration `096_v4_audit_log_retention.sql` supersedes `071_audit_log_retention.sql`): **financial, consent, credit, moderation and authentication rows are retained permanently** and rejected by `system.fn_audit_row_is_permanent`, while only non-sensitive operational rows older than the configured retention window (`AUDIT_LOG_RETENTION_DAYS`, default 1 year, minimum 30) may be removed by the nightly 00:00 IST scheduler through `system.fn_prune_audit_log`, guarded by `system.fn_audit_retention_guard` and the GUC-gated `audit_prune_delete` RLS policy. The migrate tool's FORCE-RLS toggle around seeds still never touches a policy or an audit row — 096 is an ordinary numbered migration, not a FORCE toggle.
 
 ### 1.6 What Changed From the Demo
 
 | Demo (localStorage) | Production (PostgreSQL) | Why |
 |---|---|---|
 | `password` plaintext | `password_hash TEXT NOT NULL` | Security — never store plaintext |
 | `id: number` (Date.now()) | `id UUID PK` | No enumeration, no collision |
 | Nested objects in one JSON blob | Normalized tables + JSONB for flag groups | Queryability, constraints, indexes |
 | `studentProfiles` keyed by email | `student.student_profiles` 1:1 with `platform.users` | Relational integrity |
 | `db.refundRequests` embedded in application | `admissions.refund_requests` table (1:N) | Queryable, admin panel needs flat list |
 | `db.drafts` keyed by `email::collegeId::courseId` | `admissions.application_drafts` table | Queryable, expiry, cleanup |
 | `uploadedFileStore` in-memory (not persisted) | Cloudflare R2 object keys | Persistence, signed URLs, access control |
 
 ---
 
 ## 2. Schema Organization
 
 ```
 aarvethu_db
 ├── platform       — users, sessions
 ├── catalog         — colleges, courses, fees, reviews, profiles
 ├── student         — student profiles, preferences, saved/compare
 ├── admissions      — applications, payments, refunds, drafts, timeline
 ├── engagement      — chats, messages, notifications, questions, tickets
 └── system          — audit_log, terms_documents, reference data, config, important_dates
 ```
 
 ```sql
 CREATE SCHEMA IF NOT EXISTS platform;
 CREATE SCHEMA IF NOT EXISTS catalog;
 CREATE SCHEMA IF NOT EXISTS student;
 CREATE SCHEMA IF NOT EXISTS admissions;
 CREATE SCHEMA IF NOT EXISTS engagement;
 CREATE SCHEMA IF NOT EXISTS system;
 
 SET search_path TO platform, catalog, student, admissions, engagement, system, public;
 ```
 
 ---
 
 ## 3. Enumerations (CREATE TYPE)
 
 ```sql
 -- ═══ platform ═══
 CREATE TYPE user_role AS ENUM ('student', 'guide', 'college', 'support', 'admin');
 
 -- ═══ catalog ═══
 CREATE TYPE college_status AS ENUM ('draft', 'submitted', 'under_verification', 'correction_required', 'verified', 'suspended', 'rejected');
 CREATE TYPE ownership_type AS ENUM ('Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other');
 CREATE TYPE seat_status AS ENUM ('live_verified', 'recently_verified', 'information_only');
 CREATE TYPE startup_availability AS ENUM ('available', 'not_available', 'not_provided');
 CREATE TYPE review_status AS ENUM ('approved', 'hidden', 'reported');
 
 -- ═══ admissions ═══
CREATE TYPE application_status AS ENUM (
   'submitted', 'under_review', 'document_verification', 'correction_required',
   'shortlisted', 'offer', 'fee_pending', 'confirmed',
   'rejected', 'withdrawn', 'offer_unavailable'
);
-- `document_verification` is retired; it remains only for legacy timeline rows.
 CREATE TYPE payment_type AS ENUM ('application_fee', 'admission_fee');
 CREATE TYPE payment_method AS ENUM ('UPI', 'Card', 'Net Banking');
 CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed');
 CREATE TYPE refund_status AS ENUM ('requested', 'approved', 'rejected');
 CREATE TYPE refund_type AS ENUM ('application_fee', 'admission_fee');
 
 -- ═══ engagement ═══
 CREATE TYPE chat_sender AS ENUM ('student', 'college');
 CREATE TYPE ticket_status AS ENUM ('open', 'closed');
 CREATE TYPE question_status AS ENUM ('open', 'closed');
 
-- ═══ system ═══
  CREATE TYPE audit_result AS ENUM ('success', 'failure');
  CREATE TYPE legal_doc_type AS ENUM ('terms', 'refund_policy');

  -- 081_legal_document_types.sql adds three labels (widened in place; see below):
  --   ALTER TYPE legal_doc_type ADD VALUE 'privacy';
  --   ALTER TYPE legal_doc_type ADD VALUE 'fee_schedule';
  --   ALTER TYPE legal_doc_type ADD VALUE 'service_levels';
  -- They are published as rows by 082_legal_document_publication.sql. The enum and
  -- its publication rows are deliberately split across two files because
  -- PostgreSQL cannot use a new label in the transaction that added it (the same
  -- split as 050/056). Every label here is a standalone public URL, not a section
  -- of another document — see docs/client-web-architecture.md §6.1bf.
  -- 083_site_page_contact_type.sql adds the editable Contact & Grievances page:
  --   ALTER TYPE legal_doc_type ADD VALUE 'contact';
  -- published (with the structured company profile) by
  -- 084_site_page_contact_publish.sql. See §6.1bg.
  ```
 
 ---
 
 ## 4. Schema: `platform`
 
 ### 4.1 `platform.users`
 
 **Purpose:** Core identity table. One row per human account — student, student guide, college partner, support staff, or super admin. **Email is the login key (case-insensitive) for staff roles; `mobile` is the student login identity** (OTP login, migration 033 — user-directed deviation 2026-09-15, AGENTS.md §3.2).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | Surrogate primary key |
 | 2 | `email` | CITEXT | NO | | | **UQ** `uk_users_email` | Login key, case-insensitive (requires `citext` extension) |
 | 3 | `password_hash` | TEXT | NO | | | | Argon2id or bcrypt hash — never plaintext. The unusable `!` marker is written for OTP-only rows: email-OTP/Google students, and all admin/support staff (migration 077) |
 | 4 | `role` | `user_role` | NO | | | | `student` / `guide` / `college` / `support` / `admin` |
 | 5 | `name` | TEXT | NO | | | | Display name |
 | 6 | `mobile` | TEXT | YES | | | **CK** `ck_users_mobile` `~ '^[6-9]\d{9}$'`, **UQ** `uq_users_active_mobile` (partial) | 10-digit Indian mobile; **student OTP-login identity**; partial unique where `deleted_at IS NULL` (migration 033); null for non-students |
 | 7 | `student_id` | TEXT | YES | | | **UQ** `uk_users_student_id` | `ARV-STU-XXXXXXXX`, students only |
 | 8 | `college_id` | UUID | YES | | **FK** → `catalog.colleges(id)` | | College scope, college role only |
 | 9 | `suspended` | BOOLEAN | NO | `false` | | | Account suspension flag |
 | 10 | `suspend_reason` | TEXT | YES | | | | Reason recorded on suspension |
 | 11 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
| 12 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
| 13 | `deleted_at` | TIMESTAMPTZ | YES | | | | Soft delete (preserves audit trail) |
| 14 | `email_verified_at` | TIMESTAMPTZ | YES | | | | Set on first successful OTP/Google mint (migration 075) |
| 15 | `mobile_verified_at` | TIMESTAMPTZ | YES | | | | Set when the student mobile gate passes (migration 075) |
| 16 | `google_sub` | TEXT | YES | | | **UQ** `uq_users_google_sub` (partial) | Stable Google account id (ID-token `sub`) for the student Google login (migration 078); null for guide/college/staff and email-OTP-only students |
  
  **Constraints:**
 - `ck_users_role_college`: `role = 'college' AND college_id IS NOT NULL` OR `role != 'college'`
 - `ck_users_role_student_id`: `role = 'student' AND student_id IS NOT NULL` OR `role != 'student'`
 - `ck_users_email`: `email ~ '^[^@]+@[^@]+\.[^@]+$'`
 - `uq_users_active_mobile` (partial, migration 033): `UNIQUE (mobile) WHERE mobile IS NOT NULL AND deleted_at IS NULL` — a mobile lookup resolves to at most one active account (student OTP login).
  - `uq_users_google_sub` (partial, migration 078): `UNIQUE (google_sub) WHERE google_sub IS NOT NULL` — one Google account maps to at most one platform user; the many NULL google_sub rows (staff/guide/college/email-OTP-only students) never collide. `password_hash` stays NOT NULL (Google students carry the unusable `!` marker). The retired `clerk_id` column + `uq_users_clerk_id` index were dropped by migration 078.
 - The `users_auth_lookup` RLS policy (migration 033) matches **both** `email = app.auth_email` **and** `mobile = app.auth_mobile` for the unauthenticated login lookups (defense-in-depth parity). `platform.users` stays ENABLE-not-FORCE (auth trust boundary, migration 013).
 - **Pre-session writes go through SECURITY DEFINER functions (migration 088).** `platform.fn_create_user`, `fn_stamp_email_verified`, `fn_stamp_mobile_verified` and `fn_link_google_sub` (owned by `neondb_owner`, execute granted to `aarvethu_app`) are the only path for the unauthenticated registration/auto-provision insert and the pre-session verification/link updates. The runtime role (`aarvethu_app`, non-owner) has no guest `INSERT`/`UPDATE` policy, so a direct write would be denied (42501) or silently affect 0 rows; 088 also re-asserts `NO FORCE` on the table. The auth trust boundary remains the identity service.
 
 **Sample rows (6):**
 
 | # | id | email | role | name | mobile | student_id | college_id | suspended |
 |---|---|---|---|---|---|---|---|---|
 | 1 | `a1b2…` | student@demo.aarvethu.com | student | Aditi Sharma | 9876543210 | ARV-STU-A1B2C3D4 | — | false |
 | 2 | `ffff…` | guide@aarvethu.com | guide | Arun Kumar | — | — | — | false |
 | 3 | `c3d4…` | admin@demo.college.com | college | Priya Menon | — | — | *(Meridian UUID)* | false |
 | 4 | `e5f6…` | support@aarvethu.com | support | Support Team | — | — | — | false |
 | 5 | `g7h8…` | admin@aarvethu.com | support | AARVETHU Admin | — | — | — | false |
 | 6 | `i9j0…` | superadmin@aarvethu.com | admin | AARVETHU Super Admin | — | — | — | false |
 
 > These rows are seeded demo identities. `password` is `Demo@123`/`Admin@123`/`SuperAdmin@123` in the demo; stored as `password_hash` in production.
 
 ---
 
 ### 4.2 `platform.sessions`
 
 **Purpose:** Tracks active user sessions for JWT refresh-token rotation and revocation. Enables HTTP long-polling to check session validity without WebSocket state.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `user_id` | UUID | NO | | **FK** → `platform.users(id)` ON DELETE CASCADE | | |
 | 3 | `token_hash` | TEXT | NO | | | **UQ** | SHA-256 of the session/refresh token |
 | 4 | `ip_address` | INET | YES | | | | Client IP at login |
 | 5 | `user_agent` | TEXT | YES | | | | Browser UA string |
 | 6 | `expires_at` | TIMESTAMPTZ | NO | | | | Token expiry |
 | 7 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 8 | `revoked_at` | TIMESTAMPTZ | YES | | | | Set when logged out or rotated |
 
 **Constraints:**
 - `ck_sessions_expiry`: `expires_at > created_at`
 
 **Sample rows (5):**
 
 | # | user_id | token_hash | ip_address | expires_at | revoked_at |
 |---|---|---|---|---|---|
 | 1 | *(student UUID)* | sha256:abc123… | 192.168.1.10 | 2026-09-25 12:00:00+00 | NULL |
 | 2 | *(student UUID)* | sha256:def456… | 192.168.1.10 | 2026-08-26 12:00:00+00 | 2026-08-25 10:30:00+00 |
 | 3 | *(college UUID)* | sha256:ghi789… | 10.0.0.5 | 2026-09-25 14:00:00+00 | NULL |
 | 4 | *(support UUID)* | sha256:jkl012… | 172.16.0.3 | 2026-09-25 09:00:00+00 | NULL |
 | 5 | *(admin UUID)* | sha256:mno345… | 172.16.0.1 | 2026-09-25 18:00:00+00 | NULL |
 
 > Rows 1–5 are illustrative — the demo stores a single session object in localStorage; production tracks per-session rows for revocation.
 
 ---
 
 ## 5. Schema: `catalog`
 
 ### 5.1 `catalog.colleges`
 
**Purpose:** The richest entity. Core college directory record with location, contact, partner status, and computed score. Extension tables (5.2–5.10) hold the nested sub-objects. JSONB columns hold boolean flag groups that are display-only and don't need individual querying.

#### 5.1a Support-provisioned college accounts (live-schema verified 2026-09-22)

`POST /api/admin/colleges` creates the draft college and representative through
the existing `platform.fn_create_college(...)` SECURITY DEFINER function, then
creates the linked `platform.users` row (`role='college'`, non-null
`college_id`) in the same transaction. The official institutional email is the
login identity; common free-mail domains are rejected. A cryptographically
random 14-character password is returned once and only its argon2id hash is
stored. Password reset follows the same one-time plaintext rule.

Delete is soft: `deleted_at` is set on both the college and linked user, retaining
applications, reviews, timelines, and the append-only audit trail. Provision,
reset, and delete are audited without credentials. The read-only
`server/cmd/dbfetch` utility confirmed the live columns, user constraints, and
RLS policies: admin/support retain `FOR ALL` profile access while
`catalog.college_bank_details.bank_admin_only` remains admin-only.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `name` | TEXT | NO | | | | Full institution name |
 | 3 | `short_name` | TEXT | YES | | | | Abbreviation (MIT-C, GCE Salem) |
 | 4 | `college_code` | TEXT | NO | | | **UQ** `uk_colleges_code` | `ARV-CLG-XXXXXXXX`, generated |
 | 5 | `institution_type` | TEXT | NO | | | | From `INSTITUTION_TYPES` (25 types) |
 | 6 | `ownership` | `ownership_type` | NO | | | | Government/Private/Deemed/etc. |
 | 7 | `state` | TEXT | NO | | | | Indian state/UT |
 | 8 | `city` | TEXT | NO | | | | |
 | 9 | `district` | TEXT | YES | | | | |
 | 10 | `locality` | TEXT | YES | | | | |
 | 11 | `pin` | TEXT | YES | | | **CK** `ck_colleges_pin` `~ '^\d{6}$'` | 6-digit PIN code |
 | 12 | `address` | TEXT | YES | | | | Full street address |
 | 13 | `website` | TEXT | YES | | | | |
 | 14 | `official_email` | TEXT | YES | | | | |
 | 15 | `official_phone` | TEXT | YES | | | | |
 | 16 | `alt_phone` | TEXT | YES | | | | |
 | 17 | `established_year` | SMALLINT | YES | | | **CK** `ck_colleges_year` `BETWEEN 1800 AND 2026` | |
 | 18 | `partner_status` | `college_status` | NO | `'draft'` | | | See §7.2 status flow |
 | 19 | `rating` | NUMERIC(2,1) | NO | `0` | | **CK** `ck_colleges_rating` `BETWEEN 0 AND 5` | Average rating |
 | 20 | `reviews_count` | INT | NO | `0` | | **CK** `>= 0` | |
 | 21 | `score` | SMALLINT | NO | `0` | | **CK** `BETWEEN 0 AND 100` | ARV Performance Score (§8.1) |
 | 22 | `sponsored` | BOOLEAN | NO | `false` | | | Disclosure flag — labeled and ranked first as a paid placement; never affects the AARVETHU Score |
 | 23 | `startup_flags` | JSONB | NO | `'{}'::jsonb` | | | `{incubation,lab,eCell,mentorship,funding,hackathons,programs,collaboration}` booleans + `available` enum |
 | 24 | `career_flags` | JSONB | NO | `'{}'::jsonb` | | | `{counselling,higherStudies,examSupport,internshipAssistance,industryProjects,alumniNetwork}` booleans |
 | 25 | `industry_flags` | JSONB | NO | `'{}'::jsonb` | | | `{partnerships,corporateVisits,guestLectures,projects,internshipTieups,mous,recruiterNetwork}` booleans |
 | 26 | `panorama_scenes` | TEXT[] | YES | | | | 360° tour scene names, nullable |
 | 27 | `scholarships` | TEXT | YES | | | | Free-text scholarship description |
 | 28 | `min_tuition` | NUMERIC(12,2) | YES | | | **IDX** | Materialized `MIN(course_fees.tuition)` across active courses — maintained by trigger on `course_fees` INSERT/UPDATE/DELETE. Powers the `maxFee` search filter without an aggregation join. NULL if no courses. |
 | 29 | `correction_note` | TEXT | YES | | | | Admin's correction request text shown to college (`c.correctionNote`, ref line 1471) |
 | 30 | `description` | TEXT | YES | | | **CK** `char_length(description) <= 500` | About your institution (profile tab, migration 031) |
 | 31 | `students_count` | INT | YES | | | **CK** `>= 0` | Self-reported student count, profile Quick-info tile (migration 031) |
 | 32 | `linkedin_url` | TEXT | YES | | | **CK** empty or `~* '^https?://'` | Social link (migration 031) |
 | 33 | `twitter_url` | TEXT | YES | | | **CK** empty or `~* '^https?://'` | Social link (migration 031) |
 | 34 | `instagram_url` | TEXT | YES | | | **CK** empty or `~* '^https?://'` | Social link (migration 031) |
 | 35 | `youtube_url` | TEXT | YES | | | **CK** empty or `~* '^https?://'` | Social link (migration 031) |
 | 36 | `facebook_url` | TEXT | YES | | | **CK** empty or `~* '^https?://'` | Social link (migration 031) |
 | 37 | `image_url` | TEXT | YES | | | | R2 object key of the uploaded building photo — empty = upload empty state (migration 032). `tagline` was removed in 032 (hero no longer shows a quote). |
 | 38 | `logo_url` | TEXT | YES | | | | R2 object key of the college logo (migration 038); API reads are presigned. |
 | 39 | `suspend_reason` | TEXT | YES | | | | Reason recorded on college suspension (`c.suspendReason`, ref line 1428) |
 | 40 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 41 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 42 | `deleted_at` | TIMESTAMPTZ | YES | | | | Soft delete |
 | 43 | `completion_percent` | SMALLINT | NO | `0` | | **CK** `BETWEEN 0 AND 100` | Stored profile completion (migration 063), maintained by triggers from `catalog.fn_profile_completion` — the single number behind the % bar, the score's completeness component and the 100% public visibility gate. Partial index `idx_colleges_completion` on `(completion_percent) WHERE partner_status='verified' AND deleted_at IS NULL`. |
 
 **Sample rows (5):**
 
 | # | name | short_name | college_code | type | ownership | state | city | status | rating | score | sponsored |
 |---|---|---|---|---|---|---|---|---|---|---|---|
 | 1 | Meridian Institute of Technology | MIT-C | ARV-CLG-00000001 | Engineering College | Private | Tamil Nadu | Coimbatore | verified | 4.3 | 84 | true |
 | 2 | Government College of Engineering | GCE Salem | ARV-CLG-00000002 | Engineering College | Government | Tamil Nadu | Salem | verified | 4.6 | 91 | false |
 | 3 | Sundaram Arts & Science College | SASC | ARV-CLG-00000003 | Arts & Science College | Private | Tamil Nadu | Madurai | verified | 4.0 | 76 | false |
 | 4 | Coastal University of Sciences | CUS | ARV-CLG-00000004 | University | Private | Andhra Pradesh | Visakhapatnam | verified | 4.1 | 79 | false |
 | 5 | New Horizon College of Arts | NHCA | ARV-CLG-00000005 | Design College | Private | Karnataka | Bengaluru | submitted | 0.0 | 0 | false |
 
 > Rows 1–5 from `seed()` lines 142–247. JSONB columns omitted from this view for brevity — see column spec above.
 
 ---

### 3.1a `catalog.college_photos` (migration 038)

Ordered public-profile gallery media. `object_key` stores an R2 key, never a
public URL; services return a one-hour presigned `url`. The `(college_id,
position, created_at)` index supports deterministic gallery reads. RLS permits
verified-college public reads, ownership-scoped college writes, and
admin/support management.

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | UUID | NO | `gen_random_uuid()` | Primary key |
| `college_id` | UUID | NO | | FK → `catalog.colleges(id)` ON DELETE CASCADE |
| `object_key` | TEXT | NO | | `colleges/<college_id>/gallery/<timestamp>-<n>.<ext>` |
| `position` | INTEGER | NO | `0` | Non-negative display order |
| `created_at` | TIMESTAMPTZ | NO | `now()` | Stable ordering fallback |

Canonical `seo_slug` values are also regenerated by migration 038 as name-only
slugs. Duplicate names receive deterministic `-2`, `-3`, … suffixes; full UUID
lookups remain supported, while pre-038 UUID-suffixed slugs are not aliases.

---
 
 ### 5.2 `catalog.college_legal`
 
 **Purpose:** Legal & recognition accreditations (AISHE, UGC, AICTE, NAAC, NBA, NIRF). Queried by admin for verification and by students for trust indicators.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 with college |
 | 2 | `aishe` | TEXT | YES | | | | AISHE code |
 | 3 | `ugc` | TEXT | YES | | | | UGC status |
 | 4 | `aicte` | TEXT | YES | | | | AICTE status |
 | 5 | `naac` | TEXT | YES | | | | NAAC grade |
 | 6 | `nba` | TEXT | YES | | | | NBA accreditation |
 | 7 | `nirf` | TEXT | YES | | | | NIRF ranking band |
 | 8 | `affiliation_number` | TEXT | YES | | | | |
 | 9 | `validity` | TEXT | YES | | | | Accreditation validity year |
 | 10 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | aishe | ugc | naac | nirf | affiliation_number | validity |
 |---|---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | C-41562 | Recognized | A+ | Band 151-200 | AN-11234 | 2027 |
 | 2 | *(GCE Salem)* | C-19004 | Recognized | A | Band 101-150 | AN-04521 | 2028 |
 | 3 | *(SASC)* | | Recognized | B++ | | | |
 | 4 | *(CUS)* | | Recognized | A | | | |
 | 5 | *(NHCA)* | | Pending | | | | |
 
 > From `seed()` `legal` objects (lines 146, 173, 198, 216, 235).
 
 ---
 
 ### 5.3 `catalog.college_representative`
 
 **Purpose:** Official point-of-contact for the college. Displayed on profile; used in communications.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `name` | TEXT | YES | | | | |
 | 3 | `designation` | TEXT | YES | | | | |
 | 4 | `email` | TEXT | YES | | | | |
 | 5 | `mobile` | TEXT | YES | | | | |
 | 6 | `department` | TEXT | YES | | | | |
 | 7 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | name | designation | email | mobile | department |
 |---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | Dr. R. Kumaran | Dean of Admissions | admissions@meridianit.demo | 9840011223 | Admissions Office |
 | 2 | *(GCE Salem)* | Dr. S. Meenakshi | Principal | principal@gcesalem.demo | 9865512340 | Administration |
 | 3 | *(SASC)* | | | | | |
 | 4 | *(CUS)* | | | | | |
 | 5 | *(NHCA)* | Arjun Rao | Founder | arjun@newhorizonarts.demo | 9900011122 | Founder's Office |
 
 > From `seed()` `representative` objects.
 
 ---
 
 ### 5.4 `catalog.college_bank_details`
 
 **Purpose:** Confidential bank account details. **RLS: only `admin` role can read.** Never exposed to students or colleges. Trust rule §12.6.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `account_name` | TEXT | YES | | | | |
 | 3 | `account_number` | TEXT | YES | | | | Encrypted at rest |
 | 4 | `ifsc` | TEXT | YES | | | | |
 | 5 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | account_name | account_number | ifsc |
 |---|---|---|---|---|
 | 1 | *(Meridian)* | Meridian Institute of Technology Trust | 04561234567890 | HDFC0000456 |
 | 2 | *(GCE Salem)* | | | |
 | 3 | *(SASC)* | | | |
 | 4 | *(CUS)* | | | |
 | 5 | *(NHCA)* | | | |
 
 > From `seed()` `bankDetails` objects. Only Meridian has data; others are empty strings in demo.
 
 **Encryption specification (account_number):**
 - **Mechanism:** Application-level encryption in the Go service layer using AES-256-GCM. The `catalog` service encrypts the plaintext account number before INSERT and decrypts after SELECT. The DB column stores the base64-encoded ciphertext.
 - **Key management:** The encryption key is loaded from the `BANK_ENCRYPTION_KEY` environment variable (32-byte key, base64-encoded). Never hardcoded, never logged, never sent to the client. Key rotation is handled by re-encrypting all rows with the new key (offline migration script).
 - **Why not pgcrypto column encryption:** `pgp_sym_encrypt`/`pgp_sym_decrypt` would require the key in the SQL query, exposing it in query logs and `pg_stat_statements`. Application-level encryption keeps the key in Go memory only.
 - **What is encrypted:** Only `account_number`. `account_name` and `ifsc` are not sensitive enough to warrant encryption (IFSC is public bank-branch identifier; account_name is the college's legal name already visible on the profile).
 
 ---
 
 ### 5.5 `catalog.college_infra`
 
 **Purpose:** Infrastructure amenities. 11 boolean flags + numeric counts. Used in completion check §8.2.5 and profile display.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `campus_area` | TEXT | YES | | | | e.g. "42 acres" |
 | 3 | `buildings` | SMALLINT | YES | | | | |
 | 4 | `classrooms` | SMALLINT | YES | | | | |
 | 5 | `labs` | SMALLINT | YES | | | | |
 | 6 | `library` | BOOLEAN | NO | `false` | | | |
 | 7 | `hostel_boys` | BOOLEAN | NO | `false` | | | |
 | 8 | `hostel_girls` | BOOLEAN | NO | `false` | | | |
 | 9 | `cafeteria` | BOOLEAN | NO | `false` | | | |
 | 10 | `sports` | BOOLEAN | NO | `false` | | | |
 | 11 | `gym` | BOOLEAN | NO | `false` | | | |
 | 12 | `auditorium` | BOOLEAN | NO | `false` | | | |
 | 13 | `medical` | BOOLEAN | NO | `false` | | | |
 | 14 | `transport` | BOOLEAN | NO | `false` | | | |
 | 15 | `wifi` | BOOLEAN | NO | `false` | | | |
 | 16 | `accessibility` | BOOLEAN | NO | `false` | | | |
 | 17 | `parking` | BOOLEAN | NO | `false` | | | |
 | 18 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | campus_area | buildings | classrooms | labs | library | hostel_boys | hostel_girls | wifi | gym |
 |---|---|---|---|---|---|---|---|---|---|
 | 1 | 42 acres | 8 | 120 | 35 | true | true | true | true | true |
 | 2 | 65 acres | 12 | 160 | 48 | true | true | true | true | false |
 | 3 | | NULL | NULL | NULL | true | false | false | true | false |
 | 4 | | NULL | NULL | NULL | true | true | true | true | false |
 | 5 | 3 acres | 1 | 12 | 2 | true | false | false | true | false |
 
 > From `seed()` `infra` objects (lines 149, 176, 201, 219, 238).
 
 ---
 
### 5.5a `catalog.course_definitions` (migration 086, user-directed 2026-10-16)

**Purpose:** The platform-owned course vocabulary. A college does not type a course — it *picks* a definition, and the displayed name, duration and search level are derived from that row. This is the single source every course surface reads: the college console's two selects, the public profile, the apply wizard, the student preference cascade, the search filters and the consultant specialty matcher.

It exists because the previous free-text identity (`name` / `degree` / `department`) had **three copies of the same regex** classifying it into ug/pg/diploma/phd (the `?courseLevel=` filter, the sidebar facet counts, and 063's public aggregates). One typo — `"btech "`, `"B.Tech"` — made the filter disagree with its own count badge. Storing `level` here deletes all three copies.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `degree` | TEXT | NO | | | **CK** `length(btrim(·)) BETWEEN 1 AND 40` | Controlled, e.g. "B.Tech" |
| 3 | `branch` | TEXT | NO | | | **CK** `BETWEEN 1 AND 80` | Subject, e.g. "Computer Science" |
| 4 | `shortform` | TEXT | NO | | | **CK** `~ '^[A-Z0-9&.+-]{1,12}$'` | Displayed inline, e.g. "CSE" |
| 5 | `level` | TEXT | NO | | | **CK** `IN ('ug','pg','diploma','phd')` | What the search filter and counts read |
| 6 | `duration` | TEXT | NO | `'3 years'` | | **CK** `BETWEEN 1 AND 40` | |
| 7 | `active` | BOOLEAN | NO | `true` | | | Retired = hidden from pickers, offerings kept |
| 8 | `sort_order` | INT | NO | `0` | | **IDX** | Picker order |
| 9 | `created_at` / `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Constraints:**
- `uk_course_definitions_triple` UNIQUE (`degree`, `branch`, `shortform`)
- `uk_course_definitions_shortform` UNIQUE (`degree`, `shortform`) — a shortform is unique **within a degree**: "B.Tech CSE" and "BCA CSE" are both correct, and every consumer scopes by degree.
- `idx_course_definitions_degree`, `idx_course_definitions_level`, `idx_course_definitions_active`

**RLS:** `ENABLE` + `FORCE`. `course_definitions_read` FOR SELECT USING (true) — the college picker and the public taxonomy endpoint both read it; `course_definitions_admin` FOR ALL gated on `app.current_user_role = 'admin'`. Written only by the Super-Admin Course Catalog console.

**Why TEXT+CHECK for `level` and not an enum:** an enum label cannot be used until a *later* transaction commits (the trap 081/083 document), and `level` is read as a plain string by the filter and the facets function. The CHECK is the outer wall; Go validates first so the admin gets a friendly 4xx.

**Seeded (086 §3):** 66 definitions across 27 degrees — the Indian starter set (B.Tech/B.E./M.Tech, B.Sc/M.Sc, B.Com/M.Com/BBA/MBA, BA/MA, LLB/BA LLB/LLM, MBBS/MD/MS/BDS/MDS/BAMS/BHMS/BPT, B.Pharm/Pharm.D, Diploma/ITI, Ph.D). This is **data, not policy**: the console adds/renames/deactivates/reorders at any time with no migration, and nothing hardcodes these strings.

---

### 5.6 `catalog.courses`

**Purpose:** Courses offered by a college. 1:N per college. Contains seat info, admission window, and links to fees (1:1).

**Strict identity (migration 086):** a course row is `(course_definition_id)` plus the operational facts the college genuinely owns. `name` / `degree` / `duration` are **derived mirrors** written from the definition, and `department` / `specialization` are **deprecated** free text. This is what makes "colleges invent courses" impossible at the storage layer rather than merely rejected by the API.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `college_id` | UUID | NO | | **FK** → `catalog.colleges(id)` ON DELETE CASCADE | **IDX** | |
| 3 | `course_code` | TEXT | NO | | | | Internal row key `c1`, `CRS-XXXXXXXX`. **NOT** the shortform |
| 3b | `course_definition_id` | UUID | **NO** *(087)* | | **FK** → `catalog.course_definitions(id)` ON DELETE RESTRICT | **IDX** | The identity. Nullable only between 086 and 087 |
| 4 | `name` | TEXT | NO | | | *DEPRECATED* | Derived mirror `degree \|\| ' ' \|\| shortform` |
| 5 | `degree` | TEXT | NO | | | *DEPRECATED* | Derived mirror of `course_definitions.degree` |
| 6 | `department` | TEXT | YES | | | *DEPRECATED* | Superseded by `course_definitions.branch` |
| 7 | `specialization` | TEXT | YES | | | *DEPRECATED* | Always `''` in practice |
| 8 | `duration` | TEXT | NO | | | *DEPRECATED* | Derived mirror |
| 9 | `study_mode` | TEXT | NO | | | | "Full-time" etc. |
| 10 | `eligibility` | TEXT | YES | | | | **Operational** — the college owns this |
| 11 | `exam` | TEXT | YES | | | | **Operational** — entrance exam |
| 12 | `admission_route` | TEXT | YES | | | | **Operational** |
| 13 | `seats_total` | INT | NO | | | **CK** `>= 0` | **Operational** |
| 14 | `seats_remaining` | INT | NO | | | **CK** `>= 0` | Decremented on admission fee payment |
| 15 | `seat_status` | `seat_status` | NO | `'information_only'` | | | Trust rule §12.2 — never unlabeled |
| 16 | `admission_open` | BOOLEAN | NO | `false` | | | |
| 17–19 | `app_start` / `app_deadline` / `course_start` | DATE | YES | | | | |
| 20 | `archived` | BOOLEAN | NO | `false` | | | Soft-archive (activeCourses filter) |
| 21–22 | `created_at` / `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Constraints:**
- `ck_courses_seats`: `seats_remaining <= seats_total`
- The FK is **ON DELETE RESTRICT**: deleting a definition a college still offers must fail loudly (the console maps 23503 → 409 "deactivate it instead") rather than orphan the offering.

**Two-step cutover (deliberate):**
- **086** adds the column, backfills (exact match → mint from the row's own text for anything unmatched), seeds the taxonomy, rewrites `fn_public_search_facets`, and rewrites the derived mirrors. Old code ignores the new column, so it is safe to deploy ahead of the client.
- **087** (a separate, later release, once no browser runs a pre-cutover bundle) sets `course_definition_id NOT NULL`. It **does not drop** the deprecated columns — they still back 063's public aggregates, and dropping them mid-deploy would recreate the exact breakage the split avoids. A third migration drops them once a grep proves no reader references them.

**Sample rows (from `seed.sql`, identity resolved by the same `INSERT … SELECT` the server uses):**

| # | college_id | code | degree | shortform | level | name (derived) | seats_total | seats_remaining |
|---|---|---|---|---|---|---|---|---|
| 1 | *(Meridian)* | c1 | B.Tech | CSE | ug | B.Tech CSE | 120 | 18 |
| 2 | *(Meridian)* | c2 | B.Tech | ECE | ug | B.Tech ECE | 60 | 9 |
| 3 | *(GCE Salem)* | c3 | B.Tech | CSE | ug | B.Tech CSE | 180 | 32 |
| 4 | *(SASC)* | c4 | B.Com | BCOM | ug | B.Com BCOM | 80 | 80 |
| 5 | *(NHCA)* | c6 | BA | JRN | ug | BA JRN | 40 | 40 |

> `seed.sql` seeds only the four definitions the demo catalogue uses; the full starter set lives in 086 §3. Redundant-looking names ("B.Com BCOM") are the honest result of deriving `degree + shortform` — a Super Admin can shorten `BCOM` in the console, and the derived name follows on every offering.
 
 ---
 
 ### 5.7 `catalog.course_fees`
 
 **Purpose:** Fee structure per course. 1:1 with `catalog.courses`. All monetary fields in INR.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `course_id` | UUID | NO | | **PK**, **FK** → `catalog.courses(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `tuition` | NUMERIC(12,2) | NO | `0` | | | |
 | 3 | `admission` | NUMERIC(12,2) | NO | `0` | | | Admission fee component |
 | 4 | `exam` | NUMERIC(12,2) | NO | `0` | | | |
 | 5 | `hostel` | NUMERIC(12,2) | NO | `0` | | | |
 | 6 | `mess` | NUMERIC(12,2) | NO | `0` | | | |
 | 7 | `other` | NUMERIC(12,2) | NO | `0` | | | |
 | 8 | `total` | NUMERIC(12,2) | NO | `0` | | | Sum of above |
 | 9 | `installments` | TEXT | YES | | | | e.g. "2 per year" |
 | 10 | `refund_policy` | TEXT | YES | | | | |
 | 11 | `scholarship` | TEXT | YES | | | | |
 | 12 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | course_id | tuition | admission | exam | hostel | mess | total | installments |
 |---|---|---|---|---|---|---|---|---|
 | 1 | *(c1 Meridian CSE)* | 140000 | 15000 | 1500 | 60000 | 36000 | 257500 | 2 per year |
 | 2 | *(c2 Meridian ECE)* | 120000 | 15000 | 1500 | 60000 | 36000 | 232500 | 2 per year |
 | 3 | *(c3 GCE CSE)* | 42000 | 5000 | 1000 | 22000 | 28000 | 100000 | Annual |
 | 4 | *(c4 SASC B.Com)* | 65000 | 0 | 0 | 0 | 0 | 65000 | |
 | 5 | *(c6 NHCA BA)* | 55000 | 5000 | 0 | 0 | 0 | 60000 | |
 
 > From `seed()` `fees` objects. `c5` (CUS ECE) omitted for 5-row brevity.
 
 ---
 
 ### 5.8 `catalog.college_admission`
 
 **Purpose:** College-level admission process details. 1:1 with college. Nullable (SASC has minimal data).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `eligibility` | TEXT | YES | | | | |
 | 3 | `entrance_exam` | TEXT | YES | | | | |
 | 4 | `merit_criteria` | TEXT | YES | | | | |
 | 5 | `cutoff` | TEXT | YES | | | | |
 | 6 | `counselling` | TEXT | YES | | | | |
 | 7 | `required_documents` | TEXT | YES | | | | |
 | 8 | `application_fee` | NUMERIC(10,2) | YES | | | **CK** `ck_college_admission_application_fee` `NULL OR BETWEEN 0 AND 750` | College's own application fee; the platform adds a flat ₹250 on top |
 | 9 | `selection_process` | TEXT | YES | | | | |
 | 10 | `interview` | TEXT | YES | | | | |
 | 11 | `deadline` | DATE | YES | | | | |
 | 12 | `refund_cancellation` | TEXT | YES | | | | |
 | 13 | `admission_cancellation_days` | SMALLINT | YES | | | **CK** `BETWEEN 0 AND 365` | Cancellation window for admission fee refunds |
 | 14 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 15 | `admission_fee` | NUMERIC(12,2) | YES | | | **CK** `NULL OR BETWEEN 0 AND 10000` | Display-only profile fee (062). The student admission payment stays `round(tuition × 0.1)` — this column never drives a charge |
 
 **Sample rows (5):**
 
 | # | college_id | entrance_exam | application_fee | deadline | admission_cancellation_days |
 |---|---|---|---|---|---|
 | 1 | *(Meridian)* | JEE Main | 750 | 2026-08-30 | 7 |
 | 2 | *(GCE Salem)* | TNEA | 500 | 2026-08-15 | 14 |
 | 3 | *(SASC)* | None | 300 | | |
 | 4 | *(CUS)* | EAMCET | 600 | | |
 | 5 | *(NHCA)* | None | 0 | | |
 
 > From `seed()` `admission` objects. `admission_cancellation_days` is the critical field for SLA §8.3.
 
 ---
 
 ### 5.9 `catalog.college_placement`
 
 **Purpose:** Placement statistics and training programs. 1:1 with college. Nullable entirely (SASC has empty placement).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `percentage` | NUMERIC(5,2) | YES | | | **CK** `BETWEEN 0 AND 100` | |
 | 3 | `avg_package` | NUMERIC(12,2) | YES | | | | |
 | 4 | `median_package` | NUMERIC(12,2) | YES | | | | |
 | 5 | `highest_package` | NUMERIC(12,2) | YES | | | | |
 | 6 | `lowest_package` | NUMERIC(12,2) | YES | | | | |
 | 7 | `students_placed` | INT | YES | | | | |
 | 8 | `recruiters` | TEXT[] | NO | `'{}'` | | | Array of recruiter names |
 | 9 | `year` | TEXT | YES | | | | e.g. "2025-26" |
 | 10 | `training_mock_interviews` | BOOLEAN | NO | `false` | | | |
 | 11 | `training_resume_support` | BOOLEAN | NO | `false` | | | |
 | 12 | `training_aptitude` | BOOLEAN | NO | `false` | | | |
 | 13 | `training_soft_skills` | BOOLEAN | NO | `false` | | | |
 | 14 | `training_industry_interaction` | BOOLEAN | NO | `false` | | | |
 | 15 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | percentage | avg_package | highest_package | students_placed | recruiters | year |
 |---|---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | 85.00 | 620000 | 2400000 | 96 | {TCS, Infosys, Wipro, Zoho} | 2025-26 |
 | 2 | *(GCE Salem)* | 81.00 | 480000 | 1800000 | 210 | {TCS, HCL, Ashok Leyland, L&T} | 2025-26 |
 | 3 | *(SASC)* | NULL | NULL | NULL | NULL | {} | |
 | 4 | *(CUS)* | 74.00 | 410000 | 1200000 | NULL | {Tech Mahindra, Genpact} | 2025-26 |
 | 5 | *(NHCA)* | NULL | NULL | NULL | NULL | {} | |
 
 > From `seed()` `placement` objects. Row 1 (Meridian) values are reconstructed from profile display; seed placement object for Meridian was truncated in the read.
 
 ---
 
 ### 5.10 `catalog.college_hostel`
 
 **Purpose:** Hostel details. 1:1 with college, **nullable** (SASC and NHCA have `hostel: null`).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `boys_available` | BOOLEAN | NO | `false` | | | |
 | 3 | `boys_capacity` | INT | YES | | | | |
 | 4 | `boys_room_types` | TEXT[] | NO | `'{}'` | | | e.g. {Double, Triple} |
 | 5 | `girls_available` | BOOLEAN | NO | `false` | | | |
 | 6 | `girls_capacity` | INT | YES | | | | |
 | 7 | `girls_room_types` | TEXT[] | NO | `'{}'` | | | |
 | 8 | `fee` | NUMERIC(12,2) | YES | | | | |
 | 9 | `deposit` | NUMERIC(12,2) | YES | | | | |
 | 10 | `mess_fee` | NUMERIC(12,2) | YES | | | | |
 | 11 | `electricity` | TEXT | YES | | | | |
 | 12 | `laundry` | BOOLEAN | NO | `false` | | | |
 | 13 | `amenities` | TEXT[] | NO | `'{}'` | | | |
 | 14 | `visitor_rules` | TEXT | YES | | | | |
 | 15 | `curfew` | TEXT | YES | | | | |
 | 16 | `distance_from_academic` | TEXT | YES | | | | |
 | 17 | `last_updated` | DATE | YES | | | | |
 | 18 | `verification_status` | TEXT | YES | | | | "Recently Updated", "College Provided" |
 | 19 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | boys_avail | boys_cap | girls_avail | girls_cap | fee | mess_fee | curfew | verification_status |
 |---|---|---|---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | true | 600 | true | 400 | 60000 | 36000 | 10:00 PM | Recently Updated |
 | 2 | *(GCE Salem)* | true | 800 | true | 500 | 22000 | 28000 | 9:30 PM | College Provided |
 | 3 | *(SASC)* | — | — | — | — | — | — | — | *(no row — nullable)* |
 | 4 | *(CUS)* | true | 300 | true | 200 | 50000 | 30000 | | College Provided |
 | 5 | *(NHCA)* | — | — | — | — | — | — | — | *(no row — nullable)* |
 
 > From `seed()` `hostel` objects. SASC and NHCA have `hostel: null` → no row inserted.
 
 ---
 
 ### 5.11 `catalog.college_food`
 
 **Purpose:** Food/mess details and weekly menu. 1:1 with college for the options + metadata; 1:N via `college_food_menu` for the day×meal grid. **Nullable** (SASC, CUS, NHCA have `food: null`).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `college_id` | UUID | NO | | **PK**, **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `options` | TEXT[] | NO | `'{}'` | | | {Vegetarian, Non-Vegetarian, Egg} |
 | 3 | `last_updated` | DATE | YES | | | | |
 | 4 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | options | last_updated |
 |---|---|---|---|
 | 1 | *(Meridian)* | {Vegetarian, Non-Vegetarian, Egg} | 2026-07-01 |
 | 2 | *(GCE Salem)* | {Vegetarian, Non-Vegetarian} | 2026-06-20 |
 | 3 | *(SASC)* | — | — *(no row)* |
 | 4 | *(CUS)* | — | — *(no row)* |
 | 5 | *(NHCA)* | — | — *(no row)* |
 
 ---
 
 ### 5.12 `catalog.college_food_menu`
 
 **Purpose:** Weekly mess menu. 7 rows per college (Mon–Sun), 4 meal columns. Linked to `college_food` via `college_id`.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `college_id` | UUID | NO | | **FK** → `catalog.colleges(id)` ON DELETE CASCADE, **IDX** | | |
 | 3 | `day` | TEXT | NO | | | **CK** `IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')` | |
 | 4 | `breakfast` | TEXT | YES | | | | |
 | 5 | `lunch` | TEXT | YES | | | | |
 | 6 | `snacks` | TEXT | YES | | | | |
 | 7 | `dinner` | TEXT | YES | | | | |
 
 **Constraints:**
 - `uk_food_menu_college_day`: `UNIQUE(college_id, day)`
 
 **Sample rows (5):**
 
 | # | college_id | day | breakfast | lunch | snacks | dinner |
 |---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | Monday | Idli, Sambar, Chutney | Rice, Sambar, Poriyal, Curd | Tea, Bonda | Chapati, Kurma, Rice |
 | 2 | *(Meridian)* | Wednesday | Pongal, Chutney | Rice, Rasam, Poriyal, Papad | Coffee, Vada | Fried Rice, Gobi Manchurian |
 | 3 | *(GCE Salem)* | Tuesday | Dosa, Chutney | Rice, Sambar, Kootu, Curd | Tea | Chapati, Dal, Rice |
 | 4 | *(Meridian)* | Thursday | | | | *(blank — not in seed)* |
 | 5 | *(Meridian)* | Friday | | | | *(blank — not in seed)* |
 
 > From `seed()` `food.menu` objects. Meridian has Monday + Wednesday; GCE Salem has Tuesday. Other days are `blankFood()` (empty strings) in the demo.
 
 ---
 
 ### 5.13 `catalog.reviews`
 
 **Purpose:** Student reviews of colleges. 1:N per college. Status-moderated by admin/support. College can reply. Eligibility: student must have an application to the college.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `college_id` | UUID | NO | | **FK** → `catalog.colleges(id)` ON DELETE CASCADE, **IDX** | | |
 | 3 | `student_email` | CITEXT | NO | | **FK** → `platform.users(email)`, **IDX** | | Author |
 | 4 | `rating_academics` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 5 | `rating_faculty` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 6 | `rating_infrastructure` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 7 | `rating_hostel` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 8 | `rating_food` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 9 | `rating_placement` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 10 | `rating_campus_life` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 11 | `rating_value` | SMALLINT | NO | | | **CK** `BETWEEN 1 AND 5` | |
 | 12 | `text` | TEXT | YES | | | | Review body |
 | 13 | `status` | `review_status` | NO | `'hidden'` | | | `approved` / `hidden` / `reported` |
 | 14 | `college_response` | TEXT | YES | | | | College's reply |
 | 15 | `date` | DATE | NO | `CURRENT_DATE` | | | |
 | 16 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | college_id | student_email | acad | fac | infra | hostel | food | place | campus | value | status | date |
 |---|---|---|---|---|---|---|---|---|---|---|---|---|
 | 1 | *(Meridian)* | student@demo… | 4 | 4 | 5 | 4 | 3 | 4 | 5 | 4 | approved | 2026-06-10 |
 | 2 | *(GCE Salem)* | *(anonymous)* | 5 | 5 | 4 | 3 | 3 | 4 | 4 | 5 | approved | 2026-05-22 |
 | 3 | *(Meridian)* | student@demo… | 5 | 4 | 4 | 5 | 4 | 5 | 4 | 4 | hidden | 2026-07-01 |
 | 4 | *(CUS)* | student@demo… | 3 | 3 | 4 | NULL | NULL | 3 | 4 | 3 | reported | 2026-07-15 |
 | 5 | *(GCE Salem)* | *(new student)* | 4 | 5 | 5 | 4 | 4 | 5 | 5 | 4 | hidden | 2026-07-20 |
 
 > Rows 1–2 from `seed()` `reviews` arrays (lines 164–165, 189–190). Rows 3–5 illustrative to show all statuses. `student_email` for row 2 is empty string in seed (`""`) — maps to anonymous/verified-pending.
 
 ---
 
 ## 6. Schema: `student`
 
 ### 6.1 `student.student_profiles`
 
 **Purpose:** Student profile container. 1:1 with `platform.users` (where `role = 'student'`). Holds the personal/academic/preferences sub-objects in extension tables and saved/compare lists.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK**, **FK** → `platform.users(id)` ON DELETE CASCADE | | 1:1 with user |
 | 2 | `profile_completion_pct` | SMALLINT | NO | `0` | | **CK** `BETWEEN 0 AND 100` | `round(done/5 * 100)` across 5 checks (§3.2) |
 | 3 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 4 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | user_id | profile_completion_pct |
 |---|---|---|
 | 1 | *(Aditi Sharma)* | 60 |
 | 2 | *(new student 2)* | 20 |
 | 3 | *(new student 3)* | 100 |
 | 4 | *(new student 4)* | 40 |
 | 5 | *(new student 5)* | 80 |
 
 > Row 1 from `seed()` `studentProfiles` (lines 133–139). Completion 60% because personal.dob and academic.tenth/twelfth are empty strings (3/5 done: personal.address, personal.state, preferences.course). Rows 2–5 illustrative.
 
 ---
 
 ### 6.2 `student.student_personal`
 
 **Purpose:** Personal details sub-object. 1:1 with `student_profiles`.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK**, **FK** → `student.student_profiles(user_id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `dob` | DATE | YES | | | | Date of birth |
 | 3 | `gender` | TEXT | YES | | | | |
 | 4 | `address` | TEXT | YES | | | | |
 | 5 | `state` | TEXT | YES | | | | |
 | 6 | `district` | TEXT | YES | | | | Cascades from state (SearchSelect) |
 | 7 | `city` | TEXT | YES | | | | |
 | 8 | `pin` | TEXT | YES | | | **CK** `~ '^\d{6}$'` | |
 | 9 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | user_id | dob | gender | state | district | city | pin |
 |---|---|---|---|---|---|---|---|
 | 1 | *(Aditi)* | | | Tamil Nadu | | Coimbatore | |
 | 2 | *(student 2)* | 2005-03-15 | Female | Karnataka | Bengaluru Urban | Bengaluru | 560001 |
 | 3 | *(student 3)* | 2004-08-20 | Male | Kerala | Ernakulam | Kochi | 682001 |
 | 4 | *(student 4)* | 2005-11-05 | Female | Tamil Nadu | Chennai | Chennai | 600001 |
 | 5 | *(student 5)* | 2004-06-10 | Male | Andhra Pradesh | Visakhapatnam | Visakhapatnam | 530001 |
 
 > Row 1 from `seed()` `personal` (line 136). Rows 2–5 illustrative.
 
 ---
 
 ### 6.3 `student.student_academic`
 
 **Purpose:** Academic record sub-object. 1:1 with `student_profiles`.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK**, **FK** → `student.student_profiles(user_id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `tenth_pct` | NUMERIC(5,2) | YES | | | **CK** `BETWEEN 0 AND 100` | |
 | 3 | `tenth_year` | SMALLINT | YES | | | | |
 | 4 | `twelfth_pct` | NUMERIC(5,2) | YES | | | **CK** `BETWEEN 0 AND 100` | |
 | 5 | `twelfth_year` | SMALLINT | YES | | | | |
 | 6 | `diploma` | TEXT | YES | | | | |
 | 7 | `degree` | TEXT | YES | | | | |
 | 8 | `entrance_exam` | TEXT | YES | | | | |
 | 9 | `marks` | TEXT | YES | | | | |
 | 10 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | user_id | tenth_pct | tenth_year | twelfth_pct | twelfth_year | entrance_exam | marks |
 |---|---|---|---|---|---|---|---|
 | 1 | *(Aditi)* | NULL | NULL | NULL | NULL | | |
 | 2 | *(student 2)* | 92.50 | 2021 | 88.00 | 2023 | JEE Main | 95.4 percentile |
 | 3 | *(student 3)* | 85.00 | 2020 | 82.00 | 2022 | KEAM | 320 |
 | 4 | *(student 4)* | 78.00 | 2021 | 75.00 | 2023 | TNEA | 178 cutoff |
 | 5 | *(student 5)* | 90.00 | 2020 | 88.50 | 2022 | EAMCET | 4500 rank |
 
 > Row 1 from `seed()` `academic` (line 137) — all empty strings map to NULL. Rows 2–5 illustrative.
 
 ---
 
 ### 6.4 `student.student_preferences`
 
 **Purpose:** College/course preferences sub-object. 1:1 with `student_profiles`.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK**, **FK** → `student.student_profiles(user_id)` ON DELETE CASCADE | | 1:1 |
 | 2 | `preferred_college_id` | UUID | YES | | **FK** → `catalog.colleges(id)` | | |
 | 3 | `course` | TEXT | YES | | | | |
 | 4 | `stream` | TEXT | YES | | | | |
 | 5 | `degree` | TEXT | YES | | | | |
 | 6 | `interest_course` | TEXT | YES | | | | |
 | 7 | `preferred_states` | TEXT[] | NO | `'{}'` | | | |
 | 8 | `preferred_cities` | TEXT[] | NO | `'{}'` | | | |
 | 9 | `budget` | TEXT | YES | | | | Free text |
 | 10 | `hostel` | TEXT | YES | | | | |
 | 11 | `placement` | TEXT | YES | | | | |
 | 12 | `study_mode` | TEXT | YES | `'Full-time'` | | | |
 | 13 | `career_interests` | TEXT | YES | | | | |
 | 14 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Sample rows (5):**
 
 | # | user_id | course | stream | degree | study_mode | preferred_states |
 |---|---|---|---|---|---|---|
 | 1 | *(Aditi)* | B.Tech CSE | Engineering & Technology | BTech | Full-time | {} |
 | 2 | *(student 2)* | B.Tech ECE | Engineering & Technology | BTech | Full-time | {Karnataka} |
 | 3 | *(student 3)* | B.Com | Commerce & Management | BCom | Full-time | {Kerala} |
 | 4 | *(student 4)* | B.Tech CSE | Engineering & Technology | BTech | Full-time | {Tamil Nadu} |
 | 5 | *(student 5)* | BA Journalism | Humanities & Arts | BA | Full-time | {Andhra Pradesh} |
 
 > Row 1 from `seed()` `preferences` (line 138). Rows 2–5 illustrative.
 
 ---
 
 ### 6.5 `student.saved_colleges`
 
 **Purpose:** Student's saved/bookmarked colleges. N:M junction.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK** (composite), **FK** → `platform.users(id)` ON DELETE CASCADE | | |
 | 2 | `college_id` | UUID | NO | | **PK** (composite), **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | |
 | 3 | `saved_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Constraints:**
 - `pk_saved_colleges`: `PRIMARY KEY(user_id, college_id)`
 
 **Sample rows (5):**
 
 | # | user_id | college_id | saved_at |
 |---|---|---|---|
 | 1 | *(Aditi)* | *(Meridian)* | 2026-07-05 10:00:00+00 |
 | 2 | *(Aditi)* | *(GCE Salem)* | 2026-07-06 14:30:00+00 |
 | 3 | *(student 2)* | *(CUS)* | 2026-07-10 09:15:00+00 |
 | 4 | *(student 3)* | *(Meridian)* | 2026-07-12 16:45:00+00 |
 | 5 | *(student 4)* | *(GCE Salem)* | 2026-07-15 11:20:00+00 |
 
 > Row 1–2: Aditi's `savedColleges: []` in seed is empty — these are illustrative. Rows 3–5 illustrative.
 
 ---
 
 ### 6.6 `student.compare_list`
 
 **Purpose:** Student's compare list. N:M junction, **max 5 colleges** (enforced at application layer; DB constraint optional via trigger).
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `user_id` | UUID | NO | | **PK** (composite), **FK** → `platform.users(id)` ON DELETE CASCADE | | |
 | 2 | `college_id` | UUID | NO | | **PK** (composite), **FK** → `catalog.colleges(id)` ON DELETE CASCADE | | |
 | 3 | `position` | SMALLINT | NO | | | | Sort order (0–4) |
 
 **Constraints:**
 - `pk_compare_list`: `PRIMARY KEY(user_id, college_id)`
 - Trigger `tr_compare_max5`: `BEFORE INSERT` — reject if count >= 5 for the user
 
 **Sample rows (5):**
 
 | # | user_id | college_id | position |
 |---|---|---|---|
 | 1 | *(Aditi)* | *(Meridian)* | 0 |
 | 2 | *(Aditi)* | *(GCE Salem)* | 1 |
 | 3 | *(Aditi)* | *(CUS)* | 2 |
 | 4 | *(student 2)* | *(Meridian)* | 0 |
 | 5 | *(student 2)* | *(GCE Salem)* | 1 |
 
 > Aditi's `compareList: []` in seed is empty — illustrative rows.
 
 ---
 
 ## 7. Schema: `admissions`
 
 ### 7.1 `admissions.applications`
 
 **Purpose:** The central admissions entity. One per student-college-course combination. Status machine §7.1 drives the lifecycle.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `app_number` | TEXT | NO | | | **UQ** `uk_apps_number` | `ARV-APP-XXXXXXXX` |
 | 3 | `student_id` | UUID | NO | | **FK** → `platform.users(id)`, **IDX** | | Student who owns this application (canonical FK — see note below) |
 | 4 | `student_email` | CITEXT | NO | | | **IDX** | Denormalized display field (copied from `platform.users.email` at submit for fast rendering; not a FK) |
 | 5 | `college_id` | UUID | NO | | **FK** → `catalog.colleges(id)`, **IDX** | | |
 | 6 | `course_id` | UUID | NO | | **FK** → `catalog.courses(id)` | | |
 | 7 | `status` | `application_status` | NO | `'submitted'` | | **IDX** | See §7.1 status flow |
 | 8 | `admission_number` | TEXT | YES | | | **UQ** | `ARV-ADM-XXXXXXXX`, set on confirmation |
 | 9 | `offer_accepted_at` | TIMESTAMPTZ | YES | | | | When student accepted the offer |
 | 10 | `offer_accepted_by` | CITEXT | YES | | | | Email of acceptor |
 | 11 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
 | 12 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |
 
 **Constraints:**
 - `uk_apps_student_college_course`: `UNIQUE(student_id, college_id, course_id)` — prevents duplicate active applications
 
 **Sample rows (5):**
 
 | # | app_number | student_id | student_email | college_id | course_id | status | admission_number |
 |---|---|---|---|---|---|---|---|
 | 1 | ARV-APP-00000001 | *(student UUID)* | student@demo… | *(GCE Salem)* | *(c3 CSE)* | offer | NULL |
 | 2 | ARV-APP-00000002 | *(student UUID)* | student@demo… | *(Meridian)* | *(c1 CSE)* | under_review | NULL |
 | 3 | ARV-APP-00000003 | *(student2 UUID)* | student2@demo… | *(Meridian)* | *(c2 ECE)* | submitted | NULL |
 | 4 | ARV-APP-00000004 | *(student3 UUID)* | student3@demo… | *(CUS)* | *(c5 ECE)* | confirmed | ARV-ADM-X3Y4Z5W6 |
 | 5 | ARV-APP-00000005 | *(student4 UUID)* | student4@demo… | *(GCE Salem)* | *(c3 CSE)* | withdrawn | NULL |
 
 > Rows 1–2 from `seed()` applications (lines 250–266). Rows 3–5 illustrative, showing different statuses.
 >
 > **FK strategy — UUID `student_id` (canonical) + CITEXT `student_email` (denormalized display):**
 > The canonical foreign key is `student_id UUID → platform.users(id)` — a 128-bit integer comparison, immune to email changes, and the join key for all queries. `student_email` is a denormalized column copied at submit time for fast rendering (the applications list and cards show the student's email without a JOIN). It is **not** a foreign key — if the user's email changes, `student_email` is updated by the service layer (not via CASCADE). This applies to all admissions, engagement, and reviews tables that previously used `student_email` as a FK. See §11 (RLS policies) which use `current_setting('app.current_user_email')` for convenience but could equally use `current_setting('app.current_user_id')`.
 
 ---
 
 ### 7.2 `admissions.application_timeline`
 
 **Purpose:** Append-only audit of application status changes. 1:N per application. Each college/student transition appends a row.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `application_id` | UUID | NO | | **FK** → `admissions.applications(id)` ON DELETE CASCADE, **IDX** | | |
 | 3 | `status` | `application_status` | NO | | | | The status transitioned TO |
 | 4 | `note` | TEXT | YES | | | | Human-readable note |
 | 5 | `actor_email` | CITEXT | YES | | | | Who made the change |
 | 6 | `actor_role` | `user_role` | YES | | | | Role of the actor |
 | 7 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | Replaces `date` field |
 
 **Constraints:**
 - `ck_timeline_no_update`: Trigger `BEFORE UPDATE` → RAISE EXCEPTION (append-only)
 
 **Sample rows (5):**
 
 | # | application_id | status | note | actor_email | actor_role | created_at |
 |---|---|---|---|---|---|---|
 | 1 | *(app1)* | submitted | Application submitted | student@demo… | student | 2026-07-01 |
 | 2 | *(app1)* | under_review | Under admissions review | admin@demo.college.com | college | 2026-07-03 |
 | 3 | *(app1)* | under_review | Document verification stage retired — application returned to review | system@migrate | admin | migration |
 | 4 | *(app1)* | shortlisted | Shortlisted for CSE | admin@demo.college.com | college | 2026-07-10 |
 | 5 | *(app1)* | offer | Offer issued — awaiting admission fee | admin@demo.college.com | college | 2026-07-15 |
 
 > Rows 1–5 from `seed()` app1 `timeline` array (lines 253–258).
 
 ---
 
 ### 7.4 `admissions.payments`
 
 **Purpose:** Payment records. 1:N per application (application_fee + admission_fee). Demo uses sandbox; production uses a payment gateway.
 
 | # | Column | Type | Null | Default | Key | Constraints | Description |
 |---|---|---|---|---|---|---|---|
 | 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
 | 2 | `application_id` | UUID | NO | | **FK** → `admissions.applications(id)` ON DELETE CASCADE, **IDX** | | |
 | 3 | `type` | `payment_type` | NO | | | | `application_fee` / `admission_fee` |
 | 4 | `amount` | NUMERIC(12,2) | NO | | | **CK** `> 0` | |
 | 5 | `method` | `payment_method` | NO | | | | UPI / Card / NetBanking |
 | 6 | `status` | `payment_status` | NO | `'pending'` | | | |
 | 7 | `txn_id` | TEXT | NO | | | **UQ** | `TXN-DEMO-NNNNNN` or gateway txn ref |
 | 8 | `consent_terms_version` | TEXT | YES | | | | Terms version at payment time (admission fee) |

---

### 8.1 `system.important_dates` (student dashboard panel, migration 029)

**Purpose:** Admin-curated platform reference calendar for the student dashboard
"Important Dates" panel (doc §6.1e). Sits in the `system` schema beside
`terms_documents` / `reference_states` — read-only for every caller.

**RLS:** `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` (migration 013
pattern). Single policy `dates_public` = `FOR SELECT USING (true)` — public
read. There is **no** INSERT/UPDATE/DELETE policy, so only the superuser
maintenance connection (seed / admin tooling) can write, matching how other
reference data is managed.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `title` | TEXT | NO | | | | e.g. "JEE Main 2026 — Application Process" |
| 3 | `category` | TEXT | YES | | | | `exam` / `counselling` / `deadline` / `result` |
| 4 | `due_date` | DATE | NO | | **IDX** | | Real calendar date |
| 5 | `link` | TEXT | YES | | | | Optional official URL |
| 6 | `sort_order` | INT | NO | `0` | | | Ordering tiebreak |
| 7 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
| 8 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Index:** `idx_important_dates_due (due_date ASC, sort_order ASC)` — the
dashboard orders by due_date then sort_order, `LIMIT 8`.

---

### 8.2 `system.landing_partners` (landing rails, migration 049)

**Purpose:** Landing-page partner tiles for the two home-page rails
("Aarvethu's Learning Partners" / "Aarvethu's Career Partners", §6.1y). DB-backed
platform marketing content managed by the Super Admin console
(`/admin/dashboard?tab=partners`) — superseding the previously hardcoded
`LEARNING_PARTNERS`/`CAREER_PARTNERS` arrays in `client/web/src/app/page.tsx`.

**RLS:** `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`. Two policies:
`partners_public_read` = `FOR SELECT USING (true)` (public marketing data) and
`partners_admin` = `FOR ALL USING/WITH CHECK (current_setting('app.current_user_role', true) = 'admin')`.
The 7 founding rows are seeded inside the migration using the 038
`NO FORCE`→`INSERT`→`FORCE` precedent (Neon owners have no `BYPASSRLS`).

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `kind` | TEXT | NO | | **IDX** | **CK** `IN ('learning','career')` | Which rail the tile belongs to |
| 3 | `title` | TEXT | NO | | | **CK** `char_length BETWEEN 1 AND 120` | Alt text / admin label — never rendered as a caption |
| 4 | `website_url` | TEXT | NO | | | **CK** `~* '^https?://'` | External link opened in a new tab |
| 5 | `object_key` | TEXT | YES | | | | Uploaded R2 logo key `partners/<kind>/<id>/<ts>.webp`; NULL → static fallback |
| 6 | `image_path` | TEXT | YES | | | | Static public fallback (seeded `/images/founding-*.webp`) |
| 7 | `width` | INTEGER | YES | | | **CK** `IS NULL OR >= 640` | Real logo width parsed from the WEBP header at upload |
| 8 | `height` | INTEGER | YES | | | **CK** `IS NULL OR >= 400` | Real logo height parsed from the WEBP header at upload |
| 9 | `position` | INTEGER | NO | `0` | **IDX** | **CK** `>= 0` | Ordering within a rail |
| 10 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |
| 11 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Index:** `idx_landing_partners_kind_position (kind, position, created_at)` —
the public read orders by kind then position then created_at.

**Upload rules (server-enforced):** WEBP only (extension + `image/webp`
content-type must agree), ≤ 5 MB, real dimensions ≥ 640×400 (the DB CHECK outer
wall: `width >= 640`, `height >= 400`) and a 1.50–1.85 aspect-ratio band (16:10
→ 16:9). The pure-stdlib parser (`server/internal/domain/partners/webp.go`)
supports VP8 / VP8L / VP8X headers.

**Website URL rules (server-enforced, `normalizeWebsiteURL`):** trimmed, and
`https://` is prepended when no http(s) scheme is present (`example.com` →
`https://example.com`). A non-http(s) `://` scheme (`ftp://`, `ws://`, …) is
rejected rather than rewritten, as are a missing host and a whitespace host. The
Super-Admin form mirrors this client-side (`client/web/src/lib/website-url.ts`)
so the Save button is gated before any round-trip; the server stays
authoritative (trust rule §3.4).

---

### 8.3 `system.landing_assets` (landing hero image, migration 072)

**Purpose:** the public home-page hero background (§6.1b). One slot per landing
asset; only `'hero'` exists today. DB-backed platform marketing content managed
by the Super Admin console (`/admin/dashboard?tab=partners`), superseding the
hardcoded `/images/hero-campus.webp` fallback.

**RLS:** `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`. Two policies:
`landing_assets_public_read` = `FOR SELECT USING (true)` (public marketing data)
and `landing_assets_admin` = `FOR ALL USING/WITH CHECK
(current_setting('app.current_user_role', true) = 'admin')`. There is **no seed
row** (the client owns the static fallback), so the migration needs no
`NO FORCE`→`INSERT`→`FORCE` window and `cmd/migrate/rls_unforce.go` is unchanged.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `slot` | TEXT | NO | | **PK** | **CK** `IN ('hero')` | Asset slot; only the hero exists today |
| 2 | `object_key` | TEXT | YES | | | | Uploaded R2 key `landing/hero/<ts>.webp`; NULL → client static fallback |
| 3 | `width` | INTEGER | YES | | | | Real width parsed from the WEBP header at upload (informational; no gate) |
| 4 | `height` | INTEGER | YES | | | | Real height parsed from the WEBP header at upload (informational; no gate) |
| 5 | `updated_by` | TEXT | YES | | | | Admin email of the last writer |
| 6 | `updated_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Upload rules (server-enforced):** WEBP only (extension + `image/webp`
content-type must agree), ≤ 10 MB (`MaxHeroImageSize`). Deliberately **no**
minimum/maximum dimension or aspect check — portrait 9:16 is valid and the
public hero cover-crops any ratio. The same pure-stdlib parser supplies the
metadata width/height.

---

## 13. Consultant CRM schema (`crm`, migrations 041–073)

The Student Guide platform is isolated in `crm`. `guide_profiles` holds consultant
metadata (no longer a public directory). User-keyed `wallets` plus append-only
`wallet_txns` implement integer AARVETHU Credits for students and guides; both
roles receive a one-time 500-credit `signup_bonus` (`fn_grant_signup_credits`,
also fired by a `guide_profiles` insert trigger for consultants). `credit_holds`
records one `held|captured|refunded` guidance escrow per request. Its `guide_id`
is NULL while the request is unacquired: the request debits the student, and on
acquisition the hold is assigned to the acquiring consultant. Cancellation
refunds the student; completion credits the consultant with `guidance_payout`.

Guidance is a lead marketplace. `guidance_requests` is guide-agnostic
(`guide_id` NULL until acquired; lifecycle `requested → acquired → completed`,
plus `cancelled`). Submitting a request creates an open `leads` row with
`source='guidance_request'` and `guidance_request_id`, priced at a flat 100 and
broadcast to every consultant. `crm.fn_acquire_lead` atomically debits 100 guide
credits, records `lead_acquisitions`, assigns the request
(`guide_id`, `status='acquired'`), and creates the `crm_students` enrollment.
The first acquisition of the student's phone costs another 100 credits inside
`crm.fn_guide_reveal_contact` (idempotent via append-only `contact_unlocks`,
`kind='call'`; `kind='share'` is free). Browsing leads keep their region/specialty
matching and 25/50 pricing; guidance leads bypass that filter. Unique indexes are
partial: browsing leads keep one-per-day on
`(student_id, college_id, source, announced_date) WHERE guidance_request_id IS NULL`,
and each guidance request gets exactly one lead.

**Anonymous landing capture (migration 073, user-directed 2026-10-04).**
`guidance_requests.student_id` is nullable: an "Ask a Guide" landing enquiry is a
real unbound request (`student_id IS NULL`, `fee_credits = 0`) carrying the
captured `student_mobile` (CK `^[6-9]\d{9}$`) and `claimed_at` (set when bound).
It is announced as an open lead with `source='landing_request'` (the `leads` and
`lead_events` source CHECKs were widened; their `student_id`/`college_id` are now
nullable too — the landing form has no college field). The 041
`UNIQUE NULLS NOT DISTINCT (student_id, guide_id, college_id)` is replaced by two
partial unique indexes: `idx_guidance_bound_unique (student_id, guide_id,
college_id) NULLS NOT DISTINCT WHERE student_id IS NOT NULL` (today's upsert
semantics, unchanged) and `idx_guidance_anonymous_unique (student_mobile,
college_id) NULLS NOT DISTINCT WHERE student_id IS NULL` (one live unbound
request per mobile+college; a duplicate submit is idempotent). A landing request
holds **no** escrow — see §13.1. Zero new RLS policies: `requests_guide_read`
already admits `guide_id IS NULL AND status='requested'` and `leads_guide_read`
already admits `status='open'`.

### 13.1 Landing marketplace functions (migration 073)

- `crm.fn_capture_landing_request(mobile, name, email, message, college_id,
  price)` → `(request_id, lead_id, created)`. SECURITY DEFINER (owner
  `neondb_owner`; the capture route is unauthenticated, the
  `platform.fn_create_student_profile` 019 pattern). Validates, dedupes on
  `idx_guidance_anonymous_unique` (returns `created=false` + the existing row), and
  inserts the unbound request + an open lead (`source='landing_request'`,
  `price_credits = 100`) + a `lead_events` row. No `credit_holds` row is written.
- `crm.fn_claim_landing_requests(user, mobile)` → bound count. SECURITY DEFINER.
  Binds every unbound request for that mobile (`student_id` set, `claimed_at`
  stamped), backfills `crm.leads.student_id`, and creates the `crm_students`
  enrolment if a consultant already acquired the request. Idempotent.
- `crm.fn_acquire_lead` now branches: an unbound lead records
  `lead_acquisitions` + assigns the request without a `crm_students` insert; a
  bound lead keeps the debit/assign/enroll + escrow-ownership path.
- `crm.fn_guide_reveal_contact` resolves the mobile via
  `COALESCE(platform.users.mobile, guidance_requests.student_mobile)`; pricing is
  the unchanged flat 100 credits.
- **No escrow for landing requests:** `fee_credits = 0`, so no `credit_holds`
  row exists. `CancelRequest`/`CompleteRequest` read `fee_credits` and skip
  `fn_refund_hold`/`fn_capture_hold` when it is 0 (a bound, paid request is
  unaffected). Acquisition and reveal still cost the standard 100 credits.

`guide_reviews` permits one 1–5 review per completed request and derives
`guide_profiles.rating_avg` / `rating_count`. Acquisition creates one
`crm_students` enrollment per guide/student. `crm_notes` and `crm_stage_log` are
append-only; the pipeline enum is `new → contacted → profile → forms → submitted →
payment_pending → locked → won`, with `lost` allowed by the service from active
stages. `crm_students.active_application_id` binds the enrollment to the real
admissions application. `access_grants` is the student's revocable consent switch.

All 14 tables use FORCE RLS. Guide policies resolve ownership from
`app.current_user_id`; student policies resolve `student_id`; admin has explicit
bypass policies. Full mobile contact is never selected by lead-list SQL:
`fn_guide_reveal_contact` verifies acquisition and appends an unlock audit row.
Profile, draft, and real application submission mutations use SECURITY DEFINER
functions which re-check active access inside the function.
`fn_payment_lock_application` checks the current student identity and paid
application id before advancing only the bound CRM enrollment, with a legacy
fallback for rows whose binding is NULL. Hold/refund/capture functions re-check
the acting student/guide and serialize each wallet row before moving credits.

(Output capped at 50 KB. Showing lines 1-969. Use offset=970 to continue.)

---

## 14. Sponsored college placement (`catalog`, migrations 056–057)

A college tops up AARVETHU Credits on the sponsor console
(`/college/dashboard?tab=sponsor`); while `catalog.colleges.sponsored = true` it
is a **labeled** paid placement that may appear first in Search and Recommended.
The first click by a student on a college each day is the billable/organic unit;
repeats are no-ops. At zero wallet balance the placement auto-pauses. Sponsorship
never affects the AARVETHU Score. See server-architecture §5.14.

### 14.1 `catalog.college_card_clicks` (append-only click ledger, migration 057)

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `college_id` | UUID | NO | | **FK** `catalog.colleges(id)` | | The listings' college |
| 3 | `student_id` | UUID | NO | | **FK** `platform.users(id)` | | Clicker (never exposed to the college) |
| 4 | `course_id` | UUID | YES | | **FK** `catalog.courses(id)` | | Optional course context |
| 5 | `source` | TEXT | NO | | | **CK** `IN ('college_card','profile_view','apply_start')` | Interaction that produced the click |
| 6 | `sponsored` | BOOLEAN | NO | `false` | | | Whether this click was billed |
| 7 | `credits_spent` | INT | NO | `0` | | **CK** `>= 0` | 1 when billed, 0 when organic |
| 8 | `click_date` | DATE | NO | `CURRENT_DATE` | **UQ** | | One unit per student/college/day |
| 9 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Unique:** `uk_college_card_click_day (college_id, student_id, click_date)` —
mirrors the `crm.leads` per-day dedupe so re-clicking cannot drain a budget.
**Indexes:** `(college_id, created_at DESC)`, `(college_id, sponsored, click_date)`.
**Append-only:** `fn_prevent_modify` triggers block UPDATE/DELETE.
**RLS (FORCE):** `clicks_college` = `FOR SELECT USING (college_id =
app.current_college_id)`; `clicks_admin` = `FOR ALL` for admin/support. There is
**no INSERT policy** — only the SECURITY DEFINER function below writes (055
owner pattern).

### 14.2 `catalog.fn_record_college_card_click(college, student, course, source)`

`SECURITY DEFINER` (owner `neondb_owner`, `GRANT EXECUTE` to `aarvethu_app`).
Guards the caller role (`student`/`admin`/`support`; a student must be the
clicker), resolves the price from `system.app_config.sponsor_config.click_price`
(default 1) and the college owner from `platform.users`, then:
- repeat click today → returns the first click's outcome;
- sponsored + balance ≥ price → debits 1 credit, writes a `sponsor_click`
  `crm.wallet_txns` row (`ref_type='college'`, `ref_id=college`) and a billed
  click row;
- sponsored + balance < price → sets `catalog.colleges.sponsored = false`
  (auto-pause) and records an organic click;
- not sponsored → records an organic click.
Returns `(sponsored, credits_spent, balance)`.

### 14.3 `crm_wallet_kind` additions (migration 056)

Enum values added: `sponsor_topup` (console top-up) and `sponsor_click`
(per-click billing debit). `system.app_config.sponsor_config` seeds
`{click_price: 1, min_topup: 50, max_topup: 10000, inr_per_credit: 1}` (059 adds
the invoice rate).

### 14.4 `catalog.college_invoices` (append-only, migration 059)

One invoice per AARVETHU Credits purchase, written **inside the same
transaction** as the `crm.wallets` top-up grant and 1:1 with its `txn_id`. The
invoice number `ARV-INV-YYYY-NNNNNN` is drawn from
`catalog.college_invoice_seq`; `inr_per_credit` is the
`system.app_config.sponsor_config.inr_per_credit` rate (default ₹1). The
internal mock gateway collects no money, so rows are `status='paid'`,
`gateway='internal_mock'`, `tax_amount=0` and are labelled as sandbox documents.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `id` | UUID | NO | `gen_random_uuid()` | **PK** | | |
| 2 | `invoice_number` | TEXT | NO | | **UQ** | | `ARV-INV-YYYY-NNNNNN` |
| 3 | `college_id` | UUID | NO | | **FK** `catalog.colleges(id)` | | Billed college |
| 4 | `credits` | INTEGER | NO | | | **CK** `> 0` | Credits purchased |
| 5 | `inr_per_credit` | NUMERIC(10,2) | NO | | | **CK** `>= 0` | Rate printed on the invoice |
| 6 | `subtotal` | NUMERIC(12,2) | NO | | | **CK** `>= 0` | `credits × rate` |
| 7 | `tax_amount` | NUMERIC(12,2) | NO | `0` | | **CK** `>= 0` | Always 0 (sandbox — no tax) |
| 8 | `total_amount` | NUMERIC(12,2) | NO | | | **CK** `>= 0` | `subtotal + tax` |
| 9 | `status` | TEXT | NO | `'paid'` | | **CK** `IN ('issued','paid','void')` | |
| 10 | `gateway` | TEXT | NO | `'internal_mock'` | | | |
| 11 | `txn_id` | TEXT | NO | | **UQ** | | 1:1 with the top-up txn |
| 12 | `created_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Append-only:** `fn_prevent_modify` triggers block UPDATE/DELETE.
**RLS (FORCE):** `invoices_college` (SELECT own), `invoices_college_insert`
(INSERT own — the top-up runs as the college user), `invoices_admin`
(admin/support ALL). The billing console reads these rows plus
`catalog.college_earnings`/`college_payouts`; see server-architecture §5.16.
The college ledger row links to its invoice via `crm.wallet_txns.ref_id`.

### 14.5 `catalog.college_growth_unlocks` (append-only, migration 061)

One row per growth tier a college has unlocked, written **only** by the
SECURITY DEFINER `catalog.fn_record_growth_unlock` (server-architecture §5.18).
`source='earned'` auto-completes when confirmed admissions reach the tier
threshold on a portal read; `source='paid'` records a mock-gateway skip. The
grant into `crm.wallets`/`crm.wallet_txns` (kind `growth_bonus`, migration 060)
is written in the same transaction. Growth tiers never affect the AARVETHU
Score.

| # | Column | Type | Null | Default | Key | Constraints | Description |
|---|---|---|---|---|---|---|---|
| 1 | `college_id` | UUID | NO | | **PK (1)** **FK** `catalog.colleges(id)` | | Unlocking college |
| 2 | `level` | INT | NO | | **PK (2)** | **CK** `> 0` | Tier level (1–4) |
| 3 | `source` | TEXT | NO | | | **CK** `IN ('earned','paid')` | How it was unlocked |
| 4 | `credits_granted` | INT | NO | `0` | | **CK** `>= 0` | One-time wallet grant |
| 5 | `txn_id` | TEXT | YES | | | | Mock gateway txn for a paid skip |
| 6 | `granted_at` | TIMESTAMPTZ | NO | `now()` | | | |

**Primary key:** `(college_id, level)` — the idempotency guard; a tier can never
pay out twice. **Append-only:** `fn_prevent_modify` triggers block UPDATE/DELETE.
**RLS (FORCE):** `growth_unlocks_college` (SELECT own),
`growth_unlocks_admin` (admin/support ALL); no INSERT policy — only the definer
function writes. Tier thresholds/credits/prices live in `system.growth_levels`
(migration 064; previously `system.app_config.growth_tiers`, now removed).

### 14.6 `crm_wallet_kind` additions (migration 060)

Enum value added: `growth_bonus` (growth-tier milestone credits granted to the
college's shared wallet).

### 15. Admin config definition tables (migration 064)

The Super-Admin-authored Growth engine and Profile Form Builder store their
definitions as rows (never code). All four tables are SELECT-open (the public
profile reads them) and admin-write-only; definitions are FORCEd RLS.

#### 15.1 `system.growth_levels` — 2–6 admissions-gated tiers

| Column | Type | Null | Default | Constraints | Description |
|---|---|---|---|---|---|
| `id` | UUID | NO | `gen_random_uuid()` | **PK** | |
| `level` | INT | NO | | **UQ**, **CK** `>= 1` | 1..N, contiguous |
| `key` | TEXT | NO | | **UQ** | Slug used for theming |
| `name` | TEXT | NO | | | Tier name |
| `min_threshold` | INT | NO | `0` | **CK** `>= 0` | Confirmed-admissions gate |
| `credits` | INT | NO | `0` | **CK** `>= 0` | One-time wallet grant |
| `price_inr` | INT | NO | `0` | **CK** `>= 0` | Paid-skip price |
| `benefits` | JSONB | NO | `'[]'` | **CK** `jsonb_typeof = 'array'` | Admin-authored benefit chips (≤8, ≤160 chars each); replaced `unlock_text` in migration `066`, which backfilled the old line then dropped the column |
| `active` | BOOLEAN | NO | `true` | | |
| `sort_order` | INT | NO | `0` | | |
| `created_at`/`updated_at` | TIMESTAMPTZ | NO | `now()` | | |

#### 15.2 `system.growth_metrics` — free-form metric rows

`key`/`label`/`hint`; `source_key` must exist in the code SourceRegistry
(`confirmed_admissions`, `total_leads`, `aarvethu_score`, `profile_completion`,
`admission_conversion`, `rating`, `reviews_count`, `courses_count`); `gate`
marks the admissions gate row; `unit` ∈ `count|percent|points|inr`; `out_of`
(NULL = unbounded); `bands` JSONB `[{level,min,label}]` (one per active level).

#### 15.3 `system.profile_sections` — profile cards

`key`, `title`, `subtitle`, `icon`, `kind` ∈ `fields|custom`, `completion_kind`
∈ `all_required|any_required|custom|none`, `include_in_completion`, `active`,
`sort_order`. Seeded with the 13 completion cards + bank + scholarships.

#### 15.4 `system.profile_fields` — every card field

`section_key` FK, `key`, `label`, `input_type` ∈ text/textarea/number/email/
url/tel/year/date/select/checkbox, `required` (save gate), `completion`
(completion score), `has_min`/`min_value`, `has_max`/`max_value`, `max_length`,
`placeholder`, `help_text`, `options` JSONB, `source` ∈ `column|custom`,
`source_table`/`source_column`, `active`, `sort_order`; **UQ**
`(section_key, key)`. Fee caps: `application_fee` max ≤ 750, `admission_fee`
max ≤ 10,000, fee mins ≥ 1. Admin-created fields (`source='custom'`) persist as
JSONB `custom_fields` on the owning section table — no runtime DDL.

`catalog.fn_profile_completion_row` (063, recreated in 064) is now
schema-driven: it loops `profile_sections` (in `include_in_completion`) and, for
`all_required`/`any_required`, evaluates the fields flagged `completion`;
`custom` sections keep a bespoke SQL check keyed by section key.

### system.incident_log (migration 068, 2026-09-30)

Mutable incident store — **not** `system.audit_log`. Partitioned
`RANGE (logged_at)` by month (13 pre-created partitions + `incident_log_default`),
`PRIMARY KEY (id, logged_at)`. Columns: `incident_code`, `correlation_id`,
`fingerprint`, `severity`/`source`/`status` enums, `service`, `environment`,
`release`, `http_method`/`http_path`/`http_status`/`duration_ms`, `user_id`,
`user_role`, `college_id`, `client_ip`, `user_agent`, `error_type`,
`error_message`, `stack_trace` (zstd when available), `context` JSONB,
`occurrence_count`, `last_seen_at`, `resolved_at`/`resolved_by`.

- **RLS:** ENABLE, deliberately **not FORCE** — the runtime app role is fully
  policy-bound (`incident_insert_all` inserts for the async writer,
  `incident_admin_read` for admin/support, `incident_admin_update` for admin),
  while the table owner (which the SECURITY DEFINER prune function runs as) can
  DELETE. This mirrors the `platform.users`/`sessions` exclusion in 013.
- **Functions:** `system.fn_prune_incidents(before, dry)` (DROP whole expired
  partitions, else DELETE) and `system.fn_split_incident_default()` (move
  DEFAULT-partition rows into their month partitions).
- **Indexes:** `(incident_code, logged_at)` unique, partial `(correlation_id)`,
  `(fingerprint, last_seen_at)`, partial `critical`, partial `unresolved`, BRIN
  on `logged_at`.
- **Retention:** archive to R2 at 30d, prune at 90d (see
  `docs/DEPLOYMENT.md` §8). See `docs/server-architecture.md` §5.19.


---

## 16. Admin-managed college categories (migration 074, 2026-10-10)

### 16.1 `system.college_categories` (Super-Admin taxonomy)

`id` UUID PK, `slug` TEXT (unique; `^[a-z0-9]+(-[a-z0-9]+)*$`), `name` TEXT
(2–60, case-insensitively unique), `icon` TEXT (allowlisted client key, default
`'university'`), `color` TEXT (`NULL` or `#RRGGBB`), `active` BOOL, `sort_order`
INT, timestamps. Seeded with the 26 legacy `INSTITUTION_TYPES` as slugs.

- **RLS:** SELECT `USING (true)` (definitions are public — the public profile and
  every picker read them); `FOR ALL` admin-only. FORCE enabled.

### 16.2 `catalog.college_category_links` (membership, ≥1 per college)

`PK (college_id, category_id)`; `category_id` FK `system.college_categories(id)
ON DELETE RESTRICT`; `college_id` FK `catalog.colleges(id) ON DELETE CASCADE`;
`is_primary` BOOL with a partial unique index `(college_id) WHERE is_primary`;
`created_at`. Index `(category_id, college_id)` for the category→college hot path.

- **RLS:** SELECT `USING (true)` (rows are bare UUIDs; reads join the
  verified+not-deleted colleges filter, so §12.2 stays in the JOIN); college-own and
  admin/support writes. FORCE enabled.
- **≥1 invariant:** `catalog.fn_guard_category_min_one` — a deferred constraint
  trigger (`AFTER INSERT OR DELETE`, `INITIALLY DEFERRED`) that raises `23514` when a
  still-existing college is left with zero links; exempt for a cascade-deleted college.

### 16.3 `catalog.colleges.institution_type` is now a derived mirror

`institution_type` is retained and written only as the **name of the college's
primary category** (`fn_create_college`, `ReplaceCollegeCategories`), the same
denormalization pattern as `min_tuition` (§12.4). The 063/064 completion gate,
`idx_colleges_search`, the config allowlist, `adapters.go` and the compare picker
consume it unchanged. Multi-label membership lives in `college_category_links`;
search by a secondary category uses `EXISTS` on that table.

### 16.4 Auth OTP, attempts & mobile verification (migration 075, user-directed 2026-10-11)

- **`platform.users`** gains `email_verified_at TIMESTAMPTZ` and
  `mobile_verified_at TIMESTAMPTZ` (both nullable; NULL = unverified).
- **`platform.email_otps`** — hashed, short-lived email codes: `id`, `email CITEXT`,
  `role`, `code_hash`, `expires_at`, `attempts`, `consumed_at`, `created_at`.
  Written/read only through SECURITY DEFINER functions (`fn_email_otp_store`,
  `fn_email_otp_consume`); the table itself is not directly writable by the app role.
  Migration 077 widens the `role` CHECK and both functions' guard to
  `('student','guide','college','admin','support')` for OTP-only staff login.
  **Read-path note (user-directed 2026-10-13):** the web OTP lifecycle now prefers
  a Valkey store (`lib/otp/valkey-store.ts`, `OTP_STORE_BACKEND=valkey` /
  `OTP_VALKEY_URL`) and reaches this table/functions only when the DB backend is
  selected (`OTP_STORE_BACKEND=db`, local dev / rollback). The table and functions
  are **retained unchanged** — migration `079_otp_valkey_cutover.sql` is an
  intentional no-op record and does not drop them (append-only rule §3.10).
- **`platform.login_attempts`** — deduplicated unregistered-login feed:
  `id`, `email CITEXT`, `attempted_role`, `attempt_count`, `first_seen_at`,
  `last_seen_at`, UNIQUE `(email, attempted_role)`. Populated silently via
  `fn_record_login_attempt` (college/guide only, best-effort).
- **`platform.fn_create_guide_profile(user_id, display_name)`** — SECURITY DEFINER
  stub insert into `crm.guide_profiles` for the public guide registration path
  (FORCE-RLS table, unauthenticated caller).
- **`crm.guide_profiles`** policy `guide_profiles_support` extends write to the
  support role (previously admin-only via `guide_profiles_admin`).

### 16.5 Staff email-OTP role widening (migration 077, user-directed 2026-10-12)

- **`platform.email_otps`** CHECK widened to
  `role IN ('student','guide','college','admin','support')` (constraint
  `email_otps_role_check`); `fn_email_otp_store` / `fn_email_otp_consume`
  re-created with the same guard and re-granted to `aarvethu_app`. This lets the
  isolated `/superadmin` | `/supportadmin` portals use the shared OTP store for
  admin/support with no new table.
- **`platform.users` staff rows** (`role IN ('admin','support')`) have
  `password_hash` set to the unusable `!` marker — the staff password route and
  reset branch are deleted, so OTP is the only staff credential. This creates no
  new schema object, so the migration is tracked in `db/data_repairs.go`
  (predicate: the `email_otps` CHECK admits `admin`).

### 16.6 Partner requests (inbound intake, migration 080, user-directed 2026-10-13)

- **`system.partner_requests`** — inbound interest from the public `/partner`
  hub: `id UUID PK`, `kind TEXT CHECK (kind IN ('guide','college','learning','career'))`,
  `name TEXT (1–120, trimmed)`, `email TEXT` (shape checked), `phone TEXT` (NULL
  or `^[6-9]\d{9}$`), `org TEXT` (≤160), `website TEXT` (≤300), `message TEXT`
  (≤1000), `status TEXT DEFAULT 'pending' CHECK (status IN
  ('pending','contacted','approved','rejected'))`, `created_at`, `updated_at`.
  Indexes on `(status, created_at DESC)` and `(kind, created_at DESC)`.
- **RLS.** ENABLE + FORCE, admin-only policy (`partner_requests_admin`); there is
  **no public policy**. The unauthenticated public route inserts through the
  SECURITY DEFINER **`system.fn_create_partner_request(kind, name, email, phone,
  org, website, message)`** (owned by `neondb_owner`, granted to `aarvethu_app`),
  which validates every field independently. This is inbound demand — distinct
  from the admin-managed landing rails `system.landing_partners` (§8.2).
- **Guard.** 080 routes through the owner pool (`needsSuperuser`); the relation
  and function are registered in `internal/platform/db/schema.go`.

### 16.7 External-admission workflow (migrations 128/129, decisions A-2, 2026-12-20)

- **`crm_wallet_kind`** (128) gains `admission_reserve`, `admission_capture`,
  `admission_release`.
- **`crm.guide_external_admissions`** (129) gains `idempotency_key TEXT NOT NULL
  DEFAULT ''`, `student_user_id UUID REFERENCES platform.users(id) ON DELETE SET
  NULL`, `credit_state TEXT NOT NULL DEFAULT 'none' CHECK (credit_state IN
  ('none','held','captured','released'))`, `credit_amount INTEGER NOT NULL
  DEFAULT 0`, `credit_reserved_at`, `credit_settled_at`; partial unique indexes
  `uq_guide_external_idempotency (guide_id, idempotency_key) WHERE
  idempotency_key <> ''` and `uq_guide_external_active (guide_id,
  student_mobile, lower(college_name), lower(course_label)) WHERE status IN
  ('pending','verified')`; index `idx_guide_external_student`. RLS policy
  `guide_external_student_read` (SELECT) lets a student read own rows with
  `status IN ('verified','rejected')`.
- **`crm.external_admission_reservations`** (129): `id`, `submission_id UNIQUE`
  FK (cascade delete), `guide_id`, `amount`, `state` (`held`/`captured`/
  `released`), `slices JSONB` (`{lot_id, amount, expires_at}`), `created_at`,
  `settled_at`. ENABLE + FORCE RLS; SELECT-only for `aarvethu_app` (all
  INSERT/UPDATE/DELETE via owner functions), policy `external_reservations_access`
  (guide own or admin/support).
- **`crm.external_admission_memberships`** (129): `id`, `submission_id UNIQUE`,
  `student_user_id`, `guide_id`, `status` (`active`), `activated_at`,
  `created_at`. ENABLE + FORCE RLS; SELECT-only for `aarvethu_app`; policy
  `external_memberships_access` (student own or guide own or admin/support).
- **Functions** (129, SECURITY DEFINER owner `neondb_owner`, EXECUTE granted to
  `aarvethu_app`): `crm.fn_submit_external_admission(p_guide, p_student_mobile,
  p_college, p_course, p_evidence_url, p_idempotency_key) RETURNS UUID` — debit-
  on-reserve 500 purchased credits via FIFO lot slices and one
  `admission_reserve` ledger row; `crm.fn_review_external_admission(p_id,
  p_approve, p_reason, p_reviewer_email)` — lock, capture or release (restoring
  original lot slices), one membership row on approval. Trigger
  `crm.fn_guard_external_admission()` now requires
  `app.external_admission_fn = 'on'` for app-role writes.
- **Boot guard:** `internal/platform/db/schema_v4_external_admission.go`
  registers both tables, both functions, the three enum labels, the six columns
  and their migrations 128/129.
- **Pagination indexes (130):** `crm.idx_guide_ext_adm_guide_created`
  `(guide_id, created_at DESC, id DESC)`, `crm.idx_guide_ext_adm_status_created`
  `(status, created_at ASC, id ASC)`, `crm.idx_guide_ext_adm_student_created`
  `(student_user_id, created_at DESC, id DESC) WHERE student_user_id IS NOT NULL`
  — keyset pagination for the three external-admission list endpoints (P1-4).
- **CR-9 / CR-11 guards (131):** the `guide_id` FKs on
  `crm.guide_external_admissions`, `crm.external_admission_reservations` and
  `crm.external_admission_memberships` are `ON DELETE RESTRICT` (credit
  history is never cascade-deleted), and trigger
  `trg_block_suspended_guide_submission` (`crm.fn_block_suspended_guide_submission`,
  registered in the boot guard) refuses a new submission from a guide whose
  `crm.guide_profiles.verification_status = 'suspended'` with SQLSTATE `42501`
  (mapped to HTTP 403); pending claims stay reviewable.
