 -- 004_platform.sql
 -- db-schema.md §4: platform.users, platform.sessions
 
 -- ═══ platform.users ═══
 CREATE TABLE platform.users (
     id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
     email           CITEXT      NOT NULL,
     password_hash   TEXT        NOT NULL,
     role            user_role   NOT NULL,
     name            TEXT        NOT NULL,
     mobile          TEXT        CHECK (mobile ~ '^[6-9]\d{9}$'),
     student_id      TEXT        UNIQUE,
     college_id      UUID,
     suspended       BOOLEAN     NOT NULL DEFAULT false,
     suspend_reason  TEXT,
     created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
     deleted_at      TIMESTAMPTZ,
     CONSTRAINT uk_users_email UNIQUE (email),
     CONSTRAINT ck_users_role_college CHECK (
         (role = 'college' AND college_id IS NOT NULL) OR (role != 'college')
     ),
     CONSTRAINT ck_users_role_student_id CHECK (
         (role = 'student' AND student_id IS NOT NULL) OR (role != 'student')
     ),
     CONSTRAINT ck_users_email CHECK (email ~ '^[^@]+@[^@]+\.[^@]+$')
 );
 
 -- ═══ platform.sessions ═══
 CREATE TABLE platform.sessions (
     id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
     user_id     UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
     token_hash  TEXT        NOT NULL UNIQUE,
     ip_address  INET,
     user_agent  TEXT,
     expires_at  TIMESTAMPTZ NOT NULL,
     created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
     revoked_at  TIMESTAMPTZ,
     CONSTRAINT ck_sessions_expiry CHECK (expires_at > created_at)
 );

(End of file - total 40 lines)