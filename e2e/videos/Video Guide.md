# Video Guide

Status legend: `[ ]` not recorded, `[x]` recorded and verified >20KB, `[DEFERRED]` parked.
Geometry column records `PASS` or the failing viewport(s) from `geometryAudit.ts`.
Bug IDs link to `docs/MASTER_AUDIT.md` (or `VIDEO_AUDIT.md`).

| Chapter | Clip | Plain-English Summary | Depends On | Produces | Size/Duration | Status | Geometry | Bug ID |
|---|---|---|---|---|---|---|---|---|
| 01 | 01 - Signing In and Reading the Admin Overview | Super Admin signs in and reads overview counters and funnel | Baseline admin account | Login audit rows | 4.0 MB / 48.1s (Demo Director, 1280x720) | [x] | FAIL: contrast 4 desktop vp + 360/390 overflow/padding heuristic (clean 6-vp pass, PNGs in Broken Clips Only/) | VID-001 (open), VID-002..004 |
| 01 | 02 - Creating Staff Accounts and Blocking Sign Ins | Create staff account (no credentials are copyable — OTP-only UI, see VID-006), suspend/restore, inspect login attempts | 01-01 | Staff user row, audit, login attempts | 7.0 MB / 76.6s (Demo Director, 1280x720) | [x] | FAIL: contrast 360/390 badge + padding heuristic at 360 (clean 6-vp, PNGs in Broken Clips Only/) | VID-005 (open), VID-006 (spec/UI mismatch) |
| 01 | 03 - Turning Modules On and Setting Platform Rules | Toggle module releases, edit trust rules and pricing, view payment gateway | 01-01 | module_releases, trust_rules, pricing rows | | [ ] | | |
| 01 | 04 - Editing Public Pages and Landing Content | Edit and publish site pages, hero image, partner tiles | 01-01 | site_pages, landing_assets, landing_partners | | [ ] | | |
| 01 | 05 - Publishing Partner Contracts and Routing Rules | Edit/publish contract terms and guide-routing districts | 01-01 | Contract version, routing config | | [ ] | | |
| 02 | 01 - Adding a College and Choosing Its Listing Type | Full create form with listing type verified_partner vs information_listing | 01-02 | catalog.colleges row, courses, audit | | [ ] | | |
| 02 | 02 - Reviewing College Requests and Classifying Colleges | Approve/reject request, edit classification | 02-01 | Request decision, classification update | | [ ] | | |
| 02 | 03 - Editing a Full College Profile and Publishing It | Edit full profile, publish/unpublish, correction note | 02-01 | College edits, publish state | | [ ] | | |
| 02 | 04 - Deleting a College and Sending Login Credentials | Issue credentials, reset password, correction note, delete modal | 02-01 | Credentials, soft-delete, reason | | [ ] | | |
| 02 | 05 - Support Admin Managing Colleges Within Its Limits | Support directory/create/edit with bank read-only and hidden Admin actions | 02-01 | College/profile rows, audit | | [ ] | | |
| 03 | 01 - Approving Applications and Suspending Student Accounts | Students/applications tabs, suspend/restore, details dialog | 04-02, 05-01 | Status rows, suspension flags | | [ ] | | |
| 03 | 02 - Reviewing Payments and Deciding Refunds | Payments tab, payment-gateway panel, approve/reject refunds | 05-01 | Refund decision, ledger rows | | [ ] | | |
| 03 | 03 - Working the Support Refund, Creative and Dispute Queues | Support refund/creative/dispute queues | 03-02 | Queue resolution rows | | [ ] | | |
| 04 | 01 - Public Entry Pages and Student Sign In | Public fees/faqs/agreement/membership, register and OTP sign-in | 01-04 | Student user row, session, OTP audit | | [ ] | | |
| 04 | 02 - Student Dashboard and Profile Setup | Dashboard cards and six profile tabs | 04-01 | student_profiles, preferences | | [ ] | | |
| 04 | 03 - Uploading KYC, Consent and Digital Student ID | KYC upload, consent toggles, passport QR, student ID | 04-02 | KYC records, consent log | | [ ] | | |
| 04 | 04 - Searching, Filtering and Comparing Colleges | Search filters, compare tray, cutoff predictor, saved colleges | 02-01 | Saved-college rows | | [ ] | | |
| 04 | 05 - College Profile CTAs - Apply Now vs Free Guidance | verified_partner Apply Now vs information_listing guidance CTA | 02-01 | None (read/navigation) | | [ ] | | |
| 05 | 01 - Applying Through the Wizard and Accepting an Offer | Apply wizard, mock checkout, accept offer, reopen | 04-02, 04-04 | Application, payment, offer acceptance | | [ ] | | |
| 05 | 02 - Claiming an External Admission and Opening My Campus | My Campus external admission claim | 04-01 | External admission request rows | | [ ] | | |
| 05 | 03 - Student Guide Directory, Support Guidelines and FAQs | Guide directory, guidelines flow, FAQs | 04-01 | Guidance request row | | [ ] | | |
| 06 | 01 - Guide Registration, Agreement and Verification | Guide partner form, agreement, verification evidence, profile | 01-04 | Guide onboarding rows, evidence files | | [ ] | | |
| 06 | 02 - Topping Up the Guide Wallet with the Local Payment Mock | Wallet top-up through local mock checkout | 06-01 | Wallet top-up, credit ledger | | [ ] | | |
| 07 | 01 - Receiving Leads and Replying to Students | Open guidance lead and reply | 05-03, 06-01 | Lead message rows | | [ ] | | |
| 07 | 02 - My Colleges and Consented Offers | My colleges contacts and consented offers | 07-01, 02-01 | Offer rows | | [ ] | | |
| 07 | 03 - Student CRM, Assist Workspace and Referrals | CRM conversion, assist checklist/notes, referrals | 07-01 | CRM rows, assist notes, referrals | | [ ] | | |
| 07 | 04 - Payable Invoices, External Admissions and SLA Tasks | Invoices, external admissions, acknowledge SLA task | 06-02, 05-02 | SLA acknowledgement rows | | [ ] | | |
| 08 | 01 - Support Triage Overview and Ticket Handling | Queue tiles and support ticket replies | 05-03 | Ticket reply/status rows | | [ ] | | |
| 08 | 02 - Creating and Managing Guide Accounts | New guide modal, edit, delete | 01-02 | Guide user/profile rows | | [ ] | | |
| 08 | 03 - College KYC, Partner KYC and SLA Queues | Support KYC, partner KYC, SLA queues | 04-03, 06-01 | KYC and SLA status rows | | [ ] | | |
| 08 | 04 - Sponsor Campaigns and Review Moderation | Sponsor campaigns and review approve/reject | 04-04 | Review moderation rows | | [ ] | | |
| 08 | 05 - Student Support Tickets, Grievances and Government Connect | Grievance submit/track, government-connect links, support queue | 04-01 | Grievance rows | | [ ] | | |
| 08 | 06 - NILA AI Help and Unanswered Questions | Ask NILA, resolve unanswered, edit KB | 04-01 | NILA rows, KB rows | | [ ] | | |
| 08 | 07 - Grievance Queue and External Admission Queues | External, external-disputes, grievance support queues | 05-02 | Decision rows | | [ ] | | |
| 09 | 01 - Categories, Courses and the Profile Form Builder | Categories, course catalogue, profile schema builder | 01-01 | Definition rows | | [ ] | | |
| 09 | 02 - Growth Levels, Metrics and Sponsor Campaigns | Growth config and campaigns | 02-01 | Growth and campaign rows | | [ ] | | |
| 09 | 03 - Landing Partners and Partner Directory | Partner tiles, logo upload, remove | 01-01 | landing_partners rows, media | | [ ] | | |
| 09 | 04 - Incidents and Audit Log Review | Incident filters/details/copy and audit log filters | 01-01 | Status changes, audit rows | | [ ] | | |
| 10 | 01 - Partner Requests, KYC Decisions and Publications | Requests, partner KYC, publications, guide verification | 12-01 | Partner status, moderation rows | | [ ] | | |
| 10 | 02 - Career and Learning Moderation Panels | Career and learning moderation panels | 01-03 | Moderation status rows | | [ ] | | |
| 10 | 03 - SLA Configuration and Appeal Decisions | SLA config and appeals | 10-01 | SLA config, appeal decisions | | [ ] | | |
| 10 | 04 - NILA Knowledge Base and Unanswered Review | KB entries and unanswered resolutions | 08-06 | KB rows | | [ ] | | |
| 11 | 01 - Career Hub, Learning Hub and Student Benefits | Toggle flags, open career/learning hubs and benefits | 01-03 | Enrolment and claim rows | | [ ] | | |
| 11 | 02 - Certificate Verification Page | Public certificate code verification | 11-01 | None (read) | | [ ] | | |
| 12 | 01 - Partner Request Forms for College, Guide, Learning and Career | Partner tracks forms and OTP verification | None | partner_requests rows | | [ ] | | |
| 12 | 02 - Fees, Membership, Guide Agreement and FAQs | Public fees, membership, agreement, FAQs | 01-04 | None (read) | | [ ] | | |
| Saved for Later | College Portal - full partner console | Deferred: full College Portal console | | | | [DEFERRED] | | |
| Saved for Later | College Brochure upload and View Brochure CTA | Deferred: brochure upload/storage and View Brochure CTA | | | | [DEFERRED] | | |
| Saved for Later | Decide KYC wiring on partner request | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Moderate publication wiring | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Invitation activation for partner accounts | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Career partner application form | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Learning partner application form | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Correct partner application flow | Deferred MISSING_UI | | | | [DEFERRED] | | |
| Saved for Later | Waves 2 to 7 unbuilt partner and student features | Deferred scope | | | | [DEFERRED] | | |
| Saved for Later | Manual real rzp_test gateway smoke test | Deferred live gateway smoke test | | | | [DEFERRED] | | |
