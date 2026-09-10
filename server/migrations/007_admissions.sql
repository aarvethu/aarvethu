 -- 007_admissions.sql
 -- db-schema.md §7: applications, application_documents, application_timeline,
 --   payments, refund_requests, application_drafts
 
 -- ═══ admissions.applications ═══
 CREATE TABLE admissions.applications (
     id                  UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
     app_number          TEXT                NOT NULL,
     student_id          UUID                NOT NULL REFERENCES platform.users(id),
     student_email       CITEXT              NOT NULL,
     college_id          UUID                NOT NULL REFERENCES catalog.colleges(id),
     course_id           UUID                NOT NULL REFERENCES catalog.courses(id),
     status              application_status  NOT NULL DEFAULT 'submitted',
     admission_number    TEXT,
     offer_accepted_at   TIMESTAMPTZ,
     offer_accepted_by   CITEXT,
     created_at          TIMESTAMPTZ         NOT NULL DEFAULT now(),
     updated_at          TIMESTAMPTZ         NOT NULL DEFAULT now(),
     CONSTRAINT uk_apps_number UNIQUE (app_number),
     CONSTRAINT uk_apps_student_college_course UNIQUE (student_id, college_id, course_id),
     CONSTRAINT uk_apps_admission_number UNIQUE (admission_number)
 );
 CREATE INDEX idx_apps_student ON admissions.applications(student_id);
 CREATE INDEX idx_apps_college ON admissions.applications(college_id);
 CREATE INDEX idx_apps_status ON admissions.applications(status);
 CREATE INDEX idx_apps_status_college ON admissions.applications(college_id, status);
 
 -- ═══ admissions.application_documents ═══
 CREATE TABLE admissions.application_documents (
     id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     application_id  UUID            NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
     name            TEXT            NOT NULL,
     status          document_status NOT NULL DEFAULT 'uploaded',
     r2_object_key   TEXT,
     r2_bucket       TEXT,
     digilocker_ref  TEXT,
     content_type    TEXT,
     size_bytes      BIGINT,
     verified_at     TIMESTAMPTZ,
     verified_by     CITEXT,
     created_at      TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_docs_app ON admissions.application_documents(application_id);
 
 -- ═══ admissions.application_timeline ═══
 CREATE TABLE admissions.application_timeline (
     id              UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
     application_id  UUID                NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
     status          application_status  NOT NULL,
     note            TEXT,
     actor_email     CITEXT,
     actor_role      user_role,
     created_at      TIMESTAMPTZ         NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_timeline_app ON admissions.application_timeline(application_id);
 
 -- ═══ admissions.payments ═══
 CREATE TABLE admissions.payments (
     id                      UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     application_id          UUID            NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
     type                    payment_type    NOT NULL,
     amount                  NUMERIC(12,2)   NOT NULL CHECK (amount > 0),
     method                  payment_method  NOT NULL,
     status                  payment_status  NOT NULL DEFAULT 'pending',
     txn_id                  TEXT            NOT NULL UNIQUE,
     consent_terms_version   TEXT,
     consent_refund_version  TEXT,
     consent_accepted_at     TIMESTAMPTZ,
     gateway_ref             TEXT,
     created_at              TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at              TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_payments_app ON admissions.payments(application_id);
 CREATE INDEX idx_payments_txn ON admissions.payments(txn_id);
 
 -- ═══ admissions.refund_requests ═══
 CREATE TABLE admissions.refund_requests (
     id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     application_id  UUID            NOT NULL REFERENCES admissions.applications(id) ON DELETE CASCADE,
     type            refund_type     NOT NULL,
     pct             SMALLINT        CHECK (pct IN (50, 70) OR pct IS NULL),
     amount          NUMERIC(12,2)   NOT NULL CHECK (amount >= 0),
     reason          TEXT            NOT NULL,
     status          refund_status   NOT NULL DEFAULT 'requested',
     decided_by      CITEXT,
     decided_at      TIMESTAMPTZ,
     decision_note   TEXT,
     created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_refunds_app ON admissions.refund_requests(application_id);
 
 -- ═══ admissions.application_drafts ═══
 CREATE TABLE admissions.application_drafts (
     id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     student_email   CITEXT          NOT NULL,
     college_id      UUID            NOT NULL REFERENCES catalog.colleges(id),
     course_id       UUID            NOT NULL REFERENCES catalog.courses(id),
     step            SMALLINT        NOT NULL DEFAULT 0 CHECK (step BETWEEN 0 AND 5),
     form_data       JSONB           NOT NULL DEFAULT '{}'::jsonb,
     updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     CONSTRAINT uk_drafts_key UNIQUE (student_email, college_id, course_id)
 );
 CREATE INDEX idx_drafts_student ON admissions.application_drafts(student_email);
 CREATE INDEX idx_drafts_college ON admissions.application_drafts(college_id);

(End of file - total 106 lines)