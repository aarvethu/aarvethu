 // use-colleges.ts — TanStack Query hook for the catalog domain.
 // client-web-architecture.md §5.2: TanStack Query replaces the reference's db object.
 // The landing page uses useColleges() for "Popular colleges" (featured = verified).
 // The search page uses useColleges(filters) for filtered/sorted results.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';
 
 // CollegeCard mirrors the backend catalog.CollegeCard DTO.
export interface CollegeCard {
  id: string;
  seo_slug: string;
   name: string;
   short_name: string;
   city: string;
   district?: string;
   state: string;
   ownership: string;
   institution_type: string;
   // V4.0 §13 (migration 097): verified_partner can apply online;
   // information_listing offers free guidance only.
   listing_type?: 'verified_partner' | 'information_listing';
   is_published?: boolean;
   rating: number;
   reviews_count: number;
   score: number;
   sponsored: boolean;
   min_tuition?: number;
    applications_30d?: number;
    views_30d?: number;
    courses_count?: number;
    has_open_drive?: boolean;
    naac?: string;
	    image_url?: string;
	    logo_url?: string;
    updated_at: string;
  }
 
 interface CollegesResponse {
   colleges: CollegeCard[];
   count: number;
   total?: number;
   limit?: number;
   offset?: number;
 }

 export interface UseCollegesOptions {
   enabled?: boolean;
   placeholderData?: (previousData: CollegesResponse | undefined) => CollegesResponse | undefined;
   initialData?: CollegesResponse;
   staleTime?: number;
 }
 
// SearchFilters mirrors the backend catalog.SearchFilters.
 export interface SearchFilters {
    query?: string;
    state?: string;
    district?: string;
    ownership?: string;
    institutionType?: string;
    category?: string;
    sort?: string;
    maxFee?: number;
    minFee?: number;
    /** 'ug' | 'pg' | 'diploma' | 'phd' — from the platform taxonomy (086). */
    courseLevel?: string;
    /** Discipline, e.g. 'Engineering & Technology' (109). */
    discipline?: string;
    /** Exact degree, e.g. 'B.Tech' (086). */
    degree?: string;
    /** Exact branch, e.g. 'Computer Science' (086). */
    branch?: string;
    hostel?: boolean;
    openOnly?: boolean;
    availOnly?: boolean;
    limit?: number;
    offset?: number;
  }
 
 function buildQueryParams(filters?: SearchFilters): string {
   if (!filters) return '';
   const params = new URLSearchParams();
   if (filters.query) params.set('query', filters.query);
   if (filters.state) params.set('state', filters.state);
   if (filters.district) params.set('district', filters.district);
   if (filters.ownership) params.set('ownership', filters.ownership);
   if (filters.institutionType) params.set('institutionType', filters.institutionType);
   if (filters.category) params.set('category', filters.category);
   if (filters.sort) params.set('sort', filters.sort);
    if (filters.maxFee) params.set('maxFee', String(filters.maxFee));
    if (filters.minFee) params.set('minFee', String(filters.minFee));
    if (filters.courseLevel) params.set('courseLevel', filters.courseLevel);
    if (filters.discipline) params.set('discipline', filters.discipline);
    if (filters.degree) params.set('degree', filters.degree);
    if (filters.branch) params.set('branch', filters.branch);
   if (filters.hostel) params.set('hostel', '1');
   if (filters.openOnly) params.set('openOnly', '1');
   if (filters.availOnly) params.set('availOnly', '1');
   if (filters.limit) params.set('limit', String(filters.limit));
   if (filters.offset) params.set('offset', String(filters.offset));
   const s = params.toString();
   return s ? `?${s}` : '';
 }
 
 // collegesQueryOptions — the single query key + fetch definition shared by
 // useColleges and by callers that only PREFETCH (e.g. HeaderSearch warming the
 // search-page cache before router.push). Both must use the same filters shape
 // or the prefetch lands on a different cache entry and is wasted (§3.5 spirit).
 export function collegesQueryOptions(filters?: SearchFilters) {
   const limit = filters?.limit ?? 4;
   const params = buildQueryParams({ ...filters, limit });
   return {
     queryKey: ['colleges', filters ?? { limit }],
     queryFn: () => api<CollegesResponse>(`/colleges${params}`),
   };
 }

 // useColleges fetches the list of verified colleges.
 // Without filters: landing page "Popular colleges" (default limit=4).
 // With filters: search page with query/state/ownership/sort/maxFee.
 export function useColleges(filters?: SearchFilters, options?: UseCollegesOptions) {
  return useQuery<CollegesResponse>({
    ...collegesQueryOptions(filters),
    enabled: options?.enabled,
    placeholderData: options?.placeholderData,
    initialData: options?.initialData,
    staleTime: options?.staleTime,
  });
}
