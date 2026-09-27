-- 060_growth_tier_enums.sql
-- College growth tier matrix (user-directed plan 2026-09-27): one new AARVETHU
-- Credits ledger kind. Split from 061 because PostgreSQL cannot use a value
-- added to an enum in the same transaction that adds it ("New enum values must
-- be committed before they can be used"), and each migration file runs as one
-- transaction. Same rationale as 050_guidance_lead_enums.sql /
-- 056_sponsor_enums.sql.

-- Milestone credits granted when a college reaches (or pays to skip to) a
-- growth tier. The grant is written by catalog.fn_record_growth_unlock, which is
-- defined in 061.
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'growth_bonus';
