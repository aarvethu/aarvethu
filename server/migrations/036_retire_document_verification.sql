-- Retire the document-verification funnel stage without rewriting append-only history.
-- The enum value remains because historical application_timeline rows may use it.
UPDATE admissions.applications
SET status = 'under_review'
WHERE status = 'document_verification';

INSERT INTO admissions.application_timeline
  (application_id, status, note, actor_email, actor_role)
SELECT id, 'under_review', 'Document verification stage retired — application returned to review', 'system@migrate', 'admin'
FROM admissions.applications
WHERE status = 'under_review'
  AND EXISTS (
    SELECT 1
    FROM admissions.application_timeline t
    WHERE t.application_id = admissions.applications.id
      AND t.status = 'document_verification'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM admissions.application_timeline t
    WHERE t.application_id = admissions.applications.id
      AND t.note = 'Document verification stage retired — application returned to review'
  );
