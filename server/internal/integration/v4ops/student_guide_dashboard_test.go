//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

type guideDashboardEnrollment struct {
	ID              string `json:"id"`
	GuideID         string `json:"guide_id"`
	AccessGranted   bool   `json:"access_granted"`
	AccessExpiresAt string `json:"access_expires_at"`
}

type guideDashboardResponse struct {
	Enrollment *guideDashboardEnrollment `json:"enrollment"`
}

// TestStudentGuideDashboard covers GET /api/student/guide, whose StudentDashboard
// query selects 15 columns and must scan the access grant expiry (AccessExpiresAt)
// alongside the granted flag.
func TestStudentGuideDashboard(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	studentID, studentEmail := "", fmt.Sprintf("guide-dash-student-%s@example.test", suffix)
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student'::user_role, $2, $3) RETURNING id::text`,
		studentEmail, "Guide Dash Student "+suffix, "ARV-STU-GD-"+suffix).Scan(&studentID); err != nil {
		t.Fatalf("insert student: %v", err)
	}
	guideID, guideEmail := "", fmt.Sprintf("guide-dash-guide-%s@example.test", suffix)
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'guide'::user_role, $2) RETURNING id::text`,
		guideEmail, "Guide Dash Guide "+suffix).Scan(&guideID); err != nil {
		t.Fatalf("insert guide: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1, $2)`,
		guideID, "Guide Dash "+suffix); err != nil {
		t.Fatalf("insert guide profile: %v", err)
	}
	var crmStudentID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.crm_students (guide_id, student_id, student_name, student_email)
		VALUES ($1, $2, $3, $4) RETURNING id::text`,
		guideID, studentID, "Guide Dash Student "+suffix, studentEmail).Scan(&crmStudentID); err != nil {
		t.Fatalf("insert crm student: %v", err)
	}
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.crm_students WHERE id = $1`, crmStudentID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.access_grants WHERE student_id = $1`, studentID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.guide_profiles WHERE user_id = $1`, guideID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2)`, studentID, guideID)
	}()

	studentTok := mintVerifiedStudentToken(t, studentID, studentEmail)
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))
	path := "/api/student/guide"
	load := func() (*harness.Response, guideDashboardResponse) {
		res := call(t, s, http.MethodGet, path, studentTok, nil)
		var out guideDashboardResponse
		if res.Status == http.StatusOK {
			res.JSON(t, &out)
		}
		return res, out
	}

	if res := call(t, s, http.MethodGet, path, "", nil); res.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out GET /student/guide status = %d, want 401", res.Status)
	}
	if res := call(t, s, http.MethodGet, path, guideTok, nil); res.Status != http.StatusForbidden {
		t.Fatalf("guide GET /student/guide status = %d, want 403", res.Status)
	}

	// No grant: enrollment still renders, access is off and expiry is absent.
	res, noGrant := load()
	if res.Status != http.StatusOK {
		t.Fatalf("GET /student/guide without grant status = %d body=%s", res.Status, res.Body)
	}
	if noGrant.Enrollment == nil {
		t.Fatalf("GET /student/guide without grant returned no enrollment: %s", res.Body)
	}
	if noGrant.Enrollment.AccessGranted {
		t.Errorf("access_granted = true without grant, want false")
	}
	if noGrant.Enrollment.AccessExpiresAt != "" {
		t.Errorf("access_expires_at = %q without grant, want empty", noGrant.Enrollment.AccessExpiresAt)
	}

	// Active grant: expiry is populated from crm.access_grants.expires_at.
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.access_grants (student_id, guide_id, granted, granted_at, expires_at)
		VALUES ($1, $2, true, now(), now() + interval '7 days')
		ON CONFLICT (student_id, guide_id) DO UPDATE SET
			granted = true, granted_at = now(), revoked_at = NULL, expires_at = now() + interval '7 days'`,
		studentID, guideID); err != nil {
		t.Fatalf("insert access grant: %v", err)
	}
	res, granted := load()
	if res.Status != http.StatusOK {
		t.Fatalf("GET /student/guide with grant status = %d body=%s", res.Status, res.Body)
	}
	if granted.Enrollment == nil || !granted.Enrollment.AccessGranted {
		t.Fatalf("access not granted in response: %s", res.Body)
	}
	if granted.Enrollment.AccessExpiresAt == "" {
		t.Fatalf("access_expires_at empty for active grant: %s", res.Body)
	}
	parsedExpiry, err := time.Parse("2006-01-02 15:04:05.999999-07", granted.Enrollment.AccessExpiresAt)
	if err != nil {
		t.Errorf("access_expires_at %q not a timestamp: %v", granted.Enrollment.AccessExpiresAt, err)
	} else if d := time.Until(parsedExpiry); d < 6*24*time.Hour || d > 8*24*time.Hour {
		t.Errorf("access_expires_at %q is %v from now, want about 7 days", granted.Enrollment.AccessExpiresAt, d)
	}

	// Expired grant: recall reads as not granted while the expiry text survives.
	if _, err := s.Pool.Exec(ctx, `
		UPDATE crm.access_grants SET expires_at = now() - interval '1 day'
		WHERE student_id = $1 AND guide_id = $2`, studentID, guideID); err != nil {
		t.Fatalf("expire access grant: %v", err)
	}
	res, expired := load()
	if res.Status != http.StatusOK {
		t.Fatalf("GET /student/guide with expired grant status = %d body=%s", res.Status, res.Body)
	}
	if expired.Enrollment == nil || expired.Enrollment.AccessGranted {
		t.Fatalf("expired grant should read as not granted: %s", res.Body)
	}
	if expired.Enrollment.AccessExpiresAt == "" {
		t.Errorf("access_expires_at empty for expired grant, want stored expiry")
	}
}
