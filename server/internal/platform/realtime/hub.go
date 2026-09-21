package realtime

import (
	"context"
	"log/slog"
	"sync"

	"github.com/aarvethu/server/internal/platform/config"
	"github.com/valkey-io/valkey-go"
)

// Identity is the authenticated user context bound to a connection. It is
// established from the one-time ticket at handshake time and never changes for
// the life of the connection.
type Identity struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CollegeID string `json:"college_id,omitempty"`
}

// conn is one WebSocket connection. All writes go through a single writer
// goroutine draining out; the hub never writes to a conn from its own
// goroutines directly, which keeps fan-out race-free.
type conn struct {
	id       string // opaque id (ticket), used for logging
	identity Identity

	hub *Hub

	// out buffers outbound messages. When full, the hub drops the connection
	// (backpressure) — the client refetches on reconnect.
	out chan []byte

	// done is closed exactly once to signal the writer loop to exit (backpressure
	// drop or hub shutdown). Guarded by closeOnce.
	done      chan struct{}
	closeOnce sync.Once

	topics map[string]struct{} // topics this conn is subscribed to (incl. implicit)
}

// close idempotently signals the connection's writer loop to terminate.
func (c *conn) close() error {
	c.closeOnce.Do(func() { close(c.done) })
	return nil
}

// Hub is the per-instance in-memory registry and fan-out broker. It owns the
// WebSocket connection lifecycle, per-user limits, topic authorization, and the
// Valkey pub/sub bridge for multi-instance scale-out.
type Hub struct {
	cfg config.WSConfig

	// authorizer validates client-requested chat subscriptions (RLS-enforced).
	authorizer Authorizer

	// bridge is the raw Valkey client used to open the dedicated pub/sub
	// connection for cross-instance fan-out (nil disables the bridge).
	bridge valkey.Client

	mu     sync.Mutex
	conns  map[*conn]struct{}        // all live connections
	local  map[string]map[*conn]bool // topic -> subscribed local conns
	byUser map[string]int            // identity key -> conn count (per-user cap)

	// Valkey pub/sub bridge state.
	psMu    sync.Mutex
	ps      valkey.DedicatedClient // dedicated pub/sub connection
	psSubs  map[string]int         // topic -> number of local subscribers
	psClose func()
	closed  bool
}

// NewHub builds a Hub with the given config, authorizer and Valkey bridge. The
// Valkey pub/sub bridge is lazy: the dedicated connection is opened on the
// first topic subscription. bridge may be nil to disable cross-instance fan-out.
func NewHub(cfg config.WSConfig, authorizer Authorizer, bridge valkey.Client) *Hub {
	return &Hub{
		cfg:        cfg,
		authorizer: authorizer,
		bridge:     bridge,
		conns:      make(map[*conn]struct{}),
		local:      make(map[string]map[*conn]bool),
		byUser:     make(map[string]int),
		psSubs:     make(map[string]int),
	}
}

// identityKey uniquely identifies a user across roles for the per-user cap.
func identityKey(id Identity) string {
	if id.Email != "" {
		return "u:" + id.Email
	}
	return "id:" + id.UserID
}

// canConnect reports whether another connection is allowed for this identity
// (per-user cap). Caller holds mu.
func (h *Hub) canConnect(id Identity) bool {
	return h.byUser[identityKey(id)] < h.cfg.MaxConnsPerUser
}

// register adds a connection and its implicit topics (notifications, chat list)
// derived from identity. It returns false if the per-user cap is exceeded.
func (h *Hub) register(c *conn) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if !h.canConnect(c.identity) {
		return false
	}
	h.conns[c] = struct{}{}
	h.byUser[identityKey(c.identity)]++
	c.topics = map[string]struct{}{}

	// Implicit subscriptions from identity (no client choice, RLS-backed).
	if c.identity.Email != "" {
		h.subscribeLocked(c, NotifTopic(c.identity.Email))
	}
	switch c.identity.Role {
	case "college":
		if c.identity.CollegeID != "" {
			h.subscribeLocked(c, ChatsCollegeTopic(c.identity.CollegeID))
		}
	case "student":
		if c.identity.Email != "" {
			h.subscribeLocked(c, ChatsStudentTopic(c.identity.Email))
		}
	case "guide":
		h.subscribeLocked(c, GuideRequestsTopic(c.identity.UserID))
		h.subscribeLocked(c, GuideCRMTopic(c.identity.UserID))
	}
	return true
}

