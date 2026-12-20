// features/admin/partner-contracts-panel.tsx — Founding 100 contract terms
// (AY 2027–28, migration 119).
//
// "Existing Founding 100 partners retain their agreed contractual benefits":
// one college partner's agreed money terms live in
// catalog.college_contract_terms and every college-aware money reader
// resolves the contract first, pricing_master second. A blank field here means
// "use the platform price" — it is stored as SQL NULL, never as 0.
//
// Reads GET /admin/partner-contracts (admin/support); writes and clears
// PUT/DELETE /admin/partner-contracts/{collegeId} (super admin, audited).
'use client';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { Btn, Field, Modal, TInput, TSelect } from '@/components/ui';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAdminColleges } from './hooks';

interface ContractTerms {
  college_id: string;
  college_name: string;
  contract_ref: string;
  application_service_charge: number | null;
  confirmed_admission_charge: number | null;
  min_credit_purchase: number | null;
  ad_click_prices?: Record<string, number>;
  settlement_days?: Record<string, number>;
  effective_from: string;
  effective_to?: string;
  note?: string;
  active: boolean;
  updated_at?: string;
}

const AD_PLACEMENTS: { key: string; label: string }[] = [
  { key: 'sponsored_search', label: 'Sponsored search' },
  { key: 'course_promotion', label: 'Course promotion' },
  { key: 'regional_promotion', label: 'Regional promotion' },
  { key: 'homepage_featured', label: 'Homepage featured' },
  { key: 'premium_homepage_banner', label: 'Premium homepage banner' },
];

const SETTLEMENT: { key: string; label: string }[] = [
  { key: 'application', label: 'Application fee (days)' },
  { key: 'admission', label: 'Admission payment (days)' },
];

interface Draft {
  collegeId: string;
  ref: string;
  appCharge: string;
  admCharge: string;
  minPurchase: string;
  prices: Record<string, string>;
  days: Record<string, string>;
  from: string;
  to: string;
  note: string;
}

function emptyDraft(collegeId = ''): Draft {
  return {
    collegeId,
    ref: 'FOUNDING-100',
    appCharge: '',
    admCharge: '',
    minPurchase: '',
    prices: {},
    days: {},
    from: '',
    to: '',
    note: '',
  };
}

function draftFromContract(c: ContractTerms): Draft {
  const prices: Record<string, string> = {};
  for (const p of AD_PLACEMENTS) {
    const v = c.ad_click_prices?.[p.key];
    if (typeof v === 'number') prices[p.key] = String(v);
  }
  const days: Record<string, string> = {};
  for (const d of SETTLEMENT) {
    const v = c.settlement_days?.[d.key];
    if (typeof v === 'number') days[d.key] = String(v);
  }
  return {
    collegeId: c.college_id,
    ref: c.contract_ref,
    appCharge: c.application_service_charge == null ? '' : String(c.application_service_charge),
    admCharge: c.confirmed_admission_charge == null ? '' : String(c.confirmed_admission_charge),
    minPurchase: c.min_credit_purchase == null ? '' : String(c.min_credit_purchase),
    prices,
    days,
    from: c.effective_from,
    to: c.effective_to ?? '',
    note: c.note ?? '',
  };
}

// optionalNumber turns a blank field into SQL NULL ("use the platform
// price") and rejects anything that is not a non-negative whole number.
function optionalNumber(raw: string): { value: number | null; problem?: string } {
  const s = raw.trim();
  if (s === '') return { value: null };
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    return { value: null, problem: 'must be zero or more' };
  }
  return { value: n };
}

