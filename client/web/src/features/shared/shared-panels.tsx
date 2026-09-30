// features/shared/shared-panels.tsx — panels shared by the Support and Admin
// consoles (reference SupportArea L1376–1383 / AdminArea L1479). The reference
// uses the exact same TicketsPanel and ReviewModerationPanel in BOTH areas,
// so they live here once and both areas import them —
// single source of truth (§3.5), no duplicated UI.
// Moved from features/admin/ (single source of truth).
'use client';
import { useAdminReviews, useModerateReview, ReviewRow } from '@/features/admin/hooks';
import { useSupportTickets, useCloseTicket, SupportTicket } from '@/features/support/hooks';
import { Card, Btn, InfoButton } from '@/components/ui';
import { ADMIN_HELP } from '@/features/admin/help-content';
import { C } from '@/lib/tokens';
import { StudentBadge } from '@/components/ui/student-feedback';
 
 // ─── Questions tab: support tickets (reference L1381 TicketsPanel) ───────────
 export function TicketsPanel() {
   const { data } = useSupportTickets();
   const closeTicket = useCloseTicket();
   const tickets: SupportTicket[] = data?.tickets || [];
 
   if (tickets.length === 0) {
     return (
       <div className="space-y-3">
         <div className="flex items-center gap-1">
           <p className="text-sm font-bold">Support tickets</p>
           <InfoButton entry={ADMIN_HELP['shared.tickets']} />
         </div>
         <p className="text-sm" style={{ color: C.faint }}>
           No support tickets yet.
         </p>
       </div>
     );
   }
 
   return (
     <div className="space-y-3">
       <div className="flex items-center gap-1">
         <p className="text-sm font-bold">Support tickets</p>
         <InfoButton entry={ADMIN_HELP['shared.tickets']} />
       </div>
       {tickets.map((t) => (
         <Card key={t.id} className="p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-semibold text-sm min-w-0">
                {t.subject} ({t.category})
              </p>
              <StudentBadge variant={t.status === 'open' ? 'warning' : 'success'}>{t.status}</StudentBadge>
            </div>
           <p className="text-xs mt-1" style={{ color: C.body }}>
             {t.message}
           </p>
           {t.status !== 'closed' && (
             <div className="mt-2 flex items-center gap-1.5">
               <Btn
                 className="!text-xs !py-1.5"
                 onClick={() => closeTicket.mutate(t.id)}
               >
                 Mark resolved
               </Btn>
               <InfoButton entry={ADMIN_HELP['shared.tickets.resolve']} />
             </div>
           )}
         </Card>
       ))}
     </div>
   );
 }
 // ─── Reviews tab: moderation (reference L1391 ReviewModerationPanel) ─────────
 export function ReviewModerationPanel() {
   const { data } = useAdminReviews();
   const moderate = useModerateReview();
   const reviews: ReviewRow[] = data?.reviews || [];
 
   if (reviews.length === 0) {
     return (
       <div className="space-y-3">
         <div className="flex items-center gap-1">
           <p className="text-sm font-bold">Review moderation</p>
           <InfoButton entry={ADMIN_HELP['shared.reviews']} />
         </div>
         <p className="text-sm" style={{ color: C.faint }}>
           No reviews submitted yet.
         </p>
       </div>
     );
   }
 
   return (
     <div className="space-y-3">
       <div className="flex items-center gap-1">
         <p className="text-sm font-bold">Review moderation</p>
         <InfoButton entry={ADMIN_HELP['shared.reviews']} />
       </div>
       {reviews.map((r) => (
         <Card key={r.id} className="p-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-semibold text-sm min-w-0">{r.college}</p>
              <StudentBadge variant={r.status === 'approved' ? 'success' : r.status === 'hidden' ? 'info' : 'danger'}>
                {r.status}
              </StudentBadge>
            </div>
           <p className="text-xs mt-1">{r.text}</p>
           <div className="flex items-center gap-2 mt-2">
             <Btn className="!text-xs !py-1" onClick={() => moderate.mutate({ id: r.id, status: 'approved' })}>
               Approve
             </Btn>
             <Btn variant="outline" tone="trust" className="!text-xs !py-1" onClick={() => moderate.mutate({ id: r.id, status: 'hidden' })}>
               Hide
             </Btn>
             <Btn variant="outline" tone="danger" className="!text-xs !py-1" onClick={() => moderate.mutate({ id: r.id, status: 'reported' })}>
               Report
             </Btn>
             <InfoButton entry={ADMIN_HELP['shared.reviews.actions']} />
           </div>
         </Card>
       ))}
     </div>
   );
 }
