// use-legal-doc.ts — TanStack Query hook for the system legal domain.
// GET /api/legal/terms?type=<docType> (public read of current docs).
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

/**
 * The publishable document types, mirroring the `legal_doc_type` enum
 * (002_enums.sql, widened by 081_legal_document_types.sql) and the read
 * allowlist in the Go handler (internal/domain/system/legal.go). The three added
 * by 081 are the surfaces a marketplace must publish at their own URL rather than
 * as a section of another document: the DPDP notice, the fee/charges schedule,
 * and the service-level timelines.
 */
export type LegalDocType =
  | 'terms'
  | 'refund_policy'
  | 'privacy'
  | 'fee_schedule'
  | 'service_levels';

export interface LegalDoc {
  doc_type: LegalDocType;
  version: string;
  effective_date: string;
  content: string;
  is_current: boolean;
}

export function useLegalDoc(docType: LegalDocType) {
  return useQuery<LegalDoc>({
    queryKey: ['legal', docType],
    queryFn: () => api<LegalDoc>(`/legal/terms?type=${docType}`),
  });
}