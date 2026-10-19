package collegeemail

import "testing"

func TestIsFreeMailBlockedProviders(t *testing.T) {
	for _, addr := range []string{
		"student@gmail.com",
		"x@googlemail.com",
		"x@yahoo.com",
		"x@yahoo.in",
		"x@yahoo.co.in",
		"x@yahoo.co.uk",
		"x@outlook.com",
		"x@outlook.in",
		"x@hotmail.com",
		"x@live.com",
		"x@live.in",
		"x@msn.com",
		"x@icloud.com",
		"x@me.com",
		"x@mac.com",
		"x@rediffmail.com",
		"x@zoho.com",
		"x@zohomail.com",
		"x@protonmail.com",
		"x@proton.me",
		"x@tutanota.com",
		"x@tutanota.de",
		"x@yandex.com",
		"x@yandex.ru",
		"x@aol.com",
		"x@gmx.com",
		"x@gmx.de",
		"x@mail.com",
		"x@inbox.com",
		"x@yeah.net",
	} {
		if !IsFreeMail(addr) {
			t.Errorf("IsFreeMail(%q) = false, want true", addr)
		}
		if IsInstitutional(addr) {
			t.Errorf("IsInstitutional(%q) = true, want false", addr)
		}
	}
}

func TestIsInstitutionalAllowsHostedDomains(t *testing.T) {
	for _, addr := range []string{
		"Principal@SASC.EDU.IN",
		"admissions@college.edu",
		"office@mail.college.edu.in", // subdomain, not the provider itself
		"user@trust.org",
		"rep@hicoretech.in",
	} {
		if IsFreeMail(addr) {
			t.Errorf("IsFreeMail(%q) = true, want false", addr)
		}
		if !IsInstitutional(addr) {
			t.Errorf("IsInstitutional(%q) = false, want true", addr)
		}
	}
}

func TestNoSuffixMatching(t *testing.T) {
	for _, addr := range []string{
		"user@gmail.com.evil.com",
		"user@notgmail.com",
		"user@mygmail.company.com",
	} {
		if IsFreeMail(addr) {
			t.Errorf("IsFreeMail(%q) = true, want false (exact host only)", addr)
		}
		if !IsInstitutional(addr) {
			t.Errorf("IsInstitutional(%q) = false, want true", addr)
		}
	}
}

func TestDomain(t *testing.T) {
	cases := map[string]string{
		"  Faizal@Gmail.COM ":      "gmail.com",
		"user@mail.college.edu.in": "mail.college.edu.in",
		"no-at-sign":               "",
		"trailing@":                "",
		"":                         "",
	}
	for in, want := range cases {
		if got := Domain(in); got != want {
			t.Errorf("Domain(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestExemptCollegeEmailBypassesFreeMailBlock(t *testing.T) {
	for _, addr := range []string{"ae989724@gmail.com", "  AE989724@Gmail.COM "} {
		if !IsExemptCollegeEmail(addr) {
			t.Errorf("IsExemptCollegeEmail(%q) = false, want true", addr)
		}
		if IsFreeMail(addr) {
			t.Errorf("IsFreeMail(%q) = true, want false (exempt)", addr)
		}
		if !IsInstitutional(addr) {
			t.Errorf("IsInstitutional(%q) = false, want true (exempt)", addr)
		}
	}
	// Every other Gmail address stays blocked — the exemption is per-address.
	if IsExemptCollegeEmail("someone-else@gmail.com") {
		t.Errorf("IsExemptCollegeEmail(%q) = true, want false", "someone-else@gmail.com")
	}
	if !IsFreeMail("someone-else@gmail.com") {
		t.Errorf("IsFreeMail(%q) = false, want true", "someone-else@gmail.com")
	}
	if IsInstitutional("someone-else@gmail.com") {
		t.Errorf("IsInstitutional(%q) = true, want false", "someone-else@gmail.com")
	}
}