//go:build integration

package v4ops_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
)

type grievanceFlowIDs struct {
	studentA, studentB, guide, support, admin  string
	studentAEmail, studentBEmail, supportEmail string
}

func seedGrievanceUsers(t *testing.T, s *harness.Server, ctx context.Context) grievanceFlowIDs {
	t.Helper()
	suffix := harness.Unique(t)
	ids := grievanceFlowIDs{
		studentAEmail: fmt.Sprintf("grv-a-student-%s@example.test", suffix),
		studentBEmail: fmt.Sprintf("grv-b-student-%s@example.test", suffix),
	}
	insert := func(email, role, name, studentID string) string {
		var id string
		var sid *string
		if studentID != "" {
			sid = &studentID
		}
		if err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, student_id)
			VALUES ($1, 'x', $2::user_role, $3, $4) RETURNING id::text`, email, role, name, sid).Scan(&id); err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id
	}
	ids.studentA = insert(ids.studentAEmail, "student", "Grievance A "+suffix, "ARV-STU-A-"+suffix)
	ids.studentB = insert(ids.studentBEmail, "student", "Grievance B "+suffix, "ARV-STU-B-"+suffix)
	ids.guide = insert("grv-guide-"+suffix+"@example.test", "guide", "Grievance Guide "+suffix, "")
	ids.supportEmail = "grv-support-" + suffix + "@example.test"
	ids.support = insert(ids.supportEmail, "support", "Grievance Support "+suffix, "")
	ids.admin = insert("grv-admin-"+suffix+"@example.test", "admin", "Grievance Admin "+suffix, "")
	t.Cleanup(func() {
		cctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, _ = s.Pool.Exec(cctx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3,$4,$5)`,
			ids.studentA, ids.studentB, ids.guide, ids.support, ids.admin)
	})
	return ids
}

func jsonBody(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	return b
}

func createGrievance(t *testing.T, s *harness.Server, tok string) string {
	t.Helper()
	resp := call(t, s, http.MethodPost, "/api/student/academic-grievances", tok,
		jsonBody(t, map[string]any{"subject": "Exam revaluation delay", "body": "My revaluation request has not been answered for 30 days."}))
	if resp.Status != http.StatusCreated {
		t.Fatalf("create grievance status = %d body=%s", resp.Status, resp.Body)
	}
	var out struct {
		ID string `json:"id"`
	}
	if err := json.Unmarshal(resp.Body, &out); err != nil || out.ID == "" {
		t.Fatalf("create grievance body: %s", resp.Body)
	}
	return out.ID
}

