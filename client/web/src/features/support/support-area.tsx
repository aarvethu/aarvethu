 // features/support/support-area.tsx — the Support / Admin console (reference
 // SupportArea L1376–1383): 2 tabs (questions, reviews) sharing the
 // panels in features/shared/shared-panels.tsx. P7.
 // Support-role only (reference dispatch: role === "support" → SupportArea).
 'use client';
 import { useRoleGate } from '@/components/need-login';
 import { useTabParam } from '@/lib/use-tab-param';
 import { TicketsPanel, ReviewModerationPanel } from '@/features/shared/shared-panels';
 import { KycQueuePanel, SlaQueuePanel, RefundQueuePanel } from './ops-queues';
 import { CreativeQueuePanel, DisputeQueuePanel, ExternalQueuePanel } from './batch3-queues';
  import { T, C } from '@/lib/tokens';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';
 import { CollegeManagement } from './college-management';
 import { GuidesPanel } from './guides-panel';
 import { SponsorCampaignsPanel } from './sponsor-campaigns-panel';
 import { FlowGuide } from '@/components/flow-guide';

 const TABS = ['colleges', 'guides', 'sponsor-campaigns', 'questions', 'reviews', 'kyc', 'sla', 'refunds', 'creatives', 'disputes', 'external'] as const;

 export function SupportArea() {
   const gate = useRoleGate('support');
   // ?tab= is the single source of truth — the role-shell sidebar (navMode
   // 'tab') pushes ?tab=<id>, and the in-page tab bar writes the same param.
   const { active: tab, setTab } = useTabParam(TABS, 'colleges');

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
       <div className="flex gap-2 mb-6 border-b overflow-x-auto" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="shrink-0 px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap"
             style={{
               color: tab === t ? T.growth : C.faint,
               borderBottom: tab === t ? `2px solid ${T.growth}` : '2px solid transparent',
             }}
           >
             {t}
           </button>
         ))}
       </div>
       {tab === 'colleges' && <CollegeManagement />}
       {tab === 'guides' && <GuidesPanel />}
       {tab === 'sponsor-campaigns' && <SponsorCampaignsPanel />}
       {tab === 'questions' && <TicketsPanel />}
       {tab === 'reviews' && <ReviewModerationPanel />}
       {tab === 'kyc' && <KycQueuePanel />}
       {tab === 'sla' && <SlaQueuePanel />}
       {tab === 'refunds' && <RefundQueuePanel />}
       {tab === 'creatives' && <CreativeQueuePanel />}
       {tab === 'disputes' && <DisputeQueuePanel />}
       {tab === 'external' && <ExternalQueuePanel />}
     </LuminaPageShell>
   );
 }
