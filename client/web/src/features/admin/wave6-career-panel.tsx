'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Employer = {
  partner_email: string;
  company_name: string;
  status: string;
  created_at: string;
};

type Opportunity = {
  id: string;
  employer_email: string;
  title: string;
  kind: string;
  status: string;
  mode: string;
  location: string;
  vacancies: number;
  application_deadline: string;
};

export function AdminCareerModerationPanel() {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const employers = useQuery({
    queryKey: ['admin-career-employers'],
    queryFn: () => api<{ employers: Employer[] }>('/admin/career/employers'),
  });
  const opportunities = useQuery({
    queryKey: ['admin-career-opportunities'],
    queryFn: () => api<{ opportunities: Opportunity[] }>('/admin/career/opportunities'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-career-employers'] });
    void qc.invalidateQueries({ queryKey: ['admin-career-opportunities'] });
  };
  const decideEmployer = useMutation({
    mutationFn: (v: { email: string; decision: 'approve' | 'reject' }) =>
      api(`/admin/career/employers/${encodeURIComponent(v.email)}/status`, {
        method: 'POST',
        body: JSON.stringify({ decision: v.decision }),
      }),
    onSuccess: () => {
      setError('');
      refresh();
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not update the employer review.')),
  });
  const moderate = useMutation({
    mutationFn: (v: { id: string; decision: 'approve' | 'reject' }) =>
      api(`/admin/career/opportunities/${v.id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision: v.decision, note: '' }),
      }),
    onSuccess: () => {
      setError('');
      refresh();
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not moderate the opportunity.')),
  });

  const employerRows = employers.data?.employers ?? [];
  const opportunityRows = opportunities.data?.opportunities ?? [];
  const busy = decideEmployer.isPending || moderate.isPending;

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h3 className="text-lg font-semibold text-[#0F1B3D]">Career partner verification</h3>
          <p className="text-sm text-[#475569]">Approve verified employers before they post roles.</p>
        </div>
        {employerRows.length === 0 ? (
          <EmptyState title="No career partners" description="New partner verification requests appear here." />
        ) : (
          <div className="space-y-2">
            {employerRows.map((e) => (
              <div
                key={e.partner_email}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F1B3D]">{e.company_name}</p>
                  <p className="truncate text-xs text-[#475569]">
                    {e.partner_email} · {e.created_at}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={e.status} />
                  {e.status === 'pending_review' && (
                    <>
                      <Btn
                        size="sm"
                        disabled={busy}
                        onClick={() => decideEmployer.mutate({ email: e.partner_email, decision: 'approve' })}
                      >
                        Approve
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => decideEmployer.mutate({ email: e.partner_email, decision: 'reject' })}
                      >
                        Reject
                      </Btn>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h3 className="text-lg font-semibold text-[#0F1B3D]">Opportunity moderation</h3>
          <p className="text-sm text-[#475569]">Only approved roles become visible to students.</p>
        </div>
        {opportunityRows.length === 0 ? (
          <EmptyState title="No opportunities" description="Submitted roles appear here for moderation." />
        ) : (
          <div className="space-y-2">
            {opportunityRows.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F1B3D]">{o.title}</p>
                  <p className="truncate text-xs text-[#475569]">
                    {o.employer_email} · {o.kind} · {o.mode} · {o.location} · closes {o.application_deadline}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={o.status} />
                  {o.status === 'pending_moderation' && (
                    <>
                      <Btn
                        size="sm"
                        disabled={busy}
                        onClick={() => moderate.mutate({ id: o.id, decision: 'approve' })}
                      >
                        Approve
                      </Btn>
                      <Btn
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => moderate.mutate({ id: o.id, decision: 'reject' })}
                      >
                        Reject
                      </Btn>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
