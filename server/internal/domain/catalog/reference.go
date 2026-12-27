// reference.go — public read-only reference data for the portal slice store:
// canonical districts/cities (migration 154) and the listing-type enum (097).
package catalog

import (
	"net/http"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

type ReferenceDistrict struct {
	ID    int    `json:"id"`
	State string `json:"state"`
	Name  string `json:"name"`
}

type ReferenceCity struct {
	ID       int    `json:"id"`
	State    string `json:"state"`
	District string `json:"district"`
	Name     string `json:"name"`
}

// GetReferenceDistricts handles GET /reference/districts.
func (h *Handler) GetReferenceDistricts(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT id, state_name, name FROM system.reference_districts
		ORDER BY state_name, name`)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	defer rows.Close()
	out := make([]ReferenceDistrict, 0)
	for rows.Next() {
		var d ReferenceDistrict
		if err := rows.Scan(&d.ID, &d.State, &d.Name); err != nil {
			phttp.WriteError(w, err)
			return
		}
		out = append(out, d)
	}
	if err := rows.Err(); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": out})
}

// GetReferenceCities handles GET /reference/cities (optional state/district filters).
func (h *Handler) GetReferenceCities(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	state := r.URL.Query().Get("state")
	district := r.URL.Query().Get("district")
	rows, err := tx.Query(r.Context(), `
		SELECT id, state_name, district_name, name
		FROM system.reference_cities
		WHERE ($1 = '' OR lower(state_name) = lower($1))
		  AND ($2 = '' OR lower(district_name) = lower($2))
		ORDER BY state_name, district_name, name`, state, district)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	defer rows.Close()
	out := make([]ReferenceCity, 0)
	for rows.Next() {
		var c ReferenceCity
		if err := rows.Scan(&c.ID, &c.State, &c.District, &c.Name); err != nil {
			phttp.WriteError(w, err)
			return
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": out})
}

// GetReferenceListingTypes handles GET /reference/listing-types — the values of
// the college_listing_type enum, read from the live DB so it never drifts.
func (h *Handler) GetReferenceListingTypes(w http.ResponseWriter, r *http.Request) {
	tx := pmw.GetTx(r.Context())
	if tx == nil {
		phttp.Error(w, http.StatusInternalServerError, "no transaction")
		return
	}
	rows, err := tx.Query(r.Context(), `
		SELECT unnest(enum_range(NULL::public.college_listing_type))::text`)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			phttp.WriteError(w, err)
			return
		}
		out = append(out, v)
	}
	if err := rows.Err(); err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]any{"items": out})
}
