// course_definitions.go — Super-Admin Course Catalog console
// (catalog.course_definitions, migration 086).
//
//	GET    /admin/course-definitions        list the taxonomy (active + retired)
//	POST   /admin/course-definitions        add a course the colleges may offer
//	PATCH  /admin/course-definitions/{id}   edit / reactivate / reorder
//	DELETE /admin/course-definitions/{id}   remove one no college offers
//
// The console is the ONLY writer of the vocabulary. A college cannot invent a
// course (its add-course form is two selects), so this screen is where the
// platform decides what exists — which makes it the natural place to keep it
// current as new programmes appear, without a code change or a migration.
//
// Reads require admin/support (so the console and the college picker agree on
// one vocabulary); every WRITE requires the Super Admin role, matching the
// Growth / Profile Schema / Categories consoles. Support can see what a college
// can offer but cannot change the platform's offering list.
package admin

import (
	"errors"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/aarvethu/server/internal/domain/catalog"
	phttp "github.com/aarvethu/server/internal/platform/http"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
)

// ListCourseDefinitions handles GET /admin/course-definitions.
//
// active=false on purpose: the console must show a RETIRED definition too, with
// its offering count, or "why can't my college add this any more?" is
// unanswerable from the UI.
func (h *Handler) ListCourseDefinitions(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.requireAdmin(w, r); !ok {
		return
	}
	defs, err := h.courseDefs.ListCourseDefinitions(r.Context(), pmw.GetTx(r.Context()), false)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, map[string]interface{}{
		"definitions": defs,
		"levels":      catalog.CourseLevelLabels,
		"level_order": catalog.CourseLevels,
	})
}

// CreateCourseDefinition handles POST /admin/course-definitions.
func (h *Handler) CreateCourseDefinition(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	var d catalog.CourseDefinition
	if err := phttp.Decode(r, &d); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if err := catalog.ValidateCourseDefinition(d); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	created, err := h.courseDefs.CreateCourseDefinition(r.Context(), tx, d)
	if err != nil {
		writeCourseDefinitionConflict(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Course definition created: "+created.Degree+" "+created.Shortform, "catalog.course_definitions")
	// The public taxonomy is memoized for a minute (service.ListCourseDefinitions),
	// so a new definition reaches college pickers without a deploy.
	phttp.JSON(w, http.StatusCreated, created)
}

// UpdateCourseDefinition handles PATCH /admin/course-definitions/{id}.
//
// A rename propagates to every college offering the definition in the same
// transaction (repository.syncCourseMirrors), so no public profile can show the
// old label beside the new one.
func (h *Handler) UpdateCourseDefinition(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id, ok := courseDefinitionID(w, r)
	if !ok {
		return
	}
	var d catalog.CourseDefinition
	if err := phttp.Decode(r, &d); err != nil {
		phttp.Error(w, http.StatusBadRequest, "invalid request body")
		return
	}
	d.ID = id
	if err := catalog.ValidateCourseDefinition(d); err != nil {
		phttp.WriteError(w, err)
		return
	}
	tx := pmw.GetTx(r.Context())
	if err := h.courseDefs.UpdateCourseDefinition(r.Context(), tx, d); err != nil {
		if errors.Is(err, catalog.ErrNotFound) {
			phttp.Error(w, http.StatusNotFound, "course not found")
			return
		}
		writeCourseDefinitionConflict(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Course definition updated: "+d.Degree+" "+d.Shortform, "catalog.course_definitions")
	updated, err := h.courseDefs.GetCourseDefinition(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	phttp.JSON(w, http.StatusOK, updated)
}

// DeleteCourseDefinition handles DELETE /admin/course-definitions/{id}.
//
// A definition a college still offers cannot be deleted: its offerings would be
// orphaned, and the FK (ON DELETE RESTRICT) exists precisely to stop that. The
// answer is a 409 that names the real remedy — deactivate, which keeps every
// existing offering valid while closing the door to new ones.
func (h *Handler) DeleteCourseDefinition(w http.ResponseWriter, r *http.Request) {
	email, ok := h.requireSuperAdmin(w, r)
	if !ok {
		return
	}
	id, ok := courseDefinitionID(w, r)
	if !ok {
		return
	}
	tx := pmw.GetTx(r.Context())
	inUse, err := h.courseDefs.IsCourseDefinitionInUse(r.Context(), tx, id)
	if err != nil {
		phttp.WriteError(w, err)
		return
	}
	if inUse {
		phttp.Error(w, http.StatusConflict,
			"Colleges still offer this course, so it cannot be deleted. Deactivate it instead — that keeps their listings intact and stops new ones.")
		return
	}
	if err := h.courseDefs.DeleteCourseDefinition(r.Context(), tx, id); err != nil {
		if errors.Is(err, catalog.ErrNotFound) {
			phttp.Error(w, http.StatusNotFound, "course not found")
			return
		}
		if catalog.CourseDefinitionInUse(err) {
			// Lost a race with a concurrent offer; report the same truth.
			phttp.Error(w, http.StatusConflict,
				"Colleges still offer this course. Deactivate it instead of deleting.")
			return
		}
		phttp.WriteError(w, err)
		return
	}
	_ = h.repo.InsertAuditLog(r.Context(), tx, email, "admin",
		"Course definition deleted", "catalog.course_definitions")
	phttp.JSON(w, http.StatusOK, map[string]string{"message": "Course definition deleted."})
}

func courseDefinitionID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := chi.URLParam(r, "id")
	if !phttp.ValidUUID(id) {
		phttp.Error(w, http.StatusBadRequest, "invalid course definition id")
		return "", false
	}
	return id, true
}

// writeCourseDefinitionConflict answers 409 for either unique index and 400 for
// the length/format CHECKs, so an admin sees which mistake they made instead of a
// raw 23505/23514 from the database.
func writeCourseDefinitionConflict(w http.ResponseWriter, err error) {
	if msg, ok := catalog.CourseDefinitionConflict(err); ok {
		phttp.Error(w, http.StatusConflict, msg)
		return
	}
	if catalog.CourseDefinitionInUse(err) {
		phttp.Error(w, http.StatusConflict, "Colleges still offer this course. Deactivate it instead of deleting.")
		return
	}
	phttp.WriteError(w, err)
}