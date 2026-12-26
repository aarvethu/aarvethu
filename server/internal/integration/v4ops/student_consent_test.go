//go:build integration

package v4ops_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/integration/harness"
	"github.com/golang-jwt/jwt/v5"
)

type verifiedClaims struct {
	UserID         string `json:"user_id"`
	Email          string `json:"email"`
	Role           string `json:"role"`
	MobileVerified bool   `json:"mv,omitempty"`
	jwt.RegisteredClaims
}

func mintVerifiedStudentToken(t *testing.T, userID, email string) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, verifiedClaims{
		UserID: userID, Email: email, Role: "student", MobileVerified: true,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID,
			IssuedAt:  jwt.NewNumericDate(time.Now().Add(-time.Minute)),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
	signed, err := tok.SignedString([]byte(harness.JWTSecret))
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return signed
}

type consentResponse struct {
	Reference string `json:"reference"`
	Changed   bool   `json:"changed"`
	Consent   struct {
		Reference string  `json:"reference"`
		GuideID   string  `json:"guide_id"`
		GuideName string  `json:"guide_name"`
		Granted   bool    `json:"granted"`
		Active    bool    `json:"active"`
		GrantedAt string  `json:"granted_at"`
		ExpiresAt *string `json:"expires_at"`
		RevokedAt *string `json:"revoked_at"`
	} `json:"consent"`
}

type consentItem struct {
	Reference string  `json:"reference"`
	GuideID   string  `json:"guide_id"`
	GuideName string  `json:"guide_name"`
	Granted   bool    `json:"granted"`
	Active    bool    `json:"active"`
	GrantedAt string  `json:"granted_at"`
	ExpiresAt *string `json:"expires_at"`
	RevokedAt *string `json:"revoked_at"`
}

type consentsResponse struct {
	Consents []consentItem `json:"consents"`
	Scope    struct {
		Purpose        string   `json:"purpose"`
		Fields         []string `json:"fields"`
		ContactChannel string   `json:"contact_channel"`
		DurationDays   int      `json:"duration_days"`
	} `json:"scope"`
}

