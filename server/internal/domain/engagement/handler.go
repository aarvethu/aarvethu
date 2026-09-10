 // Package engagement — HTTP handler.
 //
 // Routes (mounted under /api):
 //
 //	GET    /notifications          list current user's notifications
 //	GET    /notifications/unread   unread badge count
 //	POST   /notifications/read-all mark all read (reference markRead L679–680)
 //	GET    /chats                  current user's chats (student or college)
 //	POST   /chats                  student: open chat + send first message
 //	                                {college_id, text}
 //	GET    /chats/{id}/messages    messages for a chat (RLS-scoped)
 //	POST   /chats/{id}/messages    append a message (student or college,
 //	                                scoped by RLS)
 package engagement
 
 import (
 	"net/http"
 
 	"github.com/go-chi/chi/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 	pmw "github.com/aarvethu/server/internal/platform/middleware"
 )
 
 // Handler holds the engagement HTTP handler dependencies.
 type Handler struct {
 	svc *Service
 }
 
 func NewHandler(svc *Service) *Handler {
 	return &Handler{svc: svc}
 }
 
 // Routes registers the engagement routes (mounted under /api).
 func (h *Handler) Routes(r chi.Router) {
 	r.Route("/notifications", func(r chi.Router) {
 		r.Get("/", h.ListNotifications)
 		r.Get("/unread", h.Unread)
 		r.Post("/read-all", h.MarkAllRead)
 	})
 	r.Route("/chats", func(r chi.Router) {
 		r.Get("/", h.ListChats)
 		r.Post("/", h.SendMessage)
 		r.Get("/{id}/messages", h.ChatMessages)
 		r.Post("/{id}/messages", h.SendMessageToChat)
 	})
 }
 
 // requireUser resolves the transaction and the current user's identity.
 func (h *Handler) requireUser(w http.ResponseWriter, r *http.Request) (string, string, string, bool) {
 	tx := pmw.GetTx(r.Context())
 	if tx == nil {
 		phttp.Error(w, http.StatusInternalServerError, "no transaction")
 		return "", "", "", false
 	}
 	email := pmw.GetEmail(r.Context())
 	if email == "" {
 		phttp.Error(w, http.StatusUnauthorized, "unauthorized")
 		return "", "", "", false
 	}
 	return email, pmw.GetRole(r.Context()), pmw.GetCollegeID(r.Context()), true
 }
 
 // ListNotifications handles GET /notifications.
 func (h *Handler) ListNotifications(w http.ResponseWriter, r *http.Request) {
 	email, _, _, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	items, err := h.svc.NotificationsList(r.Context(), tx, email)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{
 		"notifications": items,
 		"count":         len(items),
 	})
 }
 
 // Unread handles GET /notifications/unread.
 func (h *Handler) Unread(w http.ResponseWriter, r *http.Request) {
 	email, _, _, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	n, err := h.svc.UnreadCount(r.Context(), tx, email)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"unread": n})
 }
 
 // MarkAllRead handles POST /notifications/read-all.
 func (h *Handler) MarkAllRead(w http.ResponseWriter, r *http.Request) {
 	email, _, _, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	if err := h.svc.MarkAllRead(r.Context(), tx, email); err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"read": true})
 }
 
 // ListChats handles GET /chats — student sees own threads, college sees own.
 func (h *Handler) ListChats(w http.ResponseWriter, r *http.Request) {
 	email, role, collegeID, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	var (
 		chats []Chat
 		err   error
 	)
 	if role == "college" && collegeID != "" {
 		chats, err = h.svc.CollegeChats(r.Context(), tx, collegeID)
 	} else {
 		chats, err = h.svc.StudentChats(r.Context(), tx, email)
 	}
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"chats": chats, "count": len(chats)})
 }
 
 // SendMessage handles POST /chats (student opens thread + sends first message).
 func (h *Handler) SendMessage(w http.ResponseWriter, r *http.Request) {
 	email, role, _, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	if role != "student" {
 		phttp.Error(w, http.StatusForbidden, "student role required")
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	var body struct {
 		CollegeID string `json:"college_id"`
 		Text      string `json:"text"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	msg, err := h.svc.SendStudentMessage(r.Context(), tx, email, body.CollegeID, body.Text)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusCreated, msg)
 }
 
 // ChatMessages handles GET /chats/{id}/messages.
 func (h *Handler) ChatMessages(w http.ResponseWriter, r *http.Request) {
 	_, _, _, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid chat id")
 		return
 	}
 	msgs, err := h.svc.ChatMessages(r.Context(), tx, id)
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusOK, map[string]interface{}{"chat_id": id, "messages": msgs, "count": len(msgs)})
 }
 
 // SendMessageToChat handles POST /chats/{id}/messages (student or college,
 // RLS scopes which chat they may write to).
 func (h *Handler) SendMessageToChat(w http.ResponseWriter, r *http.Request) {
 	_, role, collegeID, ok := h.requireUser(w, r)
 	if !ok {
 		return
 	}
 	tx := pmw.GetTx(r.Context())
 	id := chi.URLParam(r, "id")
 	if !phttp.ValidUUID(id) {
 		phttp.Error(w, http.StatusBadRequest, "invalid chat id")
 		return
 	}
 	var body struct {
 		Text string `json:"text"`
 	}
 	if err := phttp.Decode(r, &body); err != nil {
 		phttp.Error(w, http.StatusBadRequest, "invalid request body")
 		return
 	}
 	var msg *Message
 	var err error
 	if role == "college" && collegeID != "" {
 		msg, err = h.svc.SendCollegeMessage(r.Context(), tx, collegeID, id, body.Text)
 	} else if role == "student" {
 		msg, err = h.svc.SendStudentMessageToChat(r.Context(), tx, id, body.Text)
 	} else {
 		phttp.Error(w, http.StatusForbidden, "unknown role")
 		return
 	}
 	if err != nil {
 		phttp.WriteError(w, err)
 		return
 	}
 	phttp.JSON(w, http.StatusCreated, msg)
 }

(End of file - total 216 lines)