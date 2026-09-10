 -- 008_engagement.sql
 -- db-schema.md §8: chats, chat_messages, notifications, support_tickets,
 --   questions, question_responses
 
 -- ═══ engagement.chats ═══
 CREATE TABLE engagement.chats (
     id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     college_id      UUID            NOT NULL REFERENCES catalog.colleges(id),
     student_email   CITEXT          NOT NULL,
     created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     CONSTRAINT uk_chats_pair UNIQUE (college_id, student_email)
 );
 CREATE INDEX idx_chats_college ON engagement.chats(college_id);
 CREATE INDEX idx_chats_student ON engagement.chats(student_email);
 
 -- ═══ engagement.chat_messages ═══
 CREATE TABLE engagement.chat_messages (
     id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     chat_id     UUID            NOT NULL REFERENCES engagement.chats(id) ON DELETE CASCADE,
     sender      chat_sender     NOT NULL,
     text        TEXT            NOT NULL,
     created_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_chat_messages_chat ON engagement.chat_messages(chat_id);
 CREATE INDEX idx_chat_messages_chat_created ON engagement.chat_messages(chat_id, created_at);
 
 -- ═══ engagement.notifications ═══
 CREATE TABLE engagement.notifications (
     id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     user_email  CITEXT          NOT NULL,
     text        TEXT            NOT NULL,
     read        BOOLEAN         NOT NULL DEFAULT false,
     created_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_notif_user ON engagement.notifications(user_email);
 CREATE INDEX idx_notif_user_unread ON engagement.notifications(user_email) WHERE read = false;
 
 -- ═══ engagement.support_tickets ═══
 CREATE TABLE engagement.support_tickets (
     id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     user_email  CITEXT          NOT NULL,
     subject     TEXT            NOT NULL,
     category    TEXT            NOT NULL,
     message     TEXT,
     status      ticket_status   NOT NULL DEFAULT 'open',
     created_at  TIMESTAMPTZ     NOT NULL DEFAULT now(),
     updated_at  TIMESTAMPTZ     NOT NULL DEFAULT now(),
     closed_at   TIMESTAMPTZ
 );
 CREATE INDEX idx_tickets_user ON engagement.support_tickets(user_email);
 
 -- ═══ engagement.questions ═══
 CREATE TABLE engagement.questions (
     id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     from_email      CITEXT          NOT NULL,
     to_user_email   CITEXT,
     to_college_id   UUID            REFERENCES catalog.colleges(id),
     subject         TEXT            NOT NULL,
     message         TEXT            NOT NULL,
     status          question_status NOT NULL DEFAULT 'open',
     created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
     CONSTRAINT ck_questions_target CHECK (to_user_email IS NOT NULL OR to_college_id IS NOT NULL)
 );
 
 -- ═══ engagement.question_responses ═══
 CREATE TABLE engagement.question_responses (
     id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
     question_id UUID            NOT NULL REFERENCES engagement.questions(id) ON DELETE CASCADE,
     from_email  CITEXT          NOT NULL,
     text        TEXT            NOT NULL,
     created_at  TIMESTAMPTZ     NOT NULL DEFAULT now()
 );
 CREATE INDEX idx_qresponses_question ON engagement.question_responses(question_id);

(End of file - total 74 lines)