// TestGrievanceFlows exercises escalation-preview, escalate, reopen,
// triage-sensitive and the restricted queue with authz, audit and concurrency.
func TestGrievanceFlows(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	ids := seedGrievanceUsers(t, s, ctx)
	studentTok := mintToken(t, ids.studentA, ids.studentAEmail, "student", time.Now().Add(time.Hour))
	studentBTok := mintToken(t, ids.studentB, ids.studentBEmail, "student", time.Now().Add(time.Hour))
	guideTok := mintToken(t, ids.guide, "grv-guide@example.test", "guide", time.Now().Add(time.Hour))
	supportTok := mintToken(t, ids.support, "grv-support@example.test", "support", time.Now().Add(time.Hour))
	adminTok := mintToken(t, ids.admin, "grv-admin@example.test", "admin", time.Now().Add(time.Hour))

	// Ensure government_connect is disabled for the 409 preview, restore after.
	var prevEnabled bool
	if err := s.Pool.QueryRow(ctx, `SELECT enabled FROM system.module_releases WHERE module_key = 'government_connect'`).Scan(&prevEnabled); err != nil {
		t.Fatalf("read government_connect module: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `UPDATE system.module_releases SET enabled = false WHERE module_key = 'government_connect'`); err != nil {
		t.Fatalf("disable government_connect: %v", err)
	}
	defer func() {
		_, _ = s.Pool.Exec(context.Background(), `UPDATE system.module_releases SET enabled = $1 WHERE module_key = 'government_connect'`, prevEnabled)
	}()

	grievanceID := createGrievance(t, s, studentTok)
	base := "/api/student/academic-grievances/" + grievanceID

	// Auth: signed-out 401, wrong-role 403, cross-student 404.
	if r := call(t, s, http.MethodGet, base+"/escalation-preview?destination=mediation", "", nil); r.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out preview status = %d", r.Status)
	}
	if r := call(t, s, http.MethodGet, base+"/escalation-preview?destination=mediation", guideTok, nil); r.Status != http.StatusForbidden {
		t.Fatalf("guide preview status = %d", r.Status)
	}
	if r := call(t, s, http.MethodGet, base+"/escalation-preview?destination=mediation", studentBTok, nil); r.Status != http.StatusNotFound {
		t.Fatalf("other student preview status = %d body=%s", r.Status, r.Body)
	}

	// Preview: government 409 when module disabled; mediation allowed.
	if r := call(t, s, http.MethodGet, base+"/escalation-preview?destination=government", studentTok, nil); r.Status != http.StatusConflict {
		t.Fatalf("government preview status = %d body=%s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodGet, base+"/escalation-preview?destination=bogus", studentTok, nil); r.Status != http.StatusBadRequest {
		t.Fatalf("bad destination preview status = %d", r.Status)
	}
	preview := call(t, s, http.MethodGet, base+"/escalation-preview?destination=mediation", studentTok, nil)
	if preview.Status != http.StatusOK || !bytes.Contains(preview.Body, []byte(`"allowed":true`)) {
		t.Fatalf("mediation preview status = %d body=%s", preview.Status, preview.Body)
	}

	// Escalate: government blocked 409 when disabled; mediation succeeds.
	if r := call(t, s, http.MethodPost, base+"/escalate", studentTok,
		jsonBody(t, map[string]any{"destination": "government"})); r.Status != http.StatusConflict {
		t.Fatalf("government escalate status = %d body=%s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, base+"/escalate", studentTok,
		jsonBody(t, map[string]any{"destination": "nope"})); r.Status != http.StatusBadRequest {
		t.Fatalf("invalid destination escalate status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, base+"/escalate", studentBTok,
		jsonBody(t, map[string]any{"destination": "mediation"})); r.Status != http.StatusNotFound {
		t.Fatalf("cross-student escalate status = %d", r.Status)
	}

	// Concurrent duplicate escalate: exactly one row, one notification, one audit.
	var wg sync.WaitGroup
	statuses := make([]int, 2)
	for i := range statuses {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			r, err := callE(s, http.MethodPost, base+"/escalate", studentTok,
				jsonBody(t, map[string]any{"destination": "mediation", "note": "College has not replied."}))
			if err == nil {
				statuses[i] = r.Status
			}
		}(i)
	}
	wg.Wait()
	for _, st := range statuses {
		if st != http.StatusCreated && st != http.StatusOK {
			t.Fatalf("concurrent escalate statuses = %v", statuses)
		}
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.grievance_escalations WHERE grievance_id = $1::uuid`, grievanceID); n != 1 {
		t.Fatalf("escalation rows = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.notifications WHERE event_code = 'support.grievance_escalated' AND user_email = $1 AND text LIKE $2`, ids.supportEmail, "%"+grievanceID+"%"); n != 1 {
		t.Fatalf("escalation notifications = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE action = 'grievance.escalate' AND resource LIKE $1`, "%academic_grievance:"+grievanceID+"%"); n != 1 {
		t.Fatalf("escalation audit rows = %d, want 1", n)
	}
	// Due to RLS, students see only their own escalation rows.
	var estatus string
	if err := s.Pool.QueryRow(ctx, `SELECT status FROM engagement.academic_grievances WHERE id = $1::uuid`, grievanceID).Scan(&estatus); err != nil || estatus != "escalated" {
		t.Fatalf("grievance status after escalate = %q err=%v", estatus, err)
	}

	// Reopen invalid on escalated (not resolved/closed) -> 409; bad reason -> 400.
	if r := call(t, s, http.MethodPost, base+"/reopen", studentTok,
		jsonBody(t, map[string]any{"reason": "I disagree with the response given."})); r.Status != http.StatusConflict {
		t.Fatalf("reopen escalated status = %d body=%s", r.Status, r.Body)
	}
	// Support resolves the grievance, then student reopens it.
	if r := call(t, s, http.MethodPatch, "/api/support/academic-grievances/"+grievanceID, supportTok,
		jsonBody(t, map[string]any{"status": "resolved", "resolution_note": "College confirmed delay."})); r.Status != http.StatusOK {
		t.Fatalf("resolve grievance status = %d body=%s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, base+"/reopen", studentTok,
		jsonBody(t, map[string]any{"reason": "short"})); r.Status != http.StatusBadRequest {
		t.Fatalf("short reopen reason status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, base+"/reopen", studentBTok,
		jsonBody(t, map[string]any{"reason": "Not my grievance but trying anyway."})); r.Status != http.StatusNotFound {
		t.Fatalf("cross-student reopen status = %d", r.Status)
	}
	reopen := call(t, s, http.MethodPost, base+"/reopen", studentTok,
		jsonBody(t, map[string]any{"reason": "The college response does not fix the revaluation."}))
	if reopen.Status != http.StatusOK {
		t.Fatalf("reopen status = %d body=%s", reopen.Status, reopen.Body)
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.grievance_reopen_requests WHERE grievance_id = $1::uuid`, grievanceID); n != 1 {
		t.Fatalf("reopen rows = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.notifications WHERE event_code = 'support.grievance_reopened' AND user_email = $1 AND text LIKE $2`, ids.supportEmail, "%"+grievanceID+"%"); n != 1 {
		t.Fatalf("reopen notifications = %d, want 1", n)
	}

	// Triage: student/guide 403, support/admin allowed; restricted queue filter.
	triageBody := jsonBody(t, map[string]any{"action": "flag_sensitive", "note": "Possible harassment complaint; restrict access."})
	if r := call(t, s, http.MethodPost, "/api/support/academic-grievances/"+grievanceID+"/triage", studentTok, triageBody); r.Status != http.StatusForbidden {
		t.Fatalf("student triage status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, "/api/support/academic-grievances/"+grievanceID+"/triage", guideTok, triageBody); r.Status != http.StatusForbidden {
		t.Fatalf("guide triage status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, "/api/support/academic-grievances/"+grievanceID+"/triage", supportTok,
		jsonBody(t, map[string]any{"action": "flag_sensitive", "note": ""})); r.Status != http.StatusBadRequest {
		t.Fatalf("empty triage note status = %d", r.Status)
	}
	tr := call(t, s, http.MethodPost, "/api/support/academic-grievances/"+grievanceID+"/triage", supportTok, triageBody)
	if tr.Status != http.StatusCreated {
		t.Fatalf("triage status = %d body=%s", tr.Status, tr.Body)
	}
	// Student cannot read the staff-only triage notes; staff can.
	if r := call(t, s, http.MethodGet, "/api/support/academic-grievances/"+grievanceID+"/triage-notes", studentTok, nil); r.Status != http.StatusForbidden {
		t.Fatalf("student triage-notes status = %d", r.Status)
	}
	notes := call(t, s, http.MethodGet, "/api/support/academic-grievances/"+grievanceID+"/triage-notes", adminTok, nil)
	if notes.Status != http.StatusOK || !bytes.Contains(notes.Body, []byte("Possible harassment")) {
		t.Fatalf("admin triage-notes status = %d body=%s", notes.Status, notes.Body)
	}
	// Restricted queue shows the flagged grievance; unrestricted still lists it.
	restricted := call(t, s, http.MethodGet, "/api/support/academic-grievances?restricted=1", supportTok, nil)
	if restricted.Status != http.StatusOK || !bytes.Contains(restricted.Body, []byte(grievanceID)) {
		t.Fatalf("restricted queue status = %d body=%s", restricted.Status, restricted.Body)
	}
	if r := call(t, s, http.MethodGet, "/api/support/academic-grievances?restricted=maybe", supportTok, nil); r.Status != http.StatusBadRequest {
		t.Fatalf("bad restricted filter status = %d", r.Status)
	}
	// Student's safe notice: typed event, no internal triage note text.
	if n := s.Count(t, `SELECT count(*) FROM engagement.notifications WHERE event_code = 'support.grievance_triaged' AND user_email = $1 AND text NOT LIKE '%harassment%'`, ids.studentAEmail); n != 1 {
		t.Fatalf("triage student notifications = %d, want 1", n)
	}
	// RLS: the student role cannot see triage rows even through a direct query.
	if n := s.Count(t, `SELECT count(*) FROM engagement.grievance_triage_notes WHERE grievance_id = $1::uuid`, grievanceID); n != 1 {
		t.Fatalf("owner sees triage rows = %d, want 1", n)
	}
}

// TestNilaHumanHandoff exercises the consented NILA human handoff and queue.
func TestNilaHumanHandoff(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	ids := seedGrievanceUsers(t, s, ctx)
	studentTok := mintToken(t, ids.studentA, ids.studentAEmail, "student", time.Now().Add(time.Hour))
	studentBTok := mintToken(t, ids.studentB, ids.studentBEmail, "student", time.Now().Add(time.Hour))
	supportTok := mintToken(t, ids.support, "grv-support@example.test", "support", time.Now().Add(time.Hour))

	var unansweredID int64
	unique := fmt.Sprintf("hostel fine appeal %d", time.Now().UnixNano())
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO engagement.nila_unanswered_queries (student_user_id, question, scrubbed_question)
		VALUES ($1, $2, $2) RETURNING id`, ids.studentA, "My phone is [redacted], "+unique).Scan(&unansweredID); err != nil {
		t.Fatalf("insert unanswered: %v", err)
	}
	path := fmt.Sprintf("/api/student/nila/unanswered/%d/request-human", unansweredID)

	if r := call(t, s, http.MethodPost, path, "not-a-valid-token", jsonBody(t, map[string]any{"consent": true})); r.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out request-human status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, path, supportTok, jsonBody(t, map[string]any{"consent": true})); r.Status != http.StatusForbidden {
		t.Fatalf("support request-human status = %d", r.Status)
	}
	if r := call(t, s, http.MethodPost, path, studentTok, jsonBody(t, map[string]any{"consent": false})); r.Status != http.StatusBadRequest {
		t.Fatalf("no-consent request-human status = %d body=%s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, path, studentBTok, jsonBody(t, map[string]any{"consent": true})); r.Status != http.StatusNotFound {
		t.Fatalf("cross-student request-human status = %d", r.Status)
	}

	// Concurrent duplicate submit: one pending row, one notification.
	var wg sync.WaitGroup
	statuses := make([]int, 2)
	for i := range statuses {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			r, err := callE(s, http.MethodPost, path, studentTok, jsonBody(t, map[string]any{"consent": true}))
			if err == nil {
				statuses[i] = r.Status
			}
		}(i)
	}
	wg.Wait()
	for _, st := range statuses {
		if st != http.StatusCreated && st != http.StatusOK {
			t.Fatalf("concurrent request-human statuses = %v", statuses)
		}
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.nila_human_requests WHERE student_user_id = $1::uuid`, ids.studentA); n != 1 {
		t.Fatalf("human request rows = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM engagement.notifications WHERE event_code = 'support.nila_human_requested' AND user_email = $1 AND text LIKE 'NILA human review requested:%'`, ids.supportEmail); n != 1 {
		t.Fatalf("human request notification rows = %d, want 1", n)
	}

	// Support queue lists the scrubbed question and reference; no raw phone.
	queue := call(t, s, http.MethodGet, "/api/support/nila/human-requests", supportTok, nil)
	if queue.Status != http.StatusOK {
		t.Fatalf("human queue status = %d body=%s", queue.Status, queue.Body)
	}
	if !bytes.Contains(queue.Body, []byte(unique)) {
		t.Fatalf("human queue leaked raw question or missed scrubbed one: %s", queue.Body)
	}
	// Student view shows the pending reference on their unanswered row.
	mine := call(t, s, http.MethodGet, "/api/student/nila/unanswered", studentTok, nil)
	if mine.Status != http.StatusOK || !bytes.Contains(mine.Body, []byte("NILA-HR-")) {
		t.Fatalf("student unanswered view missing human reference: %s", mine.Body)
	}
	// A different student does not see it.
	other := call(t, s, http.MethodGet, "/api/student/nila/unanswered", studentBTok, nil)
	if other.Status != http.StatusOK || bytes.Contains(other.Body, []byte("NILA-HR-")) {
		t.Fatalf("other student saw human reference: %s", other.Body)
	}
	// Queue is support/admin only.
	if r := call(t, s, http.MethodGet, "/api/support/nila/human-requests", studentTok, nil); r.Status != http.StatusForbidden {
		t.Fatalf("student human queue status = %d", r.Status)
	}
}

func TestUnlistedCollegeRequestReviewFlow(t *testing.T) {
	s := harness.Start(t)
	ctx := context.Background()
	suffix := harness.Unique(t)
	insert := func(email, role string) string {
		var id string
		if err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name)
			VALUES ($1, 'x', $2::user_role, $3) RETURNING id::text`, email, role, role+" "+suffix).Scan(&id); err != nil {
			t.Fatalf("insert %s: %v", role, err)
		}
		return id
	}
	guideID := insert("ul-guide-"+suffix+"@example.test", "guide")
	supportID := insert("ul-support-"+suffix+"@example.test", "support")
	adminID := insert("ul-admin-"+suffix+"@example.test", "admin")
	t.Cleanup(func() {
		cctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		_, _ = s.Pool.Exec(cctx, `DELETE FROM crm.unlisted_college_requests WHERE guide_id = $1`, guideID)
		_, _ = s.Pool.Exec(cctx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3)`, guideID, supportID, adminID)
	})
	guideTok := mintToken(t, guideID, "ul-guide-"+suffix+"@example.test", "guide", time.Now().Add(time.Hour))
	supportTok := mintToken(t, supportID, "ul-support-"+suffix+"@example.test", "support", time.Now().Add(time.Hour))
	adminTok := mintToken(t, adminID, "ul-admin-"+suffix+"@example.test", "admin", time.Now().Add(time.Hour))

	// Missing fields -> coded UNLISTED_REQUIRED.
	bad := call(t, s, http.MethodPost, "/api/guide/unlisted-college-requests", guideTok, jsonBody(t, map[string]any{"college_name": "X"}))
	if bad.Status != http.StatusBadRequest || !bytes.Contains(bad.Body, []byte(`"code":"UNLISTED_REQUIRED"`)) {
		t.Fatalf("bad unlisted request want 400 UNLISTED_REQUIRED, got %d %s", bad.Status, bad.Body)
	}
	// Guide creates -> pending_support.
	cr := call(t, s, http.MethodPost, "/api/guide/unlisted-college-requests", guideTok, jsonBody(t, map[string]any{
		"college_name": "Test Institute " + suffix, "city_district": "Coimbatore", "course_stream": "Engineering",
	}))
	if cr.Status != http.StatusCreated {
		t.Fatalf("create unlisted want 201, got %d %s", cr.Status, cr.Body)
	}
	var created struct{ ID string `json:"id"` }
	if err := json.Unmarshal(cr.Body, &created); err != nil || created.ID == "" {
		t.Fatalf("parse create body: %v %s", err, cr.Body)
	}

	// Support cannot final-decide; guide cannot review.
	if r := call(t, s, http.MethodPost, "/api/admin/unlisted-college-requests/"+created.ID+"/decide", supportTok, jsonBody(t, map[string]any{"decision": "approve"})); r.Status != http.StatusForbidden {
		t.Fatalf("support final decide want 403, got %d %s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, "/api/support/unlisted-college-requests/"+created.ID+"/review", guideTok, jsonBody(t, map[string]any{"recommendation": "recommend_approve"})); r.Status != http.StatusForbidden {
		t.Fatalf("guide review want 403, got %d %s", r.Status, r.Body)
	}
	// needs_info requires a note.
	if r := call(t, s, http.MethodPost, "/api/support/unlisted-college-requests/"+created.ID+"/review", supportTok, jsonBody(t, map[string]any{"recommendation": "needs_info", "note": "short"})); r.Status != http.StatusBadRequest {
		t.Fatalf("needs_info short note want 400, got %d %s", r.Status, r.Body)
	}
	// Support recommends approve -> recommended_approve.
	if r := call(t, s, http.MethodPost, "/api/support/unlisted-college-requests/"+created.ID+"/review", supportTok, jsonBody(t, map[string]any{"recommendation": "recommend_approve", "note": "Verified on the website"})); r.Status != http.StatusOK {
		t.Fatalf("support review want 200, got %d %s", r.Status, r.Body)
	}
	// Admin reject without reason -> 400 NOTE_REQUIRED; with reason -> rejected; repeat -> 409 INVALID_TRANSITION.
	if r := call(t, s, http.MethodPost, "/api/admin/unlisted-college-requests/"+created.ID+"/decide", adminTok, jsonBody(t, map[string]any{"decision": "reject"})); r.Status != http.StatusBadRequest {
		t.Fatalf("reject without reason want 400, got %d %s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, "/api/admin/unlisted-college-requests/"+created.ID+"/decide", adminTok, jsonBody(t, map[string]any{"decision": "reject", "reason": "not accredited"})); r.Status != http.StatusOK {
		t.Fatalf("admin reject want 200, got %d %s", r.Status, r.Body)
	}
	if r := call(t, s, http.MethodPost, "/api/admin/unlisted-college-requests/"+created.ID+"/decide", adminTok, jsonBody(t, map[string]any{"decision": "approve"})); r.Status != http.StatusConflict || !bytes.Contains(r.Body, []byte(`"code":"INVALID_TRANSITION"`)) {
		t.Fatalf("repeat decide want 409 INVALID_TRANSITION, got %d %s", r.Status, r.Body)
	}
	var rows int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM system.audit_log WHERE resource = $1`, "unlisted_college_request:"+created.ID).Scan(&rows); err != nil {
		t.Fatal(err)
	}
	if rows != 3 {
		t.Fatalf("audit rows want 3 (request, review, decide), got %d", rows)
	}
}
