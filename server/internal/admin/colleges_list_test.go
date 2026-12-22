package admin

import (
	"encoding/json"
	"net/url"
	"strings"
	"testing"
)

func TestParseCollegeListFilterDefaults(t *testing.T) {
	f, err := ParseCollegeListFilter(url.Values{})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if f.Limit != DefaultCollegeListLimit {
		t.Errorf("default limit = %d, want 50", f.Limit)
	}
	if f.Offset != 0 {
		t.Errorf("default offset = %d, want 0", f.Offset)
	}
	if f.Published != nil {
		t.Errorf("default published = %v, want nil", *f.Published)
	}
	if f.Query != "" || f.ListingType != "" || f.PartnerStatus != "" {
		t.Errorf("unexpected default filters: %+v", f)
	}
}

func TestParseCollegeListFilterValues(t *testing.T) {
	q := url.Values{
		"q":              {"  iit  "},
		"listing_type":   {"information_listing"},
		"partner_status": {"verified"},
		"published":      {"true"},
		"limit":          {"25"},
		"offset":         {"50"},
	}
	f, err := ParseCollegeListFilter(q)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if f.Query != "iit" {
		t.Errorf("q = %q, want %q", f.Query, "iit")
	}
	if f.ListingType != "information_listing" {
		t.Errorf("listing_type = %q", f.ListingType)
	}
	if f.PartnerStatus != "verified" {
		t.Errorf("partner_status = %q", f.PartnerStatus)
	}
	if f.Published == nil || !*f.Published {
		t.Errorf("published = %v, want true", f.Published)
	}
	if f.Limit != 25 || f.Offset != 50 {
		t.Errorf("limit/offset = %d/%d, want 25/50", f.Limit, f.Offset)
	}

	cases := map[string]bool{
		"false": false,
		"0":     false,
		"1":     true,
		"TRUE":  true,
	}
	for raw, want := range cases {
		got, err := ParseCollegeListFilter(url.Values{"published": {raw}})
		if err != nil {
			t.Errorf("published=%q: unexpected error %v", raw, err)
			continue
		}
		if got.Published == nil || *got.Published != want {
			t.Errorf("published=%q = %v, want %v", raw, got.Published, want)
		}
	}
}

func TestParseCollegeListFilterClampsLimit(t *testing.T) {
	cases := map[string]int{"1": 1, "200": 200, "201": 200, "9999": 200}
	for raw, want := range cases {
		f, err := ParseCollegeListFilter(url.Values{"limit": {raw}})
		if err != nil {
			t.Errorf("limit=%q: unexpected error %v", raw, err)
			continue
		}
		if f.Limit != want {
			t.Errorf("limit=%q = %d, want %d", raw, f.Limit, want)
		}
	}
}

func TestParseCollegeListFilterRejectsInvalid(t *testing.T) {
	bad := []url.Values{
		{"limit": {"0"}},
		{"limit": {"-5"}},
		{"limit": {"abc"}},
		{"offset": {"-1"}},
		{"offset": {"x"}},
		{"published": {"maybe"}},
		{"listing_type": {"unknown"}},
		{"partner_status": {"nope"}},
	}
	for _, q := range bad {
		if _, err := ParseCollegeListFilter(q); err == nil {
			t.Errorf("expected error for %v", q)
		}
	}
}

func TestBuildCollegeListWhere(t *testing.T) {
	pub := true
	f := CollegeListFilter{
		Query:         "iit",
		ListingType:   "verified_partner",
		PartnerStatus: "verified",
		Published:     &pub,
		Limit:         20,
		Offset:        40,
	}
	where, args := BuildCollegeListWhere(f)
	for _, frag := range []string{
		"c.deleted_at IS NULL",
		"c.name ILIKE $1",
		"COALESCE(c.short_name",
		"c.city",
		"official_email",
		"c.listing_type::text = $2",
		"c.partner_status::text = $3",
		"c.is_published = $4",
	} {
		if !strings.Contains(where, frag) {
			t.Errorf("where clause missing %q:\n%s", frag, where)
		}
	}
	wantArgs := []interface{}{"%iit%", "verified_partner", "verified", true}
	if len(args) != len(wantArgs) {
		t.Fatalf("args = %v, want %v", args, wantArgs)
	}
	for i := range wantArgs {
		if args[i] != wantArgs[i] {
			t.Errorf("arg[%d] = %v, want %v", i, args[i], wantArgs[i])
		}
	}
}

func TestCollegeListPageSQL(t *testing.T) {
	pub := false
	f := CollegeListFilter{Query: "abc", Published: &pub, Limit: 50, Offset: 100}
	listSQL, listArgs, countSQL, countArgs := CollegeListPageSQL(f)

	if !strings.Contains(listSQL, "LIMIT $3 OFFSET $4") {
		t.Errorf("list SQL missing pagination placeholders:\n%s", listSQL)
	}
	if !strings.HasSuffix(listSQL, "ORDER BY c.created_at ASC, c.id ASC LIMIT $3 OFFSET $4") {
		t.Errorf("list SQL unexpected tail:\n%s", listSQL)
	}
	if strings.Contains(countSQL, "LIMIT") || strings.Contains(countSQL, "OFFSET") {
		t.Errorf("count SQL must not paginate:\n%s", countSQL)
	}
	if !strings.HasPrefix(countSQL, "SELECT COUNT(*) FROM catalog.colleges c WHERE ") {
		t.Errorf("count SQL unexpected:\n%s", countSQL)
	}
	wantList := []interface{}{"%abc%", false, 50, 100}
	if len(listArgs) != len(wantList) {
		t.Fatalf("listArgs = %v, want %v", listArgs, wantList)
	}
	for i := range wantList {
		if listArgs[i] != wantList[i] {
			t.Errorf("listArgs[%d] = %v, want %v", i, listArgs[i], wantList[i])
		}
	}
	if len(countArgs) != 2 {
		t.Errorf("countArgs = %v, want 2 filter args", countArgs)
	}
}

func TestCollegesResponseJSONShape(t *testing.T) {
	raw, err := json.Marshal(CollegesResponse{Colleges: []CollegeRow{}, Total: 3})
	if err != nil {
		t.Fatal(err)
	}
	var env map[string]interface{}
	if err := json.Unmarshal(raw, &env); err != nil {
		t.Fatal(err)
	}
	if _, ok := env["colleges"]; !ok {
		t.Errorf("missing colleges key: %s", raw)
	}
	if env["total"] != float64(3) {
		t.Errorf("total = %v, want 3", env["total"])
	}

	raw, err = json.Marshal(CollegeRow{
		ID: "x", ListingType: "information_listing", SourceProvenance: "AISHE",
		IsPublished: true, CompletionPercent: 80, Completion: 80,
	})
	if err != nil {
		t.Fatal(err)
	}
	var row map[string]interface{}
	if err := json.Unmarshal(raw, &row); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"listing_type", "source_provenance", "is_published", "completion_percent"} {
		if _, ok := row[key]; !ok {
			t.Errorf("CollegeRow JSON missing %q: %s", key, raw)
		}
	}
}
