package identity

import (
	"context"
	"testing"
)

// The QA bypass must accept the fixed code for the three seeded mobiles only,
// and only with the flag on — real users keep the normal Firebase path.
func TestQAMobileBypass(t *testing.T) {
	ctx := context.Background()
	svc := &Service{otpDevCode: "123456", qaTestAccountsEnabled: true, isProduction: true}

	got, err := svc.resolveVerifiedMobile(ctx, "+91 90000 00001", "123456", "")
	if err != nil || got != "9000000001" {
		t.Fatalf("allowlisted mobile: got %q, err %v", got, err)
	}

	if _, err := svc.resolveVerifiedMobile(ctx, "9000000099", "123456", ""); err == nil {
		t.Fatal("non-allowlisted mobile accepted the dev code")
	}
	if _, err := svc.resolveVerifiedMobile(ctx, "9000000001", "654321", ""); err == nil {
		t.Fatal("allowlisted mobile accepted a wrong code")
	}
}

func TestQABypassOffInProduction(t *testing.T) {
	ctx := context.Background()
	prod := &Service{otpDevCode: "123456", isProduction: true} // qa flag off
	if _, err := prod.resolveVerifiedMobile(ctx, "9000000001", "123456", ""); err == nil {
		t.Fatal("production without the QA flag accepted the dev code")
	}
}

func TestQAEmailGate(t *testing.T) {
	svc := &Service{qaTestAccountsEnabled: true}
	if !svc.QAAllowsEmail("Student.Test@AARVETHU.local") {
		t.Fatal("allowlisted email rejected")
	}
	if svc.QAAllowsEmail("real.user@example.com") {
		t.Fatal("non-allowlisted email allowed")
	}
	off := &Service{}
	if off.QAAllowsEmail("student.test@aarvethu.local") {
		t.Fatal("flag off still allowed the QA email")
	}
}