// subscribeLocked adds c to topic's local fan-out, opening the Valkey bridge
// subscription on the first local subscriber. Caller holds h.mu.
func (h *Hub) subscribeLocked(c *conn, topic string) {
	if _, ok := c.topics[topic]; ok {
		return
	}
	c.topics[topic] = struct{}{}
	if h.local[topic] == nil {
		h.local[topic] = make(map[*conn]bool)
	}
	if !h.local[topic][c] {
		h.local[topic][c] = true
		h.ensureValkeySubscription(topic)
	}
}

// SubscribeChat authorizes and subscribes a conn to a chat topic
// (client-requested, RLS-enforced). Returns false if not authorized.
func (h *Hub) SubscribeChat(ctx context.Context, c *conn, chatID string) bool {
	if h.authorizer == nil || !h.authorizer.CanSubscribeChat(ctx, c.identity, chatID) {
		return false
	}
	topic := ChatTopic(chatID)
	h.mu.Lock()
	h.subscribeLocked(c, topic)
	h.mu.Unlock()
	return true
}

// Unsubscribe removes a conn from a topic, tearing down the Valkey bridge
// subscription when the last local subscriber leaves.
func (h *Hub) Unsubscribe(c *conn, topic string) {
	h.mu.Lock()
	if _, ok := c.topics[topic]; !ok {
		h.mu.Unlock()
		return
	}
	delete(c.topics, topic)
	if set := h.local[topic]; set != nil {
		delete(set, c)
		if len(set) == 0 {
			delete(h.local, topic)
			h.teardownValkeySubscription(topic)
		}
	}
	h.mu.Unlock()
}

// unregister removes a conn entirely (on disconnect), clearing all its topics.
func (h *Hub) unregister(c *conn) {
	h.mu.Lock()
	for topic := range c.topics {
		if set := h.local[topic]; set != nil {
			delete(set, c)
			if len(set) == 0 {
				delete(h.local, topic)
				h.teardownValkeySubscription(topic)
			}
		}
	}
	c.topics = map[string]struct{}{}
	delete(h.conns, c)
	key := identityKey(c.identity)
	if h.byUser[key] > 0 {
		h.byUser[key]--
	}
	h.mu.Unlock()
}

// fanOut delivers payload to every local conn subscribed to topic, dropping
// the connection (backpressure) when its out buffer is full.
func (h *Hub) fanOut(topic string, payload []byte) {
	h.mu.Lock()
	targets := make([]*conn, 0, len(h.local[topic]))
	for c := range h.local[topic] {
		targets = append(targets, c)
	}
	h.mu.Unlock()

	for _, c := range targets {
		select {
		case c.out <- payload:
		default:
			// Backpressure: out buffer full. Drop the conn; the client refetches
			// on reconnect. Close happens in the writer loop via closed flag.
			slog.Warn("realtime: backpressure, dropping conn", "conn", c.id)
			_ = c.close()
		}
	}
}

// FanOutLocal delivers payload to local subscribers (used by the WS handler for
// same-instance publish on non-transactional paths; normally Valkey drives it).
func (h *Hub) FanOutLocal(topic string, payload []byte) {
	h.fanOut(topic, payload)
}

// Count returns the number of live connections (for health/logging).
func (h *Hub) Count() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.conns)
}

// Close gracefully shuts down all connections and the Valkey bridge.
func (h *Hub) Close() {
	h.mu.Lock()
	h.closed = true
	conns := make([]*conn, 0, len(h.conns))
	for c := range h.conns {
		conns = append(conns, c)
	}
	h.mu.Unlock()

	for _, c := range conns {
		_ = c.close()
	}

	h.psMu.Lock()
	if h.psClose != nil {
		h.psClose()
		h.psClose = nil
	}
	h.psMu.Unlock()
	slog.Info("realtime: hub closed")
}
