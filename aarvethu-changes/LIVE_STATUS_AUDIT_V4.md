# AARVETHU — LIVE STATUS AUDIT V4

**Audit date:** 2026-12-05 · **Baseline commit:** `9a2e152` (main) ·
**Target spec:** `aarvethu-changes/AARVETHU_Complete_User_Flow_Guide_v4.md`
(workflows V01–V39) + `aarvethu-changes/AARVETHU_Developer_Update_Checklist.pdf`
(§01–§16) · **Legacy baseline:** `AARVETHU_USER_FLOW_GUIDE.md` (V1.10).

`docs/v4-spec/` does not exist in this repository. Every reference below is to
the copies above, read in full. This audit is read-only against application
code; the only writes made alongside it are the governance update in
`AGENTS.md` and the remediation step recorded in §7.

Legend for the matrix:

- `[DONE]` — implemented end-to-end in DB + Go + UI.
- `[PARTIAL]` — some layers exist; the exact built and missing pieces are named.
- `[NOT STARTED]` — nothing beyond an interest form or a placeholder.

---

## 1. Executive Progress Summary

Effort-weighted estimate of the **V4 delta** (not of overall product maturity;
the V1.10 base is broadly complete):

| Surface | V4 delta done | Basis |
|---|---|---|
| Database / migrations | **55%** | 87 migrations; V4 money (094), seats, sponsorship, incidents, six legal docs exist; no listing type, guide KYC, offers, learning/career, school schema |
| Go backend engines | **50%** | admissions / credits / guide / catalog / billing / sponsor / growth work on V1.10 economics; V4 qualification, consent, 24h action queue, settlement engine partial |
| Next.js public + portals | **55%** | editorial public site, college console mature; guide onboarding, compliance centre, offers, learning/career, school portal missing |
| React Native student app | **15%** | auth, dashboard, search, details, compare, saved, profile, counselling, applications, chat; offers, vault, membership, certificates, learning, career missing |
| **Overall** | **≈45%** | effort-weighted |

Structural read: the platform is a strong V1.10 product with a V4 veneer on the
public site and college console. The net-new V4 partner ecosystems (learning,
career, school), the student post-admission lifecycle (offers, vault,
certificates, membership) and the guide verification loop are near greenfield.

---

## 2. Legacy V1.10 Removal Audit (Checklist §13)

State at audit time (before remediation step 1). Seven of the first eight were
documented in `AGENTS.md` as approved deviations; V4.0 now supersedes them.

| # | Legacy behaviour | Evidence (path:line) | State | V4 target |
|---|---|---|---|---|
| 1 | 500 student welcome credits | `server/internal/domain/identity/service.go:34` (`signupCreditGrant = 500`), grant at `:294`; `credits/model.go:7` | LIVE | students start at 0 |
| 2 | 100-credit guidance escrow | `server/migrations/041_crm_schema.sql:36,45`; `051_guidance_lead_marketplace.sql:158`; `073_landing_guidance_request.sql:111,250`; hold in `guide/service.go` `guidanceFeeCredits = 100` | LIVE | free guidance |
| 3 | 100-credit phone reveal | `server/internal/domain/guide/repository.go:190–196`, `contact_service.go:12`, route `handler.go:41`, charge inside `crm.fn_guide_reveal_contact` | LIVE | consent-governed, free |
| 4 | AARVETHU → guide commission payout | `server/internal/domain/guide/service.go:295–303` (`guidance_payout` capture) | LIVE | no guide commission |
| 5 | Mock payments | `server/internal/domain/admissions/payment_service.go:145–203` (`MOCK_TXN`, simulated failure) | LIVE | real gateway |
| 6 | Dev OTP `123456` | `server/internal/platform/config/config.go:38–47`, defaults `:327–328`; `identity/mobile_service.go:10,44` | LIVE in all envs | real OTP only |
| 7 | Partner-only listing | `server/migrations/005_catalog.sql:23` (`partner_status`), public RLS in `011_rls_policies.sql` | LIVE | both listing types public |
| 8 | 7-day audit purge | `server/migrations/071_audit_log_retention.sql:1,30,71`; scheduler `internal/platform/db/audit_retention.go` | LIVE | permanent for sensitive classes |
| 9 | Learning / career interest-only forms | `client/web/src/lib/partner-catalogue.ts`; no schema | LIVE | real onboarding + listing |
| 10 | Split CTA (`Apply Now` + `Get Free Guidance`) | no occurrence of either string in `client/web/src` or `client/mobile/src` | ABSENT | dual CTA |
| 11 | Information Listing type | no `listing_type` / `information_listing` in any migration or client file | ABSENT | dual listing |
| 12 | DigiLocker | removed under the 2026-09-15 deviation; `/api/digilocker/*` gone | ABSENT | restored per V4 §02/§03 |

