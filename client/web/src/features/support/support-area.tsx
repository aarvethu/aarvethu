// features/support/support-area.tsx — Support / Admin console.
// Support-role only (reference dispatch: role === "support" → SupportArea).
'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRoleGate } from '@/components/need-login';
import { useTabParam } from '@/lib/use-tab-param';
import { api } from '@/lib/api-client';
import { TicketsPanel, ReviewModerationPanel } from '@/features/shared/shared-panels';
import { KycQueuePanel, SlaQueuePanel, RefundQueuePanel } from './ops-queues';
import { CreativeQueuePanel, DisputeQueuePanel, ExternalQueuePanel, ExternalDisputeQueuePanel } from './batch3-queues';
import { GrievanceQueuePanel, NilaReviewPanel } from './seconddash-queues';
import { T, C } from '@/lib/tokens';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { CollegeManagement } from './college-management';
import { GuidesPanel } from './guides-panel';
import { SponsorCampaignsPanel } from '@/features/shared/sponsor-campaigns-panel';
import { FlowGuide } from '@/components/flow-guide';
import { PartnerKycReviewPanel } from './partner-kyc-review-panel';

const TABS = ['overview', 'colleges', 'guides', 'sponsor-campaigns', 'questions', 'reviews', 'kyc', 'partner-kyc', 'sla', 'refunds', 'creatives', 'disputes', 'external', 'external-disputes', 'grievances', 'nila'] as const;

const QUEUE_TILES: { tab: string; title: string; countKey?: string; href?: string }[] = [
  { tab: 'sla', title: 'SLA overdue', countKey: 'sla' },
  { tab: 'kyc', title: 'KYC documents', countKey: 'kyc' },
  { tab: 'refunds', title: 'Refunds', countKey: 'refunds' },
  { tab: 'questions', title: 'Support tickets', countKey: 'tickets' },
  { tab: 'grievances', title: 'Grievances' },
  { tab: 'external', title: 'External admissions' },
  { tab: 'external-disputes', title: 'External disputes' },
  { tab: 'nila', title: 'NILA requests' },
];

function TriageOverview({ onOpen }: { onOpen: (tab: string) => void }) {
  const tickets = useQuery<{ tickets: unknown[] }>({ queryKey: ['support-tickets'], queryFn: () => api('/support/tickets') });
  const kyc = useQuery<{ applications: unknown[] }>({ queryKey: ['support-kyc-queue'], queryFn: () => api('/support/queues/kyc') });
  const sla = useQuery<{ applications: unknown[] }>({ queryKey: ['support-sla-queue'], queryFn: () => api('/support/queues/sla') });
  const refunds = useQuery<{ refunds: unknown[] }>({ queryKey: ['support-refund-queue'], queryFn: () => api('/support/queues/refunds') });
  const counts: Record<string, number | null> = {
    tickets: tickets.data ? (tickets.data.tickets?.length ?? 0) : null,
    kyc: kyc.data ? (kyc.data.applications?.length ?? 0) : null,
    sla: sla.data ? (sla.data.applications?.filter((a: any) => a.bucket === 'overdue').length ?? 0) : null,
    refunds: refunds.data ? (refunds.data.refunds?.length ?? 0) : null,
  };
  const overdue = counts.sla ?? 0;
  return (
    <div className="space-y-4">
      {overdue > 0 && (
        <div className="rounded-2xl bg-[#FFE2CF] px-4 py-3 text-sm font-semibold text-[#9A3412]">
          {overdue} SLA {overdue === 1 ? 'application is' : 'applications are'} overdue (48h+) — review now.
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-stretch">
        {QUEUE_TILES.map((tile) => (
          <button
            key={tile.tab}
            type="button"
            onClick={() => onOpen(tile.tab)}
            className="text-left min-h-[92px] rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <p className="text-xs font-bold uppercase tracking-wide text-slate-600">{tile.title}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {tile.countKey ? (counts[tile.countKey] === null ? '…' : counts[tile.countKey]) : 'Open'}
            </p>
          </button>
        ))}
      </div>
      <StudentCard className="space-y-2">
        <p className="text-sm font-bold uppercase tracking-wide text-slate-600">Quick lookup</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpen('colleges')} className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm font-semibold">
            College directory
          </button>
          <button type="button" onClick={() => onOpen('guides')} className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm font-semibold">
            Guide directory
          </button>
          <Link href="/admin/dashboard" className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold">
            Admin console
          </Link>
        </div>
      </StudentCard>
    </div>
  );
}

export function SupportArea() {
  const gate = useRoleGate('support');
  const { active: tab, setTab } = useTabParam(TABS, 'overview');

  if (!gate.ready) return gate.gateNode;

  return (
    <LuminaPageShell>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <h1 className="type-h1" style={{ color: T.trust }}>
          Support / Admin
        </h1>
        <p className="text-sm" style={{ color: C.body }}>
          Logged in as {gate.user?.name}
        </p>
      </div>
      <FlowGuide scene="support" className="mb-4" />
      {tab === 'overview' && <TriageOverview onOpen={setTab} />}
      {tab === 'colleges' && <CollegeManagement />}
      {tab === 'guides' && <GuidesPanel />}
      {tab === 'sponsor-campaigns' && <SponsorCampaignsPanel scope="support" />}
      {tab === 'questions' && <TicketsPanel />}
      {tab === 'reviews' && <ReviewModerationPanel />}
      {tab === 'kyc' && <KycQueuePanel />}
      {tab === 'partner-kyc' && <PartnerKycReviewPanel />}
      {tab === 'sla' && <SlaQueuePanel />}
      {tab === 'refunds' && <RefundQueuePanel />}
      {tab === 'creatives' && <CreativeQueuePanel />}
      {tab === 'disputes' && <DisputeQueuePanel />}
      {tab === 'external' && <ExternalQueuePanel />}
      {tab === 'external-disputes' && <ExternalDisputeQueuePanel mode="support" />}
      {tab === 'grievances' && <GrievanceQueuePanel />}
      {tab === 'nila' && <NilaReviewPanel />}
    </LuminaPageShell>
  );
}
