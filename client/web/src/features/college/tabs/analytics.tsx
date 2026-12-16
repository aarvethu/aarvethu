// features/college/tabs/analytics.tsx — the college portal Analytics tab
// (Phase F: reciprocity + honest loss aversion, real data).
// 2026-09-25 polish (user-directed): compact score block (ScoreGauge compact),
// a horizontal 3-stage funnel, and the free-insights + loss-aversion copy merged
// into one StudentCard carrying the honest Sponsor CTA. Outer cards use the
// canonical StudentCard recipe (32px), inner tiles rounded-2xl (AGENTS §3.8b).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Btn, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentProgress, StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { usePortalMotivation } from '@/features/college/hooks';
import type { PortalAnalytics, ScoreHealth, PortalEarnings, ScoringRules } from '@/features/college/hooks';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { ScoreGauge, scoreZoneColor } from '@/components/ui/score-gauge';
import { ScoreFactors } from '@/components/ui/score-factors';
import { AnimatedNumber } from '@/components/ui/animated-number';

export function AnalyticsTab({
  analytics,
  health,
  rules,
  earnings,
}: {
  analytics: PortalAnalytics;
  health?: ScoreHealth;
  rules?: ScoringRules;
  earnings?: PortalEarnings;
}) {
  const router = useRouter();
  const { data: motivation, isLoading: motivationLoading } = usePortalMotivation();
  const [factorsOpen, setFactorsOpen] = useState(false);
  const stages = [
    { label: 'Submitted', n: analytics.total_applications },
    { label: 'Shortlisted', n: analytics.shortlists },
    { label: 'Confirmed', n: analytics.confirmed_applications },
  ];
  return (
    <div className="space-y-4">
      {/* AARVETHU Score — factors panel expanded horizontally on the wide LEFT
          column, compact score card on the right (user-directed deviation
          2026-09-25). The preview shows the top factor chips at every score
          level; "Read more" opens ALL deductions + potential factors + earn-back
          in the dialog (loss-aversion reference). */}
      {health && (
        <>
          <StudentCard className="p-4 sm:p-5">
            <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
              {/* Factors — horizontal preview on the tab; full detail in dialog */}
              <ScoreFactors
                events={health.penalties}
                rules={rules}
                preview
                onReadMore={() => setFactorsOpen(true)}
                className="order-2 lg:order-1"
              />

              {/* Score card — compact, first on mobile, 210px on desktop.
                  self-start keeps it from stretching to the panel height. */}
              <div className="order-1 self-start lg:order-2 lg:w-[210px]">
                <div className="flex min-w-0 flex-col rounded-2xl border border-lumina-border bg-lumina-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-lumina-foreground">
                      <I.Shield size={16} color={scoreZoneColor(health.zone)} />
                      AARVETHU Score
                    </p>
                    <StudentBadge variant="info">Rolling 90 days</StudentBadge>
                  </div>
                  <div className="pt-3">
                    <ScoreGauge health={health} rules={rules} compact />
                  </div>
                  {health.bonuses && health.bonuses.length > 0 && (
                    <p className="mt-3 text-[10px] text-lumina-muted-foreground">
                      {health.bonuses.length} earn-back event{health.bonuses.length === 1 ? '' : 's'} recorded.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </StudentCard>

          <Modal
            open={factorsOpen}
            onClose={() => setFactorsOpen(false)}
            title="AARVETHU Score — scoring factors"
            wide
          >
            <ScoreFactors events={health.penalties} rules={rules} />
            <div className="mt-4 flex justify-end">
              <Btn onClick={() => setFactorsOpen(false)}>OK</Btn>
            </div>
          </Modal>
        </>
      )}

      {/* Sandbox earnings — college share of application fees, paid out weekly */}
      {earnings && (
        <div className="grid gap-3 sm:grid-cols-2">
          <PrimaryStatTile
            icon={<I.Wallet size={18} />}
            value={<AnimatedNumber value={Number(earnings.holdings)} prefix="₹" />}
            label="Holdings (unpaid earnings)"
            hint="Your share of paid application fees"
          />
          <PrimaryStatTile
            icon={<I.TrendingUp size={18} />}
            value={<AnimatedNumber value={Number(earnings.next_payout_amount)} prefix="₹" />}
            label={`Next payout · ${earnings.next_payout_date}`}
            hint="Weekly cycle"
          />
        </div>
      )}

      {/* Reciprocity — free insights + honest loss-aversion merged into ONE card,
          with the Sponsor CTA (user-directed 2026-09-25). */}
      <StudentCard className="p-4 sm:p-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-sm font-semibold flex items-center gap-2 text-lumina-foreground">
            <I.TrendingUp size={16} color="#2563EB" />
            Free insights — always free
          </p>
          <StudentBadge variant="success">Included in every listing</StudentBadge>
        </div>
        <p className="text-xs mt-1.5 text-lumina-muted-foreground">
          Your profile analytics below are real, permanently free, and never paywalled.
        </p>

        {/* Honest loss-aversion copy — own views vs own applications + platform aggregate */}
        <div className="mt-3 border-t border-lumina-border pt-3">
          {motivationLoading ? (
            <StudentSkeleton className="h-10 rounded-2xl" />
          ) : motivation ? (
            <>
              <p className="text-sm font-semibold text-lumina-foreground">
                {motivation.views_30d} students viewed your profile in the last 30 days — only {motivation.applications_total} applied.
              </p>
              <p className="text-xs mt-1.5 text-lumina-muted-foreground">
                Platform-wide, <b className="text-lumina-foreground">{motivation.platform_weekly_apps}</b> applications were submitted this week.
                A complete, verified profile converts more views into applications.
              </p>
            </>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-[10px] text-lumina-muted-foreground">
              Sponsored cards are labeled and paid from your visibility credits. They never change your AARVETHU Score.
            </p>
            <Btn tone="trust" className="!text-xs" onClick={() => router.push('?tab=sponsor')}>
              Boost visibility →
            </Btn>
          </div>
        </div>
      </StudentCard>

      {/* Metric tiles — all real counters, monochrome enterprise scale */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <PrimaryStatTile label="Views (30d)" value={<AnimatedNumber value={analytics.profile_views_30d} />} icon={<I.Eye size={18} />} hint="Distinct profile visits" />
        <PrimaryStatTile label="Applications" value={<AnimatedNumber value={analytics.total_applications} />} icon={<I.File size={18} />} hint="All time" />
        <PrimaryStatTile label="Shortlists" value={<AnimatedNumber value={analytics.shortlists} />} icon={<I.CheckCircle size={18} />} hint="Ever shortlisted" />
        <PrimaryStatTile label="Confirmed" value={<AnimatedNumber value={analytics.confirmed_applications} />} icon={<I.ShieldCheck size={18} />} hint={`${analytics.conversion_rate}% conversion`} />
      </div>

      {/* Funnel — horizontal per-stage real COUNTs */}
      <StudentCard className="p-4 sm:p-5">
        <p className="text-sm font-semibold mb-3 text-lumina-foreground">Applications funnel</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {stages.map((s) => {
            const pct = analytics.total_applications > 0 ? Math.round((s.n / analytics.total_applications) * 100) : 0;
            return (
              <div key={s.label} className="rounded-2xl border border-lumina-border bg-lumina-card p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-lumina-muted-foreground">{s.label}</p>
                <p className="mt-1 text-2xl font-bold text-lumina-foreground">{s.n}</p>
                <StudentProgress value={pct} tone="active" className="mt-2 h-2" label={`${s.label} funnel stage`} />
                <p className="mt-1.5 text-[11px] text-lumina-muted-foreground">{pct}% of submitted</p>
              </div>
            );
          })}
        </div>
      </StudentCard>
    </div>
  );
}
