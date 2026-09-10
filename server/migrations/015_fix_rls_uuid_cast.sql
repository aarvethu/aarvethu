 -- 015_fix_rls_uuid_cast.sql
 -- CRITICAL fix: policies cast current_setting(...)::uuid. Once any request sets
 -- app.current_user_id / app.current_college_id (SET LOCAL), Postgres keeps the
 -- placeholder DEFINED at session level as '' after the transaction ends. On a
 -- reused pooled connection, ''::uuid raises 22P02 and breaks every query on
 -- the table (e.g. anonymous catalog read after a college-context request).
 -- Fix: wrap every uuid cast in NULLIF(..., '') so '' -> NULL (no match).
 --
 -- This migration DROPS ALL policies in the 6 schemas and recreates them with
 -- the corrected expressions (mirrors 011_rls_policies.sql exactly, which now
 -- carries the same NULLIF expressions). Idempotent: safe to re-run.
 
 -- Drop every existing policy first (covers renamed/removed policies too).
 DO $$
 DECLARE rec RECORD;
 BEGIN
     FOR rec IN
         SELECT schemaname, tablename, policyname
         FROM pg_policies
         WHERE schemaname IN ('platform','catalog','student','admissions','engagement','system')
     LOOP
         EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', rec.policyname, rec.schemaname, rec.tablename);
     END LOOP;
 END $$;
 
 
 -- 011_rls_policies.sql
 -- db-schema.md §11: Row-Level Security policies
 -- The Go server sets session context before each query:
 --   SET LOCAL app.current_user_id = '<uuid>';
 --   SET LOCAL app.current_user_email = '<email>';
 --   SET LOCAL app.current_user_role = '<role>';
 --   SET LOCAL app.current_college_id = '<uuid>';
 
 -- ═══ 11.1 Platform — Users ═══
 ALTER TABLE platform.users ENABLE ROW LEVEL SECURITY;
 
 -- Auth endpoints (login/register) need to look up users by email without
 -- an authenticated session. This policy allows reading a single row by exact
 -- email match — the service layer uses this only for the credential check.
 DROP POLICY IF EXISTS users_auth_lookup ON platform.users;
 CREATE POLICY users_auth_lookup ON platform.users
   FOR SELECT USING (
     email = current_setting('app.auth_email', true)
   );
 
 DROP POLICY IF EXISTS users_self ON platform.users;
 CREATE POLICY users_self ON platform.users
   FOR SELECT USING (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
 DROP POLICY IF EXISTS users_admin ON platform.users;
 CREATE POLICY users_admin ON platform.users
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.2 Catalog — Colleges ═══
 ALTER TABLE catalog.colleges ENABLE ROW LEVEL SECURITY;
 ALTER TABLE catalog.colleges FORCE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS colleges_public_read ON catalog.colleges;
 CREATE POLICY colleges_public_read ON catalog.colleges
   FOR SELECT USING (partner_status = 'verified');
 DROP POLICY IF EXISTS colleges_own ON catalog.colleges;
 CREATE POLICY colleges_own ON catalog.colleges
   FOR ALL USING (id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS colleges_admin ON catalog.colleges;
 CREATE POLICY colleges_admin ON catalog.colleges
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 -- ═══ 11.3 Catalog — Extension Tables (college-scoped) ═══
 ALTER TABLE catalog.college_legal ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS legal_college ON catalog.college_legal;
 CREATE POLICY legal_college ON catalog.college_legal
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS legal_admin ON catalog.college_legal;
 CREATE POLICY legal_admin ON catalog.college_legal
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_representative ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS rep_college ON catalog.college_representative;
 CREATE POLICY rep_college ON catalog.college_representative
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS rep_admin ON catalog.college_representative;
 CREATE POLICY rep_admin ON catalog.college_representative
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 
 ALTER TABLE catalog.college_bank_details ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS bank_admin_only ON catalog.college_bank_details;
 CREATE POLICY bank_admin_only ON catalog.college_bank_details
   FOR ALL USING (current_setting('app.current_user_role', true) = 'admin');
 DROP POLICY IF EXISTS bank_college_manage ON catalog.college_bank_details;
 CREATE POLICY bank_college_manage ON catalog.college_bank_details
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid)
   WITH CHECK (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 
 ALTER TABLE catalog.college_infra ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS infra_college ON catalog.college_infra;
 CREATE POLICY infra_college ON catalog.college_infra
   FOR ALL USING (college_id = NULLIF(current_setting('app.current_college_id', true), '')::uuid);
 DROP POLICY IF EXISTS infra_admin ON catalog.college_infra;
 CREATE POLICY infra_admin ON catalog.college_infra
   FOR ALL USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));
 

(Showing lines 1-100 of 415. Use offset=101 to continue.)