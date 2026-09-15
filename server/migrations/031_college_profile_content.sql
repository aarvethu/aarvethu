-- 031_college_profile_content.sql
-- College portal Profile tab rebuild (image-ditto, §6.1j): the mockup shows
-- four pieces of content with no backing column anywhere:
--   description     — "About your institution" paragraph (Basic Information)
--   tagline         — hero quote on the profile hero card
--   students_count  — Quick-info tile (self-reported by the college)
--   linkedin/twitter/instagram/youtube/facebook — "Social & Online Presence"
--
-- Decisions (client-web-architecture §6.1j):
--   D1  — additive full-stack columns, not client-only fabrication (§3.4 honesty).
--   D2  — five flat TEXT URL columns, not JSONB (generic UpdateCollegeFields
--         whitelist handles flat columns with zero type juggling; every other
--         college scalar is a flat column).
--   D6  — figures are college-declared; students_count only shows when set.
--
-- CHECK constraints are the server-side enforcement (§3.4) of the UI counters:
-- description ≤ 500 chars, tagline ≤ 120 chars, students_count ≥ 0.
-- Social URL columns are constrained to be empty or a valid http(s) URL
-- (the service layer validates the prefix before the repo write; the CHECK
-- enforces the same rule at the data layer as defense-in-depth).
--
-- The existing colleges_own FOR ALL policy (migration 011) already binds
-- UPDATE on these columns to the owning college, so NO new RLS policy is
-- needed. Colleges are the owner of their own rows via app.current_college_id.
--
-- All columns are additive + nullable so existing rows/inserts keep working.

ALTER TABLE catalog.colleges
    ADD COLUMN IF NOT EXISTS description    TEXT CHECK (description IS NULL OR char_length(description) <= 500),
    ADD COLUMN IF NOT EXISTS tagline        TEXT CHECK (tagline IS NULL OR char_length(tagline) <= 120),
    ADD COLUMN IF NOT EXISTS students_count INTEGER CHECK (students_count IS NULL OR students_count >= 0),
    ADD COLUMN IF NOT EXISTS linkedin_url   TEXT CHECK (linkedin_url IS NULL OR linkedin_url = '' OR linkedin_url ~* '^https?://'),
    ADD COLUMN IF NOT EXISTS twitter_url    TEXT CHECK (twitter_url IS NULL OR twitter_url = '' OR twitter_url ~* '^https?://'),
    ADD COLUMN IF NOT EXISTS instagram_url  TEXT CHECK (instagram_url IS NULL OR instagram_url = '' OR instagram_url ~* '^https?://'),
    ADD COLUMN IF NOT EXISTS youtube_url    TEXT CHECK (youtube_url IS NULL OR youtube_url = '' OR youtube_url ~* '^https?://'),
    ADD COLUMN IF NOT EXISTS facebook_url   TEXT CHECK (facebook_url IS NULL OR facebook_url = '' OR facebook_url ~* '^https?://');
