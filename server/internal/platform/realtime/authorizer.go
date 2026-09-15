package realtime

import "context"

// Authorizer validates a client-requested chat subscription against the user's
// RLS-enforced membership. Only chat:<id> topics are client-chosen; implicit
// topics (notif:, chats:student:, chats:college:) are derived from identity and
// never pass through this interface.
//
// The implementation lives in the composition root (router) so this package
// stays decoupled from any domain. It must run a short RLS-scoped transaction
// (server-architecture §4.2) before returning true.
type Authorizer interface {
	// CanSubscribeChat reports whether the identity may subscribe to the chat
	// with the given id. Implementations must be safe to call concurrently.
	CanSubscribeChat(ctx context.Context, id Identity, chatID string) bool
}
