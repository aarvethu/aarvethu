 -- 002_enums.sql
 -- db-schema.md §3: All CREATE TYPE statements
 -- Enum list (db-schema.md §3)
 
 -- ═══ platform ═══
 CREATE TYPE user_role AS ENUM ('student', 'college', 'support', 'admin');
 
 -- ═══ catalog ═══
 CREATE TYPE college_status AS ENUM ('draft', 'submitted', 'under_verification', 'correction_required', 'verified', 'suspended', 'rejected');
 CREATE TYPE ownership_type AS ENUM ('Government', 'Government Aided', 'Private', 'Deemed', 'Autonomous', 'Public', 'Other');
 CREATE TYPE seat_status AS ENUM ('live_verified', 'recently_verified', 'information_only');
 CREATE TYPE startup_availability AS ENUM ('available', 'not_available', 'not_provided');
 CREATE TYPE review_status AS ENUM ('approved', 'hidden', 'reported');
 
 -- ═══ admissions ═══
 CREATE TYPE application_status AS ENUM (
   'submitted', 'under_review', 'document_verification', 'correction_required',
   'shortlisted', 'offer', 'fee_pending', 'confirmed',
   'rejected', 'withdrawn', 'offer_unavailable'
 );
 CREATE TYPE payment_type AS ENUM ('application_fee', 'admission_fee');
 CREATE TYPE payment_method AS ENUM ('UPI', 'Card', 'Net Banking');
 CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed');
 CREATE TYPE document_status AS ENUM ('uploaded', 'verified', 'rejected');
 CREATE TYPE refund_status AS ENUM ('requested', 'approved', 'rejected');
 CREATE TYPE refund_type AS ENUM ('application_fee', 'admission_fee');
 
 -- ═══ engagement ═══
 CREATE TYPE chat_sender AS ENUM ('student', 'college');
 CREATE TYPE ticket_status AS ENUM ('open', 'closed');
 CREATE TYPE question_status AS ENUM ('open', 'closed');
 
 -- ═══ system ═══
 CREATE TYPE audit_result AS ENUM ('success', 'failure');
 CREATE TYPE legal_doc_type AS ENUM ('terms', 'refund_policy');

(End of file - total 35 lines)