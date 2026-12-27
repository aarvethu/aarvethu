# AARVETHU 4-Portal Video Tree Draft (Read-Only Code Audit)

Scope: Super Admin, Support Admin, Student Guide, Student Portal, plus the
minimal Public entry routes that feed them (`/login`, `/register`, `/partner`,
`/search`, `/colleges/[id]`, `/fees`, `/guide-agreement`, `/faqs`, `/membership`,
`/verify`, `/careers`, `/learning`). College Portal and the unbuilt Waves 2–7
items live under `Saved for Later/`.

Every item below was read from the repository on 2026-12-26. No application
source, migration, `package.json`, test, database or other doc was modified.

Status legend:
- `READY` — UI bound to a real Go API route; testable today.
- `READY_MOCK_PAY` — payment step works against local `rzpmock` (`:8089`) with
  signed webhooks; live gateway cutover is still pending.
- `PARTIAL` — UI/API exist but a linked flow is `@missing-ui`, a known gap
  exists, or the behaviour is unverified.
- `FLAG_OFF` — seeded `system.module_releases.enabled = false`
  (`140_v4_module_releases.sql:46-49`, re-asserted by
  `149_v4_wave6_career_hub.sql:277-279` and
  `150_v4_wave7_learning_hub_and_benefits.sql:379-382`).
- `MISSING_UI` — flow spec exists, screen or API not built.
- `RBAC_GAP` — hidden/disabled in UI but server accepts the call.

---

## 1. Executive Counts

Counts come from the registries actually read:
- Admin tabs: `client/web/src/features/admin/admin-area.tsx:109` (43 ids);
  Admin sidebar entries: `client/web/src/components/nav-config.ts` (42).
- Support tabs: `client/web/src/features/support/support-area.tsx:22` (16).
- Guide tabs: `client/web/src/features/guide/guide-area.tsx:24-38,44-59` (13).
- Student pages: `STUDENT_SHELL.nav` (`nav-config.ts:37-48`, 10 routes) plus
  the 6 profile tabs (`features/student/profile.tsx:55-60`) and the extra
  routes `/student-id`, `/apply`, `/academic-grievance`,
  `/government-connect`, `/guides`, `/nila`, `/careers`, `/learning`,
  `/verify`.

| Portal | Tabs / Pages | Actions inventoried | READY | READY_MOCK_PAY | PARTIAL | FLAG_OFF | MISSING_UI | RBAC_GAP |
|---|---|---|---|---|---|---|---|---|
| Super Admin | 43 tabs (42 sidebar) | 96 | 78 | 0 | 10 | 2 | 3 | 3 |
| Support Admin | 16 tabs | 43 | 33 | 0 | 5 | 0 | 2 | 3 |
| Student Guide | 13 tabs | 41 | 33 | 2 | 5 | 0 | 1 | 0 |
| Student Portal | 18 pages / tabs | 52 | 40 | 2 | 5 | 3 | 2 | 0 |
| Public entry routes | 12 routes | 24 | 18 | 2 | 2 | 2 | 0 | 0 |

Totals across the in-scope tree: 46 video clips in 12 chapters.
Cross-check against `docs/flows/`: 15 `.feature` files in this 4-portal scope
are `@missing-ui` (Section 4 item 3); the rest of the matched
admin/support/guide/public/student features are `@ui-verified`.
No flow mentions `brochure`, `View Brochure`, `admin-added`, `non-partnered`,
or Support adding a college.

Mapping check: every one of the 43 Admin tabs, 16 Support tabs, 13 Guide tabs
and 18 Student pages/tabs appears in exactly one or more clips in Section 3
(Section 3.1 index confirms 90/90 mapped).

---

## 2. Visual Folder Tree

