-- 155_v4_mapping_table_grants.sql
-- 152 created crm.guide_mapping_courses and crm.unlisted_college_requests and
-- enabled RLS, but never granted the app role access. Grant the DML the
-- policies already scope (RLS stays the enforcement layer).

GRANT SELECT, INSERT, UPDATE ON crm.unlisted_college_requests TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON crm.guide_mapping_courses TO aarvethu_app;
GRANT SELECT, INSERT, UPDATE ON crm.guide_college_mappings TO aarvethu_app;
