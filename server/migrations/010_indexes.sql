-- 010_indexes.sql — performance indexes across all domains.
-- Reconstructed exactly from the live aarvethu database schema (pg_dump).

-- ═══ platform.users ═══
CREATE INDEX idx_users_role ON platform.users USING btree (role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_college_id ON platform.users USING btree (college_id) WHERE college_id IS NOT NULL;

-- ═══ catalog.colleges ═══
CREATE INDEX idx_colleges_city ON catalog.colleges USING btree (city);
CREATE INDEX idx_colleges_state ON catalog.colleges USING btree (state);
CREATE INDEX idx_colleges_ownership ON catalog.colleges USING btree (ownership);
CREATE INDEX idx_colleges_score ON catalog.colleges USING btree (score DESC);
CREATE INDEX idx_colleges_status ON catalog.colleges USING btree (partner_status) WHERE deleted_at IS NULL;
CREATE INDEX idx_colleges_sponsored ON catalog.colleges USING btree (sponsored) WHERE sponsored = true;
CREATE INDEX idx_colleges_min_tuition ON catalog.colleges USING btree (min_tuition) WHERE partner_status = 'verified'::public.college_status AND deleted_at IS NULL;
CREATE INDEX idx_colleges_pending ON catalog.colleges USING btree (partner_status) WHERE partner_status = ANY (ARRAY['submitted'::public.college_status, 'under_verification'::public.college_status]);
CREATE INDEX idx_colleges_search ON catalog.colleges USING btree (state, ownership, institution_type) WHERE partner_status = 'verified'::public.college_status AND deleted_at IS NULL;

-- ═══ catalog.courses ═══
CREATE INDEX idx_courses_college ON catalog.courses USING btree (college_id);
CREATE INDEX idx_courses_admission_open ON catalog.courses USING btree (admission_open) WHERE admission_open = true;

-- ═══ catalog.reviews ═══
CREATE INDEX idx_reviews_college ON catalog.reviews USING btree (college_id);
CREATE INDEX idx_reviews_student ON catalog.reviews USING btree (student_email);
CREATE INDEX idx_reviews_status ON catalog.reviews USING btree (status);

-- ═══ catalog.college_food_menu ═══
-- NOTE: catalog.college_profile_views is created in migration 021, which also
-- creates its indexes (uq_college_viewer_day, idx_college_views_college) with
-- IF NOT EXISTS. Those indexes were historically duplicated here, but doing so
-- breaks fresh/--reset runs because the table does not exist at migration 010.
CREATE INDEX idx_food_menu_college ON catalog.college_food_menu USING btree (college_id);

-- ═══ admissions.applications ═══
CREATE INDEX idx_apps_college ON admissions.applications USING btree (college_id);
CREATE INDEX idx_apps_student ON admissions.applications USING btree (student_id);
CREATE INDEX idx_apps_status ON admissions.applications USING btree (status);
CREATE INDEX idx_apps_status_college ON admissions.applications USING btree (college_id, status);

-- ═══ admissions.application_documents / drafts / payments / refunds / timeline ═══
CREATE INDEX idx_docs_app ON admissions.application_documents USING btree (application_id);
CREATE INDEX idx_drafts_college ON admissions.application_drafts USING btree (college_id);
CREATE INDEX idx_drafts_student ON admissions.application_drafts USING btree (student_email);
CREATE INDEX idx_payments_app ON admissions.payments USING btree (application_id);
CREATE INDEX idx_payments_txn ON admissions.payments USING btree (txn_id);
CREATE INDEX idx_refunds_app ON admissions.refund_requests USING btree (application_id);
CREATE INDEX idx_timeline_app ON admissions.application_timeline USING btree (application_id);

-- ═══ engagement.chats / chat_messages / notifications / questions / support_tickets ═══
CREATE INDEX idx_chats_college ON engagement.chats USING btree (college_id);
CREATE INDEX idx_chats_student ON engagement.chats USING btree (student_email);
CREATE INDEX idx_chat_messages_chat ON engagement.chat_messages USING btree (chat_id);
CREATE INDEX idx_chat_messages_chat_created ON engagement.chat_messages USING btree (chat_id, created_at);
CREATE INDEX idx_notif_user ON engagement.notifications USING btree (user_email);
CREATE INDEX idx_notif_user_unread ON engagement.notifications USING btree (user_email) WHERE read = false;
CREATE INDEX idx_qresponses_question ON engagement.question_responses USING btree (question_id);
CREATE INDEX idx_tickets_user ON engagement.support_tickets USING btree (user_email);

-- ═══ system.audit_log / reference_districts / terms_documents ═══
CREATE INDEX idx_audit_user ON system.audit_log USING btree (user_email);
CREATE INDEX idx_audit_created ON system.audit_log USING btree (created_at DESC);
CREATE INDEX idx_districts_state ON system.reference_districts USING btree (state_name);
CREATE INDEX idx_terms_doc_type ON system.terms_documents USING btree (doc_type);
CREATE UNIQUE INDEX idx_terms_current ON system.terms_documents USING btree (doc_type) WHERE is_current = true;
