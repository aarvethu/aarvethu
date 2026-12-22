package catalog

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestNormalizeSearchFilters(t *testing.T) {
	cases := []struct {
		in           SearchFilters
		wantLimit    int
		wantOffset   int
	}{
		{SearchFilters{}, 100, 0},
		{SearchFilters{Limit: -1}, 100, 0},
		{SearchFilters{Limit: 101}, 100, 0},
		{SearchFilters{Limit: 100}, 100, 0},
		{SearchFilters{Limit: 24, Offset: 48}, 24, 48},
		{SearchFilters{Limit: 24, Offset: -3}, 24, 0},
	}
	for _, tc := range cases {
		got := NormalizeSearchFilters(tc.in)
		if got.Limit != tc.wantLimit || got.Offset != tc.wantOffset {
			t.Errorf("NormalizeSearchFilters(%+v) = limit %d offset %d, want %d/%d",
				tc.in, got.Limit, got.Offset, tc.wantLimit, tc.wantOffset)
		}
	}
}

func TestBuildSearchWhere(t *testing.T) {
	where, args := BuildSearchWhere(SearchFilters{
		Query:    "iit",
		State:    "Kerala",
		Category: "engineering",
		Sort:     "fees_low",
		Limit:    24,
		Offset:   48,
	})
	if !strings.HasPrefix(where, " WHERE c.deleted_at IS NULL AND c.is_published") {
		t.Errorf("where must filter published/deleted:\n%s", where)
	}
	for _, frag := range []string{
		"name ILIKE $1",
		"city ILIKE $1",
		"state ILIKE $1",
		"AND state = $2",
		"catalog.college_category_links",
		"$3",
	} {
		if !strings.Contains(where, frag) {
			t.Errorf("where clause missing %q:\n%s", frag, where)
		}
	}
	if strings.Contains(where, "LIMIT") || strings.Contains(where, "ORDER BY") {
		t.Errorf("where clause must not contain paging/ordering:\n%s", where)
	}
	if len(args) != 3 {
		t.Fatalf("args = %v, want 3", args)
	}
	if args[0] != "%iit%" || args[1] != "Kerala" || args[2] != "engineering" {
		t.Errorf("args = %v, want [%%iit%% Kerala engineering]", args)
	}
}

func TestBuildSearchWhereNoFilters(t *testing.T) {
	where, args := BuildSearchWhere(SearchFilters{})
	if where != " WHERE c.deleted_at IS NULL AND c.is_published" {
		t.Errorf("where = %q", where)
	}
	if len(args) != 0 {
		t.Errorf("args = %v, want empty", args)
	}
}

func TestSearchOrderBy(t *testing.T) {
	cases := map[string]string{
		"":           " ORDER BY sponsored DESC, rating DESC, name ASC",
		"relevance":  " ORDER BY sponsored DESC, rating DESC, name ASC",
		"rating":     " ORDER BY sponsored DESC, rating DESC, name ASC",
		"fees_low":   " ORDER BY sponsored DESC, min_tuition ASC NULLS LAST, name ASC",
		"fees_high":  " ORDER BY sponsored DESC, min_tuition DESC NULLS LAST, name ASC",
		"score":      " ORDER BY sponsored DESC, score DESC, name ASC",
		"placement":  " ORDER BY sponsored DESC, (\n\t\t\tSELECT cp.percentage FROM catalog.college_placement cp\n\t\t\tWHERE cp.college_id = c.id) DESC NULLS LAST, name ASC",
	}
	for in, want := range cases {
		if got := SearchOrderBy(in); got != want {
			t.Errorf("SearchOrderBy(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSearchCollegesResponseJSONShape(t *testing.T) {
	raw, err := json.Marshal(SearchCollegesResponse{
		Colleges: []CollegeCard{},
		Count:    0,
		Total:    7,
		Limit:    24,
		Offset:   48,
	})
	if err != nil {
		t.Fatal(err)
	}
	var env map[string]interface{}
	if err := json.Unmarshal(raw, &env); err != nil {
		t.Fatal(err)
	}
	if env["total"] != float64(7) || env["limit"] != float64(24) || env["offset"] != float64(48) || env["count"] != float64(0) {
		t.Errorf("unexpected envelope: %s", raw)
	}
	if _, ok := env["colleges"]; !ok {
		t.Errorf("missing colleges key: %s", raw)
	}
}
