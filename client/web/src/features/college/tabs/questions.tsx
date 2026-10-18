// features/college/tabs/questions.tsx — the college portal Questions tab
// (student chats).
'use client';
import { useState } from 'react';
import { Card, Btn, ChatInput } from '@/components/ui';
import { useChats, useChatMessages, useSendChat } from '@/features/engagement/hooks';
import { T } from '@/lib/tokens';

export function QuestionsTab() {
  const { data: chatsData } = useChats();
  const chats = chatsData?.chats || [];
  const send = useSendChat();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: msgsData } = useChatMessages(openId || undefined);
  const messages = msgsData?.messages || [];

  if (chats.length === 0) return <p className="text-sm" style={{ color: '#94A3B8' }}>No student questions yet.</p>;

  return (
    <div className="space-y-3">
      {chats.map((ch) => (
        <Card key={ch.id} className="p-4">
          <p className="font-semibold text-sm mb-2">{ch.student_name}</p>
          {openId === ch.id ? (
            <>
              <div className="space-y-1 mb-2">
                {messages.map((m, i) => (
                  <p key={i} className="text-xs" style={{ color: m.sender === 'college' ? T.growth : T.ink }}>
                    <b>{m.sender === 'college' ? 'You: ' : `${ch.student_name}: `}</b>{m.text}
                  </p>
                ))}
              </div>
              <ChatInput disabled={send.isPending} onSend={(text) => send.mutate({ chatId: ch.id, text })} />
            </>
          ) : (
            <Btn variant="outline" tone="trust" size="sm" className="w-full sm:w-auto" onClick={() => setOpenId(ch.id)}>Open conversation</Btn>
          )}
        </Card>
      ))}
    </div>
  );
}
