'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type GrievanceRow = {
  id: string;
  subject: string;
  status: string;
  student_name: string;
  student_email: string;
  routed_at: string;
  sla_due_at: string;
  sla_overdue: boolean;
  reply_count: number;
};

type GrievanceReply = {
  id: string;
  author_role: string;
  body: string;
  visibility: string;
  created_at: string;
};

type GrievanceDetail = {
  id: string;
  subject: string;
  body: string;
  status: string;
  student_name: string;
  student_email: string;
  routed_at: string;
  sla_due_at: string;
  sla_overdue: boolean;
  resolution_note: string;
  has_private_evidence: boolean;
};

export function CollegeGrievancesTab() {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [visibility, setVisibility] = useState<'student_visible' | 'staff_only'>('student_visible');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const list = useQuery({
    queryKey: ['college-grievances'],
    queryFn: () => api<{ grievances: GrievanceRow[] }>('/college/grievances/', { method: 'GET' }),
  });
  const detail = useQuery({
    queryKey: ['college-grievance', openId],
    queryFn: () =>
      api<{ grievance: GrievanceDetail; replies: GrievanceReply[] }>(`/college/grievances/${openId}`, { method: 'GET' }),
    enabled: Boolean(openId),
  });
  const send = useMutation({
    mutationFn: () =>
      api<{ id: string; status: string; sla_due_at: string }>(`/college/grievances/${openId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: reply, visibility }),
      }),
    onSuccess: () => {
      setReply('');
      setError('');
      setNotice('Reply sent to the student. The response deadline has been updated.');
      void qc.invalidateQueries({ queryKey: ['college-grievance', openId] });
      void qc.invalidateQueries({ queryKey: ['college-grievances'] });
    },
    onError: (e) => {
      setNotice('');
      setError(apiErrorMessage(e, 'Request failed'));
    },
  });

  const rows = list.data?.grievances ?? [];
  const g = detail.data?.grievance;
  const replies = detail.data?.replies ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F1B3D]">Academic Grievances</h2>
        <p className="text-sm text-[#475569]">Tickets students consented to share with your college.</p>
      </div>
      {list.isLoading ? (
        <p className="text-sm text-[#475569]">Loading grievances…</p>
      ) : list.isError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{apiErrorMessage(list.error, 'Request failed')}</div>
      ) : rows.length === 0 ? (
        <EmptyState title="No routed grievances" description="No student has shared a grievance with your college yet." />
      ) : (
        <Card className="overflow-hidden p-0">
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 p-3.5 sm:p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#0F1B3D]">{row.subject}</p>
                  <p className="text-xs text-[#475569]">
                    {row.student_name} · Routed {row.routed_at || '—'} · Deadline {row.sla_due_at || '—'}
                  </p>
                </div>
                {row.sla_overdue ? <StatusBadge status="overdue" /> : <StatusBadge status={row.status} />}
                <Btn
                  tone="trust"
                  variant="outline"
                  className="min-h-[40px] sm:min-h-[32px]"
                  onClick={() => {
                    setOpenId(row.id);
                    setReply('');
                    setError('');
                    setNotice('');
                  }}
                >
                  Open
                </Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {openId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" role="dialog" aria-modal="true">
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-4 shadow-xl sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#0F1B3D]">Grievance details</h3>
              <Btn tone="trust" variant="outline" className="min-h-[40px] sm:min-h-[32px]" onClick={() => setOpenId(null)}>
                Close
              </Btn>
            </div>
            {detail.isLoading ? (
              <p className="mt-4 text-sm text-[#475569]">Loading…</p>
            ) : detail.isError || !g ? (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {detail.isError ? apiErrorMessage(detail.error, 'Request failed') : 'Access denied or ticket not found.'}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl bg-slate-50 p-3.5 sm:p-4">
                  <p className="text-sm font-semibold text-[#0F1B3D]">{g.subject}</p>
                  <p className="mt-1 text-sm text-[#475569]">{g.body}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-[#475569]">
                    <div>
                      <dt className="font-semibold text-[#0F1B3D]">Student</dt>
                      <dd>{g.student_name}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[#0F1B3D]">Status</dt>
                      <dd>
                        <StatusBadge status={g.sla_overdue ? 'overdue' : g.status} />
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[#0F1B3D]">Routed</dt>
                      <dd>{g.routed_at || '—'}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-[#0F1B3D]">Response deadline</dt>
                      <dd>{g.sla_due_at || '—'}</dd>
                    </div>
                  </dl>
                  {g.has_private_evidence && (
                    <p className="mt-3 text-xs text-[#475569]">
                      This ticket includes private evidence. Do not quote or disclose it in a public reply.
                    </p>
                  )}
                  {g.resolution_note && <p className="mt-2 text-sm text-[#475569]">{g.resolution_note}</p>}
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-[#0F1B3D]">History</h4>
                  {replies.length === 0 ? (
                    <p className="mt-1 text-sm text-[#475569]">No replies yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {replies.map((r) => (
                        <li key={r.id} className="rounded-xl bg-slate-50 p-3.5 text-sm">
                          <p className="text-xs font-semibold text-[#0F1B3D]">
                            {r.author_role === 'college' ? 'College' : r.author_role} · {r.created_at}
                            {r.visibility === 'staff_only' ? ' · staff only' : ' · visible to student'}
                          </p>
                          <p className="mt-1 text-[#475569]">{r.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {g.status !== 'resolved' && g.status !== 'closed' && (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      send.mutate();
                    }}
                  >
                    <label className="block text-sm font-semibold text-[#0F1B3D]" htmlFor="college-grievance-reply">
                      Reply to student
                    </label>
                    <textarea
                      id="college-grievance-reply"
                      className="min-h-[120px] w-full rounded-xl border border-slate-200 p-3 text-sm text-[#0F1B3D] outline-none focus:border-[#0052CC]"
                      maxLength={4000}
                      placeholder="Write a meaningful reply or ask for clarification. Do not include private evidence."
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                    />
                    <label className="flex min-h-[40px] items-center gap-2 text-sm text-[#475569]">
                      <input
                        type="checkbox"
                        checked={visibility === 'staff_only'}
                        onChange={(e) => setVisibility(e.target.checked ? 'staff_only' : 'student_visible')}
                      />
                      Internal note (not shown to student)
                    </label>
                    <Btn
                      tone="trust"
                      type="submit"
                      disabled={send.isPending || reply.trim().length < 2}
                      className="min-h-[40px] sm:min-h-[32px]"
                    >
                      {send.isPending ? 'Sending…' : 'Send reply'}
                    </Btn>
                  </form>
                )}
                {notice && <p className="text-sm text-[#0A5C3D]">{notice}</p>}
                {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
