 -- 006_student.sql
 -- db-schema.md §6: student_profiles, student_personal, student_academic,
 --   student_preferences, saved_colleges, compare_list
 
 -- ═══ student.student_profiles ═══
 CREATE TABLE student.student_profiles (
     user_id                UUID            PRIMARY KEY REFERENCES platform.users(id) ON DELETE CASCADE,
     profile_completion_pct SMALLINT       NOT NULL DEFAULT 0 CHECK (profile_completion_pct BETWEEN 0 AND 100),
     created_at             TIMESTAMPTZ    NOT NULL DEFAULT now(),
     updated_at             TIMESTAMPTZ    NOT NULL DEFAULT now()
 );
 
 -- ═══ student.student_personal ═══
 CREATE TABLE student.student_personal (
     user_id     UUID            PRIMARY KEY REFERENCES student.student_profiles(user_id) ON DELETE CASCADE,
     dob         DATE,
     gender      TEXT,
     address     TEXT,
     state       TEXT,
     district    TEXT,
     city        TEXT,
     pin         TEXT            CHECK (pin = '' OR pin ~ '^\d{6}$'),
     updated_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ student.student_academic ═══
 CREATE TABLE student.student_academic (
     user_id         UUID            PRIMARY KEY REFERENCES student.student_profiles(user_id) ON DELETE CASCADE,
     tenth_pct       NUMERIC(5,2)    CHECK (tenth_pct BETWEEN 0 AND 100),
     tenth_year      SMALLINT,
     twelfth_pct     NUMERIC(5,2)    CHECK (twelfth_pct BETWEEN 0 AND 100),
     twelfth_year    SMALLINT,
     diploma         TEXT,
     degree          TEXT,
     entrance_exam   TEXT,
     marks           TEXT,
     updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ student.student_preferences ═══
 CREATE TABLE student.student_preferences (
     user_id                UUID            PRIMARY KEY REFERENCES student.student_profiles(user_id) ON DELETE CASCADE,
     preferred_college_id   UUID            REFERENCES catalog.colleges(id),
     course                 TEXT,
     stream                 TEXT,
     degree                 TEXT,
     interest_course        TEXT,
     preferred_states       TEXT[]          NOT NULL DEFAULT '{}',
     preferred_cities       TEXT[]          NOT NULL DEFAULT '{}',
     budget                 TEXT,
     hostel                 TEXT,
     placement              TEXT,
     study_mode             TEXT            DEFAULT 'Full-time',
     career_interests       TEXT,
     updated_at             TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ student.saved_colleges ═══

(Showing lines 1-58 of 72. Use offset=59 to continue.)