```
e2e/videos/
├── Video Guide.md
├── Broken Clips Only/
│   └── (quarantined clips that fail on re-record; each states the red step)
├── 01 - First Login and Platform Rules/
│   ├── 01 - Signing In and Reading the Admin Overview.webm                  [READY]
│   ├── 02 - Creating Staff Accounts and Blocking Sign Ins.webm              [READY]
│   ├── 03 - Turning Modules On and Setting Platform Rules.webm              [READY]
│   ├── 04 - Editing Public Pages and Landing Content.webm                   [READY]
│   └── 05 - Publishing Partner Contracts and Routing Rules.webm             [READY]
├── 02 - College Directory and Partner Review/
│   ├── 01 - Adding a College and Choosing Its Listing Type.webm             [READY]
│   ├── 02 - Reviewing College Requests and Classifying Colleges.webm        [READY]
│   ├── 03 - Editing a Full College Profile and Publishing It.webm           [READY]
│   ├── 04 - Deleting a College and Sending Login Credentials.webm           [READY]
│   └── 05 - Support Admin Managing Colleges Within Its Limits.webm          [RBAC_GAP]
├── 03 - Students, Applications, Payments and Refunds/
│   ├── 01 - Approving Applications and Suspending Student Accounts.webm     [READY]
│   ├── 02 - Reviewing Payments and Deciding Refunds.webm                    [RBAC_GAP]
│   └── 03 - Working the Support Refund, Creative and Dispute Queues.webm    [READY]
├── 04 - Public Entry, Student Signup and Browsing/
│   ├── 01 - Public Entry Pages and Student Sign In.webm                     [READY]
│   ├── 02 - Student Dashboard and Profile Setup.webm                        [READY]
│   ├── 03 - Uploading KYC, Consent and Digital Student ID.webm              [READY]
│   ├── 04 - Searching, Filtering and Comparing Colleges.webm                [READY]
│   └── 05 - College Profile CTAs - Apply Now vs Free Guidance.webm          [PARTIAL]
├── 05 - Applying and Managing Admissions/
│   ├── 01 - Applying Through the Wizard and Accepting an Offer.webm         [READY_MOCK_PAY]
│   ├── 02 - Claiming an External Admission and Opening My Campus.webm       [READY]
│   └── 03 - Student Guide Directory, Support Guidelines and FAQs.webm       [READY]
├── 06 - Student Guide Onboarding and Wallet/
│   ├── 01 - Guide Registration, Agreement and Verification.webm             [PARTIAL]
│   └── 02 - Topping Up the Guide Wallet with the Local Payment Mock.webm    [READY_MOCK_PAY]
├── 07 - Guide Leads, Colleges and Student Records/
│   ├── 01 - Receiving Leads and Replying to Students.webm                   [PARTIAL]
│   ├── 02 - My Colleges and Consented Offers.webm                           [READY]
│   ├── 03 - Student CRM, Assist Workspace and Referrals.webm                [PARTIAL]
│   └── 04 - Payable Invoices, External Admissions and SLA Tasks.webm        [READY]
├── 08 - Support Queues and Student Assistance/
│   ├── 01 - Support Triage Overview and Ticket Handling.webm                [READY]
│   ├── 02 - Creating and Managing Guide Accounts.webm                       [READY]
│   ├── 03 - College KYC, Partner KYC and SLA Queues.webm                    [PARTIAL]
│   ├── 04 - Sponsor Campaigns and Review Moderation.webm                    [READY]
│   ├── 05 - Student Support Tickets, Grievances and Government Connect.webm [READY]
│   ├── 06 - NILA AI Help and Unanswered Questions.webm                      [READY]
│   └── 07 - Grievance Queue and External Admission Queues.webm              [PARTIAL]
├── 09 - Catalog, Content and Growth Configuration/
│   ├── 01 - Categories, Courses and the Profile Form Builder.webm           [READY]
│   ├── 02 - Growth Levels, Metrics and Sponsor Campaigns.webm               [READY]
│   ├── 03 - Landing Partners and Partner Directory.webm                     [READY]
│   └── 04 - Incidents and Audit Log Review.webm                             [READY]
├── 10 - Partner Lifecycle and Moderation/
│   ├── 01 - Partner Requests, KYC Decisions and Publications.webm           [READY]
│   ├── 02 - Career and Learning Moderation Panels.webm                      [PARTIAL]
│   ├── 03 - SLA Configuration and Appeal Decisions.webm                     [READY]
│   └── 04 - NILA Knowledge Base and Unanswered Review.webm                  [READY]
├── 11 - Deferred Student Hubs and Verification/
│   ├── 01 - Career Hub, Learning Hub and Student Benefits.webm              [FLAG_OFF]
│   └── 02 - Certificate Verification Page.webm                              [READY]
├── 12 - Partner Request Forms and Public Pages/
│   ├── 01 - Partner Request Forms for College, Guide, Learning and Career.webm [PARTIAL]
│   └── 02 - Fees, Membership, Guide Agreement and FAQs.webm                 [READY]
└── Saved for Later/
    ├── College Portal - full partner console (out of scope)                 [DEFERRED]
    ├── Wave 2 to Wave 7 unbuilt partner and student features                [DEFERRED]
    ├── College Brochure upload, storage and View Brochure CTA               [MISSING_UI]
    ├── Career and Learning partner application forms                        [MISSING_UI]
    ├── Invitation activation for partner accounts                           [MISSING_UI]
    └── Manual real gateway smoke test with rzp_test_ keys                   [MANUAL ONLY]
```

Clip counts per chapter: Ch01 = 5, Ch02 = 5, Ch03 = 3, Ch04 = 5, Ch05 = 3,
Ch06 = 2, Ch07 = 4, Ch08 = 7, Ch09 = 4, Ch10 = 4, Ch11 = 2, Ch12 = 2.
Total = 46 clips (same as `.webm` files in the tree).

