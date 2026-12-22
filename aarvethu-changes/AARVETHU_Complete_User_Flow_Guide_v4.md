# AARVETHU — Complete User Interaction Workflow

**Version 4.0 | Academic year 2027–2028 | Target implementation specification**

Based on the original 52-page AARVETHU_USER_FLOW_GUIDE.pdf v1.10 (29 November 2026), the previous visual specification and subsequent business discussion. This is a target workflow, not a claim of deployed functionality. Mermaid diagrams are editable source and render in Mermaid-enabled Markdown viewers. Solid arrows show normal paths; dotted arrows show exceptions. Gets = inputs; Shows = screen output. All new flows require implementation and testing.

## Reading order

1. Business specification and pricing
2. Detailed visual journeys (V01–V24)
3. Additional screen-level and financial journeys (V25 onward)
4. Baseline traceability and release gates

**Precedence:** the explicit corrections below override older text in the retained specification.

- Dedicated matching sends to exactly one Guide; college delivery is separately consented, never allowed for globally exclusive requests. No guide payout.
- Retain college 1-credit eligible sponsored click/day as an optional campaign mode, alongside fixed daily packages; never bill both for the same placement.
- Application response reminders at 6, 12, 20 hours; escalate at 24; alternative assistance at 48.
- ₹10–15 student platform fee normally non-refundable, subject to duplicate/failure/legal exceptions; exact checkout timing pending.
- School scope, commercial defaults and settlement capability remain approval gates.

AARVETHU


## Master business workflow & developer implementation specification

Academic year 2027–2028 | Version 2.0 | 30 November 2026

Consolidated target-state specification for the existing web, mobile and backend product. Prepared for business owner, product, engineering, operations and finance.


## Core business rules

Free student guidance; paid partner acquisition services. Direct admissions only at onboarded institutions. External admissions are evidence-verified, never fabricated. Verified admission unlocks learning and career benefits. AARVETHU never pays guide commissions.


## Status and source

Based on the discussion decisions and AARVETHU_USER_FLOW_GUIDE.pdf, v1.10, 29 November 2026 (repository-derived audit, not live-tested). New requirements supersede conflicting practice-mode flows. Proposed commercial defaults are implementation settings, subject to owner and legal sign-off before production.


## Reading map

01–04 Existing product, architecture, registration and discovery
05–09 Leads, college, direct admission, guide, external admission
10–13 Money, pricing, sponsorship, performance
14–17 Student membership, learning, career, school
18–22 Administration, data, reporting, agreements, release tests


## 01 / Existing product and migration

Preserve the existing Next.js 14 web client, React Native student app and Go API unless engineering demonstrates a need to change. Do not rebuild the UI indiscriminately. The audit identifies public discovery P1–P7, identity I1–I6, student S1–S7, guide G1–G5, college C1–C11, admin A1–A8, support U1–U2, mobile M1–M11 and shared X1–X4.


## Preserve and extend

Public home, search, filters, compare, cutoff predictor (recorded data only), guide directory, legal/contact/FAQ, Google student login, partner email OTP, private staff entry, session renewal, saved colleges, applications, notifications, chat, college profile cards, seats, reviews, questions, growth ladder, admin CMS, course master, incident and audit tools. Keep one Save per college profile card; preserve versioned legal pages and labelled sponsorship.


## Replace conflicting legacy behaviour

Practice payments, trial OTP 123456, student welcome credits, guide 100-credit request/phone reveal and escrow/payout logic must not be used for production. Replace with partner service-credit ledger and consented lead delivery. Remove all student guide-request charges. Learning and career interest forms become full accounts and dashboards. Public listings now support two types, not just verified complete partner profiles. Retain optional college one-credit eligible tap/day alongside fixed campaign pricing; retain anonymous click analytics.


## Production blockers from audit

Real gateway, SMS/email verification, document storage, mobile push, iOS build pipeline and automated browser tests require implementation or restoration. Government document verification was removed; use manual verification first. Existing audit retention of one week is insufficient for financial and consent evidence; implement policy-based retention. Mobile remains student-only at launch; partner consoles web-first. No live repository or deployment was tested for this specification.


## 02 / Shared architecture and journeys

One identity per person; roles and organisation memberships are separate. Student ID is permanent, application IDs and partner-specific lead references are scoped. Never expose authentication IDs. All portals share backend source of truth.


## End-to-end routing

Visitor → registration/phone verification → preferences → explore → partner college direct application OR free guidance request → consented matching → guide/college assistance → admission verification → confirmed student dashboard → learning offers and career opportunities.

Self-created college → free guidance → external admission outside portal → evidence + student confirmation → admin verification → membership. No internal admission fee, receipt or college admission number is generated for this path.