export function PartnerContractsPanel() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery<{ contracts: ContractTerms[] }>({
    queryKey: ['admin-partner-contracts'],
    queryFn: () => api('/admin/partner-contracts'),
  });
  const colleges = useAdminColleges();
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [clearTarget, setClearTarget] = useState<ContractTerms | null>(null);

  const rows = data?.contracts ?? [];
  const collegeOptions = useMemo(
    () => (colleges.data?.colleges ?? []).map((c) => ({ id: c.id, name: c.name })),
    [colleges.data],
  );

  useEffect(() => {
    const first = rows[0];
    if (first && !draft.collegeId) setDraft(draftFromContract(first));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setMsg('');
    setDraft((d) => ({ ...d, [key]: value }));
  };

  async function save() {
    if (!draft.collegeId) {
      setMsg('Choose the college partner this contract belongs to.');
      return;
    }
    const appCharge = optionalNumber(draft.appCharge);
    const admCharge = optionalNumber(draft.admCharge);
    const minPurchase = optionalNumber(draft.minPurchase);
    const bad = appCharge.problem || admCharge.problem || minPurchase.problem;
    if (bad) {
      setMsg(`Charges ${bad}. Leave a field blank to use the platform price.`);
      return;
    }
    const prices: Record<string, number> = {};
    for (const p of AD_PLACEMENTS) {
      const parsed = optionalNumber(draft.prices[p.key] ?? '');
      if (parsed.problem) {
        setMsg(`${p.label} click price must be zero or more.`);
        return;
      }
      if (parsed.value !== null) prices[p.key] = parsed.value;
    }
    const days: Record<string, number> = {};
    for (const d of SETTLEMENT) {
      const parsed = optionalNumber(draft.days[d.key] ?? '');
      if (parsed.problem) {
        setMsg(`${d.label} must be zero or more.`);
        return;
      }
      if (parsed.value !== null) days[d.key] = parsed.value;
    }
    if (draft.to !== '' && /^\d{4}-\d{2}-\d{2}$/.test(draft.to) === false) {
      setMsg('Effective to must be YYYY-MM-DD or empty.');
      return;
    }
    if (draft.from !== '' && /^\d{4}-\d{2}-\d{2}$/.test(draft.from) === false) {
      setMsg('Effective from must be YYYY-MM-DD or empty for today.');
      return;
    }
    const body = {
      contract_ref: draft.ref,
      application_service_charge: appCharge.value,
      confirmed_admission_charge: admCharge.value,
      min_credit_purchase: minPurchase.value,
      ad_click_prices: prices,
      settlement_days: days,
      effective_from: draft.from,
      effective_to: draft.to,
      note: draft.note,
    };
    setSaving(true);
    try {
      const res = await api<{ message: string }>(`/admin/partner-contracts/${draft.collegeId}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      setMsg(res.message || 'Contract terms saved.');
      await qc.invalidateQueries({ queryKey: ['admin-partner-contracts'] });
    } catch (e) {
      setMsg(apiErrorMessage(e, 'Could not save contract terms.'));
    } finally {
      setSaving(false);
    }
  }

  async function clear(collegeId: string) {
    setSaving(true);
    try {
      const res = await api<{ message: string }>(`/admin/partner-contracts/${collegeId}`, {
        method: 'DELETE',
      });
      setMsg(res.message || 'Contract terms cleared.');
      setDraft(emptyDraft());
      await qc.invalidateQueries({ queryKey: ['admin-partner-contracts'] });
    } catch (e) {
      setMsg(apiErrorMessage(e, 'Could not clear contract terms.'));
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) return <StudentSkeleton />;

  return (
    <div className="space-y-4">
      <StudentCard className="space-y-3">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
          Founding 100 contract terms
        </h2>
        <p className="text-sm" style={{ color: C.body }}>
          A Founding 100 college partner keeps the money terms it agreed. Every college-aware
          reader resolves the contract first and the platform pricing master second, so a blank
          field here means the platform price. A contract changes only the NEXT transaction —
          leads, campaigns, payments and earnings already stamped keep their price.
        </p>
        {error ? (
          <StudentInlineError>
            {error instanceof Error ? error.message : 'Unable to load contract terms.'}
          </StudentInlineError>
        ) : rows.length === 0 ? (
          <p className="text-sm" style={{ color: C.body }}>
            No contract terms recorded yet — every college is on the platform price.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((c) => (
              <div
                key={c.college_id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-3"
                style={{ borderColor: C.border }}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold" style={{ color: T.trust }}>
                    {c.college_name || c.college_id}
                  </p>
                  <p className="text-[11px]" style={{ color: C.faint }}>
                    {c.contract_ref} · {c.effective_from} → {c.effective_to || 'open'}
                    {c.application_service_charge != null
                      ? ` · application ₹${c.application_service_charge}`
                      : ' · application: platform'}
                    {c.confirmed_admission_charge != null
                      ? ` · admission ₹${c.confirmed_admission_charge}`
                      : ' · admission: platform'}
                  </p>
                  {c.note ? (
                    <p className="mt-1 text-[11px]" style={{ color: C.body }}>{c.note}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StudentBadge variant={c.active ? 'success' : 'info'}>
                    {c.active ? 'Active' : 'Outside window'}
                  </StudentBadge>
                  <Btn size="sm" variant="outline" onClick={() => setDraft(draftFromContract(c))}>
                    Edit
                  </Btn>
                  <Btn size="sm" variant="outline" tone="danger" onClick={() => setClearTarget(c)}>
                    Clear
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </StudentCard>

      <StudentCard className="space-y-3">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: T.trust }}>
          Edit a contract
        </h3>
        <Field label="College partner" required>
          <TSelect
            value={draft.collegeId}
            onChange={(event) => set('collegeId', event.target.value)}
          >
            <option value="">Choose a college…</option>
            {collegeOptions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </TSelect>
        </Field>
        <Field label="Contract reference">
          <TInput
            value={draft.ref}
            onChange={(event) => set('ref', event.target.value)}
            placeholder="FOUNDING-100"
            maxLength={60}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Application service charge (₹)" hint="Blank = platform price">
            <TInput
              inputMode="numeric"
              value={draft.appCharge}
              onChange={(event) => set('appCharge', event.target.value)}
            />
          </Field>
          <Field label="Confirmed admission charge (₹)" hint="Blank = platform price">
            <TInput
              inputMode="numeric"
              value={draft.admCharge}
              onChange={(event) => set('admCharge', event.target.value)}
            />
          </Field>
          <Field label="Minimum credit purchase (₹)" hint="Blank = platform floor">
            <TInput
              inputMode="numeric"
              value={draft.minPurchase}
              onChange={(event) => set('minPurchase', event.target.value)}
            />
          </Field>
        </div>
        <p className="text-[11px]" style={{ color: C.faint }}>
          Click price card (₹ / click). Leave a placement blank to use the platform price.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {AD_PLACEMENTS.map((p) => (
            <Field key={p.key} label={p.label}>
              <TInput
                inputMode="numeric"
                value={draft.prices[p.key] ?? ''}
                onChange={(event) =>
                  set('prices', { ...draft.prices, [p.key]: event.target.value })
                }
              />
            </Field>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {SETTLEMENT.map((d) => (
            <Field key={d.key} label={d.label} hint="Blank = platform window">
              <TInput
                inputMode="numeric"
                value={draft.days[d.key] ?? ''}
                onChange={(event) => set('days', { ...draft.days, [d.key]: event.target.value })}
              />
            </Field>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Effective from" hint="Blank = today">
            <TInput
              type="date"
              value={draft.from}
              onChange={(event) => set('from', event.target.value)}
            />
          </Field>
          <Field label="Effective to" hint="Blank = open-ended">
            <TInput
              type="date"
              value={draft.to}
              onChange={(event) => set('to', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Note" hint="Internal — what was agreed and when">
          <TInput
            value={draft.note}
            onChange={(event) => set('note', event.target.value)}
            maxLength={500}
          />
        </Field>
        <div className="flex items-center gap-3">
          <Btn size="sm" tone="action" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save contract'}
          </Btn>
          {msg && <p className="text-sm" style={{ color: C.body }}>{msg}</p>}
        </div>
      </StudentCard>

      <Modal
        open={clearTarget !== null}
        onClose={() => setClearTarget(null)}
        title="Clear contract terms?"
        wide
      >
        <p className="text-sm" style={{ color: C.body }}>
          {clearTarget?.college_name || clearTarget?.college_id} falls back to the platform
          pricing master from the next transaction. Prices already stamped stay as they are.
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Btn size="sm" variant="outline" onClick={() => setClearTarget(null)}>Keep contract</Btn>
          <Btn
            size="sm"
            tone="danger"
            disabled={saving}
            onClick={() => {
              if (!clearTarget) return;
              const id = clearTarget.college_id;
              setClearTarget(null);
              void clear(id);
            }}
          >
            Clear contract
          </Btn>
        </div>
      </Modal>
    </div>
  );
}
