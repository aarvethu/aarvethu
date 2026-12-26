'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Task = {
  id: string;
  task_type: string;
  state: string;
  policy_version: number;
  due_at: string;
  overdue: boolean;
  acknowledged_at: string;
  breach_status: string;
};

export function GuideSlaTasksPanel() {
  const qc = useQueryClient();
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const tasks = useQuery({
    queryKey: ['guide-sla-tasks'],
    queryFn: () => api<{ tasks: Task[] }>('/guide/sla/tasks'),
  });
  const ack = useMutation({
    mutationFn: (id: string) =>
      api(`/guide/sla/tasks/${id}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({ message: messages[id] ?? '' }),
      }),
    onSuccess: () => {
      setError('');
      setMessage('Acknowledgement recorded.');
      void qc.invalidateQueries({ queryKey: ['guide-sla-tasks'] });
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not acknowledge the task'));
    },
  });

  const rows = tasks.data?.tasks ?? [];
  const open = rows.filter((t) => t.state === 'open' || t.state === 'paused');
  const closed = rows.filter((t) => t.state !== 'open' && t.state !== 'paused');

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-2xl font-semibold text-[#0F1B3D]">SLA tasks</h2>
        <p className="text-sm text-[#475569]">Acknowledge each assigned lead within the deadline.</p>
        {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {tasks.isLoading ? (
          <p className="text-sm text-[#475569]">Loading tasks…</p>
        ) : open.length === 0 ? (
          <EmptyState title="No open SLA tasks" description="New assigned leads appear here with their deadline." />
        ) : (
          <div className="space-y-3">
            {open.map((t) => (
              <div key={t.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F1B3D]">
                    {t.task_type.replace(/_/g, ' ')} · due {t.due_at || '—'}
                  </p>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={t.overdue ? 'overdue' : t.state} />
                  </div>
                </div>
                <TInput
                  value={messages[t.id] ?? ''}
                  onChange={(e: any) => setMessages((m) => ({ ...m, [t.id]: e.target.value }))}
                  placeholder="Describe your acknowledgement"
                />
                <Btn size="sm" onClick={() => ack.mutate(t.id)} disabled={ack.isPending}>
                  Acknowledge
                </Btn>
              </div>
            ))}
          </div>
        )}
      </Card>
      {closed.length > 0 && (
        <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
          <h3 className="text-lg font-semibold text-[#0F1B3D]">Completed tasks</h3>
          {closed.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <p className="text-sm text-[#0F1B3D]">
                {t.task_type.replace(/_/g, ' ')} · acknowledged {t.acknowledged_at || '—'}
              </p>
              <StatusBadge status={t.breach_status || t.state} />
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
