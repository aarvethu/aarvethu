 -- 005_catalog.sql
 -- db-schema.md §5: colleges + 12 extension tables + courses + fees + reviews
 
 -- ═══ catalog.colleges ═══
 CREATE TABLE catalog.colleges (
     id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     name                  TEXT            NOT NULL,
     short_name            TEXT,
     college_code          TEXT            NOT NULL,
     institution_type      TEXT            NOT NULL,
     ownership             ownership_type  NOT NULL,
     state                 TEXT            NOT NULL,
     city                  TEXT            NOT NULL,
     district              TEXT,
     locality              TEXT,
     pin                   TEXT            CHECK (pin = '' OR pin ~ '^\d{6}$'),
     address               TEXT,
     website               TEXT,
     official_email        TEXT,
     official_phone        TEXT,
     alt_phone             TEXT,
     established_year      SMALLINT        CHECK (established_year BETWEEN 1800 AND 2026),
     partner_status        college_status  NOT NULL DEFAULT 'draft',
     rating                NUMERIC(2,1)    NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
     reviews_count        INT             NOT NULL DEFAULT 0 CHECK (reviews_count >= 0),
     score                 SMALLINT        NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
     sponsored             BOOLEAN         NOT NULL DEFAULT false,
     startup_flags         JSONB           NOT NULL DEFAULT '{}'::jsonb,
     career_flags          JSONB           NOT NULL DEFAULT '{}'::jsonb,
     industry_flags        JSONB           NOT NULL DEFAULT '{}'::jsonb,
     panorama_scenes       TEXT[],
     scholarships          TEXT,
     min_tuition           NUMERIC(12,2),
     correction_note      TEXT,
     suspend_reason        TEXT,
     created_at            TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at            TIMESTAMPTZ     NOT NULL DEFAULT now(),
     deleted_at            TIMESTAMPTZ,
     CONSTRAINT uk_colleges_code UNIQUE (college_code)
 );
 
 -- ═══ catalog.college_legal ═══
 CREATE TABLE catalog.college_legal (
     college_id           UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     aishe                TEXT,
     ugc                  TEXT,
     aicte                TEXT,
     naac                 TEXT,
     nba                  TEXT,
     nirf                 TEXT,
     affiliation_number   TEXT,
     validity             TEXT,
     updated_at           TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_representative ═══
 CREATE TABLE catalog.college_representative (
     college_id           UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     name                 TEXT,
     designation          TEXT,
     email                TEXT,
     mobile               TEXT,
     department           TEXT,
     updated_at           TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_bank_details ═══
 CREATE TABLE catalog.college_bank_details (
     college_id           UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     account_name         TEXT,
     account_number       TEXT,
     ifsc                 TEXT,
     updated_at           TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_infra ═══
 CREATE TABLE catalog.college_infra (
     college_id           UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     campus_area          TEXT,
     buildings            SMALLINT,
     classrooms           SMALLINT,
     labs                 SMALLINT,
     library              BOOLEAN         NOT NULL DEFAULT false,
     hostel_boys          BOOLEAN         NOT NULL DEFAULT false,
     hostel_girls         BOOLEAN         NOT NULL DEFAULT false,
     cafeteria            BOOLEAN         NOT NULL DEFAULT false,
     sports               BOOLEAN         NOT NULL DEFAULT false,
     gym                  BOOLEAN         NOT NULL DEFAULT false,
     auditorium           BOOLEAN         NOT NULL DEFAULT false,
     medical              BOOLEAN         NOT NULL DEFAULT false,
     transport            BOOLEAN         NOT NULL DEFAULT false,
     wifi                 BOOLEAN         NOT NULL DEFAULT false,
     accessibility        BOOLEAN         NOT NULL DEFAULT false,
     parking              BOOLEAN         NOT NULL DEFAULT false,
     updated_at           TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.courses ═══
 CREATE TABLE catalog.courses (
     id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     college_id            UUID            NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     course_code           TEXT            NOT NULL,
     name                  TEXT            NOT NULL,
     degree                TEXT            NOT NULL,
     department            TEXT,
     specialization        TEXT,
     duration              TEXT            NOT NULL,
     study_mode            TEXT            NOT NULL,
     eligibility           TEXT,
     exam                  TEXT,
     admission_route       TEXT,
     seats_total           INT             NOT NULL CHECK (seats_total >= 0),
     seats_remaining       INT             NOT NULL CHECK (seats_remaining >= 0),
     seat_status           seat_status     NOT NULL DEFAULT 'information_only',
     admission_open        BOOLEAN         NOT NULL DEFAULT false,
     app_start             DATE,
     app_deadline          DATE,
     course_start          DATE,
     archived              BOOLEAN         NOT NULL DEFAULT false,
     created_at            TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at            TIMESTAMPTZ     NOT NULL DEFAULT now(),
     CONSTRAINT ck_courses_seats CHECK (seats_remaining <= seats_total)
 );
 CREATE INDEX idx_courses_college ON catalog.courses(college_id);
 
 -- ═══ catalog.course_fees ═══
 CREATE TABLE catalog.course_fees (
     course_id             UUID            PRIMARY KEY REFERENCES catalog.courses(id) ON DELETE CASCADE,
     tuition               NUMERIC(12,2)   NOT NULL DEFAULT 0,
     admission             NUMERIC(12,2)   NOT NULL DEFAULT 0,
     exam                  NUMERIC(12,2)   NOT NULL DEFAULT 0,
     hostel                NUMERIC(12,2)   NOT NULL DEFAULT 0,
     mess                  NUMERIC(12,2)   NOT NULL DEFAULT 0,
     other                 NUMERIC(12,2)   NOT NULL DEFAULT 0,
     total                 NUMERIC(12,2)   NOT NULL DEFAULT 0,
     installments          TEXT,
     refund_policy         TEXT,
     scholarship           TEXT,
     updated_at            TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_admission ═══
 CREATE TABLE catalog.college_admission (
     college_id                    UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     eligibility                    TEXT,
     entrance_exam                  TEXT,
     merit_criteria                 TEXT,
     cutoff                         TEXT,
     counselling                    TEXT,
     required_documents             TEXT,
     application_fee                NUMERIC(10,2),
     selection_process              TEXT,
     interview                      TEXT,
     deadline                       DATE,
     refund_cancellation            TEXT,
     admission_cancellation_days   SMALLINT        CHECK (admission_cancellation_days BETWEEN 0 AND 365),
     updated_at                     TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_placement ═══
 CREATE TABLE catalog.college_placement (
     college_id                    UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     percentage                    NUMERIC(5,2)    CHECK (percentage BETWEEN 0 AND 100),
     avg_package                   NUMERIC(12,2),
     median_package                NUMERIC(12,2),
     highest_package               NUMERIC(12,2),
     lowest_package                NUMERIC(12,2),
     students_placed               INT,
     recruiters                    TEXT[]          NOT NULL DEFAULT '{}',
     year                          TEXT,
     training_mock_interviews      BOOLEAN         NOT NULL DEFAULT false,
     training_resume_support       BOOLEAN         NOT NULL DEFAULT false,
     training_aptitude             BOOLEAN         NOT NULL DEFAULT false,
     training_soft_skills          BOOLEAN         NOT NULL DEFAULT false,
     training_industry_interaction BOOLEAN         NOT NULL DEFAULT false,
     updated_at                    TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_hostel ═══
 CREATE TABLE catalog.college_hostel (
     college_id             UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     boys_available         BOOLEAN         NOT NULL DEFAULT false,
     boys_capacity          INT,
     boys_room_types        TEXT[]          NOT NULL DEFAULT '{}',
     girls_available        BOOLEAN         NOT NULL DEFAULT false,
     girls_capacity         INT,
     girls_room_types       TEXT[]          NOT NULL DEFAULT '{}',
     fee                    NUMERIC(12,2),
     deposit                NUMERIC(12,2),
     mess_fee               NUMERIC(12,2),
     electricity            TEXT,
     laundry                BOOLEAN         NOT NULL DEFAULT false,
     amenities              TEXT[]          NOT NULL DEFAULT '{}',
     visitor_rules          TEXT,
     curfew                 TEXT,
     distance_from_academic TEXT,
     last_updated           DATE,
     verification_status    TEXT,
     updated_at             TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_food ═══
 CREATE TABLE catalog.college_food (
     college_id             UUID            PRIMARY KEY REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     options                TEXT[]          NOT NULL DEFAULT '{}',
     last_updated           DATE,
     updated_at             TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 
 -- ═══ catalog.college_food_menu ═══
 CREATE TABLE catalog.college_food_menu (
     id                     UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     college_id             UUID            NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     day                    TEXT            NOT NULL CHECK (day IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
     breakfast              TEXT,
     lunch                  TEXT,
     snacks                 TEXT,
     dinner                 TEXT,
     CONSTRAINT uk_food_menu_college_day UNIQUE (college_id, day)
 );
 CREATE INDEX idx_food_menu_college ON catalog.college_food_menu(college_id);
 
 -- ═══ catalog.reviews ═══
 CREATE TABLE catalog.reviews (
     id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     college_id            UUID            NOT NULL REFERENCES catalog.colleges(id) ON DELETE CASCADE,
     student_email         CITEXT          NOT NULL,
     rating_academics      SMALLINT        NOT NULL CHECK (rating_academics BETWEEN 1 AND 5),
     rating_faculty        SMALLINT        NOT NULL CHECK (rating_faculty BETWEEN 1 AND 5),
     rating_infrastructure SMALLINT        NOT NULL CHECK (rating_infrastructure BETWEEN 1 AND 5),
     rating_hostel         SMALLINT        NOT NULL CHECK (rating_hostel BETWEEN 1 AND 5),
     rating_food           SMALLINT        NOT NULL CHECK (rating_food BETWEEN 1 AND 5),
     rating_placement      SMALLINT        NOT NULL CHECK (rating_placement BETWEEN 1 AND 5),
     rating_campus_life    SMALLINT        NOT NULL CHECK (rating_campus_life BETWEEN 1 AND 5),
     rating_value          SMALLINT        NOT NULL CHECK (rating_value BETWEEN 1 AND 5),
     text                  TEXT,
     status                review_status   NOT NULL DEFAULT 'hidden',
     college_response      TEXT,
     date                  DATE            NOT NULL DEFAULT CURRENT_DATE,
     created_at            TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_reviews_college ON catalog.reviews(college_id);
 CREATE INDEX idx_reviews_student ON catalog.reviews(student_email);
 
 -- Add FK from platform.users.college_id now that catalog.colleges exists
 ALTER TABLE platform.users ADD CONSTRAINT fk_users_college_id
     FOREIGN KEY (college_id) REFERENCES catalog.colleges(id);

(End of file - total 247 lines)