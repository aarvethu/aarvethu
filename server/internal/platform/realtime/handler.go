package realtime

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
	pmw "github.com/aarvethu/server/internal/platform/middleware"
	"github.com/coder/websocket"
	"github.com/valkey-io/valkey-go"
)

// ticketGetDel atomically reads-and-deletes a one-time WS ticket (single-use,
// replay-proof). Used instead of a non-atomic GET+DEL.
var ticketGetDel = valkey.NewLuaScript(`
local v = redis.call('GET', KEYS[1])
if v then redis.call('DEL', KEYS[1]) end
return v
`)

// ticketPrefix is the Valkey key prefix for one-time WS tickets.
const ticketPrefix = "ws:ticket:"

// Handler exposes the realtime WebSocket endpoints:
//
//	POST /api/ws/ticket   (cookie-auth + CSRF) → {ticket} single-use, 30s TTL
//	GET  /api/ws?ticket=  (upgrade)            → realtime channel
//
// Browsers cannot set custom headers on a WebSocket handshake and SameSite=Lax
// cookies will not ride a cross-origin handshake, so the ticket is the auth
// boundary: the client fetches it over the existing cookie-authenticated api()
// (which handles 401-refresh) and presents it on the handshake.
type Handler struct {
	cfg  config.WSConfig
	hub  *Hub
	vkey valkey.Client
}

// NewHandler builds the realtime HTTP handler.
func NewHandler(cfg config.WSConfig, hub *Hub, vkey valkey.Client) *Handler {
	return &Handler{cfg: cfg, hub: hub, vkey: vkey}
}

// Routes registers the realtime routes on the given router (mounted under /api).
type Router interface {
	Get(pattern string, handlerFn http.HandlerFunc)
	Post(pattern string, handlerFn http.HandlerFunc)
}

// Routes registers GET /api/ws and POST /api/ws/ticket.
func (h *Handler) Routes(r Router) {
	r.Get("/ws", h.ServeWS)
	r.Post("/ws/ticket", h.IssueTicket)
}

// IssueTicket handles POST /api/ws/ticket. It reads the authenticated identity
// from the request context (set by middleware.Auth), stores it in Valkey under
// a random single-use key with a short TTL, and returns the ticket.
func (h *Handler) IssueTicket(w http.ResponseWriter, r *http.Request) {
	id := Identity{
		UserID:    pmw.GetUserID(r.Context()),
		Email:     pmw.GetEmail(r.Context()),
		Role:      pmw.GetRole(r.Context()),
		CollegeID: pmw.GetCollegeID(r.Context()),
	}
	if id.UserID == "" || id.Email == "" {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	ticket, err := randomToken(32)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
		return
	}

	body, err := json.Marshal(id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	if err := h.vkey.Do(ctx, h.vkey.B().Set().Key(ticketPrefix+ticket).Value(string(body)).ExSeconds(int64(h.cfg.TicketTTL.Seconds())).Build()).Error(); err != nil {
		slog.Warn("realtime: ticket store failed", "error", err.Error())
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"ticket": ticket})
}

// ServeWS handles GET /api/ws?ticket=… — the WebSocket upgrade.
func (h *Handler) ServeWS(w http.ResponseWriter, r *http.Request) {
	// WS handshake CSRF defense: strict Origin allowlist. CORS middleware alone
	// does not block GET upgrades.
	if !h.originAllowed(r) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "origin not allowed"})
		return
	}

	ticket := r.URL.Query().Get("ticket")
	if ticket == "" {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "ticket required"})
		return
	}

	id, ok := h.consumeTicket(r.Context(), ticket)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid or expired ticket"})
		return
	}

	// Accept the upgrade. Compression is on for chat payloads (text frames).
	wsConn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns:  []string{"*"}, // we validated Origin above explicitly
		CompressionMode: websocket.CompressionContextTakeover,
	})
	if err != nil {
		slog.Warn("realtime: websocket accept failed", "error", err.Error())
		return
	}

	c := &conn{
		id:       ticket,
		identity: id,
		hub:      h.hub,
		out:      make(chan []byte, 16),
		done:     make(chan struct{}),
	}

	if !h.hub.register(c) {
		_ = wsConn.Close(websocket.StatusPolicyViolation, "too many connections")
		return
	}

	h.serveConn(wsConn, c)
}

// consumeTicket validates and atomically redeems a one-time ticket.
func (h *Handler) consumeTicket(ctx context.Context, ticket string) (Identity, bool) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	res := ticketGetDel.Exec(ctx, h.vkey, []string{ticketPrefix + ticket}, nil)
	raw, err := res.ToString()
	if err != nil || raw == "" {
		return Identity{}, false
	}
	var id Identity
	if err := json.Unmarshal([]byte(raw), &id); err != nil || id.UserID == "" {
		return Identity{}, false
	}
	return id, true
}

func (h *Handler) originAllowed(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		// Non-browser clients (curl/websocat) send no Origin. Requiring one
		// would break them; the ticket is the auth boundary. Accept missing
		// Origin but reject a mismatched present one.
		return true
	}
	for _, o := range h.cfg.Origins {
		if strings.TrimSpace(o) == origin {
			return true
		}
	}
	return false
}

