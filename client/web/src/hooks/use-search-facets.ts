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
  /** Degree option counts (migration 086) — exact matches on the taxonomy. */
  degree: SearchFacetCount[];
  /** Branch option counts (migration 086), scoped to the selected degree. */
  branch: SearchFacetCount[];
  states: SearchFacetCount[];
}

interface FacetsResponse {
  facets: SearchFacets;
}

// useSearchFacets fetches the search-sidebar option counts. Course level,
// degree and branch come from the same catalog.course_definitions column the
// matching /colleges filter compares against (migrations 086), so the sidebar
// count and the result set are the same query expressed twice. Landing ISR
// passes initialData so the client does not re-fetch on mount.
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
