-- 128_v4_external_admission_credit_kinds.sql
-- Approved external-admission workflow (decisions A-2, 2026-12-20): the
-- credit-ledger kinds used by the 500-credit admission charge.
--
-- PostgreSQL cannot use a new enum label inside the transaction that adds it,
-- so the labels live here and crm.fn_submit_external_admission /
-- crm.fn_review_external_admission (129) use them. Append-only and idempotent.

ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'admission_reserve';
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'admission_capture';
ALTER TYPE crm_wallet_kind ADD VALUE IF NOT EXISTS 'admission_release';
