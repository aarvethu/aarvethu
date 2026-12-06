-- 110_v4_student_preference_questionnaire.sql
-- V4.0 Batch 1: the student "Preferences" questionnaire expands from four
-- free-text asks to the fields the guide/admissions workflows filter on
-- (admission year, qualification, marks, entrance exam + score, preferred
-- discipline and district, transport need). Append-only: adds columns and
-- backfills nothing — every new column is nullable with an empty-string COALESCE
-- in the read path, so existing rows keep working.
--
-- Routing: plain ALTER TABLE / COMMENT on student.student_preferences.
-- Run through the owner pool (needsSuperuser) per §3.10.

ALTER TABLE student.student_preferences
  ADD COLUMN IF NOT EXISTS discipline     TEXT,
  ADD COLUMN IF NOT EXISTS admission_year SMALLINT,
  ADD COLUMN IF NOT EXISTS qualification  TEXT,
  ADD COLUMN IF NOT EXISTS marks          NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS entrance_exam  TEXT,
  ADD COLUMN IF NOT EXISTS entrance_score NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS district       TEXT,
  ADD COLUMN IF NOT EXISTS transport      TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_preferences_admission_year_chk') THEN
    ALTER TABLE student.student_preferences
      ADD CONSTRAINT student_preferences_admission_year_chk
      CHECK (admission_year IS NULL OR admission_year BETWEEN 2000 AND 2100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_preferences_marks_chk') THEN
    ALTER TABLE student.student_preferences
      ADD CONSTRAINT student_preferences_marks_chk
      CHECK (marks IS NULL OR (marks >= 0 AND marks <= 100));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_preferences_entrance_score_chk') THEN
    ALTER TABLE student.student_preferences
      ADD CONSTRAINT student_preferences_entrance_score_chk
      CHECK (entrance_score IS NULL OR entrance_score >= 0);
  END IF;
END $$;

COMMENT ON COLUMN student.student_preferences.discipline IS
  'Preferred catalog.course_definitions.discipline (migration 109); the parent of degree.';
COMMENT ON COLUMN student.student_preferences.admission_year IS
  'Intended admission year; drives lead routing by intake.';
COMMENT ON COLUMN student.student_preferences.qualification IS
  'Highest completed qualification (12th, Diploma, UG, PG).';
COMMENT ON COLUMN student.student_preferences.marks IS
  'Last qualifying exam percentage (0-100).';
COMMENT ON COLUMN student.student_preferences.entrance_exam IS
  'Entrance exam name (JEE, NEET, KCET, …) if any.';
COMMENT ON COLUMN student.student_preferences.entrance_score IS
  'Entrance exam score / rank as entered; the exam owns its own scale.';
COMMENT ON COLUMN student.student_preferences.district IS
  'Preferred district within the preferred states.';
COMMENT ON COLUMN student.student_preferences.transport IS
  'Transport need (Required, Not required, No preference).';
