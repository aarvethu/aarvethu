'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Policy = {
  id: number;
  policy_key: string;
  version: number;
  due_hours: number;
  working_days: number[];
  workday_start: string;
  workday_end: string;
  timezone: string;
  effective_from: string;
  status: string;
  activated_at: string;
};

type RemedyPolicy = {
  id: number;
  breach_code: string;
  remedy_type: string;
  amount_credits: number;
  amount_inr: number;
  financial_authorisation_ref: string;
  status: string;
  updated_at: string;
};

type Breach = {
  id: string;
  status: string;
  task_type: string;
  finding: string;
  due_at: string;
  overdue: boolean;
  remedy_action: string;
  remedy_note: string;
  remedy_credits: number;
  authorisation_ref: string;
};

const POLICY_KEYS = [
  { value: 'college_decision', label: 'College decision' },
  { value: 'college_confirmation', label: 'College confirmation' },
  { value: 'guide_ack', label: 'Guide acknowledgement' },
  { value: 'guide_counselling', label: 'Guide counselling' },
  { value: 'college_grievance_reply', label: 'College grievance reply' },
];

const SELECT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] outline-none focus:border-[#0052CC] sm:min-h-[32px]';

export function AdminSlaConfigPanel() {
  const qc = useQueryClient();
  const [key, setKey] = useState('college_decision');
  const [dueHours, setDueHours] = useState('48');
  const [workingDays, setWorkingDays] = useState('1,2,3,4,5');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [remedy, setRemedy] = useState({
    breach_code: 'default',
    remedy_type: 'apology',
    amount_credits: '0',
    financial_authorisation_ref: '',
  });

  const policies = useQuery({
    queryKey: ['admin-sla-policies'],
    queryFn: () => api<{ policies: Policy[] }>('/admin/sla/policies'),
  });
  const remedyPolicies = useQuery({
    queryKey: ['admin-sla-remedy-policies'],
    queryFn: () => api<{ remedy_policies: RemedyPolicy[] }>('/admin/sla/remedy-policies'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-sla-policies'] });
    void qc.invalidateQueries({ queryKey: ['admin-sla-remedy-policies'] });
  };

  const create = useMutation({
    mutationFn: () => {
      const days = workingDays
        .split(',')
        .map((d) => Number(d.trim()))
        .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
      return api<{ id: number }>('/admin/sla/policies', {
        method: 'POST',
        body: JSON.stringify({ policy_key: key, due_hours: Number(dueHours), working_days: days }),
      });
    },
    onSuccess: () => {
      setError('');
      setMessage('Draft saved. Activate it so new tasks use this version; old tasks keep their deadline.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not save the policy'));
    },
  });
  const activate = useMutation({
    mutationFn: (id: number) => api(`/admin/sla/policies/${id}/activate`, { method: 'POST' }),
    onSuccess: () => {
      setError('');
      setMessage('Policy version activated.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not activate the policy'));
    },
  });
  const saveRemedy = useMutation({
    mutationFn: () =>
      api('/admin/sla/remedy-policies', {
        method: 'PUT',
        body: JSON.stringify({
          breach_code: remedy.breach_code || 'default',
          remedy_type: remedy.remedy_type,
          amount_credits: Number(remedy.amount_credits) || 0,
          amount_inr: 0,
          financial_authorisation_ref: remedy.financial_authorisation_ref,
          status: 'active',
        }),
      }),
    onSuccess: () => {
      setError('');
      setMessage('Remedy policy saved.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not save the remedy policy'));
    },
  });

  const rows = policies.data?.policies ?? [];
  const remedyRows = remedyPolicies.data?.remedy_policies ?? [];

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-2xl font-semibold text-[#0F1B3D]">SLA settings</h2>
        <p className="text-sm text-[#475569]">Versioned response deadlines per service event.</p>
        {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Event</span>
            <select className={SELECT_CLS} value={key} onChange={(e) => setKey(e.target.value)}>
              {POLICY_KEYS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Due hours</span>
            <TInput type="number" min={1} max={2160} value={dueHours} onChange={(e: any) => setDueHours(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="font-semibold text-[#0F1B3D]">Working days (ISO 1-7, comma separated)</span>
            <TInput value={workingDays} onChange={(e: any) => setWorkingDays(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn onClick={() => create.mutate()} disabled={create.isPending}>
            Save draft
          </Btn>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No SLA policies" description="Save a draft policy for each service event." />
        ) : (
          <div className="space-y-2">
            {rows.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F1B3D]">
                    {p.policy_key} · v{p.version} · {p.due_hours}h
                  </p>
                  <p className="text-xs text-[#475569]">
                    Days {p.working_days?.join(', ')} · {p.workday_start}-{p.workday_end} {p.timezone}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={p.status} />
                  {p.status === 'draft' && (
                    <Btn size="sm" variant="outline" onClick={() => activate.mutate(p.id)} disabled={activate.isPending}>
                      Activate
                    </Btn>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h3 className="text-lg font-semibold text-[#0F1B3D]">Remedy policy</h3>
        <p className="text-sm text-[#475569]">A remedy needs an active policy and a financial authorisation reference.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Remedy type</span>
            <select
              className={SELECT_CLS}
              value={remedy.remedy_type}
              onChange={(e) => setRemedy((r) => ({ ...r, remedy_type: e.target.value }))}
            >
              <option value="apology">Apology</option>
              <option value="credit_compensation">Credit compensation</option>
              <option value="refund">Refund</option>
              <option value="waiver">Waiver</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Credits</span>
            <TInput
              type="number"
              min={0}
              value={remedy.amount_credits}
              onChange={(e: any) => setRemedy((r) => ({ ...r, amount_credits: e.target.value }))}
            />
          </label>
          <label className="space-y-1 text-sm md:col-span-2">
            <span className="font-semibold text-[#0F1B3D]">Financial authorisation reference</span>
            <TInput
              value={remedy.financial_authorisation_ref}
              onChange={(e: any) => setRemedy((r) => ({ ...r, financial_authorisation_ref: e.target.value }))}
              placeholder="e.g. FIN-2026-001"
            />
          </label>
        </div>
        <Btn onClick={() => saveRemedy.mutate()} disabled={saveRemedy.isPending}>
          Save remedy policy
        </Btn>
        {remedyRows.length > 0 && (
          <div className="space-y-2">
            {remedyRows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F1B3D]">
                    {r.remedy_type} · {r.amount_credits} credits
                  </p>
                  <p className="text-xs text-[#475569]">
                    Authorisation: {r.financial_authorisation_ref || 'not recorded'}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function AdminSlaAppealsPanel() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['admin-sla-breaches'],
    queryFn: () => api<{ breaches: Breach[] }>('/admin/sla/breaches'),
  });
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'decline' }) =>
      api(`/admin/sla/breaches/${id}/remedy`, {
        method: 'POST',
        body: JSON.stringify({ action, note: notes[id] ?? '' }),
      }),
    onSuccess: () => {
      setError('');
      setMessage('Remedy decision recorded and parties notified.');
      void qc.invalidateQueries({ queryKey: ['admin-sla-breaches'] });
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not record the remedy decision'));
    },
  });

  const rows = list.data?.breaches ?? [];
  const pending = rows.filter((b) => b.status === 'finding_submitted');

  return (
    <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
      <h2 className="text-2xl font-semibold text-[#0F1B3D]">SLA appeals</h2>
      <p className="text-sm text-[#475569]">Support findings awaiting an approved remedy decision.</p>
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {pending.length === 0 ? (
        <EmptyState title="No appeals awaiting decision" description="Verified findings with evidence appear here." />
      ) : (
        <div className="space-y-3">
          {pending.map((b) => (
            <div key={b.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F1B3D]">
                  {b.task_type} · due {b.due_at || '—'}
                </p>
                <StatusBadge status={b.status} />
              </div>
              <p className="text-sm text-[#475569]">{b.finding}</p>
              <TInput
                value={notes[b.id] ?? ''}
                onChange={(e: any) => setNotes((n) => ({ ...n, [b.id]: e.target.value }))}
                placeholder="Decision note"
              />
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" onClick={() => decide.mutate({ id: b.id, action: 'approve' })} disabled={decide.isPending}>
                  Approve remedy
                </Btn>
                <Btn
                  size="sm"
                  variant="outline"
                  onClick={() => decide.mutate({ id: b.id, action: 'decline' })}
                  disabled={decide.isPending}
                >
                  Decline
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
