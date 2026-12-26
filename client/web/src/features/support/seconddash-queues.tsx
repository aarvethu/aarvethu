// features/support/seconddash-queues.tsx — Dec 31 Second Dashboard support
// queues: Academic Grievance review and NILA unanswered-question moderation
// with knowledge-base authoring.
'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { C, T } from '@/lib/tokens';
import { api } from '@/lib/api-client';
import {
  TRIAGE_ACTIONS,
  TRIAGE_LABELS,
  type TriageAction,
  triageNoteError,
} from '@/lib/grievance-flow';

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

// Staff-only restricted triage controls (Slice 6): notes stay server-side in
// the restricted queue, and the student only receives a safe notice.
function GrievanceTriageControls({ id }: { id: string }) {
  const qc = useQueryClient();
  const [action, setAction] = useState<TriageAction>('flag_sensitive');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const triage = useMutation({
    mutationFn: () =>
      api<{ id: string }>(`/support/academic-grievances/${id}/triage`, {
        method: 'POST',
        body: JSON.stringify({ action, note: note.trim(), sensitive: action === 'flag_sensitive' }),
      }),
    onSuccess: () => {
      setError('');
      setNote('');
      setConfirming(false);
      setNotice('Triage note recorded. The student receives a safe notice.');
      void qc.invalidateQueries({ queryKey: ['support-grievances'] });
      void qc.invalidateQueries({ queryKey: ['support-grievance-triage', id] });
    },
    onError: (e: Error) => setError(e.message || 'Could not record the triage note.'),
  });

  const noteError = triageNoteError(note);

  return (
    <div className="space-y-2 border-t pt-2" style={{ borderColor: C.border }}>
      <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Restricted triage (Support / Admin only)
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value as TriageAction);
            setConfirming(false);
          }}
          aria-label={`Triage action for ${id}`}
          className="rounded-xl border bg-white px-3 py-2 text-sm"
          style={{ borderColor: C.border, color: T.trust }}
        >
          {TRIAGE_ACTIONS.map((a) => (
            <option key={a} value={a}>{TRIAGE_LABELS[a]}</option>
          ))}
        </select>
        <TInput
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setConfirming(false);
          }}
          placeholder="Triage note (required, 3–2000 characters)"
          aria-label={`Triage note for ${id}`}
        />
      </div>
      {note.trim().length > 0 && noteError && <p className="text-xs text-red-700">{noteError}</p>}
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="text-xs" style={{ color: C.body }}>{notice}</p>}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" disabled={triage.isPending || !!noteError} onClick={() => triage.mutate()}>
            {triage.isPending ? 'Saving…' : 'Confirm triage note'}
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Btn>
        </div>
      ) : (
        <Btn size="sm" variant="ghost" disabled={!!noteError} onClick={() => setConfirming(true)}>
          Record restricted triage
        </Btn>
      )}
    </div>
  );
}

