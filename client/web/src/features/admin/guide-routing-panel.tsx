// features/admin/guide-routing-panel.tsx — V4.0 Batch 3 dedicated-guide
// routing. A rule points a college (or a state) at one guide; rules are
// deactivated, never deleted.
'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, apiErrorMessage } from '@/lib/api-client';

export function GuideRoutingPanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-guide-routing'],
    queryFn: () => api<{ rules: any[] }>('/admin/guide-routing'),
  });
  const rules = data?.rules ?? [];
  const [guideEmail, setGuideEmail] = useState('');
  const [state, setState] = useState('');
  const [msg, setMsg] = useState('');

  const add = async () => {
    setMsg('');
    try {
      await api('/admin/guide-routing', {
        method: 'POST',
        body: JSON.stringify({ guide_email: guideEmail, state }),
      });
      setGuideEmail('');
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
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Dedicated-guide routing</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Route a state to a Dedicated Guide. Unrouted leads stay on the open marketplace.
      </p>
      <div className="flex flex-wrap gap-2">
        <TInput placeholder="Guide email" value={guideEmail} onChange={(e) => setGuideEmail(e.target.value)} />
        <TInput placeholder="State (e.g. Tamil Nadu)" value={state} onChange={(e) => setState(e.target.value)} />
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
