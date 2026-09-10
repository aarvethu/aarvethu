 // Refund Policy — ported from reference TermsView (lines 567–577), read mode,
 // with docKey=refundPolicy. Fetches GET /api/legal/terms?type=refund_policy.
 'use client';
 import { T, C } from '@/lib/tokens';
 import { Card } from '@/components/ui';
 import { useLegalDoc } from '@/hooks/use-legal-doc';
 
 export default function RefundPolicyPage() {
   const { data, isLoading, error } = useLegalDoc('refund_policy');
 
   return (
     <div className="max-w-2xl mx-auto px-5 py-8">
       <h1 className="text-2xl font-bold mb-1" style={{ color: T.midnight }}>
         Refund Policy
       </h1>
       <p className="text-xs mb-5" style={{ color: C.faint }}>
         {isLoading
           ? 'Loading…'
           : data
             ? `Version ${data.version} · Effective ${data.effective_date} · Garden Greens Private Limited`
             : ''}
       </p>
       {error ? (
         <p className="text-sm" style={{ color: C.danger }}>
           Unable to load the refund policy. Please try again later.
         </p>
       ) : isLoading ? (
         <p className="text-sm" style={{ color: C.faint }}>
           Loading refund policy…
         </p>
       ) : data ? (
         <Card className="p-5">
           {data.content.split('\n\n').map((p, i) => (
             <p key={i} className="text-sm mb-3" style={{ color: T.charcoal }}>
               {p}
             </p>
           ))}
         </Card>
       ) : null}
     </div>
   );
 }

(End of file - total 42 lines)