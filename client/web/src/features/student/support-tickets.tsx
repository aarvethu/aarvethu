'use client';
// features/student/support-tickets.tsx — AARVETHU Support (student tickets).
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Btn, TInput } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StatusBadge } from '@/components/ui/status-badge';
import { StudentSkeleton } from '@/components/ui/student-feedback';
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
  const [openTicket, setOpenTicket] = useState<TicketRow | null>(null);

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

      <div className="grid gap-4 lg:grid-cols-12">
        <StudentCard className="space-y-3 p-5 lg:col-span-5">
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
                aria-pressed={category === c}
                className="min-h-[40px] rounded-full px-3 text-xs font-semibold sm:min-h-[32px]"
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
          <Btn
            className="min-h-[40px] sm:min-h-0"
            disabled={create.isPending || subject.trim().length < 1}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Submitting…' : 'Submit ticket'}
          </Btn>
        </StudentCard>

        <StudentCard className="p-5 lg:col-span-7">
          <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
            Ticket history ({rows.length})
          </h2>
          <div className="mt-3 space-y-2">
            {list.isLoading ? (
              <StudentSkeleton className="h-28 rounded-2xl" />
            ) : rows.length === 0 ? (
              <p className="rounded-2xl bg-lumina-muted/60 p-4 text-sm" style={{ color: C.body }}>
                You have no support tickets yet.
              </p>
            ) : (
              rows.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOpenTicket(t)}
                  className="flex min-h-[48px] w-full flex-wrap items-center justify-between gap-2 rounded-2xl bg-lumina-muted/40 p-3 text-left hover:bg-lumina-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold" style={{ color: T.trust }}>{t.subject}</span>
                    <span className="block text-[11px]" style={{ color: C.faint }}>
                      {t.category} · {t.created_at.slice(0, 10)}
                    </span>
                  </span>
                  <StatusBadge status={t.status} />
                </button>
              ))
            )}
          </div>
        </StudentCard>
      </div>

      {openTicket && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Support ticket details"
        >
          <button
            type="button"
            aria-label="Close ticket drawer"
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpenTicket(null)}
          />
          <aside className="relative flex h-full w-full max-w-lg flex-col gap-3 overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold" style={{ color: T.trust }}>{openTicket.subject}</h2>
                <p className="text-[11px]" style={{ color: C.faint }}>
                  {openTicket.category} · {openTicket.created_at.slice(0, 10)}
                </p>
              </div>
              <Btn
                variant="ghost"
                size="sm"
                className="min-h-[40px] sm:min-h-0"
                onClick={() => setOpenTicket(null)}
              >
                Close
              </Btn>
            </div>
            <div>
              <StatusBadge status={openTicket.status} />
            </div>
            <p className="whitespace-pre-line text-sm" style={{ color: C.body }}>
              {openTicket.message || 'No message was attached to this ticket.'}
            </p>
          </aside>
        </div>
      )}
    </StudentPageShell>
  );
}
