-- 116_sponsor_campaign_enums.sql
-- Sponsor campaign engine (V16): two new AARVETHU Credits ledger kinds.
-- Split from 117 for the same reason as 056: PostgreSQL cannot use an enum
-- value in the same transaction that adds it.
--
-- sponsor_reserve: the campaign budget is taken from the shared college wallet
--                  when the campaign is created (reserved, not yet spent).
-- sponsor_release: any unspent reserved budget is returned to the wallet when
--                  the campaign is rejected, cancelled or completes.

ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'sponsor_reserve';
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'sponsor_release';
