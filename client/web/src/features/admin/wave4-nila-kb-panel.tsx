'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type NilaVersion = {
  id: number;
  kb_id: number;
  question: string;
  answer: string;
  category: string;
  language: string;
  tab: string;
  official_source_required: boolean;
  official_source_url: string;
  source_checked_at: string;
  safety_reviewed: boolean;
  safety_note: string;
  status: string;
  version_no: number;
  block_reason: string;
  created_by: string;
  reviewed_by: string;
  published_at: string;
  created_at: string;
};

const EMPTY_DRAFT = {
  question: '',
  answer: '',
  category: '',
  language: 'en',
  tab: 'general',
  official_source_required: false,
  official_source_url: '',
  source_checked_at: '',
};

const SELECT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] outline-none focus:border-[#0052CC] sm:min-h-[32px]';

export function NilaKbPanel() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState({ ...EMPTY_DRAFT });
  const [safetyNote, setSafetyNote] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const list = useQuery({
    queryKey: ['admin-nila-kb-versions'],
    queryFn: () => api<{ versions: NilaVersion[] }>('/admin/nila/kb/versions/', { method: 'GET' }),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin-nila-kb-versions'] });
  const create = useMutation({
    mutationFn: () =>
      api<{ id: number }>('/admin/nila/kb/versions/', {
        method: 'POST',
        body: JSON.stringify({
          ...draft,
          kb_id: 0,
          source_checked_at: draft.source_checked_at || '',
        }),
      }),
    onSuccess: () => {
      setDraft({ ...EMPTY_DRAFT });
      setError('');
      setMessage('Draft saved. Verify source and safety, then approve and publish.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Request failed'));
    },
  });
  const approve = useMutation({
    mutationFn: (id: number) =>
      api<{ id: number; status: string }>(`/admin/nila/kb/versions/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ safety_reviewed: true, safety_note: safetyNote }),
      }),
    onSuccess: () => {
      setSafetyNote('');
      setError('');
      setMessage('Approved. Publish to make this version the student-facing answer.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Request failed'));
    },
  });
  const publish = useMutation({
    mutationFn: (id: number) =>
      api<{ status: string; version_no?: number }>(`/admin/nila/kb/versions/${id}/publish`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setError('');
      setMessage(
        res.status === 'blocked'
          ? 'Publication blocked. Fix the issue and approve again.'
          : `Published as version ${res.version_no ?? ''}. It is now live for student-only retrieval.`,
      );
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Request failed'));
      refresh();
    },
  });

  const versions = list.data?.versions ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F1B3D]">NILA Knowledge Base</h2>
        <p className="text-sm text-[#475569]">Draft, verify and publish versioned answers for student-only retrieval.</p>
      </div>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-[#0F1B3D]">New answer version</h3>
        <div className="max-w-3xl space-y-3">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#0F1B3D]" htmlFor="nila-question">Question</label>
            <TInput
              id="nila-question"
              value={draft.question}
              onChange={(e) => setDraft({ ...draft, question: e.target.value })}
              placeholder="What question does this answer?"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#0F1B3D]" htmlFor="nila-answer">Answer</label>
            <textarea
              id="nila-answer"
              className="min-h-[110px] w-full rounded-xl border border-slate-200 p-3 text-sm text-[#0F1B3D] outline-none focus:border-[#0052CC]"
              maxLength={4000}
              value={draft.answer}
              onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm text-[#475569]">
              Language
              <select
                className={SELECT_CLS}
                value={draft.language}
                onChange={(e) => setDraft({ ...draft, language: e.target.value })}
              >
                <option value="en">English</option>
                <option value="ta">Tamil</option>
                <option value="tanglish">Tanglish</option>
              </select>
            </label>
            <label className="block text-sm text-[#475569]">
              Tab
              <select className={SELECT_CLS} value={draft.tab} onChange={(e) => setDraft({ ...draft, tab: e.target.value })}>
                {['general', 'admissions', 'fees', 'scholarships', 'colleges', 'courses', 'support'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-[#475569]">
              Category
              <TInput
                value={draft.category}
                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                placeholder="e.g. counselling"
              />
            </label>
          </div>
          <label className="flex min-h-[40px] items-center gap-2 text-sm text-[#475569]">
            <input
              type="checkbox"
              checked={draft.official_source_required}
              onChange={(e) => setDraft({ ...draft, official_source_required: e.target.checked })}
            />
            This answer depends on official information (official source link required)
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#0F1B3D]" htmlFor="nila-source">
                Official source link
              </label>
              <TInput
                id="nila-source"
                value={draft.official_source_url}
                onChange={(e) => setDraft({ ...draft, official_source_url: e.target.value })}
                placeholder="https://…gov.in/…"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#0F1B3D]" htmlFor="nila-checked">
                Source checked on
              </label>
              <TInput
                id="nila-checked"
                type="date"
                value={draft.source_checked_at}
                onChange={(e) => setDraft({ ...draft, source_checked_at: e.target.value })}
              />
            </div>
          </div>
          <Btn
            tone="trust"
            className="min-h-[40px] sm:min-h-[32px]"
            disabled={create.isPending || draft.question.trim().length < 3 || draft.answer.trim().length < 5}
            onClick={() => create.mutate()}
          >
            {create.isPending ? 'Saving…' : 'Save draft'}
          </Btn>
        </div>
      </Card>

      {message && <p className="text-sm text-[#0A5C3D]">{message}</p>}
      {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div>
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-[#0F1B3D]">Version history</h3>
        {list.isLoading ? (
          <p className="text-sm text-[#475569]">Loading versions…</p>
        ) : list.isError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{apiErrorMessage(list.error, 'Request failed')}</div>
        ) : versions.length === 0 ? (
          <EmptyState title="No KB versions" description="Create the first answer draft to begin." />
        ) : (
          <ul className="space-y-3">
            {versions.map((v) => (
              <li key={v.id}>
                <Card className="space-y-2 p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={v.status} />
                    <span className="text-xs text-[#475569]">
                      v{v.version_no} · {v.language} · {v.tab} · {v.created_at}
                    </span>
                    {v.block_reason && (
                      <span className="text-xs font-semibold text-[#9A3412]">Blocked: {v.block_reason.replace(/_/g, ' ')}</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#0F1B3D]">{v.question}</p>
                  <p className="text-sm text-[#475569]">{v.answer}</p>
                  {v.official_source_url && (
                    <p className="text-xs text-[#475569]">
                      Source: {v.official_source_url} · checked {v.source_checked_at || '—'}
                    </p>
                  )}
                  {(v.status === 'draft' || v.status === 'blocked' || v.status === 'approved') && (
                    <div className="space-y-2 rounded-xl bg-slate-50 p-3">
                      {v.status !== 'approved' && (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <div className="flex-1">
                            <label className="mb-1 block text-xs font-semibold text-[#0F1B3D]" htmlFor={`safety-${v.id}`}>
                              Safety review note
                            </label>
                            <TInput
                              id={`safety-${v.id}`}
                              value={safetyNote}
                              onChange={(e) => setSafetyNote(e.target.value)}
                              placeholder="Confirm tone, accuracy and no partner data"
                            />
                          </div>
                          <Btn
                            tone="trust"
                            variant="outline"
                            className="min-h-[40px] sm:min-h-[32px]"
                            disabled={approve.isPending || safetyNote.trim().length < 3}
                            onClick={() => approve.mutate(v.id)}
                          >
                            Approve
                          </Btn>
                        </div>
                      )}
                      {v.status === 'approved' && (
                        <Btn
                          tone="trust"
                          className="min-h-[40px] sm:min-h-[32px]"
                          disabled={publish.isPending}
                          onClick={() => publish.mutate(v.id)}
                        >
                          {publish.isPending ? 'Publishing…' : 'Publish'}
                        </Btn>
                      )}
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
