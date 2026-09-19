-- 035_refresh_user_lookup.sql
-- The access JWT is intentionally expired when /auth/refresh runs, so the
-- request has no app.current_user_id RLS context. After the refresh-token hash
-- resolves to a live platform.sessions row, the service sets
-- app.refresh_user_id transaction-locally and may read only that user.

DROP POLICY IF EXISTS users_refresh_lookup ON platform.users;
CREATE POLICY users_refresh_lookup ON platform.users
  FOR SELECT USING (
    id = NULLIF(current_setting('app.refresh_user_id', true), '')::uuid
  );
