 // Package engagement — repository layer.
 // SQL for engagement.chats, chat_messages, notifications.
 // Uses the pgx.Tx from the RLS middleware context.
 package engagement
 
 import (
 	"context"
 	"errors"
 
 	"github.com/jackc/pgx/v5"
 )
 
 var ErrNotFound = errors.New("engagement: not found")
 
 // Repository handles all SQL for the engagement domain.
 type Repository struct{}
 
 func NewRepository() *Repository { return &Repository{} }
 
 // ListNotifications returns a user's notifications, newest first, optionally
 // after a given ID (for long-polling delta).
 func (r *Repository) ListNotifications(ctx context.Context, tx pgx.Tx, userEmail, afterID string, limit int) ([]Notification, error) {
 	query := `
 		SELECT id::text, user_email, text, read, created_at::text, COALESCE(event_code, '')
 		FROM engagement.notifications
 		WHERE user_email = $1`
 	args := []interface{}{userEmail}
 	if afterID != "" {
 		query += ` AND created_at > (SELECT created_at FROM engagement.notifications WHERE id = $2::uuid)`
 		args = append(args, afterID)
 	}
 	query += ` ORDER BY created_at DESC`
 	if limit > 0 {
 		query += ` LIMIT $` + itoa(len(args)+1)
 		args = append(args, limit)
 	}
 	rows, err := tx.Query(ctx, query, args...)
 	if err != nil {
 		return nil, err
 	}
 	defer rows.Close()
 	out := []Notification{}
 	for rows.Next() {
 		var n Notification
 		if err := rows.Scan(&n.ID, &n.UserEmail, &n.Text, &n.Read, &n.CreatedAt, &n.EventCode); err != nil {
 			return nil, err
 		}
 		out = append(out, n)
 	}
 	return out, rows.Err()
 }
 
 // UnreadCount returns the user's unread notification count (badge).
 func (r *Repository) UnreadCount(ctx context.Context, tx pgx.Tx, userEmail string) (int, error) {
 	var n int
 	err := tx.QueryRow(ctx, `
 		SELECT count(*) FROM engagement.notifications
 		WHERE user_email = $1 AND read = false`, userEmail).Scan(&n)
 	return n, err
 }
 
 // MarkAllRead marks all of the user's notifications read (reference markRead
 // L679–680 — opening the panel marks ALL read).
 func (r *Repository) MarkAllRead(ctx context.Context, tx pgx.Tx, userEmail string) error {
 	_, err := tx.Exec(ctx, `
 		UPDATE engagement.notifications SET read = true
 		WHERE user_email = $1 AND read = false`, userEmail)
 	return err
 }
 
