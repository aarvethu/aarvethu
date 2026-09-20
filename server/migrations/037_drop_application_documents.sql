-- Remove the application-document feature and its access policies.
-- The admissions application, timeline, payment, refund, and draft tables remain.
DROP TABLE IF EXISTS admissions.application_documents CASCADE;
DROP TYPE IF EXISTS document_status;