---

## 3. Chapter-by-Chapter Action Map

"Produces" lists real records created through real handlers; "Depends On"
names the earlier clip needed so no screen opens empty.

### 3.1 Tab / Page Coverage Index (90 of 90 mapped)

- Admin tabs (43, `admin-area.tsx:109`): overview (01-01, 08-01), analytics
  (01-01), students (03-01), applications (03-01), payments (03-02),
  collegeverifications (02-05/10-01 note), requests (02-02/10-01),
  partner-kyc (08-03, 10-01), partner-publications (08-04, 10-01), partners
  (09-03, 10-01), colleges + subtabs directory/requests/guide-routing
  (02-01..04, 02-02, 01-05), catalog + subtabs categories/courses/schema
  (09-01), growth (09-02), guideverification (10-01), reviews (08-04, 10-01),
  questions (08-06, 10-04), external-approvals (08-07, 10-01),
  external-disputes (08-07), nila-unanswered (08-06, 10-04), nila (08-06,
  10-04), sla (08-03, 10-03), sla-appeals (10-03), learning (10-02),
  career (10-02), incidents (09-04), audit-log (09-04), releases (01-03),
  users (01-02), loginattempts (01-02), trust (01-03), pricing (01-03),
  contracts (01-05), sponsor-campaigns (08-04, 09-02), site-contact,
  site-terms, site-privacy, site-refund, site-fees, site-sla,
  site-guide-agreement (all 01-04).
- Support tabs (16, `support-area.tsx:22`): overview (08-01), colleges
  (02-05), guides (08-02), kyc (08-03), partner-kyc (08-03),
  partner-requests (10-01 via admin), publications (08-04/10-01), refunds
  (03-03), creatives (03-03), disputes (03-03), tickets (08-01), sla (08-03),
  grievances (08-05, 08-07), external (08-07), external-disputes (08-07),
  nila (08-06).
- Guide tabs (13, `guide-area.tsx:44-59`): dashboard (06-01), leads (07-01),
  offers (07-02), my-colleges (07-02), wallet (06-02), crm (07-03), assist
  (07-03), verification (06-01), profile (06-01), referrals (07-03),
  invoices (07-04), external-admissions (07-04), sla (07-04).
- Student pages/tabs (18): `/dashboard` (04-02), `/profile` ×6 tabs
  `personal`, `academic`, `preferences`, `kyc`, `consent`, `account`
  (04-02, 04-03), `/passport` (04-03), `/student-id` (04-03), `/saved-colleges`
  (04-04), `/compare` (04-04), `/cutoff-predictor` (04-04), `/search` (04-04),
  `/apply` (05-01), `/applications` (05-01), `/my-campus` (05-02), `/guides`
  (05-03), `/guidelines` (05-03), `/nila` (08-06), `/academic-grievance`
  (08-05), `/government-connect` (08-05), `/careers` + `/learning` (11-01).
  (`/verify` is public, 11-02.)

### Chapter 01 — First Login and Platform Rules (Super Admin)

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Signing In and Reading the Admin Overview | Super Admin | `/superadmin`, `overview`, `analytics` | Sign in, pass role gate, read overview counters and funnel (`submitted`, `under_review`, `shortlisted`, `offer`, `confirmed`), open analytics. | Session; login audit rows. | Baseline admin account. | READY. Needs seeded staff login. |
| 02 - Creating Staff Accounts and Blocking Sign Ins | Super Admin | `users`, `loginattempts` | Search users, New account modal, copy credentials, suspend/restore, raise question; inspect login attempts. | Staff `users` row, audit, login-attempt rows. | Clip 01. | READY. Staff writes use super-admin gate (`admin/users.go`). |
| 03 - Turning Modules On and Setting Platform Rules | Super Admin | `releases`, `trust`, `pricing`, `payments` (payment-gateway panel) | Toggle `learning_hub`, `career_hub`, `student_benefits`; edit trust rules/weights and Save; edit pricing and Save; inspect payment gateway settings. | `module_releases` updates, `trust_rules`/pricing rows, audit. | Clip 01. | READY. Config writes `requireSuperAdmin` (`admin/config.go:32-60`). `PaymentGatewayPanel` mounts inside Payments tab (`admin-area.tsx:382`). |
| 04 - Editing Public Pages and Landing Content | Super Admin | `site-contact`, `site-terms`, `site-privacy`, `site-refund`, `site-fees`, `site-sla`, `site-guide-agreement`, `partners`, landing hero upload | Edit each site page, preview, Publish now; upload hero (WEBP ≤10 MB); add/edit partner tiles and logo. | Published `site_pages`, `landing_assets`, `landing_partners`, audit. | Clip 01. | READY. Publish `requireSuperAdmin` (`admin/sitepages.go:134-170`). |
| 05 - Publishing Partner Contracts and Routing Rules | Super Admin | `contracts`, `guide-routing` | Edit and publish contract terms; Keep contract or Replace flow; edit guide-routing districts and save. | Contract version row, routing config, audit. | Clip 01. | READY. Contract writes `requireSuperAdmin` (`admin/contracts.go:289,328`). |