// GetOrCreateChat returns the thread for (college, student), creating it if
// absent (reference sendChat L880–885). Returns the chat id.
func (r *Repository) GetOrCreateChat(ctx context.Context, tx pgx.Tx, collegeID, studentEmail string) (*Chat, error) {
	var c Chat
	err := tx.QueryRow(ctx, `
		SELECT id::text, college_id::text, student_email, created_at::text, updated_at::text
		FROM engagement.chats
		WHERE college_id = $1::uuid AND student_email = $2`,
		collegeID, studentEmail).Scan(&c.ID, &c.CollegeID, &c.StudentEmail, &c.CreatedAt, &c.UpdatedAt)
	if err == nil {
		return &c, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	err = tx.QueryRow(ctx, `
		INSERT INTO engagement.chats (college_id, student_email)
		VALUES ($1::uuid, $2)
		ON CONFLICT (college_id, student_email) DO UPDATE SET updated_at = now()
		RETURNING id::text, college_id::text, student_email, created_at::text, updated_at::text`,
		collegeID, studentEmail).Scan(&c.ID, &c.CollegeID, &c.StudentEmail, &c.CreatedAt, &c.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// GetChat returns a chat by id (used to resolve the recipient for realtime
// chat-list hints after a message send). RLS scopes the read to the caller.
func (r *Repository) GetChat(ctx context.Context, tx pgx.Tx, chatID string) (*Chat, error) {
	var c Chat
	err := tx.QueryRow(ctx, `
		SELECT id::text, college_id::text, student_email, created_at::text, updated_at::text
		FROM engagement.chats
		WHERE id = $1::uuid`, chatID).Scan(&c.ID, &c.CollegeID, &c.StudentEmail, &c.CreatedAt, &c.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// InsertMessage appends a message to a chat (reference pushes {from, text,
// date}). RLS enforces the sender may only write to chats they belong to.
func (r *Repository) InsertMessage(ctx context.Context, tx pgx.Tx, chatID, sender, text string) (*Message, error) {
 	var m Message
 	err := tx.QueryRow(ctx, `
 		INSERT INTO engagement.chat_messages (chat_id, sender, text)
 		VALUES ($1::uuid, $2::chat_sender, $3)
 		RETURNING id::text, chat_id::text, sender::text, text, created_at::text`,
 		chatID, sender, text).Scan(&m.ID, &m.ChatID, &m.Sender, &m.Text, &m.CreatedAt)
 	if err != nil {
 		return nil, err
 	}
 	// Bump chat updated_at so both sides can order by recency.
 	_, _ = tx.Exec(ctx, `UPDATE engagement.chats SET updated_at = now() WHERE id = $1::uuid`, chatID)
 	return &m, nil
 }
 
 // ListChatMessages returns a chat's messages (RLS-scoped visibility).
 func (r *Repository) ListChatMessages(ctx context.Context, tx pgx.Tx, chatID string) ([]Message, error) {
 	rows, err := tx.Query(ctx, `
 		SELECT id::text, chat_id::text, sender::text, text, created_at::text
 		FROM engagement.chat_messages
 		WHERE chat_id = $1::uuid ORDER BY created_at`, chatID)
 	if err != nil {
 		return nil, err
 	}
 	defer rows.Close()
 	var out []Message
 	for rows.Next() {
 		var m Message
 		if err := rows.Scan(&m.ID, &m.ChatID, &m.Sender, &m.Text, &m.CreatedAt); err != nil {
 			return nil, err
 		}
 		out = append(out, m)
 	}
 	return out, rows.Err()
 }
 
 // ListChatsForStudent returns the student's chats with college display info.
 func (r *Repository) ListChatsForStudent(ctx context.Context, tx pgx.Tx, studentEmail string) ([]Chat, error) {
 	rows, err := tx.Query(ctx, `
 		SELECT ch.id::text, ch.college_id::text, ch.student_email,
 		       COALESCE(c.name,''), '', ch.created_at::text, ch.updated_at::text
 		FROM engagement.chats ch
 		JOIN catalog.colleges c ON c.id = ch.college_id
 		WHERE ch.student_email = $1
 		ORDER BY ch.updated_at DESC`, studentEmail)
 	if err != nil {
 		return nil, err
 	}
 	defer rows.Close()
 	var out []Chat
 	for rows.Next() {
 		var c Chat
 		if err := rows.Scan(&c.ID, &c.CollegeID, &c.StudentEmail, &c.CollegeName, &c.StudentName, &c.CreatedAt, &c.UpdatedAt); err != nil {
 			return nil, err
 		}
 		out = append(out, c)
 	}
 	return out, rows.Err()
 }
 
 // ListChatsForCollege returns the college's chats with student display info
 // (portal "questions" tab — reference L1262–1264).
 func (r *Repository) ListChatsForCollege(ctx context.Context, tx pgx.Tx, collegeID string) ([]Chat, error) {
 	rows, err := tx.Query(ctx, `
 		SELECT ch.id::text, ch.college_id::text, ch.student_email,
 		       '', COALESCE(u.name,''), ch.created_at::text, ch.updated_at::text
 		FROM engagement.chats ch
 		LEFT JOIN platform.users u ON u.email = ch.student_email
 		WHERE ch.college_id = $1::uuid
 		ORDER BY ch.updated_at DESC`, collegeID)
 	if err != nil {
 		return nil, err
 	}
 	defer rows.Close()
 	var out []Chat
 	for rows.Next() {
 		var c Chat
 		if err := rows.Scan(&c.ID, &c.CollegeID, &c.StudentEmail, &c.CollegeName, &c.StudentName, &c.CreatedAt, &c.UpdatedAt); err != nil {
 			return nil, err
 		}
 		out = append(out, c)
 	}
 	return out, rows.Err()
 }
 
 func itoa(i int) string {
 	if i == 0 {
 		return "0"
 	}
 	neg := i < 0
 	if neg {
 		i = -i
 	}
 	var b [20]byte
 	pos := len(b)
 	for i > 0 {
 		pos--
 		b[pos] = byte('0' + i%10)
 		i /= 10
 	}
 	if neg {
 		pos--
 		b[pos] = '-'
 	}
 	return string(b[pos:])
 }
