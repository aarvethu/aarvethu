 -- 012_triggers.sql
 -- db-schema.md §1.5, §7.3, §8.2.5: Append-only audit log, timeline,
 --   min_tuition maintenance, compare max-5, updated_at auto-update
 
 -- ═══ updated_at auto-update (all tables) ═══
 CREATE OR REPLACE FUNCTION fn_set_updated_at()
 RETURNS TRIGGER AS $$
 BEGIN
     NEW.updated_at = now();
     RETURN NEW;
 END;
 $$ LANGUAGE plpgsql;
 
 -- Apply to every table with updated_at
 CREATE TRIGGER tr_users_updated_at BEFORE UPDATE ON platform.users
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 CREATE TRIGGER tr_colleges_updated_at BEFORE UPDATE ON catalog.colleges
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_legal_updated_at BEFORE UPDATE ON catalog.college_legal
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_rep_updated_at BEFORE UPDATE ON catalog.college_representative
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_bank_updated_at BEFORE UPDATE ON catalog.college_bank_details
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_infra_updated_at BEFORE UPDATE ON catalog.college_infra
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_courses_updated_at BEFORE UPDATE ON catalog.courses
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_course_fees_updated_at BEFORE UPDATE ON catalog.course_fees
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_admission_updated_at BEFORE UPDATE ON catalog.college_admission
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_placement_updated_at BEFORE UPDATE ON catalog.college_placement
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_hostel_updated_at BEFORE UPDATE ON catalog.college_hostel
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_college_food_updated_at BEFORE UPDATE ON catalog.college_food
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 CREATE TRIGGER tr_profiles_updated_at BEFORE UPDATE ON student.student_profiles
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_personal_updated_at BEFORE UPDATE ON student.student_personal
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_academic_updated_at BEFORE UPDATE ON student.student_academic
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_preferences_updated_at BEFORE UPDATE ON student.student_preferences
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 CREATE TRIGGER tr_apps_updated_at BEFORE UPDATE ON admissions.applications
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_payments_updated_at BEFORE UPDATE ON admissions.payments
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_refunds_updated_at BEFORE UPDATE ON admissions.refund_requests
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_drafts_updated_at BEFORE UPDATE ON admissions.application_drafts
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 CREATE TRIGGER tr_chats_updated_at BEFORE UPDATE ON engagement.chats
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 CREATE TRIGGER tr_tickets_updated_at BEFORE UPDATE ON engagement.support_tickets
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 CREATE TRIGGER tr_app_config_updated_at BEFORE UPDATE ON system.app_config
     FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
 
 -- ═══ Audit log: append-only (no UPDATE, no DELETE) ═══
 CREATE OR REPLACE FUNCTION fn_prevent_modify()
 RETURNS TRIGGER AS $$
 BEGIN
     RAISE EXCEPTION 'Append-only table: modification not allowed';
 END;
 $$ LANGUAGE plpgsql;
 
 CREATE TRIGGER tr_audit_no_update BEFORE UPDATE ON system.audit_log
     FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
 CREATE TRIGGER tr_audit_no_delete BEFORE DELETE ON system.audit_log
     FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
 
 -- ═══ Application timeline: append-only (no UPDATE) ═══
 CREATE TRIGGER tr_timeline_no_update BEFORE UPDATE ON admissions.application_timeline
     FOR EACH ROW EXECUTE FUNCTION fn_prevent_modify();
 
 -- ═══ min_tuition maintenance ═══
 CREATE OR REPLACE FUNCTION fn_update_min_tuition()
 RETURNS TRIGGER AS $$
 DECLARE
     clg_id UUID;
 BEGIN
     SELECT co.college_id INTO clg_id FROM catalog.courses co
     WHERE co.id = COALESCE(NEW.course_id, OLD.course_id);
     IF clg_id IS NOT NULL THEN
         UPDATE catalog.colleges
         SET min_tuition = (
             SELECT MIN(cf.tuition)
             FROM catalog.course_fees cf
             JOIN catalog.courses co ON co.id = cf.course_id
             WHERE co.college_id = clg_id AND co.archived = false
         )
         WHERE id = clg_id;
     END IF;
     RETURN COALESCE(NEW, OLD);
 END;
 $$ LANGUAGE plpgsql;
 
 CREATE TRIGGER tr_min_tuition_insert AFTER INSERT ON catalog.course_fees
     FOR EACH ROW EXECUTE FUNCTION fn_update_min_tuition();
 CREATE TRIGGER tr_min_tuition_update AFTER UPDATE ON catalog.course_fees
     FOR EACH ROW EXECUTE FUNCTION fn_update_min_tuition();
 CREATE TRIGGER tr_min_tuition_delete AFTER DELETE ON catalog.course_fees
     FOR EACH ROW EXECUTE FUNCTION fn_update_min_tuition();
 
 -- ═══ Compare list: max 5 ═══
 CREATE OR REPLACE FUNCTION fn_compare_max5()
 RETURNS TRIGGER AS $$
 DECLARE
     cnt INT;
 BEGIN
     SELECT count(*) INTO cnt FROM student.compare_list WHERE user_id = NEW.user_id;
     IF cnt >= 5 THEN
         RAISE EXCEPTION 'Compare list maximum is 5 colleges';
     END IF;
     RETURN NEW;
 END;
 $$ LANGUAGE plpgsql;
 
 CREATE TRIGGER tr_compare_max5 BEFORE INSERT ON student.compare_list
     FOR EACH ROW EXECUTE FUNCTION fn_compare_max5();

(End of file - total 128 lines)