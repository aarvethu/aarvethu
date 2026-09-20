 // features/support/support-area.tsx — the Support / Admin console (reference
 // SupportArea L1376–1383): 3 tabs (questions, reviews, documents) sharing the
 // panels in features/shared/shared-panels.tsx. P7.
 // Support-role only (reference dispatch: role === "support" → SupportArea).
 'use client';
 import { useAuth } from '@/lib/auth-context';
 import { useTabParam } from '@/lib/use-tab-param';
 import { TicketsPanel, ReviewModerationPanel, DocumentsList } from '@/features/shared/shared-panels';
  import { T, C } from '@/lib/tokens';
 import { LuminaPageShell } from '@/components/ui/student-page-shell';

 const TABS = ['questions', 'reviews', 'documents'] as const;

 export function SupportArea() {
   const { user } = useAuth();
   // ?tab= is the single source of truth — the role-shell sidebar (navMode
   // 'tab') pushes ?tab=<id>, and the in-page tab bar writes the same param.
   const { active: tab, setTab } = useTabParam(TABS, 'questions');
 
   return (
      <LuminaPageShell>
       <h1 className="text-2xl font-bold mb-1" style={{ color: T.trust }}>
         Support / Admin
       </h1>
       <p className="text-sm mb-5" style={{ color: C.body }}>
         Logged in as {user?.name}
       </p>
       <div className="flex gap-2 mb-6 border-b overflow-x-auto" style={{ borderColor: C.border }}>
         {TABS.map((t) => (
           <button
             key={t}
             onClick={() => setTab(t)}
             className="px-3 py-2 text-sm font-semibold capitalize whitespace-nowrap"
             style={{
               color: tab === t ? T.growth : C.faint,
               borderBottom: tab === t ? `2px solid ${T.growth}` : '2px solid transparent',
             }}
           >
             {t}
           </button>
         ))}
       </div>
       {tab === 'questions' && <TicketsPanel />}
       {tab === 'reviews' && <ReviewModerationPanel />}
       {tab === 'documents' && <DocumentsList />}
     </LuminaPageShell>
   );
 }
