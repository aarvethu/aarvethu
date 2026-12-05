-- 102_v4_guide_agreement_publication.sql
-- Publish the guide partner agreement, version 1.0 (V4.0 §07).
--
-- 101 adds the legal_doc_type label; this file runs after that commit and
-- writes the floor row so the guide portal reads its agreement from the
-- database instead of an in-code constant, and the Site Pages console can
-- publish later versions without a server release.
--
-- Text is the same agreement the in-code constant carried (honest guidance,
-- student-data confidentiality, free guidance to students, no seat or rank
-- payments, disclosure of college/consultancy relationships, suspension on
-- breach, no guide commission). Version 1.0 is that text; a wording change
-- ships a NEW version through the console, never an edit of this row.
--
-- One-time alias: guides who accepted 'guide-agreement-2026-12-v1' accepted
-- exactly the text published here, so those rows are moved to 1.0 and linked to
-- the published document. The update is guarded by the old version string, so a
-- re-run is a no-op and no other consent row is touched.
--
-- Insert is guarded by NOT EXISTS (matching 082): a deployment that already
-- published its own reviewed copy keeps it. FORCE RLS is toggled off for
-- exactly these writes and re-applied before the file ends.

ALTER TABLE system.terms_documents NO FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_agreements NO FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_profiles NO FORCE ROW LEVEL SECURITY;

INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
SELECT 'guide_partner_agreement', '1.0', '2026-12-05', $doc$AARVETHU Guide Partner Agreement

Effective Date: 05/12/2026
Version: 1.0
Operated by: Garden Greens Private Limited ("AARVETHU", "we", "us")
Applies to: every person who registers as an AARVETHU Student Guide or Dedicated Guide

By accepting this agreement you confirm that you have read it and that you accept each of the following obligations. Acceptance is recorded against this exact version.

## 1. Honest guidance

You provide accurate, honest college and admission guidance to students. You do not misrepresent a college's approvals, accreditation, fees, seats, placements or admission process, and you correct an inaccuracy you learn of.

## 2. Student data

You keep every student's personal data confidential and use it only for the guidance that student asked you for. You do not sell, forward or reuse it for any other purpose, and you do not contact a student outside AARVETHU about an unrelated service.

## 3. Guidance is free to students

You never charge a student for guidance you provide through AARVETHU. Any arrangement with a college for your own remuneration is between you and that college under a separate agreement to which AARVETHU is not a party.

## 4. No payments for admissions

You never offer, solicit or accept any payment, gift or benefit in exchange for an admission, a seat, a rank or a preference in an admission decision.

## 5. Disclosure of relationships

You disclose every college, consultancy or agency relationship you have, and you do not present such a relationship as independent guidance.

## 6. No commission from AARVETHU

AARVETHU does not pay guide commissions. Where you are a Dedicated Guide, any admission invoice you owe AARVETHU is agreed separately and does not arise from this agreement.

## 7. Suspension

AARVETHU may suspend your account for a breach of this agreement. A suspension is recorded with its reason, and you may ask for a review through Support.

## 8. Versioning

A material change to this agreement is published as a new version. You are asked to accept the new version before you can submit for review again; the version you accepted is kept with the acceptance record.$doc$, 'system:migration-102', true
WHERE NOT EXISTS (
    SELECT 1 FROM system.terms_documents
     WHERE doc_type = 'guide_partner_agreement' AND is_current
);

UPDATE crm.guide_agreements ga
   SET agreement_version = '1.0',
       legal_version_id  = d.id
  FROM system.terms_documents d
 WHERE d.doc_type = 'guide_partner_agreement'
   AND d.is_current
   AND ga.agreement_version = 'guide-agreement-2026-12-v1';

UPDATE crm.guide_profiles
   SET agreement_version = '1.0'
 WHERE agreement_version = 'guide-agreement-2026-12-v1';

ALTER TABLE system.terms_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_agreements FORCE ROW LEVEL SECURITY;
ALTER TABLE crm.guide_profiles FORCE ROW LEVEL SECURITY;
