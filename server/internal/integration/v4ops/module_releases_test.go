//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

type modulesResponse struct {
	Modules []map[string]any `json:"modules"`
}

// TestModuleReleasesToggle exercises the Dec 31 module release toggles through
// the real router and RLS-enforced app role.
func TestModuleReleasesToggle(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	collegeRowID := ""
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3)
		RETURNING id::text`,
		"Release College "+suffix, "S4"+suffix[:8], "release-s4-"+suffix).Scan(&collegeRowID); err != nil {
		t.Fatalf("insert college: %v", err)
	}
	insertUser := func(role string) (id, email string) {
		email = fmt.Sprintf("releases-%s-%s@example.test", role, suffix)
		sid, cid := "", ""
		switch role {
		case "student":
			sid = "ARV-STU-S4-" + suffix
		case "college":
			cid = collegeRowID
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, student_id, college_id)
			VALUES ($1, 'x', $2::user_role, $3, nullif($4, ''), nullif($5, '')::uuid)
			RETURNING id::text`, email, role, "Release "+role, sid, cid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	adminID, adminEmail := insertUser("admin")
	studentID, studentEmail := insertUser("student")
	guideID, guideEmail := insertUser("guide")
	collegeID, collegeEmail := insertUser("college")
	supportID, supportEmail := insertUser("support")

	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3,$4,$5)`,
			adminID, studentID, guideID, collegeID, supportID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM catalog.colleges WHERE id = $1`, collegeRowID)
	}()

	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	studentTok := mintToken(t, studentID, studentEmail, "student", time.Now().Add(time.Hour))
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))
	collegeTok := mintToken(t, collegeID, collegeEmail, "college", time.Now().Add(time.Hour))
	supportTok := mintToken(t, supportID, supportEmail, "support", time.Now().Add(time.Hour))

	key := "career_hub"
	patchPath := "/api/admin/module-releases/" + key
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx,
			`UPDATE system.module_releases SET enabled = false, updated_by = NULL, reason = '' WHERE module_key IN ($1,$2,$3)`,
			"career_hub", "learning_hub", "learning_catalogue")
	}()

	// 1. Seed state visible through GET /api/modules without admin metadata.
	res := call(t, s, http.MethodGet, "/api/modules", studentTok, nil)
	if res.Status != http.StatusOK {
		t.Fatalf("GET /api/modules status = %d body=%s", res.Status, res.Body)
	}
	if strings.Contains(string(res.Body), `"reason"`) || strings.Contains(string(res.Body), `"updated_by"`) {
		t.Fatalf("GET /api/modules leaked admin metadata: %s", res.Body)
	}
	var flags modulesResponse
	res.JSON(t, &flags)
	state := map[string]bool{}
	for _, m := range flags.Modules {
		state[m["key"].(string)] = m["enabled"].(bool)
	}
	for _, live := range []string{"my_admission", "nila_ai", "academic_grievance", "digital_student_id", "certificates"} {
		if !state[live] {
			t.Errorf("seeded live module %q should be enabled", live)
		}
	}
	for _, off := range []string{"career_hub", "learning_hub", "learning_catalogue"} {
		if state[off] {
			t.Errorf("deferred module %q should be disabled", off)
		}
	}

	// 2. Happy path: toggle ON, audit row in same tx, student read reflects it.
	res = call(t, s, http.MethodPatch, patchPath, adminTok, []byte(`{"enabled":true,"reason":"launch review"}`))
	if res.Status != http.StatusOK {
		t.Fatalf("toggle ON status = %d body=%s", res.Status, res.Body)
	}
	enabled, updatedBy := false, ""
	if err := s.Pool.QueryRow(ctx,
		`SELECT enabled, coalesce(updated_by::text,'') FROM system.module_releases WHERE module_key = $1`, key).
		Scan(&enabled, &updatedBy); err != nil {
		t.Fatalf("read module row: %v", err)
	}
	if !enabled || updatedBy != adminID {
		t.Fatalf("persisted row enabled=%v updated_by=%q, want true/%q", enabled, updatedBy, adminID)
	}
	onResource := "system.module_releases/" + key + " enabled"
	if n := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND action = 'module_release.toggle' AND resource = $2`,
		adminEmail, onResource); n != 1 {
		t.Fatalf("audit rows after ON = %d, want 1", n)
	}

	res = call(t, s, http.MethodGet, "/api/modules", studentTok, nil)
	flags = modulesResponse{}
	res.JSON(t, &flags)
	state = map[string]bool{}
	for _, m := range flags.Modules {
		state[m["key"].(string)] = m["enabled"].(bool)
	}
	if !state[key] {
		t.Fatalf("student GET /api/modules did not reflect enabled %q", key)
	}

	// Server-side gating: disabled module endpoint fails closed.
	res = call(t, s, http.MethodPatch, "/api/admin/module-releases/academic_grievance", adminTok,
		[]byte(`{"enabled":false,"reason":"gating test"}`))
	if res.Status != http.StatusOK {
		t.Fatalf("disable academic_grievance status = %d body=%s", res.Status, res.Body)
	}
	res = call(t, s, http.MethodGet, "/api/student/academic-grievances", studentTok, nil)
	if res.Status != http.StatusForbidden {
		t.Fatalf("disabled module endpoint status = %d, want 403 body=%s", res.Status, res.Body)
	}
	var env harness.Envelope
	res.JSON(t, &env)
	if env.Code != "FORBIDDEN" {
		t.Fatalf("disabled module error code = %q, want FORBIDDEN", env.Code)
	}
	res = call(t, s, http.MethodPatch, "/api/admin/module-releases/academic_grievance", adminTok,
		[]byte(`{"enabled":true,"reason":"restore"}`))
	if res.Status != http.StatusOK {
		t.Fatalf("restore academic_grievance status = %d body=%s", res.Status, res.Body)
	}

	// Toggle back OFF.
	res = call(t, s, http.MethodPatch, patchPath, adminTok, []byte(`{"enabled":false,"reason":"deferred"}`))
	if res.Status != http.StatusOK {
		t.Fatalf("toggle OFF status = %d body=%s", res.Status, res.Body)
	}
	if err := s.Pool.QueryRow(ctx,
		`SELECT enabled FROM system.module_releases WHERE module_key = $1`, key).Scan(&enabled); err != nil {
		t.Fatalf("read module row: %v", err)
	}
	if enabled {
		t.Fatal("module stayed enabled after toggle OFF")
	}
	offResource := "system.module_releases/" + key + " disabled"
	if n := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND resource = $2`,
		adminEmail, offResource); n != 1 {
		t.Fatalf("OFF audit rows = %d, want 1", n)
	}

	// 3. Non-admin roles rejected with 403 and state unchanged.
	for name, tok := range map[string]string{
		"student": studentTok, "guide": guideTok, "college": collegeTok, "support": supportTok,
	} {
		res = call(t, s, http.MethodPatch, patchPath, tok, []byte(`{"enabled":true}`))
		if res.Status != http.StatusForbidden {
			t.Errorf("%s toggle status = %d, want 403 body=%s", name, res.Status, res.Body)
		}
	}
	if n := s.Count(t, `SELECT count(*) FROM system.module_releases WHERE module_key = $1 AND enabled`, key); n != 0 {
		t.Fatal("forbidden toggle changed module state")
	}
	res = call(t, s, http.MethodGet, "/api/admin/module-releases", studentTok, nil)
	if res.Status != http.StatusForbidden {
		t.Errorf("student admin list status = %d, want 403", res.Status)
	}

	// 4. Unknown / invalid keys / invalid bodies.
	res = call(t, s, http.MethodPatch, "/api/admin/module-releases/not_a_module", adminTok, []byte(`{"enabled":true}`))
	if res.Status != http.StatusNotFound {
		t.Fatalf("unknown module status = %d, want 404 body=%s", res.Status, res.Body)
	}
	res = call(t, s, http.MethodPatch, "/api/admin/module-releases/Bad-Key", adminTok, []byte(`{"enabled":true}`))
	if res.Status != http.StatusBadRequest {
		t.Fatalf("invalid module key status = %d, want 400 body=%s", res.Status, res.Body)
	}
	res = call(t, s, http.MethodPatch, patchPath, adminTok, []byte(`{"reason":"missing enabled"}`))
	if res.Status != http.StatusBadRequest {
		t.Fatalf("missing enabled status = %d, want 400 body=%s", res.Status, res.Body)
	}

	// 5. Concurrent identical toggles: one row, consistent final state, one
	// audit row per accepted toggle.
	before := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND resource = $2`,
		adminEmail, onResource)
	var wg sync.WaitGroup
	statuses := make([]int, 6)
	for i := range statuses {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			r, err := callE(s, http.MethodPatch, patchPath, adminTok,
				[]byte(`{"enabled":true,"reason":"concurrent"}`))
			if err != nil {
				t.Errorf("concurrent toggle %d: %v", i, err)
				return
			}
			statuses[i] = r.Status
		}(i)
	}
	wg.Wait()
	for i, st := range statuses {
		if st != http.StatusOK {
			t.Errorf("concurrent toggle %d status = %d, want 200", i, st)
		}
	}
	if n := s.Count(t, `SELECT count(*) FROM system.module_releases WHERE module_key = $1`, key); n != 1 {
		t.Fatalf("module rows = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM system.module_releases WHERE module_key = $1 AND enabled`, key); n != 1 {
		t.Fatal("final concurrent state not enabled")
	}
	after := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND resource = $2`,
		adminEmail, onResource)
	if after-before != len(statuses) {
		t.Fatalf("audit rows += %d, want %d", after-before, len(statuses))
	}
}
