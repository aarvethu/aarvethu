'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { StatusBadge } from '@/components/ui/status-badge';

type StudentSlaRow = {
  application_id: string;
  app_number: string;
  college_name: string;
  task_state: string;
  due_at: string;
  overdue: boolean;
  breach_status: string;
  escalation_help: string;
};

export function StudentSlaStrip({ enabled }: { enabled: boolean }) {
  const { data } = useQuery({
    queryKey: ['student-applications-sla'],
    queryFn: () => api<{ applications: StudentSlaRow[] }>('/student/applications/sla'),
    enabled,
  });
  const rows = (data?.applications ?? []).filter((r) => r.task_state !== 'awaiting_policy' || r.breach_status);
  if (rows.length === 0) return null;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.application_id} className="rounded-2xl bg-slate-50 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[#0F1B3D]">
              {r.app_number} · {r.college_name}
            </p>
            <StatusBadge status={r.breach_status || (r.overdue ? 'overdue' : r.task_state)} />
          </div>
          <p className="mt-1 text-[#475569]">
            {r.due_at ? `Expected response by ${r.due_at}` : 'Response deadline is being configured.'}
          </p>
          {r.escalation_help && <p className="mt-1 text-xs text-[#475569]">{r.escalation_help}</p>}
        </div>
      ))}
    </div>
  );
}
