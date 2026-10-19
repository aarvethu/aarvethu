package catalog

import (
	"testing"

	"github.com/jackc/pgx/v5/pgtype"
)

// TestToStringSlice locks the TEXT[] coercion that fixes the college hostel /
// food / placement 500s ("cannot find encode plan", OID 0): a JSON-decoded
// []interface{} must reach pgx as []string bound to $n::text[].
func TestToStringSlice(t *testing.T) {
	cases := []struct {
		name string
		in   interface{}
		want []string
	}{
		{name: "json array coerced", in: []interface{}{"Vegetarian"}, want: []string{"Vegetarian"}},
		{name: "empty json array stays empty", in: []interface{}{}, want: []string{}},
		{name: "typed slice passes through", in: []string{"Double", "Triple"}, want: []string{"Double", "Triple"}},
		{name: "nil stays empty", in: nil, want: []string{}},
		{name: "blank string stays empty", in: "   ", want: []string{}},
		{name: "nil array entry dropped", in: []interface{}{"Vegetarian", nil}, want: []string{"Vegetarian"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := toStringSlice(tc.in)
			if len(got) != len(tc.want) {
				t.Fatalf("toStringSlice(%#v) = %#v, want %#v", tc.in, got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("toStringSlice(%#v) = %#v, want %#v", tc.in, got, tc.want)
				}
			}
		})
	}
}

// TestTextArrayColumns locks the full set of TEXT[] columns written through
// UpsertSection: placement recruiters plus the three hostel arrays plus food
// options. A column missing here regresses to the OID-0 encode 500.
func TestTextArrayColumns(t *testing.T) {
	for _, col := range []string{
		"college_placement.recruiters",
		"college_hostel.boys_room_types",
		"college_hostel.girls_room_types",
		"college_hostel.amenities",
		"college_food.options",
	} {
		if !textArrayColumns[col] {
			t.Fatalf("textArrayColumns missing %s", col)
		}
	}
}

// TestIsEmptyFieldValueStringSlice covers the []string branch added alongside
// the TEXT[] fix: UpdateSection normalizes nothing, so a required check must
// treat an empty typed slice as blank (the service test path builds one).
func TestIsEmptyFieldValueStringSlice(t *testing.T) {
	if !isEmptyFieldValue([]string{}) {
		t.Fatal("empty []string must be blank")
	}
	if isEmptyFieldValue([]string{"Vegetarian"}) {
		t.Fatal("non-empty []string must not be blank")
	}
}

// TestToStringSliceEncodesAtOIDZero reproduces the exact production 500 —
// pgx in QueryExecModeExec sends parameters with no type OID, and a raw
// JSON-decoded []interface{} has no encode plan ("cannot find encode plan",
// OID 0) — and proves toStringSlice produces the []string that pgx CAN encode
// as a text array. A regression that stops coercing (or returns nil) fails
// here, not in production.
func TestToStringSliceEncodesAtOIDZero(t *testing.T) {
	m := pgtype.NewMap()

	// The bug: the un-coerced JSON value cannot be encoded at OID 0.
	if _, err := m.Encode(0, pgtype.TextFormatCode, []interface{}{"Vegetarian"}, nil); err == nil {
		t.Fatal("raw []interface{} unexpectedly encoded at OID 0; the fix may be masking a changed pgx")
	}

	for _, tc := range []struct {
		name string
		in   interface{}
		want string
	}{
		{name: "single option", in: []interface{}{"Vegetarian"}, want: "{Vegetarian}"},
		{name: "empty amenities", in: []interface{}{}, want: "{}"},
		{name: "nil stays empty array", in: nil, want: "{}"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			buf, err := m.Encode(0, pgtype.TextFormatCode, toStringSlice(tc.in), nil)
			if err != nil {
				t.Fatalf("encode %#v failed: %v", tc.in, err)
			}
			if got := string(buf); got != tc.want {
				t.Fatalf("encode toStringSlice(%#v) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}