Items 1–4 and 8 are remediated by step 1 (§7). Items 5, 6, 7, 9–12 remain open.

---

## 3. Checklist & Workflow Matrix

### 3.1 Checklist sections 01–16

| § | Section | Status | Built | Missing |
|---|---|---|---|---|
| 01 | Public website | `[PARTIAL]` | home, search with degree/branch facets (086), college profile, compare, cutoff predictor, `/guides`, partner + Founding 100+, six legal docs | learning/career directories, school page, dual-listing profile, 28-state verification UI, dual CTA |
| 02 | Student portal | `[PARTIAL]` | register/login (Google + email OTP), profile, saved, compare, applications, payment step, chat | passport/vault (shell only), offers accept/switch, certificate return, campus dashboard, membership, learning/career hub, DigiLocker upload |
| 03 | College partner | `[PARTIAL]` | registration + KYC-lite, profile with 1-save cards, courses, applications, billing, sponsorship, growth engine, reviews | compliance centre, fee management, consented leads, 24h action queue, waiting list, guide network, audience insights, refund centre, Excel reports, team roles |
| 04 | Guide | `[PARTIAL]` | email-verified registration, lead marketplace, wallet, dashboard, public profile | KYC + GPS + agreement, review branch, my colleges, offers, assist access, external reporting, referral, dedicated routing |
| 05 | Learning partner | `[NOT STARTED]` | interest form only (`partner-catalogue.ts`) | schema, onboarding, catalogue, console |
| 06 | Career partner | `[NOT STARTED]` | interest form only | schema, branding, opportunities, analytics |
| 07 | School portal | `[NOT STARTED]` | — | everything (V4 marks V24 provisional) |
| 08 | Lead engine | `[PARTIAL]` | `crm.leads`, acquisition, landing capture, 091/092/093 consent plumbing | qualification, consent proof artefact, tiered pricing 500/1000/1500/2000, 10/month cap |
| 09 | Offers | `[NOT STARTED]` | accept endpoint `admissions/handler.go:417` (metadata only) | offer entity, switch, close, waiting list |
| 10 | Admission lifecycle | `[PARTIAL]` | submitted → under_review → shortlisted/correction/rejected; SLA timers `status_service.go` | 24h action queue, document verification, admission letter |
| 11 | Money | `[PARTIAL]` | ₹15 platform fee, flat 60% refund, T+3/T+5 locks (094), billing ledger, invoices | real gateway, settlement engine, refund centre, credit-validity reversal |
| 12 | Legal docs | `[PARTIAL]` | six published documents + Site Pages console + versioning | V4 policies (certificate, DigiLocker, dedicated guide, credit validity, learning/career agreements); `fee_schedule` predates ₹15/60% |
| 13 | Legacy removal | `[PARTIAL]` | step 1 of 4 (this run) | mock money, dev OTP, partner-only listing, learning/career forms, DigiLocker restore, audit classification review |
| 14 | Mobile app | `[PARTIAL]` | Google login, dashboard, search, details, compare, saved, profile, counselling, applications, chat | offers, membership, learning, career, certificates, vault, DigiLocker, push |
| 15 | Content / legal | `[PARTIAL]` | six public documents | eight new agreements/policies |
| 16 | Open decisions | `BLOCKED` | — | 12 commercial items pending (see §6) |

### 3.2 Workflows V01–V39

`[DONE]`: **V01, V14, V25, V26, V31, V33, V34.**

`[PARTIAL]`:

| Workflow | Built | Missing |
|---|---|---|
| V02 Student profile & preferences | profile, saved, compare | preference capture for V4 matching |
| V03 Student vault / passport | `/passport` route shell | document entity, upload, DigiLocker issuer hook |
| V04 Discovery & decision | search, filters, profile | listing type, 10% approval path, 28-state verification |
| V05 Guidance request | free-form request (remediated to free) | qualification questions, consent proof |
| V08 Guide-assisted application | assisted apply exists | guide commission model (forbidden) / concession model absent |
| V09 Direct admission | direct apply + payment step | real gateway |
| V10 College action queue | SLA timers | 24h queue UI + escalation |
| V11 Guide external reporting | `~` manual entry | reporting workflow |
| V13 Payment | mock gateway | real gateway + settlement |
| V15 Credits | wallet + ledger tree | V4 partner tiers and validity |
| V16 Sponsorship | sponsor console, billing, auto-pause | campaign approval |
| V17 Membership | console shell | benefits, pricing, enrolment |
| V23 Admin verification | partner requests, college status | guide KYC, document verification |
| V27 Fees & seats | fee schedule, seat counts | offer issuance, waiting list |
| V28 Settlement dashboard | ledger + weekly payouts view | real money, refund centre |
| V35 Mobile shell | gateway transport exists | default `transport:"mock"` in `client/mobile/src/lib/config.ts` |
| V36 Offer acceptance | metadata endpoint | offer entity and lifecycle |
| V39 Analytics | college funnel (3 stages) | 7 of 10 V4 KPIs, Excel export |

