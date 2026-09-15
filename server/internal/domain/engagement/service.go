 // Package engagement — service layer.
 // Business logic for notifications and chats.
 // server-architecture.md §5.6.
 package engagement
 
import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"

	"github.com/aarvethu/server/internal/platform/realtime"
	phttp "github.com/aarvethu/server/internal/platform/http"
)

// Service holds the engagement business logic.
type Service struct {
	repo *Repository
	pub  realtime.Publisher
}

// NewService creates the engagement service. pub may be nil to disable
// realtime push (tests, degraded mode).
func NewService(repo *Repository, pub realtime.Publisher) *Service {
	return &Service{repo: repo, pub: pub}
}

// publishMessage fans out a chat message to the chat topic (both participants
// subscribed) plus chat-list hints to each side's implicit topic.
func (s *Service) publishMessage(ctx context.Context, chatID, studentEmail, collegeID string, m *Message) {
	if s.pub == nil {
		return
	}
	payload, err := json.Marshal(m)
	if err != nil {
		return
	}
	body := string(payload)
	s.pub.PublishAfterCommit(ctx, realtime.ChatTopic(chatID), body)
	if studentEmail != "" {
		s.pub.PublishAfterCommit(ctx, realtime.ChatsStudentTopic(studentEmail), body)
	}
	if collegeID != "" {
		s.pub.PublishAfterCommit(ctx, realtime.ChatsCollegeTopic(collegeID), body)
	}
}

// notifyHint fans out a dirty hint to a user's notification topic so the client
// refetches its badge/list over RLS (keeps notification text out of pub/sub).
func (s *Service) notifyHint(ctx context.Context, email string) {
	if s.pub == nil || email == "" {
		return
	}
	s.pub.PublishAfterCommit(ctx, realtime.NotifTopic(email), `{"reason":"changed"}`)
}
 
 // NotificationsList returns the user's notifications.
 func (s *Service) NotificationsList(ctx context.Context, tx pgx.Tx, userEmail string) ([]Notification, error) {
 	return s.repo.ListNotifications(ctx, tx, userEmail, "", 100)
 }
 
 // UnreadCount returns the unread badge count (reference: filter !n.read).
 func (s *Service) UnreadCount(ctx context.Context, tx pgx.Tx, userEmail string) (int, error) {
 	return s.repo.UnreadCount(ctx, tx, userEmail)
 }
 
// MarkAllRead marks all notifications read (reference markRead L679–680).
func (s *Service) MarkAllRead(ctx context.Context, tx pgx.Tx, userEmail string) error {
	if err := s.repo.MarkAllRead(ctx, tx, userEmail); err != nil {
		return err
	}
	// Other tabs of the same user should refresh their badge immediately.
	s.notifyHint(ctx, userEmail)
	return nil
}

// SendStudentMessage opens (if needed) the student's chat with a college and
// appends a student message (reference sendChat L880–890).
func (s *Service) SendStudentMessage(ctx context.Context, tx pgx.Tx, studentEmail, collegeID, text string) (*Message, error) {
	if collegeID == "" {
		return nil, phttp.NewBadRequest("college_id is required")
	}
	if trim(text) == "" {
		return nil, phttp.NewBadRequest("message cannot be empty")
	}
	chat, err := s.repo.GetOrCreateChat(ctx, tx, collegeID, studentEmail)
	if err != nil {
		return nil, err
	}
	m, err := s.repo.InsertMessage(ctx, tx, chat.ID, "student", text)
	if err != nil {
		return nil, err
	}
	s.publishMessage(ctx, chat.ID, studentEmail, collegeID, m)
	return m, nil
}

// SendCollegeMessage appends a college reply to a chat (reference L1263:
// pushes {from: "college", text, date}).
func (s *Service) SendCollegeMessage(ctx context.Context, tx pgx.Tx, collegeID, chatID, text string) (*Message, error) {
	if trim(text) == "" {
		return nil, phttp.NewBadRequest("message cannot be empty")
	}
	m, err := s.repo.InsertMessage(ctx, tx, chatID, "college", text)
	if err != nil {
		return nil, err
	}
	// Resolve the recipient so the student's chat list refreshes even when they
	// are not currently subscribed to the chat topic.
	chat, cerr := s.repo.GetChat(ctx, tx, chatID)
	if cerr == nil {
		s.publishMessage(ctx, chatID, chat.StudentEmail, collegeID, m)
	} else {
		s.publishMessage(ctx, chatID, "", collegeID, m)
	}
	return m, nil
}

// SendStudentMessageToChat appends a student message to an existing chat
// (RLS chat_messages_student_insert enforces the student owns the thread).
func (s *Service) SendStudentMessageToChat(ctx context.Context, tx pgx.Tx, chatID, text string) (*Message, error) {
	if trim(text) == "" {
		return nil, phttp.NewBadRequest("message cannot be empty")
	}
	m, err := s.repo.InsertMessage(ctx, tx, chatID, "student", text)
	if err != nil {
		return nil, err
	}
	chat, cerr := s.repo.GetChat(ctx, tx, chatID)
	if cerr == nil {
		s.publishMessage(ctx, chatID, chat.StudentEmail, chat.CollegeID, m)
	} else {
		s.publishMessage(ctx, chatID, "", "", m)
	}
	return m, nil
}
 
 // StudentChats returns the student's chats (with college names).
 func (s *Service) StudentChats(ctx context.Context, tx pgx.Tx, studentEmail string) ([]Chat, error) {
 	return s.repo.ListChatsForStudent(ctx, tx, studentEmail)
 }
 
 // CollegeChats returns the college's chats (with student names) — portal
 // "questions" tab.
 func (s *Service) CollegeChats(ctx context.Context, tx pgx.Tx, collegeID string) ([]Chat, error) {
 	return s.repo.ListChatsForCollege(ctx, tx, collegeID)
 }
 
 // ChatMessages returns a chat's messages (RLS-scoped).
 func (s *Service) ChatMessages(ctx context.Context, tx pgx.Tx, chatID string) ([]Message, error) {
 	return s.repo.ListChatMessages(ctx, tx, chatID)
 }
 
 func trim(s string) string {
 	for len(s) > 0 && (s[0] == ' ' || s[0] == '\t' || s[0] == '\n' || s[0] == '\r') {
 		s = s[1:]
 	}
 	for len(s) > 0 && (s[len(s)-1] == ' ' || s[len(s)-1] == '\t' || s[len(s)-1] == '\n' || s[len(s)-1] == '\r') {
 		s = s[:len(s)-1]
 	}
 	return s
 }
