// features/admin/trust-panel.tsx — Super-Admin Trust & Payouts console.
// Edits the data-driven AARVETHU Score configuration (penalty/bonus weights,
// cycle, support contact, payout cycle, growth levels) via PUT /admin/trust-rules
// and settles pending college payouts via POST /admin/payouts/{id}/settle.
'use client';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Btn, Card, Field, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { fmtDateShort } from '@/lib/admissions-constants';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from './help-content';
import { useApprovePayout, usePayouts, useSettlePayout, useTrustRules, useUpdateTrustRules } from './hooks';

interface PenaltyRule {
  points: number;
  warn_hours?: number;
  deduct_hours?: number;
  repeat_days?: number;
  weekly_cap?: number;
  sla_hours?: number;
  warn_threshold?: number;
  suspend_threshold?: number;
  expiry_days: number;
}
interface EarnRule { points: number; cap: number; expiry_days: number }
interface BonusConfig {
  sla_compliance_weight: number;
  admission_conversion_weight: number;
  lead_engagement_weight: number;
  low_cancellations_weight: number;
  profile_engagement_weight: number;
  student_feedback_weight: number;
  profile_completeness_weight: number;
  seat_update_streak: EarnRule;
  sla_fast_response: EarnRule;
  admission_secured: EarnRule;
}
interface CycleConfig { month: number; day: number }
interface SupportContact { email: string; phone: string }
interface PayoutConfig { days: number }

const PENALTY_LABELS: Record<string, string> = {
  seat_update_stale: 'Stale seat update',
  sla_breach: 'SLA breach',
  paid_application_rejected: 'Paid application rejected',
  admission_cancelled: 'Admission cancelled',
};

function Num({
  label,
  value,
  onChange,
  hint,
  info,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: string;
  info?: ReactNode;
}) {
  return (
    <div>
      <Field label={label} info={info}>
        <TInput
          type="number"
          inputMode="numeric"
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        />
      </Field>
      {hint && <p className="mt-1 text-[10px] text-lumina-muted-foreground">{hint}</p>}
    </div>
  );
}

