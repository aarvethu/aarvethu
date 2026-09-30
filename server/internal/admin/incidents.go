// incidents.go — Super-Admin / Support incident console endpoints.
//
//	GET   /admin/incidents            filtered list + total
//	GET   /admin/incidents/metrics    KPI counters + 24h trend buckets
//	GET   /admin/incidents/{id}       one incident (full detail)
//	PATCH /admin/incidents/{id}       set status unresolved|resolved|ignored
//
// Reads require admin or support; status writes require admin and are recorded
// in the append-only audit log (trust rule §12.8). Every read runs inside the
// request's RLS transaction, so the incident_admin_read policy applies.
package admin

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"

	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/aarvethu/server/internal/platform/incident"
)

// incidentFilterFromQuery parses the console filter.
func incidentFilterFromQuery(r *http.Request) incident.Filter {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	return incident.Filter{
		Severity: q.Get("severity"),
		Source:   q.Get("source"),
		Service:  q.Get("service"),
		Status:   q.Get("status"),
		Query:    q.Get("q"),
		Limit:    limit,
		Offset:   offset,
	}
}

// ListIncidents handles GET /admin/incidents.
func (h *Handler) ListIncidents(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	if h.incidents == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "incident console unavailable")
		return
	}
	rows, total, err := h.incidents.List(r.Context(), pmw.GetTx(r.Context()), incidentFilterFromQuery(r))
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{"incidents": rows, "total": total})
}

// IncidentMetrics handles GET /admin/incidents/metrics.
func (h *Handler) IncidentMetrics(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	if h.incidents == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "incident console unavailable")
		return
	}
	tx := pmw.GetTx(r.Context())
	metrics, err := h.incidents.Metrics(r.Context(), tx)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	hours, _ := strconv.Atoi(r.URL.Query().Get("hours"))
	series, err := h.incidents.Timeseries(r.Context(), tx, hours)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"metrics":    metrics,
		"timeseries": series,
	})
}

// IncidentDetail handles GET /admin/incidents/{id}.
func (h *Handler) IncidentDetail(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	if h.incidents == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "incident console unavailable")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid incident id")
		return
	}
	rec, err := h.incidents.Get(r.Context(), pmw.GetTx(r.Context()), id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, rec)
}

// UpdateIncidentStatus handles PATCH /admin/incidents/{id} {status}.
func (h *Handler) UpdateIncidentStatus(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	if h.incidents == nil {
		phttp.Error(w, http.StatusServiceUnavailable, "incident console unavailable")
		return
	}
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid incident id")
		return
	}
	var body struct {
		Status string `json:"status"`
	}
	if err := phttp.Decode(r, &body); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	tx := pmw.GetTx(r.Context())
	rec, err := h.incidents.SetStatus(r.Context(), tx, id, body.Status, email)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Incident status updated: "+rec.IncidentCode+" -> "+rec.Status, "system.incident_log")
	phttp.JSON(w, http.StatusOK, rec)
}
