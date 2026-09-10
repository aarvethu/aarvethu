 // Package engagement — service layer.
 // Business logic for notifications and chats.
 // server-architecture.md §5.6.
 package engagement
 
 import (
 	"context"
 
 	"github.com/jackc/pgx/v5"
 
 	phttp "github.com/aarvethu/server/internal/platform/http"
 )
 
 // Service holds the engagement business logic.
 type Service struct {
 	repo *Repository
 }
 
 func NewService(repo *Repository) *Service {
 	return &Service{repo: repo}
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
 	return s.repo.MarkAllRead(ctx, tx, userEmail)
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
 	return s.repo.InsertMessage(ctx, tx, chat.ID, "student", text)
 }
 
 // SendCollegeMessage appends a college reply to a chat (reference L1263:
 // pushes {from: "college", text, date}).
 func (s *Service) SendCollegeMessage(ctx context.Context, tx pgx.Tx, collegeID, chatID, text string) (*Message, error) {
 	if trim(text) == "" {
 		return nil, phttp.NewBadRequest("message cannot be empty")
 	}
 	_ = collegeID // RLS (chat_messages_college_insert) enforces ownership
 	return s.repo.InsertMessage(ctx, tx, chatID, "college", text)
 }
 
 // SendStudentMessageToChat appends a student message to an existing chat
 // (RLS chat_messages_student_insert enforces the student owns the thread).
 func (s *Service) SendStudentMessageToChat(ctx context.Context, tx pgx.Tx, chatID, text string) (*Message, error) {
 	if trim(text) == "" {
 		return nil, phttp.NewBadRequest("message cannot be empty")
 	}
 	return s.repo.InsertMessage(ctx, tx, chatID, "student", text)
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

(End of file - total 97 lines)