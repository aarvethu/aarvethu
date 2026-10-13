-- 084_site_page_contact_publish.sql
-- Publish the Contact & Grievances page added to `legal_doc_type` by 083, and
-- seed the structured company profile the page renders (user-directed
-- 2026-10-13).
--
-- 083 adds the enum label but must insert nothing: PostgreSQL refuses to use a
-- new enum label inside the transaction that added it. This file runs after 083
-- has committed and writes:
--   1. the current `contact` document row, so /contact renders a versioned body
--      instead of 404-ing on an empty enum; and
--   2. the `company_profile` key in system.app_config, the structured facts
--      (legal/trading name, registered office, support + grievance + refund
--      mailboxes, phone, hours) the /contact cards read before the rich body.
--
-- ═══ Idempotency and the production override ═══
-- Both inserts are guarded rather than ON CONFLICT:
--   · the document row uses `WHERE NOT EXISTS (... doc_type = 'contact' AND
--     is_current)`, exactly like 082. Re-running is a no-op, and a deployment
--     that has already published its own counsel-reviewed copy through the
--     admin console keeps it. This migration is the *floor* that guarantees the
--     URL exists, never an overwrite of the authoritative text.
--   · the app_config row uses `ON CONFLICT (key) DO NOTHING` so an operator who
--     has already edited the profile from the console keeps their values.
--
-- RLS: 013_rls_force.sql FORCEs both system.terms_documents and
-- system.app_config, and on Neon there is no superuser, so FORCE binds even the
-- table owner — an insert would silently match zero policies. FORCE is toggled
-- off for exactly these inserts and re-applied before the file ends, the same
-- window 052/074/082 use. No policy and no existing row is touched.
--
-- Traceability: /contact (operator + Grievance Officer disclosure)
--   (docs/client-web-architecture.md §6.1bf, docs/server-architecture.md §5.10,
--    docs/db-schema.md §3).

ALTER TABLE system.terms_documents NO FORCE ROW LEVEL SECURITY;
ALTER TABLE system.app_config NO FORCE ROW LEVEL SECURITY;

-- ═══ 1. Contact & Grievances — the editable body ═══
-- The structured facts above the body are in company_profile (below); this text
-- is the prose a visitor reads after the cards, and is the part the Word-like
-- canvas edits. Written in the legacy `## Heading` plain-text form so it renders
-- through the existing path on a database that has not yet been edited.
INSERT INTO system.terms_documents (doc_type, version, effective_date, content, published_by, is_current)
SELECT 'contact', '1.0', '2026-10-13', $doc$Contact & Grievances

AARVETHU is operated by Garden Greens Private Limited. This page tells you who to contact, who is accountable for a grievance, and how long each answer takes. It is published so that a student, a parent or a college can hold us to it.

## Reach support first

For an application, a fee, a refund or anything that is not yet a formal complaint, use the support mailbox or phone number shown above. This is the fastest route to a human.

A support query raised from your account or this page is acknowledged within 1 working day and resolved within 7 working days.

## Raise a formal grievance

A grievance is a complaint about AARVETHU itself — how we handled your data, how we handled your money, or how we treated you. You do not have to use support first, and you do not need our permission to escalate.

Write to the Grievance Officer at the address shown above. Tell us what happened, when it happened, and how we can reach you. We verify your identity before we act, so that nobody can raise a matter in your name.

We acknowledge a grievance within 2 working days and resolve most within 30 days. If a matter needs longer, we tell you why in writing and keep you informed.

## Our escalation ladder

If the Grievance Officer has not resolved your grievance, it passes to the Head of Data Protection at the same address, and then to the Managing Director, who is the final internal escalation. Every step is recorded so the complaint cannot go silent.

## Where to go if we still do not resolve it

You are not bound by our internal ladder. Depending on what went wrong you may complain to:

- The Data Protection Board of India, for a grievance about your personal data.
- The National Consumer Helpline, for a consumer complaint about a college, a fee or a refund.
- The Department of Consumer Affairs, for a consumer dispute that remains unresolved.

## Our service commitments

- Support queries: acknowledged within 1 working day, resolved within 7 working days.
- Refund and cancellation requests: acknowledged within 2 working days, decided within 15 working days.
- Data requests and grievances: acknowledged within 2 working days, answered within 30 days.

The full commitments are published in our Service Levels & Timelines and our Privacy Notice.

This page describes a platform template provided for this build. It has not been reviewed by a lawyer and is not legal advice; production use should have it reviewed by qualified counsel.$doc$, 'superadmin@aarvethu.com', true
WHERE NOT EXISTS (
    SELECT 1 FROM system.terms_documents WHERE doc_type = 'contact' AND is_current
);

-- ═══ 2. Company profile — the structured contact facts ═══
-- The single stored source for the values the /contact cards and structured
-- form render. client/web/src/lib/company.ts remains as documented fallback
-- defaults when this key is absent, so the page never renders blank.
INSERT INTO system.app_config (key, value, description) VALUES
    ('company_profile', '{
        "legal_name": "Garden Greens Private Limited",
        "trading_name": "AARVETHU",
        "registered_office": "Ramanathapuram, Tamil Nadu, India",
        "support_email": "support.gardengreens.official@gmail.com",
        "support_phone": "8825454486",
        "support_hours": "Monday to Saturday, 10:00–19:00 IST",
        "grievance_designation": "Grievance Officer",
        "grievance_email": "grievance@aarvethu.com",
        "refund_email": "refund@aarvethu.com",
        "grievance_ack_days": "2 working days",
        "grievance_resolve_days": "30 days"
    }'::jsonb, 'Operator identity + support/grievance contacts shown on /contact')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE system.app_config FORCE ROW LEVEL SECURITY;
ALTER TABLE system.terms_documents FORCE ROW LEVEL SECURITY;