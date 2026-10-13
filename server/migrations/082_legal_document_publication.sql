-- 082_legal_document_publication.sql
-- Publish the three documents added to `legal_doc_type` by 081
-- (user-directed 2026-10-13).
--
-- 081 adds the labels but must insert nothing: PostgreSQL refuses to use a new
-- enum label inside the transaction that added it. This file runs after 081 has
-- committed and writes the current rows, so /privacy, /fees and /support-sla
-- render real, versioned content instead of 404-ing on an empty enum.
--
-- ═══ Idempotency and the production override ═══
-- Each insert is guarded by `WHERE NOT EXISTS (... doc_type = X AND is_current)`
-- rather than ON CONFLICT. That is deliberate on two counts:
--   1. Re-running the file is a no-op.
--   2. A deployment that has already published its own counsel-reviewed copy
--      through the admin console keeps it. This migration is the *floor* that
--      guarantees a URL exists, never an overwrite of the authoritative text.
-- The two partial unique indexes on the table (uk_terms_doc_version and
-- idx_terms_current) are both respected by construction.
--
-- RLS: 013_rls_force.sql FORCEs system.terms_documents, and on Neon there is no
-- superuser, so FORCE binds even the table owner — an insert would silently
-- match zero policies. FORCE is toggled off for exactly this insert and
-- re-applied before the file ends, the same window 074 uses for its FORCE-RLS
-- seeds. No policy and no existing row is touched.
--
-- Traceability: /privacy (DPDP Act 2023 §5) · /fees (E-Commerce Rules 2020)
-- · /support-sla (service timelines)
-- (docs/client-web-architecture.md §6.1bf, docs/server-architecture.md §5.10).

ALTER TABLE system.terms_documents NO FORCE ROW LEVEL SECURITY;

-- ═══ 1. Privacy Notice — DPDP Act, 2023 §5 ═══
-- A statutory notice, not a governance policy: it is the external disclosure
-- given to a Data Principal, and every §5 item is answered in the text below —
-- the Data Fiduciary, the data categories with their purpose, the lawful basis
-- per category, where the data lives and for how long, the four principal
-- rights, the Grievance Officer with response timelines, the escalation to the
-- Data Protection Board, and the Eighth-Schedule language choice.
INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
SELECT 'privacy', '1.0', '2026-10-13', $doc$AARVETHU Privacy Notice

Effective Date: 13/10/2026
Version: 1.0
Operated by: Garden Greens Private Limited ("AARVETHU", "we", "us")
Contact: support.gardengreens.official@gmail.com · 8825454486

This notice is given under the Digital Personal Data Protection Act, 2023 ("DPDP Act") and explains what personal data AARVETHU collects, why we collect it, how long we keep it, and the rights you have over it. It applies to students, parents and guardians, colleges, consultants who guide students ("Guides"), and to any visitor who creates an account, applies to a college, or contacts us.

## 1. Who is responsible for your data

Garden Greens Private Limited is the Data Fiduciary for the personal data described in this notice. We determine the purpose and means of processing it. Our Grievance Officer and the Data Protection Board escalation path are in section 7.

## 2. What we collect, and why

We collect only what a stated purpose requires. Each category below is listed with the purpose it serves.

Account and identity data (email address; your name and verified identifier when you sign in with Google): to create and identify your account, to send one-time codes or complete Google sign-in, and to let you sign back in. Without it we cannot have an account for you.

Mobile number: to verify that you are the person who owns the account and to protect accounts from one-time-code abuse. It is verified by a one-time code before it is used for anything else.

