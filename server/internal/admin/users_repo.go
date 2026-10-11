// users_repo.go — SQL for Super-Admin staff management + login attempts.
package admin

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// ListStaffUsers returns admin/support accounts, optionally filtered by a
// name/email substring.
func (r *Repository) ListStaffUsers(ctx context.Context, tx pgx.Tx, q string) ([]StaffUser, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, email::text, name, role::text, suspended,
		       COALESCE(suspend_reason, ''), created_at
		FROM platform.users
		WHERE role IN ('admin', 'support') AND deleted_at IS NULL
		  AND ($1 = '' OR email ILIKE '%' || $1 || '%' OR name ILIKE '%' || $1 || '%')
		ORDER BY role, created_at`, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	users := []StaffUser{}
	for rows.Next() {
		var u StaffUser
		var createdAt time.Time
		if err := rows.Scan(&u.ID, &u.Email, &u.Name, &u.Role, &u.Suspended, &u.SuspendReason, &createdAt); err != nil {
			return nil, err
		}
		u.CreatedAt = createdAt.Format(time.RFC3339)
		users = append(users, u)
	}
	return users, rows.Err()
}

// CreateStaffUser inserts an admin/support account.
func (r *Repository) CreateStaffUser(ctx context.Context, tx pgx.Tx, email, name, role, hash string) (*StaffUser, error) {
	u := &StaffUser{Email: email, Name: name, Role: role}
	var createdAt time.Time
	if err := tx.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text, created_at`, email, hash, role, name).Scan(&u.ID, &createdAt); err != nil {
		return nil, err
	}
	u.CreatedAt = createdAt.Format(time.RFC3339)
	return u, nil
}

// staffTarget resolves a target staff id, refusing any non-admin/support row.
func (r *Repository) staffTarget(ctx context.Context, tx pgx.Tx, id string) error {
	var exists bool
	if err := tx.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM platform.users
			WHERE id = $1::uuid AND role IN ('admin', 'support') AND deleted_at IS NULL)`, id).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return pgx.ErrNoRows
	}
	return nil
}

// UpdateStaffName renames a staff account.
func (r *Repository) UpdateStaffName(ctx context.Context, tx pgx.Tx, id, name string) error {
	if err := r.staffTarget(ctx, tx, id); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `UPDATE platform.users SET name = $2, updated_at = now() WHERE id = $1::uuid`, id, name)
	return err
}

// SetStaffSuspended toggles a staff account's suspended flag.
func (r *Repository) SetStaffSuspended(ctx context.Context, tx pgx.Tx, id string, suspend bool, reason string) error {
	if err := r.staffTarget(ctx, tx, id); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `
		UPDATE platform.users
		SET suspended = $2, suspend_reason = NULLIF($3, ''), updated_at = now()
		WHERE id = $1::uuid`, id, suspend, reason)
	return err
}

// SetStaffPassword rotates a staff account's password hash.
func (r *Repository) SetStaffPassword(ctx context.Context, tx pgx.Tx, id, hash string) error {
	if err := r.staffTarget(ctx, tx, id); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `UPDATE platform.users SET password_hash = $2, updated_at = now() WHERE id = $1::uuid`, id, hash)
	return err
}

// SoftDeleteStaffUser marks a staff account deleted.
func (r *Repository) SoftDeleteStaffUser(ctx context.Context, tx pgx.Tx, id string) error {
	if err := r.staffTarget(ctx, tx, id); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `UPDATE platform.users SET deleted_at = now(), updated_at = now() WHERE id = $1::uuid`, id)
	return err
}

// ListLoginAttempts returns the deduplicated attempts for a role, newest first.
func (r *Repository) ListLoginAttempts(ctx context.Context, tx pgx.Tx, role string) ([]LoginAttempt, error) {
	rows, err := tx.Query(ctx, `
		SELECT id::text, email::text, attempted_role, attempt_count, first_seen_at, last_seen_at,
		       (converted_user_id IS NOT NULL)
		FROM platform.login_attempts
		WHERE attempted_role = $1
		ORDER BY last_seen_at DESC
		LIMIT 500`, role)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	attempts := []LoginAttempt{}
	for rows.Next() {
		var a LoginAttempt
		var first, last time.Time
		if err := rows.Scan(&a.ID, &a.Email, &a.AttemptedRole, &a.AttemptCount, &first, &last, &a.Converted); err != nil {
			return nil, err
		}
		a.FirstSeenAt = first.Format(time.RFC3339)
		a.LastSeenAt = last.Format(time.RFC3339)
		attempts = append(attempts, a)
	}
	return attempts, rows.Err()
}