// TestStudentLeadConsent exercises grant/revoke lead consent through the real
// router and RLS-enforced app role, proving persistence, same-tx permanent
// audit, immediate contact_service enforcement, authz and concurrency safety.
func TestStudentLeadConsent(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	var collegeRowID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3)
		RETURNING id::text`,
		"S5 College "+suffix, "S5"+suffix[:8], "slice5-"+suffix).Scan(&collegeRowID); err != nil {
		t.Fatalf("insert college: %v", err)
	}
	studentMobile := "9" + suffix[len(suffix)-9:]
	insertUser := func(role, tag, mobile string) (id, email string) {
		email = fmt.Sprintf("consent-%s-%s-%s@example.test", tag, role, suffix)
		sid, cid := "", ""
		switch role {
		case "student":
			sid = "ARV-STU-S5-" + tag + "-" + suffix
		case "college":
			cid = collegeRowID
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, student_id, college_id)
			VALUES ($1, 'x', $2::user_role, $3, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, '')::uuid)
			RETURNING id::text`, email, role, "Consent "+tag+" "+role, mobile, sid, cid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	studentA, studentAEmail := insertUser("student", "a", studentMobile)
	studentB, studentBEmail := insertUser("student", "b", "")
	guideID, guideEmail := insertUser("guide", "g", "")
	collegeUserID, collegeEmail := insertUser("college", "c", "")
	adminID, adminEmail := insertUser("admin", "a", "")
	supportID, supportEmail := insertUser("support", "s", "")
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1, $2)`,
		guideID, "Consent Guide "+suffix); err != nil {
		t.Fatalf("insert guide profile: %v", err)
	}
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3,$4,$5,$6)`,
			studentA, studentB, guideID, collegeUserID, adminID, supportID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM catalog.colleges WHERE id = $1`, collegeRowID)
	}()

	// Lead acquired by the guide, with no guidance request: contact reveal must
	// depend solely on the student's explicit access grant.
	var leadID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.leads (student_id, student_email, student_name, college_id, source, price_credits)
		VALUES ($1, $2, 'Consent Student A', $3, 'profile_view', 10)
		RETURNING id::text`, studentA, studentAEmail, collegeRowID).Scan(&leadID); err != nil {
		t.Fatalf("insert lead: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.lead_acquisitions (lead_id, guide_id, price_credits) VALUES ($1, $2, 10)`,
		leadID, guideID); err != nil {
		t.Fatalf("insert lead acquisition: %v", err)
	}

	tokA := mintVerifiedStudentToken(t, studentA, studentAEmail)
	tokB := mintVerifiedStudentToken(t, studentB, studentBEmail)
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))
	collegeTok := mintToken(t, collegeUserID, collegeEmail, "college", time.Now().Add(time.Hour))
	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	supportTok := mintToken(t, supportID, supportEmail, "support", time.Now().Add(time.Hour))

	grantPath := "/api/student/consents/grant"
	revokePath := "/api/student/consents/revoke"
	contactPath := "/api/guide/leads/" + leadID + "/contact"
	grantBody := []byte(`{"guide_id":"` + guideID + `"}`)
	revokeBody := []byte(`{"guide_id":"` + guideID + `"}`)
	contactBody := []byte(`{"kind":"call"}`)
	auditGrant := func() int {
		return s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND role = 'student' AND action = 'student.consent.grant' AND resource LIKE 'crm.access_grants/%'`, studentAEmail)
	}
	auditRevoke := func() int {
		return s.Count(t, `SELECT count(*) FROM system.audit_log WHERE user_email = $1 AND role = 'student' AND action = 'student.consent.revoke' AND resource LIKE 'crm.access_grants/%'`, studentAEmail)
	}
	contactUnlocks := func() int {
		return s.Count(t, `SELECT count(*) FROM crm.contact_unlocks WHERE lead_id = $1`, leadID)
	}
	revealContact := func() *harness.Response {
		return call(t, s, http.MethodPost, contactPath, guideTok, contactBody)
	}

	// 1. Unauthenticated and non-student roles are refused.
	if res := call(t, s, http.MethodGet, "/api/student/consents", "", nil); res.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out GET consents status = %d, want 401", res.Status)
	}
	// Mutations carry an (invalid) bearer so the request reaches the auth gate;
	// a cookie-less browser mutation is refused earlier by CSRF.
	const badToken = "invalid.token.value"
	if res := call(t, s, http.MethodPost, grantPath, badToken, grantBody); res.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out grant status = %d, want 401", res.Status)
	}
	if res := call(t, s, http.MethodPost, revokePath, badToken, revokeBody); res.Status != http.StatusUnauthorized {
		t.Fatalf("signed-out revoke status = %d, want 401", res.Status)
	}
	for name, tok := range map[string]string{
		"guide": guideTok, "college": collegeTok, "admin": adminTok, "support": supportTok,
	} {
		if res := call(t, s, http.MethodGet, "/api/student/consents", tok, nil); res.Status != http.StatusForbidden {
			t.Errorf("%s GET consents status = %d, want 403", name, res.Status)
		}
		if res := call(t, s, http.MethodPost, grantPath, tok, grantBody); res.Status != http.StatusForbidden {
			t.Errorf("%s grant status = %d, want 403", name, res.Status)
		}
		if res := call(t, s, http.MethodPost, revokePath, tok, revokeBody); res.Status != http.StatusForbidden {
			t.Errorf("%s revoke status = %d, want 403", name, res.Status)
		}
	}

	// 2. Invalid and unknown payloads are rejected cleanly.
	badBodies := []string{
		`{}`,
		`{"guide_id":"not-a-uuid"}`,
		`{"guide_id":"` + guideID + `","student_id":"` + studentB + `"}`,
		`{`,
	}
	for _, body := range badBodies {
		res := call(t, s, http.MethodPost, grantPath, tokA, []byte(body))
		if res.Status != http.StatusBadRequest {
			t.Errorf("grant body %q status = %d, want 400", body, res.Status)
		}
		res = call(t, s, http.MethodPost, revokePath, tokA, []byte(body))
		if res.Status != http.StatusBadRequest {
			t.Errorf("revoke body %q status = %d, want 400", body, res.Status)
		}
	}
	unknownGuide := "00000000-0000-4000-8000-000000000001"
	if res := call(t, s, http.MethodPost, grantPath, tokA, []byte(`{"guide_id":"`+unknownGuide+`"}`)); res.Status != http.StatusNotFound {
		t.Errorf("grant unknown guide status = %d, want 404", res.Status)
	}
	if res := call(t, s, http.MethodPost, revokePath, tokA, []byte(`{"guide_id":"`+unknownGuide+`"}`)); res.Status != http.StatusNotFound {
		t.Errorf("revoke missing consent status = %d, want 404", res.Status)
	}

	// 3. Before consent, contact reveal is refused and nothing is unlocked.
	if res := revealContact(); res.Status == http.StatusOK || strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("contact before consent status=%d body=%s, want refusal without mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != 0 {
		t.Fatalf("contact unlocks before consent = %d, want 0", n)
	}

	// 4. Happy path: grant persists, audits, appears in own list only, and opens contact.
	res := call(t, s, http.MethodPost, grantPath, tokA, grantBody)
	if res.Status != http.StatusOK {
		t.Fatalf("grant status = %d body=%s", res.Status, res.Body)
	}
	var granted consentResponse
	res.JSON(t, &granted)
	if !granted.Changed || !granted.Consent.Active || !granted.Consent.Granted || granted.Reference == "" {
		t.Fatalf("grant response = %+v, want changed active granted with reference", granted)
	}
	if granted.Consent.GuideID != guideID || granted.Consent.GuideName != "Consent Guide "+suffix {
		t.Fatalf("grant recipient = %q/%q, want guide", granted.Consent.GuideName, granted.Consent.GuideID)
	}
	if granted.Consent.ExpiresAt == nil || granted.Consent.RevokedAt != nil {
		t.Fatalf("grant timestamps expires=%v revoked=%v", granted.Consent.ExpiresAt, granted.Consent.RevokedAt)
	}
	var dbGranted, dbRevokedNull bool
	var dbExpires time.Time
	if err := s.Pool.QueryRow(ctx, `
		SELECT granted, revoked_at IS NULL, expires_at
		  FROM crm.access_grants WHERE student_id = $1 AND guide_id = $2`, studentA, guideID).
		Scan(&dbGranted, &dbRevokedNull, &dbExpires); err != nil {
		t.Fatalf("read access grant: %v", err)
	}
	if !dbGranted || !dbRevokedNull || dbExpires.Before(time.Now().Add(6*24*time.Hour)) {
		t.Fatalf("persisted grant granted=%v revoked_null=%v expires=%v", dbGranted, dbRevokedNull, dbExpires)
	}
	if n := auditGrant(); n != 1 {
		t.Fatalf("grant audit rows = %d, want 1", n)
	}
	if n := s.Count(t, `SELECT count(*) FROM system.audit_log WHERE action = 'student.consent.grant' AND resource = $1`,
		"crm.access_grants/"+granted.Reference); n != 1 {
		t.Fatalf("grant audit resource rows = %d, want 1", n)
	}

	// The consent list is scoped to the calling student; Student B sees nothing of A's grant.
	res = call(t, s, http.MethodGet, "/api/student/consents", tokA, nil)
	if res.Status != http.StatusOK {
		t.Fatalf("list consents status = %d body=%s", res.Status, res.Body)
	}
	var listA consentsResponse
	res.JSON(t, &listA)
	if len(listA.Consents) != 1 || listA.Consents[0].GuideID != guideID || !listA.Consents[0].Active {
		t.Fatalf("student A consent list = %+v", listA.Consents)
	}
	if listA.Scope.DurationDays != 7 || listA.Scope.ContactChannel == "" || len(listA.Scope.Fields) == 0 {
		t.Fatalf("consent scope = %+v", listA.Scope)
	}
	res = call(t, s, http.MethodGet, "/api/student/consents", tokB, nil)
	if res.Status != http.StatusOK {
		t.Fatalf("student B list consents status = %d", res.Status)
	}
	var listB consentsResponse
	res.JSON(t, &listB)
	if len(listB.Consents) != 0 {
		t.Fatalf("student B saw %d consents, want 0", len(listB.Consents))
	}

	// contact_service now permits contact and records the unlock.
	res = revealContact()
	if res.Status != http.StatusOK || !strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("contact after grant status=%d body=%s, want 200 with mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != 1 {
		t.Fatalf("contact unlocks after grant = %d, want 1", n)
	}

	// 5. Duplicate grant is idempotent: same reference, no second audit row.
	res = call(t, s, http.MethodPost, grantPath, tokA, grantBody)
	if res.Status != http.StatusOK {
		t.Fatalf("duplicate grant status = %d body=%s", res.Status, res.Body)
	}
	var dup consentResponse
	res.JSON(t, &dup)
	if dup.Changed || dup.Reference != granted.Reference {
		t.Fatalf("duplicate grant changed=%v ref=%q, want false/%q", dup.Changed, dup.Reference, granted.Reference)
	}
	if n := auditGrant(); n != 1 {
		t.Fatalf("audit rows after duplicate grant = %d, want 1", n)
	}

	// 6. Student B cannot touch Student A's consent.
	if res := call(t, s, http.MethodPost, revokePath, tokB, revokeBody); res.Status != http.StatusNotFound {
		t.Fatalf("student B revoke status = %d, want 404", res.Status)
	}
	if n := auditRevoke(); n != 0 {
		t.Fatalf("student B revoke wrote audit rows = %d", n)
	}

	// 7. Revoke persists, audits in the same tx, and cuts off contact immediately.
	res = call(t, s, http.MethodPost, revokePath, tokA, revokeBody)
	if res.Status != http.StatusOK {
		t.Fatalf("revoke status = %d body=%s", res.Status, res.Body)
	}
	var revoked consentResponse
	res.JSON(t, &revoked)
	if !revoked.Changed || revoked.Consent.Active || revoked.Consent.Granted || revoked.Consent.RevokedAt == nil {
		t.Fatalf("revoke response = %+v, want changed revoked with revoked_at", revoked)
	}
	if revoked.Reference != granted.Reference {
		t.Fatalf("revoke reference = %q, want %q", revoked.Reference, granted.Reference)
	}
	var dbGrantedAfter, dbRevokedAfter bool
	if err := s.Pool.QueryRow(ctx, `
		SELECT granted, revoked_at IS NOT NULL FROM crm.access_grants WHERE student_id = $1 AND guide_id = $2`,
		studentA, guideID).Scan(&dbGrantedAfter, &dbRevokedAfter); err != nil {
		t.Fatalf("read revoked grant: %v", err)
	}
	if dbGrantedAfter || !dbRevokedAfter {
		t.Fatalf("persisted revoke granted=%v revoked=%v", dbGrantedAfter, dbRevokedAfter)
	}
	if n := auditRevoke(); n != 1 {
		t.Fatalf("revoke audit rows = %d, want 1", n)
	}
	if res := revealContact(); res.Status == http.StatusOK || strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("contact after revoke status=%d body=%s, want refusal without mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != 1 {
		t.Fatalf("contact unlocks after revoke = %d, want still 1", n)
	}

	// Duplicate revoke is idempotent too.
	res = call(t, s, http.MethodPost, revokePath, tokA, revokeBody)
	if res.Status != http.StatusOK {
		t.Fatalf("duplicate revoke status = %d body=%s", res.Status, res.Body)
	}
	var dupRevoke consentResponse
	res.JSON(t, &dupRevoke)
	if dupRevoke.Changed {
		t.Fatalf("duplicate revoke reported changed=true")
	}
	if n := auditRevoke(); n != 1 {
		t.Fatalf("audit rows after duplicate revoke = %d, want 1", n)
	}

	// 8. Toggle back ON works again (re-grant writes a second grant audit row).
	res = call(t, s, http.MethodPost, grantPath, tokA, grantBody)
	if res.Status != http.StatusOK {
		t.Fatalf("re-grant status = %d body=%s", res.Status, res.Body)
	}
	var regrant consentResponse
	res.JSON(t, &regrant)
	if !regrant.Changed || !regrant.Consent.Active || auditGrant() != 2 {
		t.Fatalf("re-grant changed=%v active=%v audit=%d", regrant.Changed, regrant.Consent.Active, auditGrant())
	}
	if res := revealContact(); res.Status != http.StatusOK {
		t.Fatalf("contact after re-grant status = %d body=%s", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != 2 {
		t.Fatalf("contact unlocks after re-grant = %d, want 2", n)
	}

	// 9. Concurrent mixed grant/revoke: every changed response maps 1:1 to an
	// audit row, and the audit deltas agree with the final persisted state.
	g0, r0 := auditGrant(), auditRevoke()
	const workers = 10
	var wg sync.WaitGroup
	changedGrant, changedRevoke := 0, 0
	var countsMu sync.Mutex
	errs := make(chan string, workers)
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			path, body := grantPath, grantBody
			if i%2 == 1 {
				path, body = revokePath, revokeBody
			}
			res, err := callE(s, http.MethodPost, path, tokA, body)
			if err != nil {
				errs <- err.Error()
				return
			}
			if res.Status != http.StatusOK {
				errs <- fmt.Sprintf("%s status=%d body=%s", path, res.Status, res.Body)
				return
			}
			var out consentResponse
			if err := json.Unmarshal(res.Body, &out); err != nil {
				errs <- fmt.Sprintf("decode %s: %v", path, err)
				return
			}
			if out.Changed {
				countsMu.Lock()
				if path == grantPath {
					changedGrant++
				} else {
					changedRevoke++
				}
				countsMu.Unlock()
			}
		}(i)
	}
	wg.Wait()
	close(errs)
	for e := range errs {
		t.Errorf("concurrent toggle: %s", e)
	}
	gDelta, rDelta := auditGrant()-g0, auditRevoke()-r0
	if gDelta != changedGrant || rDelta != changedRevoke {
		t.Fatalf("concurrent audit deltas grant=%d revoke=%d, changed responses grant=%d revoke=%d",
			gDelta, rDelta, changedGrant, changedRevoke)
	}
	var finalGranted, finalRevokedNull bool
	if err := s.Pool.QueryRow(ctx, `
		SELECT granted, revoked_at IS NULL FROM crm.access_grants WHERE student_id = $1 AND guide_id = $2`,
		studentA, guideID).Scan(&finalGranted, &finalRevokedNull); err != nil {
		t.Fatalf("read final grant: %v", err)
	}
	finalActive := finalGranted && finalRevokedNull
	if finalActive != (gDelta == rDelta) {
		t.Fatalf("final active=%v but audit deltas grant=%d revoke=%d are inconsistent", finalActive, gDelta, rDelta)
	}
}

// TestGuidanceRequestRevokeBlocksContactReveal pins migration 141: a guidance
// request does not create an access_grants row, so its lead is revealable
// before any revoke; once the student revokes profile access the same lead is
// refused, re-granting restores it, and unrelated guide/student pairs stay
// denied.
func TestGuidanceRequestRevokeBlocksContactReveal(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	studentMobile := "9" + suffix[len(suffix)-9:]
	insertUser := func(role, tag string) (id, email string) {
		email = fmt.Sprintf("gr-%s-%s@example.test", tag, suffix)
		var sid, cid any
		if role == "student" {
			sid = "ARV-STU-GR-" + tag + "-" + suffix
		}
		err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, student_id, college_id)
			VALUES ($1, 'x', $2::user_role, $3, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, '')::uuid)
			RETURNING id::text`, email, role, "GR "+tag, "", sid, cid).Scan(&id)
		if err != nil {
			t.Fatalf("insert %s user %s: %v", role, tag, err)
		}
		return id, email
	}
	studentA, studentAEmail := insertUser("student", "a")
	studentB, studentBEmail := insertUser("student", "b")
	guideID, guideEmail := insertUser("guide", "g")
	guide2ID, guide2Email := insertUser("guide", "g2")
	for _, g := range []struct{ id, tag string }{{guideID, "g"}, {guide2ID, "g2"}} {
		if _, err := s.Pool.Exec(ctx, `
			INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1, $2)`,
			g.id, "GR Guide "+g.tag+" "+suffix); err != nil {
			t.Fatalf("insert guide profile %s: %v", g.tag, err)
		}
	}
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id IN ($1,$2,$3,$4)`,
			studentA, studentB, guideID, guide2ID)
	}()

	var grID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.guidance_requests (student_id, student_name, student_email, student_mobile, guide_id, fee_credits)
		VALUES ($1, 'GR Student A', $2, $3, $4, 0)
		RETURNING id::text`, studentA, studentAEmail, studentMobile, guideID).Scan(&grID); err != nil {
		t.Fatalf("insert guidance request: %v", err)
	}
	var leadID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.leads (student_id, student_email, student_name, source, price_credits, guidance_request_id)
		VALUES ($1, $2, 'GR Student A', 'guidance_request', 0, $3)
		RETURNING id::text`, studentA, studentAEmail, grID).Scan(&leadID); err != nil {
		t.Fatalf("insert guidance lead: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.lead_acquisitions (lead_id, guide_id, price_credits) VALUES ($1, $2, 0)`,
		leadID, guideID); err != nil {
		t.Fatalf("insert guidance lead acquisition: %v", err)
	}
	// Student A also has no grant row yet, matching a fresh guidance request.
	var grantsBefore int
	if err := s.Pool.QueryRow(ctx, `SELECT count(*) FROM crm.access_grants WHERE student_id = $1 AND guide_id = $2`,
		studentA, guideID).Scan(&grantsBefore); err != nil {
		t.Fatalf("count grants before: %v", err)
	}
	if grantsBefore != 0 {
		t.Fatalf("precondition: grants before = %d, want 0 (guidance request creates no grant)", grantsBefore)
	}

	tokA := mintVerifiedStudentToken(t, studentA, studentAEmail)
	tokB := mintVerifiedStudentToken(t, studentB, studentBEmail)
	guideTok := mintToken(t, guideID, guideEmail, "guide", time.Now().Add(time.Hour))
	guide2Tok := mintToken(t, guide2ID, guide2Email, "guide", time.Now().Add(time.Hour))
	grantPath := "/api/student/consents/grant"
	revokePath := "/api/student/consents/revoke"
	contactPath := "/api/guide/leads/" + leadID + "/contact"
	grantBody := []byte(`{"guide_id":"` + guideID + `"}`)
	revokeBody := []byte(`{"guide_id":"` + guideID + `"}`)
	contactBody := []byte(`{"kind":"call"}`)
	contactUnlocks := func() int {
		return s.Count(t, `SELECT count(*) FROM crm.contact_unlocks WHERE lead_id = $1`, leadID)
	}
	revealContact := func(tok string) *harness.Response {
		return call(t, s, http.MethodPost, contactPath, tok, contactBody)
	}

	// 1. Before any revoke, the guidance-request lead is revealable even with no
	// access_grants row (guidance requests never create one).
	res := revealContact(guideTok)
	if res.Status != http.StatusOK || !strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead before revoke status=%d body=%s, want 200 with mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != 1 {
		t.Fatalf("contact unlocks before revoke = %d, want 1", n)
	}

	// Active grant still permits reveal.
	if res := call(t, s, http.MethodPost, grantPath, tokA, grantBody); res.Status != http.StatusOK {
		t.Fatalf("grant status = %d body=%s", res.Status, res.Body)
	}
	if res := revealContact(guideTok); res.Status != http.StatusOK || !strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead with active grant status=%d body=%s, want 200 with mobile", res.Status, res.Body)
	}

	// 2. Revoking profile access immediately blocks the same guidance lead.
	if res := call(t, s, http.MethodPost, revokePath, tokA, revokeBody); res.Status != http.StatusOK {
		t.Fatalf("revoke status = %d body=%s", res.Status, res.Body)
	}
	unlocksAfterRevoke := contactUnlocks()
	if res := revealContact(guideTok); res.Status != http.StatusForbidden || strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead after revoke status=%d body=%s, want 403 forbidden without mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != unlocksAfterRevoke {
		t.Fatalf("contact unlocks after revoked reveal = %d, want %d", n, unlocksAfterRevoke)
	}

	// 3. Re-granting restores reveal cleanly.
	if res := call(t, s, http.MethodPost, grantPath, tokA, grantBody); res.Status != http.StatusOK {
		t.Fatalf("re-grant status = %d body=%s", res.Status, res.Body)
	}
	if res := revealContact(guideTok); res.Status != http.StatusOK || !strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead after re-grant status=%d body=%s, want 200 with mobile", res.Status, res.Body)
	}
	if n := contactUnlocks(); n != unlocksAfterRevoke+1 {
		t.Fatalf("contact unlocks after re-grant = %d, want %d", n, unlocksAfterRevoke+1)
	}

	// 3b. An expired grant is treated as inactive on the guidance-request
	// branch; re-granting restores reveal.
	if _, err := s.Pool.Exec(ctx, `UPDATE crm.access_grants SET expires_at = now() - interval '1 minute' WHERE student_id = $1 AND guide_id = $2`, studentA, guideID); err != nil {
		t.Fatalf("expire grant: %v", err)
	}
	if res := revealContact(guideTok); res.Status != http.StatusForbidden || strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead after grant expiry status=%d body=%s, want 403 forbidden without mobile", res.Status, res.Body)
	}
	if res := call(t, s, http.MethodPost, grantPath, tokA, grantBody); res.Status != http.StatusOK {
		t.Fatalf("grant after expiry status = %d body=%s", res.Status, res.Body)
	}
	if res := revealContact(guideTok); res.Status != http.StatusOK || !strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("guidance lead after fresh grant status=%d body=%s, want 200 with mobile", res.Status, res.Body)
	}

	// 4. Cross-tenant: an unrelated guide cannot reveal this lead, and an
	// unrelated student's non-guidance lead with no grant stays refused.
	if res := revealContact(guide2Tok); res.Status != http.StatusForbidden || strings.Contains(string(res.Body), studentMobile) {
		t.Fatalf("unrelated guide reveal status=%d body=%s, want 403 forbidden", res.Status, res.Body)
	}
	var leadB string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.leads (student_id, student_email, student_name, source, price_credits)
		VALUES ($1, $2, 'GR Student B', 'profile_view', 10)
		RETURNING id::text`, studentB, studentBEmail).Scan(&leadB); err != nil {
		t.Fatalf("insert student B lead: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.lead_acquisitions (lead_id, guide_id, price_credits) VALUES ($1, $2, 10)`,
		leadB, guideID); err != nil {
		t.Fatalf("insert student B lead acquisition: %v", err)
	}
	if res := call(t, s, http.MethodPost, "/api/guide/leads/"+leadB+"/contact", guideTok, contactBody); res.Status != http.StatusNotFound && res.Status != http.StatusForbidden {
		t.Fatalf("ungranted unrelated lead reveal status=%d body=%s, want 403/404 refusal", res.Status, res.Body)
	}
	// Student B cannot revoke or grant on Student A's consent.
	if res := call(t, s, http.MethodPost, revokePath, tokB, revokeBody); res.Status != http.StatusNotFound {
		t.Fatalf("student B revoke status = %d, want 404", res.Status)
	}
}

