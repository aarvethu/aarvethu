'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type CollegeTask = {
  application_id: string;
  app_number: string;
  application_status: string;
  decision_task_id: string;
  confirmation_task_id: string;
  decision_state: string;
  decision_due_at: string;
  decision_overdue: boolean;
  confirmation_state: string;
  confirmation_due_at: string;
  confirmation_overdue: boolean;
  paused: boolean;
  pause_reason: string;
  paused_remaining_minutes: number;
};

export function CollegeSlaTab() {
  const qc = useQueryClient();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['college-sla-tasks'],
    queryFn: () => api<{ tasks: CollegeTask[] }>('/college/sla/tasks'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['college-sla-tasks'] });
  };
  const pause = useMutation({
    mutationFn: (id: string) =>
      api(`/college/sla/tasks/${id}/pause`, {
        method: 'POST',
        body: JSON.stringify({ reason: reasons[id] ?? '' }),
      }),
    onSuccess: () => {
      setError('');
      setMessage('Clock paused while the student responds.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not pause the clock'));
    },
  });
  const resume = useMutation({
    mutationFn: (id: string) => api(`/college/sla/tasks/${id}/resume`, { method: 'POST' }),
    onSuccess: () => {
      setError('');
      setMessage('Clock resumed from the remaining time.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not resume the clock'));
    },
  });

  const rows = list.data?.tasks ?? [];
  const taskIdOf = (t: CollegeTask) => t.decision_task_id || t.confirmation_task_id;

  return (
    <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
      <h2 className="text-2xl font-semibold text-[#0F1B3D]">Application SLA</h2>
      <p className="text-sm text-[#475569]">Decision and confirmation deadlines for open applications.</p>
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {list.isLoading ? (
        <p className="text-sm text-[#475569]">Loading deadlines…</p>
      ) : rows.length === 0 ? (
        <EmptyState title="No open applications" description="Submitted applications appear with their response deadlines." />
      ) : (
        <div className="space-y-3">
          {rows.map((t) => {
            const tid = taskIdOf(t);
            return (
              <div key={t.application_id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F1B3D]">{t.app_number}</p>
                  <StatusBadge status={t.paused ? 'paused' : t.decision_overdue ? 'overdue' : t.decision_state} />
                </div>
                <p className="text-sm text-[#475569]">
                  Decision due {t.decision_due_at || '—'}
                  {t.confirmation_due_at ? ` · Confirmation due ${t.confirmation_due_at}` : ''}
                </p>
                {t.paused ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs text-[#475569]">
                      Paused: {t.pause_reason} · {t.paused_remaining_minutes} min left
                    </p>
                    <Btn size="sm" variant="outline" onClick={() => resume.mutate(tid)} disabled={resume.isPending}>
                      Resume clock
                    </Btn>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <TInput
                      value={reasons[tid] ?? ''}
                      onChange={(e: any) => setReasons((r) => ({ ...r, [tid]: e.target.value }))}
                      placeholder="Reason for pausing (student correction)"
                    />
                    <Btn size="sm" variant="outline" onClick={() => pause.mutate(tid)} disabled={pause.isPending}>
                      Pause clock
                    </Btn>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
