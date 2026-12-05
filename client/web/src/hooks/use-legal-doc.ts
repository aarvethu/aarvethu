// use-legal-doc.ts — TanStack Query hook for the system legal domain.
// GET /api/legal/terms?type=<docType> (public read of current docs).
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api-client';

/**
 * The publishable document types, mirroring the `legal_doc_type` enum
 * (002_enums.sql, widened by 081_legal_document_types.sql and
 * 083_site_page_contact_type.sql) and the read allowlist in the Go handler
 * (internal/domain/system/legal.go). The three added by 081 are the surfaces a
 * marketplace must publish at their own URL rather than as a section of another
 * document: the DPDP notice, the fee/charges schedule, and the service-level
 * timelines. 083 adds `contact`, the operator + Grievance Officer page that was
 * code-only until it became a DB-managed, versioned document.
 */
export type LegalDocType =
  | 'terms'
  | 'refund_policy'
  | 'privacy'
  | 'fee_schedule'
  | 'service_levels'
  | 'contact'
  | 'guide_partner_agreement';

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
    // Legal documents are versioned and immutable between publications, so a
    // published row can be trusted for far longer than the 1-minute global
    // default. A 5-minute stale time stops a remount or refocus from refetching
    // a static body (and from surfacing a browser-level network flap such as
    // ERR_NETWORK_CHANGED on a page whose content had already loaded); 30-minute
    // gc keeps it warm across navigation.
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    // The guidelines page mounts five of these in parallel, so an unpublished
    // (404) or rejected (400) document must fail immediately rather than
    // multiply the global 3-retry policy into a wall of requests. A 5xx is
    // transient: retry it once, then let the page render the reference code.
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

/**
 * CompanyProfile is the structured operator identity + support/grievance
 * contacts the /contact page renders, stored under system.app_config
 * 'company_profile' (migration 084) and read publicly from
 * GET /api/legal/company-profile. lib/company.ts holds the same values as
 * documented fallback defaults when a field is absent or the key is unset.
 */
export interface CompanyProfile {
  legal_name: string;
  trading_name: string;
  registered_office: string;
  support_email: string;
  support_phone: string;
  support_hours: string;
  grievance_designation: string;
  grievance_email: string;
  refund_email: string;
  grievance_ack_days: string;
  grievance_resolve_days: string;
}

export function useCompanyProfile() {
  return useQuery<CompanyProfile>({
    queryKey: ['company-profile'],
    queryFn: async () => {
      const res = await api<{ profile: CompanyProfile }>('/legal/company-profile');
      return res.profile;
    },
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 404)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}