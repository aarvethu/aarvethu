'use client';
// features/student/nila.tsx — NILA AI (Dec 31 Second Dashboard): zero-ML
// Postgres knowledge-base search. Unmatched questions are scrubbed of PII,
// queued for support review and listed under "Your pending questions".
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Btn, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useRoleGate } from '@/components/need-login';
import { C, T } from '@/lib/tokens';
import { api } from '@/lib/api-client';
import { auditAttr } from '@/lib/content-audit';
import { nilaHumanReferenceLabel } from '@/lib/grievance-flow';

type KBMatch = { id: number; question: string; answer: string; category?: string };
type AskResponse = {
  emergency?: boolean;
  language?: string;
  matched: boolean;
  answer: string;
  match?: KBMatch;
  related: KBMatch[];
  queued_for_review: boolean;
  question: string;
};
type PendingRow = {
  id: number;
  question: string;
  status: string;
  created_at: string;
  human_request_id?: number;
  human_reference?: string;
};

// Consent-first handoff to the Support review queue (Slice 6). Nothing is sent
// until the student ticks consent and confirms.
function NilaHumanHandoff({ row }: { row: PendingRow }) {
  const qc = useQueryClient();
  const [consent, setConsent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  const request = useMutation({
    mutationFn: () =>
      api<{ id: number; reference: string }>(`/student/nila/unanswered/${row.id}/request-human`, {
        method: 'POST',
        body: JSON.stringify({ consent: true }),
      }),
    onSuccess: () => {
      setError('');
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['nila-unanswered'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not send the question for human review.'),
  });

  if (row.human_reference) {
    return (
      <p className="text-xs font-medium" style={{ color: T.trust }}>
        {nilaHumanReferenceLabel(row.human_reference)}
      </p>
    );
  }
  if (row.status !== 'pending') return null;

  return (
    <div className="space-y-2">
      <label className="flex items-start gap-2 text-xs" style={{ color: C.body }}>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            setConfirming(false);
          }}
          className="mt-0.5"
          aria-label={`Consent to human review for ${row.question}`}
        />
        <span>I agree to send this redacted question to AARVETHU Support for human review.</span>
      </label>
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <Btn size="sm" disabled={request.isPending} onClick={() => request.mutate()}>
            {request.isPending ? 'Sending…' : 'Confirm request'}
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Btn>
        </div>
      ) : (
        <Btn size="sm" variant="ghost" disabled={!consent} onClick={() => setConfirming(true)}>
          Request human review
        </Btn>
      )}
    </div>
  );
}

export function NilaAssistant() {
  const gate = useRoleGate('student');
  const qc = useQueryClient();
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<AskResponse | null>(null);
  const [error, setError] = useState('');
  const [language, setLanguage] = useState<'auto' | 'en' | 'ta' | 'tanglish'>('auto');

  const ask = useMutation({
    mutationFn: (q: string) =>
      api<AskResponse>('/student/nila/ask', { method: 'POST', body: JSON.stringify({ question: q, language }) }),
    onSuccess: (data) => {
      setResult(data);
      setError('');
      void qc.invalidateQueries({ queryKey: ['nila-unanswered'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not ask NILA right now.'),
  });

  const pending = useQuery({
    queryKey: ['nila-unanswered'],
    queryFn: () => api<{ items: PendingRow[] }>('/student/nila/unanswered'),
    enabled: gate.ready,
  });

  if (!gate.ready) return gate.gateNode;
  const rows = pending.data?.items ?? [];

  return (
    <StudentPageShell>
      <div className="mb-4 flex items-center gap-2">
        <span className="rounded-xl bg-lumina-muted p-2" style={{ color: T.trust }}>
          <I.Lightbulb size={20} />
        </span>
        <div>
          <h1 className="type-h1" style={{ color: T.trust }}>NILA AI</h1>
          <p className="text-sm" style={{ color: C.body }}>
            Answers come only from verified AARVETHU knowledge entries. Unmatched questions go to Support.
          </p>
        </div>
      </div>

      <StudentCard className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.faint }}>Language</span>
          {([['auto', 'Auto'], ['en', 'English'], ['ta', 'தமிழ்'], ['tanglish', 'Tanglish']] as const).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => setLanguage(code)}
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ background: language === code ? T.action : 'var(--lumina-muted)', color: language === code ? '#fff' : T.trust }}
            >
              {label}
            </button>
          ))}
        </div>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            const q = question.trim();
            if (q.length < 3) {
              setError('Type at least 3 characters.');
              return;
            }
            ask.mutate(q);
          }}
        >
          <TInput
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about admissions, fees, documents or scholarships"
            maxLength={500}
            aria-label="Your question"
          />
          <Btn type="submit" disabled={ask.isPending} className="shrink-0">
            {ask.isPending ? 'Asking…' : 'Ask NILA'}
          </Btn>
        </form>
        {error && (
          <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
        )}
      </StudentCard>

      {result && (
        <StudentCard className="mt-4 space-y-3">
          <div {...auditAttr('nila.kb.answer', 'table.field')} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{result.question}</p>
            {result.emergency ? (
              <StudentBadge variant="danger">Emergency support</StudentBadge>
            ) : result.matched ? (
              <StudentBadge variant="success">Verified answer</StudentBadge>
            ) : (
              <StudentBadge variant="warning">Sent for review</StudentBadge>
            )}
          </div>
          {result.emergency ? (
            <div className="space-y-2 rounded-2xl border-2 border-red-300 bg-red-50 p-4" role="alert">
              <p className="text-sm font-bold text-red-800">Emergency help — call now</p>
              <p className="text-sm font-semibold text-red-700">{result.answer}</p>
              <div className="flex flex-wrap gap-2">
                <a
                  href="tel:112"
                  className="rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white"
                >
                  Call 112 — Emergency
                </a>
                <a
                  href="tel:18001805522"
                  className="rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white"
                >
                  Call 1800-180-5522 — Tele-MANAS
                </a>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-line text-sm" style={{ color: C.body }}>{result.answer}</p>
          )}
          {result.related.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.faint }}>
                Related
              </p>
              {result.related.map((r) => (
                <details key={r.id} className="rounded-2xl bg-lumina-muted/50 p-3">
                  <summary className="cursor-pointer text-sm font-semibold" style={{ color: T.trust }}>
                    {r.question}
                  </summary>
                  <p className="mt-2 whitespace-pre-line text-sm" style={{ color: C.body }}>{r.answer}</p>
                </details>
              ))}
            </div>
          )}
          </div>
        </StudentCard>
      )}

      <StudentCard className="mt-4 space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>
          Your pending questions
        </h2>
        {pending.isLoading ? (
          <StudentSkeleton className="h-20 rounded-2xl" />
        ) : rows.length === 0 ? (
          <p className="text-sm" style={{ color: C.body }}>No questions are waiting for review.</p>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="space-y-1 rounded-2xl bg-lumina-muted/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{r.question}</p>
                <StudentBadge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'warning' : 'info'}>
                  {r.status}
                </StudentBadge>
              </div>
              <p className="text-[11px]" style={{ color: C.faint }}>{r.created_at}</p>
              <NilaHumanHandoff row={r} />
            </div>
          ))
        )}
      </StudentCard>
    </StudentPageShell>
  );
}