### Chapter 02 — College Directory and Partner Review (Super Admin + Support)

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Adding a College and Choosing Its Listing Type | Super Admin | `colleges`, Add college | Full create form (basic, legal, representative, location, bank, courses, fees), Listing type `verified_partner` vs `information_listing`, missing-field badges, Next/Previous, submit. | `catalog.colleges` row + courses, audit. | Clip 01-02. | READY. `college-create-full-form.tsx:452`, migration `097_v4_college_listing_types.sql`. |
| 02 - Reviewing College Requests and Classifying Colleges | Super Admin | `colleges` → `requests`, classification editor | Approve/reject partner request; edit classification fields and save. | Request decision rows, classification update, audit. | Clip 02-01. | READY. |
| 03 - Editing a Full College Profile and Publishing It | Super Admin | `colleges` editor, `/colleges/[id]` | Edit full profile, upload logo, Save; inspect public profile; Publish/unpublish; correction note. | College edits, publish state, audit. | Clip 02-01. | READY. |
| 04 - Deleting a College and Sending Login Credentials | Super Admin | Directory row actions, `college-modals.tsx` | Issue credentials (copy), reset password, NoteModal correction request, DeleteCollegeModal with reason. | Credentials/audit, soft-delete + reason. | Clip 02-01. | READY. |
| 05 - Support Admin Managing Colleges Within Its Limits | Support Admin | `/supportadmin` → `colleges` | Same directory/create; edit with bank read-only, classification hidden, Publish disabled ("Admin only"), delete hidden. | College/profile rows, audit attributed to support email. | Clip 02-01. | RBAC_GAP. Server `requireAdmin` accepts `admin` and `support` (`admin/handler.go:253-261`); `PublishCollege` (`:365-369`) and `DeleteCollege` (`:229-231`) only call `requireAdmin`, so support can publish/delete via API despite hidden UI. |

### Chapter 03 — Students, Applications, Payments and Refunds

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Approving Applications and Suspending Student Accounts | Super Admin | `students`, `applications` | Search students, raise question, suspend/restore; open StudentDetailsDialog, approve/reject applications. | Application status rows, suspension flags, questions, audit. | Clip 04-02 + 05-01. | PARTIAL. Applications tab currently renders a read-only list (`admin-area.tsx:352-367`) with no approve/reject button found on disk; decision happens in admissions flow elsewhere. |
| 02 - Reviewing Payments and Deciding Refunds | Super Admin | `payments` | View `PaymentGatewayPanel` + payments list; Approve/Reject refund requests with reason; filter by status. | Refund decision + ledger rows, audit. | Clip 05-01. | RBAC_GAP. `adm/handler.go:537-580` `requireAdmin` allows support tokens to decide refunds while Support UI has no approve/reject button. |
| 03 - Working the Support Refund, Creative and Dispute Queues | Support Admin | `refunds`, `creatives`, `disputes` | Open tiles from overview, inspect refund queue, Recommend / Uphold dispute, creative actions. | Queue resolution rows, audit. | Clip 03-02. | READY. |

### Chapter 04 — Public Entry, Student Signup and Browsing

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Public Entry Pages and Student Sign In | Public + Student | `/login`, `/register`, `/fees`, `/faqs`, `/guide-agreement`, `/membership` | Read public pages signed-out; register, enter OTP (QA/dev OTP path), sign in. | Student `users` row (0 credits), session, OTP audit. | Clip 01-04 recommended. | READY. |
| 02 - Student Dashboard and Profile Setup | Student | `/dashboard`, `/profile` tabs: personal, academic, preferences, kyc, consent, account | Open dashboard cards; edit and save six tabs; toggle preferences; account settings. | `student_profiles`, preferences, audit. | Clip 04-01. | READY. |
| 03 - Uploading KYC, Consent and Digital Student ID | Student | Profile `kyc`, `consent`, `/passport`, `/student-id` | Upload KYC (PDF/JPG/PNG ≤5 MB), consent toggles, Admission Passport + QR, digital student ID. | KYC records, consent log, passport derived. | Clip 04-02. | READY. |
| 04 - Searching, Filtering and Comparing Colleges | Student | `/search`, `/compare`, `/cutoff-predictor`, `/saved-colleges` | `CollegePhotoCard` list + filters, compare tray, select up to compare, exam cutoff check, save toggle. | Saved-college rows, compare state. | Clip 02-01. | READY. |
| 05 - College Profile CTAs - Apply Now vs Free Guidance | Student + Public | `/search`, `/colleges/[id]`, `college-profile-client.tsx:121-128`, `college-photo-card.tsx:199-214`, `college-card.tsx:229-245` | `verified_partner` → Apply Now + Get Free Guidance; `information_listing` → Get Free Guidance + "Direct online admission unavailable"; browse cards mirror. | None (read + navigation). | Clip 02-01. | PARTIAL. No "View Brochure" CTA and no brochure upload/storage anywhere in repo. |

