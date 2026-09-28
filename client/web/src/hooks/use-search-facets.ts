// use-search-facets.ts — TanStack Query hook for the search sidebar option
// counts (redesign §6.1f). GET /api/colleges/facets — verified-college counts
// grouped by raw ownership + course level (ug/pg/diploma/phd). Real counts from
// migration 030's SECURITY DEFINER aggregate — no fabricated figures.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface SearchFacetCount {
  value: string;
  count: number;
}

export interface SearchFacets {
  ownership: SearchFacetCount[];
  course_level: SearchFacetCount[];
  states: SearchFacetCount[];
}

interface FacetsResponse {
  facets: SearchFacets;
}

// useSearchFacets fetches the search-sidebar option counts. The counts come
// from the same course-level CASE expression used by the /colleges filter, so
// the sidebar counts and the results they filter can never disagree. Landing
// ISR passes initialData so the client does not re-fetch on mount.
export function useSearchFacets(initialData?: SearchFacets, staleTime?: number) {
  return useQuery<SearchFacets>({
    queryKey: ['search-facets'],
    queryFn: async () => {
      const res = await api<FacetsResponse>('/colleges/facets');
      return res.facets;
    },
    initialData,
    staleTime,
  });
}
