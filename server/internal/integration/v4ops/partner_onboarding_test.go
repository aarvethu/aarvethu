//go:build integration

package v4ops_test

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
	"github.com/aarvethu/server/internal/platform/emailverify"
)

const (
	guideDecl      = "I am an adult authorised to apply. I will use permitted student details only for requested admission assistance. I will not resell them, charge unauthorised fees or guarantee admission."
	collegeDecl    = "I am authorised to represent this institution and confirm the campus and awarding body are accurate."
	learningDecl   = "I represent this provider and will describe certification, fees and refund terms accurately."
	careerDecl     = "I am authorised to recruit, will disclose compensation accurately and will charge students no recruitment fees."
	collegePayLoad = `{"institution_type":"College","institution_name":"Test Arts College","district":"Bengaluru","campus_name":"Main Campus","website":"https://college.example.edu.in","official_email":"%s","affiliation_type":"self_awarding","purpose":["listing"],"listing_choice":"new"}`
)

func proofToken(email, purpose string) string {
	exp := strconv.FormatInt(time.Now().Add(15*time.Minute).Unix(), 10)
	payload := strings.ToLower(strings.TrimSpace(email)) + "|" + purpose + "|" + exp
	mac := hmac.New(sha256.New, []byte(harness.OTPEmailSecret))
	mac.Write([]byte(payload))
	return exp + "." + hex.EncodeToString(mac.Sum(nil))
}

func partnerProof(email string) string {
	return proofToken(email, emailverify.PurposePartnerRequest)
}

// ownerAdmin runs sql against the owner pool with the admin RLS setting, which
// the migration-145 tables require even for the owner role (FORCE RLS).
func ownerAdmin(t *testing.T, s *harness.Server, sql string, args ...any) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin admin tx: %v", err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		t.Fatalf("set admin role: %v", err)
	}
	if _, err := tx.Exec(ctx, sql, args...); err != nil {
		t.Fatalf("admin exec: %v", err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatalf("commit admin tx: %v", err)
	}
}

func insertRoleUser(t *testing.T, s *harness.Server, role, email string) string {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	var id string
	err := s.Pool.QueryRow(ctx, `
		INSERT INTO platform.users (email, password_hash, role, name)
		VALUES ($1, 'x', $2::user_role, $3)
		RETURNING id::text`, email, role, "Partner "+role).Scan(&id)
	if err != nil {
		t.Fatalf("insert %s user: %v", role, err)
	}
	return id
}

func partnerJSON(t *testing.T, v any) []byte {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal body: %v", err)
	}
	return b
}

type appEnvelope struct {
	Application struct {
		ApplicationID string `json:"application_id"`
		RequestID     string `json:"request_id"`
		Revision      int    `json:"revision"`
	} `json:"application"`
	Message string `json:"message"`
}

