 // Package engagement implements the engagement domain (6 tables: chats,
 // chat_messages, notifications, support_tickets, questions, question_responses).
 // server-architecture.md §5.6.
 package engagement
 
 // Chat mirrors engagement.chats. One thread per (college_id, student_email),
 // created on demand (reference sendChat L880–890).
 type Chat struct {
 	ID           string `json:"id"`
 	CollegeID    string `json:"college_id"`
 	StudentEmail string `json:"student_email"`
 	CollegeName  string `json:"college_name,omitempty"`
 	StudentName  string `json:"student_name,omitempty"`
 	CreatedAt    string `json:"created_at"`
 	UpdatedAt    string `json:"updated_at"`
 }
 
 // Message mirrors engagement.chat_messages.
 type Message struct {
 	ID        string `json:"id"`
 	ChatID    string `json:"chat_id"`
 	Sender    string `json:"sender"` // student | college
 	Text      string `json:"text"`
 	CreatedAt string `json:"created_at"`
 }
 
 // Notification mirrors engagement.notifications (reference record shape:
 // {userEmail, text, read:false, date}, L1142).
 type Notification struct {
 	ID        string `json:"id"`
 	UserEmail string `json:"user_email"`
 	Text      string `json:"text"`
 	Read      bool   `json:"read"`
 	CreatedAt string `json:"created_at"`
 	EventCode string `json:"event_code,omitempty"`
 }
 
 // ChatThread is a chat plus its messages (for both student and college views).
 type ChatThread struct {
 	Chat     Chat      `json:"chat"`
 	Messages []Message `json:"messages"`
 }
