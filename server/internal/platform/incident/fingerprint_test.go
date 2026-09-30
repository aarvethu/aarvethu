package incident

import "testing"

func TestFingerprintCollapsesVolatileValues(t *testing.T) {
	a := Fingerprint("aarvethu-api", SourceServer, "nf", "user 12345 not found for id 9f8e7d6c-1111-2222-3333-444455556666", "/api/student", 500)
	b := Fingerprint("aarvethu-api", SourceServer, "nf", "user 98765 not found for id aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "/api/student", 500)
	if a != b {
		t.Fatalf("fingerprints should collapse: %q vs %q", a, b)
	}
}

func TestFingerprintSeparatesDimensions(t *testing.T) {
	base := Fingerprint("aarvethu-api", SourceServer, "nf", "boom", "/api/a", 500)
	if base == Fingerprint("aarvethu-api", SourceServer, "nf", "boom", "/api/b", 500) {
		t.Fatal("different route must not share a fingerprint")
	}
	if base == Fingerprint("aarvethu-api", SourceServer, "nf", "boom", "/api/a", 502) {
		t.Fatal("different status must not share a fingerprint")
	}
	if base == Fingerprint("aarvethu-api", SourceClient, "nf", "boom", "/api/a", 500) {
		t.Fatal("different source must not share a fingerprint")
	}
}

func TestCodeStablePerFingerprint(t *testing.T) {
	fp := Fingerprint("aarvethu-api", SourceServer, "panic", "boom", "/x", 500)
	c1, c2 := Code(fp), Code(fp)
	if c1 != c2 {
		t.Fatalf("code not stable: %q vs %q", c1, c2)
	}
	if len(c1) != len("ERR-")+8 {
		t.Fatalf("unexpected code shape %q", c1)
	}
}
