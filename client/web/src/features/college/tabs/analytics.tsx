// features/college/tabs/analytics.tsx — the college portal Analytics tab
// (Phase F: reciprocity + honest loss aversion, real data).
// 2026-09-24 rebrand: monochrome enterprise canvas — PrimaryStatTile replaces
// the pastel tiles, and the AARVETHU Score gauge + holdings/payout cards lead.
'use client';
import { useState } from 'react';
import { Card, Btn, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { C } from '@/lib/tokens';
import { usePortalMotivation } from '@/features/college/hooks';
import type { PortalAnalytics, ScoreHealth, PortalEarnings, ScoringRules } from '@/features/college/hooks';
import { PrimaryStatTile, ProgressStatRow } from '@/components/ui/student-stats';
import { ScoreGauge, scoreZoneColor } from '@/components/ui/score-gauge';
import { ScoreFactors } from '@/components/ui/score-factors';

function fmtMoney(value: number): string {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function AnalyticsTab({
  analytics,
  health,
  rules,
  earnings,
  notify,
}: {
  analytics: PortalAnalytics;
  health?: ScoreHealth;
  rules?: ScoringRules;
  earnings?: PortalEarnings;
  notify: (msg: string) => void;
}) {
  const { data: motivation } = usePortalMotivation();
  const [factorsOpen, setFactorsOpen] = useState(false);
  const stages = [
    { label: 'Submitted', n: analytics.total_applications },
    { label: 'Shortlisted', n: analytics.shortlists },
    { label: 'Confirmed', n: analytics.confirmed_applications },
  ];
  return (
    <div className="space-y-4">
      {/* AARVETHU Score — factors panel expanded horizontally on the wide LEFT
          column, score square shrunk on the right (user-directed deviation
          2026-09-25). The preview shows the top factor chips at every score
          level; "Read more" opens ALL deductions + potential factors + earn-back
          in the dialog (loss-aversion reference). */}
      {health && (
        <>
          <Card className="p-4 sm:p-5">
            <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
              {/* Factors — horizontal preview on the tab; full detail in dialog */}
              <ScoreFactors
                events={health.penalties}
                rules={rules}
                preview
                onReadMore={() => setFactorsOpen(true)}
                className="order-2 lg:order-1"
              />

              {/* Score card — first on mobile, shrunk square on desktop.
                  self-start keeps the square from stretching to the panel height. */}
              <div className="order-1 self-start lg:order-2 lg:w-[260px]">
                <div className="flex min-w-0 flex-col rounded-2xl border border-lumina-border bg-lumina-card p-4 lg:aspect-square lg:min-h-[220px]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-lumina-foreground">
                      <I.Shield size={16} color={scoreZoneColor(health.zone)} />
                      AARVETHU Score
                    </p>
                    <StudentBadge variant="info">Rolling 90 days</StudentBadge>
                  </div>
                  <div className="flex flex-1 items-center pt-3">
                    <div className="w-full">
                      <ScoreGauge health={health} rules={rules} />
                    </div>
                  </div>
                  {health.bonuses && health.bonuses.length > 0 && (
                    <p className="mt-2 text-[10px] text-lumina-muted-foreground">
                      {health.bonuses.length} earn-back event{health.bonuses.length === 1 ? '' : 's'} recorded.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </Card>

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

      {/* Sandsbox earnings — college share of application fees, paid out weekly */}
      {earnings && (
        <div className="grid gap-3 sm:grid-cols-2">
          <PrimaryStatTile
            icon={<I.Wallet size={18} />}
            value={fmtMoney(earnings.holdings)}
            label="Holdings (unpaid earnings)"
            hint="Your share of paid application fees"
          />
          <PrimaryStatTile
            icon={<I.TrendingUp size={18} />}
            value={fmtMoney(earnings.next_payout_amount)}
            label={`Next payout · ${earnings.next_payout_date}`}
            hint="Weekly cycle"
          />
        </div>
      )}

      {/* Reciprocity — free insights, always free, leading the tab */}
      <Card className="p-4 sm:p-5">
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
      </Card>

      {/* Metric tiles — all real counters, monochrome enterprise scale */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <PrimaryStatTile label="Views (30d)" value={analytics.profile_views_30d} icon={<I.Eye size={18} />} hint="Distinct profile visits" />
        <PrimaryStatTile label="Applications" value={analytics.total_applications} icon={<I.File size={18} />} hint="All time" />
        <PrimaryStatTile label="Shortlists" value={analytics.shortlists} icon={<I.CheckCircle size={18} />} hint="Ever shortlisted" />
        <PrimaryStatTile label="Confirmed" value={analytics.confirmed_applications} icon={<I.ShieldCheck size={18} />} hint={`${analytics.conversion_rate}% conversion`} />
      </div>

      {/* Funnel — per-stage real COUNTs */}
      <Card className="p-4 sm:p-5">
        <p className="text-sm font-semibold mb-3 text-lumina-foreground">Applications funnel</p>
        <div className="space-y-2">
          {stages.map((s) => {
            const pct = analytics.total_applications > 0 ? Math.round((s.n / analytics.total_applications) * 100) : 0;
            return (
              <ProgressStatRow key={s.label} label={`${s.label} · ${s.n}`} value={pct} />
            );
          })}
        </div>
      </Card>

      {/* Honest loss-aversion banner — own views vs own applications + platform aggregate */}
      {motivation && (
        <Card className="p-4 sm:p-5 border-lumina-primary/20 bg-lumina-primary/[0.04]">
          <p className="text-sm font-semibold text-lumina-primary">
            {motivation.views_30d} students viewed your profile in the last 30 days — only {motivation.applications_total} applied.
          </p>
          <p className="text-xs mt-1.5" style={{ color: C.body }}>
            Platform-wide, <b className="text-lumina-foreground">{motivation.platform_weekly_apps}</b> applications were submitted this week.
            A complete, verified profile converts more views into applications.
          </p>
        </Card>
      )}

      {/* Sponsor upsell — below the free value, per reciprocity framing */}
      <Card className="p-4 sm:p-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-sm font-semibold text-lumina-foreground">Want more visibility?</p>
          <p className="text-xs mt-1 text-lumina-muted-foreground">
            Sponsor your profile to appear above search results. Sponsored placement never affects the AARVETHU score.
          </p>
        </div>
        <Btn className="!text-xs" onClick={() => notify('Sponsored profiles launch soon — we will notify you.')}>
          Sponsor Profile
        </Btn>
      </Card>
    </div>
  );
}
