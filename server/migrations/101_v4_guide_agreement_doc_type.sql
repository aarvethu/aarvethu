-- 101_v4_guide_agreement_doc_type.sql
-- Register the guide partner agreement as a published legal document
-- (V4.0 §07 guide onboarding; user-directed 2026-12-05).
--
-- Until now the guide agreement lived as an in-code constant
-- (guide.GuideAgreementVersion / GuideAgreementSummary), so a wording change
-- needed a server release and the Site Pages console could not publish it.
-- 101 adds the enum label; 102 publishes the floor v1.0 row — they are two
-- files because PostgreSQL refuses to use a new enum label in the transaction
-- that added it (the 081/082 pattern).
--
-- The acceptance row keeps the exact document it agreed to, so a later
-- republication can never rewrite consent: crm.guide_agreements gains a
-- nullable legal_version_id (NULL only for the in-code fallback version that
-- predates 102, which is why it is not NOT NULL and not backfilled).
--
-- No existing row is touched and no policy is changed: system.terms_documents
-- already carries terms_public (public read of is_current = true), which is the
-- policy the guide portal reads through.

ALTER TYPE legal_doc_type ADD VALUE IF NOT EXISTS 'guide_partner_agreement';

-- system.terms_documents is keyed by the (doc_type, version) pair in 009, so
-- its id has no unique constraint a foreign key can reference yet. Add one
-- (idempotent, non-partial) before pointing the acceptance row at it.
CREATE UNIQUE INDEX IF NOT EXISTS uq_terms_documents_id
    ON system.terms_documents (id);

ALTER TABLE crm.guide_agreements
    ADD COLUMN IF NOT EXISTS legal_version_id UUID REFERENCES system.terms_documents (id);

CREATE INDEX IF NOT EXISTS idx_guide_agreements_legal_version
    ON crm.guide_agreements (legal_version_id);
