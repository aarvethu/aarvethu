// features/college/tabs/analytics.tsx — the college portal Analytics tab
// (Phase F: reciprocity + honest loss aversion, real data).
'use client';
import { Card, Pill, StatCard, Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { T, C } from '@/lib/tokens';
import { usePortalMotivation } from '@/features/college/hooks';
import type { PortalAnalytics } from '@/features/college/hooks';

export function AnalyticsTab({ analytics, notify }: { analytics: PortalAnalytics; notify: (msg: string) => void }) {
  const { data: motivation } = usePortalMotivation();
  const stages = [
    { label: 'Submitted', n: analytics.total_applications },
    { label: 'Shortlisted', n: analytics.shortlists },
    { label: 'Confirmed', n: analytics.confirmed_applications },
  ];
  return (
    <div className="space-y-4">
      {/* Reciprocity — free insights, always free, leading the tab */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-sm font-semibold flex items-center gap-2">
            <I.TrendingUp size={16} color={T.growth} />
            Free insights — always free
          </p>
          <Pill color={T.growth}>Included in every listing</Pill>
        </div>
        <p className="text-xs mt-1.5" style={{ color: C.body }}>
          Your profile analytics below are real, permanently free, and never paywalled.
        </p>
      </Card>

      {/* Metric tiles — all real counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Views (30d)" value={analytics.profile_views_30d} icon={<I.Eye size={18} />} hint="Distinct profile visits" />
        <StatCard label="Applications" value={analytics.total_applications} icon={<I.File size={18} />} accent={T.action} hint="All time" />
        <StatCard label="Shortlists" value={analytics.shortlists} icon={<I.CheckCircle size={18} />} accent={T.action} hint="Ever shortlisted" />
        <StatCard label="Confirmed" value={analytics.confirmed_applications} icon={<I.ShieldCheck size={18} />} accent={T.growth} hint={`${analytics.conversion_rate}% conversion`} />
      </div>

      {/* Funnel — per-stage real COUNTs */}
      <Card className="p-4 sm:p-5">
        <p className="text-sm font-semibold mb-3">Applications funnel</p>
        <div className="space-y-2">
          {stages.map((s) => {
            const pct = analytics.total_applications > 0 ? Math.round((s.n / analytics.total_applications) * 100) : 0;
            return (
              <div key={s.label} className="flex items-center gap-3">
                <span className="text-xs w-24 shrink-0" style={{ color: C.body }}>{s.label}</span>
                <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: '#F1F5F9' }}>
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: T.trust }} />
                </div>
                <span className="text-xs font-semibold w-14 text-right shrink-0" style={{ color: T.ink }}>{s.n}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Honest loss-aversion banner — own views vs own applications + platform aggregate */}
      {motivation && (
        <Card className="p-4 sm:p-5" style={{ background: `${T.trust}0a`, borderColor: `${T.trust}33` }}>
          <p className="text-sm font-semibold" style={{ color: T.trust }}>
            {motivation.views_30d} students viewed your profile in the last 30 days — only {motivation.applications_total} applied.
          </p>
          <p className="text-xs mt-1.5" style={{ color: C.body }}>
            Platform-wide, <b style={{ color: T.ink }}>{motivation.platform_weekly_apps}</b> applications were submitted this week.
            A complete, verified profile converts more views into applications.
          </p>
        </Card>
      )}

      {/* Sponsor upsell — below the free value, per reciprocity framing */}
      <Card className="p-4 sm:p-5 flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-sm font-semibold">Want more visibility?</p>
          <p className="text-xs mt-1" style={{ color: C.body }}>
            Sponsor your profile to appear above search results. Sponsored placement never affects the AARVETHU score.
          </p>
        </div>
        <Btn tone="action" className="!text-xs" onClick={() => notify('Sponsored profiles launch soon — we will notify you.')}>
          Sponsor Profile
        </Btn>
      </Card>
    </div>
  );
}
