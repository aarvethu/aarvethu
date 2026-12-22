package admin

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

const (
	// DefaultCollegeListLimit is the page size for GET /admin/colleges when no
	// limit is supplied.
	DefaultCollegeListLimit = 50
	// MaxCollegeListLimit caps GET /admin/colleges limit.
	MaxCollegeListLimit = 200
)

// CollegeListFilter holds the parsed GET /admin/colleges query filters.
type CollegeListFilter struct {
	Query         string
	ListingType   string
	PartnerStatus string
	Published     *bool
	Limit         int
	Offset        int
}

var validPartnerStatuses = map[string]bool{
	"draft":               true,
	"submitted":           true,
	"under_verification":  true,
	"correction_required": true,
	"verified":            true,
	"suspended":           true,
	"rejected":            true,
}

// ParseCollegeListFilter parses and validates the GET /admin/colleges query
// params: q, listing_type, partner_status, published, limit (default 50, max
// 200), offset (default 0). Invalid values return an error for a 400 response.
func ParseCollegeListFilter(q url.Values) (CollegeListFilter, error) {
	f := CollegeListFilter{
		Query:         strings.TrimSpace(q.Get("q")),
		ListingType:   strings.TrimSpace(q.Get("listing_type")),
		PartnerStatus: strings.TrimSpace(q.Get("partner_status")),
		Limit:         DefaultCollegeListLimit,
		Offset:        0,
	}
	if f.ListingType != "" && f.ListingType != "information_listing" && f.ListingType != "verified_partner" {
		return f, fmt.Errorf("listing_type must be information_listing or verified_partner")
	}
	if f.PartnerStatus != "" && !validPartnerStatuses[f.PartnerStatus] {
		return f, fmt.Errorf("invalid partner_status")
	}
	switch strings.ToLower(strings.TrimSpace(q.Get("published"))) {
	case "":
	case "true", "1":
		v := true
		f.Published = &v
	case "false", "0":
		v := false
		f.Published = &v
	default:
		return f, fmt.Errorf("published must be true or false")
	}
	if v := strings.TrimSpace(q.Get("limit")); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n <= 0 {
			return f, fmt.Errorf("limit must be a positive integer")
		}
		if n > MaxCollegeListLimit {
			n = MaxCollegeListLimit
		}
		f.Limit = n
	}
	if v := strings.TrimSpace(q.Get("offset")); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 0 {
			return f, fmt.Errorf("offset must be a non-negative integer")
		}
		f.Offset = n
	}
	return f, nil
}

// BuildCollegeListWhere returns the WHERE clause (leading " WHERE ") and its
// positional args. Shared by the page query and the total-count query.
func BuildCollegeListWhere(f CollegeListFilter) (string, []interface{}) {
	where := " WHERE c.deleted_at IS NULL"
	args := []interface{}{}
	argIdx := 1
	if f.Query != "" {
		where += fmt.Sprintf(
			" AND (c.name ILIKE $%d OR COALESCE(c.short_name,'') ILIKE $%d OR COALESCE(c.city,'') ILIKE $%d OR COALESCE(c.official_email,'') ILIKE $%d)",
			argIdx, argIdx, argIdx, argIdx)
		args = append(args, "%"+f.Query+"%")
		argIdx++
	}
	if f.ListingType != "" {
		where += fmt.Sprintf(" AND c.listing_type::text = $%d", argIdx)
		args = append(args, f.ListingType)
		argIdx++
	}
	if f.PartnerStatus != "" {
		where += fmt.Sprintf(" AND c.partner_status::text = $%d", argIdx)
		args = append(args, f.PartnerStatus)
		argIdx++
	}
	if f.Published != nil {
		where += fmt.Sprintf(" AND c.is_published = $%d", argIdx)
		args = append(args, *f.Published)
		argIdx++
	}
	return where, args
}

// CollegeListPageSQL builds the page query and the count query for the admin
// college directory. Both share BuildCollegeListWhere's args; the page query
// appends limit and offset as trailing args.
func CollegeListPageSQL(f CollegeListFilter) (listSQL string, listArgs []interface{}, countSQL string, countArgs []interface{}) {
	where, whereArgs := BuildCollegeListWhere(f)
	countSQL = "SELECT COUNT(*) FROM catalog.colleges c" + where
	countArgs = whereArgs
	argIdx := len(whereArgs) + 1
	listSQL = `SELECT c.id::text, c.name, COALESCE(c.city,''), COALESCE(c.state,''),
	       COALESCE(c.partner_status::text,''), COALESCE(c.correction_note,''),
	       COALESCE(c.rating,0), COALESCE(c.score,0),
	       COALESCE(c.listing_type::text,''), COALESCE(c.source_provenance,''),
	       COALESCE(c.is_published,false), COALESCE(c.completion_percent,0)
	FROM catalog.colleges c` + where +
		fmt.Sprintf(" ORDER BY c.created_at ASC, c.id ASC LIMIT $%d OFFSET $%d", argIdx, argIdx+1)
	listArgs = append(append([]interface{}{}, whereArgs...), f.Limit, f.Offset)
	return listSQL, listArgs, countSQL, countArgs
}

// CollegesResponse is the GET /admin/colleges JSON envelope.
type CollegesResponse struct {
	Colleges []CollegeRow `json:"colleges"`
	Total    int          `json:"total"`
}