function GrievanceEscalationReview() {
  const qc = useQueryClient();
  const esc = useQuery({ queryKey: ['admin-grievance-escalations'], queryFn: () => api<{ escalations: any[] }>('/admin/grievance-escalations') });
  const [error, setError] = useState('');
  const review = async (id: string, decision: 'upheld' | 'declined') => {
    setError('');
    try {
      await api(`/admin/grievance-escalations/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, owner: '', due_at: '', note: '', external_authority: '', external_delivery_claimed: false }),
      });
      await qc.invalidateQueries({ queryKey: ['admin-grievance-escalations'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not review the escalation.');
    }
  };
  const rows = esc.data?.escalations ?? [];
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>Escalation reviews</h2>
      {error && <p className="text-sm text-[#991B1B]">{error}</p>}
      {rows.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{e.destination} · {e.status}</p>
            <p className="truncate text-xs text-slate-600">{e.note || 'No note'} · due {e.due_at || 'unset'}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={e.status} />
            {e.status !== 'reviewed' && (
              <>
                <Btn size="sm" className="min-h-[40px] sm:min-h-[32px]" onClick={() => review(e.id, 'upheld')}>Uphold</Btn>
                <Btn size="sm" variant="outline" className="min-h-[40px] sm:min-h-[32px]" onClick={() => review(e.id, 'declined')}>Decline</Btn>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function GrievanceQueuePanel() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [restrictedOnly, setRestrictedOnly] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['support-grievances', statusFilter, restrictedOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (restrictedOnly) params.set('restricted', '1');
      const qs = params.toString();
      return api<{ items: GrievanceRow[] }>(`/support/academic-grievances${qs ? `?${qs}` : ''}`);
    },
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
        <button
          type="button"
          onClick={() => setRestrictedOnly((v) => !v)}
          aria-pressed={restrictedOnly}
          className="rounded-full px-3 py-1 text-xs font-semibold"
          style={{
            background: restrictedOnly ? T.action : 'var(--lumina-muted)',
            color: restrictedOnly ? '#fff' : T.trust,
          }}
        >
          Restricted only
        </button>
      </div>
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <GrievanceEscalationReview />
      {isLoading ? (
        <StudentSkeleton className="h-28 rounded-[32px]" />
      ) : rows.length === 0 ? (
        <EmptyState title="No academic grievances" description="Nothing matches this filter." />
      ) : (
        rows.map((g) => (
          <StudentCard key={g.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{g.subject}</p>
              <StatusBadge status={g.status} />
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
            <GrievanceTriageControls id={g.id} />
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
  const [editing, setEditing] = useState<KBEntry | null>(null);
  const [editQ, setEditQ] = useState('');
  const [editA, setEditA] = useState('');
  const [editCat, setEditCat] = useState('');
  const [view, setView] = useState<'human' | 'kb'>('human');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const queue = useQuery({
    queryKey: ['support-nila-unanswered'],
    queryFn: () => api<{ items: PendingQuestion[] }>('/support/nila/unanswered'),
  });
  const kb = useQuery({
    queryKey: ['support-nila-kb'],
    queryFn: () => api<{ items: KBEntry[] }>('/admin/nila/kb'),
  });
  const humanQueue = useQuery({
    queryKey: ['support-nila-human-requests'],
    queryFn: () =>
      api<{ items: { id: number; reference: string; question: string; status: string; created_at: string }[] }>(
        '/support/nila/human-requests',
      ),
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
    mutationFn: (payload: { question: string; answer: string; category: string }) =>
      api('/admin/nila/kb', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setError('');
      setNewQ('');
      setNewA('');
      setNewCat('');
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['support-nila-kb'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not save the knowledge entry.'),
  });

  const q = search.trim().toLowerCase();
  const pending = (queue.data?.items ?? []).filter((p) => !q || p.question.toLowerCase().includes(q));
  const entries = (kb.data?.items ?? []).filter((e) => !q || e.question.toLowerCase().includes(q) || e.answer.toLowerCase().includes(q));
  const human = humanQueue.data?.items ?? [];
  const pageItems = <T,>(items: T[], p: number) => items.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE);
  const pagedEntries = pageItems(entries, page);
  const pagedPending = pageItems(pending, page);
  const pagedHuman = pageItems(human, page);
  const totalRows = view === 'human' ? human.length + pending.length : entries.length;
  const pages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));

  return (
    <div className="space-y-4">
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex gap-2">
          {([['human', 'Human Requests'], ['kb', 'KB Entries']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => { setView(key); setPage(1); }}
              className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold ${view === key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <TInput value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search questions" aria-label="Search NILA questions" className="sm:max-w-xs" />
      </div>

      {view === 'human' && (
      <>
      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Human review requests (student consented)
      </h2>
      {humanQueue.isLoading ? (
        <StudentSkeleton className="h-24 rounded-[32px]" />
      ) : (humanQueue.data?.items ?? []).length === 0 ? (
        <EmptyState
          title="No human review requests"
          description="Redacted questions students asked to send to Support appear here."
        />
      ) : (
        pagedHuman.map((h) => (
          <StudentCard key={h.id} className="space-y-1">
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{h.question}</p>
            <p className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: C.faint }}>
              {h.reference} · <StatusBadge status={h.status} /> · {h.created_at}
            </p>
          </StudentCard>
        ))
      )}

      <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
        Pending student questions
      </h2>
      {queue.isLoading ? (
        <StudentSkeleton className="h-24 rounded-[32px]" />
      ) : pending.length === 0 ? (
        <EmptyState title="No pending NILA questions" description="Unmatched student questions appear here." />
      ) : (
        pagedPending.map((p) => {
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
      </>
      )}

      {view === 'kb' && (
      <>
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
          onClick={() => upsert.mutate({ question: newQ.trim(), answer: newA.trim(), category: newCat.trim() })}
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
        pagedEntries.map((e) => (
          <details key={e.id} className="rounded-2xl bg-lumina-muted/40 p-3">
            <summary className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 text-sm font-semibold" style={{ color: T.trust }}>
              <span className="min-w-0 flex-1">{e.question}</span>
              <span
                role="button"
                tabIndex={0}
                className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold text-[#0052CC] underline"
                onClick={(ev) => {
                  ev.preventDefault();
                  setError('');
                  setEditing(e);
                  setEditQ(e.question);
                  setEditA(e.answer);
                  setEditCat(e.category ?? '');
                }}
                onKeyDown={(ev) => {
                  if (ev.key !== 'Enter' && ev.key !== ' ') return;
                  ev.preventDefault();
                  setError('');
                  setEditing(e);
                  setEditQ(e.question);
                  setEditA(e.answer);
                  setEditCat(e.category ?? '');
                }}
              >
                Edit
              </span>
            </summary>
            <p className="mt-2 whitespace-pre-line text-sm" style={{ color: C.body }}>{e.answer}</p>
          </details>
        ))
      )}
      </>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Edit knowledge entry">
          <button
            type="button"
            aria-label="Close edit drawer"
            className="absolute inset-0 bg-black/40"
            onClick={() => setEditing(null)}
          />
          <div className="relative flex h-full w-full max-w-lg flex-col gap-3 overflow-y-auto bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold" style={{ color: T.trust }}>Edit knowledge entry</h2>
              <Btn size="sm" variant="ghost" onClick={() => setEditing(null)}>Close</Btn>
            </div>
            <TInput value={editQ} onChange={(e) => setEditQ(e.target.value)} placeholder="Question" aria-label="Edit KB question" />
            <textarea
              value={editA}
              onChange={(e) => setEditA(e.target.value)}
              placeholder="Answer"
              rows={6}
              maxLength={4000}
              className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
              style={{ borderColor: C.border, color: T.trust }}
              aria-label="Edit KB answer"
            />
            <TInput value={editCat} onChange={(e) => setEditCat(e.target.value)} placeholder="Category (optional)" aria-label="Edit KB category" />
            <Btn
              size="sm"
              disabled={upsert.isPending || editQ.trim().length < 3 || editA.trim().length < 5}
              onClick={() => upsert.mutate({ question: editQ.trim(), answer: editA.trim(), category: editCat.trim() })}
            >
              Save changes
            </Btn>
          </div>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Btn size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Btn>
          <span className="text-sm tabular-nums text-slate-600">Page {page} of {pages}</span>
          <Btn size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>Next</Btn>
        </div>
      )}
    </div>
  );
}
