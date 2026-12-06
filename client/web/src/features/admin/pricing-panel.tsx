// features/admin/pricing-panel.tsx — V4.0 Batch 2 pricing master.
// Reads/writes GET/PUT /admin/pricing-master (system.app_config key
// `pricing_master`), audited on every save.
'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { Btn } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, apiErrorMessage } from '@/lib/api-client';

const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: 'student_platform_fee', label: 'Student platform fee (₹)', hint: 'Flat fee charged per student platform use.' },
  { key: 'guidance_fee_to_student', label: 'Guidance fee to student (₹)', hint: 'Always 0 — guidance is free to students.' },
  { key: 'cancellation_refund_pct', label: 'Cancellation refund (%)', hint: 'Flat refund percentage on cancellation.' },
  { key: 'credit_validity_days', label: 'Credit validity (days)', hint: 'How long a purchased credit stays usable.' },
  { key: 'guide_free_leads_per_month', label: 'Free leads per guide / month', hint: 'Leads before per-lead credit pricing starts.' },
];

export function PricingPanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-pricing'],
    queryFn: () => api<{ pricing: Record<string, any> }>('/admin/pricing-master'),
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!data?.pricing) return;
    const next: Record<string, string> = {};
    for (const f of FIELDS) next[f.key] = String(data.pricing[f.key] ?? '');
    setDraft(next);
  }, [data]);

  const save = async () => {
    setMsg('');
    const body: Record<string, number> = {};
    for (const f of FIELDS) {
      const n = Number(draft[f.key]);
      if (!Number.isFinite(n) || n < 0) {
        setMsg(`${f.label} must be zero or more.`);
        return;
      }
      body[f.key] = n;
    }
    try {
      await api('/admin/pricing-master', { method: 'PUT', body: JSON.stringify(body) });
      setMsg('Saved. Existing admissions keep the fee they were charged.');
      await qc.invalidateQueries({ queryKey: ['admin-pricing'] });
    } catch (e) {
      setMsg(apiErrorMessage(e, 'Could not save pricing.'));
    }
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Pricing master</h2>
      <p className="text-sm" style={{ color: C.body }}>
        One money rulebook for the platform. A change applies to new transactions only;
        every save is written to the audit log.
      </p>
      {FIELDS.map((f) => (
        <div key={f.key} className="grid gap-1 rounded-2xl border p-3 sm:grid-cols-[1fr_140px]" style={{ borderColor: C.border }}>
          <div>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{f.label}</p>
            <p className="text-[11px]" style={{ color: C.faint }}>{f.hint}</p>
          </div>
          <input
            className="rounded-xl border px-3 py-2 text-sm"
            style={{ borderColor: C.border, color: T.trust }}
            inputMode="numeric"
            value={draft[f.key] ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Btn size="sm" onClick={save}>Save pricing</Btn>
        {msg && <p className="text-sm" style={{ color: C.body }}>{msg}</p>}
      </div>
    </StudentCard>
  );
}