`[NOT STARTED]`: **V06, V07, V12, V18, V19, V20, V21, V22, V24, V29, V30, V32,
V37, V38.**

---

## 4. UI & Diagram Parity Check

**Split CTAs / Explore Guides.** No "Get Free Guidance" or "Direct online
admission unavailable" string exists in `client/web/src` or `client/mobile/src`.
College profile renders a single apply path. This is the largest single visual
gap between the V4 diagrams and the shipped pages, and it is blocked on the
listing-type schema (§5.1).

**Classification.** Degree master is complete (`086`, admin
`course-catalog-panel.tsx`); branch/level classification partial (`074`); the
13-item college compliance set is absent (V04 "Partner compliance verified?").

**Settlement and performance.** Settlement ledger exists
(`internal/domain/billing/repository.go:123–160`, `billing.tsx`) but money is
mock. College analytics is a 3-stage funnel
(`client/web/src/features/college/tabs/analytics.tsx:38–42`); 7 of the 10 V4
KPIs are missing and there is no Excel export.

**Vault / assist / dual dashboard.** `/passport` is a shell. Assist access is a
flag with no seven-day window (`041_crm_schema.sql:38` is lead expiry, not
assist). Dual dashboard (student + guide) not started.

**Mobile parity.** `client/mobile/src/lib/config.ts` still defaults
`transport:"mock"`, and `lib/transports/mockTransport.ts` encodes the legacy
100-credit guidance flow and a 500-credit balance, so the app currently displays
V1.10 economics.

---

## 5. Two Additional UI Specs (exact status)

### 5.1 College card variants — Verified Partner vs Information Listing

**Required by V4:** Verified Partner card shows `Courses · Fees · Seat
availability · Placement information` with **Apply Now** + **Get Free
Guidance**; Information Listing card shows `Publicly sourced courses · College
information · Location` with **Get Free Guidance** only and the notice
"Direct online admission unavailable".

| Layer | Status | Evidence / gap |
|---|---|---|
| Schema (`listing_type`) | `[NOT STARTED]` | No `listing_type`, `information_listing`, or equivalent column/enum anywhere under `server/migrations/`. Catalogue identity is `catalog.colleges.partner_status` (`005_catalog.sql:23`) plus `is_verified`; there is no way to express a non-partner public listing |
| Public visibility | `[PARTIAL]` | `011_rls_policies.sql` exposes verified partner colleges only; a publicly sourced listing would be invisible today |
| Go API | `[PARTIAL]` | `catalog` returns partner colleges with courses/fees/placements; no list-type field in `CollegeCard`/`CollegeSummary`, no guidance-only branch, no "admission unavailable" reason |
| Search filter | `[PARTIAL]` | `catalog.SearchColleges` filters degree/branch/location only; no listing-type filter or badge (and the §0.2 count/filter parity rule would require a per-college `EXISTS`, not a bucket assignment) |
| Next.js card | `[PARTIAL]` | `components/college-photo-card.tsx` + `college-card-row.tsx` render one card shape with sponsored label and a single apply CTA; no variant prop, no dual CTA, no information-listing copy |
| Mobile card | `[PARTIAL]` | `features/student` search/detail cards mirror the single shape |
| Admin console | `[PARTIAL]` | College status verification exists (admin partner requests); no listing-type control |

**Minimum forward path:** migration adding `catalog.listing_type`
(`verified_partner` | `information_listing`) with the public-search parity rule;
Go field + filter; card variant in the shared React component; then the dual
CTA. Estimated 2 migrations + 1 API change + 2 web components + 2 mobile
screens.

### 5.2 Guide onboarding & three-way review loop (V07)

**Required by V4:** `Guide Registration` → `Email & Mobile Verification` → `KYC`
→ `Agreement` → `GPS/location capture` → `Approval` → `3-way review loop`
(student review, college review, AARVETHU review) → activation.

