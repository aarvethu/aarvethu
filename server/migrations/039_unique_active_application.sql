-- 039_unique_active_application.sql
-- ARCHITECTURE.md §14 application creation: one active application per
-- student/course, enforced at the database boundary under concurrent requests.
-- Terminal outcomes may reapply; offer_unavailable is terminal-closed.

ALTER TABLE admissions.applications
    DROP CONSTRAINT IF EXISTS uk_apps_student_college_course;

CREATE UNIQUE INDEX uq_apps_active
    ON admissions.applications (student_email, college_id, course_id)
    WHERE status NOT IN ('rejected', 'withdrawn', 'offer_unavailable');