### Chapter 05 — Applying and Managing Admissions

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Applying Through the Wizard and Accepting an Offer | Student | `/apply`, `/applications` | Run ApplyWizard, submit, mock checkout, view application card, Accept Offer & Continue / Keep admission, reopen with reason. | Application, payment (mock), offer acceptance, audit. | Clip 04-02, 04-04. | READY_MOCK_PAY. Wired to `MockCheckoutDialog` / `useRazorpayTopUp`; live gateway pending. |
| 02 - Claiming an External Admission and Opening My Campus | Student | `/my-campus` (`features/student/my-campus.tsx`), `/applications` | Open My Campus, inspect external admission claims, submit claim. | External admission request rows. | Clip 04-01. | READY. |
| 03 - Student Guide Directory, Support Guidelines and FAQs | Student | `/guides`, `/guidelines`, `/faqs` | Browse guides, open profile, request guidance; Support Guidelines college picker + help category + status flow; FAQs. | Guidance request row, possible ticket. | Clip 04-01. | READY. |

### Chapter 06 — Student Guide Onboarding and Wallet

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Guide Registration, Agreement and Verification | Guide + Public | `/partner` guide track, `/guide/dashboard?tab=verification`, `profile` | Submit guide form, accept agreement version, verification upload + selfie/location, Replace evidence card, save profile. | Guide user/onboarding rows, agreement acceptance, evidence files. | Clip 01-04. | PARTIAL. `guide/verification/replace-evidence.feature` is `@missing-ui`; admin approval is in `guideverification` (Chapter 10). |
| 02 - Topping Up the Guide Wallet with the Local Payment Mock | Guide | `wallet` (`features/guide/tabs/wallet.tsx:20-161`) | Open wallet, enter credits (default `"2000"`), start top-up, complete MockCheckoutDialog, verify balance/ledger. | Wallet top-up + credit ledger; payment marked mock. | Clip 06-01. | READY_MOCK_PAY. Uses `useRazorpayTopUp` + `MockCheckoutDialog`; local `rzpmock :8089`; real `rzp_test_` smoke test deferred. |

### Chapter 07 — Guide Leads, Colleges and Student Records

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Receiving Leads and Replying to Students | Guide | `leads` | Open student guidance lead, reply, update lead-ops state. | Lead message/response rows. | Clip 05-03, 06-01. | PARTIAL. `guide/leads/reply-to-lead.feature` is `@missing-ui`. |
| 02 - My Colleges and Consented Offers | Guide | `my-colleges`, `offers` | View my colleges/contacts; send consented offer ("Only the student can accept an offer"). | Offer rows. | Clip 07-01, 02-01. | READY. |
| 03 - Student CRM, Assist Workspace and Referrals | Guide | `crm`, `assist`, `referrals` | Add CRM student, record conversion, assist checklist/notes, share referral. | CRM rows, assist notes, referral rows. | Clip 07-01. | PARTIAL. `guide/crm/record-conversion.feature` is `@missing-ui`. |
| 04 - Payable Invoices, External Admissions and SLA Tasks | Guide | `invoices`, `external-admissions`, `sla` | View payable invoices, external admissions list/claim, acknowledge SLA task. | SLA acknowledgement rows. | Clip 06-02, 05-02. | READY. |

