package main

import "testing"

// TestNeedsSuperuserRoutingRazorpay pins migration 151 to the owner pool like
// the other FORCE-RLS / SECURITY DEFINER migrations in main_test.go.
func TestNeedsSuperuserRoutingRazorpay(t *testing.T) {
	if !needsSuperuser("151_razorpay_gateway.sql") {
		t.Error(`needsSuperuser("151_razorpay_gateway.sql") = false, want true`)
	}
}
