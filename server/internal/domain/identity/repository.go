// Package identity — repository layer.
// SQL queries for platform.users and platform.sessions.
// Uses the pgx.Tx from the RLS middleware context.
package identity

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

var ErrNotFound = errors.New("identity: not found")

// ErrGoogleLinked means the platform user already carries a different Google
// account and cannot be relinked (the identity service maps it to a 403).
var ErrGoogleLinked = errors.New("identity: google account already linked")

// platform.fn_link_google_sub outcomes (migration 088).
const (
	googleLinkLinked       = 0 // linked to this account now
	googleLinkAlreadySame  = 1 // already linked to this same Google account
	googleLinkAlreadyOther = 2 // already linked to a different Google account
)

// googleLinkError maps a fn_link_google_sub outcome to the repository error
// contract. Outcomes 0 and 1 are success; 2 is ErrGoogleLinked. It is a pure
// function so the mapping is unit-tested without a database.
func googleLinkError(code int) error {
	if code == googleLinkAlreadyOther {
		return ErrGoogleLinked
	}
	return nil
}

// Repository handles all SQL for the identity domain.
type Repository struct{}

func NewRepository() *Repository { return &Repository{} }

// SetRefreshUserID scopes the refresh-only user lookup to the user referenced
// by an already validated platform.sessions row. The value is set only after
// the refresh-token hash has been found, and the matching RLS policy is
// transaction-local (migration 035).
func (r *Repository) SetRefreshUserID(ctx context.Context, tx pgx.Tx, userID string) error {
	_, err := tx.Exec(ctx, "SELECT set_config('app.refresh_user_id', $1, true)", userID)
	return err
}

// SetAuthEmailAndGetUserByEmail runs set_config + the RLS-gated lookup as one
// pipelined batch on the transaction connection (single network round trip).
// Ordering is preserved server-side, so app.auth_email is set before the SELECT
// evaluates the users_auth_lookup policy — identical RLS semantics to two
// sequential statements, one round trip cheaper.
func (r *Repository) SetAuthEmailAndGetUserByEmail(ctx context.Context, tx pgx.Tx, email string) (*User, error) {
	batch := &pgx.Batch{}
	batch.Queue("SELECT set_config('app.auth_email', $1, true)", email)
	batch.Queue(getUserByEmailQuery, email)

	br := tx.SendBatch(ctx, batch)
	defer br.Close()

	if _, err := br.Exec(); err != nil {
		return nil, err
	}
	return scanUser(br.QueryRow())
}

// SetAuthMobileAndGetUserByMobile is the mobile analogue of
// SetAuthEmailAndGetUserByEmail for the student OTP-login lookup.
func (r *Repository) SetAuthMobileAndGetUserByMobile(ctx context.Context, tx pgx.Tx, mobile string) (*User, error) {
	batch := &pgx.Batch{}
	batch.Queue("SELECT set_config('app.auth_mobile', $1, true)", mobile)
	batch.Queue(getUserByMobileQuery, mobile)

	br := tx.SendBatch(ctx, batch)
	defer br.Close()

	if _, err := br.Exec(); err != nil {
		return nil, err
	}
	return scanUser(br.QueryRow())
}

// getUserByEmailQuery is shared by the single and batched email lookups.
const getUserByEmailQuery = `SELECT id, email, password_hash, role, name, mobile,
	        student_id, college_id, suspended, suspend_reason, created_at,
	        email_verified_at, mobile_verified_at
	 FROM platform.users
	 WHERE email = $1 AND deleted_at IS NULL`

// getUserByGoogleSubQuery resolves a user by their linked Google account id
// (student Google login). platform.users is ENABLE-not-FORCE RLS and the
// identity service is the security boundary for this table (013 rationale), so
// a plain lookup is used exactly as GetUserByID is.
const getUserByGoogleSubQuery = `SELECT id, email, password_hash, role, name, mobile,
	        student_id, college_id, suspended, suspend_reason, created_at,
	        email_verified_at, mobile_verified_at
	 FROM platform.users
	 WHERE google_sub = $1 AND deleted_at IS NULL`

// getUserByMobileQuery is shared by the single and batched mobile lookups.
const getUserByMobileQuery = `SELECT id, email, password_hash, role, name, mobile,
	        student_id, college_id, suspended, suspend_reason, created_at,
	        email_verified_at, mobile_verified_at
	 FROM platform.users
	 WHERE mobile = $1 AND role = 'student' AND deleted_at IS NULL`