export function TrustPanel() {
  const { notify } = useToast();
  const rules = useTrustRules();
  const save = useUpdateTrustRules();
  const payouts = usePayouts();
  const settle = useSettlePayout();
  const approve = useApprovePayout();

  const [penalties, setPenalties] = useState<Record<string, PenaltyRule>>({});
  const [bonuses, setBonuses] = useState<BonusConfig | null>(null);
  const [cycle, setCycle] = useState<CycleConfig>({ month: 1, day: 1 });
  const [support, setSupport] = useState<SupportContact>({ email: '', phone: '' });
  const [payout, setPayout] = useState<PayoutConfig>({ days: 7 });

  useEffect(() => {
    const r = rules.data?.rules;
    if (!r) return;
    if (r.score_penalty_config) setPenalties(r.score_penalty_config as Record<string, PenaltyRule>);
    if (r.score_bonus_config) setBonuses(r.score_bonus_config as BonusConfig);
    if (r.score_cycle_reset) setCycle(r.score_cycle_reset as CycleConfig);
    if (r.support_contact) setSupport(r.support_contact as SupportContact);
    if (r.payout_cycle) setPayout(r.payout_cycle as PayoutConfig);
  }, [rules.data]);

  if (rules.isLoading) {
    return (
      <div className="space-y-4">
        <StudentSkeleton className="h-40 rounded-[32px]" />
        <StudentSkeleton className="h-64 rounded-[32px]" />
      </div>
    );
  }
  if (rules.error) {
    return <StudentInlineError>{rules.error instanceof Error ? rules.error.message : 'Unable to load trust rules.'}</StudentInlineError>;
  }

  function updatePenalty(key: string, patch: Partial<PenaltyRule>) {
    setPenalties((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }
  function updateBonus(patch: Partial<BonusConfig>) {
    setBonuses((prev) => (prev ? { ...prev, ...patch } : prev));
  }
  function updateEarn(key: keyof Pick<BonusConfig, 'seat_update_streak' | 'sla_fast_response' | 'admission_secured'>, patch: Partial<EarnRule>) {
    setBonuses((prev) => (prev ? { ...prev, [key]: { ...prev[key], ...patch } } : prev));
  }

  function saveAll() {
    save.mutate(
      {
        score_penalty_config: penalties,
        score_bonus_config: bonuses,
        score_cycle_reset: cycle,
        support_contact: support,
        payout_cycle: payout,
      },
      {
        onSuccess: () => notify('Trust rules updated.'),
      },
    );
  }

  const pending = (payouts.data?.payouts ?? []).filter((p) => p.status === 'pending');

  // Live preview — a college at the full reward base with one SLA breach and
  // one cancellation, scored under the rules currently in the form.
  const baseMax = bonuses
    ? bonuses.sla_compliance_weight +
      bonuses.admission_conversion_weight +
      bonuses.lead_engagement_weight +
      bonuses.low_cancellations_weight +
      bonuses.profile_engagement_weight +
      bonuses.student_feedback_weight +
      bonuses.profile_completeness_weight
    : 100;
  const exampleDeduction = (penalties.sla_breach?.points || 0) + (penalties.admission_cancelled?.points || 0);
  const previewScore = Math.max(0, Math.min(100, baseMax - exampleDeduction));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Scoring configuration</p>
          <div className="mt-1 flex items-center gap-2">
            <h2 className="type-h2 text-lumina-foreground">Trust &amp; Payouts</h2>
            <InfoButton entry={ADMIN_HELP['trust.page']} variant="modal" />
          </div>
        </div>
        <Btn className="!text-xs" disabled={save.isPending} onClick={saveAll}>
          {save.isPending ? 'Saving…' : 'Save all rules'}
        </Btn>
      </div>

      {save.error && (
        <StudentInlineError>{save.error instanceof Error ? save.error.message : 'Rules could not be saved.'}</StudentInlineError>
      )}
      {rules.data?.updated_by && (
        <p className="text-xs text-lumina-muted-foreground">
          Last updated by {rules.data.updated_by}
          {rules.data.updated_at ? ` · ${fmtDateShort(rules.data.updated_at)}` : ''}
        </p>
      )}

      <Card className="border-lumina-primary/20 bg-lumina-primary/[0.04] p-4">
        <div className="flex items-start gap-1.5">
          <p className="text-xs font-semibold text-lumina-primary">
            Live preview · a college at the full reward base ({baseMax} pts) with one SLA breach (−{penalties.sla_breach?.points || 0}) and one
            cancellation (−{penalties.admission_cancelled?.points || 0}) would score{' '}
            <span className="text-sm font-bold">{previewScore}/100</span>.
          </p>
          <InfoButton entry={ADMIN_HELP['trust.preview']} />
        </div>
      </Card>

      {/* Penalty factors */}
      <Card className="p-4 sm:p-5 space-y-4">
        <p className="text-sm font-semibold text-lumina-foreground">Penalty factors</p>
        <div className="space-y-4">
          {Object.entries(penalties).map(([key, rule]) => (
            <div key={key} className="rounded-2xl border border-lumina-border p-3">
              <div className="mb-3 flex items-center gap-1">
                <p className="text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                  {PENALTY_LABELS[key] || key}
                </p>
                {ADMIN_HELP[`trust.penalty.${key}`] && <InfoButton entry={ADMIN_HELP[`trust.penalty.${key}`]} />}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Num label="Points" value={rule.points} onChange={(n) => updatePenalty(key, { points: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.points']} />} />
                <Num label="Weekly cap" value={rule.weekly_cap || 0} onChange={(n) => updatePenalty(key, { weekly_cap: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.weekly_cap']} />} />
                <Num label="Expiry (days)" value={rule.expiry_days} onChange={(n) => updatePenalty(key, { expiry_days: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.expiry']} />} />
                {key === 'admission_cancelled' && (
                  <>
                    <Num label="Warn threshold" value={rule.warn_threshold || 0} onChange={(n) => updatePenalty(key, { warn_threshold: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.warn_threshold']} />} />
                    <Num label="Suspend threshold" value={rule.suspend_threshold || 0} onChange={(n) => updatePenalty(key, { suspend_threshold: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.suspend_threshold']} />} />
                  </>
                )}
                {key === 'seat_update_stale' && (
                  <>
                    <Num label="Warn after (h)" value={rule.warn_hours || 0} onChange={(n) => updatePenalty(key, { warn_hours: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.warn_hours']} />} />
                    <Num label="Deduct after (h)" value={rule.deduct_hours || 0} onChange={(n) => updatePenalty(key, { deduct_hours: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.deduct_hours']} />} />
                    <Num label="Repeat (days)" value={rule.repeat_days || 0} onChange={(n) => updatePenalty(key, { repeat_days: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.repeat_days']} />} />
                  </>
                )}
                {key === 'sla_breach' && (
                  <Num label="SLA hours" value={rule.sla_hours || 0} onChange={(n) => updatePenalty(key, { sla_hours: n })} info={<InfoButton entry={ADMIN_HELP['trust.penalty.sla_hours']} />} />
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Reward base + earn-back */}
      {bonuses && (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold text-lumina-foreground">Reward base weights</p>
            <InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Num label="SLA compliance" value={bonuses.sla_compliance_weight} onChange={(n) => updateBonus({ sla_compliance_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Admission conversion" value={bonuses.admission_conversion_weight} onChange={(n) => updateBonus({ admission_conversion_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Lead engagement" value={bonuses.lead_engagement_weight} onChange={(n) => updateBonus({ lead_engagement_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Low cancellations" value={bonuses.low_cancellations_weight} onChange={(n) => updateBonus({ low_cancellations_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Profile engagement" value={bonuses.profile_engagement_weight} onChange={(n) => updateBonus({ profile_engagement_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Student feedback" value={bonuses.student_feedback_weight} onChange={(n) => updateBonus({ student_feedback_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
            <Num label="Profile completeness" value={bonuses.profile_completeness_weight} onChange={(n) => updateBonus({ profile_completeness_weight: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.weight']} />} />
          </div>
          <p className="pt-1 text-sm font-semibold text-lumina-foreground">Earn-back factors</p>
          <div className="space-y-3">
            {([
              ['seat_update_streak', 'Seat update streak'],
              ['sla_fast_response', 'SLA fast response'],
              ['admission_secured', 'Admission secured'],
            ] as const).map(([key, label]) => (
              <div key={key} className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <p className="col-span-2 self-center text-xs font-medium text-lumina-muted-foreground md:col-span-1">{label}</p>
                <Num label="Points" value={bonuses[key].points} onChange={(n) => updateEarn(key, { points: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.points']} />} />
                <Num label="Cap" value={bonuses[key].cap || 0} onChange={(n) => updateEarn(key, { cap: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.cap']} />} />
                <Num label="Expiry (days)" value={bonuses[key].expiry_days} onChange={(n) => updateEarn(key, { expiry_days: n })} info={<InfoButton entry={ADMIN_HELP['trust.bonus.expiry']} />} />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Cycle / support / payout */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold text-lumina-foreground">Cancellation cycle reset</p>
            <InfoButton entry={ADMIN_HELP['trust.cycle.month']} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Month" value={cycle.month} onChange={(n) => setCycle({ ...cycle, month: Math.min(12, Math.max(1, n)) })} hint="1–12" info={<InfoButton entry={ADMIN_HELP['trust.cycle.month']} />} />
            <Num label="Day" value={cycle.day} onChange={(n) => setCycle({ ...cycle, day: Math.min(28, Math.max(1, n)) })} hint="1–28" info={<InfoButton entry={ADMIN_HELP['trust.cycle.day']} />} />
          </div>
          <p className="pt-2 text-sm font-semibold text-lumina-foreground">Payout cycle</p>
          <Num label="Cycle length (days)" value={payout.days} onChange={(n) => setPayout({ days: Math.min(90, Math.max(1, n)) })} hint="1–90" info={<InfoButton entry={ADMIN_HELP['trust.payout.days']} />} />
        </Card>
        <Card className="p-4 sm:p-5 space-y-3">
          <p className="text-sm font-semibold text-lumina-foreground">Support contact (suspended colleges)</p>
          <Field label="Email" info={<InfoButton entry={ADMIN_HELP['trust.support.email']} />}><TInput value={support.email} onChange={(e) => setSupport({ ...support, email: e.target.value })} /></Field>
          <Field label="Phone" info={<InfoButton entry={ADMIN_HELP['trust.support.phone']} />}><TInput value={support.phone} onChange={(e) => setSupport({ ...support, phone: e.target.value })} /></Field>
        </Card>
      </div>

      {/* Pending payouts */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <p className="text-sm font-semibold text-lumina-foreground">College payouts</p>
            <InfoButton entry={ADMIN_HELP['trust.payouts']} />
          </div>
          <StudentBadge variant={pending.length > 0 ? 'warning' : 'success'}>{pending.length} pending</StudentBadge>
        </div>
        {settle.error && (
          <StudentInlineError>{settle.error instanceof Error ? settle.error.message : 'Payout could not be settled.'}</StudentInlineError>
        )}
        {payouts.isLoading ? (
          <StudentSkeleton className="h-28 rounded-2xl" />
        ) : (payouts.data?.payouts.length || 0) === 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PrimaryStatTile icon={<I.Wallet size={18} />} value={<AnimatedNumber value={0} prefix="₹" />} label="No payouts recorded" hint="Cycles close hourly" />
          </div>
        ) : (
          <div className="space-y-2">
            {payouts.data!.payouts.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-lumina-border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-lumina-foreground">{p.college_name || p.college_id}</p>
                  <p className="text-xs text-lumina-muted-foreground">
                    ₹{p.amount.toLocaleString('en-IN')} · {fmtDateShort(p.cycle_start)} → {fmtDateShort(p.cycle_end)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StudentBadge
                    variant={
                      p.status === 'pending' ? 'warning' : p.status === 'approved' ? 'info' : 'success'
                    }
                  >
                    {p.status === 'pending'
                      ? p.available_at
                        ? `Locked until ${fmtDateShort(p.available_at)}`
                        : 'pending'
                      : p.status}
                  </StudentBadge>
                  {p.status === 'pending' && (
                    <Btn
                      className="!text-xs"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate(p.id, { onSuccess: () => notify('Payout approved. A second admin must settle it.') })}
                    >
                      Approve
                    </Btn>
                  )}
                  {p.status === 'approved' && (
                    <Btn className="!text-xs" disabled={settle.isPending} onClick={() => settle.mutate(p.id, { onSuccess: () => notify('Payout settled.') })}>
                      Settle
                    </Btn>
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