Own guide referral → student creates own account → referral attribution → partner direct application OR external admission evidence → verification. Every external admission activation (AARVETHU-sourced lead, the guide's own student, or College Partner activation) costs 500 credits once from the payer's wallet (guide or college) — never the student (ADR-0003).


## Shared engines

Identity/RBAC; institution and course master; consent and matching; application/seat/offer state machine; credit and payment ledger; settlement/refunds; evidence verification; membership/benefits; sponsor inventory; analytics/SLA; notifications/support; CMS and agreements.

Each workflow must expose status, next action, timestamp, actor, reason and support reference. Use server-side validation, idempotent events and transactional state transitions. No client decides fees, eligibility or score.


## 03 / Student registration and profile

Public browsing is free, unlimited and does not create paid leads. Student registration: name, email, mobile, date of birth, state/UT, district, PIN, preferred language, consent and guardian details where required. Google proves email; real mobile OTP gates student area. Deduplicate verified phone/email; preserve anonymous saved context on sign-in where appropriate.


## Preference questionnaire

Admission year, current education level, school/board, passing year, marks/expected marks, entrance exam and score if applicable, discipline, degree, department, preferred states/districts, shortlist of colleges, annual tuition budget range, hostel/transport preference, scholarship need, admission timeline, counselling language and contact preference. Allow skip/edit; incomplete preferences cannot become paid qualified leads.


## Application profile completion

Before application: legal name, DOB, address, academic history, guardian contact where needed and eligibility declarations. Three core evidence groups: identity/name proof (government ID or accepted alternative), address proof, school/academic proof (10th/12th or equivalent, transfer certificate where required). Aadhaar must not be mandatory without lawful basis; offer alternatives. Programme-specific marksheets, entrance rank, diploma/degree, migration, category or disability documents only where necessary. Upload PDF/JPG/PNG; optional video only for justified verification, not routine KYC. Scan files, encrypt, show review status, permit correction and expiry.


## Consent

Separate account terms, privacy notice, optional marketing, specific college/guide assistance sharing, learning enquiry and career application consent. Explain that partners pay AARVETHU for qualified leads and may have commercial interests. Under-18 guardian verification and restrictions apply; no behavioural targeting of children. Withdrawal stops future sharing; retain necessary transaction evidence under policy.


## 04 / College discovery and master data

Support all 28 Indian states and 8 union territories (36 jurisdictions), district and locality masters; not 36 states. Use official, versioned location codes. Institution types: engineering/technology, arts/science, commerce, management, medicine, dental, nursing, pharmacy, allied health, agriculture, veterinary, law, architecture, design, education, polytechnic/ITI, hotel management, research and other approved types. Degree → discipline → department/specialisation → course → eligibility/document rules. Include UG/PG/diploma/certificate/doctoral levels; regulated admissions must use lawful routes.


## Two listing types

AARVETHU Information Listing: admin-created from official institution sources, labelled “Information listing – not an onboarded partner”. Show institution name, location/map, website, course list, affiliation/accreditation with source and date, facilities, hostel, placement support and published links only if verified. CTA: Get Free Admission Guidance. No Apply Now, internal admission payment or partner score.

Verified College Partner: official onboarding and agreement, eligible course/fee/seat configuration, CTA Apply Now plus Get Free Counselling. Display partner status, course fees, profile, placement support, gallery, reviews, questions and operational score when sufficient data. Incomplete approved accounts may remain private until publish minimums met.


## Import and ownership

Use prior college research as staging, not automatic publication. Deduplicate institution IDs, validate current official sources and academic year; retain provenance and last checked. Partner claim merges listing into same institution ID after authority verification; no duplicate college cards. Admin can view, edit, suspend, archive and restore; never erase financial history. Search filters, compare, saved colleges, cutoff predictor and public pages remain available.


## 05 / Intelligent qualified lead engine

A profile view, repeated tap or registration alone is not a billable lead. Use consented preference data for anonymous regional demand analytics; repeated college taps may prompt “Get Free Counselling” or “Request Course Details”. Explicit request and recipient scope are required before sharing personal data.


## Qualification and payload

Verified student account/mobile, admission year, discipline/degree/department, region, budget, eligibility summary, selected college(s), timeline, request reason, contact preference, consent timestamp/version, lead ID and masked student reference. Preview excludes phone/email/address/documents. After consented delivery, reveal only required contact fields or in-platform chat. Never share KYC or raw browsing history.


## Routing rules

Match active verified partner/guide, institution mapping, department, location, capacity, wallet balance, SLA and consent. Notify all eligible guides with anonymised preview; shared routing only where separately authorised; dedicated routing exactly one Guide. College may receive its own consented request. Dedicated routing takes precedence within scope; global exclusive request must not be delivered to any other recipient. Student-selected guide takes priority over general routing. Insufficient balance: no charge or disclosure; queue or alternative with consent. No forced exclusivity against student choice.


## State and deduction

Draft → consented → qualified → matched → reserved → delivered → acknowledged → counselling → converted/closed/disputed. Deduct once per successful authorised recipient delivery, not notification or preview. Use unique key lead+recipient+charge type; duplicate request window proposed 30 days per same intent. Free monthly quota applies first to standard guide leads; no double charge for phone reveal. Refund invalid/fake/duplicate/wrong scope/delivery failure/exclusivity breach; valid nonconversion is not refundable. Notify student of recipients and allow revoke/reassign. Track source, attribution, agreement version and reason codes.


## 06 / College partner onboarding and console

Registration: institution legal/public name, type, affiliation, regulator/approval, establishment year, official domain email OTP, website, registered address, state/district/PIN/map, principal/head, authorised representative designation/mobile/email, admission contact, institution registration and authorisation, applicable PAN/GST, accreditation proof, signed agreement. Settlement bank details only through verified payment provider when required. Existing personal-email accounts need migration exception; new accounts use official email.


## Approval and publishing

Draft → submitted → review → correction/rejected/approved → suspended. Super Admin can approve account at 10% or any completeness; approval is distinct from public publishing and payment activation. Show percentage and missing items; minimum public profile: verified identity, location, source, contact, at least one valid course and accurate claims. Direct admission additionally requires agreement, fee/seat/eligibility/refund setup and verified settlement account. Support may review and approve only when delegated.


## Console modules

Overview, profile (one Save per card), courses, seats by year/category, applications, admissions/offers, leads, reviews, questions, analytics, growth, sponsor, billing, service credits, settlement ledger, reports, documents, team, support and settings. Course names from central master; retire rather than delete in-use courses. Profile includes academics, facilities, hostel, transport, food, scholarships, recruiters, placement evidence, gallery, website/map links. Show profile views, conversion, SLA, cancellation and performance at top. Growth tiers admin-configured; no paid score boost.


## College data access

Lead preview masked; paid consented lead reveals limited contact. Application review sees applicant reference, course, eligibility, marks and necessary redacted evidence; no internal account ID or bulk contact export. Use in-platform correction/chat. After confirmed payment and verified admission, release necessary name/contact and admission records to assigned authorised college staff. Never disclose unrelated students or full identity vault.


## 07 / Direct and assisted partner admission

Student selects college → degree/department → eligibility and seats → complete profile/documents → review official fee/refund terms → pay application fee + disclosed platform fee → submit → college review within 24 hours → correction/shortlist/reject/offer → student accepts one offer → admission fee payment → college confirmation → admission letter and membership activation.


## State machine

Draft, submitted, under review, correction requested, resubmitted, shortlisted, rejected, offered, accepted, payment pending, paid, confirmed, cancelled, refund pending/refunded, expired. Seat reservation is time-limited and atomic; no overbooking. College must configure official fee before offer. Student may hold multiple applications but only one active accepted offer per admission cycle; close other pending offers after acceptance with notice and reversible audit. Switch before confirmation through explicit cancellation/reopen/new application and applicable refund; after confirmation use formal cancellation first. No automatic transfer of money between colleges.


## 24-hour SLA

Start at complete application submission; notify at 12h and 20h, mark overdue at 24h, escalate to support, show overdue queue and student status. Do not auto-confirm or reject on timeout. Pause only for documented student correction; resume with remaining time. After complete admission payment/requirements, separate 24h confirmation SLA. Payment acknowledgement automatic. Guide-assisted route uses same official workflow, no preferential seat.


## Documents and fees

Generate application acknowledgement, application fee receipt, platform service invoice, admission fee receipt, college-authorised admission letter and cancellation/refund credit note as applicable. College is issuer of institution fee documents; AARVETHU issuer of its service invoice. Include transaction IDs, fee breakdown, date, student/application reference and verification link. Tuition/hostel/other fees paid directly to college outside platform. No fake admission number or letter.


## 08 / Student Guide and dedicated access

Registration: individual/consultancy, legal and brand name, owner, adult DOB, photo, mobile/email OTP, address, district, languages, qualification, experience, specialisations, regions, business registration/PAN/GST/Udyam/CIN where applicable, authorised signatory, staff/branches, website, references, prior admission evidence. KYC identity/address proof and GPS-tagged consultancy photo with owner present (consented, private); alternative manual review for home-based guides. College authorisation letter OPTIONAL; distinguish declared mapping from verified authorisation. No bank details: no guide payouts. Signed agreement upload/e-sign, Super Admin approval at launch; Support approval permission reserved for later delegation.


## Dashboard and assisted control

Dashboard, profile, colleges/mapping requests, offers/quotes, lead marketplace, students/CRM, counselling/chat, assisted applications, tracker, external admissions, credits, promotions, analytics, team, reviews, notifications, support, agreements/settings. Show mapped colleges, free quota, lead spend, conversions, profile views, payable invoices. Public profile shows guide alias/display name, experience, languages, verification, ratings and approved offers; disclose legal provider identity before engagement, avoid public phone/owner address and direct contact scraping. No deceptive concealment.

Student owns account. Guide may draft assigned application, request corrections and track with explicit time-limited permission (proposed 7 days). Student alone submits final consent, accepts offer, pays and requests cancellation; guide cannot impersonate, download KYC, change password or revoke payment. Student can revoke access. Guide can invite own students by link/QR; student registers independently. Prevent attribution overwrite and duplicate lead charges.


## Dedicated guide

Super Admin only: assign state/region/district/college/department, exclusive/shared scope, effective dates, cap, SLA, commercial mode (lead, admission, hybrid, fixed package). Configure college/department-wise payable amount, agreement version and due date. Guide remains guide role, not admin. Verify admission evidence then invoice guide; guide pays AARVETHU by gateway. No payout. Overdue invoices may pause new leads, never block verified student benefits. Reassign on SLA failure with consent and audit.


## 09 / External admissions and guide offers

Non-partner listing: no platform application, seat booking, fee receipt, admission payment, refund or college-issued admission number. Guide may facilitate independently; platform stops at counselling until external admission evidence is submitted.


## External admission verification

Guide or College Partner enters scoped student ID, institution/course/year, admission date, external admission reference if available, mandatory proof (PDF/JPG/PNG ≤ 5 MB, private R2, 3-year retention) and an unchecked declaration (`v1`). Student confirms the link before approval (7-day window; Day 3 and Day 6 reminders; Day 7 auto-reject + refund). Support Admin verifies proof first, then Super Admin decides. Status: pending / needs_proof → support_verified → approved (`verified`) or rejected; Wrong Link / Dispute revokes the wrong link and membership, restores 500 credits to the payer, and never auto-relinks. Approved creates a verified external admission record (not a fabricated college admission number) and activates membership. Every external activation costs 500 credits once, borne by the Guide or College Partner wallet (never the student): AARVETHU-sourced lead, own external student and College Partner activation share this rule (ADR-0003). Rejected/expired refunds restore `GREATEST(original_expiry, refund_date + 30 days)` and show refund + revised expiry in wallet history. Direct AARVETHU admission is free (₹0, auto-membership on confirm). Student must already have own account. No external fee refund by AARVETHU; direct to institution.


## College-specific guide offers

Guide maps institutions, course, year, admission category, official application/admission/tuition fee, proposed concession, guide remuneration (private), student payable fee, validity, terms and proof. College must approve any official fee concession; optional authorisation letter does not permit false claims. Example official admission fee INR 10,000, authorised concession INR 5,000, student pays INR 5,000; guide funds concession from separate permitted remuneration. AARVETHU does not pay guide. Display direct vs guide route, actual fee, expiry, verified status and commercial interest. Block prohibited commission/discount routes and misleading seat guarantees. Student can choose direct route freely.


## 10 / Payment, settlement and refunds

Separate partner service credits from college settlement receivables. Credits are nontransferable internal service units, not student money or cash wallet. Use regulated payment gateway/marketplace settlement product; do not hold institutional funds in an unlicensed pooled account. Gateway capability and legal approval are launch gates.


## Payment routing

Student pays application/admission fee via authorised gateway to college settlement route; platform fee separately identified. Application fee lock 3 days, admission fee lock 5 days from successful reconciled payment (proposed calendar days, subject to gateway/regulation). Display collected, locked, eligible, disputed, refunded, settled and net payable. Hold only through supported provider; refund/dispute pauses eligible settlement. Commission deducted from settlement only with contractual/provider authority, otherwise invoice separately. College bank verification required for settlement, not guide payout.

Payment initiated → gateway success → signed webhook verified → reconciled → locked → eligible → settled; failed/duplicate/refund/chargeback branches. Use idempotency and daily reconciliation. Never mark paid from client redirect. Generate receipt only after verified success.


## Student refunds

Platform fee INR 15 normally non-refundable after delivered service; duplicate/failed service/statutory exceptions apply. Eligible voluntary application cancellation: 60% application fee refund, subject to applicable law and disclosed terms; college-caused failure or duplicate payment may require full refund. Admission fee refund/cancellation follows college and applicable regulatory policy; no blanket deduction. Tuition and external college fees are institution responsibility. Student requests refund; guide cannot initiate or approve. Admin verifies, finance-authorised approval, gateway original-method refund, reconciliation and receipt. If already settled, recover via provider/college contractual process. Do not promise instant refund.


## Partner credit reversals

100% affected paid credits for fake, duplicate, wrong mapping, failed delivery, exclusivity breach; invalid ad delivery and unused reserved campaign credits returned as applicable. Valid nonconversion no automatic refund. Restore original credit type, not cash; cash refund eligibility separate. Support proposed limit 1,500 credits per dispute; higher requires Super Admin. All reversals append ledger entry, reason, evidence, actor and approval.


## 11 / Commercial pricing master

All amounts INR or equivalent service credits (1 credit = INR 1 service value); taxes separately disclosed. Rates are launch configuration, not market-validated. Version by partner, service, year, effective date and agreement. Never retroactively alter a charged transaction.


| Service | Launch rate / rule |
| --- | --- |
| College / guide standard qualified lead | 500 credits |
| High-intent lead | 1,000 credits |
| Exclusive / priority exclusive | 1,500 / 2,000 credits |
| Student-selected guide | 2,000 credits proposed |
| Guide free quota | 10 standard leads/month; launch pilot 3 active months |
| Guide registration | Free; no payout |
| College onboarding | One-time fee: amount not confirmed; admin config, no automatic charge until approved |
| Founding 100+ direct admission | Zero direct service charge to college / zero commission during agreed founding term |
| Standard college direct admission | INR 500–1,000; default 750 proposed |
| Standard college admission commission | 5–10% of admission fee only; default 7.5% proposed |
| Dedicated guide | Custom college/department agreement; lead/admission/hybrid/package |
| Student guide request / counselling | Free |
| Student direct platform fee | INR 15, disclosed at checkout |
| Own external student activation | 500 credits |
| AARVETHU-sourced / College Partner external activation | 500 credits once, borne by Guide or College Partner (never student; supersedes the free-lead clause; ADR-0003) |
| Learning registration / listing | Free |
| Learning standard / high / exclusive | 100 / 250 / 500 credits |
| Student-selected learning partner | 500 credits |
| Paid course success fee | 10% of verified net course fee; prior lead fee offset |
| Free course / career applications | Free |
| Career registration / basic listing | Free |
| Career webinar / recruitment campaign | INR 2,500/event / from INR 5,000 |
| Optional guide CRM / team plan | INR 999 / 2,499 monthly; deferred optional |

Standard college direct service fee and commission are separate proposed charges; disclose both in agreement and allow waiver. Do not apply commission where prohibited. Founding term and onboarding amount require explicit owner confirmation.


## 12 / Sponsor campaigns and credit wallet

Central sponsor engine for colleges, guides, learning and career partners; school promotion only if later approved. Use fixed daily rates or the optional college one-credit-per-eligible-click/day mode; never both for the same placement. Target contextual region/discipline/course/year, not behavioural profiles of minors. Sponsored label mandatory; no score or verification boost. Organic listings remain available.


## Proposed campaign rate card

College profile 300/day, regional college placement 500/day, homepage premium 500/day; guide profile 200/day, learning course 200/day, learning partner 300/day, career opportunity 200/day, career company 300/day. Earlier guide weekly package proposals (299 single college, 999 ten, 2,499 fifty, 4,999 up to 200) are optional future packages, not cumulative with daily rates. College/guide rates are newly proposed where no final amount was given.

Campaign create → select placement, dates, audience, creative, budget → reserve credits → moderation → scheduled/live → daily consumption → pause/complete → release unused reservation. Prevent oversell; rotate eligible campaigns fairly; show inventory and no guaranteed clicks. Reject misleading ads, invalid traffic and prohibited targeting. Report impressions, unique clicks, CTR, spend, leads and conversions by campaign; no viewer identity disclosure.


## Credit wallet

Recharge 500/1,000/2,500/5,000/10,000/25,000 via gateway; separate paid/free/promotional/reserved/expired balances. Proposed purchased validity 365 days, monthly free quota expires month-end, promotional 30 days or campaign term, returned paid credits original expiry or minimum 30 days. Remind 30/7/1 days. No transfer, withdrawal or payment of college fees. Unused paid balance refund/expiry requires legal review. Ledger: top-up, reserve, consume, release, reversal, expiry, adjustment; append-only. Revenue recognised when service delivered, not all recharge receipts.


## 13 / Performance, ROI and SLA

College public operational score out of 100: application SLA 25%, lead engagement 15%, comparable conversion 20%, college-caused cancellation reliability 15%, profile engagement 10%, feedback/support 10%, completeness 5%. Normalise by discipline, cohort and season; exclude duplicate/failure cases. Publish after proposed 20 eligible applications and 30 days; otherwise New Partner – Not Yet Rated. No score for self-created listings. Bands 90–100 excellent, 80–89 very good, 70–79 good, 60–69 improvement, below 60 review. Score is platform performance, not academic ranking.

Overall cancellation rate = cancelled originally confirmed admissions / originally confirmed admissions; separately college-caused and student-caused. Penalise college-caused unjustified cancellation, not student choice, eligibility failure or gateway failure. Private financial analytics: net admission collections / acquisition spend, cost per admission, same-cohort conversion, campaign ROAS. True profit ROI requires operating costs; do not label revenue ratio as profit.

Learning score weights: response 25, delivery 25, offer reliability 20, feedback 15, certificate 10, profile 5. Career score: response 25, opportunity accuracy 25, status updates 20, interview/offer reliability 15, feedback 10, profile 5. Never penalise company simply for low selection rate.

SLA = tasks completed within deadline / all eligible due or completed tasks ×100. College application and final confirmation 24h, lead response 12h; dedicated guide acknowledgement 2h, counselling 6h; learning lead 12h, offer/payment/access 24h or scheduled batch; career acknowledgement automatic, review 7 days, interview result 5 working days; support acknowledgement 24h, dispute/external verification initial review 48h. 90+ normal, 80–89 notice, 70–79 monitor, 60–69 review, below 60 consider pause. Track exceptions, clocks, escalations and appeal. No manual score inflation.


## 14 / Confirmed student membership

Existing account changes from Exploring Dashboard to My Campus & Career after verified direct or external admission. Preserve permanent Student ID; activate membership credential and separate public-safe coupon alias linked to it. Student ID may serve as eligibility reference but never as sole authentication. Course-specific redemption token/OTP prevents reuse and impersonation.

Dashboard top: confirmed status, institution, course, batch, admission reference, membership ID, support. Modules: My Admission, Learning Hub, Career Hub, My Benefits, My Certificates, Career Profile, Requests, Notifications, Support. External admissions show evidence-verified status, not an AARVETHU-issued college letter. Admission cancellation triggers eligibility review and stops new claims; preserve already-earned lawful benefits and historical records.

Learning recommendations by degree, department, academic year, interests and skill level. Career profile: resume, skills, portfolio, education, location/work mode, availability and consent. First year foundation, second technical skills, third industry exposure, final year career preparation, alumni continued eligible opportunities. Students can explore companies and opportunities separately. Internship/placement not guaranteed; selection based on talent, eligibility and company decision. No student job application fee.

Benefit request uses authenticated membership and unique request ID. Support manages queries, invalid claims, partner disputes and verification. Guide payment arrears do not block verified student benefits.


## 15 / Learning Partner

Registration: legal/brand name, type/year, website, authorised representative name/designation/mobile/official email, address/state/district/PIN/map, business registration/PAN/GST where applicable, training categories, online/offline/hybrid, languages, capacity, centre photos/GPS where physical, identity/authority proof, accreditation evidence if claimed, sample certificate, offers/free courses, signed agreement. No bank details for direct partner payment model. Super Admin approval; delegated review.


## Course catalogue

Course name/category, syllabus, trainer, demo, prerequisites, eligible degree/branch/year/skill level, duration, batch date/time, language, mode/location, capacity, thumbnail, regular fee, student concession, final fee, offer validity, refund terms, certificate issuer. Moderation before publish. Student Learning Hub lists recommended/free/paid courses, price and savings, details, Request Details, Claim Offer, Enrol. No false certificate or job guarantee.


## Revenue and enrolment

Explicit course enquiry → qualified lead → consented delivery → 100/250/500 credits according to intent/exclusivity. Direct purchase no lead fee. Offer claim token → partner checkout → student pays partner → webhook/API or invoice evidence verified → enrolment → success fee invoice → partner pays AARVETHU → course access/completion/certificate. Success fee 10% net verified paid course value; offset same-course lead fee (additional = max(0, success fee minus lead fee)); no fee for free course. Example INR 7,500 course, 250 lead fee, 750 success fee, additional 500; total 750 before tax. Refunded course adjusts success fee under agreement. Partner handles course refund; support tracks dispute.


## Dashboard

Organisation, courses, offers, leads, enrolments, requests, completion/certificates, sponsor, credits, billing, analytics, reports, KYC/agreement, support. KPIs impressions, views, unique visitors, leads, claims, paid enrolments, revenue, charges, conversion, SLA, score. Download monthly course-wise report; restrict student data to consented assigned records.


## 16 / Career Partner

Mutual value partnership: company provides eligible internships/jobs, mentorship, webinars and industry exposure; AARVETHU provides public brand visibility, website traffic, talent discovery, recruitment management and impact reports. Basic registration, profile, standard opportunities and applications free; premium campaigns/events paid.

Registration: legal/brand name, logo, company type (startup/SME/corporate/MNC/NGO), industry, employee range, HQ/branches, website/careers/LinkedIn, authorised representative and HR name/designation/official email/mobile, incorporation/registration proof, authority proof, preferred degrees/skills, internship paid/unpaid and mode, partnership commitments, logo permission, signed agreement. No bank details. Verify company/domain and moderate listings.

Opportunity form: type (internship/job/apprenticeship/training), title, department, degree/branch/year, skills, location/mode, duration, stipend/salary, vacancies, selection process, deadline, description, resume/portfolio requirements and conditions. Student selects opportunity → eligibility → consented application → company review → shortlist → assessment/interview → selected/not selected → offer → student acceptance → joining verification. Separate career request ID. No guarantee, no recruitment fee charged to student, no KYC/parent details shared.

Dashboard: company profile, opportunities, applications, shortlist, interviews, offers/joining, talent discovery (consented), events, sponsor, credits/billing, impact analytics, reports, agreement, support. Public landing page “Our Career Partners” logo grid → company profile → official website/careers link. Company profile includes description, industry, location, services and opportunities. Student Career Hub offers company and opportunity directories.

Track logo impressions/clicks, profile views/unique visitors, website outbound clicks, careers clicks, opportunity views/saves, applications, interviews and verified selections. UTM source=aarvethu, medium=career_partner, campaign=student_ecosystem, content=placement. Outbound clicks are not verified website sessions; external site analytics only with company integration/consent. Monthly impact report by source, period and campaign.


## 17 / School portal and shared public experience

School portal was mentioned in discussion but no complete school-specific commercial or functional workflow was supplied. The baseline audit does not identify a shipped school portal. Treat the following as proposed minimum scope, not approved existing functionality.

School registration: school name, board/type, official email/mobile, authorised head, address/location, registration/recognition proof, agreement. Admin verifies account, completeness and publishing separately. Dashboard: profile, student guidance resources, consented referral invitations, aggregate referral status, support and reports. Students create their own accounts; school cannot bulk upload or disclose minors without lawful consent. No school access to student KYC, payment or career applications by default. No school charges or commission until approved. If a 24-hour free school status/trial is intended, clarify trigger, duration and benefit before implementation; do not silently apply college SLA to school.

Public site retains college search/compare, guide directory, cutoff predictor, Founding 100+ page, partner tracks, About, How it Works, FAQs, contact, legal and guidelines. Add Learning/Career partner showcase and clear verified vs information listing labels. CMS manages logos, home image, public pages and version history. Anonymous browsing remains free. No public student personal data. Accessibility, mobile responsiveness, localisation (Tamil/English), clear empty/error states and support references required.


## 18 / Admin and support authority

Super Admin command centre: students, institutions, guides/dedicated routing, learning/career/school partners, approvals, KYC, profile completion, course/location masters, lead rules, pricing, agreements, credits, settlements, refunds, sponsors, SLA, performance, reports, CMS, incidents, audit, staff and permissions. View/edit/suspend/archive/restore records; hard deletion restricted to lawful retention process, never financial/audit history. Account approval may occur at any completeness; public visibility and payment gates separate.

Support Admin: assigned cases, account review, moderation, questions/reviews, evidence verification, support tickets, delegated college/learning/career approvals, credit reversals within limit, recommend monetary refund. Guide approval initially Super Admin only; later delegated permission. Dedicated routing and commercial pricing Super Admin only. Monetary refund approval requires finance-authorised permission and separation of duties; Support cannot self-approve beyond delegated limit. No staff can manually inflate score or erase ledger.


## Authority matrix (server enforced)

Student: own profile, consent, application, acceptance, payment, cancellation. Guide: own profile, mapped leads, assigned drafts/evidence, own commercial account. College: own courses/seats, assigned applications, offers/confirmation, own settlement. Learning: own courses/claims/enrolments. Career: own opportunities and consented candidates. School: own profile and consented aggregate referrals. Support: case-scoped access. Super Admin: policy/configuration and audited oversight. Finance: reconciliation, settlement and authorised refunds. No cross-tenant access.

Staff email OTP plus MFA; private entry; session revocation on suspension. Audit actor, role, object, before/after, reason, timestamp, correlation ID; no sensitive payload in logs. Incident dashboard with severity, reference, resolution and notification.


## 19 / Data model, security and automation

Core entities: User, Role, Organisation, Membership, StudentProfile, GuardianConsent, ConsentRecord, Institution, ListingSource, CourseMaster, Programme, SeatInventory, FeeSchedule, GuideMapping, GuideOffer, RoutingRule, CommercialAgreement, Lead, LeadRecipient, Application, AdmissionOffer, Admission, ExternalEvidence, MembershipCredential, BenefitClaim, LearningCourse, Enrolment, CareerOpportunity, CareerRequest, Campaign, AnalyticsEvent, CreditAccount, LedgerEntry, Payment, Settlement, Refund, Invoice, SLAEvent, SupportTicket, AuditEvent, LegalVersion, DocumentAsset. Use immutable IDs, foreign keys, tenant scope, status/version and timestamps.


## API and event contract

Server endpoints for registration/OTP, preferences/consent, catalogue/search, lead qualification/dispatch, wallet/recharge, application/offer/acceptance, payment webhook, external verification, membership, learning claims/enrolment, career requests, campaigns, reporting and admin actions. Events: consent.granted/revoked, lead.delivered, credit.consumed/reversed, application.submitted, offer.accepted, payment.reconciled, admission.verified/cancelled, membership.activated, course.enrolled/refunded, career.status_changed, campaign.daily_consumed, sla.breached. Transactional outbox, retries, dead-letter queue, idempotency keys and audit.

Security: encryption at rest/transit, private signed file URLs, malware scanning, least privilege, rate limits, OTP abuse controls, secure sessions, backup/restore, redaction, data retention/deletion workflow, access logs and consent withdrawal. Never expose raw IDs or personal data in analytics/UTM. Use server clock, UTC storage and IST display; distinguish calendar vs working days. Payment secrets and real OTP never in client. Development mock isolated from production.

Notifications: in-app/email/SMS where configured for verification, lead delivery, low balance, application status, SLA, payment/refund, offer expiry, membership and support. Mobile push deferred until real integration. No fake success when offline or service unavailable.


## 20 / Analytics and downloadable reports

Monthly XLSX reports with date range, academic year, department, status, source and partner filters. Summary plus detail tabs; totals reconcile to ledger; export generation asynchronous with expiring authorised download, audit and masking. No raw lead dumps or KYC export. College confirmed admissions may include necessary student name, scoped reference, course, department, admission date/status, payment/receipt reference and fees; guide report only assigned consented students and verified outcomes.

College tabs: applications, admissions, course/department/seat utilisation, leads, conversions, cancellations by reason, SLA, profile traffic, campaigns, credits, fees collected, locked/settled/refunded amounts, commission and invoices. Guide tabs: leads/free quota, assigned students, counselling, direct/external admissions, activation credits, dedicated payable/paid/outstanding, promotions, SLA and disputes. Learning: course views, leads, claims, enrolments, completion, revenue, success fees, credits/refunds. Career: impressions, unique profile visitors, outbound clicks by source, opportunities, applications, interviews, selections, campaigns, SLA. School: aggregate consented referrals only. Admin: consolidated revenue by service, liabilities, settlements, refunds, partner performance, outstanding invoices and audit.

Event definitions: impression when visible, click on actual action, unique visitor deduped within reporting period, qualified lead only on authorised delivery, conversion only verified outcome. Exclude bots, duplicate events and test data. CTR=clicks/impressions; conversion uses same cohort; no division by zero (show N/A). Separate gross collections, platform earned revenue, taxes, partner settlement liability and refunds. Never treat college fees as platform revenue.


## 21 / Agreement and student terms templates

Draft clauses for legal review before execution. Insert registered AARVETHU contracting entity, address, governing law, dispute forum, tax details, effective date and signatory authority. Do not use as executed legal agreement without review.


## Common partner agreement

The Partner warrants accurate identity, authority, published information and lawful services; agrees to maintain current records, honour approved offers, protect student data, use it only for consented purpose, prohibit resale/unauthorised contact, report verified conversions, cooperate with audit and resolve complaints. AARVETHU provides platform services, not guaranteed admissions, leads, jobs or revenue. Fees, taxes, credit validity, refund eligibility, SLA, commercial schedule and termination are attached and versioned. No misleading claims, discrimination, fraud or prohibited payments. Suspension for breach with review/appeal; termination preserves accrued liabilities and lawful data obligations. Confidentiality, IP/logo permission, security incident notice, liability allocation and dispute resolution subject to counsel.


## Role schedules

Guide: no AARVETHU payout; guide pays agreed lead/activation/admission charges; college letter optional but no false authority; no student impersonation, payment collection or off-platform concealment; submit truthful evidence and report conversions. College: official eligibility, fees, seats, lawful admissions, receipts, settlement/refund obligations, 24h SLA and permitted commissions only. Learning: accurate syllabus/certificate, honour concession, direct payment/refund, report purchases and success fees. Career: truthful roles, no job guarantee or student recruitment fees, fair selection, consented candidate use. School: lawful guardian/student consent, no bulk data misuse; commercial schedule pending.


## Student terms and privacy notice

AARVETHU enables discovery, admission facilitation and eligible partner benefits. Guidance is free; partners may pay for consented qualified enquiries and conversions. Student chooses recipients and may withdraw consent. Direct admission fees and disclosed platform fee apply only at checkout; application cancellation 60% where lawful/eligible, admission refund per applicable institution/regulatory policy, external fees handled by institution. No guaranteed admission, internship or placement. Student retains account control; no sharing passwords/OTP. Explain data categories, purposes, recipients, retention, rights, grievance contact and guardian process. Separate optional marketing and learning/career consents.


## Signature block (each agreement)

Partner legal name: __________________  Registration ID: ______________

Authorised signatory / designation: _________________________________

Commercial schedule/version: __________  Effective date: _____________

Partner signature/date: _____________  AARVETHU signature/date: ______

Upload signed PDF or compliant e-sign; retain hash, version, timestamp and approval. Reaccept material changes; never overwrite signed versions.


## 22 / Delivery plan and acceptance gates

Phase 1: baseline migration, identity/consent, college catalogue, guide/college onboarding, role permissions and master data. Phase 2: lead engine, credit ledger, real gateway, direct application, settlement/refund, evidence verification and dedicated guide billing. Phase 3: membership, learning/career accounts, catalogue, claims and applications. Phase 4: sponsor engine, performance/SLA, Excel reports, support automation and mobile parity. School scope after owner confirmation.


## Mandatory acceptance tests

Public browse and repeated taps never charge; consented delivery charges exactly once; insufficient balance and failed delivery disclose no personal data.

Exclusive routing never leaks to other recipients; dedicated assignment expires/revokes; student choice wins; free quota resets correctly.

Self-created college cannot accept payment or generate admission letter; external evidence approval unlocks benefits; own external student consumes 500 credits once; rejected request releases reserve.

Partner application requires documents/eligibility/seat; 24h breach escalates without auto-confirmation; only one accepted offer; switch/cancellation reconciles fees.

Duplicate gateway webhooks, failed payment, chargeback, partial/full refund and settlement lock reconcile; no guide payout; no unauthorised refund.

Guide cannot log in as student, accept offer, pay/revoke or export KYC; cross-tenant API access denied; suspended account loses access.

Learning lead offset and purchase refund calculate correctly; token cannot be reused; career selection not guaranteed; no student job fee.

Sponsor reservation/release, invalid clicks and anonymous analytics; score unaffected by ads; low-volume partner unrated; monthly Excel totals reconcile.

Legal versions immutable, consent withdrawal effective, staff permissions enforced, audit retained, mobile offline shows no false success; production rejects mock OTP/payment.


## Open decisions and launch blockers

Confirm college onboarding fee, founding term, exact direct fee/commission and whether both apply, sponsor college/guide rates, guide quota pilot, school 24h meaning, credit validity and Support reversal cap. Validate Indian privacy/child consent, consumer/refund, education admission/commission, tax/invoicing and payment settlement requirements with qualified counsel and gateway. No competitor research or live code testing was performed for this revision. The document is a target specification, not evidence of implemented functionality. Owner and engineering sign-off required before production.

Part II / Visual workflow atlas

Read alongside Part I. Each journey specifies the target behaviour, not a claim of live implementation. Screen layouts are functional wireframes; exact visual styling remains a design task. All monetary values are INR unless marked credits.


## V01 / Public discovery


```mermaid
flowchart TD
  N0["Visitor"]
  N1["Home and partner logos"]
  N2["Search or Ask a Guide"]
  N3{"Signed in and consented?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Search catalogue"]
  N3 -->|Yes| Y0
  Y1["Free guidance request"]
  Y0 --> Y1
  X["Sign in and verify before sharing"]
  N3 -. No .-> X
```

Gets / inputs: Search by state, district, discipline, degree, branch, budget, hostel, mode; compare, cutoff, guide directory.

Shows / screen output: Public source, last checked, approval claims, fees, placement evidence, gallery, website; partner badge only for approved partners.

Rules / exception handling: Browse and taps do not create billable leads. Sponsored labels separate. Nonpartner cannot take admission payments.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V02 / Student registration and preferences


```mermaid
flowchart TD
  N0["Name email mobile DOB consent"]
  N1["Google sign-in"]
  N2["Real mobile OTP"]
  N3{"Verified?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Preference questionnaire"]
  N3 -->|Yes| Y0
  Y1["Student dashboard"]
  Y0 --> Y1
  X["Retry or support; no trial OTP"]
  N3 -. No .-> X
```

Gets / inputs: Name, DOB, contact, guardian if needed, state/district, qualification, marks range, discipline, degree, branch, region, budget, hostel, language, timeline, shortlisted colleges.

Shows / screen output: Profile completion, saved preferences, consent history, recommendations, support.

Rules / exception handling: OTP expiry/rate limit; duplicate account recovery; optional preferences can be skipped; no personal data sharing from registration alone.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V03 / Application document vault


```mermaid
flowchart TD
  N0["Select programme"]
  N1["Load required documents"]
  N2["Upload identity address academic proof"]
  N3{"Valid and complete?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Secure storage"]
  N3 -->|Yes| Y0
  Y1["Submit application"]
  Y0 --> Y1
  X["Request correction; no unrestricted access"]
  N3 -. No .-> X
```

Gets / inputs: Identity/name proof (Aadhaar optional or permitted alternative), address proof, school/qualification certificate; marksheets, transfer/community/entrance documents only where required. PDF/JPG/PNG; video only for justified verification.

Shows / screen output: Document type, status, rejection reason, expiry, preview, replace, consent; course-specific checklist.

Rules / exception handling: Scan files; private storage; no bulk KYC export; no mandatory Aadhaar unless lawful; student confirms submission.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V04 / College master and publication


```mermaid
flowchart TD
  N0["Select state district discipline"]
  N1["Find institution ID"]
  N2["Claim or create listing"]
  N3{"Partner compliance verified?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Enable direct admission"]
  N3 -->|Yes| Y0
  Y1["Publish approved profile"]
  Y0 --> Y1
  X["Information listing only; free guidance"]
  N3 -. No .-> X
```

Gets / inputs: Institution legal name, campus, official URL, approvals, affiliation, courses, fees, seats, location, hostel, placement data, photos.

Shows / screen output: Admin can approve account even at 10% completion; profile public status separate; required fields and source provenance.

Rules / exception handling: 36 states/UT master, district mapping, discipline-degree-branch hierarchy; no unverified seats or duplicate college records.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V05 / Intelligent lead qualification


```mermaid
flowchart TD
  N0["Student requests help"]
  N1["Validate consent and intent"]
  N2["Match scope and rate"]
  N3{"Eligible recipient and balance?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Reserve credits"]
  N3 -->|Yes| Y0
  Y1["Deliver once"]
  Y0 --> Y1
  Y2["Consume credits"]
  Y1 --> Y2
  X["No charge; queue or ask student"]
  N3 -. No .-> X
```

Gets / inputs: Course, region, budget, timeline, college interest, verified contact, recipient consent; repeated taps only rank relevance.

Shows / screen output: Masked lead preview, category, charge, request timestamp, recipient, delivery status.

Rules / exception handling: 500/1000/1500/2000 credits; dedupe by request/recipient; no debit on failed delivery; insufficient funds queue or skip; exclusivity respected.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V06 / Dedicated guide routing


```mermaid
flowchart TD
  N0["Admin selects guide"]
  N1["Set district college department and contract"]
  N2["Student requests help"]
  N3{"Matching exclusive guide active?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Deliver to one guide"]
  N3 -->|Yes| Y0
  Y1["Track conversion"]
  Y0 --> Y1
  Y2["Invoice agreed fee"]
  Y1 --> Y2
  X["Hold or consented reassignment"]
  N3 -. No .-> X
```

Gets / inputs: Guide ID, scope, priority, exclusivity, dates, free quota, lead fee, admission fee, agreement version.

Shows / screen output: Guide sees own assignments and payable amount; admin sees routing and conversion audit.

Rules / exception handling: Student-selected guide wins where consent permits; no admin role granted; revoke/expire routing; college sharing separately consented and excluded for globally exclusive lead.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V07 / Guide registration and mapping


```mermaid
flowchart TD
  N0["Register organisation and owner"]
  N1["Upload KYC GPS photo and mapping"]
  N2["Sign agreement"]
  N3{"Admin approves?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Activate guide dashboard"]
  N3 -->|Yes| Y0
  Y1["Configure lead access"]
  Y0 --> Y1
  X["Correction or reject"]
  N3 -. No .-> X
```

Gets / inputs: Owner identity, consultancy name, address, contact, experience, languages, GPS photo with owner, business proof, optional college authorisation. No bank details.

Shows / screen output: KYC status, agreement, mapped colleges, verified offers, guide ID, professional public profile.

Rules / exception handling: Super Admin initially approves; support review only unless delegated. No false college affiliation; mask private contacts; disclose identity appropriately.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V08 / Guide assisted application


```mermaid
flowchart TD
  N0["Student grants limited access"]
  N1["Guide drafts application"]
  N2["Student reviews"]
  N3{"Student approves?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Student submits"]
  N3 -->|Yes| Y0
  Y1["Student pays"]
  Y0 --> Y1
  Y2["College reviews"]
  Y1 --> Y2
  X["Revoke or correct draft"]
  N3 -. No .-> X
```

Gets / inputs: Student ID, consent scope, expiry, selected course, draft fields, requested documents.

Shows / screen output: Assigned draft, missing fields, student approval state, access expiry.

Rules / exception handling: Proposed 7-day revocable access; no OTP/password, payment control, acceptance, cancellation or unrestricted KYC download.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V09 / Partner direct admission


```mermaid
flowchart TD
  N0["Choose partner course"]
  N1["Eligibility and documents"]
  N2["Application payment verified"]
  N3{"College issues offer?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Student accepts"]
  N3 -->|Yes| Y0
  Y1["Admission payment"]
  Y0 --> Y1
  Y2["College confirms"]
  Y1 --> Y2
  Y3["Unlock membership"]
  Y2 --> Y3
  X["Correction rejection or refund review"]
  N3 -. No .-> X
```

Gets / inputs: Course, seat, eligibility, documents, fee schedule, offer expiry, payment references.

Shows / screen output: Application ID, countdown, college response, offer, payment receipt, admission letter after confirmation.

Rules / exception handling: Atomic seat reservation; one accepted offer; close competing offers with notice, not silent fee forfeiture; switch via new application and refund assessment.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V10 / College 24-hour application queue


```mermaid
flowchart TD
  N0["Application submitted"]
  N1["Start timer"]
  N2["Reminders 6 12 20 hours"]
  N3{"Response by 24h?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Record SLA success"]
  N3 -->|Yes| Y0
  Y1["Offer correction or rejection"]
  Y0 --> Y1
  X["Escalate; alternative help at 48h"]
  N3 -. No .-> X
```

Gets / inputs: Application timestamp, eligibility, redacted evidence, assigned reviewer, response status.

Shows / screen output: New, due soon, overdue, correction, offer, rejected tabs; countdown and SLA score.

Rules / exception handling: Proposed reminders at 12h and 20h; 24h escalation; no automatic admission or personal-data unlock. Pause clock only for logged student-dependent correction.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V11 / External nonpartner admission


```mermaid
flowchart TD
  N0["Nonpartner guidance"]
  N1["Student pays institution externally"]
  N2["Guide uploads evidence"]
  N3{"Student and admin verify?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Record external admission"]
  N3 -->|Yes| Y0
  Y1["Activate benefits"]
  Y0 --> Y1
  X["Request evidence; no fabricated receipt"]
  N3 -. No .-> X
```

Gets / inputs: Student ID, college/course/year, fee receipt, enrolment proof, college-issued admission number if available, lead/referral ID.

Shows / screen output: External verification status, evidence checklist, student confirmation, admin reason.

Rules / exception handling: Every external activation costs 500 credits once from the payer's wallet (guide or college), never the student; reject/expire refunds restore each lot slice at `GREATEST(original_expiry, refund_date + 30 days)`; no platform admission letter or external fee refund; stop admission transaction workflow at verification (ADR-0003).

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V12 / Own external student connect


```mermaid
flowchart TD
  N0["Student registers independently"]
  N1["Guide enters student ID and evidence"]
  N2["Reserve 500 credits"]
  N3{"Verified and not duplicate?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Consume credits"]
  N3 -->|Yes| Y0
  Y1["Activate membership"]
  Y0 --> Y1
  X["Release reservation; reject or correct"]
  N3 -. No .-> X
```

Gets / inputs: Independent acquisition declaration, student ID, institution, programme, receipt, enrolment proof.

Shows / screen output: Reserved credits, review status, membership activation, rejection reason.

Rules / exception handling: Duplicate membership prevented; own partnered direct admission free; no charge for tracked AARVETHU external lead.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V13 / Payment and settlement


```mermaid
flowchart TD
  N0["Create order"]
  N1["Gateway checkout"]
  N2["Verify signed webhook"]
  N3{"Payment valid?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Separate fee ledger"]
  N3 -->|Yes| Y0
  Y1["Application T+3 or admission T+5"]
  Y0 --> Y1
  Y2["Check dispute"]
  Y1 --> Y2
  Y3["Release eligible settlement"]
  Y2 --> Y3
  X["Retry or reconcile; no false receipt"]
  N3 -. No .-> X
```

Gets / inputs: Order ID, fee type, tax, platform fee, college merchant ID, gateway reference, settlement date.

Shows / screen output: College payment account: collected, locked, eligible, settled, refunded, commission invoice; separate credit wallet.

Rules / exception handling: Gateway-approved routing only; no informal escrow; hold disputed amounts where permitted; no duplicate webhook settlement; tuition/other fees direct college.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V14 / Student cancellation and refund


```mermaid
flowchart TD
  N0["Student requests cancellation"]
  N1["Read policy and original payment"]
  N2["Review reason"]
  N3{"Eligible refund?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Approve amount"]
  N3 -->|Yes| Y0
  Y1["Gateway refund"]
  Y0 --> Y1
  Y2["Reconcile and notify"]
  Y1 --> Y2
  X["Explain denial and appeal"]
  N3 -. No .-> X
```

Gets / inputs: Application/admission ID, reason, original payment, applicable policy version, college decision.

Shows / screen output: Refund estimate, status, reference, timeline, appeal/support.

Rules / exception handling: Eligible voluntary application refund 60%; admission subject to college/regulatory rules; platform ₹10–15 normally nonrefundable except failure/duplicate/legal requirement; external fees handled by college.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V15 / Credit recharge and validity reversal


```mermaid
flowchart TD
  N0["Select recharge"]
  N1["Gateway verifies payment"]
  N2["Credit ledger entry"]
  N3{"Valid service delivered?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Consume reserved credits"]
  N3 -->|Yes| Y0
  Y1["Show invoice and balance"]
  Y0 --> Y1
  X["Release or reverse eligible credits"]
  N3 -. No .-> X
```

Gets / inputs: Credit source, lot validity, transaction ID, service, amount, original debit, reason.

Shows / screen output: Available/reserved/consumed/expired balances, invoice, reversal history.

Rules / exception handling: 1 credit = ₹1 service value; no cash transfer; free credits restored to original entitlement; support proposed cap 1500; immutable compensating entry.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V16 / Sponsor campaign


```mermaid
flowchart TD
  N0["Choose placement and pricing mode"]
  N1["Set budget and dates"]
  N2["Reserve credits"]
  N3{"Moderation approved?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Publish sponsored label"]
  N3 -->|Yes| Y0
  Y1["Measure valid delivery"]
  Y0 --> Y1
  Y2["Consume and report"]
  Y1 --> Y2
  X["Release unused reservation"]
  N3 -. No .-> X
```

Gets / inputs: Partner, creative, course/college, region, audience, daily cap, rate version, start/end.

Shows / screen output: Impressions, unique clicks, CTR, spend, remaining budget, leads, conversions, invoice.

Rules / exception handling: College proposed 1 credit per eligible unique tap/day; fixed daily campaigns separately configured; invalid clicks excluded; ads never improve performance score.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V17 / Confirmed student dashboard


```mermaid
flowchart TD
  N0["Admission evidence verified"]
  N1["Activate membership"]
  N2["Load degree and year"]
  N3{"Eligible benefits?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Learning hub"]
  N3 -->|Yes| Y0
  Y1["Career hub"]
  Y0 --> Y1
  Y2["Offer claims and requests"]
  Y1 --> Y2
  X["Show eligibility reason and support"]
  N3 -. No .-> X
```

Gets / inputs: Existing student ID, verified institution/programme, batch, skills, interests, optional career profile.

Shows / screen output: Admission documents, membership reference, recommended courses, companies, opportunities, claims, certificates, support.

Rules / exception handling: No new account; permanent ID not authentication; benefits not blocked by guide unpaid invoice; cancellation triggers eligibility review, preserves history.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V18 / Learning partner onboarding and course listing


```mermaid
flowchart TD
  N0["Register training organisation"]
  N1["KYC agreement and verification"]
  N2["Create course syllabus fee offer"]
  N3{"Admin approves?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Publish course"]
  N3 -->|Yes| Y0
  Y1["Show in eligible student hub"]
  Y0 --> Y1
  X["Correct or pause listing"]
  N3 -. No .-> X
```

Gets / inputs: Organisation, representative, website, registration/PAN/GST where applicable, GPS physical centre, training categories, certificate evidence; course syllabus, trainer, duration, mode, language, fees, batch, prerequisites, refund policy.

Shows / screen output: Course preview, offer validity, seats, student concession, moderation status, analytics.

Rules / exception handling: Free registration/listing; verify claims and pricing; no bank details for direct partner payment model.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V19 / Learning enquiry and purchase


```mermaid
flowchart TD
  N0["Student opens course"]
  N1["Request details or claim token"]
  N2["Partner checkout"]
  N3{"Purchase verified?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Record enrolment"]
  N3 -->|Yes| Y0
  Y1["Calculate success fee"]
  Y0 --> Y1
  Y2["Partner pays invoice"]
  Y1 --> Y2
  Y3["Track completion"]
  Y2 --> Y3
  X["Expire token or dispute; no fake purchase"]
  N3 -. No .-> X
```

Gets / inputs: Student consent, course ID, budget, timeline, token, invoice/webhook, refund status.

Shows / screen output: Lead 100/250/500 credits; offer claim, enrolment, course progress, certificate, billing.

Rules / exception handling: 10% proposed success fee; offset prior paid lead charge (max of lead or success fee); free course free; direct partner refunds and success fee adjustment; token single-use.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V20 / Career partner onboarding and branding


```mermaid
flowchart TD
  N0["Company registration"]
  N1["Verify official domain and authority"]
  N2["Sign agreement and logo consent"]
  N3{"Admin approves?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Publish company profile"]
  N3 -->|Yes| Y0
  Y1["Public partner showcase"]
  Y0 --> Y1
  Y2["Enable opportunities"]
  Y1 --> Y2
  X["Correction or reject"]
  N3 -. No .-> X
```

Gets / inputs: Legal name, logo consent, industry, size, location, website/careers/LinkedIn, HR contact, business proof, recruitment preferences.

Shows / screen output: Company description, official links, verified opportunities, public logo showcase.

Rules / exception handling: Free basic listing; no bank details; no guarantee of recruitment; no false partnership or logo use.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V21 / Career opportunity and selection


```mermaid
flowchart TD
  N0["Student selects opportunity"]
  N1["Check eligibility and consent"]
  N2["Submit career request"]
  N3{"Company shortlists?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Interview"]
  N3 -->|Yes| Y0
  Y1["Offer if selected"]
  Y0 --> Y1
  Y2["Student accepts"]
  Y1 --> Y2
  Y3["Verify joining"]
  Y2 --> Y3
  X["Notify not selected; no guarantee"]
  N3 -. No .-> X
```

Gets / inputs: Role, degree/branch/year, skills, location, mode, stipend/salary, duration, vacancies, deadline, resume/portfolio.

Shows / screen output: Career request ID, eligibility, status, interview, offer, joining, support.

Rules / exception handling: No student job fee; no admission KYC shared; selection based on merit; support handles partner requests; student consent for company routing.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V22 / Career impact analytics


```mermaid
flowchart TD
  N0["Logo impression or profile view"]
  N1["Track source and event ID"]
  N2["Outbound website click"]
  N3{"Valid event?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Aggregate unique visitors and clicks"]
  N3 -->|Yes| Y0
  Y1["Company dashboard"]
  Y0 --> Y1
  Y2["Monthly report"]
  Y1 --> Y2
  X["Exclude bots duplicates; no invented website visits"]
  N3 -. No .-> X
```

Gets / inputs: Event ID, partner ID, source placement, campaign, timestamp, pseudonymous visitor, bot/dedupe flags.

Shows / screen output: Impressions, unique visitors, profile views, outbound clicks, CTR, opportunities, applications, interviews, selections.

Rules / exception handling: UTM source=aarvethu; outbound click not verified external visit; external analytics only with integration; no PII in URL.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V23 / Admin verification and escalation


```mermaid
flowchart TD
  N0["Receive review or dispute"]
  N1["Check staff permission"]
  N2["Inspect evidence and policy"]
  N3{"Authorised decision?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Approve or reverse"]
  N3 -->|Yes| Y0
  Y1["Audit and notify"]
  Y0 --> Y1
  X["Escalate to authorised reviewer"]
  N3 -. No .-> X
```

Gets / inputs: Case ID, actor, permission, reason, evidence, before/after, amount, policy version.

Shows / screen output: Queues, SLA, pending approval, audit, refund status, suspension/restore.

Rules / exception handling: No hard deletion of financial/audit records; maker-checker monetary refunds; guide special access only Super Admin; no manual score inflation.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## V24 / School portal – provisional


```mermaid
flowchart TD
  N0["School registration"]
  N1["Verify authority and agreement"]
  N2["Invite student independently"]
  N3{"Consent valid?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Aggregate referral dashboard"]
  N3 -->|Yes| Y0
  Y1["Support and reports"]
  Y0 --> Y1
  X["No student data disclosure"]
  N3 -. No .-> X
```

Gets / inputs: School name, board, address, official contact, head, recognition proof, agreement.

Shows / screen output: Profile, guidance resources, invitations, aggregate referrals, support.

Rules / exception handling: School 24-hour free status and commercial terms unresolved; no charge or minor data sharing until approved.

Acceptance: each transition is authorised server-side; failure preserves prior valid state and shows a recoverable status. Record actor, timestamp and correlation ID.


## Screen blueprint / Student before admission

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  STUDENT BEFORE ADMISSION  \|  Notifications  \|  Account |
| --- |



| Profile 65% | Saved colleges 4 |
| --- | --- |
| Applications 2 | Guidance free |

Navigation: Explore / Compare / Cutoff / My applications / Documents / Support


| College | Course | Application status | Next action |
| --- | --- | --- | --- |
| ABC College | CSE | Under review | View status |
| XYZ College | ECE | Draft | Complete profile |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / College partner

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  COLLEGE PARTNER  \|  Notifications  \|  Account |
| --- |



| Performance 86/100 | SLA 94% |
| --- | --- |
| Credits 12,500 | Locked ₹45,000 |

Navigation: Profile / Courses / Leads / Applications / Admissions / Payments / Sponsors / Reports


| Queue | Count | Action | Deadline |
| --- | --- | --- | --- |
| New applications | 12 | Review | 24h |
| Overdue | 2 | Escalate | Now |
| Confirmed | 25 | Export | Monthly |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / Student guide

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  STUDENT GUIDE  \|  Notifications  \|  Account |
| --- |



| Assigned leads 120 | Admissions 32 |
| --- | --- |
| Payable ₹160,000 | Outstanding ₹35,000 |

Navigation: My colleges / Offers / Leads / Assist / External / Student Connect / Billing / Reports


| Student ref | Course | Status | Action |
| --- | --- | --- | --- |
| STU-241 | CSE | Counselling | Contact in portal |
| STU-242 | ECE | Evidence pending | Upload proof |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / Confirmed student

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  CONFIRMED STUDENT  \|  Notifications  \|  Account |
| --- |



| Admission confirmed | Membership active |
| --- | --- |
| Learning offers | Career profile 65% |

Navigation: My campus / Learning / Career / Benefits / Certificates / Support


| Recommended | Partner | Eligibility | Action |
| --- | --- | --- | --- |
| Python course | Learning partner | CSE | Claim offer |
| Internship | Career partner | Skills required | View eligibility |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / Learning partner

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  LEARNING PARTNER  \|  Notifications  \|  Account |
| --- |



| Courses 24 | Leads 180 |
| --- | --- |
| Enrolments 64 | SLA 94% |

Navigation: Courses / Offers / Leads / Claims / Enrolments / Certificates / Sponsors / Billing / Reports


| Course | Views | Leads | Enrolments |
| --- | --- | --- | --- |
| Python | 420 | 18 | 6 |
| Communication | 300 | 12 | 4 |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / Career partner

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  CAREER PARTNER  \|  Notifications  \|  Account |
| --- |



| Impressions 45,200 | Profile views 6,840 |
| --- | --- |
| Website clicks 1,250 | Applications 186 |

Navigation: Company / Opportunities / Candidates / Interviews / Impact / Sponsors / Reports


| Source | Outbound clicks | Metric | Action |
| --- | --- | --- | --- |
| Landing page | 625 | Clicks | View report |
| Career hub | 375 | Clicks | View report |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## Screen blueprint / Super Admin / Support

Illustrative values only. Editable functional layout, not a production screenshot.


| AARVETHU  \|  SUPER ADMIN / SUPPORT  \|  Notifications  \|  Account |
| --- |



| Pending approvals | SLA breaches |
| --- | --- |
| Refund queue | Outstanding invoices |

Navigation: Users / Partners / Routing / Pricing / Finance / Support / CMS / Audit


| Case | Owner | Status | Action |
| --- | --- | --- | --- |
| External evidence | Support | Review | Verify |
| Credit dispute | Support | Pending | Reverse if authorised |
| Settlement | Finance | Locked | Reconcile |

Screen behaviour: filter by academic year/date/status where applicable; open a scoped detail view; show loading, empty, error and permission-denied states; confirm destructive or financial actions; refresh from authoritative backend. Export only authorised fields.

Access: the logged-in role sees its own records and assigned cases only. Financial amounts, private documents and personal details are never exposed through public profile analytics.


## V25 / Public search and compare

```mermaid
flowchart TD
  N0["Home search"]
  N1["Filter state district discipline budget"]
  N2["Open results"]
  N3{"Partner listing?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["View fees and courses"]
  N3 -->|Yes| Y0
  Y1["Apply or save compare"]
  Y0 --> Y1
  X["Information listing; guidance only"]
  N3 -. No .-> X
```

**Gets:** Filters, official sources, sponsored flags, saved IDs.

**Shows:** Search cards, compare up to four, cutoff only where recorded.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V26 / College profile editing

```mermaid
flowchart TD
  N0["Open profile card"]
  N1["Edit campus hostel facilities recruiters gallery"]
  N2["Validate evidence"]
  N3{"Save valid?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Save one card"]
  N3 -->|Yes| Y0
  Y1["Recalculate completeness"]
  Y0 --> Y1
  Y2["Review publication"]
  Y1 --> Y2
  X["Show inline errors; retain prior version"]
  N3 -. No .-> X
```

**Gets:** Profile fields, source URLs, approval status.

**Shows:** One Save per card; completion and publishing independent.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V27 / Seat and offer control

```mermaid
flowchart TD
  N0["College selects programme year category"]
  N1["Set sanctioned seats and fees"]
  N2["Review applicant"]
  N3{"Seat and eligibility available?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Reserve seat atomically"]
  N3 -->|Yes| Y0
  Y1["Issue dated offer"]
  Y0 --> Y1
  Y2["Release on expiry"]
  Y1 --> Y2
  X["No offer; explain reason"]
  N3 -. No .-> X
```

**Gets:** Intake, reserved seats, eligibility, fee policy.

**Shows:** Available seats, offers, expiry and audit.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V28 / College settlement detail

```mermaid
flowchart TD
  N0["Verified payment"]
  N1["Classify application or admission"]
  N2["Lock T+3 or T+5"]
  N3{"Eligible and no dispute?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Gateway release"]
  N3 -->|Yes| Y0
  Y1["Bank reconciliation"]
  Y0 --> Y1
  Y2["Settlement reference"]
  Y1 --> Y2
  X["Hold disputed amount if permitted"]
  N3 -. No .-> X
```

**Gets:** Merchant ID, fee components, refund and settlement IDs.

**Shows:** Collected locked eligible settled refunded balances.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V29 / Guide commission collection

```mermaid
flowchart TD
  N0["Verified admission"]
  N1["Resolve versioned college department agreement"]
  N2["Calculate payable"]
  N3{"Invoice valid?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Issue payment link"]
  N3 -->|Yes| Y0
  Y1["Verify payment"]
  Y0 --> Y1
  Y2["Update outstanding and receipt"]
  Y1 --> Y2
  X["Review disputed invoice; no student benefit block"]
  N3 -. No .-> X
```

**Gets:** Guide ID, attribution, rate, evidence, invoice.

**Shows:** Payable paid outstanding; payout zero.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V30 / Learning success fee adjustment

```mermaid
flowchart TD
  N0["Verified paid enrolment"]
  N1["Read net course fee and agreement"]
  N2["Calculate 10 percent proposed fee"]
  N3{"Prior lead charge adjustable?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Subtract eligible lead charge up to fee"]
  N3 -->|Yes| Y0
  Y1["Invoice remaining amount"]
  Y0 --> Y1
  X["Invoice full success fee under agreement"]
  N3 -. No .-> X
```

**Gets:** Course order, lead ledger, discount, refund, tax.

**Shows:** Partner payable and reconciliation.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V31 / Performance score

```mermaid
flowchart TD
  N0["Aggregate eligible events"]
  N1["Calculate SLA conversion cancellation engagement"]
  N2["Normalise by cohort"]
  N3{"Enough verified activity?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Apply versioned weights"]
  N3 -->|Yes| Y0
  Y1["Publish operational score"]
  Y0 --> Y1
  Y2["Store history"]
  Y1 --> Y2
  X["New partner not yet rated"]
  N3 -. No .-> X
```

**Gets:** Eligible counts, benchmarks, score rules.

**Shows:** Public score; private financial ROI; no sponsor boost.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V32 / Monthly export

```mermaid
flowchart TD
  N0["Choose role and month"]
  N1["Select report"]
  N2["Check row and field permissions"]
  N3{"Authorised?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Generate XLSX"]
  N3 -->|Yes| Y0
  Y1["Log export"]
  Y0 --> Y1
  Y2["Download"]
  Y1 --> Y2
  X["Deny and audit"]
  N3 -. No .-> X
```

**Gets:** Month, role, filters, authorised rows.

**Shows:** Report status, totals, file; no bulk KYC.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V33 / Support incident

```mermaid
flowchart TD
  N0["User reports issue"]
  N1["Generate reference and redact logs"]
  N2["Assign support"]
  N3{"Within delegated authority?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Resolve and notify"]
  N3 -->|Yes| Y0
  Y1["Record audit"]
  Y0 --> Y1
  X["Escalate finance or super admin"]
  N3 -. No .-> X
```

**Gets:** Incident severity, actor, evidence, permissions.

**Shows:** Ticket timeline and reference.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V34 / CMS and master changes

```mermaid
flowchart TD
  N0["Admin opens CMS or master"]
  N1["Edit draft or retire record"]
  N2["Validate version and dependencies"]
  N3{"Valid and authorised?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Publish new version"]
  N3 -->|Yes| Y0
  Y1["Invalidate cache"]
  Y0 --> Y1
  Y2["Audit"]
  Y1 --> Y2
  X["Reject duplicate version or in-use deletion"]
  N3 -. No .-> X
```

**Gets:** Page versions, course IDs, logo links, weights.

**Shows:** Preview, history, dependency counts.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V35 / Mobile continuity

```mermaid
flowchart TD
  N0["Open student app"]
  N1["Check connection and session"]
  N2["Fetch shared backend"]
  N3{"Online and verified?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Show home search compare applications profile"]
  N3 -->|Yes| Y0
  Y1["Sync changes"]
  Y0 --> Y1
  X["Offline banner or login; no fake success"]
  N3 -. No .-> X
```

**Gets:** Session, network, same student records.

**Shows:** In-app alerts, chat, feature availability.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V36 / Student offer switching

```mermaid
flowchart TD
  N0["Student accepts offer"]
  N1["Hold competing offers"]
  N2["Review fee and cancellation terms"]
  N3{"Final admission confirmed?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Close competing applications with notice"]
  N3 -->|Yes| Y0
  Y1["Assess eligible refunds"]
  Y0 --> Y1
  X["Release hold or switch with consent"]
  N3 -. No .-> X
```

**Gets:** Application cohort, offer, payment, refund policy.

**Shows:** Accepted offer, competing status and refund estimate.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V37 / Career website attribution

```mermaid
flowchart TD
  N0["Public or student company card"]
  N1["Click tracked redirect"]
  N2["Validate event and destination"]
  N3{"Valid click?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Record source and UTM"]
  N3 -->|Yes| Y0
  Y1["Open official website"]
  Y0 --> Y1
  Y2["Aggregate report"]
  Y1 --> Y2
  X["Exclude bot or invalid URL"]
  N3 -. No .-> X
```

**Gets:** Partner ID, event ID, source, timestamp.

**Shows:** Outbound clicks; actual sessions only with integration.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V38 / Course refund

```mermaid
flowchart TD
  N0["Student raises course refund"]
  N1["Partner checks purchase and policy"]
  N2["Verify refund evidence"]
  N3{"Refund confirmed?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Adjust success fee and invoice"]
  N3 -->|Yes| Y0
  Y1["Update enrolment and notify"]
  Y0 --> Y1
  X["Escalate dispute; no false refund"]
  N3 -. No .-> X
```

**Gets:** Course payment, policy, refund proof.

**Shows:** Refund status, fee adjustment, support.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## V39 / Partner dashboard access

```mermaid
flowchart TD
  N0["Partner signs in with email OTP"]
  N1["Check membership and role"]
  N2["Load own organisation"]
  N3{"Active permission?"}
  N0 --> N1
  N1 --> N2
  N2 --> N3
  Y0["Show own dashboard and reports"]
  N3 -->|Yes| Y0
  Y1["Enable permitted actions"]
  Y0 --> Y1
  X["Deny or show pending verification"]
  N3 -. No .-> X
```

**Gets:** Role, organisation, KYC, scope.

**Shows:** Own records only; no cross-partner access.

**Acceptance:** normal and exception paths tested; server enforces role, state and idempotency; record actor, time and reason.


## Baseline traceability and implementation status

The original PDF describes repository-derived behaviour, not a live test. The following maps its journeys to the target specification; all changes are untested.

| Original IDs | Target coverage | Migration |
|---|---|---|
| P1–P7 | V01, V25, V34, V37 | Retain public discovery, compare, cutoff, guide directory, legal and contact |
| I1–I6 | V02, V39 | Retain identity and private staff doors; remove trial OTP |
| S1–S7 | V02–V03, V08–V09, V17, V25, V36 | Retain dashboard, saves, tracking, chat; replace paid guidance |
| G1–G5 | V05–V08, V11–V12, V15, V29 | Replace escrow and phone reveal with consented delivery |
| C1–C11 | V04, V09–V10, V13, V16, V26–V28, V31–V32 | Extend existing console, growth, reviews, questions and analytics |
| A1–A8 | V23, V31–V34 | Retain CMS, masters, score rules, incidents, audit, people |
| U1–U2 | V23, V33 | Extend support moderation and delegated disputes |
| M1–M11 | V35 and student journeys | Shared backend; no fake live success; push and iOS pending |
| X1–X4 | V05, V09, V13–V16, V33 | Replace legacy credits and practice payments; preserve incident reporting |

## Release gates

No real payment launch until provider confirms linked merchant routing, locking, settlement, refunds and reconciliation. No production launch with trial OTP or sample payment receipts. Validate regulatory admission rules, taxes, child consent, retention and contracts. Confirm school scope, founding benefits, standard college processing versus commission, exact platform fee trigger, credit expiry, learning pricing and score thresholds. Test all flows on web and student mobile; no live code inspection or runtime verification was performed for this revision.