// serveConn runs the full connection lifecycle: ready ack, reader loop (with
// rate limiting), ping/data-heartbeat loop, lifetime cap, and teardown. It
// blocks until the connection closes.
func (h *Handler) serveConn(ws *websocket.Conn, c *conn) {
	defer func() {
		h.hub.unregister(c)
		_ = ws.Close(websocket.StatusNormalClosure, "bye")
	}()

	ctx := context.Background()

	// Send the ready ack so the client knows handshake+auth succeeded.
	if err := c.writeJSON(ctx, ws, map[string]interface{}{"type": "ready"}); err != nil {
		return
	}

	// Reader goroutine: drains client messages (subscribe/unsubscribe) with a
	// per-conn rate limit. c.mu guards client writes done from this goroutine
	// (ws.Write is not safe for concurrent use, so only this goroutine writes
	// to the socket via c.writeJSON which uses the same writer loop). To keep
	// writes single-goroutine we funnel everything through the writer loop and
	// have the ping loop also go through it. The reader only calls into the hub.
	readerErr := make(chan error, 1)
	go func() {
		readerErr <- h.readLoop(ctx, ws, c)
	}()

	// Writer loop: drains c.out and emits protocol ping plus a browser-visible
	// data heartbeat on a ticker. Browsers do not expose ping/pong frames to JS,
	// so the hb frame is the client's liveness signal.
	ticker := time.NewTicker(h.cfg.PingInterval)
	defer ticker.Stop()

	lifetime := time.NewTimer(h.cfg.MaxLifetime)
	defer lifetime.Stop()

	for {
		select {
		case payload := <-c.out:
			if err := ws.Write(ctx, websocket.MessageText, payload); err != nil {
				return
			}
		case <-c.done:
			// Backpressure drop or hub shutdown.
			_ = ws.Close(websocket.StatusGoingAway, "connection dropped")
			return
		case <-ticker.C:
			ctxPing, cancel := context.WithTimeout(ctx, 5*time.Second)
			err := ws.Ping(ctxPing)
			cancel()
			if err != nil {
				return
			}
			if err := c.writeJSON(ctx, ws, map[string]interface{}{"type": "hb"}); err != nil {
				return
			}
		case <-lifetime.C:
			// Max lifetime reached → close 1012 so the client reconnects with a
			// fresh ticket (keeps session revocation meaningful).
			_ = ws.Close(websocket.StatusServiceRestart, "max lifetime reached")
			return
		case err := <-readerErr:
			if err != nil && !errors.Is(err, context.Canceled) && !errors.Is(err, websocket.CloseError{}) {
				slog.Debug("realtime: reader ended", "conn", c.id, "error", err.Error())
			}
			return
		case <-ctx.Done():
			return
		}
	}
}

// readLoop reads and dispatches client messages until the connection closes.
func (h *Handler) readLoop(ctx context.Context, ws *websocket.Conn, c *conn) error {
	// Per-conn rate limiter: MaxMessageRate messages per second window.
	var (
		mu     sync.Mutex
		window = time.Now()
		count  = 0
	)
	rateOK := func() bool {
		mu.Lock()
		defer mu.Unlock()
		now := time.Now()
		if now.Sub(window) >= time.Second {
			window = now
			count = 0
		}
		count++
		return count <= h.cfg.MaxMessageRate
	}

	for {
		_, data, err := ws.Read(ctx)
		if err != nil {
			return err
		}
		if !rateOK() {
			_ = ws.Close(websocket.StatusPolicyViolation, "message rate exceeded")
			return errors.New("rate exceeded")
		}
		if len(data) > 4096 {
			_ = ws.Close(websocket.StatusMessageTooBig, "message too large")
			return errors.New("message too large")
		}
		var msg clientMsg
		if err := json.Unmarshal(data, &msg); err != nil {
			continue // ignore malformed frames
		}
		switch msg.Type {
		case "subscribe":
			if strings.HasPrefix(msg.Topic, TopicChatPrefix) {
				chatID := strings.TrimPrefix(msg.Topic, TopicChatPrefix)
				if chatID == "" {
					continue
				}
				if !c.hub.SubscribeChat(ctx, c, chatID) {
					_ = ws.Close(websocket.StatusPolicyViolation, "not authorized for topic")
					return errors.New("unauthorized chat subscribe")
				}
			}
			// Implicit topics (notif:, chats:) are identity-derived and cannot
			// be (un)subscribed by the client — ignore.
		case "unsubscribe":
			c.hub.Unsubscribe(c, msg.Topic)
		default:
			// Ignore unknown message types.
		}
	}
}

// clientMsg is a client→server realtime message.
type clientMsg struct {
	Type  string `json:"type"`  // subscribe | unsubscribe
	Topic string `json:"topic"` // chat:<id>
}

// writeJSON writes a JSON text frame through the single writer loop.
func (c *conn) writeJSON(ctx context.Context, ws *websocket.Conn, v interface{}) error {
	data, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return ws.Write(ctx, websocket.MessageText, data)
}

// writeJSON is the package-level HTTP JSON responder.
func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// randomToken returns n bytes of cryptographically random data base64-encoded.
func randomToken(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}
