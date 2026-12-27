 // use-platform-stats.ts — TanStack Query hook for the landing trust aggregates.
 // GET /api/colleges/stats — real platform counts (verified colleges / students /
 // courses / applications / career partners) from
 // platform.fn_public_platform_stats() (migrations 028/063, extended by 090).
 // Mirrors the backend catalog.PlatformStats DTO.
 import { useQuery } from '@tanstack/react-query';
 import { api } from '@/lib/api-client';

 export interface PlatformStats {
   verified_colleges: number;
   students: number;
   courses: number;
   applications: number;
   career_partners: number;
 }

 interface StatsResponse {
   stats: PlatformStats;
 }

// usePlatformStats fetches the landing-page trust-strip aggregates. Aggregate
// counts only — real data, never fabricated figures (doc §6.1c). When the
// server renders the landing page (ISR) it passes the payload as initialData so
// the client does not re-fetch on mount.
export function usePlatformStats(initialData?: PlatformStats, staleTime?: number) {
  return useQuery<PlatformStats>({
    queryKey: ['platform-stats'],
    queryFn: async () => {
      const res = await api<StatsResponse>('/colleges/stats');
      return res.stats;
    },
    initialData,
    staleTime,
  });
}
