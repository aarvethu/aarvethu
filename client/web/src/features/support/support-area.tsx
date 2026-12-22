 // features/support/support-area.tsx — the Support / Admin console (reference
 // SupportArea L1376–1383): 2 tabs (questions, reviews) sharing the
 // panels in features/shared/shared-panels.tsx. P7.
 // Support-role only (reference dispatch: role === "support" → SupportArea).
 'use client';
 import { useRoleGate } from '@/components/need-login';
 import { useTabParam } from '@/lib/use-tab-param';
 import { TicketsPanel, ReviewModerationPanel } from '@/features/shared/shared-panels';
 import { KycQueuePanel, SlaQueuePanel, RefundQueuePanel } from './ops-queues';
 import { CreativeQueuePanel, DisputeQueuePanel, ExternalQueuePanel, ExternalDisputeQueuePanel } from './batch3-queues';
import { GrievanceQueuePanel, NilaReviewPanel } from './seconddash-queues';
  import { T, C } from '@/lib/tokens';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';
 import { CollegeManagement } from './college-management';
 import { GuidesPanel } from './guides-panel';
 import { SponsorCampaignsPanel } from '@/features/shared/sponsor-campaigns-panel';
 import { FlowGuide } from '@/components/flow-guide';

 const TABS = ['colleges', 'guides', 'sponsor-campaigns', 'questions', 'reviews', 'kyc', 'sla', 'refunds', 'creatives', 'disputes', 'external', 'external-disputes', 'grievances', 'nila'] as const;

 export function SupportArea() {
   const gate = useRoleGate('support');
   // ?tab= is the single source of truth — the role-shell sidebar (navMode
   // 'tab') pushes ?tab=<id>, and the in-page tab bar writes the same param.
   const { active: tab } = useTabParam(TABS, 'colleges');

   if (!gate.ready) return gate.gateNode;
 
   return (
      <LuminaPageShell>
       <h1 className="type-h1 mb-2" style={{ color: T.trust }}>
         Support / Admin
       </h1>
       <p className="text-sm mb-4" style={{ color: C.body }}>
         Logged in as {gate.user?.name}
       </p>
       <FlowGuide scene="support" className="mb-4" />
       {tab === 'colleges' && <CollegeManagement />}
       {tab === 'guides' && <GuidesPanel />}
       {tab === 'sponsor-campaigns' && <SponsorCampaignsPanel scope="support" />}
       {tab === 'questions' && <TicketsPanel />}
       {tab === 'reviews' && <ReviewModerationPanel />}
       {tab === 'kyc' && <KycQueuePanel />}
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
