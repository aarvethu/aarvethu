// Package realtime implements the read-side push channel that replaces the
// doc'd long-poll (server-architecture §5.6a).
//
// It is deliberately platform-level: domains publish opaque payloads to topic
// names without ever importing WebSocket or Valkey details. The single fan-out
// abstraction (Publisher) implements §5.6's "Valkey pub/sub, not DB polling"
// prescription — each browser tab holds ONE WebSocket with zero DB connections,
// and multi-instance Render scale-out rides Valkey pub/sub.
package realtime

import (
	"context"
	"log/slog"
	"time"

	"github.com/aarvethu/server/internal/platform/middleware"
	"github.com/valkey-io/valkey-go"
)

// defaultPubTimeout bounds a single Valkey PUBLISH round-trip so a slow cache
// never stalls a response goroutine.
const defaultPubTimeout = 2 * time.Second

// Topic builders — the canonical channel names. The client mirrors these
// (client/web/src/lib/realtime.ts).
const (
	TopicNotifPrefix   = "notif:"
	TopicChatPrefix    = "chat:"
	TopicChatsStudent  = "chats:student:"
	TopicChatsCollege  = "chats:college:"
	TopicGuideRequests = "guide:requests:"
	TopicGuideCRM      = "guide:crm:"
)

// NotifTopic returns the per-user notification channel.
func NotifTopic(email string) string { return TopicNotifPrefix + email }

// ChatTopic returns the per-chat message channel.
func ChatTopic(chatID string) string { return TopicChatPrefix + chatID }

// ChatsStudentTopic returns the chat-list hint channel for a student.
func ChatsStudentTopic(email string) string { return TopicChatsStudent + email }

// ChatsCollegeTopic returns the chat-list hint channel for a college.
func ChatsCollegeTopic(collegeID string) string { return TopicChatsCollege + collegeID }
func GuideRequestsTopic(guideID string) string  { return TopicGuideRequests + guideID }
func GuideCRMTopic(guideID string) string       { return TopicGuideCRM + guideID }

// Publisher is the fan-out abstraction domains depend on. All methods are
// fire-and-forget: a failed publish is logged, never propagated to the caller.
type Publisher interface {
	// PublishAfterCommit registers payload to be published on topic after the
	// current request's RLS transaction commits (immediately when there is no
	// transaction). This ordering guarantees subscribers never refetch before
	// the row is visible.
	PublishAfterCommit(ctx context.Context, topic, payload string)
	// PublishNow publishes payload on topic immediately (used for topics that
	// need no DB commit ordering, or on non-transactional paths).
	PublishNow(ctx context.Context, topic, payload string)
}

// ValkeyPublisher fans out messages via Valkey pub/sub (B().Publish()). It is a
// thin, dependency-free implementer of Publisher so domains stay decoupled.
type ValkeyPublisher struct {
	client valkey.Client
}

// NewValkeyPublisher builds a Publisher backed by the shared Valkey client.
func NewValkeyPublisher(client valkey.Client) *ValkeyPublisher {
	return &ValkeyPublisher{client: client}
}

// PublishAfterCommit registers the publish to run after the RLS commit (see
// middleware.AfterCommit). When no transaction is active the middleware runs it
// immediately.
func (p *ValkeyPublisher) PublishAfterCommit(ctx context.Context, topic, payload string) {
	middleware.AfterCommit(ctx, func() { p.publish(topic, payload) })
}

// PublishNow publishes immediately on the current goroutine.
func (p *ValkeyPublisher) PublishNow(ctx context.Context, topic, payload string) {
	p.publish(topic, payload)
}

func (p *ValkeyPublisher) publish(topic, payload string) {
	if p == nil || p.client == nil || topic == "" {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), defaultPubTimeout)
	defer cancel()
	if err := p.client.Do(ctx, p.client.B().Publish().Channel(topic).Message(payload).Build()).Error(); err != nil {
		slog.Warn("realtime: publish failed", "topic", topic, "error", err.Error())
	}
}