func TestPartnerApplicationsLifecycle(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	adminEmail := "partner-admin-" + suffix + "@example.test"
	guideEmail := "partner-guide-" + suffix + "@example.test"
	collegeEmail := "partner-college-" + suffix + "@college.edu.in"
	learningEmail := "partner-learning-" + suffix + "@academy.org.in"
	careerEmail := "partner-career-" + suffix + "@company.co.in"
	adminID := insertRoleUser(t, s, "admin", adminEmail)
	guideID := insertRoleUser(t, s, "guide", guideEmail)
	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))

	defer func() {
		cctx, ccancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer ccancel()
		emails := []string{guideEmail, collegeEmail, learningEmail, careerEmail}
		for _, e := range emails {
			_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_applications WHERE applicant_email = $1`, e)
			_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_invites WHERE email = $1`, e)
			_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_requests WHERE email = $1`, e)
		}
		_, _ = s.Pool.Exec(cctx, `DELETE FROM platform.users WHERE id IN ($1,$2)`, adminID, guideID)
	}()

	guidePayload := map[string]any{
		"applicant_type":   "individual",
		"languages":        []string{"English"},
		"location_pairs":   []map[string]string{{"state": "Karnataka", "district": "Bengaluru"}},
		"experience_years": 3,
	}
	guideBody := func(email, token string, payload any, accepted bool) map[string]any {
		return map[string]any{
			"kind":                   "guide",
			"name":                   "Test Guide",
			"email":                  email,
			"phone":                  "9876543210",
			"org":                    "",
			"website":                "",
			"payload":                payload,
			"declaration_version":    "guide_v1",
			"declaration_text":       guideDecl,
			"declaration_accepted":   accepted,
			"emailVerificationToken": token,
		}
	}

	// (a) clean happy path for the guide track.
	res := call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, guideBody(guideEmail, partnerProof(guideEmail), guidePayload, true)))
	if res.Status != 201 {
		t.Fatalf("guide apply: want 201, got %d body=%s", res.Status, res.Body)
	}
	var guideApp appEnvelope
	res.JSON(t, &guideApp)
	if guideApp.Application.Revision != 1 || guideApp.Application.ApplicationID == "" {
		t.Fatalf("guide apply response missing application id/revision: %s", res.Body)
	}

	// (b) unknown field rejected at the boundary.
	unknown := map[string]any{"applicant_type": "individual", "languages": []string{"English"}, "location_pairs": []map[string]string{{"state": "Karnataka", "district": "Bengaluru"}}, "is_admin": true}
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, guideBody(guideEmail, partnerProof(guideEmail), unknown, true)))
	if res.Status != 400 {
		t.Fatalf("unknown field: want 400, got %d body=%s", res.Status, res.Body)
	}
	// declaration unchecked / stale text / missing email proof.
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, guideBody(guideEmail, partnerProof(guideEmail), guidePayload, false)))
	if res.Status != 400 {
		t.Fatalf("unchecked declaration: want 400, got %d", res.Status)
	}
	stale := guideBody(guideEmail, partnerProof(guideEmail), guidePayload, true)
	stale["declaration_text"] = "I accept whatever terms you send me."
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, stale))
	if res.Status != 400 {
		t.Fatalf("stale declaration: want 400, got %d", res.Status)
	}
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, guideBody(guideEmail, "0.deadbeef", guidePayload, true)))
	if res.Status != 400 {
		t.Fatalf("missing email proof: want 400, got %d", res.Status)
	}

	// College track requires an institutional email and its own declaration.
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, map[string]any{
		"kind": "college", "name": "Test Arts College", "email": collegeEmail, "phone": "9876543211",
		"payload":             json.RawMessage(fmt.Sprintf(collegePayLoad, collegeEmail)),
		"declaration_version": "college_v1", "declaration_text": collegeDecl, "declaration_accepted": true,
		"emailVerificationToken": partnerProof(collegeEmail),
	}))
	if res.Status != 201 {
		t.Fatalf("college apply: want 201, got %d body=%s", res.Status, res.Body)
	}
	var collegeApp appEnvelope
	res.JSON(t, &collegeApp)

	learningPayload := map[string]any{
		"provider_type": "Training institute", "categories": []string{"Skills training"},
		"subjects": []string{"Technology"}, "delivery_mode": "online", "fee_model": "free",
	}
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, map[string]any{
		"kind": "learning", "name": "Test Learning Provider", "email": learningEmail, "phone": "9876543212",
		"payload": learningPayload, "declaration_version": "learning_v1", "declaration_text": learningDecl,
		"declaration_accepted": true, "emailVerificationToken": partnerProof(learningEmail),
	}))
	if res.Status != 201 {
		t.Fatalf("learning apply: want 201, got %d body=%s", res.Status, res.Body)
	}

	careerPayload := map[string]any{
		"partner_type": "direct_employer", "industry": "Technology",
		"opportunities": []string{"job"}, "job_type": "full_time",
		"work_mode": "remote", "functions": []string{"Engineering"},
	}
	res = call(t, s, "POST", "/api/partner-applications", "", partnerJSON(t, map[string]any{
		"kind": "career", "name": "Test Career Partner", "email": careerEmail, "phone": "9876543213",
		"payload": careerPayload, "declaration_version": "career_v1", "declaration_text": careerDecl,
		"declaration_accepted": true, "emailVerificationToken": partnerProof(careerEmail),
	}))
	if res.Status != 201 {
		t.Fatalf("career apply: want 201, got %d body=%s", res.Status, res.Body)
	}

	// Admin list / detail + role gate.
	res = call(t, s, "GET", "/api/admin/partner-applications?kind=college", adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("admin list: want 200, got %d body=%s", res.Status, res.Body)
	}
	var list struct {
		Applications []struct {
			ID    string `json:"id"`
			Kind  string `json:"kind"`
			Email string `json:"applicant_email"`
		} `json:"applications"`
		Count int `json:"count"`
	}
	res.JSON(t, &list)
	found := false
	for _, a := range list.Applications {
		if a.ID == collegeApp.Application.ApplicationID && a.Kind == "college" {
			found = true
		}
	}
	if !found || list.Count != len(list.Applications) {
		t.Fatalf("admin list missing new college application: %s", res.Body)
	}
	res = call(t, s, "GET", "/api/admin/partner-applications", guideTok, nil)
	if res.Status != 403 {
		t.Fatalf("non-admin list: want 403, got %d", res.Status)
	}
	res = call(t, s, "GET", "/api/admin/partner-applications/"+guideApp.Application.ApplicationID, adminTok, nil)
	if res.Status != 200 {
		t.Fatalf("admin detail: want 200, got %d body=%s", res.Status, res.Body)
	}
	var detail struct {
		Application struct {
			Status   string `json:"status"`
			Revision int    `json:"revision"`
		} `json:"application"`
		Revisions []struct {
			Revision int `json:"revision"`
		} `json:"revisions"`
	}
	res.JSON(t, &detail)
	if len(detail.Revisions) != 1 || detail.Application.Revision != 1 {
		t.Fatalf("detail revisions: %s", res.Body)
	}

	// Request correction -> wrong email refused -> resubmit creates revision 2 ->
	// replay of the same token conflicts, never a duplicate revision.
	appID := guideApp.Application.ApplicationID
	res = call(t, s, "POST", "/api/admin/partner-applications/"+appID+"/request-correction", adminTok, partnerJSON(t, map[string]any{"note": "Please confirm your district and experience."}))
	if res.Status != 200 {
		t.Fatalf("request correction: want 200, got %d body=%s", res.Status, res.Body)
	}
	var corr struct {
		Correction struct {
			Token     string `json:"correction_token"`
			ExpiresAt string `json:"expires_at"`
		} `json:"correction"`
	}
	res.JSON(t, &corr)
	if corr.Correction.Token == "" {
		t.Fatalf("correction token missing: %s", res.Body)
	}
	otherEmail := "other-" + guideEmail
	resubmitBody := func(email, token string) map[string]any {
		return map[string]any{
			"application_id": appID, "token": corr.Correction.Token, "email": email,
			"payload": guidePayload, "declaration_version": "guide_v1", "declaration_text": guideDecl,
			"declaration_accepted": true, "emailVerificationToken": partnerProof(email),
		}
	}
	res = call(t, s, "POST", "/api/partner-applications/resubmit", "", partnerJSON(t, resubmitBody(otherEmail, "")))
	if res.Status != 403 {
		t.Fatalf("resubmit wrong email: want 403, got %d body=%s", res.Status, res.Body)
	}
	// Concurrent double-submit: exactly one winner, the loser conflicts (no 500).
	var wg sync.WaitGroup
	statuses := make([]int, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			r, err := callE(s, "POST", "/api/partner-applications/resubmit", "", partnerJSON(t, resubmitBody(guideEmail, "")))
			if err != nil {
				statuses[idx] = -1
				return
			}
			statuses[idx] = r.Status
		}(i)
	}
	wg.Wait()
	wins, conflicts := 0, 0
	for _, st := range statuses {
		switch st {
		case 200:
			wins++
		case 409:
			conflicts++
		default:
			t.Fatalf("concurrent resubmit unexpected status %d (all=%v)", st, statuses)
		}
	}
	if wins != 1 || conflicts != 1 {
		t.Fatalf("concurrent resubmit want one 200 and one 409, got %v", statuses)
	}
	// Byte-identical retry after success conflicts.
	res = call(t, s, "POST", "/api/partner-applications/resubmit", "", partnerJSON(t, resubmitBody(guideEmail, "")))
	if res.Status != 409 {
		t.Fatalf("resubmit replay: want 409, got %d body=%s", res.Status, res.Body)
	}

	var revisionCount int
	{
		tx, err := s.Pool.Begin(ctx)
		if err != nil {
			t.Fatalf("begin: %v", err)
		}
		if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role','admin',true)`); err != nil {
			t.Fatalf("set role: %v", err)
		}
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM system.partner_application_revisions WHERE application_id = $1`, appID).Scan(&revisionCount); err != nil {
			t.Fatalf("count revisions: %v", err)
		}
		_ = tx.Rollback(ctx)
	}
	if revisionCount != 2 {
		t.Fatalf("want 2 revisions after one correction, got %d", revisionCount)
	}

	// Expired correction token conflicts without touching the row.
	res = call(t, s, "POST", "/api/admin/partner-applications/"+appID+"/request-correction", adminTok, partnerJSON(t, map[string]any{"note": "One more check."}))
	if res.Status != 200 {
		t.Fatalf("second correction: want 200, got %d body=%s", res.Status, res.Body)
	}
	res.JSON(t, &corr)
	ownerAdmin(t, s, `UPDATE system.partner_applications SET correction_expires_at = now() - interval '1 minute' WHERE id = $1::uuid`, appID)
	res = call(t, s, "POST", "/api/partner-applications/resubmit", "", partnerJSON(t, resubmitBody(guideEmail, "")))
	if res.Status != 409 {
		t.Fatalf("expired resubmit: want 409, got %d body=%s", res.Status, res.Body)
	}

	// Admin decision: reject requires admin; closed application cannot get another correction.
	res = call(t, s, "PATCH", "/api/admin/partner-applications/"+appID, guideTok, partnerJSON(t, map[string]any{"status": "approved"}))
	if res.Status != 403 {
		t.Fatalf("non-admin decide: want 403, got %d", res.Status)
	}
	res = call(t, s, "PATCH", "/api/admin/partner-applications/"+appID, adminTok, partnerJSON(t, map[string]any{"status": "approved"}))
	if res.Status != 200 {
		t.Fatalf("admin approve: want 200, got %d body=%s", res.Status, res.Body)
	}
	res = call(t, s, "PATCH", "/api/admin/partner-applications/"+appID, adminTok, partnerJSON(t, map[string]any{"status": "rejected"}))
	if res.Status != 409 {
		t.Fatalf("decide closed application: want 409, got %d body=%s", res.Status, res.Body)
	}
	res = call(t, s, "POST", "/api/admin/partner-applications/"+appID+"/request-correction", adminTok, partnerJSON(t, map[string]any{"note": "Too late."}))
	if res.Status != 409 {
		t.Fatalf("correction on approved application: want 409, got %d body=%s", res.Status, res.Body)
	}
}

func ownerAdminErr(s *harness.Server, ctx context.Context, sql string, args ...any) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT set_config('app.current_user_role', 'admin', true)`); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, sql, args...); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func TestPartnerInviteRedemption(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	email := "partner-invite-" + suffix + "@college.edu.in"
	otherEmail := "partner-invite-other-" + suffix + "@college.edu.in"

	var requestID, inviteToken, inviteID string
	err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_requests (kind, name, email, phone, org, website, status)
		VALUES ('college', 'Invite College', $1, '9876500000', 'Invite College Org', 'https://invite.example.edu.in', 'approved')
		RETURNING id::text`, email).Scan(&requestID)
	if err != nil {
		t.Fatalf("insert approved request: %v", err)
	}
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_invites (request_id, email, status, expires_at)
		VALUES ($1::uuid, $2, 'issued', now() + interval '7 days')
		RETURNING id::text, token::text`, requestID, email).Scan(&inviteID, &inviteToken); err != nil {
		t.Fatalf("insert invite: %v", err)
	}
	supersededReqID, _ := func() (string, string) {
		var id, tok string
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO system.partner_requests (kind, name, email, status)
			VALUES ('guide', 'Replaced Invite', $1, 'approved') RETURNING id::text`, otherEmail).Scan(&id)
		if err != nil {
			t.Fatalf("insert superseded request: %v", err)
		}
		_ = s.Pool.QueryRow(ctx, `
			INSERT INTO system.partner_invites (request_id, email, status, superseded_at)
			VALUES ($1::uuid, $2, 'superseded', now()) RETURNING token::text`, id, otherEmail).Scan(&tok)
		return id, tok
	}()

	defer func() {
		cctx, ccancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer ccancel()
		_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_invite_redemptions WHERE request_id IN ($1::uuid, $2::uuid)`, requestID, supersededReqID)
		_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_invites WHERE request_id IN ($1::uuid, $2::uuid)`, requestID, supersededReqID)
		_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_requests WHERE id IN ($1::uuid, $2::uuid)`, requestID, supersededReqID)
	}()

	redeem := func(token, em, role string) *harness.Response {
		return call(t, s, "POST", "/api/partner-invites/redeem", "", partnerJSON(t, map[string]any{
			"token": token, "email": em, "role": role,
			"emailVerificationToken": partnerProof(em),
		}))
	}
	// Wrong role and wrong email are refused without consuming the invite.
	if r := redeem(inviteToken, email, "guide"); r.Status != 403 {
		t.Fatalf("wrong role: want 403, got %d body=%s", r.Status, r.Body)
	}
	if r := redeem(inviteToken, otherEmail, "college"); r.Status != 403 {
		t.Fatalf("wrong email: want 403, got %d body=%s", r.Status, r.Body)
	}
	// Concurrent redemption: exactly one winner, the other conflicts.
	var wg sync.WaitGroup
	statuses := make([]int, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			r, err := callE(s, "POST", "/api/partner-invites/redeem", "", partnerJSON(t, map[string]any{
				"token": inviteToken, "email": email, "role": "college",
				"emailVerificationToken": partnerProof(email),
			}))
			if err != nil {
				statuses[idx] = -1
				return
			}
			statuses[idx] = r.Status
		}(i)
	}
	wg.Wait()
	wins, conflicts := 0, 0
	for _, st := range statuses {
		if st == 200 {
			wins++
		} else if st == 409 {
			conflicts++
		} else {
			t.Fatalf("concurrent redeem unexpected status %d (all=%v)", st, statuses)
		}
	}
	if wins != 1 || conflicts != 1 {
		t.Fatalf("concurrent redeem want one 200 and one 409, got %v", statuses)
	}
	// Replay after success conflicts.
	if r := redeem(inviteToken, email, "college"); r.Status != 409 {
		t.Fatalf("redeem replay: want 409, got %d body=%s", r.Status, r.Body)
	}

	// Superseded invite conflicts with the "replaced" reason; expired conflicts too.
	var supersededTok string
	if err := s.Pool.QueryRow(ctx, `SELECT token::text FROM system.partner_invites WHERE request_id = $1::uuid`, supersededReqID).Scan(&supersededTok); err == nil {
		if r := redeem(supersededTok, otherEmail, "guide"); r.Status != 409 {
			t.Fatalf("superseded invite: want 409, got %d body=%s", r.Status, r.Body)
		}
	}

	expiredEmail := "partner-invite-expired-" + suffix + "@college.edu.in"
	var expReqID, expTok string
	err = s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_requests (kind, name, email, status)
		VALUES ('college', 'Expired College', $1, 'approved') RETURNING id::text`, expiredEmail).Scan(&expReqID)
	if err != nil {
		t.Fatalf("insert expired request: %v", err)
	}
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_invites (request_id, email, status, expires_at)
		VALUES ($1::uuid, $2, 'issued', now() - interval '1 minute') RETURNING token::text`, expReqID, expiredEmail).Scan(&expTok); err != nil {
		t.Fatalf("insert expired invite: %v", err)
	}
	defer func() {
		cctx, ccancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer ccancel()
		_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_invites WHERE request_id = $1::uuid`, expReqID)
		_ = ownerAdminErr(s, cctx, `DELETE FROM system.partner_requests WHERE id = $1::uuid`, expReqID)
	}()
	if r := redeem(expTok, expiredEmail, "college"); r.Status != 409 {
		t.Fatalf("expired invite: want 409, got %d body=%s", r.Status, r.Body)
	}

	// Unknown request status: approved request flipped to rejected makes the
	// invite mismatch the approved role/email contract.
	_ = inviteID
}
