// features/support/seconddash-queues.tsx — Dec 31 Second Dashboard support
// queues: Academic Grievance review and NILA unanswered-question moderation
// with knowledge-base authoring.
'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { C, T } from '@/lib/tokens';
import { api } from '@/lib/api-client';

type GrievanceRow = {
  id: string;
  student_email?: string;
  subject: string;
  body: string;
  status: string;
  has_attachment: boolean;
  resolution_note: string;
  created_at: string;
};

const NEXT_STATUS: Record<string, string[]> = {
  open: ['under_review', 'resolved', 'closed'],
  under_review: ['escalated', 'resolved', 'closed'],
  escalated: ['under_review', 'resolved', 'closed'],
  resolved: ['closed'],
  closed: [],
};

export function GrievanceQueuePanel() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['support-grievances', statusFilter],
    queryFn: () =>
      api<{ items: GrievanceRow[] }>(
        `/support/academic-grievances${statusFilter ? `?status=${statusFilter}` : ''}`,
      ),
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api(`/support/academic-grievances/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolution_note: (notes[id] ?? '').trim() }),
      }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['support-grievances'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not update the grievance.'),
  });

  const rows = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold" style={{ color: T.trust }}>Status</span>
        {['', 'open', 'under_review', 'escalated', 'resolved', 'closed'].map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => setStatusFilter(s)}
            className="rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              background: statusFilter === s ? T.action : 'var(--lumina-muted)',
              color: statusFilter === s ? '#fff' : T.trust,
            }}
          >
            {s || 'all'}
          </button>
        ))}
      </div>
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {isLoading ? (
        <StudentSkeleton className="h-28 rounded-[32px]" />
      ) : rows.length === 0 ? (
        <EmptyState title="No academic grievances" description="Nothing matches this filter." />
      ) : (
        rows.map((g) => (
          <StudentCard key={g.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{g.subject}</p>
              <StudentBadge variant={g.status === 'resolved' || g.status === 'closed' ? 'success' : 'warning'}>
                {g.status}
              </StudentBadge>
            </div>
            <p className="text-xs" style={{ color: C.faint }}>
              {g.student_email} · {g.created_at} · {g.has_attachment ? 'has attachment' : 'no attachment'}
            </p>
            <p className="whitespace-pre-line text-sm" style={{ color: C.body }}>{g.body}</p>
            {g.resolution_note && (
              <p className="rounded-2xl bg-lumina-muted/50 p-3 text-sm" style={{ color: C.body }}>
                <span className="font-semibold" style={{ color: T.trust }}>Resolution: </span>
                {g.resolution_note}
              </p>
            )}
            {(NEXT_STATUS[g.status] ?? []).length > 0 && (
              <div className="space-y-2">
                <TInput
                  value={notes[g.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [g.id]: e.target.value }))}
                  placeholder="Resolution / review note (required to resolve or close)"
                  aria-label={`Resolution note for ${g.subject}`}
                />
                <div className="flex flex-wrap gap-2">
                  {(NEXT_STATUS[g.status] ?? []).map((next) => (
                    <Btn
                      key={next}
                      size="sm"
                      variant={next === 'resolved' || next === 'closed' ? 'solid' : 'ghost'}
                      disabled={update.isPending}
                      onClick={() => update.mutate({ id: g.id, status: next })}
                    >
                      Mark {next.replace('_', ' ')}
                    </Btn>
                  ))}
                </div>
              </div>
            )}
          </StudentCard>
        ))
      )}
    </div>
  );
}

type PendingQuestion = { id: number; question: string; status: string; created_at: string };
type KBEntry = { id: number; question: string; answer: string; category: string; language: string };

export function NilaReviewPanel() {
  const qc = useQueryClient();
  const [drafts, setDrafts] = useState<Record<number, { answer: string; category: string }>>({});
  const [error, setError] = useState('');
  const [newQ, setNewQ] = useState('');
  const [newA, setNewA] = useState('');
  const [newCat, setNewCat] = useState('');

  const queue = useQuery({
    queryKey: ['support-nila-unanswered'],
    queryFn: () => api<{ items: PendingQuestion[] }>('/support/nila/unanswered'),
  });
  const kb = useQuery({
    queryKey: ['support-nila-kb'],
    queryFn: () => api<{ items: KBEntry[] }>('/admin/nila/kb'),
  });

  const approve = useMutation({
    mutationFn: (id: number) =>
      api(`/support/nila/unanswered/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          answer: (drafts[id]?.answer ?? '').trim(),
          category: (drafts[id]?.category ?? '').trim(),
        }),
      }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['support-nila-unanswered'] });
      void qc.invalidateQueries({ queryKey: ['support-nila-kb'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not approve the question.'),
  });

  const reject = useMutation({
    mutationFn: (id: number) => api(`/support/nila/unanswered/${id}/reject`, { method: 'POST' }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['support-nila-unanswered'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not reject the question.'),
  });

  const upsert = useMutation({
    mutationFn: () =>
      api('/admin/nila/kb', {
        method: 'POST',
        body: JSON.stringify({ question: newQ.trim(), answer: newA.trim(), category: newCat.trim() }),
      }),
    onSuccess: () => {
      setError('');
      setNewQ('');
      setNewA('');
      setNewCat('');
      void qc.invalidateQueries({ queryKey: ['support-nila-kb'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not save the knowledge entry.'),
  });

  const pending = queue.data?.items ?? [];
  const entries = kb.data?.items ?? [];

  return (
    <div className="space-y-4">
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Pending student questions
      </h2>
      {queue.isLoading ? (
        <StudentSkeleton className="h-24 rounded-[32px]" />
      ) : pending.length === 0 ? (
        <EmptyState title="No pending NILA questions" description="Unmatched student questions appear here." />
      ) : (
        pending.map((p) => {
          const draft = drafts[p.id] ?? { answer: '', category: '' };
          return (
            <StudentCard key={p.id} className="space-y-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{p.question}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>Asked {p.created_at}</p>
              <textarea
                value={draft.answer}
                onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: { ...draft, answer: e.target.value } }))}
                placeholder="Verified answer (5–4000 characters)"
                rows={3}
                maxLength={4000}
                aria-label={`Answer for ${p.question}`}
                className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
                style={{ borderColor: C.border, color: T.trust }}
              />
              <TInput
                value={draft.category}
                onChange={(e) => setDrafts((d) => ({ ...d, [p.id]: { ...draft, category: e.target.value } }))}
                placeholder="Category (optional)"
                aria-label={`Category for ${p.question}`}
              />
              <div className="flex flex-wrap gap-2">
                <Btn
                  size="sm"
                  disabled={approve.isPending || draft.answer.trim().length < 5}
                  onClick={() => approve.mutate(p.id)}
                >
                  Approve and publish
                </Btn>
                <Btn size="sm" variant="ghost" disabled={reject.isPending} onClick={() => reject.mutate(p.id)}>
                  Reject
                </Btn>
              </div>
            </StudentCard>
          );
        })
      )}

      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Add knowledge entry
      </h2>
      <StudentCard className="space-y-2">
        <TInput value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Question" aria-label="KB question" />
        <textarea
          value={newA}
          onChange={(e) => setNewA(e.target.value)}
          placeholder="Answer"
          rows={3}
          className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
          style={{ borderColor: C.border, color: T.trust }}
          aria-label="KB answer"
        />
        <TInput
          value={newCat}
          onChange={(e) => setNewCat(e.target.value)}
          placeholder="Category (optional)"
          aria-label="KB category"
        />
        <Btn
          size="sm"
          disabled={upsert.isPending || newQ.trim().length < 3 || newA.trim().length < 5}
          onClick={() => upsert.mutate()}
        >
          Save entry
        </Btn>
      </StudentCard>

      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Knowledge base ({entries.length})
      </h2>
      {kb.isLoading ? (
        <StudentSkeleton className="h-24 rounded-[32px]" />
      ) : entries.length === 0 ? (
        <EmptyState title="Knowledge base is empty" description="Import the CSV or add an entry above." />
      ) : (
        entries.map((e) => (
          <details key={e.id} className="rounded-2xl bg-lumina-muted/40 p-3">
            <summary className="cursor-pointer text-sm font-semibold" style={{ color: T.trust }}>
              {e.question}
            </summary>
            <p className="mt-2 whitespace-pre-line text-sm" style={{ color: C.body }}>{e.answer}</p>
          </details>
        ))
      )}
    </div>
  );
}
