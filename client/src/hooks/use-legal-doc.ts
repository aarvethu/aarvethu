 // use-legal-doc.ts — TanStack Query hook for the system legal domain.
 // GET /api/legal/terms?type=terms|refund_policy (public read of current docs).
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 export interface LegalDoc {
   doc_type: 'terms' | 'refund_policy';
   version: string;
   effective_date: string;
   content: string;
   is_current: boolean;
 }
 
 export function useLegalDoc(docType: 'terms' | 'refund_policy') {
   return useQuery<LegalDoc>({
     queryKey: ['legal', docType],
     queryFn: () => api<LegalDoc>(`/legal/terms?type=${docType}`),
   });
 }

(End of file - total 19 lines)