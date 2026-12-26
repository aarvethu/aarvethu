//go:build integration

package v4ops_test

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

// TestWave5SLAFlows drives the migration-148 SLA endpoints through the real
// router and the RLS-enforced app role on Postgres:
//   - ADM-SLA-CONFIG: draft/activate/version policies, active edits refused,
//     old tasks keep their original policy snapshot and deadline;
//   - COLL-SLA-VIEW / STU-SLA-STATUS: due dates appear for the owning parties
//     only, pause keeps left-over time and resume never resets it;
//   - GUIDE-SLA-VIEW / GUIDE-SLA-ACK: assigned guide sees tasks, empty or
//     repeated acknowledgements are refused without moving the deadline;
//   - SUP-SLA-VERIFY / SUP-SLA-REVIEW / ADM-SLA-REMEDY: scan opens a breach,
//     support verifies and submits a finding (no money), admin approval needs
//     an active policy with a financial authorisation reference.
func TestWave5SLAFlows(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	suffix := harness.Unique(t)

	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.Pool.Exec(ctx, sql, args...); err != nil {
			t.Fatalf("exec %q: %v", sql, err)
		}
	}
	queryID := func(sql string, args ...any) string {
		t.Helper()
		var id string
		if err := s.Pool.QueryRow(ctx, sql, args...).Scan(&id); err != nil {
			t.Fatalf("query %q: %v", sql, err)
		}
		return id
	}

	collegeA := queryID(`INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug, listing_type, listing_published, source_provenance, last_checked_at)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3, 'information_listing', true, 'test', now()) RETURNING id::text`,
		"W5 College A "+suffix, "W5-A-"+suffix, "w5-a-"+suffix)
	collegeB := queryID(`INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug, listing_type, listing_published, source_provenance, last_checked_at)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3, 'information_listing', true, 'test', now()) RETURNING id::text`,
		"W5 College B "+suffix, "W5-B-"+suffix, "w5-b-"+suffix)
	courseID := queryID(`SELECT id::text FROM catalog.courses LIMIT 1`)

	adminEmail := fmt.Sprintf("w5-admin-%s@example.test", suffix)
	adminID := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'admin', 'W5 Admin') RETURNING id::text`, adminEmail)
	supportEmail := fmt.Sprintf("w5-support-%s@example.test", suffix)
	supportID := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'support', 'W5 Support') RETURNING id::text`, supportEmail)
	collegeAEmail := fmt.Sprintf("w5-college-a-%s@example.test", suffix)
	collegeAUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W5 College A', $2::uuid) RETURNING id::text`, collegeAEmail, collegeA)
	collegeBEmail := fmt.Sprintf("w5-college-b-%s@example.test", suffix)
	collegeBUser := queryID(`INSERT INTO platform.users (email, password_hash, role, name, college_id)
		VALUES ($1, 'x', 'college', 'W5 College B', $2::uuid) RETURNING id::text`, collegeBEmail, collegeB)
	guideEmail := fmt.Sprintf("w5-guide-%s@example.test", suffix)
	guideID := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'guide', 'W5 Guide') RETURNING id::text`, guideEmail)
	exec(`INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1::uuid, $2)`, guideID, "W5 Guide "+suffix)
	otherGuideEmail := fmt.Sprintf("w5-guide2-%s@example.test", suffix)
	otherGuideID := queryID(`INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', 'guide', 'W5 Guide 2') RETURNING id::text`, otherGuideEmail)
	studentEmail := fmt.Sprintf("w5-student-%s@example.test", suffix)
	studentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student', 'W5 Student', $2) RETURNING id::text`, studentEmail, "ARV-STU-W5"+suffix)
	otherStudentEmail := fmt.Sprintf("w5-student2-%s@example.test", suffix)
	otherStudentID := queryID(`INSERT INTO platform.users (email, password_hash, role, name, student_id)
		VALUES ($1, 'x', 'student', 'W5 Student 2', $2) RETURNING id::text`, otherStudentEmail, "ARV-STU-W52"+suffix)

	exp := time.Now().Add(time.Hour)
	adminTok := mintWave3Token(t, adminID, adminEmail, "admin", "", exp)
	supportTok := mintWave3Token(t, supportID, supportEmail, "support", "", exp)
	collegeATok := mintWave3Token(t, collegeAUser, collegeAEmail, "college", collegeA, exp)
	collegeBTok := mintWave3Token(t, collegeBUser, collegeBEmail, "college", collegeB, exp)
	guideTok := mintWave3Token(t, guideID, guideEmail, "guide", "", exp)
	otherGuideTok := mintWave3Token(t, otherGuideID, otherGuideEmail, "guide", "", exp)
	studentTok := mintWave3Token(t, studentID, studentEmail, "student", "", exp)
	otherStudentTok := mintWave3Token(t, otherStudentID, otherStudentEmail, "student", "", exp)

	// Two submitted applications at college A (unique per student).
	appA := queryID(`INSERT INTO admissions.applications (app_number, student_id, student_email, college_id, course_id, status)
		VALUES ($1, $2::uuid, $3, $4::uuid, $5::uuid, 'submitted') RETURNING id::text`,
		"W5-A-"+suffix, studentID, studentEmail, collegeA, courseID)
	appB := queryID(`INSERT INTO admissions.applications (app_number, student_id, student_email, college_id, course_id, status)
		VALUES ($1, $2::uuid, $3, $4::uuid, $5::uuid, 'submitted') RETURNING id::text`,
		"W5-B-"+suffix, otherStudentID, otherStudentEmail, collegeA, courseID)

	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM system.sla_remedy_decisions WHERE decided_by IN ($1, $2)`, adminEmail, supportEmail)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM system.sla_remedy_policies WHERE updated_by = $1`, adminEmail)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM system.sla_tasks WHERE college_id IN ($1::uuid, $2::uuid) OR guide_id = $3::uuid`, collegeA, collegeB, guideID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM system.sla_policies WHERE created_by = $1`, adminEmail)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM engagement.notifications WHERE user_email IN ($1, $2)`, studentEmail, collegeAEmail)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM admissions.applications WHERE id IN ($1::uuid, $2::uuid)`, appA, appB)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.leads WHERE college_id = $1::uuid`, collegeA)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7::uuid, $8::uuid)`,
			studentID, otherStudentID, guideID, otherGuideID, collegeAUser, collegeBUser, adminID, supportID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM catalog.colleges WHERE id IN ($1::uuid, $2::uuid)`, collegeA, collegeB)
	}()

	// Before any policy exists the application shows no deadline and no task row.
	res := call(t, s, "GET", "/api/student/applications/sla", studentTok, nil)
	if res.Status != 200 {
		t.Fatalf("student sla before policy want 200, got %d %s", res.Status, res.Body)
	}
	body := wave3JSON(t, res.Body)
	apps, _ := body["applications"].([]any)
	if len(apps) != 1 {
		t.Fatalf("student sla before policy want 1 application, got %d %s", len(apps), res.Body)
	}
	first, _ := apps[0].(map[string]any)
	if first["task_state"] != "awaiting_policy" || first["due_at"] != "" {
		t.Fatalf("before policy want awaiting_policy and empty due_at, got %v", first)
	}

	// ---- ADM-SLA-CONFIG ----
	// Non-admin cannot create or activate.
	res = call(t, s, "POST", "/api/admin/sla/policies", supportTok, []byte(`{"policy_key":"college_decision","due_hours":48}`))
	if res.Status != 403 {
		t.Fatalf("support create policy want 403, got %d %s", res.Status, res.Body)
	}
	// Invalid input refused at the boundary.
	for _, bad := range []string{
		`{"policy_key":"unknown","due_hours":48}`,
		`{"policy_key":"college_decision","due_hours":0}`,
		`{"policy_key":"college_decision","due_hours":48,"bogus":1}`,
	} {
		res = call(t, s, "POST", "/api/admin/sla/policies", adminTok, []byte(bad))
		if res.Status != 400 {
			t.Fatalf("bad policy %s want 400, got %d %s", bad, res.Status, res.Body)
		}
	}
	res = call(t, s, "POST", "/api/admin/sla/policies", adminTok, []byte(`{"policy_key":"college_decision","due_hours":48}`))
	if res.Status != 201 {
		t.Fatalf("create policy v1 want 201, got %d %s", res.Status, res.Body)
	}
	polV1 := int64(wave3JSON(t, res.Body)["id"].(float64))
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/sla/policies/%d/activate", polV1), adminTok, nil)
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "active" {
		t.Fatalf("activate policy v1 want 200 active, got %d %s", res.Status, res.Body)
	}
	// Active policy is immutable; support cannot activate either.
	res = call(t, s, "PUT", fmt.Sprintf("/api/admin/sla/policies/%d", polV1), adminTok, []byte(`{"due_hours":72}`))
	if res.Status != 409 {
		t.Fatalf("update active policy want 409, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/sla/policies/%d/activate", polV1), adminTok, nil)
	if res.Status != 409 {
		t.Fatalf("re-activate active policy want 409, got %d %s", res.Status, res.Body)
	}

	// College opens its tasks: a college_decision task is created from policy v1.
	res = call(t, s, "GET", "/api/college/sla/tasks", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("college tasks want 200, got %d %s", res.Status, res.Body)
	}
	collegeTasks, _ := wave3JSON(t, res.Body)["tasks"].([]any)
	var decTaskID, decDueStr string
	for _, x := range collegeTasks {
		m, _ := x.(map[string]any)
		if m["application_id"] == appA {
			decTaskID, _ = m["decision_state"].(string)
			decDueStr, _ = m["decision_due_at"].(string)
		}
	}
	if decTaskID != "open" || decDueStr == "" {
		t.Fatalf("college decision task for appA want open with due, got %q %q", decTaskID, decDueStr)
	}
	var taskAID string
	var origDue time.Time
	var origVersion int
	if err := s.Pool.QueryRow(ctx, `SELECT id::text, due_at, policy_version FROM system.sla_tasks
		WHERE task_type = 'college_decision' AND subject_id = $1::uuid`, appA).Scan(&taskAID, &origDue, &origVersion); err != nil {
		t.Fatalf("load taskA: %v", err)
	}
	if origVersion != 1 {
		t.Fatalf("taskA policy_version want 1, got %d", origVersion)
	}
	if d := time.Until(origDue); d < 47*time.Hour || d > 49*time.Hour {
		t.Fatalf("taskA due_at want ~48h from now, got %v", d)
	}
	// College B does not see college A's tasks.
	res = call(t, s, "GET", "/api/college/sla/tasks", collegeBTok, nil)
	if res.Status != 200 {
		t.Fatalf("college B tasks want 200, got %d %s", res.Status, res.Body)
	}
	if contains(string(res.Body), appA) {
		t.Fatalf("college B must not see college A's application task: %s", res.Body)
	}
	// Other roles refused.
	res = call(t, s, "GET", "/api/college/sla/tasks", studentTok, nil)
	if res.Status != 403 {
		t.Fatalf("student college tasks want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/college/sla/tasks", "", nil)
	if res.Status != 401 {
		t.Fatalf("unauth college tasks want 401, got %d %s", res.Status, res.Body)
	}

	// Pause for pending student correction: remaining time kept, resume never resets.
	res = call(t, s, "POST", "/api/college/sla/tasks/"+taskAID+"/pause", collegeATok, []byte(`{"reason":""}`))
	if res.Status != 400 {
		t.Fatalf("pause without reason want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/college/sla/tasks/"+taskAID+"/pause", collegeBTok, []byte(`{"reason":"Student correction pending"}`))
	if res.Status != 403 {
		t.Fatalf("other college pause want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/college/sla/tasks/"+taskAID+"/pause", collegeATok, []byte(`{"reason":"Student correction pending"}`))
	if res.Status != 200 {
		t.Fatalf("pause want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/college/sla/tasks", collegeATok, nil)
	foundPaused := false
	for _, x := range wave3JSON(t, res.Body)["tasks"].([]any) {
		m, _ := x.(map[string]any)
		if m["application_id"] == appA && m["paused"] == true && m["pause_reason"] == "Student correction pending" {
			foundPaused = true
		}
	}
	if !foundPaused {
		t.Fatalf("college tasks after pause want paused=true with reason, got %s", res.Body)
	}
	time.Sleep(1100 * time.Millisecond)
	res = call(t, s, "POST", "/api/college/sla/tasks/"+taskAID+"/resume", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("resume want 200, got %d %s", res.Status, res.Body)
	}
	var resumedDue time.Time
	if err := s.Pool.QueryRow(ctx, `SELECT due_at FROM system.sla_tasks WHERE id = $1::uuid`, taskAID).Scan(&resumedDue); err != nil {
		t.Fatalf("load resumed due: %v", err)
	}
	if !resumedDue.After(origDue) {
		t.Fatalf("resume must continue from leftover time (got %v, original %v)", resumedDue, origDue)
	}
	if d := time.Until(resumedDue); d < 47*time.Hour || d > 49*time.Hour {
		t.Fatalf("resume must not reduce or extend the policy window, got %v", d)
	}

	// New policy version: existing task keeps v1 deadline, new task uses v2.
	// Remove appB's v1 task so the next college listing creates it under v2.
	exec(`DELETE FROM system.sla_tasks WHERE task_type = 'college_decision' AND subject_id = $1::uuid`, appB)
	res = call(t, s, "POST", "/api/admin/sla/policies", adminTok, []byte(`{"policy_key":"college_decision","due_hours":24}`))
	if res.Status != 201 {
		t.Fatalf("create policy v2 want 201, got %d %s", res.Status, res.Body)
	}
	polV2 := int64(wave3JSON(t, res.Body)["id"].(float64))
	res = call(t, s, "PUT", fmt.Sprintf("/api/admin/sla/policies/%d", polV2), adminTok, []byte(`{"due_hours":24,"working_days":[1,2,3,4,5,6]}`))
	if res.Status != 200 {
		t.Fatalf("update draft v2 want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/sla/policies/%d/activate", polV2), adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("activate policy v2 want 200, got %d %s", res.Status, res.Body)
	}
	var dueAfterV2 time.Time
	if err := s.Pool.QueryRow(ctx, `SELECT due_at FROM system.sla_tasks WHERE id = $1::uuid`, taskAID).Scan(&dueAfterV2); err != nil {
		t.Fatalf("load due after v2: %v", err)
	}
	if !dueAfterV2.Equal(resumedDue) {
		t.Fatalf("old task deadline changed after new policy version: %v -> %v", resumedDue, dueAfterV2)
	}
	res = call(t, s, "GET", "/api/college/sla/tasks", collegeATok, nil)
	if res.Status != 200 {
		t.Fatalf("college tasks after v2 want 200, got %d %s", res.Status, res.Body)
	}
	var dueB time.Time
	var verB int
	if err := s.Pool.QueryRow(ctx, `SELECT due_at, policy_version FROM system.sla_tasks
		WHERE task_type = 'college_decision' AND subject_id = $1::uuid`, appB).Scan(&dueB, &verB); err != nil {
		t.Fatalf("load taskB: %v", err)
	}
	if verB != 2 {
		t.Fatalf("new task must use policy version 2, got %d", verB)
	}
	if d := time.Until(dueB); d < 23*time.Hour || d > 25*time.Hour {
		t.Fatalf("new task due want ~24h, got %v", d)
	}

	// Student sees the deadline only for their own application.
	res = call(t, s, "GET", "/api/student/applications/sla", studentTok, nil)
	if res.Status != 200 {
		t.Fatalf("student sla want 200, got %d %s", res.Status, res.Body)
	}
	if !contains(string(res.Body), appA) {
		t.Fatalf("student sla must list own application %s: %s", appA, res.Body)
	}
	var ownDue string
	var ownOverdue bool
	for _, x := range wave3JSON(t, res.Body)["applications"].([]any) {
		m, _ := x.(map[string]any)
		if m["application_id"] == appA {
			ownDue, _ = m["due_at"].(string)
			ownOverdue, _ = m["overdue"].(bool)
		}
	}
	if ownDue == "" || ownOverdue {
		t.Fatalf("student sla for appA want due_at set and not overdue, got %q overdue=%v", ownDue, ownOverdue)
	}
	res = call(t, s, "GET", "/api/student/applications/sla", otherStudentTok, nil)
	if res.Status != 200 || contains(string(res.Body), appA) || !contains(string(res.Body), appB) {
		t.Fatalf("other student must see only their own appB SLA: %d %s", res.Status, res.Body)
	}

	// ---- GUIDE-SLA-VIEW / GUIDE-SLA-ACK ----
	// Guide ack policy: 12h, activated.
	res = call(t, s, "POST", "/api/admin/sla/policies", adminTok, []byte(`{"policy_key":"guide_ack","due_hours":12}`))
	if res.Status != 201 {
		t.Fatalf("create guide_ack policy want 201, got %d %s", res.Status, res.Body)
	}
	polGuide := int64(wave3JSON(t, res.Body)["id"].(float64))
	res = call(t, s, "POST", fmt.Sprintf("/api/admin/sla/policies/%d/activate", polGuide), adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("activate guide_ack policy want 200, got %d %s", res.Status, res.Body)
	}
	leadID := queryID(`INSERT INTO crm.leads (student_id, student_email, student_name, college_id, source, price_credits)
		VALUES ($1::uuid, $2, 'W5 Lead Student', $3::uuid, 'profile_view', 10) RETURNING id::text`, studentID, studentEmail, collegeA)
	exec(`INSERT INTO crm.lead_acquisitions (lead_id, guide_id, price_credits) VALUES ($1::uuid, $2::uuid, 10)`, leadID, guideID)

	res = call(t, s, "GET", "/api/guide/sla/tasks", guideTok, nil)
	if res.Status != 200 {
		t.Fatalf("guide tasks want 200, got %d %s", res.Status, res.Body)
	}
	var guideTaskID string
	for _, x := range wave3JSON(t, res.Body)["tasks"].([]any) {
		m, _ := x.(map[string]any)
		if m["task_type"] == "guide_ack" && m["state"] == "open" {
			guideTaskID, _ = m["id"].(string)
			if m["due_at"] == "" {
				t.Fatalf("guide task missing due_at: %v", m)
			}
		}
	}
	if guideTaskID == "" {
		t.Fatalf("guide tasks missing guide_ack task: %s", res.Body)
	}
	var guideOrigDue time.Time
	if err := s.Pool.QueryRow(ctx, `SELECT due_at FROM system.sla_tasks WHERE id = $1::uuid`, guideTaskID).Scan(&guideOrigDue); err != nil {
		t.Fatalf("load guide task: %v", err)
	}
	// Unrelated guide sees no task and cannot acknowledge.
	res = call(t, s, "GET", "/api/guide/sla/tasks", otherGuideTok, nil)
	if res.Status != 200 || contains(string(res.Body), guideTaskID) {
		t.Fatalf("other guide must not see task %s: %d %s", guideTaskID, res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/guide/sla/tasks/"+guideTaskID+"/acknowledge", otherGuideTok, []byte(`{"message":"I will follow up with the student right away."}`))
	if res.Status != 403 {
		t.Fatalf("other guide ack want 403, got %d %s", res.Status, res.Body)
	}
	// Repeated empty acknowledgements refused and deadline unchanged.
	for _, bad := range []string{`{"message":""}`, `{"message":"aaaaaa"}`, `{"message":"ok ok ok"}`} {
		res = call(t, s, "POST", "/api/guide/sla/tasks/"+guideTaskID+"/acknowledge", guideTok, []byte(bad))
		if res.Status != 400 {
			t.Fatalf("empty ack %s want 400, got %d %s", bad, res.Status, res.Body)
		}
	}
	var guideDueAfterBad time.Time
	if err := s.Pool.QueryRow(ctx, `SELECT due_at FROM system.sla_tasks WHERE id = $1::uuid`, guideTaskID).Scan(&guideDueAfterBad); err != nil {
		t.Fatalf("load guide task due: %v", err)
	}
	if !guideDueAfterBad.Equal(guideOrigDue) {
		t.Fatalf("refused acknowledgements must not reset the deadline: %v -> %v", guideOrigDue, guideDueAfterBad)
	}
	// Genuine acknowledgement completes the task without moving the deadline.
	res = call(t, s, "POST", "/api/guide/sla/tasks/"+guideTaskID+"/acknowledge", guideTok, []byte(`{"message":"I have reviewed your options and will call you today."}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "acknowledged" {
		t.Fatalf("valid ack want 200 acknowledged, got %d %s", res.Status, res.Body)
	}
	var guideState string
	var guideDueAfterAck time.Time
	if err := s.Pool.QueryRow(ctx, `SELECT state, due_at FROM system.sla_tasks WHERE id = $1::uuid`, guideTaskID).Scan(&guideState, &guideDueAfterAck); err != nil {
		t.Fatalf("load guide task state: %v", err)
	}
	if guideState != "completed" || !guideDueAfterAck.Equal(guideOrigDue) {
		t.Fatalf("ack state=%s due=%v (was %v), want completed and unchanged due", guideState, guideDueAfterAck, guideOrigDue)
	}
	// Repeat acknowledgement conflicts.
	res = call(t, s, "POST", "/api/guide/sla/tasks/"+guideTaskID+"/acknowledge", guideTok, []byte(`{"message":"I have reviewed your options and will call again."}`))
	if res.Status != 409 {
		t.Fatalf("repeat ack want 409, got %d %s", res.Status, res.Body)
	}

	// ---- SUP-SLA-VERIFY / SUP-SLA-REVIEW / ADM-SLA-REMEDY ----
	// Make taskA overdue and run the support scan by listing the queue.
	exec(`UPDATE system.sla_tasks SET due_at = now() - interval '2 hours' WHERE id = $1::uuid`, taskAID)
	res = call(t, s, "GET", "/api/support/sla/breaches", supportTok, nil)
	if res.Status != 200 {
		t.Fatalf("support breaches want 200, got %d %s", res.Status, res.Body)
	}
	if !contains(string(res.Body), taskAID) && !contains(string(res.Body), "college_decision") {
		t.Fatalf("support queue should include the overdue college_decision breach: %s", res.Body)
	}
	var breachID string
	if err := s.Pool.QueryRow(ctx, `SELECT id::text FROM system.sla_breaches WHERE task_id = $1::uuid`, taskAID).Scan(&breachID); err != nil {
		t.Fatalf("load breach for taskA: %v", err)
	}
	// Student cannot call support/admin endpoints.
	res = call(t, s, "GET", "/api/support/sla/breaches", studentTok, nil)
	if res.Status != 403 {
		t.Fatalf("student support breaches want 403, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/admin/sla/policies", supportTok, nil)
	if res.Status != 200 {
		t.Fatalf("support read policies want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/admin/sla/breaches", supportTok, nil)
	if res.Status != 403 {
		t.Fatalf("support admin breaches want 403, got %d %s", res.Status, res.Body)
	}
	// Support cannot verify without a reason, nor try to attach compensation.
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/verify", supportTok, []byte(`{"note":""}`))
	if res.Status != 400 {
		t.Fatalf("verify without note want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/verify", supportTok, []byte(`{"note":"Deadline missed by two hours","amount_credits":500}`))
	if res.Status != 400 {
		t.Fatalf("verify with unapproved compensation field want 400, got %d %s", res.Status, res.Body)
	}
	var decisionsBefore int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM system.sla_remedy_decisions WHERE breach_id = $1::uuid`, breachID).Scan(&decisionsBefore); err != nil {
		t.Fatalf("count decisions: %v", err)
	}
	if decisionsBefore != 0 {
		t.Fatalf("no remedy decision must exist before verification, got %d", decisionsBefore)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/verify", supportTok, []byte(`{"note":"Original deadline missed by two hours"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "verified" {
		t.Fatalf("verify want 200 verified, got %d %s", res.Status, res.Body)
	}
	// Finding too short refused; reasoned finding reaches admin.
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/finding", supportTok, []byte(`{"finding":"short","evidence_note":""}`))
	if res.Status != 400 {
		t.Fatalf("short finding want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/finding", supportTok, []byte(`{"finding":"College did not decide within the notified 48 hour window.","evidence_note":"task timeline"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "finding_submitted" {
		t.Fatalf("finding want 200 finding_submitted, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachID+"/verify", supportTok, []byte(`{"note":"Second verification attempt"}`))
	if res.Status != 409 {
		t.Fatalf("repeat verify want 409, got %d %s", res.Status, res.Body)
	}
	// Admin remedy approval without any policy is refused and records nothing.
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"approve","note":"Approve the remedy"}`))
	if res.Status != 409 {
		t.Fatalf("approve without remedy policy want 409, got %d %s", res.Status, res.Body)
	}
	// Active policy without financial authorisation refused.
	res = call(t, s, "PUT", "/api/admin/sla/remedy-policies", adminTok, []byte(`{"breach_code":"default","remedy_type":"credit_compensation","amount_credits":50,"amount_inr":0,"financial_authorisation_ref":"","status":"active"}`))
	if res.Status != 200 {
		t.Fatalf("upsert remedy policy want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"approve","note":"Approve the remedy"}`))
	if res.Status != 409 {
		t.Fatalf("approve without financial authorisation want 409, got %d %s", res.Status, res.Body)
	}
	// Policy with authorisation but no value is refused too.
	res = call(t, s, "PUT", "/api/admin/sla/remedy-policies", adminTok, []byte(`{"breach_code":"default","remedy_type":"credit_compensation","amount_credits":0,"amount_inr":0,"financial_authorisation_ref":"FIN-W5-001","status":"active"}`))
	if res.Status != 200 {
		t.Fatalf("upsert remedy policy (no value) want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"approve","note":"Approve the remedy"}`))
	if res.Status != 409 {
		t.Fatalf("approve with zero value want 409, got %d %s", res.Status, res.Body)
	}
	var decisionCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM system.sla_remedy_decisions WHERE breach_id = $1::uuid`, breachID).Scan(&decisionCount); err != nil {
		t.Fatalf("count decisions: %v", err)
	}
	if decisionCount != 0 {
		t.Fatalf("refused remedy attempts must record no decision, got %d", decisionCount)
	}
	// Authorised active policy with a value: one decision recorded and safe notice sent.
	res = call(t, s, "PUT", "/api/admin/sla/remedy-policies", adminTok, []byte(`{"breach_code":"default","remedy_type":"credit_compensation","amount_credits":50,"amount_inr":0,"financial_authorisation_ref":"FIN-W5-001","status":"active"}`))
	if res.Status != 200 {
		t.Fatalf("upsert remedy policy want 200, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "PUT", "/api/admin/sla/remedy-policies", studentTok, []byte(`{"breach_code":"default","remedy_type":"credit_compensation","amount_credits":50,"status":"active"}`))
	if res.Status != 403 {
		t.Fatalf("student upsert remedy policy want 403, got %d %s", res.Status, res.Body)
	}
	// Admin cannot pass a compensation amount in the decision body directly.
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"approve","note":"Approve remedy","amount_credits":999}`))
	if res.Status != 400 {
		t.Fatalf("remedy with arbitrary amount want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"approve","note":"Approved as per policy"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "remedy_approved" {
		t.Fatalf("approve remedy want 200 remedy_approved, got %d %s", res.Status, res.Body)
	}
	var breachStatus, decisionAction, authRef string
	var credits int
	var remedyType string
	if err := s.Pool.QueryRow(ctx, `SELECT b.status, d.action, d.authorisation_ref, d.amount_credits, d.remedy_type
		FROM system.sla_breaches b JOIN system.sla_remedy_decisions d ON d.breach_id = b.id
		WHERE b.id = $1::uuid`, breachID).Scan(&breachStatus, &decisionAction, &authRef, &credits, &remedyType); err != nil {
		t.Fatalf("load remedy decision: %v", err)
	}
	if breachStatus != "remedy_approved" || decisionAction != "approved" || authRef != "FIN-W5-001" || credits != 50 || remedyType != "credit_compensation" {
		t.Fatalf("decision rows mismatch: %s %s %s %d %s", breachStatus, decisionAction, authRef, credits, remedyType)
	}
	var noticeCount int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM engagement.notifications WHERE user_email = $1 AND text LIKE '%remedy decision%'`, studentEmail).Scan(&noticeCount); err != nil {
		t.Fatalf("count notifications: %v", err)
	}
	if noticeCount < 1 {
		t.Fatalf("student must receive one safe remedy notice, got %d", noticeCount)
	}
	// Repeat decision conflicts.
	res = call(t, s, "POST", "/api/admin/sla/breaches/"+breachID+"/remedy", adminTok, []byte(`{"action":"decline","note":"Changed mind"}`))
	if res.Status != 409 {
		t.Fatalf("second remedy decision want 409, got %d %s", res.Status, res.Body)
	}
	// Student SLA view now shows the breach state and escalation help.
	res = call(t, s, "GET", "/api/student/applications/sla", studentTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "remedy_approved") || !contains(string(res.Body), "no automatic admission, charge or refund") {
		t.Fatalf("student sla after breach want breach state and escalation help: %d %s", res.Status, res.Body)
	}
	// Admin lists policies and remedy policies.
	res = call(t, s, "GET", "/api/admin/sla/policies", adminTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "college_decision") || !contains(string(res.Body), "guide_ack") {
		t.Fatalf("admin policies list: %d %s", res.Status, res.Body)
	}
	res = call(t, s, "GET", "/api/admin/sla/remedy-policies", adminTok, nil)
	if res.Status != 200 || !contains(string(res.Body), "FIN-W5-001") {
		t.Fatalf("admin remedy policies list: %d %s", res.Status, res.Body)
	}

	// ---- Reject path on a second overdue application ----
	exec(`UPDATE system.sla_tasks SET due_at = now() - interval '1 hour' WHERE task_type = 'college_decision' AND subject_id = $1::uuid`, appB)
	res = call(t, s, "GET", "/api/support/sla/breaches", supportTok, nil)
	if res.Status != 200 {
		t.Fatalf("support scan second breach: %d %s", res.Status, res.Body)
	}
	var breachB string
	if err := s.Pool.QueryRow(ctx, `SELECT b.id::text FROM system.sla_breaches b JOIN system.sla_tasks t ON t.id = b.task_id
		WHERE t.subject_id = $1::uuid AND b.status = 'open'`, appB).Scan(&breachB); err != nil {
		t.Fatalf("load second breach: %v", err)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachB+"/reject", supportTok, []byte(`{"reason":""}`))
	if res.Status != 400 {
		t.Fatalf("reject without reason want 400, got %d %s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachB+"/reject", supportTok, []byte(`{"reason":"College had a recorded public holiday pause"}`))
	if res.Status != 200 || wave3JSON(t, res.Body)["status"] != "rejected" {
		t.Fatalf("reject want 200 rejected, got %d %s", res.Status, res.Body)
	}
	var rejectedNote string
	if err := s.Pool.QueryRow(ctx, `SELECT status || ':' || reject_reason FROM system.sla_breaches WHERE id = $1::uuid`, breachB).Scan(&rejectedNote); err != nil {
		t.Fatalf("load rejected breach: %v", err)
	}
	if rejectedNote != "rejected:College had a recorded public holiday pause" {
		t.Fatalf("rejected breach mismatch: %s", rejectedNote)
	}
	var rejectedDecisions int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM system.sla_remedy_decisions WHERE breach_id = $1::uuid`, breachB).Scan(&rejectedDecisions); err != nil || rejectedDecisions != 0 {
		t.Fatalf("rejected claim must record no remedy decision, got %d (err %v)", rejectedDecisions, err)
	}
	// Rejected claim cannot be verified afterwards.
	res = call(t, s, "POST", "/api/support/sla/breaches/"+breachB+"/verify", supportTok, []byte(`{"note":"Try to verify after reject"}`))
	if res.Status != 409 {
		t.Fatalf("verify rejected claim want 409, got %d %s", res.Status, res.Body)
	}
}
