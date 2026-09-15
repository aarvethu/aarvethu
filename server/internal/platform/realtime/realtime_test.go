package realtime

import (
	"context"
	"testing"
	"time"

	"github.com/aarvethu/server/internal/platform/config"
)

func testConfig() config.WSConfig {
	return config.WSConfig{
		MaxConnsPerUser: 5,
		MaxLifetime:     time.Minute,
		PingInterval:    time.Second,
		MaxMessageRate:  10,
		TicketTTL:       30 * time.Second,
	}
}

func identity(email, role, collegeID string) Identity {
	return Identity{UserID: "u-" + email, Email: email, Role: role, CollegeID: collegeID}
}

// fakeAuthorizer authorizes a fixed set of chat ids.
type fakeAuthorizer struct{ allowed map[string]bool }

func (f *fakeAuthorizer) CanSubscribeChat(_ context.Context, _ Identity, chatID string) bool {
	return f.allowed[chatID]
}

func newTestHub(cfg config.WSConfig, auth Authorizer) *Hub {
	return NewHub(cfg, auth, nil)
}

func TestTopicBuilders(t *testing.T) {
	if got := NotifTopic("a@b.c"); got != "notif:a@b.c" {
		t.Fatalf("NotifTopic = %q", got)
	}
	if got := ChatTopic("abc"); got != "chat:abc" {
		t.Fatalf("ChatTopic = %q", got)
	}
	if got := ChatsStudentTopic("a@b.c"); got != "chats:student:a@b.c" {
		t.Fatalf("ChatsStudentTopic = %q", got)
	}
	if got := ChatsCollegeTopic("col1"); got != "chats:college:col1" {
		t.Fatalf("ChatsCollegeTopic = %q", got)
	}
}

// makeConn builds a conn wired to the hub with a large out buffer.
func makeConn(h *Hub, id Identity) *conn {
	return &conn{id: "c", identity: id, hub: h, out: make(chan []byte, 64), done: make(chan struct{})}
}

func TestHubPerUserCap(t *testing.T) {
	h := newTestHub(testConfig(), nil)
	id := identity("s@x.com", "student", "")
	for i := 0; i < testConfig().MaxConnsPerUser; i++ {
		if !h.register(makeConn(h, id)) {
			t.Fatalf("register %d should succeed", i)
		}
	}
	if h.register(makeConn(h, id)) {
		t.Fatal("register beyond cap should fail")
	}
	if h.Count() != testConfig().MaxConnsPerUser {
		t.Fatalf("Count = %d", h.Count())
	}
}

func TestHubRegisterImplicitTopics(t *testing.T) {
	h := newTestHub(testConfig(), nil)
	// College user gets notif: + chats:college:<id>.
	col := makeConn(h, identity("col@x.com", "college", "c1"))
	if !h.register(col) {
		t.Fatal("college register failed")
	}
	for _, topic := range []string{"notif:col@x.com", "chats:college:c1"} {
		if _, ok := col.topics[topic]; !ok {
			t.Fatalf("missing implicit topic %q", topic)
		}
	}

	// Student user gets notif: + chats:student:<email>.
	st := makeConn(h, identity("stu@x.com", "student", ""))
	if !h.register(st) {
		t.Fatal("student register failed")
	}
	for _, topic := range []string{"notif:stu@x.com", "chats:student:stu@x.com"} {
		if _, ok := st.topics[topic]; !ok {
			t.Fatalf("missing implicit topic %q", topic)
		}
	}
}

func TestHubFanOut(t *testing.T) {
	h := newTestHub(testConfig(), nil)
	st := makeConn(h, identity("stu@x.com", "student", ""))
	h.register(st)

	// A college also subscribes to the chat (authorized).
	auth := &fakeAuthorizer{allowed: map[string]bool{"c1": true}}
	h.authorizer = auth
	col := makeConn(h, identity("col@x.com", "college", "c1"))
	h.register(col)
	if !h.SubscribeChat(context.Background(), col, "c1") {
		t.Fatal("authorized subscribe failed")
	}

	// Publish to the chat topic — both the college (explicit) and any student
	// subscribed to the chat should receive it. The student is not subscribed
	// to chat:c1 yet.
	h.fanOut(ChatTopic("c1"), []byte(`{"msg":1}`))
	select {
	case <-col.out:
	default:
		t.Fatal("college conn should receive fan-out")
	}

	// Now subscribe the student to chat:c1 and confirm delivery.
	if !h.SubscribeChat(context.Background(), st, "c1") {
		t.Fatal("student subscribe chat failed")
	}
	h.fanOut(ChatTopic("c1"), []byte(`{"msg":2}`))
	if got := <-st.out; string(got) != `{"msg":2}` {
		t.Fatalf("student got %q", got)
	}
}

func TestHubSubscribeChatAuthzDenied(t *testing.T) {
	h := newTestHub(testConfig(), &fakeAuthorizer{allowed: map[string]bool{"ok": true}})
	st := makeConn(h, identity("stu@x.com", "student", ""))
	h.register(st)

	if h.SubscribeChat(context.Background(), st, "nope") {
		t.Fatal("unauthorized chat subscribe should be denied")
	}
	if _, ok := st.topics[ChatTopic("nope")]; ok {
		t.Fatal("denied topic must not be subscribed")
	}
}

func TestHubUnsubscribeTeardown(t *testing.T) {
	h := newTestHub(testConfig(), &fakeAuthorizer{allowed: map[string]bool{"c1": true}})
	st := makeConn(h, identity("stu@x.com", "student", ""))
	h.register(st)
	h.SubscribeChat(context.Background(), st, "c1")

	h.Unsubscribe(st, ChatTopic("c1"))
	if _, ok := st.topics[ChatTopic("c1")]; ok {
		t.Fatal("topic should be removed after unsubscribe")
	}
	if _, ok := h.local[ChatTopic("c1")]; ok {
		t.Fatal("local map should be torn down after last subscriber leaves")
	}
	if h.psSubs[ChatTopic("c1")] != 0 {
		t.Fatal("valkey subscription count should be zero")
	}
}

func TestHubBackpressureDropsConn(t *testing.T) {
	h := newTestHub(testConfig(), nil)
	st := makeConn(h, identity("stu@x.com", "student", ""))
	st.out = make(chan []byte, 1) // tiny buffer
	h.register(st)

	h.fanOut(NotifTopic("stu@x.com"), []byte("1"))
	h.fanOut(NotifTopic("stu@x.com"), []byte("2"))
	h.fanOut(NotifTopic("stu@x.com"), []byte("3")) // buffer full → drop

	select {
	case <-st.done:
		// dropped — good
	case <-time.After(100 * time.Millisecond):
		t.Fatal("conn should be dropped on backpressure")
	}
}
