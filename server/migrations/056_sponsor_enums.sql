-- 056_sponsor_enums.sql
-- Sponsored college placement (user-directed plan 2026-09-25): two new
-- AARVETHU Credits ledger kinds. Split from 057 because PostgreSQL cannot use a
-- value added to an enum in the same transaction that adds it ("New enum values
-- must be committed before they can be used"), and each migration file runs as
-- one transaction. Same rationale as 050_guidance_lead_enums.sql.

-- Sponsorship top-up (credits added on the sponsor console) and the per-click
-- billing debit on the college's shared wallet.
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'sponsor_topup';
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'sponsor_click';
