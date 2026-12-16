// features/admin/pricing-panel.tsx — V4.0 Batch 2 pricing master.
// Reads/writes GET/PUT /admin/pricing-master (system.app_config key
// `pricing_master`), audited on every save. AY 2027–2028 guide billing
// model: the pilot window and the four lead tier prices live here too, so a
// change reaches the SQL money path (crm.fn_lead_tier_price /
// crm.fn_pilot_window) without a deploy.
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
  { key: 'credit_validity_days', label: 'Credit validity (days)', hint: 'How long purchased credits stay usable (365).' },
  { key: 'guide_free_leads_per_month', label: 'Free standard leads per guide / month', hint: 'Free standard leads inside the pilot window.' },
  { key: 'pilot_months', label: 'Pilot window (months)', hint: 'Platform-wide pilot length from the start date (3).' },
];

const TIERS: { key: string; label: string; hint: string }[] = [
  { key: 'standard', label: 'Standard (₹)', hint: 'Broadcast guidance request and browsing lead.' },
  { key: 'high_intent', label: 'High-Intent (₹)', hint: 'Student started an application (apply_start).' },
  { key: 'exclusive', label: 'Exclusive (₹)', hint: 'Dedicated routing to college-authorised guides.' },
  { key: 'priority_exclusive', label: 'Priority Exclusive (₹)', hint: 'Student selected a specific guide.' },
];

export function PricingPanel() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-pricing'],
    queryFn: () => api<{ pricing: Record<string, any> }>('/admin/pricing-master'),
  });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [tiers, setTiers] = useState<Record<string, string>>({});
  const [pilotStart, setPilotStart] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!data?.pricing) return;
    const next: Record<string, string> = {};
    for (const f of FIELDS) next[f.key] = String(data.pricing[f.key] ?? '');
    setDraft(next);
    setPilotStart(String(data.pricing.pilot_start_date ?? ''));
    const stored = data.pricing.lead_credit_tiers || {};
    const tierNext: Record<string, string> = {};
    for (const t of TIERS) tierNext[t.key] = String(stored[t.key] ?? '');
    setTiers(tierNext);
  }, [data]);

  const save = async () => {
    setMsg('');
    const body: Record<string, unknown> = {};
    for (const f of FIELDS) {
      const n = Number(draft[f.key]);
      if (!Number.isFinite(n) || n < 0) {
        setMsg(`${f.label} must be zero or more.`);
        return;
      }
      body[f.key] = n;
    }
    if (pilotStart !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(pilotStart)) {
      setMsg('Pilot start date must be YYYY-MM-DD, or empty to turn the pilot off.');
      return;
    }
    body.pilot_start_date = pilotStart;
    const tierBody: Record<string, number> = {};
    for (const t of TIERS) {
      const n = Number(tiers[t.key]);
      if (!Number.isFinite(n) || n < 0) {
        setMsg(`${t.label} must be zero or more.`);
        return;
      }
      tierBody[t.key] = n;
    }
    body.lead_credit_tiers = tierBody;
    try {
      await api('/admin/pricing-master', { method: 'PUT', body: JSON.stringify(body) });
      setMsg('Saved. Existing leads keep the price they were stamped with.');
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
      <div className="grid gap-1 rounded-2xl border p-3 sm:grid-cols-[1fr_140px]" style={{ borderColor: C.border }}>
        <div>
          <p className="text-sm font-semibold" style={{ color: T.trust }}>Pilot start date</p>
          <p className="text-[11px]" style={{ color: C.faint }}>
            Platform-wide pilot begins here. Empty turns the pilot off (every standard lead is priced).
          </p>
        </div>
        <input
          type="date"
          className="rounded-xl border px-3 py-2 text-sm"
          style={{ borderColor: C.border, color: T.trust }}
          value={pilotStart}
          onChange={(e) => setPilotStart(e.target.value)}
        />
      </div>
      <h3 className="pt-2 text-sm font-bold uppercase tracking-wide" style={{ color: T.trust }}>
        Lead tier prices
      </h3>
      <p className="text-[11px]" style={{ color: C.faint }}>
        1 Credit = ₹1. A lead is stamped with its tier price when it is announced.
      </p>
      {TIERS.map((t) => (
        <div key={t.key} className="grid gap-1 rounded-2xl border p-3 sm:grid-cols-[1fr_140px]" style={{ borderColor: C.border }}>
          <div>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{t.label}</p>
            <p className="text-[11px]" style={{ color: C.faint }}>{t.hint}</p>
          </div>
          <input
            className="rounded-xl border px-3 py-2 text-sm"
            style={{ borderColor: C.border, color: T.trust }}
            inputMode="numeric"
            value={tiers[t.key] ?? ''}
            onChange={(e) => setTiers((v) => ({ ...v, [t.key]: e.target.value }))}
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
