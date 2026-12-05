-- 100_v4_guide_kyc_gps.sql
-- V4.0 §08 (V07 onboarding): owner selfie/liveness and GPS consultancy-office
-- capture (user-directed 2026-12-05).
--
--   * The owner selfie and the GPS-tagged office photo ride the existing
--     crm.guide_kyc_documents table as new document types — same presigned-R2
--     path, same supersede-on-reupload rule — so nothing new is invented.
--   * The GPS capture fields live on crm.guide_profiles: latitude, longitude,
--     accuracy (metres), capture timestamp and the office-photo document
--     reference. The guide may declare itself home-based ("Home-based /
--     Independent Guide"), which skips the GPS requirement and requests manual
--     review instead (V4 §08 — home-based guides are not blocked).
--
-- Append-only: 098 is never edited; the document-type CHECK is widened here by
-- drop-and-recreate, which preserves every existing row.

BEGIN;

-- ═══ 1. GPS + home-based columns on the guide profile ═══
ALTER TABLE crm.guide_profiles
    ADD COLUMN IF NOT EXISTS office_latitude  DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS office_longitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS office_accuracy_m DOUBLE PRECISION
        CHECK (office_accuracy_m IS NULL OR office_accuracy_m >= 0),
    ADD COLUMN IF NOT EXISTS office_captured_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS office_photo_object_key TEXT
        CHECK (office_photo_object_key IS NULL OR char_length(office_photo_object_key) BETWEEN 1 AND 1024),
    ADD COLUMN IF NOT EXISTS office_photo_file_name TEXT
        CHECK (office_photo_file_name IS NULL OR char_length(office_photo_file_name) BETWEEN 1 AND 255),
    ADD COLUMN IF NOT EXISTS home_based BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS manual_review_requested BOOLEAN NOT NULL DEFAULT FALSE;

-- Coordinate sanity: India-bound capture (V4 §08). Keep the wall loose enough
-- for territory captures but reject obvious null-island / unit errors.
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'guide_office_lat_range'
    ) THEN
        ALTER TABLE crm.guide_profiles
            ADD CONSTRAINT guide_office_lat_range
            CHECK (office_latitude IS NULL OR office_latitude BETWEEN -90 AND 90);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'guide_office_lng_range'
    ) THEN
        ALTER TABLE crm.guide_profiles
            ADD CONSTRAINT guide_office_lng_range
            CHECK (office_longitude IS NULL OR office_longitude BETWEEN -180 AND 180);
    END IF;
END $$;

-- ═══ 2. Widen the KYC document types with the two new capture types ═══
DO $$
DECLARE
    chk TEXT;
BEGIN
    SELECT conname INTO chk
      FROM pg_constraint
     WHERE conrelid = 'crm.guide_kyc_documents'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%document_type%'
     ORDER BY oid
     LIMIT 1;
    IF chk IS NOT NULL THEN
        EXECUTE format('ALTER TABLE crm.guide_kyc_documents DROP CONSTRAINT %I', chk);
    END IF;
END $$;

-- Recreate only if the selfie type is missing (idempotent re-run).
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = 'crm.guide_kyc_documents'::regclass
           AND pg_get_constraintdef(oid) LIKE '%owner_selfie%'
    ) THEN
        ALTER TABLE crm.guide_kyc_documents
            ADD CONSTRAINT guide_kyc_documents_document_type_check
            CHECK (document_type IN (
                'aadhaar', 'pan', 'passport', 'voter_id',
                'driving_license', 'degree_certificate',
                'experience_proof', 'owner_selfie', 'office_photo', 'other'));
    END IF;
END $$;

COMMIT;
