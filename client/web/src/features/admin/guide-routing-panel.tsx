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
  );
}
