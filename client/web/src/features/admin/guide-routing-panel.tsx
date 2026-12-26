// features/admin/guide-routing-panel.tsx — V4.0 Batch 3 dedicated-guide
// routing. A rule points a college (or a state) at one guide; rules are
// deactivated, never deleted.
'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput, SearchSelect } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAdminColleges } from './hooks';

function ConsentedLeadsPanel() {
  const qc = useQueryClient();
  const leads = useQuery({ queryKey: ['admin-routing-leads'], queryFn: () => api<{ leads: any[] }>('/admin/guide-routing/leads') });
  const { data: collegesData } = useAdminColleges();
  const [kind, setKind] = useState<'guide' | 'college'>('college');
  const [recipientId, setRecipientId] = useState('');
  const [msg, setMsg] = useState('');
  const match = async (requestId: string, exclusive: boolean) => {
    setMsg('');
    try {
      await api('/admin/guide-routing/matches', {
        method: 'POST',
        body: JSON.stringify({ request_id: requestId, recipient_kind: kind, recipient_id: recipientId, exclusive }),
      });
      setRecipientId('');
      await qc.invalidateQueries({ queryKey: ['admin-routing-leads'] });
    } catch (e) {
      setMsg(apiErrorMessage(e, 'Could not match the lead.'));
    }
  };
  const rows = leads.data?.leads ?? [];
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Consented leads</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <SearchSelect
          value={kind}
          placeholder="Recipient kind"
          options={[{ value: 'college', label: 'College' }, { value: 'guide', label: 'Guide' }]}
          onChange={(v) => { setKind(v as 'guide' | 'college'); setRecipientId(''); }}
        />
        {kind === 'college' ? (
          <SearchSelect
            value={recipientId}
            placeholder="Select college"
            options={(collegesData?.colleges ?? []).map((c: any) => ({ value: c.id, label: c.name }))}
            onChange={setRecipientId}
          />
        ) : (
          <TInput placeholder="Guide user id" value={recipientId} onChange={(e) => setRecipientId(e.target.value)} />
        )}
      </div>
      {msg && <p className="text-sm" style={{ color: C.danger }}>{msg}</p>}
      {rows.length === 0 ? (
        <EmptyState title="No consented leads" description="Leads with recorded consent appear here." />
      ) : rows.map((l) => (
        <div key={l.request_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{l.student_name} · {l.college_name || 'Any college'}</p>
            <p className="text-xs text-slate-600">{l.status} · {l.created_at}</p>
          </div>
          {l.matched ? (
            <span className="text-xs font-semibold text-[#0A5C3D]">Matched</span>
          ) : (
            <div className="flex gap-2">
              <Btn size="sm" className="min-h-[40px] sm:min-h-[32px]" disabled={!recipientId} onClick={() => match(l.request_id, false)}>Match</Btn>
              <Btn size="sm" variant="outline" className="min-h-[40px] sm:min-h-[32px]" disabled={!recipientId} onClick={() => match(l.request_id, true)}>Exclusive</Btn>
            </div>
          )}
        </div>
      ))}
    </StudentCard>
  );
}

export function GuideRoutingPanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-guide-routing'],
    queryFn: () => api<{ rules: any[] }>('/admin/guide-routing'),
  });
  const { data: collegesData } = useAdminColleges();
  const colleges = collegesData?.colleges ?? [];
  const rules = data?.rules ?? [];
  const [guideEmail, setGuideEmail] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [state, setState] = useState('');
  const [msg, setMsg] = useState('');

  const add = async () => {
    setMsg('');
    try {
      await api('/admin/guide-routing', {
        method: 'POST',
        body: JSON.stringify({ guide_email: guideEmail, college_id: collegeId, state }),
      });
      setGuideEmail('');
      setCollegeId('');
      setState('');
      await qc.invalidateQueries({ queryKey: ['admin-guide-routing'] });
    } catch (e) {
      setMsg(apiErrorMessage(e, 'Could not save the rule.'));
    }
  };

  const deactivate = async (id: string) => {
    await api(`/admin/guide-routing/${id}`, { method: 'DELETE' });
    await qc.invalidateQueries({ queryKey: ['admin-guide-routing'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <div className="space-y-4">
    <ConsentedLeadsPanel />
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Routing Rules</h2>
      <div className="flex flex-wrap gap-2">
        <TInput size="sm" className="!w-auto flex-1" placeholder="Guide email" value={guideEmail} onChange={(e) => setGuideEmail(e.target.value)} />
        <div className="min-w-0 flex-1">
          <SearchSelect
            value={collegeId}
            placeholder="Any college"
            options={[{ value: '', label: 'Any college' }, ...colleges.map((c) => ({ value: c.id, label: c.name }))]}
            onChange={(v) => { setCollegeId(v); if (v) setState(''); }}
          />
        </div>
        <TInput size="sm" className="!w-auto flex-1" placeholder="State" value={state} disabled={!!collegeId} onChange={(e) => setState(e.target.value)} />
        <Btn size="sm" onClick={add}>Add rule</Btn>
      </div>
      {msg && <p className="text-sm" style={{ color: C.danger }}>{msg}</p>}
      {rules.length === 0 ? (
        <EmptyState title="No routing rules" description="Every lead is broadcast to all guides." />
      ) : (
        rules.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>
              {r.guide_email} → {r.college_name || r.state}
            </p>
            <div className="flex items-center gap-2">
              <span className="text-[11px]" style={{ color: C.faint }}>{r.active ? 'Active' : 'Inactive'}</span>
              {r.active && <Btn size="sm" tone="danger" onClick={() => deactivate(r.id)}>Deactivate</Btn>}
            </div>
          </div>
        ))
      )}
    </StudentCard>
    </div>
  );
}