| Step | Status | Evidence / gap |
|---|---|---|
| Registration | `[DONE]` | `/guide-register` + `identity.Register` with `verify:guide-register` email token enforced server-side |
| Email verification | `[DONE]` | Vercel `POST /api/auth/email/verify/{request,confirm}` + `emailverify` in Go |
| Mobile verification | `[PARTIAL]` | Firebase phone gate exists for students (`student/mobile/verify`); the guide flow reuses the same verifier only implicitly — no guide-specific mobile-proof requirement in `Register` |
| KYC (documents, ID, selfie) | `[PARTIAL]` | Migration 098 adds `crm.guide_kyc_documents` (presigned R2 upload, versioned current document, admin verification) and the guide portal Verification tab; **selfie/liveness capture is not built** |
| Agreement acceptance | `[PARTIAL]` | Versioned acceptance in `crm.guide_agreements` + `guide_profiles.agreement_version/accepted_at`, enforced before approval; the agreement text is `guide.GuideAgreementSummary`, not yet a published `legal_doc_type` row |
| GPS / location capture | `[NOT STARTED]` | Native location facade exists (`client/mobile/src/native/*`) but nothing captures a guide's service location or stores it |
| Approval / activation state | `[DONE]` | `crm.guide_profiles.verification_status` (`pending_kyc → in_review → approved/rejected/suspended`), `verified` kept as a derived mirror; super-admin decision console at `/admin/dashboard?tab=guideverification` (migration 098) |
| 3-way review loop | `[PARTIAL]` | Append-only `crm.guide_review_verdicts` (aarvethu / college / student), consolidated verdict computed in Go; endpoints `POST /guide-reviews` (college), `POST /student/guides/{id}/verdict`, admin decision; **college-console UI for the verdict is not built** |
| Guide public profile | `[DONE]` | `/guides` listing + profile with rating |
| Dedicated guide invoicing | `[NOT STARTED]` | No dedicated-guide assignment or admission-invoice entity (V4: guide pays AARVETHU) |

**Minimum forward path:** migration 098 now ships the document upload, versioned
agreement acceptance, `verification_status` state machine, admin review queue
and the three-way verdict rows. Remaining for §5.2: guide-specific mobile-proof
in `Register`, a selfie/liveness step, GPS service-location capture, the
college-console verdict screen, and publishing the guide agreement as a
`legal_doc_type` row (open decision 6 still governs the document set and
verification vendor).

**Landed 2026-12-05 (Batch 2):** `098_v4_guide_kyc_and_review.sql` (append-only),
guide domain KYC/verdict service + routes, admin `guide-verifications` routes and
panel, guide portal Verification tab. `097`/`098` are unapplied locally
(migrations are manual, §3.10).

---

## 6. Open Decisions Blocking Completion (Checklist §16)

1. Real payment gateway provider and settlement account.
2. Lead pricing enforcement start date (tiers 500/1000/1500/2000, 10/month cap).
3. Credit validity period and expiry/reversal policy.
4. Refund approval authority and refund-centre SLAs.
5. Dedicated-guide admission invoice terms.
6. Guide KYC document set and verification vendor.
7. School portal scope and timeline (V24 provisional).
8. Learning/career partner commercial terms and listing rules.
9. Membership pricing and benefits matrix.
10. Certificate return policy and dormancy timeline.
11. Data-retention schedule per record class (audit classes are now fixed by
    V4 §13; consent-artefact retention still open).
12. DigiLocker issuer onboarding and consent copy.

---

## 7. Remediation Log

**Step 1 — 2026-12-05 (this run).** Removed the V1.10 credit economy and the
7-day audit purge:

- 500-credit student welcome grant deleted (`identity/service.go`,
  `identity/otp_service.go`, `identity/repository.go`); new students start at 0.
- Guidance is free: no escrow hold (`guide/service.go`), no reveal charge
  (`crm.fn_guide_reveal_contact`), no guide payout (`crm.fn_capture_hold` path
  removed from completion), no acquisition charge for guidance leads
  (`crm.fn_acquire_lead` redefined) — forward migration
  `095_v4_remove_legacy_guidance_escrow.sql`.
- Outstanding legacy escrows refunded to students by the same migration.
- Audit retention: sensitive classes (financial, consent, credit, moderation,
  auth) are permanently retained; only non-sensitive operational rows may expire
  after `AUDIT_LOG_RETENTION_DAYS` (default raised 7 → 365) — forward migration
  `096_v4_audit_log_retention.sql`.

**Next (step 2, not in this run):** real payment gateway replacing the mock;
disable the dev OTP on production paths; dual listing type + dual CTA; guide KYC
and three-way review; learning/career partner onboarding.

---

*Prepared from a full read of the V4 guide (1,805 lines), the developer
checklist (11 pages, text-extracted) and the repository at `9a2e152`. Line
numbers are as of that commit.*
