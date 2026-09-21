-- 040_guide_role.sql
-- Consultant Platform master plan, Phase 1: add the Student Guide principal.
-- Guide staff authenticate with email/password; crm-scoped data and RLS arrive
-- in the following CRM migrations.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'guide' AFTER 'student';
