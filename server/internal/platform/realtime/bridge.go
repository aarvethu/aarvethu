package realtime

import (
	"context"
	"errors"
	"log/slog"

	"github.com/valkey-io/valkey-go"
)

// errNoBridge is returned when cross-instance fan-out is disabled (no Valkey
// client wired to the hub).
var errNoBridge = errors.New("realtime: no valkey bridge client")

// ensureValkeySubscription opens the dedicated pub/sub connection (lazily) and
// subscribes to topic if this instance now has its first local subscriber.
// Called with h.mu held.
func (h *Hub) ensureValkeySubscription(topic string) {
	h.psMu.Lock()
	defer h.psMu.Unlock()
	if h.closed {
		return
	}
	h.psSubs[topic]++
	if h.psSubs[topic] > 1 {
		return // already subscribed
	}
	if h.bridge == nil {
		// Cross-instance fan-out disabled (unit tests, or no Valkey wired).
		return
	}
	if h.ps == nil {
		if err := h.openValkeyBridge(); err != nil {
			// Failed to open the bridge: still serve local-only fan-out for
			// same-instance publishes. Cross-instance push is degraded.
			slog.Warn("realtime: valkey pub/sub bridge unavailable", "error", err.Error())
			return
		}
	}
	// Subscribe on the dedicated connection. This is fire-and-forget; messages
	// only flow once SUBSCRIBE is acknowledged by OnSubscription, but we don't
	// gate fan-out on it (self-publishes arrive via the same instance).
	if err := h.ps.Do(context.Background(), h.ps.B().Subscribe().Channel(topic).Build()).Error(); err != nil {
		slog.Warn("realtime: valkey subscribe failed", "topic", topic, "error", err.Error())
	}
}

// teardownValkeySubscription unsubscribes from topic when the last local
// subscriber leaves. Called with h.mu held.
func (h *Hub) teardownValkeySubscription(topic string) {
	h.psMu.Lock()
	defer h.psMu.Unlock()
	if h.psSubs[topic] > 0 {
		h.psSubs[topic]--
	}
	if h.psSubs[topic] == 0 && h.ps != nil {
		delete(h.psSubs, topic)
		if err := h.ps.Do(context.Background(), h.ps.B().Unsubscribe().Channel(topic).Build()).Error(); err != nil {
			slog.Warn("realtime: valkey unsubscribe failed", "topic", topic, "error", err.Error())
		}
	}
}

// openValkeyBridge obtains the dedicated pub/sub connection and installs the
// OnMessage hook that fans Valkey messages out to local subscribers.
func (h *Hub) openValkeyBridge() error {
	// The Hub is constructed with the raw valkey.Client via SetClient; the
	// bridge is a dedicated connection bound to pub/sub.
	if h.bridge == nil {
		return errNoBridge
	}
	ps, cancel := h.bridge.Dedicate()
	h.ps = ps
	h.psClose = func() {
		cancel()
	}

	// OnMessage fires on every PUBLISH to a subscribed channel. Fan out to
	// local subscribers of that topic.
	done := ps.SetPubSubHooks(valkey.PubSubHooks{
		OnMessage: func(m valkey.PubSubMessage) {
			h.fanOut(m.Channel, []byte(m.Message))
		},
	})
	// Consume the hook error channel in the background so a disconnect is
	// observed; we log and leave reconnect to the next subscription.
	go func() {
		for err := range done {
			if err != nil {
				slog.Warn("realtime: valkey pub/sub hook ended", "error", err.Error())
			}
		}
	}()
	return nil
}