Academic and application data (courses you are interested in, marks, preferences, the applications you submit, documents you upload, and each application's status history): to assess your applications with the colleges you apply to and to show you where each application stands.

Communication data (messages you send to a college through the platform, questions you post, support tickets): to relay your message to the college and to answer you. Colleges do not receive your account contact details through these channels.

Payment records (fee type, amount, status, and the receipt of a transaction): to process a payment, to produce an itemised receipt, and to resolve a refund or a duplicate charge. In this build payments run through a sandbox gateway and no real money moves; AARVETHU does not store raw card details under any circumstances.

Device and network information (browser type, and an approximate region derived from your IP address): to detect bots, automated abuse and one-time-code abuse. A privacy-preserving device signal is hashed in your browser and stored only as a truncated, non-reversible value; it cannot be turned back into a device identifier.

Business and registration data (institution name, official email, representative details, bank and tax records) from colleges that register on the platform: to verify the institution, to run its console, and to pay it the fees its applicants pay.

Contact and website data you choose to give us (enquiries, partnership requests, or an "Ask a Guide" request made before you register): to respond to you and, where you asked for it, to connect you with a Guide.

## 3. The lawful basis for each use

Where we rely on your consent, you may withdraw it at any time (section 6) and we stop the processing it covered, without affecting processing we already carried out lawfully.

Consent: sending you a one-time code, marking an email as verified, and — where you asked for it — connecting you with a Guide.

Performance of a contract: operating your account, saving your profile, processing your applications, and issuing receipts and refunds, because these are the terms on which you use AARVETHU.

Compliance with a legal obligation: retaining an audit trail of privileged actions, and producing records where a competent authority lawfully requires them.

Legitimate interests, balanced against your interests: securing the platform against fraud and abuse, improving search and discovery, and understanding aggregate usage. We do not use your data for advertising, and we do not sell it.

## 4. Who we share it with, and who we do not

We share your data only with the college you apply to, and only what that application needs: the academic and application data you submitted, your status with them, and a masked contact detail. A college never receives your account identity, your full mobile number, or another student's data. Every college is identified to you by a college-scoped student code, and no API returns your account record to another college.

We share nothing with data brokers, advertising networks, or advertising platforms.

Our service providers — hosting, database, email delivery, and a professional guide marketplace — process data only on our instructions and only for the purpose above. Our email provider delivers a one-time code to the address you gave us.

We may disclose data where a competent authority lawfully requires it, and we will tell you unless the law forbids us to.

## 5. Where your data is stored, and for how long

Your data is stored on servers located in India.

We keep it for as long as your account is open, and for as long afterwards as we need it for the purposes above: to answer a genuine dispute about an admission or a refund, and to meet a legal retention requirement. An audit record of a privileged action is retained for a limited period under our retention policy and then deleted by an automated job; a row is never edited in place.

If you ask us to delete your account, we delete or anonymise your personal data once we have no outstanding reason to keep it, and we will tell you if any specific record must be retained.

## 6. Your rights

You have the right to:

Access: ask what personal data we hold about you, and get a copy of it.
Correction: ask us to correct data that is inaccurate or incomplete.
Erasure: ask us to delete your data when we no longer have a lawful reason to keep it.
Withdrawal of consent: withdraw consent you gave at any time, and ask us to stop the processing it covered. Withdrawal does not affect processing already carried out.
Grievance redress: complain to us and get a response (section 7).
Nomination: nominate someone to exercise your rights on your behalf if you are unable to.

How to exercise a right: write to the Grievance Officer at grievance@aarvethu.com with the word "Data Request" in the subject line, or call 8825454486. Tell us which right you are exercising and enough detail for us to find your record. We verify the request with you before we act, so that nobody can exercise your rights in your name. We do not charge for a request. We will acknowledge within 2 working days and respond within 30 days of receiving it, or explain in writing why it needs longer.

## 7. Grievance Officer and escalation

Grievance Officer: grievance@aarvethu.com

Raise a grievance by email or by post to the registered office address on our Contact page. We will acknowledge within 2 working days, resolve most grievances within 30 days, and keep you informed in writing. Our escalation ladder is: Grievance Officer, then the designated supervisor for data protection at the same address, then the Managing Director.

If your grievance is not resolved to your satisfaction, you may complain to the Data Protection Board of India. The Board's grievance redressal details are published at https://www.dpb.gov.in.

## 8. Language

This notice is published in English. A translation into any language listed in the Eighth Schedule to the Constitution of India is available on request, free of charge, by writing to the Grievance Officer. We will also provide a translation in the language you used to contact us if we can.

## 9. Children

AARVETHU is intended for users aged 18 and above. We do not knowingly collect personal data from anyone under 18. If you believe a child has given us personal data, write to grievance@aarvethu.com and we will delete it.

## 10. Cookies and similar technologies

We use a session cookie to keep you signed in and a security cookie to detect automated abuse. We do not use advertising cookies, and we do not sell or share data through them.

## 11. Changes to this notice

If we change this notice we will publish the new version on this page with a new version number and effective date. The version number and effective date are shown at the top of this page, and the version in force when you applied is recorded against your payment and your applications.

This notice describes a platform template provided for this build. It has not been reviewed by a lawyer and is not legal advice; production use should have it reviewed by qualified counsel.$doc$, 'superadmin@aarvethu.com', true
WHERE NOT EXISTS (
    SELECT 1 FROM system.terms_documents WHERE doc_type = 'privacy' AND is_current
);

-- ═══ 2. Fee & charges transparency ═══
-- Consumer Protection (E-Commerce) Rules 2020 expect a buyer to know what they
-- are paying for and to whom, before payment. Until this row there was no public
-- page separating a college's fee from a platform fee, or stating that in this
-- build no money moves at all.
INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
SELECT 'fee_schedule', '1.0', '2026-10-13', $doc$AARVETHU Fee & Charges Schedule

Effective Date: 13/10/2026
Version: 1.0
Operated by: Garden Greens Private Limited

This page states exactly what you pay, to whom you pay it, and when. It is published before any payment step, so you can read it before you commit.

## 1. Read this first: this build collects no real money

Every payment in AARVETHU runs through a built-in sandbox gateway. No real money is transferred and no card or bank account is charged. A payment returns an itemised receipt carrying a mock transaction reference. Nothing on this page is a live price quotation, and the timelines on it describe the workflow, not a bank settlement.

## 2. Who charges what

A college fee is charged by the college, for that college. A platform fee is charged by AARVETHU, for the service of running the marketplace. They are itemised separately on every receipt and are never bundled into a single figure we do not break down.

Application fee: set by each college and paid to that college when you submit an application to it. Each college's fee is shown before you apply.
Admission fee: set by each college and paid to that college when you accept an offer and confirm your seat. The listed admission fee is charged as listed and is credited to the college in full.
AARVETHU platform or service fee: charged by AARVETHU only where one is applied, and only where it is shown as its own line before you pay. If a step shows no platform fee, there is none.

## 3. Where the admission fee goes

The admission fee you pay is credited to the college in full. AARVETHU does not retain a cut of it.

## 4. AARVETHU Credits

AARVETHU Credits are an in-platform balance used to pay for guidance, not money. Credits cannot be withdrawn, transferred, or redeemed for cash, and buying them involves no real payment in this build.

Every student receives 500 free credits when the account is opened. Credits cannot be bought by a student at any point.
A Guide buys credits with the same sandbox gateway in order to take up a guidance request, at a cost of 100 credits per request.
Revealing a registered student's contact number to a Guide costs a further 100 credits, once per request.
When a guidance request is completed, the credits held for it are paid out to the Guide. If it is cancelled, they are returned to the student.
A college buys credits only for sponsored placement. Sponsored colleges are always labelled "Sponsored" wherever their card appears, and sponsorship never affects the AARVETHU Score.

## 5. Refund windows

Full detail is in our Refund Policy. In summary, before you pay:

Application fee: 70% is refundable if you secure admission elsewhere and the remaining applications are no longer proceeding; 50% is refundable if you cancel an eligible application before any offer is made. Application fees are non-refundable once an offer is issued and accepted, except for a confirmed duplicate payment or a technical error.
Admission fee: each college sets its own cancellation window — commonly 3, 7 or 14 days from the date of payment — and the window that applies to you is shown to you before you pay. A request made after that window has closed is generally not eligible.
Platform fee and gateway charges: non-refundable once a transaction has processed, except for a confirmed technical error or duplicate charge.

## 6. Refunds are paid to the original payment method

Every eligible refund is returned to the method you paid with. We do not issue cash refunds, and we do not convert a refund into platform credits unless you ask for that.

## 7. Sponsored placement, disclosed

Where a college has bought a sponsored placement, its card is labelled "Sponsored" and it may appear first in search and in recommendations. A college can pay to be seen; it cannot pay for rank, and it cannot pay to remove a deduction from the AARVETHU Score.

This schedule is a platform template provided for this build. It has not been independently benchmarked against a specific current circular or other regulatory requirement, and does not constitute legal advice; production use should have it reviewed by qualified counsel.$doc$, 'superadmin@aarvethu.com', true
WHERE NOT EXISTS (
    SELECT 1 FROM system.terms_documents WHERE doc_type = 'fee_schedule' AND is_current
);

-- ═══ 3. Service levels and timelines ═══
-- The `app.sla` field has always existed on a college's review record inside the
-- console, but nothing committed to it publicly. These are the timelines a
-- visitor can hold us to.
INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
SELECT 'service_levels', '1.0', '2026-10-13', $doc$AARVETHU Service Levels & Timelines

Effective Date: 13/10/2026
Version: 1.0
Operated by: Garden Greens Private Limited

These are our commitments, published so you know what to expect and what to hold us to. Each one is a target we work to, measured in working days.

## 1. College review of your application

A college sets its own review time, and it shows on the college's public profile before you apply. Where a college has not published one, AARVETHU's default commitment is to have the application moved out of "submitted" within 15 working days of submission.

Once a college asks you for a correction, the clock is with you: an application stays open until you respond. An application that is not actioned by the student for 30 days is treated as withdrawn.

## 2. Your application status

Every application moves through a visible timeline: submitted, under review, then one of shortlisted, correction required, or rejected. You are notified at each step. Nothing happens to your application silently.

## 3. Our support response times

A general support query raised from your account or our Contact page: acknowledged within 1 working day, resolved within 7 working days.
A refund or cancellation request: acknowledged within 2 working days, decided within 15 working days of receiving the request, because the decision belongs to the college that holds your fee.
A privacy or data request: acknowledged within 2 working days, answered within 30 days — see our Privacy Notice.
A grievance: acknowledged within 2 working days, resolved within 30 days — see our Privacy Notice and Contact page.

## 4. Refunds

An approved refund is processed within 7–14 working days of approval, and the credit reaches your original payment method. If a payment fails, or you are charged twice for the same fee, tell us and we reverse it once the gateway confirms; if it is not reversed within 3 working days, we escalate it.

## 5. Corrections and appeals

If you believe a decision is wrong, write to us from the email on your account. We put it to the college that made the decision, and we come back to you within 15 working days with either a revised outcome or a written reason for the original one.

## 6. If we miss a target

If we miss a target in section 3 or 4, tell us. We log the miss, tell you what went wrong, and escalate it inside AARVETHU. We do not automatically pay compensation; what we commit to is the correction and the explanation.

## 7. About these numbers

These timelines describe the workflow this build implements, and the payment and credit steps run through a sandbox gateway in which no real money moves. They are not a settlement commitment by any bank or payment provider.

This is a platform template provided for this build. It has not been reviewed by a lawyer and is not legal advice; production use should have it reviewed by qualified counsel.$doc$, 'superadmin@aarvethu.com', true
WHERE NOT EXISTS (
    SELECT 1 FROM system.terms_documents WHERE doc_type = 'service_levels' AND is_current
);

ALTER TABLE system.terms_documents FORCE ROW LEVEL SECURITY;