// TestWave1OpsActionsPersist drives the four migration-144 operational
// actions through the real router and RLS-enforced app role:
//   - partner-request correction persists note/token/expiry and refuses closed rows;
//   - invite resend supersedes the previous issued invite and bumps attempts;
//   - consented lead matching persists a matched row and enforces consent,
//     approval and the exclusive-match uniqueness;
//   - the student explore-help request refuses to persist without consent.
func TestWave1OpsActionsPersist(t *testing.T) {
	s := harness.Start(t)
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	suffix := harness.Unique(t)
	var collegeRowID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO catalog.colleges (name, college_code, institution_type, ownership, state, city, seo_slug)
		VALUES ($1, $2, 'Private', 'Private', 'Karnataka', 'Bengaluru', $3)
		RETURNING id::text`,
		"W1 College "+suffix, "W1"+suffix[:8], "wave1-"+suffix).Scan(&collegeRowID); err != nil {
		t.Fatalf("insert college: %v", err)
	}
	studentMobile := "9" + suffix[len(suffix)-9:]
	insertUser := func(role, tag, mobile string) (id, email string) {
		email = fmt.Sprintf("w1-%s-%s@example.test", tag, suffix)
		sid := ""
		if role == "student" {
			sid = "ARV-STU-W1-" + tag + "-" + suffix
		}
		if err := s.Pool.QueryRow(ctx, `
			INSERT INTO platform.users (email, password_hash, role, name, mobile, student_id)
			VALUES ($1, 'x', $2::user_role, $3, NULLIF($4, ''), NULLIF($5, ''))
			RETURNING id::text`, email, role, "W1 "+tag+" "+role, mobile, sid).Scan(&id); err != nil {
			t.Fatalf("insert %s user: %v", role, err)
		}
		return id, email
	}
	adminID, adminEmail := insertUser("admin", "adm", "")
	insertUser("support", "sup", "")
	studentID, studentEmail := insertUser("student", "stu", studentMobile)
	guideID, _ := insertUser("guide", "gd", "")
	if _, err := s.Pool.Exec(ctx, `
		INSERT INTO crm.guide_profiles (user_id, display_name) VALUES ($1, $2)`,
		guideID, "W1 Guide "+suffix); err != nil {
		t.Fatalf("insert guide profile: %v", err)
	}
	if _, err := s.Pool.Exec(ctx, `
		UPDATE crm.guide_profiles SET verification_status = 'approved' WHERE user_id = $1`, guideID); err != nil {
		t.Fatalf("approve guide profile: %v", err)
	}
	var pendingID, approvedID string
	defer func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cleanupCancel()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM crm.guidance_requests WHERE student_id = $1`, studentID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM system.partner_requests WHERE id = ANY($1::uuid[])`,
			[]string{pendingID, approvedID})
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM platform.users WHERE id = ANY($1::uuid[])`,
			[]string{adminID, studentID, guideID})
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM catalog.colleges WHERE id = $1`, collegeRowID)
	}()

	adminTok := mintToken(t, adminID, adminEmail, "admin", time.Now().Add(time.Hour))
	studentTok := mintVerifiedStudentToken(t, studentID, studentEmail)

	// ── ADM-REQ-CORRECT ─────────────────────────────────────────────────
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_requests (kind, name, email) VALUES ('guide', $1, $2)
		RETURNING id::text`, "W1 Pending "+suffix, "pending-"+suffix+"@example.test").Scan(&pendingID); err != nil {
		t.Fatalf("insert pending partner request: %v", err)
	}
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO system.partner_requests (kind, name, email, status) VALUES ('guide', $1, $2, 'approved')
		RETURNING id::text`, "W1 Approved "+suffix, "approved-"+suffix+"@example.test").Scan(&approvedID); err != nil {
		t.Fatalf("insert approved partner request: %v", err)
	}

	// Missing role or missing auth is refused before any write.
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+pendingID+"/request-correction", "", []byte(`{"note":"x"}`)); res.Status != http.StatusForbidden {
		t.Errorf("correction unauthenticated status = %d, want 403", res.Status)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+pendingID+"/request-correction", studentTok, []byte(`{"note":"x"}`)); res.Status != http.StatusForbidden {
		t.Errorf("correction as student status = %d, want 403", res.Status)
	}
	// Bad payloads are refused cleanly.
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+pendingID+"/request-correction", adminTok, []byte(`{"note":"   "}`)); res.Status != http.StatusBadRequest {
		t.Errorf("correction blank note status = %d, want 400", res.Status)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/not-a-uuid/request-correction", adminTok, []byte(`{"note":"fix kyc"}`)); res.Status != http.StatusBadRequest {
		t.Errorf("correction bad id status = %d, want 400", res.Status)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/00000000-0000-4000-8000-000000000001/request-correction", adminTok, []byte(`{"note":"fix kyc"}`)); res.Status != http.StatusNotFound {
		t.Errorf("correction unknown id status = %d, want 404", res.Status)
	}
	// Happy path persists the correction and an audit row.
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+pendingID+"/request-correction", adminTok, []byte(`{"note":"re-upload the agreement PDF"}`)); res.Status != http.StatusOK {
		t.Fatalf("correction happy path status = %d body=%s, want 200", res.Status, res.Body)
	}
	var dbStatus, dbNote string
	var dbToken *string
	if err := s.Pool.QueryRow(ctx, `
		SELECT status, correction_note, correction_token::text
		  FROM system.partner_requests WHERE id = $1::uuid`, pendingID).
		Scan(&dbStatus, &dbNote, &dbToken); err != nil {
		t.Fatalf("read corrected request: %v", err)
	}
	if dbStatus != "correction_requested" || dbNote != "re-upload the agreement PDF" || dbToken == nil {
		t.Fatalf("correction row status=%q note=%q token=%v", dbStatus, dbNote, dbToken)
	}
	var auditCount int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FROM system.audit_log WHERE action = 'Partner correction requested' AND resource = $1`,
		"partner_request:"+pendingID).Scan(&auditCount); err != nil {
		t.Fatalf("read correction audit: %v", err)
	}
	if auditCount != 1 {
		t.Errorf("correction audit rows = %d, want 1", auditCount)
	}
	// A decided (approved) request can no longer be sent for correction.
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+approvedID+"/request-correction", adminTok, []byte(`{"note":"too late"}`)); res.Status != http.StatusConflict {
		t.Errorf("correction on approved status = %d, want 409", res.Status)
	}

	// ── ADM-REQ-RESEND ──────────────────────────────────────────────────
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+pendingID+"/resend-invite", adminTok, nil); res.Status != http.StatusConflict {
		t.Errorf("resend on pending status = %d, want 409", res.Status)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+approvedID+"/resend-invite", adminTok, nil); res.Status != http.StatusOK {
		t.Fatalf("first resend status = %d body=%s, want 200", res.Status, res.Body)
	}
	var issuedCount, attempts int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*), COALESCE(MAX(delivery_attempts), 0) FROM system.partner_invites WHERE request_id = $1::uuid`,
		approvedID).Scan(&issuedCount, &attempts); err != nil {
		t.Fatalf("read invites: %v", err)
	}
	if issuedCount != 1 || attempts != 1 {
		t.Errorf("after first resend invites=%d attempts=%d, want 1/1", issuedCount, attempts)
	}
	var inviteToken *string
	if err := s.Pool.QueryRow(ctx, `
		SELECT token::text FROM system.partner_invites WHERE request_id = $1::uuid AND status = 'issued'`,
		approvedID).Scan(&inviteToken); err != nil || inviteToken == nil {
		t.Fatalf("issued invite token = %v (err %v), want non-null", inviteToken, err)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/partner-requests/"+approvedID+"/resend-invite", adminTok, nil); res.Status != http.StatusOK {
		t.Fatalf("second resend status = %d body=%s, want 200", res.Status, res.Body)
	}
	var superseded, issued2, attempts2 int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FILTER (WHERE status = 'superseded'),
		       count(*) FILTER (WHERE status = 'issued'),
		       COALESCE(MAX(delivery_attempts), 0)
		  FROM system.partner_invites WHERE request_id = $1::uuid`, approvedID).
		Scan(&superseded, &issued2, &attempts2); err != nil {
		t.Fatalf("read invites after second resend: %v", err)
	}
	if superseded != 1 || issued2 != 1 || attempts2 != 2 {
		t.Errorf("after second resend superseded=%d issued=%d attempts=%d, want 1/1/2", superseded, issued2, attempts2)
	}
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FROM system.audit_log WHERE action = 'Partner invitation resent' AND resource = $1`,
		"partner_request:"+approvedID).Scan(&auditCount); err != nil {
		t.Fatalf("read resend audit: %v", err)
	}
	if auditCount != 2 {
		t.Errorf("resend audit rows = %d, want 2", auditCount)
	}

	// ── STU-EXPLORE-HELP + ADM-LEAD-MATCH ───────────────────────────────
	if res := call(t, s, http.MethodPost, "/api/admin/guide-routing/matches", "", []byte(`{}`)); res.Status != http.StatusForbidden {
		t.Errorf("match unauthenticated status = %d, want 403", res.Status)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/guide-routing/matches", studentTok, []byte(`{}`)); res.Status != http.StatusForbidden {
		t.Errorf("match as student status = %d, want 403", res.Status)
	}
	// Consent is mandatory: without it nothing persists.
	if res := call(t, s, http.MethodPost, "/api/student/guide-requests", studentTok,
		[]byte(`{"college_id":"`+collegeRowID+`","student_note":"Help me pick","consent":false}`)); res.Status != http.StatusBadRequest {
		t.Errorf("request without consent status = %d, want 400", res.Status)
	}
	var reqCount int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FROM crm.guidance_requests WHERE student_id = $1`, studentID).Scan(&reqCount); err != nil {
		t.Fatalf("count guidance requests: %v", err)
	}
	if reqCount != 0 {
		t.Fatalf("request without consent persisted %d rows, want 0", reqCount)
	}
	// With consent the free request (0 credits) and its consent flag persist.
	res := call(t, s, http.MethodPost, "/api/student/guide-requests", studentTok,
		[]byte(`{"college_id":"`+collegeRowID+`","student_note":"Help me pick","consent":true}`))
	if res.Status != http.StatusCreated {
		t.Fatalf("request with consent status = %d body=%s, want 201", res.Status, res.Body)
	}
	var created struct {
		ID         string `json:"id"`
		FeeCredits int    `json:"fee_credits"`
	}
	if err := json.Unmarshal(res.Body, &created); err != nil {
		t.Fatalf("decode created request: %v (%s)", err, res.Body)
	}
	var dbConsent bool
	var dbFee int
	if err := s.Pool.QueryRow(ctx, `
		SELECT consent_recipient, fee_credits FROM crm.guidance_requests WHERE id = $1::uuid`, created.ID).
		Scan(&dbConsent, &dbFee); err != nil {
		t.Fatalf("read created request: %v", err)
	}
	if !dbConsent || dbFee != 0 {
		t.Fatalf("created request consent=%v fee=%d, want true/0", dbConsent, dbFee)
	}
	// Matching refuses a non-consented request (different guide tuple so the
	// bound-guidance uniqueness index is not what rejects it).
	var noConsentID string
	if err := s.Pool.QueryRow(ctx, `
		INSERT INTO crm.guidance_requests (student_id, student_name, student_email, student_mobile, guide_id, college_id, fee_credits)
		VALUES ($1, 'W1 No Consent', $2, $3, $4, $5, 0) RETURNING id::text`,
		studentID, studentEmail, studentMobile, guideID, collegeRowID).Scan(&noConsentID); err != nil {
		t.Fatalf("insert non-consented request: %v", err)
	}
	matchBody := func(reqID string) []byte {
		return []byte(`{"request_id":"` + reqID + `","recipient_kind":"guide","recipient_id":"` + guideID + `","exclusive":true}`)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/guide-routing/matches", adminTok, matchBody(noConsentID)); res.Status != http.StatusConflict {
		t.Errorf("match non-consented status = %d, want 409", res.Status)
	}
	// Happy path persists the match; an identical retry hits the exclusive
	// uniqueness and is refused with the documented conflict.
	if res := call(t, s, http.MethodPost, "/api/admin/guide-routing/matches", adminTok, matchBody(created.ID)); res.Status != http.StatusCreated {
		t.Fatalf("match happy path status = %d body=%s, want 201", res.Status, res.Body)
	}
	if res := call(t, s, http.MethodPost, "/api/admin/guide-routing/matches", adminTok, matchBody(created.ID)); res.Status != http.StatusConflict {
		t.Errorf("duplicate exclusive match status = %d, want 409", res.Status)
	}
	var matchCount int
	if err := s.Pool.QueryRow(ctx, `
		SELECT count(*) FROM crm.lead_matches
		 WHERE guidance_request_id = $1::uuid AND recipient_kind = 'guide' AND recipient_id = $2::uuid AND status = 'matched'`,
		created.ID, guideID).Scan(&matchCount); err != nil {
		t.Fatalf("read lead match: %v", err)
	}
	if matchCount != 1 {
		t.Errorf("lead match rows = %d, want 1", matchCount)
	}
	// The consented-lead queue lists the request with a masked student name.
	res = call(t, s, http.MethodGet, "/api/admin/guide-routing/leads", adminTok, nil)
	if res.Status != http.StatusOK {
		t.Fatalf("list leads status = %d body=%s, want 200", res.Status, res.Body)
	}
	if !strings.Contains(string(res.Body), created.ID) || !strings.Contains(string(res.Body), "***") {
		t.Errorf("consented lead list missing request %s or masked name: %s", created.ID, res.Body)
	}
}
