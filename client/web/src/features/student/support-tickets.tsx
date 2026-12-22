'use client';
// features/student/support-tickets.tsx — AARVETHU Support (student tickets).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Btn, TInput } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useRoleGate } from '@/components/need-login';
import { C, T } from '@/lib/tokens';
import { api } from '@/lib/api-client';

type TicketRow = {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  created_at: string;
};

const CATEGORIES = ['General', 'Admissions', 'Payments', 'Colleges', 'Guides', 'Technical'];

export function SupportTickets() {
  const gate = useRoleGate('student');
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('General');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const list = useQuery({
    queryKey: ['student-support-tickets'],
    queryFn: () => api<{ tickets: TicketRow[] }>('/student/support/tickets'),
    enabled: gate.ready,
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ ticket: TicketRow }>('/student/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), category, message: message.trim() }),
      }),
    onSuccess: () => {
      setSubject('');
      setMessage('');
      setError('');
      void qc.invalidateQueries({ queryKey: ['student-support-tickets'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not create the support ticket.'),
  });

  if (!gate.ready) return gate.gateNode;
  const rows = list.data?.tickets ?? [];

  return (
    <StudentPageShell>
      <div className="mb-4 flex items-center gap-2">
        <span className="rounded-xl bg-lumina-muted p-2" style={{ color: T.trust }}>
          <span className="text-lg font-bold">?</span>
        </span>
        <div>
          <h1 className="type-h1" style={{ color: T.trust }}>AARVETHU Support</h1>
          <p className="text-sm" style={{ color: C.body }}>
            Raise a support ticket and track AARVETHU&apos;s replies here.
          </p>
        </div>
      </div>

      <StudentCard className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>New support ticket</h2>
        <TInput
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (1–200 characters)"
          maxLength={200}
          aria-label="Ticket subject"
        />
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ background: category === c ? T.action : 'var(--lumina-muted)', color: category === c ? '#fff' : T.trust }}
            >
              {c}
            </button>
          ))}
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe the issue (up to 4000 characters)"
          maxLength={4000}
          rows={4}
          aria-label="Ticket message"
          className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
          style={{ borderColor: C.border, color: T.trust }}
        />
        {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Btn disabled={create.isPending || subject.trim().length < 1} onClick={() => create.mutate()}>
          {create.isPending ? 'Submitting…' : 'Submit ticket'}
        </Btn>
      </StudentCard>

      <div className="mt-4 space-y-3">
        {list.isLoading ? (
          <StudentSkeleton className="h-28 rounded-[32px]" />
        ) : rows.length === 0 ? (
          <StudentCard>
            <p className="text-sm" style={{ color: C.body }}>You have no support tickets yet.</p>
          </StudentCard>
        ) : (
          rows.map((t) => (
            <StudentCard key={t.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{t.subject}</p>
                <StudentBadge variant={t.status === 'closed' ? 'success' : 'info'}>{t.status}</StudentBadge>
              </div>
              <p className="text-[11px]" style={{ color: C.faint }}>{t.category} · {t.created_at}</p>
              {t.message && <p className="whitespace-pre-line text-sm" style={{ color: C.body }}>{t.message}</p>}
            </StudentCard>
          ))
        )}
      </div>
    </StudentPageShell>
  );
}