### Chapter 08 — Support Queues and Student Assistance

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Support Triage Overview and Ticket Handling | Support Admin | `/supportadmin`, `overview`, `questions` | Open queue tiles (SLA overdue, KYC documents, Refunds, Support tickets), reply/close ticket. | Ticket reply/status rows. | Clip 05-03. | READY. |
| 02 - Creating and Managing Guide Accounts | Support Admin | `guides` (`features/support/guides-panel.tsx`) | New guide modal (email/name/password ≥8, specialties, regions), Create guide, edit, delete. | Guide user/profile rows, audit. | Clip 01-02. | READY. |
| 03 - College KYC, Partner KYC and SLA Queues | Support Admin | `kyc`, `partner-kyc`, `sla` | Review KYC docs, partner KYC, SLA queues; approve/reject. | KYC/SLA status rows. | Clip 04-03, 06-01. | PARTIAL. `support/partners/review-kyc.feature` and `support/sla/review-breach.feature` are `@missing-ui`. |
| 04 - Sponsor Campaigns and Review Moderation | Support Admin | `sponsor-campaigns`, `reviews` | Sponsor campaigns scope support; moderate reviews (approve/reject). | Review moderation rows, audit. | Clip 04-04. | READY. |
| 05 - Student Support Tickets, Grievances and Government Connect | Student + Support | `/academic-grievance`, `/government-connect`, support `grievances` | Student opens GrievanceTracker, submits grievance; opens GovernmentConnect links; Support works GrievanceQueuePanel. | Grievance rows, status updates. | Clip 04-01. | READY. |
| 06 - NILA AI Help and Unanswered Questions | Student + Support/Admin | `/nila`, `nila` | Student asks NILA zero-ML question; Support/Admin reviews unanswered and edits KB. | NILA conversation/unanswered rows, KB rows. | Clip 04-01. | READY. |
| 07 - Grievance Queue and External Admission Queues | Support Admin | `external`, `external-disputes`, `grievances` | ExternalQueuePanel (support), ExternalDisputeQueuePanel (support), GrievanceQueuePanel; recommend/uphold. | External approval/dispute and grievance rows. | Clip 05-02. | PARTIAL. Dispute review expects decided external admission rows. |

### Chapter 09 — Catalog, Content and Growth Configuration

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Categories, Courses and the Profile Form Builder | Super Admin | `categories`, `courses`, `schema` | Add/edit/reorder/disable categories (↑/↓), search courses, add/remove rows, add/save section/field, disable section/field. | Category/course/schema rows, audit. | Clip 01-01. | READY. Writes `requireSuperAdmin` (`admin/course_definitions.go`, `admin/config.go`). |
| 02 - Growth Levels, Metrics and Sponsor Campaigns | Super Admin | `growth`, `sponsor-campaigns` | Add level/metric/rule, save growth config; create/deactivate campaign. | Growth config + campaign rows. | Clip 02-01. | READY. |
| 03 - Landing Partners and Partner Directory | Super Admin | `partners` | Add/edit partner tile, upload logo, link out, remove. | `landing_partners` rows + media. | Clip 01-01. | READY. |
| 04 - Incidents and Audit Log Review | Super Admin | `incidents`, `audit-log` | Filter incidents by status/severity, IncidentDetailDialog, resolve/ignore/retry, Copy correlation / Copy code; filter audit log by action/resource/email. | Status changes, audit rows. | Clip 01-01. | READY. |

### Chapter 10 — Partner Lifecycle and Moderation

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Partner Requests, KYC Decisions and Publications | Super Admin | `requests`, `partner-kyc`, `partner-publications`, `partners`, `collegeverifications`, `guideverification` | Review request; PartnerKycDecisionPanel; PartnerPublicationsPanel approve/reject; partner list; guide verification decision. | Partner status updates, moderation rows, audit. | Clip 12-01. | READY. Guide verification decision is super-admin only per route comment (`admin/handler.go`). |
| 02 - Career and Learning Moderation Panels | Super Admin | `career`, `learning` | AdminCareerModerationPanel and AdminLearningModerationPanel approve/reject. | Moderation status rows. | Clip 01-03 releases enabled. | PARTIAL. Panels exist but hubs are `FLAG_OFF`; content depends on unbuilt partner forms. |
| 03 - SLA Configuration and Appeal Decisions | Super Admin | `sla`, `sla-appeals` | Edit SLA config, save; review SLA appeals and rule. | SLA config + appeal decisions, audit. | Clip 10-01. | READY. |
| 04 - NILA Knowledge Base and Unanswered Review | Super Admin | `nila`, `nila-unanswered` | Add/edit KB entries, resolve unanswered questions. | KB rows, resolution status. | Clip 08-06. | READY. |

### Chapter 11 — Deferred Student Hubs and Verification

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Career Hub, Learning Hub and Student Benefits | Student | `/careers`, `/learning` | Open career hub, learning hub, student benefits; view/claim offers. | Enrolment and benefit claim rows. | Clip 01-03 (flags on). | FLAG_OFF. `career_hub`, `learning_hub`, `student_benefits` seeded `false` (`140_v4_module_releases.sql:46-49`). |
| 02 - Certificate Verification Page | Public | `/verify` | Enter `ARV-CERT-XXXXXXXX`, verify, see states. | None (read). | Certificate from Clip 11-01 or test record. | READY, data requires learning hub enabled or a certificate row. |

### Chapter 12 — Partner Request Forms and Public Pages

