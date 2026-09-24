-- 050_guidance_lead_enums.sql
-- Guidance-as-lead marketplace (user-directed, 2026-09-24): honest ledger
-- labels for the two new credit movements and the new acquisition lifecycle
-- state. Split from 051 because PostgreSQL cannot use a value added to an enum
-- in the same transaction that adds it ("New enum values must be committed
-- before they can be used"), and each migration file runs as one transaction.

-- AARVETHU Credits ledger: 500 opening grant + paid student-contact unlock.
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'signup_bonus';
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'contact_unlock';

-- Guidance lifecycle: requested -> acquired -> completed (+ cancelled).
ALTER TYPE crm_guidance_status ADD VALUE IF NOT EXISTS 'acquired';
