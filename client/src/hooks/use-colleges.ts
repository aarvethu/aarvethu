 // use-colleges.ts — TanStack Query hook for the catalog domain.
 // client-architecture.md §5.2: TanStack Query replaces the reference's db object.
 // The landing page uses useColleges() for "Popular colleges" (featured = verified).
 // The search page uses useColleges(filters) for filtered/sorted results.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 // CollegeCard mirrors the backend catalog.CollegeCard DTO.
 export interface CollegeCard {
   id: string;
   name: string;
   short_name: string;
   city: string;
   state: string;
   ownership: string;
   institution_type: string;
   rating: number;
   reviews_count: number;
   score: number;
   sponsored: boolean;
   min_tuition?: number;
   applications_30d?: number;
   views_30d?: number;
   courses_count?: number;
   has_open_drive?: boolean;
 }
 
 interface CollegesResponse {
   colleges: CollegeCard[];
   count: number;
 }
 
 // SearchFilters mirrors the backend catalog.SearchFilters.
 export interface SearchFilters {
   query?: string;
   state?: string;
   ownership?: string;
   institutionType?: string;
   sort?: string;
   maxFee?: number;
   hostel?: boolean;
   openOnly?: boolean;
   availOnly?: boolean;
   limit?: number;
 }
 
 function buildQueryParams(filters?: SearchFilters): string {
   if (!filters) return '';
   const params = new URLSearchParams();
   if (filters.query) params.set('query', filters.query);
   if (filters.state) params.set('state', filters.state);
   if (filters.ownership) params.set('ownership', filters.ownership);
   if (filters.institutionType) params.set('institutionType', filters.institutionType);
   if (filters.sort) params.set('sort', filters.sort);
   if (filters.maxFee) params.set('maxFee', String(filters.maxFee));
   if (filters.hostel) params.set('hostel', '1');
   if (filters.openOnly) params.set('openOnly', '1');
   if (filters.availOnly) params.set('availOnly', '1');
   if (filters.limit) params.set('limit', String(filters.limit));
   const s = params.toString();
   return s ? `?${s}` : '';
 }
 
 // useColleges fetches the list of verified colleges.
 // Without filters: landing page "Popular colleges" (default limit=4).
 // With filters: search page with query/state/ownership/sort/maxFee.
 export function useColleges(filters?: SearchFilters) {
   const limit = filters?.limit ?? 4;
   const params = buildQueryParams({ ...filters, limit });
   return useQuery<CollegesResponse>({
     queryKey: ['colleges', filters ?? { limit }],
     queryFn: () => api<CollegesResponse>(`/colleges${params}`),
   });
 }

// PlatformStats — public trust-strip numbers for the landing page
// (GET /platform/stats, migration 024 fn): verified college count +
// applications processed. Real aggregates, never row data.
export interface PlatformStats {
  verified_colleges: number;
  applications_total: number;
}

export function usePlatformStats() {
  return useQuery<PlatformStats>({
    queryKey: ['platform-stats'],
    queryFn: () => api<PlatformStats>(`/platform/stats`),
  });
}