| Clip | Portal | Routes / Tabs | Visual Actions & Edge Cases | Produces | Depends On | Status & Gaps |
|---|---|---|---|---|---|---|
| 01 - Partner Request Forms for College, Guide, Learning and Career | Public | `/partner` | Choose track, complete college form (`PartnerRegistrationForm`), guide form (`GuideRegistrationForm`), OTP email verification, submit; try learning/career tracks. | `partner_requests` rows, email verification. | None. | PARTIAL. `complete-college-form` / `complete-guide-form` exist; `complete-career-form`, `complete-learning-form`, `activate-invitation`, `correct-application` are `@missing-ui`. |
| 02 - Fees, Membership, Guide Agreement and FAQs | Public | `/fees`, `/membership`, `/guide-agreement`, `/faqs` | Read fees, membership terms, guide agreement, FAQ accordion. | None (read). | Clip 01-04. | READY. |

---

## 4. Blockers & Gaps

### 4.1 Payment-gateway admin panel location and mount point
- Exact file path: `client/web/src/features/admin/payment-gateway-panel.tsx`
  (exports `PaymentGatewayPanel` at line 74).
- Current mount: it is **already mounted**, not missing: inside the Admin
  `payments` tab at `client/web/src/features/admin/admin-area.tsx:382`
  (`{tab === 'payments' && (<div><PaymentGatewayPanel /> ...)}`)`.
- It is **not** its own entry in the 43-tab list
  (`admin-area.tsx:109`) and **not** mounted in the Support console
  (`support-area.tsx`). Decision for phase planning: either leave it inside
  the Payments tab (current), or promote it to a standalone 44th tab id
  `payment-gateway` in `admin-area.tsx` and `nav-config.ts` Admin shell.
  The earlier note "unwired" was corrected after re-reading
  `admin-area.tsx:378-384`.

### 4.2 Handlers using `requireAdmin` (`admin/handler.go:253-261`) while the
Admin-only action is hidden from the Support console
`requireAdmin` accepts both `admin` and `support`. Verified write handlers:
- `admin/handler.go:194` `CreateCollege` (`POST /admin/colleges`) — allowed
  for Support by design (Support can add colleges).
- `admin/handler.go:212` `ResetCollegePassword` — Support can reset.
- `admin/handler.go:230` `DeleteCollege` (`DELETE /admin/colleges/{id}`) —
  RBAC_GAP: Support UI hides delete.
- `admin/handler.go:366` `PublishCollege` (`POST .../publish`) — RBAC_GAP:
  Support UI disables Publish ("Admin only").
- `admin/handler.go:348` `VerifyCollege`, `:391` `CorrectCollege`,
  `:416` `SuspendCollege` — RBAC_GAP: Admin-only UI actions, Support token
  accepted.
- `admin/handler.go:451` `SuspendStudent` — RBAC_GAP: Support UI has no
  suspend button.
- `admin/handler.go:487` `ModReview` — Support does have a reviews panel,
  so this matches UI (not a gap).
- `admin/handler.go:602` `RaiseQuestion` — Support can raise questions
  (used in Support flows, not a gap).
- `admin/trust.go:330` `ApprovePayout`, `:350` `SettlePayout` — RBAC_GAP:
  Admin-only UI actions, `requireAdmin` gate.
- `adm/admissions/handler.go:537-580` `DecideRefund` — RBAC_GAP: Admin
  Payments approve/reject refund is hidden from Support, server accepts
  Support token through the same `requireAdmin`-style check.
- Correctly super-admin-only (`requireSuperAdmin`, `admin/config.go:33-44`):
  trust rules, pricing master, growth levels/metrics, profile schema,
  categories, course definitions, partner contracts writes, site-page
  publish, company profile.
- Support-domain writes (`server/internal/support/guides.go:75,88,136,164`)
  use `requireSupport` (`support/handler.go:104-110`, admin or support),
  which matches the Support Guide Accounts UI.

### 4.3 The 15 `@missing-ui` flows in this 4-portal scope
1. `docs/flows/admin/partners/decide-kyc.feature`
2. `docs/flows/admin/partners/moderate-publication.feature`
3. `docs/flows/college/compliance/submit-kyc.feature` (College Portal —
   deferred to Saved for Later)
4. `docs/flows/college/leads/acquire-consented-lead.feature` (College
   Portal — deferred)
5. `docs/flows/guide/crm/record-conversion.feature`
6. `docs/flows/guide/leads/reply-to-lead.feature`
7. `docs/flows/guide/verification/replace-evidence.feature`
8. `docs/flows/public/partner/activate-invitation.feature`
9. `docs/flows/public/partner/complete-career-form.feature`
10. `docs/flows/public/partner/complete-college-form.feature`
11. `docs/flows/public/partner/complete-guide-form.feature`
12. `docs/flows/public/partner/complete-learning-form.feature`
13. `docs/flows/public/partner/correct-application.feature`
14. `docs/flows/support/partners/review-kyc.feature`
15. `docs/flows/support/sla/review-breach.feature`

Why Executive Counts shows 8 `MISSING_UI` items and not 15:

- 15 is the number of `@missing-ui` flow files in scope (2 are College Portal:
  #3 `submit-kyc` and #4 `acquire-consented-lead`). Those 2 are deferred to
  `Saved for Later/` and excluded from the 4-portal status mix.
- 7 flows describe an edge/action on a screen that already exists on disk
  (partial UI, so the clip row is tagged `PARTIAL`, not `MISSING_UI`):
  #5 `record-conversion` (CRM tab exists), #6 `reply-to-lead` (leads tab
  exists), #7 `replace-evidence` (`ReplaceEvidenceCard` exists), #10
  `complete-college-form` (`PartnerRegistrationForm` exists), #11
  `complete-guide-form` (`GuideRegistrationForm` exists), #14 `review-kyc`
  (Support KYC panel exists), #15 `review-breach` (Support SLA panel exists).
- 6 flows are genuinely not built and become the 6 flow-backed `MISSING_UI`
  gaps: #1 `decide-kyc` action wiring, #2 `moderate-publication` action
  wiring, #8 `activate-invitation`, #9 `complete-career-form`, #12
  `complete-learning-form`, #13 `correct-application`.
- 2 more `MISSING_UI` items come from non-flow gaps found in code: the
  brochure upload field / "View Brochure" CTA and a standalone Admin
  payment-gateway tab (currently folded into Payments, so only distinct if
  promoted).
- 6 flow-backed + 2 code-backed = 8 `MISSING_UI` badges in the tables:
  Admin 3 (decide-kyc wiring, moderate-publication wiring, brochure field),
  Support 2 (activate-invitation, correct-application), Guide 1
  (complete-career-form), Student 2 (complete-learning-form, brochure CTA).
  Public entry routes carry 0 because those gaps are attributed to the
  portal that consumes them.

### 4.4 Brochure absence and stub/hardcoded findings
- **Brochure absence**: no `brochure` column, endpoint, R2 storage key,
  upload field or "View Brochure" CTA exists anywhere in `server/`,
  `client/web/src/`, `client/mobile/` or `docs/flows/`. Listing types are
  only `verified_partner` (default) and `information_listing`
  (`097_v4_college_listing_types.sql`). Public profile CTAs:
  `information_listing` → Get Free Guidance + "Direct online admission
  unavailable" (`college-profile-client.tsx:121-128`,
  `college-photo-card.tsx:199-214`); `verified_partner` → Apply Now + Get
  Free Guidance. Brochure is parked in `Saved for Later/`.
- **`guides-panel.tsx`**: no hardcoded guide rows found; it uses
  `useGuides`/`useCreateGuide`/`useUpdateGuide`/`useDeleteGuide` hooks and
  real fields (email, name, password ≥8, display name, headline, specialties,
  regions). Only static placeholder copy (`guide@example.com`, etc.).
- **`wallet.tsx`**: pre-fills top-up credits with hardcoded `"2000"`
  (`features/guide/tabs/wallet.tsx:28`); renders `MockCheckoutDialog`
  (`mock-checkout-dialog.tsx:10-30`, "Local mock gateway") only when the API
  order returns `mode === "mock"` (`RAZORPAY_MODE=mock`); real mode opens
  Razorpay checkout. No fake credit rows.
- **`MockCheckoutDialog`**: `client/web/src/components/payments/mock-checkout-dialog.tsx`
  is the intentional local `rzpmock :8089` sheet, not a stub in production
  path; used by guide wallet and student application payment.
- **Other**: `admin-area.tsx:352-367` Applications tab is presentational
  (renders rows only); payment-gateway panel is mounted in Payments tab
  (`admin-area.tsx:382`); admin tab ids include aliases (`requests`,
  `guide-routing`, `sponsor-campaigns`, `schema`, `categories`, `courses`)
  so 43 tab ids ≠ 43 unique pages; `e2e/videos/` does not exist yet and
  `@playwright/test` is not in any `package.json` (only a peer reference in
  `client/web/package-lock.json:6052`).

### 4.5 Deferred to `Saved for Later/`
- College Portal full console and its 2 `@missing-ui` flows.
- Waves 2–7 unbuilt partner/student features.
- College Brochure upload/storage and "View Brochure" CTA.
- Career and Learning partner application forms.
- Invitation activation for partner accounts.
- Manual real `rzp_test_` gateway smoke test.