// scanUser decodes one platform.users row (the shared column list above).
func scanUser(row pgx.Row) (*User, error) {
	var u User
	var passwordHash string
	var suspendReason *string
	var studentID, collegeID, mobilePtr *string
	var createdAt time.Time
	var emailVerifiedAt, mobileVerifiedAt *time.Time

	if err := row.Scan(&u.ID, &u.Email, &passwordHash, &u.Role, &u.Name,
		&mobilePtr, &studentID, &collegeID, &u.Suspended, &suspendReason, &createdAt,
		&emailVerifiedAt, &mobileVerifiedAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	u.CreatedAt = createdAt.Format(time.RFC3339)
	u.PasswordHash = passwordHash
	if mobilePtr != nil {
		u.Mobile = *mobilePtr
	}
	if studentID != nil {
		u.StudentID = *studentID
	}
	if collegeID != nil {
		u.CollegeID = *collegeID
	}
	if emailVerifiedAt != nil {
		s := emailVerifiedAt.Format(time.RFC3339)
		u.EmailVerifiedAt = &s
	}
	if mobileVerifiedAt != nil {
		s := mobileVerifiedAt.Format(time.RFC3339)
		u.MobileVerifiedAt = &s
	}
	// A student without a verified mobile must clear the gate; every other
	// role is always considered complete.
	u.NeedsMobileVerification = u.Role == "student" && mobileVerifiedAt == nil
	return &u, nil
}

// CreateSessionAndAuditLog inserts the session row and its audit entry as one
// pipelined batch (single network round trip). A session write failure is
// returned; the audit write stays best-effort (its error is ignored) exactly as
// the separate calls behaved.
func (r *Repository) CreateSessionAndAuditLog(ctx context.Context, tx pgx.Tx, userID, tokenHash, ip, ua string, expiresAt time.Time, email, role, action, resource string) error {
	batch := &pgx.Batch{}
	batch.Queue(`INSERT INTO platform.sessions (user_id, token_hash, ip_address, user_agent, expires_at)
 		 VALUES ($1, $2, $3, $4, $5)`,
		userID, tokenHash, nullIfEmpty(ip), nullIfEmpty(ua), expiresAt)
	batch.Queue(`INSERT INTO system.audit_log (user_email, role, action, resource, result)
 		 VALUES ($1, $2, $3, $4, 'success')`,
		nullIfEmpty(email), nullIfEmpty(role), action, resource)

	br := tx.SendBatch(ctx, batch)
	defer br.Close()

	if _, err := br.Exec(); err != nil {
		return err
	}
	_, _ = br.Exec() // audit is best-effort
	return nil
}

// GetUserByMobile looks up a student user by mobile (OTP login identity).
func (r *Repository) GetUserByMobile(ctx context.Context, tx pgx.Tx, mobile string) (*User, error) {
	return scanUser(tx.QueryRow(ctx, getUserByMobileQuery, mobile))
}

// GetUserByEmail looks up a user by case-insensitive email.
func (r *Repository) GetUserByEmail(ctx context.Context, tx pgx.Tx, email string) (*User, error) {
	return scanUser(tx.QueryRow(ctx, getUserByEmailQuery, email))
}

// GetUserByGoogleSub looks up a user by the Google account id linked at first
// Google login.
func (r *Repository) GetUserByGoogleSub(ctx context.Context, tx pgx.Tx, googleSub string) (*User, error) {
	return scanUser(tx.QueryRow(ctx, getUserByGoogleSubQuery, googleSub))
}

// SetGoogleSub links a Google account id to a platform user. It runs through the
// SECURITY DEFINER platform.fn_link_google_sub (migration 088) because the
// session-mint bridge is pre-session: platform.users is ENABLE-not-FORCE RLS with
// no guest UPDATE policy, so a direct UPDATE as the non-owner runtime role would
// silently affect 0 rows. The function returns an explicit outcome;
// googleLinkError maps the "already a different sub" case to ErrGoogleLinked. A
// unique-violation (SQLSTATE 23505 — uq_users_google_sub) means that Google
// account is already linked to a different platform user. The caller maps both
// to a 403.
func (r *Repository) SetGoogleSub(ctx context.Context, tx pgx.Tx, userID, googleSub string) error {
	var code int
	if err := tx.QueryRow(ctx,
		`SELECT platform.fn_link_google_sub($1, $2)`, userID, googleSub).Scan(&code); err != nil {
		return err
	}
	return googleLinkError(code)
}

// GetUserByID looks up a user by UUID.
func (r *Repository) GetUserByID(ctx context.Context, tx pgx.Tx, id string) (*User, error) {
	row := tx.QueryRow(ctx,
		`SELECT id, email, password_hash, role, name, mobile,
 		        student_id, college_id, suspended, suspend_reason, created_at,
 		        email_verified_at, mobile_verified_at
 		 FROM platform.users
 		 WHERE id = $1 AND deleted_at IS NULL`, id)
	return scanUser(row)
}

// CreateUser inserts a new user and returns the generated UUID. Registration and
// both auto-provision paths are unauthenticated (no session context), and
// platform.users has no guest INSERT policy (013_rls_force.sql), so the insert
// runs through the SECURITY DEFINER platform.fn_create_user (migration 088) —
// the same pattern as fn_create_student_profile (019). The function always writes
// the unusable password marker '!' (every role authenticates by email OTP or
// Google, never a password) and re-validates the role/email/college shape
// server-side.
func (r *Repository) CreateUser(ctx context.Context, tx pgx.Tx, u *User) error {
	var createdAt time.Time
	err := tx.QueryRow(ctx,
		`SELECT id, created_at FROM platform.fn_create_user($1, $2, $3, $4, $5, $6)`,
		u.Email, u.Role, u.Name, nullIfEmpty(u.Mobile),
		nullIfEmpty(u.StudentID), nullIfEmpty(u.CollegeID),
	).Scan(&u.ID, &createdAt)
	if err != nil {
		return err
	}
	u.CreatedAt = createdAt.Format(time.RFC3339)
	return nil
}

// CreateStudentProfile inserts the 1:1 profile + stub sub-tables for a new student.
// Registration is unauthenticated (no RLS user context), so the forced-RLS
// student tables cannot be written directly by the app role. The inserts run
// through the SECURITY DEFINER function platform.fn_create_student_profile
// (019) — the same pattern as fn_decrement_seat (017). db-schema.md §11.
func (r *Repository) CreateStudentProfile(ctx context.Context, tx pgx.Tx, userID string, prefs *StudentSeedPrefs) error {
	_, err := tx.Exec(ctx,
		`SELECT platform.fn_create_student_profile($1, $2, $3, $4)`,
		userID, nullIfEmpty(prefs.State), nullIfEmpty(prefs.City), nullIfEmpty(prefs.Course))
	return err
}

// CollegeSeed is the partner-registration payload for a new draft college.
type CollegeSeed struct {
	Name            string
	ShortName       string
	CategoryIds     []string
	Ownership       string
	State           string
	City            string
	District        string
	Locality        string
	Pin             string
	Address         string
	Website         string
	OfficialEmail   string
	OfficialPhone   string
	AltPhone        string
	EstablishedYear *int
	RepName         string
	RepDesignation  string
	RepEmail        string
	RepMobile       string
}

// CreateCollege registers a partner's draft college + representative row.
// Partner registration is UNAUTHENTICATED, so the FORCE-RLS catalog.colleges
// write policy (colleges_own, db-schema.md §11.2) would reject a direct INSERT
// by the app role. It runs through the SECURITY DEFINER function
// platform.fn_create_college (migration 074) — the same pattern as
// fn_create_student_profile (019). The function takes the category ids and
// derives the institution_type mirror + membership links. Returns the new
// college id and generated college_code.
func (r *Repository) CreateCollege(ctx context.Context, tx pgx.Tx, c *CollegeSeed) (string, string, error) {
	var id, code string
	err := tx.QueryRow(ctx,
		`SELECT college_id, college_code
		 FROM platform.fn_create_college(
		   $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::uuid[])`,
		c.Name, nullIfEmpty(c.ShortName), c.Ownership,
		c.State, c.City, nullIfEmpty(c.District), nullIfEmpty(c.Locality), nullIfEmpty(c.Pin),
		nullIfEmpty(c.Address), nullIfEmpty(c.Website),
		nullIfEmpty(c.OfficialEmail), nullIfEmpty(c.OfficialPhone), nullIfEmpty(c.AltPhone),
		c.EstablishedYear, c.RepName,
		nullIfEmpty(c.RepDesignation), nullIfEmpty(c.RepEmail), nullIfEmpty(c.RepMobile),
		c.CategoryIds,
	).Scan(&id, &code)
	if err != nil {
		return "", "", err
	}
	return id, code, nil
}

// CreateSession inserts a refresh-token session row.
func (r *Repository) CreateSession(ctx context.Context, tx pgx.Tx, userID, tokenHash, ip, ua string, expiresAt time.Time) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO platform.sessions (user_id, token_hash, ip_address, user_agent, expires_at)
 		 VALUES ($1, $2, $3, $4, $5)`,
		userID, tokenHash, nullIfEmpty(ip), nullIfEmpty(ua), expiresAt)
	return err
}

// RevokeSession marks a session as revoked by token hash.
func (r *Repository) RevokeSession(ctx context.Context, tx pgx.Tx, tokenHash string) error {
	_, err := tx.Exec(ctx,
		`UPDATE platform.sessions SET revoked_at = now()
 		 WHERE token_hash = $1 AND revoked_at IS NULL`, tokenHash)
	return err
}

// GetSessionByHash looks up an active session by its token hash.
func (r *Repository) GetSessionByHash(ctx context.Context, tx pgx.Tx, tokenHash string) (*Session, error) {
	row := tx.QueryRow(ctx,
		`SELECT id, user_id, token_hash, expires_at, revoked_at, created_at
 		 FROM platform.sessions
 		 WHERE token_hash = $1`, tokenHash)

	var s Session
	var revokedAt *time.Time
	var expiresAt, createdAt time.Time
	if err := row.Scan(&s.ID, &s.UserID, &s.RefreshHash, &expiresAt, &revokedAt, &createdAt); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	s.ExpiresAt = expiresAt.Format(time.RFC3339)
	s.CreatedAt = createdAt.Format(time.RFC3339)
	if revokedAt != nil {
		s.RevokedAt = ptrStr(revokedAt.Format(time.RFC3339))
	}
	return &s, nil
}

// InsertAuditLog writes an audit entry.
func (r *Repository) InsertAuditLog(ctx context.Context, tx pgx.Tx, email, role, action, resource string) error {
	_, err := tx.Exec(ctx,
		`INSERT INTO system.audit_log (user_email, role, action, resource, result)
 		 VALUES ($1, $2, $3, $4, 'success')`,
		nullIfEmpty(email), nullIfEmpty(role), action, resource)
	return err
}

// GrantSignupCredits applies the one-time 500 AARVETHU Credits opening grant
// to a newly registered student through the SECURITY DEFINER credits function.
// Idempotent, so a retried registration can never double-grant.
func (r *Repository) GrantSignupCredits(ctx context.Context, tx pgx.Tx, userID string, amount int) error {
	_, err := tx.Exec(ctx, `SELECT crm.fn_grant_signup_credits($1,$2)`, userID, amount)
	return err
}

// RecordLoginAttempt upserts the deduplicated college/guide login-attempt feed
// through the SECURITY DEFINER writer. Best-effort by contract.
func (r *Repository) RecordLoginAttempt(ctx context.Context, tx pgx.Tx, email, role string) error {
	_, err := tx.Exec(ctx, `SELECT platform.fn_record_login_attempt($1, $2)`, email, role)
	return err
}

// SetEmailVerified stamps email_verified_at on the first successful OTP. It runs
// through the SECURITY DEFINER platform.fn_stamp_email_verified (migration 088)
// because the mint bridge is pre-session and a direct UPDATE as the non-owner
// runtime role would silently affect 0 rows (the stamp would never land).
func (r *Repository) SetEmailVerified(ctx context.Context, tx pgx.Tx, userID string) error {
	_, err := tx.Exec(ctx, `SELECT platform.fn_stamp_email_verified($1)`, userID)
	return err
}

// SetMobileVerified stores the verified mobile and stamps mobile_verified_at
// through the SECURITY DEFINER platform.fn_stamp_mobile_verified (migration 088);
// platform.users has no user UPDATE policy (users_self is SELECT-only), so a
// direct UPDATE would silently no-op and loop the 428 mobile gate.
func (r *Repository) SetMobileVerified(ctx context.Context, tx pgx.Tx, userID, mobile string) error {
	_, err := tx.Exec(ctx, `SELECT platform.fn_stamp_mobile_verified($1, $2)`, userID, mobile)
	return err
}

// CreateGuideProfile inserts the guide profile stub via the SECURITY DEFINER
// function (public guide registration is unauthenticated and crm.guide_profiles
// is FORCE-RLS).
func (r *Repository) CreateGuideProfile(ctx context.Context, tx pgx.Tx, userID, displayName string) error {
	_, err := tx.Exec(ctx, `SELECT platform.fn_create_guide_profile($1, $2)`, userID, displayName)
	return err
}

// HashToken computes a SHA-256 hex digest of a token for storage.
func HashToken(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}

func ptrStr(s string) *string { return &s }

// StudentSeedPrefs holds optional student profile data at registration.
type StudentSeedPrefs struct {
	State  string
	City   string
	Course string
}
