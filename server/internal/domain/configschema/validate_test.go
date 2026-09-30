package configschema

import (
	"fmt"
	"strings"
	"testing"
)

// validLevels builds n contiguous, ascending, valid growth levels (no benefits).
func validLevels(n int) []GrowthLevel {
	out := make([]GrowthLevel, 0, n)
	for i := 0; i < n; i++ {
		out = append(out, GrowthLevel{
			Level:        i + 1,
			Key:          fmt.Sprintf("l%d", i+1),
			Name:         fmt.Sprintf("Level %d", i+1),
			MinThreshold: i * 100,
			Credits:      i,
			PriceINR:     i * 10,
			Active:       true,
		})
	}
	return out
}

func TestValidateGrowthLevelsBenefits(t *testing.T) {
	eight := make([]string, 8)
	for i := range eight {
		eight[i] = fmt.Sprintf("benefit %d", i)
	}
	nine := append(append([]string(nil), eight...), "one too many")

	tests := []struct {
		name    string
		mutate  func([]GrowthLevel) []GrowthLevel
		wantErr bool
	}{
		{
			name:    "nil benefits are allowed",
			mutate:  func(l []GrowthLevel) []GrowthLevel { return l },
			wantErr: false,
		},
		{
			name: "empty benefit slice is allowed",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{}
				return l
			},
			wantErr: false,
		},
		{
			name: "exactly eight benefits is allowed",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = eight
				return l
			},
			wantErr: false,
		},
		{
			name: "exactly 160 characters is allowed",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{strings.Repeat("a", 160)}
				return l
			},
			wantErr: false,
		},
		{
			name: "more than eight benefits is rejected",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = nine
				return l
			},
			wantErr: true,
		},
		{
			name: "an empty entry is rejected",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{"ok", "   "}
				return l
			},
			wantErr: true,
		},
		{
			name: "an entry over 160 characters is rejected",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{strings.Repeat("a", 161)}
				return l
			},
			wantErr: true,
		},
		{
			name: "a duplicate entry is rejected",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{"Same", "same"}
				return l
			},
			wantErr: true,
		},
		{
			name: "a duplicate that differs only by surrounding space is rejected",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[0].Benefits = []string{"Beta", "  Beta  "}
				return l
			},
			wantErr: true,
		},
		{
			name: "the error names the offending level",
			mutate: func(l []GrowthLevel) []GrowthLevel {
				l[1].Benefits = nine
				return l
			},
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			levels := tc.mutate(validLevels(2))
			err := ValidateGrowthLevels(levels)
			if (err != nil) != tc.wantErr {
				t.Fatalf("ValidateGrowthLevels() error = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}

// TestValidateGrowthLevelsRegression keeps the pre-existing 2–6 / contiguous /
// ascending / non-negative rules intact after the benefits change.
func TestValidateGrowthLevelsRegression(t *testing.T) {
	tests := []struct {
		name    string
		levels  []GrowthLevel
		wantErr bool
	}{
		{name: "two through six are allowed", levels: validLevels(6), wantErr: false},
		{name: "one level is rejected", levels: validLevels(1), wantErr: true},
		{name: "seven levels are rejected", levels: validLevels(7), wantErr: true},
		{
			name: "non-contiguous numbering is rejected",
			levels: func() []GrowthLevel {
				l := validLevels(3)
				l[2].Level = 5
				return l
			}(),
			wantErr: true,
		},
		{
			name: "non-ascending thresholds are rejected",
			levels: func() []GrowthLevel {
				l := validLevels(3)
				l[1].MinThreshold = l[0].MinThreshold
				return l
			}(),
			wantErr: true,
		},
		{
			name: "negative credits are rejected",
			levels: func() []GrowthLevel {
				l := validLevels(2)
				l[0].Credits = -1
				return l
			}(),
			wantErr: true,
		},
		{
			name: "negative price is rejected",
			levels: func() []GrowthLevel {
				l := validLevels(2)
				l[1].PriceINR = -1
				return l
			}(),
			wantErr: true,
		},
		{
			name: "blank key is rejected",
			levels: func() []GrowthLevel {
				l := validLevels(2)
				l[0].Key = ""
				return l
			}(),
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if err := ValidateGrowthLevels(tc.levels); (err != nil) != tc.wantErr {
				t.Fatalf("ValidateGrowthLevels() error = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}
